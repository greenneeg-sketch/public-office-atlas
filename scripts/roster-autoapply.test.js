import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoster, confirmNominees, snapshot } from '../src/roster-autoapply.js';

const base = () => ({
  sources: [{ id: 'chart', url: 'https://example.kr/chart' }, { id: 'photo1', url: 'https://x/view.do?prsnMngNo=1' }],
  offices: [{ id: 'coal', title: '석탄공업상' }, { id: 'edu', title: '교육상' }, { id: 'member', title: '위원' }],
  people: [{ id: 'p1', name: '리영철', photo: { sourceId: 'photo1' } }, { id: 'p2', name: '김하나', portalId: '2' }, { id: 'p3', name: '박두리', portalId: '3' }],
  terms: [['coal', 'p1'], ['edu', 'p2'], ['member', 'p2'], ['member', 'p3']].map(([officeId, personId]) =>
    ({ officeId, personId, startsOn: '2026-03-22', endsOn: null, lastVerifiedOn: '2026-12-01', sourceIds: ['chart'], verificationSourceIds: [] }))
});
const seat = (key, ...people) => ({ officeId: key, key, sourceId: 'chart', people: people.map(([name, no]) => ({ name, no })) });
const before = [seat('coal', ['리영철', '1']), seat('edu', ['김하나', '2']), seat('member', ['김하나', '2'], ['박두리', '3'])];
const run = (seats, catalog = base(), previous = snapshot(before)) =>
  ({ catalog, ...applyRoster(catalog, seats, previous, { today: '2027-01-05' }) });
const holders = (catalog, id) => catalog.terms.filter(t => t.officeId === id && !t.endsOn).map(t => t.personId);

test('공식 명단에서 바뀐 자리만 바꾸고 전임자는 추정 종료일로 닫는다', () => {
  const { catalog, applied } = run([seat('coal', ['박두리', '3']), ...before.slice(1)]);
  assert.deepEqual(holders(catalog, 'coal'), ['p3']);
  assert.deepEqual(holders(catalog, 'member'), ['p2', 'p3']);
  const old = catalog.terms[0];
  assert.deepEqual([old.endsOn, old.endsOnEstimated], ['2027-01-04', true]);
  const added = catalog.terms.at(-1);
  assert.deepEqual([added.firstVerifiedOn, added.startsOn, added.sourceIds], ['2027-01-05', undefined, ['chart']]);
  assert.equal(applied.length, 1);
});

test('공식 명단이 그대로면 먼저 고친 데이터를 옛 사람으로 되돌리지 않는다', () => {
  const catalog = base();
  catalog.terms[0].personId = 'p3';
  const { applied } = run(before, catalog);
  assert.deepEqual(holders(catalog, 'coal'), ['p3']);
  assert.deepEqual(applied, []);
});

test('이름이 같아도 인물 번호가 다르면 새 인물로 등록한다', () => {
  const { catalog, added } = run([before[0], seat('edu', ['리영철', '9']), before[2]]);
  const [id] = holders(catalog, 'edu');
  assert.notEqual(id, 'p1');
  assert.equal(catalog.people.find(p => p.id === id).portalId, '9');
  assert.equal(added.length, 1);
  assert.deepEqual(holders(catalog, 'coal'), ['p1']);
});

test('여러 명이 맡는 자리는 빠진 사람과 들어온 사람만 바꾼다', () => {
  const { catalog } = run([before[0], before[1], seat('member', ['박두리', '3'], ['새사람', '8'])]);
  assert.deepEqual(catalog.terms.filter(t => t.officeId === 'member' && t.endsOn).map(t => t.personId), ['p2']);
  assert.equal(holders(catalog, 'member').length, 2);
  assert.ok(holders(catalog, 'member').includes('p3'));
});

test('공석이라고 적힌 자리만 비우고, 사라진 자리는 건드리지 않는다', () => {
  const { catalog } = run([seat('coal'), before[2]]);
  assert.deepEqual(holders(catalog, 'coal'), []);
  assert.equal(catalog.offices[0].vacant, true);
  assert.deepEqual(holders(catalog, 'edu'), ['p2']);
});

test('번호가 없는 이름이 여러 사람과 같으면 고르지 않고 건너뛴다', () => {
  const catalog = base();
  catalog.people.push({ id: 'p9', name: '박두리', portalId: '33' });
  const { skipped } = run([seat('coal', ['박두리', null]), ...before.slice(1)], catalog);
  assert.deepEqual(holders(catalog, 'coal'), ['p1']);
  assert.equal(skipped.length, 1);
  assert.deepEqual(snapshot([seat('coal', ['박두리', null])], { previous: snapshot(before), skipped }).coal, ['리영철:1']);
});

test('번호를 모르는 같은 이름은 합치지 않고 새로 등록해 확인 목록에 남긴다', () => {
  const catalog = base();
  delete catalog.people[1].portalId;
  const { added, skipped } = run([seat('coal', ['김하나', '7']), ...before.slice(1)], catalog);
  assert.deepEqual([added[0].portalId, added[0].identityReviewIds, skipped], ['7', ['p2'], []]);
});

test('절반 넘게 바뀌면 페이지 이상으로 보고 아무것도 고치지 않는다', () => {
  const catalog = base();
  const many = Array.from({ length: 30 }, (_, i) => seat(`s${i}`, ['김하나', '2']));
  const other = many.map((s, i) => i < 16 ? { ...s, people: [{ name: '박두리', no: '3' }] } : s);
  const text = JSON.stringify(catalog);
  assert.throws(() => run(other, catalog, snapshot(many)), /16/);
  assert.equal(JSON.stringify(catalog), text);
});

test('첫 실행은 명단을 기억만 한다', () => {
  const { applied, catalog } = run([seat('coal', ['박두리', '3'])], base(), null);
  assert.deepEqual(applied, []);
  assert.deepEqual(holders(catalog, 'coal'), ['p1']);
});

test('사진이 없는 현직자의 인물 번호를 적어 두어 다음 이동 때 알아본다', () => {
  const catalog = base();
  delete catalog.people[1].portalId;
  applyRoster(catalog, before, null, { today: '2027-01-05' });
  assert.equal(catalog.people[1].portalId, '2');
  assert.equal(catalog.people[0].portalId, undefined);
  const { skipped } = run([seat('coal', ['김하나', '2']), ...before.slice(1)], catalog);
  assert.deepEqual([skipped, holders(catalog, 'coal')], [[], ['p2']]);
});

test('같은 명단으로 두 번 돌려도 한 번만 바뀐다', () => {
  const seats = [seat('coal', ['새사람', '8']), ...before.slice(1)];
  const { catalog } = run(seats);
  const text = JSON.stringify(catalog);
  applyRoster(catalog, seats, snapshot(seats), { today: '2027-01-06' });
  assert.equal(JSON.stringify(catalog), text);
});

test('내정자가 회의 뒤에도 기구도에 있으면 내정 표시를 지운다', () => {
  const catalog = base();
  Object.assign(catalog.terms[0], { startsOn: undefined, label: '전원회의에서 내정', appointmentAnnouncedOn: '2026-12-22', firstVerifiedOn: '2026-12-22' });
  assert.deepEqual(confirmNominees(catalog, before, '2026-03-22', '2026-12-30'), []);
  assert.equal(confirmNominees(catalog, before, '2026-12-28', '2026-12-30').length, 1);
  assert.equal(catalog.terms[0].label, undefined);
  assert.equal(catalog.terms[0].lastVerifiedOn, '2026-12-30');
});
