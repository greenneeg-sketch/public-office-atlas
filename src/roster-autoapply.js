// 정부가 공개한 명단(통일부 권력기구도, 청와대 비서관급 명단)에서 바뀐 자리를 catalog에 반영한다.
// 지난번에 읽은 명단과 견줘 공식 명단이 실제로 바뀐 자리만 고친다. 공식 명단은 보도보다 늦을 수 있어,
// 명단이 그대로인데 catalog와 다르면 먼저 반영된 새 인사로 보고 되돌리지 않는다.
import { closeTerm } from './appointment-autoapply.js';

const MASS_CHANGE = 0.5;
const entry = person => person.no ? `${person.name}:${person.no}` : person.name;
const entries = seat => seat.people.map(entry).sort();
// 보류한 자리는 지난 기억을 남겨 다음 실행에서 다시 시도한다.
export const snapshot = (seats, { previous = {}, skipped = [] } = {}) => Object.fromEntries(seats
  .map(seat => [seat.key, skipped.some(s => s.key === seat.key) ? previous[seat.key] : entries(seat)]).sort(([a], [b]) => (a < b ? -1 : 1)));

const numberField = no => (no.startsWith('Q') ? 'wikidataId' : 'portalId');
const spaceless = name => name.replace(/\s/g, '');
const dayBefore = iso => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);

// 인물 고유 번호: 북한정보포털 번호(사진 출처 주소에도 적혀 있다)나 위키데이터 번호(Q로 시작)
export function portalNumbers(catalog) {
  const urls = new Map(catalog.sources.map(s => [s.id, s.url]));
  return new Map(catalog.people.map(p => [p.id, p.portalId ?? p.wikidataId ?? urls.get(p.photo?.sourceId)?.match(/prsnMngNo=(\d+)/)?.[1]]).filter(([, no]) => no));
}

// seats: [{ officeId, key, sourceId, people: [{ name, no }] }], previous: 지난번 snapshot
// belongs: 번호가 없는 이름을 이 명단의 사람과 잇는 조건, flagNamesakes: 이름이 같은 다른 인물을 동명이인 확인 목록에 남길지
export function applyRoster(catalog, seats, previous, { today, belongs = () => true, flagNamesakes = false }) {
  const result = { applied: [], added: [], skipped: [] };
  if (!previous) { rememberNumbers(catalog, seats); return result; }
  const changed = seats.filter(seat => previous[seat.key] && previous[seat.key].join() !== entries(seat).join());
  if (changed.length > Math.max(10, seats.length * MASS_CHANGE)) {
    throw new Error(`명단 ${seats.length}자리 중 ${changed.length}자리가 한꺼번에 바뀌어 반영하지 않았습니다. 페이지를 확인하세요.`);
  }
  const numbers = portalNumbers(catalog);
  const find = ({ name, no }) => {
    if (no) {
      const known = catalog.people.find(p => numbers.get(p.id) === no);
      if (known) return [known];
    }
    return catalog.people.filter(p => spaceless(p.name) === spaceless(name) && !(no && numbers.has(p.id)) && belongs(p));
  };
  for (const seat of changed) {
    const matches = seat.people.map(person => {
      const found = find(person);
      // 번호를 모르는 같은 이름은 지금 그 자리에 있는 사람일 때만 같은 사람으로 본다.
      const same = found.filter(p => !person.no || numbers.has(p.id) || catalog.terms.some(t => t.personId === p.id && t.officeId === seat.officeId));
      return { found: same, namesakes: same.length ? [] : found };
    });
    // 번호가 없어 누구인지 가릴 수 없으면 고르지 않는다. 차이는 검토 이슈에 남는다.
    if (matches.some(({ found }) => found.length > 1)) {
      result.skipped.push(seat);
      continue;
    }
    const people = matches.map(({ found, namesakes: unsure }, i) => {
      const { name, no } = seat.people[i];
      let person = found[0];
      if (!person) {
        const id = no ? `${no.startsWith('Q') ? 'wikidata' : 'kp-portal'}-${no}` : `roster-${seat.officeId}-${today.replaceAll('-', '')}${i ? `-${i + 1}` : ''}`;
        person = { id, name, relatedSourceIds: [seat.sourceId] };
        const namesakes = flagNamesakes ? catalog.people.filter(p => spaceless(p.name) === spaceless(name)) : unsure;
        if (namesakes.length) person.identityReviewIds = namesakes.map(p => p.id);
        catalog.people.push(person);
        result.added.push(person);
      }
      if (no && !numbers.has(person.id)) { person[numberField(no)] = no; numbers.set(person.id, no); }
      return person;
    });
    const wanted = new Set(people.map(p => p.id));
    const open = catalog.terms.filter(t => t.officeId === seat.officeId && !t.endsOn);
    const leaving = open.filter(t => !wanted.has(t.personId));
    const joining = people.filter(p => !open.some(t => t.personId === p.id));
    if (!leaving.length && !joining.length) continue;
    for (const term of leaving) closeTerm(term, seat.leavesOn?.(term) ?? dayBefore(seat.startsOn ?? today), seat.sourceId);
    // 여러 명이 함께 맡는 자리는 사람마다 취임일이 다르다.
    const startOf = person => seat.people[people.indexOf(person)].startsOn ?? seat.startsOn;
    for (const person of joining) catalog.terms.push({ officeId: seat.officeId, personId: person.id,
      ...(startOf(person) ? { startsOn: startOf(person) } : { firstVerifiedOn: today }), ...(seat.label ? { label: seat.label } : {}),
      endsOn: null, lastVerifiedOn: today, sourceIds: [seat.sourceId], verificationSourceIds: [seat.sourceId] });
    // 직책의 확인일만 오늘로 바꾸면, 함께 맡은 나머지 사람이 확인일이 지난 것으로 보여 화면에서 사라진다.
    for (const term of open) if (!term.endsOn) {
      term.lastVerifiedOn = today;
      term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), seat.sourceId])];
    }
    const office = catalog.offices.find(o => o.id === seat.officeId);
    office.asOf = today;
    if (people.length) delete office.vacant; else office.vacant = true;
    const names = list => list.map(id => catalog.people.find(p => p.id === id).name).join(', ') || '없음';
    result.applied.push({ officeId: seat.officeId, sourceId: seat.sourceId, joined: joining.map(p => ({ personId: p.id, startsOn: startOf(p) })),
      text: `${office.title}: ${names(leaving.map(t => t.personId))} → ${names(joining.map(p => p.id))}` });
  }
  rememberNumbers(catalog, seats);
  return result;
}

// 공식 자료에 지금도 그대로 있는 현직자의 확인일을 오늘로 올린다. 날마다 고치지 않도록 확인한 지 every일이 지난 자리만 고친다.
// seats: 이번에 실제로 읽은 자리 [{ officeId, people: [{ name, no }] }]
export function confirmHolders(catalog, seats, today, every = 7) {
  const old = new Date(Date.parse(today) - every * 86_400_000).toISOString().slice(0, 10);
  const people = new Map(catalog.people.map(p => [p.id, p])), numbers = portalNumbers(catalog);
  const listed = Map.groupBy(seats, seat => seat.officeId);
  let count = 0;
  for (const term of catalog.terms) {
    if (term.endsOn || term.endsBefore || term.electionOnly || !(term.lastVerifiedOn <= old)) continue;
    const person = people.get(term.personId), no = numbers.get(term.personId);
    const same = p => (p.no && no ? p.no === no : spaceless(p.name) === spaceless(person.name));
    if (!listed.get(term.officeId)?.some(seat => seat.people.some(same))) continue;
    term.lastVerifiedOn = today;
    count++;
  }
  return count;
}

// 사진이 없어 번호를 모르는 현직자에게 명단의 번호를 적어 둔다. 자리를 옮겨도 같은 사람임을 안다.
function rememberNumbers(catalog, seats) {
  const numbers = portalNumbers(catalog);
  const used = new Set(numbers.values());
  for (const seat of seats) for (const { name, no } of seat.people) {
    if (!no || used.has(no)) continue;
    const holders = catalog.people.filter(p => !numbers.has(p.id) && spaceless(p.name) === spaceless(name)
      && catalog.terms.some(t => t.officeId === seat.officeId && t.personId === p.id && !t.endsOn));
    if (holders.length !== 1) continue;
    holders[0][numberField(no)] = no;
    numbers.set(holders[0].id, no);
    used.add(no);
  }
}

// 내정된 사람이 다음 최고인민회의 결과를 반영한 기구도에도 그대로 있으면 내정 표시를 지운다.
export const isNominee = term => /내정/.test(term.label ?? '');
export function confirmNominees(catalog, seats, session, today) {
  const confirmed = [];
  for (const seat of seats) for (const term of catalog.terms) {
    if (term.officeId !== seat.officeId || term.endsOn || !isNominee(term) || !(term.appointmentAnnouncedOn < session)) continue;
    const person = catalog.people.find(p => p.id === term.personId);
    if (!seat.people.some(p => spaceless(p.name) === spaceless(person.name))) continue;
    delete term.label;
    term.lastVerifiedOn = today;
    term.verificationSourceIds = [...new Set([...term.verificationSourceIds, seat.sourceId])];
    confirmed.push({ officeId: seat.officeId, sourceId: seat.sourceId,
      text: `${catalog.offices.find(o => o.id === seat.officeId).title}: ${person.name} 내정에서 확정` });
  }
  return confirmed;
}
