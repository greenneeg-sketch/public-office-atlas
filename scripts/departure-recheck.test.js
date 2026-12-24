import test from 'node:test';
import assert from 'node:assert/strict';
import { departureIn, formerIn, liftedIn, reinstatedIn } from '../src/headline-match.js';
import { applyActing, applyPartyLeadership, applyVacancy } from '../src/extended-autoapply.js';
import { judgeDeparture, judgeParty, recentDepartures, recentParty, recordDeparture, undoDeparture, undoParty } from '../src/departure-recheck.js';

const kw = ['병무청장'], name = '김현직';
const said = (title, day, outlets = ['연합뉴스', 'KBS'], hour = '03') => outlets.map(o => ({ title: `${title} - ${o}`, link: `https://x/${o}`, date: new Date(`2026-12-${day}T${hour}:00:00Z`) }));
const base = () => ({
  organizations: [{ id: 'mma', name: '병무청' }],
  offices: [{ id: 'mma-head', organizationId: 'mma', title: '병무청장' }, { id: 'deputy', organizationId: 'mma', title: '병무청 차장' }],
  people: [{ id: 'now', name, relatedSourceIds: [] }, { id: 'dep', name: '박차장', relatedSourceIds: [] }],
  sources: [{ id: 's', title: '취임', url: 'https://s' }],
  terms: [{ officeId: 'mma-head', personId: 'now', startsOn: '2025-01-01', endsOn: null, lastVerifiedOn: '2026-12-01', sourceIds: ['s'], verificationSourceIds: [] },
    { officeId: 'deputy', personId: 'dep', startsOn: '2025-01-01', endsOn: null, sourceIds: ['s'], verificationSourceIds: [] }]
});
const leave = (c, type = 'resignation', on = '2026-12-10') => applyVacancy(c, { type, officeId: 'mma-head', title: '병무청장', name, effectiveOn: on, articles: said('x', 10) });
const act = (c, who = '최대행', on = '2026-12-10') => applyActing(c, { officeId: 'mma-head', title: '병무청장', name: who, actingWord: '직무대행', startsOn: on, articles: said('x', 10) });
const only = (c, today, kind) => recentDepartures(c, today).filter(e => e.kind === kind);

test('취소·반려·오보 제목을 이탈로 읽지 않는다', () => {
  for (const t of ['김현직 병무청장 해임 취소', '김현직 병무청장 별세 오보', '김현직 병무청장 사망설 확산', '김현직 병무청장 사임 번복', '김현직 병무청장 사임 보도는 오보']) assert.equal(departureIn(t, kw, name), null, t);
  assert.equal(departureIn('김현직 병무청장 별세', kw, name), 'death');
  assert.equal(departureIn('김현직 병무청장 사임', kw, name), 'resignation');
});

test('이탈이 없던 일이 됐거나 복귀한 제목만 읽는다', () => {
  for (const t of ['대통령, 김현직 병무청장 사표 반려', '김현직 병무청장 사의 철회', '김현직 병무청장 해임 취소', '김현직 병무청장 별세 보도는 오보', '김현직 병무청장 사임 번복']) assert.ok(reinstatedIn(t, kw, name), t);
  for (const t of ['김현직 병무청장 사의 철회 요구', '김현직 병무청장 해임 취소 소송', '김현직 병무청장 해임 취소 판결', '김현직 병무청장 사퇴 철회 없다', '김철수 병무청장 사표 반려', '김현직 병무청장 사의 철회하나', '김현직 병무청장 사표 반려 안 해']) assert.ok(!reinstatedIn(t, kw, name), t);
  for (const t of ['김현직 병무청장 직무 복귀', '김현직 병무청장 직무정지 효력정지 신청 인용', '탄핵 기각…김현직 병무청장 업무 복귀', '김현직 병무청장 직무정지 해제']) assert.ok(liftedIn(t, kw, name), t);
  for (const t of ['김현직 병무청장 직무정지 가처분 기각', '김현직 병무청장 직무 복귀 불투명', '김현직 병무청장 직무 복귀 촉구', '김현직 병무청장 직무정지 효력정지 신청', '김현직 병무청장 직무 복귀하나', '김현직 병무청장 직무 복귀 무산']) assert.ok(!liftedIn(t, kw, name), t);
  assert.ok(reinstatedIn('한규현 특허법원장 사표 반려', ['특허법원장'], '한규현'), '직책 이름의 법원은 판결이 아니다');
  assert.ok(!reinstatedIn('법원, 한규현 특허법원장 해임 취소', ['특허법원장'], '한규현'));
  assert.ok(formerIn('김현직 전 병무청장 검찰 출석', kw, name));
  assert.ok(formerIn('故 김현직 병무청장 영결식', kw, name));
  assert.ok(!formerIn('김현직 병무청장, 부대 방문', kw, name));
});

test('사임은 다음 날부터의 후속 보도나 이름이 빠진 공식 페이지로 확인한다', () => {
  const c = base(); leave(c);
  const [e] = only(c, '2026-12-12', 'vacancy');
  assert.equal(e.name, name);
  assert.equal(judgeDeparture(e, [], [], '2026-12-12').result, 'waiting');
  assert.equal(judgeDeparture(e, [], [], '2026-12-25').result, 'unconfirmed');
  assert.equal(judgeDeparture(e, said('김현직 전 병무청장 소환', 12), [], '2026-12-12').result, 'news');
  assert.equal(judgeDeparture(e, [], [{ url: 'u', text: '점검 중입니다' }], '2026-12-12').result, 'waiting', '점검 안내는 이름이 빠진 것이 아니다');
  assert.equal(judgeDeparture(e, [], [{ url: 'u', text: '병무청장 김현직 인사말' }], '2026-12-12').result, 'waiting');
  const v = judgeDeparture(e, [], [{ url: 'u', text: '병무청장 공석 '.padEnd(300, '가') }], '2026-12-12');
  assert.equal(v.result, 'official');
  recordDeparture(c, e, v, '2026-12-12');
  assert.equal(judgeDeparture(only(c, '2026-12-13', 'vacancy')[0], [], [], '2026-12-30').result, 'settled');
  assert.equal(c.terms[0].endsOn, '2026-12-09');
});

test('사표 반려가 두 매체에서 확인되면 되살리고 대행을 지운다', () => {
  const c = base(); leave(c); act(c, '최대행', '2026-12-11');
  const [e] = only(c, '2026-12-12', 'vacancy');
  const v = judgeDeparture(e, said('대통령, 김현직 병무청장 사표 반려', 12), [], '2026-12-12');
  assert.equal(v.result, 'cancelled');
  assert.equal(undoDeparture(c, e, v, '2026-12-12'), true);
  const term = c.terms.find(t => t.personId === 'now');
  assert.equal(term.endsOn, null);
  assert.equal(term.endsOnEstimated, undefined);
  assert.ok(!c.offices[0].vacant);
  assert.equal(c.terms.filter(t => t.officeId === 'mma-head-acting' && !t.endsOn).length, 0);
  for (const id of c.terms.flatMap(t => [...t.sourceIds, ...t.verificationSourceIds])) assert.ok(c.sources.some(s => s.id === id), id);
});

test('반려 뒤에 다시 물러났거나 매체가 한 곳이거나 자리가 채워졌으면 되살리지 않는다', () => {
  const c = base(); leave(c);
  const [e] = only(c, '2026-12-14', 'vacancy');
  const back = said('김현직 병무청장 사표 반려', 11);
  assert.equal(judgeDeparture(e, [...back, ...said('김현직 병무청장 사표 수리', 13, ['SBS'])], [], '2026-12-14').result, 'conflict');
  assert.equal(judgeDeparture(e, back.slice(0, 1), [], '2026-12-14').result, 'conflict');
  assert.equal(judgeDeparture(e, said('김현직 병무청장, 국회 출석', 13), [], '2026-12-14').result, 'conflict');
  c.offices.push({ id: 'new', organizationId: 'mma', title: '새 자리' });
  c.terms.push({ officeId: 'new', personId: 'now', startsOn: '2026-12-11', endsOn: null, sourceIds: ['s'] });
  const same = JSON.stringify(c);
  assert.equal(undoDeparture(c, e, { articles: back }, '2026-12-14'), false);
  assert.equal(JSON.stringify(c), same);
});

test('직무정지가 풀리면 표시를 지우고 대행을 끝낸다. 사람이 입력한 직무정지도 본다', () => {
  for (const auto of [true, false]) {
    const c = base();
    if (auto) leave(c, 'suspension'); else c.terms[0].status = { label: '직무정지', startsOn: '2026-10-10', sourceIds: ['s'] };
    act(c, '최대행', '2026-12-10');
    const [e] = only(c, '2026-12-20', 'suspension');
    assert.equal(judgeDeparture(e, [], [], '2026-12-30').result, auto ? 'unconfirmed' : 'settled');
    const v = judgeDeparture(e, said('김현직 병무청장 직무 복귀', 18), [], '2026-12-20');
    assert.equal(v.result, 'cancelled');
    assert.equal(undoDeparture(c, e, v, '2026-12-20'), true);
    assert.equal(c.terms[0].status, undefined);
    assert.equal(c.terms[0].endsOn, null);
    const acting = c.terms.find(t => t.officeId === 'mma-head-acting');
    assert.equal(acting.endsOn, '2026-12-17');
  }
});

test('대행은 후속 보도로 확인하고, 지정 취소면 지운다. 대행이 바뀌면 앞사람을 끝낸다', () => {
  const c = base(); leave(c, 'resignation', '2026-12-09');
  const before = structuredClone(c);
  act(c);
  const [e] = only(c, '2026-12-12', 'acting');
  assert.equal(judgeDeparture(e, said('최대행 병무청장 직무대행, 부대 방문', 12), [], '2026-12-12').result, 'news');
  const v = judgeDeparture(e, said('최대행 병무청장 직무대행 지정 철회', 12), [], '2026-12-12');
  assert.equal(v.result, 'cancelled');
  const second = structuredClone(c);
  assert.equal(undoDeparture(c, e, v, '2026-12-12'), true);
  assert.deepEqual(c.terms, before.terms);
  assert.deepEqual(c.people, before.people);
  assert.deepEqual(c.offices, before.offices);
  act(second, '이새대', '2026-12-15');
  assert.deepEqual(second.terms.filter(t => t.officeId === 'mma-head-acting').map(t => t.endsOn), ['2026-12-14', null]);
});

test('정당 지도부는 후속 보도로 확인하고 취소되면 앞사람으로 되돌린다. 같은 날 두 자리가 바뀌어도 출처가 섞이지 않는다', () => {
  const assembly = { members: [], leadership: { asOf: '2026-12-01', sources: { a: { title: 'a', url: 'https://a' } }, parties: {
    '더불어민주당': [{ title: '당대표', name: '김민석', memberId: 'm1', sourceId: 'a' }, { title: '원내대표', name: '한병도', memberId: null, sourceId: 'a' }] } } };
  const original = structuredClone(assembly);
  const change = (title, who) => ({ party: '더불어민주당', title, name: who, startsOn: '2026-12-10', articles: said(`더불어민주당 ${title}에 ${who} 선출`, 10) });
  applyPartyLeadership(assembly, change('당대표', '홍길동'));
  applyPartyLeadership(assembly, change('원내대표', '이몽룡'));
  const [chair, floor] = recentParty(assembly, '2026-12-12');
  assert.notEqual(chair.role.sourceId, floor.role.sourceId);
  assert.equal(judgeParty(chair, said('홍길동 민주당 대표, 현장 방문', 12), '2026-12-12').result, 'news');
  assert.equal(judgeParty(chair, said('홍길동 대표, 신제품 발표', 12), '2026-12-12').result, 'waiting', '정당이 없는 제목은 다른 회사의 대표일 수 있다');
  assert.equal(judgeParty(chair, said('김민석 민주당 대표, 최고위 주재', 12), '2026-12-12').result, 'conflict');
  for (const e of [chair, floor]) {
    assert.equal(judgeParty(e, said(`민주당 ${e.name} ${e.title} 선출 취소`, 12), '2026-12-12').result, 'cancelled');
    assert.equal(undoParty(assembly, e), true);
  }
  assert.deepEqual(assembly.leadership.parties, original.leadership.parties);
  assert.deepEqual(assembly.leadership.sources, original.leadership.sources);
});
