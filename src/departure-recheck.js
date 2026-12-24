// 보도로 자동 반영한 이탈(사임·별세)·직무정지·권한대행·정당 지도부가 맞았는지 다시 본다.
// 임명과 같은 기준이다: 없던 일이 됐다고 매체 두 곳 이상이 보도하고 반대 근거가 없을 때만 되돌리고, 엇갈리면 알리기만 한다.
import { actingOfficeId, closeTerm } from './appointment-autoapply.js';
import { daysBetween, judge, kstDate, outlets, PATIENCE_DAYS, WINDOW_DAYS } from './appointment-recheck.js';
import { officeTargets } from './extended-autoapply.js';
import { actingIn, cancelledIn, cleanTitle, compact, departureIn, formerIn, liftedIn, reinstatedIn, servingIn } from './headline-match.js';

const shift = (day, days) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
const autoSource = (catalog, ids, officeId) => catalog.sources.find(s => ids?.includes(s.id) && s.datedOn && s.id.startsWith(`auto-${officeId}-`));

export function recentDepartures(catalog, today) {
  const names = new Map(catalog.people.map(p => [p.id, p.name]));
  return officeTargets(catalog).flatMap(({ officeId, title, keywords }) => {
    const entry = (kind, term, source) => ({ kind, officeId, title, keywords, term, name: names.get(term.personId), sourceId: source?.id ?? null, appliedOn: source?.datedOn });
    const recent = source => source && daysBetween(source.datedOn, today) <= WINDOW_DAYS;
    const found = [];
    const own = catalog.terms.filter(t => t.officeId === officeId);
    const open = own.find(t => !t.endsOn);
    if (!open) {
      const last = own.toSorted((a, b) => (a.endsOn < b.endsOn ? 1 : -1))[0];
      const source = last && autoSource(catalog, last.verificationSourceIds, officeId);
      if (recent(source) && / (?:사임|별세) 보도/.test(source.title) && source.title.includes(names.get(last.personId))) found.push(entry('vacancy', last, source));
    } else if (open.status?.label === '직무정지') {
      // 직무정지는 몇 달씩 이어지므로, 사람이 입력한 것까지 풀릴 때까지 본다.
      found.push({ ...entry('suspension', open, autoSource(catalog, open.status.sourceIds, officeId)), appliedOn: open.status.startsOn });
    }
    const actingId = actingOfficeId(catalog, officeId);
    for (const term of catalog.terms.filter(t => t.officeId === actingId && !t.endsOn)) {
      const source = autoSource(catalog, term.sourceIds, officeId);
      if (recent(source)) found.push(entry('acting', term, source));
    }
    return found;
  });
}

export function judgeDeparture(entry, articles, pages, today) {
  const { kind, keywords, name, appliedOn, term } = entry;
  const titled = (test, from) => articles.filter(a => kstDate(a.date) >= from && test(cleanTitle(a.title)));
  const nextDay = shift(appliedOn, 1);
  const left = t => departureIn(t, keywords, name);
  const actingWords = keywords.flatMap(k => [`${k} 직무대행`, `${k} 권한대행`]);
  const undone = titled({ vacancy: t => reinstatedIn(t, keywords, name), suspension: t => liftedIn(t, keywords, name),
    acting: t => cancelledIn(t, actingWords, name) }[kind], appliedOn);
  if (undone.length) {
    const first = Math.min(...undone.map(a => a.date.getTime()));
    const again = titled(t => (kind === 'acting' ? actingIn(t, keywords) === name && !cancelledIn(t, actingWords, name) : left(t)), appliedOn).some(a => a.date.getTime() > first);
    const reason = again ? '되돌리는 보도 뒤에 다시 반대되는 보도가 있음' : outlets(undone) < 2 ? '되돌리는 보도가 매체 한 곳뿐임' : null;
    return reason ? { result: 'conflict', reason, articles: undone } : { result: 'cancelled', articles: undone };
  }
  if (term.recheck?.of === kind || (kind === 'suspension' && !entry.sourceId)) return { result: 'settled' };
  const text = page => page.text.replace(/\s/g, '');
  const page = kind === 'vacancy'
    // 점검 안내처럼 직책이 없는 화면은 이름이 빠진 것으로 보지 않는다.
    ? name.length > 2 && pages.find(p => text(p).length > 200 && keywords.some(k => text(p).includes(compact(k))) && !text(p).includes(name))
    : kind === 'acting' && name.length > 2 && pages.find(p => text(p).includes(name) && /(?:직무|권한)대행/.test(text(p)));
  if (page) return { result: 'official', url: page.url };
  const follow = titled({ vacancy: t => formerIn(t, keywords, name) || ['resignation', 'death'].includes(left(t)),
    suspension: t => left(t) === 'suspension' || (t.includes(name) && /직무\s?정지/.test(t)), acting: t => actingIn(t, keywords) === name }[kind], nextDay);
  if (outlets(follow) >= 2) return { result: 'news', articles: follow };
  if (kind === 'vacancy') {
    const serving = titled(t => !/퇴임|이임|사임|사퇴|사의|사표|면직|해임|별세|사망|빈소|영결|후임/.test(t) && servingIn(t, keywords, name), shift(appliedOn, 2));
    if (!follow.length && outlets(serving) >= 2) return { result: 'conflict', reason: '물러난 것으로 반영한 뒤에도 현직으로 부르는 보도가 있음', articles: serving };
  }
  const age = daysBetween(appliedOn, today);
  return { result: age > WINDOW_DAYS ? 'settled' : age > PATIENCE_DAYS ? 'unconfirmed' : 'waiting' };
}

const LABEL = { vacancy: '이탈', suspension: '직무정지', acting: '대행' };
function addSource(catalog, id, entry, verdict, today, label) {
  if (!catalog.sources.some(s => s.id === id)) {
    catalog.sources.push({ id, ...(verdict.url ? { kind: 'official' } : {}), title: `${entry.title} ${entry.name} ${label}`,
      url: verdict.url ?? verdict.articles[0].link, datedOn: today });
  }
  return id;
}

// 물러난 사람의 '마지막 확인일'은 재임을 확인한 날이라 바꾸지 않는다.
export function recordDeparture(catalog, entry, verdict, today) {
  const { term, kind } = entry;
  const id = addSource(catalog, `recheck-${entry.officeId}-${kind}-${verdict.result}-${today}`, entry, verdict, today,
    verdict.url ? `${LABEL[kind]} · 기관 공식 페이지 (${today} 확인)` : `${LABEL[kind]} 후속 보도 (자동 확인)`);
  term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), id])];
  term.recheck = { on: today, by: verdict.result, of: kind };
}

function dropUnused(catalog, ids) {
  const used = JSON.stringify([catalog.terms, catalog.people, catalog.offices, catalog.organizations]);
  catalog.sources = catalog.sources.filter(s => !ids.includes(s.id) || used.includes(`"${s.id}"`));
}

// 그사이 자리가 채워졌거나 다른 자리로 옮겼으면 아무것도 고치지 않고 false.
export function undoDeparture(catalog, entry, verdict, today) {
  const { kind, officeId, term, sourceId } = entry;
  const actingId = actingOfficeId(catalog, officeId);
  const old = [sourceId, ...(term.status?.sourceIds ?? []), ...(term.verificationSourceIds ?? []).filter(id => id.startsWith('recheck-'))].filter(Boolean);
  if (kind === 'acting') {
    catalog.terms = catalog.terms.filter(t => t !== term);
    for (const t of catalog.terms) if (t.officeId === actingId && t.endsOn && t.verificationSourceIds?.includes(sourceId)) {
      t.endsOn = null;
      delete t.endsOnEstimated;
      t.verificationSourceIds = t.verificationSourceIds.filter(id => id !== sourceId);
    }
    if (actingId === `${officeId}-acting` && !catalog.terms.some(t => t.officeId === actingId)) catalog.offices = catalog.offices.filter(o => o.id !== actingId);
    const person = catalog.people.find(p => p.id === term.personId);
    person.relatedSourceIds = (person.relatedSourceIds ?? []).filter(id => id !== sourceId);
    if (person.id.startsWith('auto-') && !catalog.terms.some(t => t.personId === person.id)) {
      if (person.photo?.sourceId) old.push(person.photo.sourceId);
      catalog.people = catalog.people.filter(p => p !== person);
    }
    dropUnused(catalog, old);
    return true;
  }
  if (kind === 'vacancy' && catalog.terms.some(t => t !== term && !t.endsOn
    && (t.officeId === officeId || (t.personId === term.personId && (t.startsOn ?? t.firstVerifiedOn ?? '') > term.endsOn)))) return false;
  const on = verdict.articles.map(a => kstDate(a.date)).sort()[0];
  const id = addSource(catalog, `recheck-${officeId}-${kind}-undone-${today}`, entry, verdict, today, kind === 'suspension' ? '직무 복귀 보도 (자동 반영)' : '사임 철회·반려·오보 보도 (자동 반영)');
  if (kind === 'vacancy') { term.endsOn = null; delete term.endsOnEstimated; } else delete term.status;
  if (term.recheck?.of === kind) delete term.recheck;
  term.verificationSourceIds = [...(term.verificationSourceIds ?? []).filter(x => !old.includes(x)), id];
  if (on > (term.lastVerifiedOn ?? '')) term.lastVerifiedOn = on;
  const office = catalog.offices.find(o => o.id === officeId);
  delete office.vacant;
  office.asOf = today;
  for (const t of catalog.terms) if (t.officeId === actingId && !t.endsOn) closeTerm(t, shift(on, -1), id);
  dropUnused(catalog, old);
  return true;
}

const PARTY = { '더불어민주당': /(?<!사회)민주/, '국민의힘': /국민의힘|국힘/, '조국혁신당': /혁신당|조국당/, '진보당': /진보당/, '개혁신당': /개혁신당/, '기본소득당': /기본소득당/, '사회민주당': /사회민주당|사민당/ };
export function recentParty(assembly, today) {
  const { parties, sources } = assembly.leadership;
  return Object.entries(parties).flatMap(([party, roles]) => roles.flatMap(role => {
    const source = sources[role.sourceId];
    if (!role.previous || !role.sourceId.startsWith('auto-party-') || !source?.datedOn || daysBetween(source.datedOn, today) > WINDOW_DAYS) return [];
    const short = role.title === '당대표' ? ['당대표', '대표'] : [role.title];
    const labels = [party, party.replace('더불어', ''), ...(party === '국민의힘' ? ['국힘'] : [])];
    return [{ kind: 'party', officeId: `party-${party}-${role.title}`, party, role, title: role.title, name: role.name, appliedOn: source.datedOn, sourceId: role.sourceId,
      keywords: [...short, ...labels.flatMap(label => short.map(word => `${label} ${word}`))], previousNames: [role.previous.name], term: role }];
  }));
}
export const judgeParty = (entry, articles, today) => judge(entry, articles.filter(a => (PARTY[entry.party] ?? new RegExp(entry.party)).test(cleanTitle(a.title))), [], today);
export function recordParty(entry, today) { entry.role.recheck = { on: today, by: 'news' }; }
export function undoParty(assembly, { role, sourceId }) {
  if (!role.previous || role.sourceId !== sourceId) return false;
  Object.assign(role, role.previous);
  delete role.previous;
  delete role.recheck;
  delete assembly.leadership.sources[sourceId];
  return true;
}
