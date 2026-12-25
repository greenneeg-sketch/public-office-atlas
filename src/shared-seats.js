// 여러 명이 함께 맡는 자리는 보도만으로 누구의 후임인지 알 수 없다. 기관이 공개한 명단 전체를 날마다 견줘
// 명단에서 사라진 사람만 끝내고 새로 실린 사람을 넣는다. 예결위원장도 국회 위원회 현황에서 함께 읽는다.
import { createHash } from 'node:crypto';
import { leaveOffice } from './appointment-autoapply.js';
import { applyRoster, snapshot } from './roster-autoapply.js';

const visible = html => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ');
const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
const nameIn = html => plain(html).replace(/\s/g, '');
const isName = name => /^[가-힣]{2,5}$/.test(name);
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const shift = (date, days) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

// 페이지 모양이 바뀌어 일부만 읽히면 사람이 물러난 것으로 보일 수 있어, 있을 수 없는 인원이면 오류로 끝낸다.
function checked(people, title, least, most) {
  const names = people.map(p => p.name);
  if (names.length < least || names.length > most || !names.every(isName) || new Set(names).size !== names.length) {
    throw new Error(`${title} 명단을 읽지 못했습니다(${names.length}명: ${names.join(', ').slice(0, 80)}).`);
  }
  return people;
}

export function parseSupreme(html) {
  const page = visible(html), starts = new Map();
  for (const block of page.split(/<span class="title">/).slice(1)) {
    const text = plain(block), name = /^([가-힣]{2,5}) 대법관/.exec(text)?.[1];
    const on = /(\d{4})(?:년|\.)\s*(\d{1,2})(?:월|\.)\s*(\d{1,2})(?:일|\.)\s*(?:대법관으로\s*)?임명되/.exec(text);
    if (name && on) starts.set(name, iso(...on.slice(1)));
  }
  const names = [...page.matchAll(/<div class="name">\s*<a\b[^>]*>([^<]*)<\/a>/g)].map(m => nameIn(m[1]));
  // 대법관은 대법원장을 빼고 13명이고, 법이 바뀌어 26명까지 늘 수 있다.
  return checked(names.map(name => ({ name, ...(starts.has(name) ? { startsOn: starts.get(name) } : {}) })), '대법관', 7, 25);
}

export function parseConstitutional(html) {
  const list = /<ul class="justices thumb">([\s\S]*?)<\/ul>/.exec(visible(html))?.[1] ?? '';
  return checked([...list.matchAll(/<li\b[\s\S]*?<\/li>/g)].map(m => ({ name: nameIn(m[0]).replace(/재판관$/, '') })), '헌법재판관', 4, 9);
}

/** 헌법재판소 연혁의 'N월 N일 ○○○·○○○ 재판관 취임' → { 이름: 날짜 } */
export function parseInaugurations(html) {
  const found = {};
  for (const year of visible(html).split(/<span class="yearNum">/).slice(1)) for (const month of year.split(/<span class="month">/).slice(1)) {
    for (const [, day, text] of month.matchAll(/<dt>\s*(\d{1,2})일\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)) {
      const names = /(?<![가-힣])([가-힣]{2,5}(?:[·,]\s*[가-힣]{2,5})*) 재판관 취임/.exec(plain(text))?.[1];
      for (const name of names?.split(/[·,]\s*/) ?? []) found[name] = iso(parseInt(year), parseInt(month), day);
    }
  }
  return found;
}

export const parseDeputies = html => checked([...visible(html).matchAll(/<h4[^>]*>([^<]*)<\/h4>\s*<p[^>]*>\s*국회부의장\s*<\/p>/g)].map(m => ({ name: nameIn(m[1]) })), '국회부의장', 1, 2);

export function parseChair(html, committee) {
  const field = (text, name) => new RegExp(`name="${name}"[^>]*\\bvalue="([^"]*)"`).exec(text)?.[1].trim();
  const row = visible(html).split(/(?=<input\b[^>]*name="committeeName")/).find(part => field(part, 'committeeName') === committee);
  const chair = row && field(row, 'charmn');
  if (chair == null) throw new Error(`${committee} 위원장 칸을 찾지 못했습니다.`);
  if (!chair) return [];
  const [, name, party] = /^([^(]+?)\s*(?:\(([^)]*)\))?$/.exec(chair) ?? [];
  return checked([{ name: (name ?? '').replace(/\s/g, ''), ...(party ? { party } : {}) }], committee, 1, 1);
}

const ASSEMBLY = 'https://www.assembly.go.kr/portal/';
const COURT = 'https://www.ccourt.go.kr/site/';
// termYears: 임기가 정해진 자리. assembly: 국회의원만 맡는 자리
export const SHARED_SEATS = [
  { officeId: 'supreme-justice', termYears: 6, url: 'https://sc.scourt.go.kr/supreme/news/ChfJusticeListAction.work?gubun=705&top=Y', source: '대법원 · 현직 대법관 명단', parse: parseSupreme },
  { officeId: 'constitutional-justice', termYears: 6, url: `${COURT}kor/06/10602010000002020100509.jsp`, source: '헌법재판소 · 현직 재판관 소개', parse: parseConstitutional,
    startsUrl: `${COURT}history/02/10201000000002020101203.jsp`, parseStarts: parseInaugurations },
  { officeId: 'deputy-speaker', assembly: true, url: `${ASSEMBLY}main/contents.do?menuNo=600261`, source: '국회 · 국회부의장 소개', parse: parseDeputies },
  { officeId: 'budget-accounts-chair', assembly: true, url: `${ASSEMBLY}cnts/cntsCont/dataA.do?cntsDivCd=CMMIT&menuNo=600238`, source: '국회 · 위원회 현황', parse: html => parseChair(html, '예산결산특별위원회') },
  // 위원회 이름은 공식 이름 그대로 적는다. 이름이 바뀌면 칸을 찾지 못해 작업이 실패로 알려진다.
  ...Object.entries({ 'education-chair': '교육위원회', 'agriculture-oceans-chair': '농림축산식품해양수산위원회', 'trade-smes-chair': '산업통상자원중소벤처기업위원회',
    'health-welfare-chair': '보건복지위원회', 'climate-labor-chair': '기후에너지환경노동위원회' }).map(([officeId, committee]) => ({ officeId, assembly: true,
    url: `${ASSEMBLY}cnts/cntsCont/dataA.do?cntsDivCd=CMMIT&menuNo=600238`, source: '국회 · 위원회 현황', parse: html => parseChair(html, committee) }))
];
const rule = id => SHARED_SEATS.find(s => s.officeId === id);
const listed = seat => seat.people.map(p => p.name).sort();

/** 기억한 명단과 달라진 자리를 고른다. 다른 날에도 같은 명단이면 ready, 처음 봤으면 pending에 적는다. */
export function decideShared(seats, memory, pending, today) {
  const result = { ready: [], held: [], pending: { ...pending } };
  for (const seat of seats) {
    const now = listed(seat), before = memory?.[seat.key];
    if (!before || before.join() === now.join()) { delete result.pending[seat.key]; continue; }
    const old = result.pending[seat.key];
    const since = old?.people.join() === now.join() ? old.since : today;
    result.pending[seat.key] = { people: now, since };
    if (since >= today) continue;
    const gone = before.filter(name => !now.includes(name));
    if (gone.length > Math.max(2, before.length / 3)) result.held.push({ ...seat, reason: `${before.length}명 가운데 ${gone.length}명이 한꺼번에 사라짐` });
    else result.ready.push({ ...seat, since });
  }
  return result;
}

const JUDICIAL = /^(?:judiciary|constitutional-court)$|-court(?:-|$)/;
/** seats: 이번에 읽힌 자리, state: { memory, pending }. catalog를 고치고 다음 기억을 돌려준다. */
export function settleShared(catalog, seats, state, { today, members }) {
  const { ready, held, pending } = decideShared(seats, state.memory, state.pending ?? {}, today);
  const offices = new Map(catalog.offices.map(o => [o.id, o]));
  const judicial = p => catalog.terms.some(t => t.personId === p.id && JUDICIAL.test(offices.get(t.officeId)?.organizationId));
  const memberFor = ({ name, party }) => {
    const same = members.filter(m => m.name === name), ours = same.length > 1 && party ? same.filter(m => m.party === party) : same;
    return ours.length === 1 ? ours[0] : null;
  };
  const memory = { ...state.memory }, applied = [], added = [];
  for (const seat of seats) if (!memory[seat.key]) memory[seat.key] = listed(seat);
  for (const seat of ready) {
    const { assembly, termYears, source, url } = rule(seat.officeId), sourceId = `shared-seat-${seat.officeId}-${today}`;
    const before = state.memory[seat.key];
    const unsure = assembly ? seat.people.filter(p => !before.includes(p.name) && !memberFor(p)) : [];
    if (unsure.length) { held.push({ ...seat, reason: `${unsure.map(p => p.name).join(', ')}을(를) 국회의원 명부에서 한 사람으로 정할 수 없음` }); continue; }
    const leavesOn = term => {
      const last = shift(seat.since, -1);
      if (!termYears || !term.startsOn) return last;
      const expiry = shift(`${Number(term.startsOn.slice(0, 4)) + termYears}${term.startsOn.slice(4)}`, -1);
      return expiry < last && Date.parse(last) - Date.parse(expiry) <= 60 * 86_400_000 ? expiry : last;
    };
    const belongs = assembly ? p => memberFor(seat.people.find(x => x.name === p.name) ?? p)?.id === p.assemblyMemberId : judicial;
    const result = applyRoster(catalog, [{ ...seat, sourceId, leavesOn }], state.memory, { today, belongs, flagNamesakes: true });
    if (result.skipped.length) { held.push({ ...seat, reason: '이름이 같은 사람이 여럿 등록돼 있어 누구인지 정할 수 없음' }); continue; }
    memory[seat.key] = snapshot([seat])[seat.key];
    delete pending[seat.key];
    applied.push(...result.applied);
    added.push(...result.added);
    if (assembly) for (const person of result.added) person.assemblyMemberId = memberFor(seat.people.find(p => p.name === person.name)).id;
    // 법원장이던 사람이 대법관이나 재판관이 되면 앞자리는 비운다.
    if (!assembly) for (const { personId, startsOn } of result.applied.flatMap(a => a.joined)) for (const term of catalog.terms) {
      if (term.personId === personId && !term.endsOn && term.officeId !== seat.officeId && /법원장$/.test(offices.get(term.officeId).title)) {
        leaveOffice(catalog, term.officeId, personId, shift(startsOn ?? seat.since, -1), sourceId, today);
      }
    }
    if (result.applied.length) catalog.sources.push({ id: sourceId, kind: 'official', title: `${source} (${today} 확인)`, url, datedOn: today });
  }
  return { memory, pending, held, applied, added };
}

export function renderShared(catalog, seats, { pending, held, applied }, failures, today) {
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const title = id => catalog.offices.find(o => o.id === id).title;
  const link = seat => `[공식 명단](${rule(seat.officeId)?.url})`;
  const lines = held.map(seat => `- **${title(seat.officeId)}**: ${link(seat)}이 바뀌었지만 자동으로 고치지 않음: ${seat.reason}`);
  for (const seat of seats) {
    if (pending[seat.key]) continue;
    const official = listed(seat), ours = catalog.terms.filter(t => t.officeId === seat.officeId && !t.endsOn).map(t => people.get(t.personId)).sort();
    const only = (a, b) => a.filter(name => !b.includes(name)).join(', ') || '없음';
    if (official.join() !== ours.join()) lines.push(`- **${title(seat.officeId)}**: ${link(seat)}과 다름 (명단에만 있음: ${only(official, ours)}, 사이트에만 있음: ${only(ours, official)})`);
  }
  const waiting = Object.entries(pending).filter(([key]) => !held.some(h => h.key === key)).map(([key, p]) => `- ${title(key)}: 바뀐 명단을 ${p.since}에 처음 봄. 내일도 같으면 반영`);
  const fingerprint = createHash('sha256').update([...lines].sort().join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 여러 명이 함께 맡는 자리\n\n${seats.length}자리 확인, 자동 반영 ${applied.length}건, 확인 필요 ${lines.length}건, 읽지 못함 ${failures.length}건 (${today})\n`
      + [...applied.map(a => `\n- 반영: ${a.text}`), ...waiting.map(l => `\n${l}`), ...lines.map(l => `\n${l}`), ...failures.map(f => `\n- 읽지 못함: ${f}`)].join('') + '\n',
    issue: lines.length ? `대법관, 헌법재판관, 국회부의장, 국회 위원장의 공식 명단이 사이트와 다르지만 자동으로 정하지 못했습니다.\n\n${lines.join('\n')}\n\n`
      + `차이가 없어지면 자동으로 닫힙니다.\n\n<!-- shared-seats:${fingerprint} -->\n` : null
  };
}
