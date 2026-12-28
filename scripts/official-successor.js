// 기관 공식 페이지에서 등록된 이름이 사라졌을 때, 새 사람이 누구인지 보도에서 찾아 페이지와 맞춰 본다.
// 페이지와 보도가 같은 이름을 가리킬 때만 자동으로 바꾸고, 하나라도 어긋나면 이유를 남긴다.
import { applySuccessor, officeTargets, previousOffice } from '../src/extended-autoapply.js';
import { outletOf } from '../src/appointment-autoapply.js';
import { appointeeIn, cleanTitle, holdersIn, isPersonName, servingIn } from '../src/headline-match.js';
import { GRACE_DAYS, currentHolders, names } from './official-pages.js';

export { holdersIn };
const kstDate = date => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const outlets = articles => new Set(articles.map(a => outletOf(a.title)).filter(Boolean)).size;
const daysBefore = (today, days) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);

/** 한 직책만 소개하는 공식 페이지가 있고, 한 사람이 맡는 국내 직책 */
export function successorOffices(pages, catalog, today) {
  const targets = new Map(officeTargets(catalog).map(t => [t.officeId, t]));
  const holders = currentHolders(catalog);
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const single = Map.groupBy(pages.filter(p => p.officeIds.length === 1 && !p.url.includes('wikipedia.org')), p => p.officeIds[0]);
  return [...single].flatMap(([officeId, list]) => {
    const target = targets.get(officeId);
    if (!target || target.suspended || holders.get(officeId).started > daysBefore(today, GRACE_DAYS)) return [];
    const past = catalog.terms.filter(t => t.officeId === officeId && t.endsOn).sort((a, b) => b.endsOn.localeCompare(a.endsOn)).map(t => people.get(t.personId));
    const previous = target.holderName ?? past[0];
    return previous ? [{ ...target, previous, former: past, urls: list.map(p => p.url) }] : [];
  });
}

// '청장 강주엽'처럼 직책과 이름이 붙어 있는지
function introduces(text, title, name) {
  const post = /(?:위원장|법원장|청장|처장|장관|차관|의장|총장|재판관|차장|소장|원장|실장|총재)$/.exec(title)?.[0];
  return Boolean(post) && new RegExp(`${post}.{0,8}${name}|${name}.{0,8}${post}`).test(text.replace(/\s/g, ''));
}

/** texts: 이 직책의 페이지 가운데 읽힌 것 [{ url, text }]. 확정되면 { name, url, ... }, 아니면 { reason } */
export function pageSuccessor(target, texts, articles, today) {
  if (!texts.length) return { reason: '공식 페이지를 열지 못함' };
  if (texts.some(p => names(p.text, target.previous))) return { reason: '공식 페이지에 전임자 이름이 남아 있음' };
  const called = new Map();
  for (const article of articles) {
    const title = cleanTitle(article.title);
    for (const name of holdersIn(title, target.keywords)) {
      if (name === target.previous || name.length < 3) continue;
      if (!called.has(name)) called.set(name, []);
      called.get(name).push(article);
    }
  }
  if (!called.size) return { reason: '새 사람을 현직으로 부르는 보도를 찾지 못함' };
  const seen = [...called].filter(([name]) => texts.some(p => names(p.text, name)));
  if (!seen.length) return { reason: '보도에 나온 새 이름이 공식 페이지에 없음' };
  if (seen.length > 1) return { reason: `공식 페이지와 보도에 함께 나온 이름이 여럿임(${seen.map(([name]) => name).join(', ')})` };
  const [[name, hits]] = seen;
  if (target.former.includes(name)) return { reason: `${name}은(는) 예전에 이 직책을 맡았던 사람임` };
  const page = texts.find(p => introduces(p.text, target.title, name)) ?? texts.find(p => names(p.text, name));
  if (outlets(hits) < 2 && !introduces(page.text, target.title, name)) return { reason: `${name}을(를) 현직으로 부르는 보도가 매체 한 곳뿐임` };
  const last = Math.max(...hits.map(a => a.date.getTime()));
  if (articles.some(a => a.date.getTime() > last && !/퇴임|이임|사임|면직|교체|후임/.test(a.title) && servingIn(cleanTitle(a.title), target.keywords, target.previous))) {
    return { reason: `${name}보다 나중 보도에서 ${target.previous}을(를) 현직으로 부름` };
  }
  const started = hits.filter(a => appointeeIn(cleanTitle(a.title), target.keywords) === name).map(a => kstDate(a.date)).sort()[0] ?? null;
  const newest = [...hits].sort((a, b) => b.date - a.date);
  return { type: 'successor', officeId: target.officeId, title: target.title, name, previous: target.previous, url: page.url, announcedOn: started,
    startsOn: started ?? today, articles: newest.slice(0, 3) };
}

// 이름 앞뒤 글자를 함께 기억하면, 사람이 바뀐 뒤 같은 자리에 적힌 새 이름을 읽을 수 있다.
const NEAR = 7;
const squeeze = text => text.normalize('NFC').replace(/\s/g, '');
const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function learnSpots(text, name) {
  const flat = squeeze(text), spots = new Map();
  for (let at = flat.indexOf(name); at >= 0; at = flat.indexOf(name, at + name.length)) {
    const spot = [flat.slice(Math.max(0, at - NEAR), at), flat.slice(at + name.length, at + name.length + NEAR)];
    if (spot.some(side => side.length < NEAR || side.includes(name))) continue;
    // 이 자리만으로 원래 이름이 다시 읽혀야 쓸모가 있다.
    if (nameAtSpots(text, [spot]) === name) spots.set(spot.join('|'), spot);
  }
  return [...spots.values()].slice(0, 4);
}
export function nameAtSpots(text, spots) {
  const flat = squeeze(text);
  const read = new Set(spots.flatMap(([before, after]) => [...flat.matchAll(new RegExp(`${literal(before)}([가-힣]{2,4}?)(?=${literal(after)})`, 'g'))].map(m => m[1])));
  const [name] = read;
  return read.size === 1 && isPersonName(name) ? name : null;
}
/** 현직자 이름이 있는 페이지의 자리를 기억한다. 기억한 자리로 아직 읽히면 그대로 둔다. */
export function rememberPage(seen, url, name, text) {
  const old = seen[url];
  if (old?.name === name && nameAtSpots(text, old.spots) === name) { delete old.next; return; }
  const spots = learnSpots(text, name);
  if (spots.length) seen[url] = { name, spots }; else delete seen[url];
}
// 보도가 모자랄 뿐일 때만 페이지로 정한다. 전임자가 남아 있거나 보도와 어긋나면 그대로 보류한다.
const LACKING = /보도를 찾지 못함|공식 페이지에 없음|매체 한 곳뿐임|여럿임/;
/** 뉴스로 정하지 못한 직책을, 기억한 자리의 새 이름이 다른 날에도 그대로인지로 정한다. */
export function twoDays(target, texts, result, seen, today, articles = []) {
  if (result.name || !LACKING.test(result.reason)) return result;
  const found = texts.map(p => ({ ...p, name: seen[p.url]?.name === target.previous ? nameAtSpots(p.text, seen[p.url].spots) : null })).filter(p => p.name);
  if (!found.length) return result;
  if (new Set(found.map(p => p.name)).size > 1) return { reason: '공식 페이지마다 이름이 다름' };
  const [{ url, text, name }] = found;
  if (target.former.includes(name)) return { reason: `${name}은(는) 예전에 이 직책을 맡았던 사람임` };
  if (name.length < 3) return { reason: `공식 페이지의 새 이름(${name})이 두 글자라 다른 낱말일 수 있음` };
  if (/(?:직무|권한)대(?:행|리)/.test(squeeze(text))) return { reason: '공식 페이지에 직무대행이라는 말이 있음' };
  const memory = seen[url];
  if (memory.next?.name !== name) memory.next = { name, on: today };
  // 페이지에서 새 이름을 처음 본 뒤에도 보도가 전임자를 현직으로 부르면 페이지 오류일 수 있다.
  if (articles.some(a => kstDate(a.date) >= memory.next.on && !/퇴임|이임|사임|면직|교체|후임/.test(a.title) && servingIn(cleanTitle(a.title), target.keywords, target.previous))) {
    return { reason: `공식 페이지에는 ${name}이(가) 있지만 보도는 아직 ${target.previous}을(를) 현직으로 부름` };
  }
  if (memory.next.on >= today) return { reason: `공식 페이지에서 ${name}을(를) 읽었고 다른 날 한 번 더 확인함` };
  return { type: 'successor', officeId: target.officeId, title: target.title, name, previous: target.previous, url, announcedOn: null, startsOn: today,
    pageOnly: true, articles: [{ title: '', link: url }] };
}

export function applyPageSuccessor(catalog, change, today, articles = change.articles) {
  const person = applySuccessor(catalog, { ...change, previousOfficeId: previousOffice(change.name, change.officeId, articles, officeTargets(catalog)) });
  const term = catalog.terms.find(t => t.officeId === change.officeId && t.personId === person.id && !t.endsOn);
  // 취임 보도를 찾지 못했으면 취임일은 비워 두고, 확인한 날만 적는다.
  if (!change.announcedOn) delete term.appointmentAnnouncedOn;
  if (change.pageOnly) {
    const source = catalog.sources.find(s => s.id === `auto-${change.officeId}-${change.startsOn}`);
    Object.assign(source, { kind: 'official', title: `${change.title} ${change.name} · 기관 공식 페이지 (다른 날 두 번 확인, 자동 반영)` });
  }
  const id = `official-page-${change.officeId}-${today}`;
  if (!catalog.sources.some(s => s.id === id)) {
    catalog.sources.push({ id, kind: 'official', title: `${change.title} ${change.name} · 기관 공식 페이지 (${today} 확인)`, url: change.url, datedOn: today });
  }
  term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), id])];
  term.lastVerifiedOn = today;
  return person;
}
