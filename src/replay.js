// 자동 교체 모의시험: 등록 명단을 옛날로 되돌리고, 그때 나온 기사만 차례로 보여 주며 실제 판정 코드를 그대로 돌린다.
import { applyAppointment, confirmFromArticles, discoverFromArticles } from './appointment-autoapply.js';
import { applyActing, applySuccessor, applyVacancy, detectActing, detectSuccessors, detectVacancies, officeTargets, previousOffice } from './extended-autoapply.js';

const DAY = 86_400_000;
const begin = term => term.startsOn ?? term.appointmentAnnouncedOn ?? null;
export const kst = time => new Date(time + 9 * 3600_000).toISOString().slice(0, 10);

/** date가 끝났을 때의 명단. 그 뒤에 시작한 임기는 지우고, 그 뒤에 끝난 임기는 다시 연다. */
export function rewind(catalog, date) {
  const past = structuredClone(catalog);
  past.terms = past.terms.filter(t => !(begin(t) > date)).map(t => {
    if (t.endsOn && t.endsOn >= date) { t.endsOn = null; delete t.endsOnEstimated; }
    if (t.status?.startsOn > date) delete t.status;
    return t;
  });
  const held = new Set(past.terms.filter(t => !t.endsOn).map(t => t.officeId));
  for (const office of past.offices) if (held.has(office.id)) delete office.vacant;
  return past;
}

/** from 다음 날부터 to까지 실제로 새로 맡은 사람들. 뉴스로 바꾸는 자리만 센다. */
export function realChanges(catalog, from, to) {
  const targets = new Map(officeTargets(catalog).map(t => [t.officeId, t]));
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  return catalog.terms.filter(t => targets.has(t.officeId) && begin(t) > from && begin(t) <= to)
    .map(t => ({ officeId: t.officeId, title: targets.get(t.officeId).title, keywords: targets.get(t.officeId).keywords, name: people.get(t.personId), date: begin(t) }));
}

/** 기사를 시간 순서로 보여 주며 돌린다. keep(changes, today)는 옛 기사를 빼는 단계다. */
export async function replay(catalog, articles, { from, to, step = DAY / 4, days = 3, keep = async changes => changes }) {
  const state = rewind(catalog, from);
  const sorted = [...articles].sort((a, b) => a.date - b.date);
  const log = [];
  let watchlist = [];
  const record = (now, change) => log.push({ on: kst(now), type: change.type, officeId: change.officeId, title: change.title, name: change.name, articles: change.articles.map(a => a.title) });
  for (let now = Date.parse(`${from}T15:00:00Z`) + step; now <= Date.parse(`${to}T15:00:00Z`); now += step) {
    const seen = sorted.filter(a => a.date <= now && a.date > now - days * DAY);
    if (!seen.length) continue;
    const today = kst(now);
    for (const found of await keep(discoverFromArticles(seen, state, watchlist).map(d => ({ type: 'successor', title: d.keywords[0], ...d })), today)) {
      const previousOfficeId = previousOffice(found.name, found.officeId, seen, officeTargets(state));
      watchlist.push({ name: found.name, officeId: found.officeId, keywords: found.keywords, ...(previousOfficeId ? { previousOfficeId } : {}) });
    }
    for (const entry of [...watchlist]) {
      const confirmed = confirmFromArticles(seen, entry);
      if (!confirmed || !(await keep([{ type: 'successor', title: entry.keywords[0], ...entry }], today)).length) continue;
      applyAppointment(state, entry, confirmed);
      watchlist = watchlist.filter(w => w !== entry);
      record(now, { type: 'successor', title: entry.keywords[0], ...entry, articles: confirmed.articles });
    }
    for (const change of await keep(detectVacancies(seen, officeTargets(state)), today)) if (applyVacancy(state, change)) record(now, change);
    for (const change of await keep(detectSuccessors(seen, officeTargets(state)), today)) {
      change.previousOfficeId ??= watchlist.find(w => w.officeId === change.officeId && w.name === change.name)?.previousOfficeId;
      applySuccessor(state, change);
      record(now, change);
    }
    for (const change of await keep(detectActing(seen, officeTargets(state)), today)) { applyActing(state, change); record(now, change); }
    const holders = new Map(officeTargets(state).map(t => [t.officeId, t.holderName]));
    watchlist = watchlist.filter(w => holders.get(w.officeId) !== w.name);
  }
  return { log, state, watchlist };
}

/** 실제 인사와 견준다. unknown은 등록 명단에 없는 교체라 사람이 확인해야 한다. */
export function score(catalog, log, real) {
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const everHeld = new Set(catalog.terms.map(t => `${t.officeId}|${people.get(t.personId)}`));
  const seats = log.filter(l => l.type === 'successor');
  return {
    hit: real.flatMap(r => { const l = seats.find(s => s.officeId === r.officeId && s.name === r.name); return l ? [{ ...r, on: l.on, days: (Date.parse(l.on) - Date.parse(r.date)) / DAY }] : []; }),
    missed: real.filter(r => !seats.some(s => s.officeId === r.officeId && s.name === r.name)),
    unknown: seats.filter(s => !everHeld.has(`${s.officeId}|${s.name}`))
  };
}
