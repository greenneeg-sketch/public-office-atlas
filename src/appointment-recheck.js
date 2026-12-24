// 보도로 자동 반영한 임명이 맞았는지 30일 동안 다시 본다.
// 공식 페이지나 다음 날부터의 후속 보도(매체 2곳)로 확인하고, 취소·오보가 매체 2곳에서 확인되면 반영 전으로 되돌린다.
// 근거가 엇갈리면 고치지 않고 알린다.
import { createHash } from 'node:crypto';
import { outletOf } from './appointment-autoapply.js';
import { officeTargets } from './extended-autoapply.js';
import { cancelledIn, cleanTitle, servingIn } from './headline-match.js';

export const WINDOW_DAYS = 30;
export const PATIENCE_DAYS = 14;
export const kstDate = date => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
export const outlets = articles => new Set(articles.map(a => outletOf(a.title)).filter(Boolean)).size;

export function recentAppointments(catalog, today) {
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const sources = new Map(catalog.sources.map(s => [s.id, s]));
  return officeTargets(catalog).flatMap(target => {
    const term = catalog.terms.find(t => t.officeId === target.officeId && !t.endsOn);
    const source = (term?.sourceIds ?? []).filter(id => id.startsWith(`auto-${target.officeId}-`)).map(id => sources.get(id)).find(s => s?.datedOn);
    if (!source || daysBetween(source.datedOn, today) > WINDOW_DAYS) return [];
    const closed = catalog.terms.filter(t => t.officeId === target.officeId && t.endsOn && t.verificationSourceIds?.includes(source.id));
    return [{ officeId: target.officeId, title: target.title, keywords: target.keywords, name: people.get(term.personId), term, sourceId: source.id,
      appliedOn: source.datedOn, previousNames: closed.map(t => people.get(t.personId)) }];
  });
}

// pages: 이 직책이 등록된 공식 페이지 가운데 읽힌 것 [{ url, text }]
export function judge(entry, articles, pages, today) {
  const { keywords, name, appliedOn, previousNames, term } = entry;
  const titled = (test, from) => articles.filter(a => kstDate(a.date) >= from && test(cleanTitle(a.title)));
  const nextDay = new Date(Date.parse(appliedOn) + 86_400_000).toISOString().slice(0, 10);
  const cancelled = titled(t => cancelledIn(t, keywords, name), appliedOn);
  const serving = titled(t => servingIn(t, keywords, name), nextDay);
  // 두 글자 이름은 다른 낱말에 섞여 있을 수 있어 페이지만으로 확인하지 않는다.
  const page = name.length > 2 ? pages.find(p => p.text.replace(/\s/g, '').includes(name)) : null;
  if (cancelled.length) {
    const first = Math.min(...cancelled.map(a => a.date.getTime()));
    const reason = page ? '취소 보도가 있지만 공식 페이지에는 이름이 있음'
      : serving.some(a => a.date.getTime() > first) ? '취소 보도 뒤에도 현직으로 부르는 보도가 있음'
        : outlets(cancelled) < 2 ? '취소 보도가 매체 한 곳뿐임' : null;
    return reason ? { result: 'conflict', reason, articles: cancelled } : { result: 'cancelled', articles: cancelled };
  }
  if (page && term.recheck?.by !== 'official') return { result: 'official', url: page.url };
  if (term.recheck) return { result: 'settled' };
  if (outlets(serving) >= 2) return { result: 'news', articles: serving };
  const previous = titled(t => !/퇴임|이임|사임|면직|교체|후임/.test(t) && previousNames.some(old => servingIn(t, keywords, old)), nextDay);
  if (!serving.length && outlets(previous) >= 2) return { result: 'conflict', reason: '반영한 뒤에도 전임자를 현직으로 부르는 보도가 있음', articles: previous };
  return { result: daysBetween(appliedOn, today) > PATIENCE_DAYS ? 'unconfirmed' : 'waiting' };
}

export function record(catalog, entry, verdict, today) {
  const { term } = entry;
  const id = `recheck-${entry.officeId}-${verdict.result}-${today}`;
  if (!catalog.sources.some(s => s.id === id)) {
    catalog.sources.push({ id, ...(verdict.result === 'official' ? { kind: 'official' } : {}),
      title: verdict.result === 'official' ? `${entry.title} ${entry.name} · 기관 공식 페이지 (${today} 확인)` : `${entry.title} ${entry.name} 재임 후속 보도 (자동 확인)`,
      url: verdict.url ?? verdict.articles[0].link, datedOn: today });
  }
  term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), id])];
  const seen = verdict.url ? today : verdict.articles.map(a => kstDate(a.date)).sort().at(-1);
  if (seen > (term.lastVerifiedOn ?? '')) term.lastVerifiedOn = seen;
  term.recheck = { on: today, by: verdict.result };
}

// 반영하면서 닫은 임기를 다시 열고 새 임기를 지운다. 그사이 자리가 또 바뀌었으면 아무것도 고치지 않고 false.
export function undoAppointment(catalog, { officeId, term, sourceId, name }, today) {
  // 같은 날 사임 보도가 먼저 반영됐으면 출처를 함께 써서, 전임자를 되살려야 하는지 알 수 없다.
  if (!catalog.sources.find(s => s.id === sourceId)?.title.includes(name)) return false;
  const closed = catalog.terms.filter(t => t !== term && t.endsOn && t.verificationSourceIds?.includes(sourceId));
  const rest = catalog.terms.filter(t => t !== term);
  const moved = closed.some(t => rest.some(o => !o.endsOn
    && (o.officeId === t.officeId || (o.personId === t.personId && (o.startsOn ?? o.firstVerifiedOn ?? '') > t.endsOn))));
  if (moved || rest.some(t => t.officeId === officeId && !t.endsOn)) return false;
  const dropped = new Set([sourceId, ...(term.verificationSourceIds ?? [])]);
  catalog.terms = rest;
  for (const t of closed) {
    t.endsOn = null;
    delete t.endsOnEstimated;
    t.verificationSourceIds = t.verificationSourceIds.filter(id => id !== sourceId);
  }
  for (const id of new Set([officeId, ...closed.map(t => t.officeId)])) {
    const office = catalog.offices.find(o => o.id === id);
    if (rest.some(t => t.officeId === id && !t.endsOn)) delete office.vacant; else office.vacant = true;
    office.asOf = today;
  }
  const person = catalog.people.find(p => p.id === term.personId);
  person.relatedSourceIds = (person.relatedSourceIds ?? []).filter(id => id !== sourceId);
  if (person.id.startsWith('auto-') && !rest.some(t => t.personId === person.id)) {
    if (person.photo?.sourceId) dropped.add(person.photo.sourceId);
    catalog.people = catalog.people.filter(p => p !== person);
  }
  const used = JSON.stringify([catalog.terms, catalog.people, catalog.offices, catalog.organizations]);
  catalog.sources = catalog.sources.filter(s => !dropped.has(s.id) || used.includes(`"${s.id}"`));
  return true;
}

// 되돌린 임명을 그전 기사로 다시 반영하지 않는다. 되돌린 뒤에 나온 기사는 새 임명으로 본다.
export const withoutReversed = (articles, reversals) => articles.filter(a =>
  !reversals.some(r => a.title.includes(r.name) && a.date.getTime() <= Date.parse(r.at)));

const LABEL = { vacancy: '이탈', suspension: '직무정지', acting: '대행', party: '선출' };
const UNDONE = { vacancy: '사표 반려·사임 철회·오보가 매체 두 곳 이상에서 확인돼 다시 현직으로 되돌림', suspension: '직무 복귀가 매체 두 곳 이상에서 확인돼 직무정지를 풂',
  acting: '대행 지정 취소·오보가 매체 두 곳 이상에서 확인돼 지움', party: '선출 취소·오보가 매체 두 곳 이상에서 확인돼 앞사람으로 되돌림' };
export function renderRecheck(checked, reversals, today) {
  const link = a => `[${a.title}](${a.link})`;
  const count = result => checked.filter(c => c.verdict.result === result).length;
  const lines = checked.flatMap(({ entry, verdict }) => {
    const who = `- **${entry.title} ${entry.name}** (${entry.appliedOn} ${LABEL[entry.kind] ?? '임명'} 반영): `;
    if (verdict.result === 'conflict') return [`${who}${verdict.reason} ${verdict.articles.slice(0, 2).map(link).join(', ')}`];
    return verdict.result === 'unconfirmed' ? [`${who}2주가 지나도록 공식 페이지나 후속 보도로 확인되지 않음`] : [];
  });
  const undone = reversals.filter(r => daysBetween(kstDate(new Date(r.at)), today) <= 7)
    .map(r => `- **${r.title} ${r.name}**: ${UNDONE[r.kind] ?? '임명 취소·오보가 매체 두 곳 이상에서 확인돼 반영 전으로 되돌림'} ${r.articles.slice(0, 2).map(link).join(', ')}`);
  const all = [...undone, ...lines];
  const keys = [...undone.map(line => line.split('**')[1] + '되돌림'), ...lines.map(line => line.split(' [')[0])];
  const fingerprint = createHash('sha256').update(keys.sort().join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 자동 반영한 인사 다시 확인\n\n최근 ${WINDOW_DAYS}일 자동 반영 ${checked.length}건: 이번에 공식 페이지로 확인 ${count('official')}건, `
      + `후속 보도로 확인 ${count('news')}건, 이미 확인 ${count('settled')}건, 기다리는 중 ${count('waiting')}건, 되돌림 ${count('cancelled')}건, 확인 필요 ${lines.length}건\n`
      + (all.length ? `\n${all.join('\n')}\n` : ''),
    issue: all.length ? `보도로 자동 반영한 인사를 다시 확인한 결과입니다. '되돌림'은 이미 처리한 일이라 7일 뒤 목록에서 빠집니다. `
      + `나머지는 데이터를 고치지 않았으니 확인이 필요합니다.\n\n${all.join('\n')}\n\n<!-- appointment-recheck:${fingerprint} -->\n` : null
  };
}
