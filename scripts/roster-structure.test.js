import test from 'node:test';
import assert from 'node:assert/strict';
import { officeholdersOn } from '../src/catalog.js';
import { applyRoster, snapshot } from '../src/roster-autoapply.js';
import { settleStructure, settling } from '../src/roster-structure.js';
import { newSecretary, rosterList, rosterSeats } from './secretariat-roster.js';
import { chartList, chartSeats, newChartOffice } from './north-korea-chart.js';

const POSTS = [['총무비서관', 'chief', '가나다'], ['연설비서관', 'chief', '나나다'], ['정무비서관', 'political', '다나다'], ['정무기획비서관', 'political', '라나다'], ['교육비서관', 'social', '마나다'],
  ...Array.from({ length: 20 }, (_, i) => [`예비${'가나다라마바사아자차카타파하거너더러머버'[i]}비서관`, 'social', `김${'가나다라마바사아자차카타파하거너더러머버'[i]}다`])];
const world = () => ({ demo: false, asOf: '2026-12-01', organizations: [{ id: 'executive', name: '행정부', kind: 'x' }], sources: [{ id: 's', title: 's', url: 'https://s' }, { id: 'now', title: 'n', url: 'https://n' }],
  offices: [{ id: 'chief', organizationId: 'executive', title: '대통령비서실장', parentId: null }, { id: 'political', organizationId: 'executive', title: '정무수석비서관', parentId: 'chief' }, { id: 'social', organizationId: 'executive', title: '사회수석비서관', parentId: 'chief' },
    ...POSTS.map(([title, parentId], i) => ({ id: `o${i}`, organizationId: 'executive', title, parentId, asOf: '2026-12-01' }))],
  people: POSTS.map(([, , name], i) => ({ id: `p${i}`, name, relatedSourceIds: [] })),
  terms: POSTS.map((_, i) => ({ officeId: `o${i}`, personId: `p${i}`, startsOn: '2026-01-01', endsOn: null, lastVerifiedOn: '2026-12-01', sourceIds: ['s'], verificationSourceIds: [] })) });
const rowsOf = posts => posts.map(([title, , name]) => ({ title, name }));

// 하루치 점검: 구조를 정한 뒤 사람을 반영한다.
function day(state, posts, today) {
  const { catalog } = state;
  const rows = rowsOf(posts);
  const listed = rosterList(rows, catalog);
  const done = settleStructure(catalog, listed, state.memory, state.pending, { today, sourceId: () => 'now', create: seat => newSecretary(seat, listed, catalog) });
  const seats = rosterSeats(rows, catalog).map(s => ({ ...s, sourceId: 'now' }));
  const result = applyRoster(catalog, seats, done.memory, { today });
  state.memory = { ...done.memory, ...snapshot(seats, { previous: done.memory, skipped: result.skipped }) };
  state.pending = done.pending;
  return { ...done, applied: [...done.applied, ...result.applied] };
}
const start = () => { const state = { catalog: world(), pending: {} }; state.memory = snapshot(rosterSeats(rowsOf(POSTS), state.catalog)); return state; };
const office = (state, title) => state.catalog.offices.find(o => o.title === title);
const holders = (state, title) => state.catalog.terms.filter(t => t.officeId === office(state, title)?.id && !t.endsOn).map(t => state.catalog.people.find(p => p.id === t.personId).name);

test('새 직책은 이튿날에도 명단에 있을 때 사람과 함께 등록한다', () => {
  const state = start(), posts = POSTS.toSpliced(4, 0, ['정책조정비서관', '', '박새로']);
  assert.deepEqual(day(state, posts, '2026-12-10').applied, []);
  assert.equal(office(state, '정책조정비서관'), undefined);
  assert.deepEqual(day(state, posts, '2026-12-10').applied, [], '같은 날 다시 돌아도 기다린다');
  day(state, posts, '2026-12-11');
  assert.deepEqual(holders(state, '정책조정비서관'), ['박새로']);
  assert.equal(office(state, '정책조정비서관').structureFrom, '2026-12-10');
  assert.equal(office(state, '정책조정비서관').parentId, 'chief', '앞뒤 자리의 상급자가 다르면 비서실장 아래에 둔다');
  assert.deepEqual([state.pending, day(state, posts, '2026-12-12').applied], [{}, []]);
});

test('앞뒤 자리의 상급자가 같으면 새 직책도 그 아래에 둔다', () => {
  const state = start(), posts = POSTS.toSpliced(3, 0, ['정무협력비서관', '', null]);
  day(state, posts, '2026-12-10'); day(state, posts, '2026-12-11');
  assert.equal(office(state, '정무협력비서관').parentId, 'political');
  assert.equal(office(state, '정무협력비서관').vacant, true);
});

test('하루만 사라졌다 돌아오면 아무것도 바꾸지 않는다', () => {
  const state = start(), before = JSON.stringify(state.catalog);
  day(state, POSTS.toSpliced(4, 1), '2026-12-10');
  day(state, POSTS, '2026-12-11');
  day(state, POSTS.toSpliced(4, 1), '2026-12-12');
  assert.equal(JSON.stringify(state.catalog), before);
});

test('이틀 이어서 사라진 직책은 지우지 않고 끝난 날을 적는다. 지난 날짜로는 그대로 보인다', () => {
  const state = start(), posts = POSTS.toSpliced(4, 1);
  day(state, posts, '2026-12-10'); day(state, posts, '2026-12-11');
  assert.equal(office(state, '교육비서관').structureUntil, '2026-12-09');
  assert.deepEqual(holders(state, '교육비서관'), []);
  const shown = (date, latest) => officeholdersOn(state.catalog, date, latest, Date.parse('2026-12-20')).some(o => o.title === '교육비서관');
  assert.equal(shown('2026-12-01', true), false);
  assert.equal(shown('2026-11-30', false), true);
  day(state, POSTS, '2026-12-20'); day(state, POSTS, '2026-12-21');
  assert.equal(office(state, '교육비서관').structureUntil, undefined, '다시 나타나면 되살린다');
  assert.deepEqual(holders(state, '교육비서관'), ['마나다']);
  assert.equal(state.catalog.terms.length, POSTS.length);
});

test('같은 사람이 맡은 비슷한 이름으로 바뀌면 같은 직책의 새 이름으로 본다', () => {
  const state = start(), posts = POSTS.with(3, ['정무기획조정비서관', '', '라나다']);
  day(state, posts, '2026-12-10'); day(state, posts, '2026-12-11');
  assert.equal(office(state, '정무기획조정비서관').id, 'o3');
  assert.deepEqual(office(state, '정무기획조정비서관').aliases, ['정무기획비서관']);
  assert.equal(state.catalog.terms[3].endsOn, null);
  const now = officeholdersOn(state.catalog, '2026-12-01', true, Date.parse('2026-12-11')).find(o => o.id === 'o3');
  assert.deepEqual(now.holders.map(h => h.name), ['라나다'], '화면에 공석으로 보이지 않는다');
  assert.deepEqual(day(state, posts, '2026-12-12').applied, []);
  day(state, POSTS, '2026-12-13'); day(state, POSTS, '2026-12-14');
  assert.equal(state.catalog.offices.find(o => o.id === 'o3').title, '정무기획비서관', '옛 이름으로 돌아와도 폐지로 보지 않는다');
  assert.deepEqual(holders(state, '정무기획비서관'), ['라나다']);
});

test('직책이 없어진 사람이 새 직책으로 옮기면 같은 사람으로 잇는다', () => {
  const state = start(), posts = POSTS.with(4, ['미래인재비서관', '', '마나다']);
  day(state, posts, '2026-12-10'); day(state, posts, '2026-12-11');
  assert.equal(office(state, '교육비서관').structureUntil, '2026-12-09');
  assert.deepEqual(holders(state, '미래인재비서관'), ['마나다']);
  assert.equal(state.catalog.people.length, POSTS.length);
});

test('한꺼번에 많이 바뀌면 명단을 잘못 읽은 것으로 보고 구조를 고치지 않는다', () => {
  const state = start(), before = JSON.stringify(state.catalog), posts = POSTS.slice(0, 15);
  day(state, posts, '2026-12-10');
  const { held } = day(state, posts, '2026-12-11');
  assert.equal(held.length, 10);
  assert.equal(JSON.stringify(state.catalog), before);
});

test('오늘 처음 본 차이는 알리지 않고, 보류한 차이만 이튿날 알린다', () => {
  const findings = [{ type: 'missing', key: '새비서관' }, { type: 'changed', key: '새비서관' }, { type: 'missing', key: '묵은비서관' }];
  const pending = { 새비서관: { type: 'new', since: '2026-12-10' }, 묵은비서관: { type: 'new', since: '2026-12-09' } };
  assert.deepEqual(settling(findings, pending, '2026-12-10'), findings.slice(1));
});

test('북한 기구도의 새 성·부·위원회는 직책 이름을 만들어 등록하고, 처음 보는 묶음은 남긴다', () => {
  const catalog = { offices: [{ id: 'nk-cabinet-ministry-1', organizationId: 'cabinet-nk', title: '외무상' }, { id: 'nk-party-dept-1', organizationId: 'workers-party', title: '당 선전선동부장' },
    { id: 'nk-mass-1', organizationId: 'nk-mass-organizations', title: '조선직업총동맹 중앙위원회 위원장' }, { id: 'nk-spa-budget-chair', organizationId: 'supreme-peoples-assembly', title: '예산위원회 위원장' }] };
  const make = (key, title) => newChartOffice({ key, title, post: title.split(' ').slice(1).join(' '), page: 'state' }, catalog, '2026-12-11');
  assert.deepEqual([make('내각/우주공업성', '내각 우주공업성').title, make('내각/우주공업성', '내각 우주공업성').organizationId], ['우주공업상', 'cabinet-nk']);
  assert.equal(make('내각/국가관광위원회', '내각 국가관광위원회').title, '국가관광위원장');
  assert.equal(make('전문부서/관광부', '전문부서 관광부').title, '당 관광부장');
  assert.equal(make('외곽기구/조선빙상협회위원장', '외곽기구 조선빙상협회 위원장').title, '조선빙상협회 위원장');
  assert.equal(make('예산위원회/서기', '예산위원회 서기').title, '예산위원회 서기');
  assert.equal(newChartOffice({ key: '내각/우주공업성', title: '내 각 우주공업성', post: '우주공업성', page: 'state' }, catalog).title, '우주공업상', '기구도는 내 각처럼 띄어 적는다');
  assert.equal(make('우주위원회/위원장', '우주위원회 위원장'), null);
  assert.equal(make('내각/새조직', '내각 새조직'), null);
  const office = { ...make('내각/우주공업성', '내각 우주공업성') };
  catalog.offices.push(office);
  const seats = new Map([['내각/우주공업성', { title: '내각 우주공업성', page: 'state', people: [{ name: '김', no: '1' }] }]]);
  assert.deepEqual(chartSeats(seats, catalog).map(s => s.officeId), [office.id]);
  assert.equal(chartList(seats, catalog)[0].office, office);
});
