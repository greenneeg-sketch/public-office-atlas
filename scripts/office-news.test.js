import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { departureIn } from '../src/headline-match.js';
import { coverageTargets, reportRow } from './office-coverage.js';
import { needsReview } from './office-news.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const targets = coverageTargets(catalog, Date.parse('2026-12-25T09:00:00Z'));
const seat = (title, name) => targets.find(t => t.title === title && (!name || t.holders.some(h => h.name === name)));
// 등록된 사람이 바뀌어도 테스트가 흔들리지 않게 이름을 정해 둔다.
const as = (target, name) => ({ ...target, holders: [{ name, term: { sources: [], verificationSources: [] } }], serving: new Set(['한준호', '김규하']), suspended: false,
  auto: target.auto && { ...target.auto, holderName: name, vacant: false, suspended: false, actingNames: [] } });
const mayor = as(targets.find(t => t.organization === '창원시'), '강기윤');
const army = as(seat('육군참모총장'), '권대원');

test('사람이 바뀐 소식이 아닌 제목은 검토할 뉴스에서 뺀다', () => {
  for (const title of ['강기윤 창원시장, 취임 6개월 성과 공개', '김석기 전 창원시장 별세', '강기윤 창원시장, 헌병전우회 이·취임식 참석',
    '시민단체, 강기윤 창원시장 사퇴 촉구', '강기윤 창원시장, 1심서 당선무효형 피했다', '홍길동 씨, 협회 부회장 임명 및 창원시장 표창 수상']) assert.equal(needsReview(mayor, title), false, title);
  assert.equal(needsReview(army, '李대통령, 김규하 합참의장 임명안 재가…육사 47기 육군참모총장 역임'), false);
});

test('사람이 바뀌었거나 바뀔 수 있는 제목은 남긴다', () => {
  for (const title of ['강기윤 창원시장 사퇴', '강기윤 창원시장 사의 표명', '강기윤 창원시장 별세', '창원시장 권한대행에 홍길동 부시장', '창원시장 보궐선거 홍길동 당선',
    '강기윤 창원시장직 상실…대법 확정']) assert.equal(needsReview(mayor, title), true, title);
  assert.equal(needsReview(army, '육군참모총장에 홍길동 대장 내정'), true);
  assert.equal(needsReview(army, '육군참모총장 전격 해임'), true);
});

test('남의 사퇴 성명을 본인의 사퇴로 읽지 않는다', () => {
  assert.equal(departureIn('시민단체, 강기윤 창원시장 자진사퇴 성명서 발표', ['창원시장'], '강기윤'), null);
  assert.equal(departureIn('개혁신당, 조희대 대법원장 파면 저지 첫 당론 채택', ['대법원장'], '조희대'), null);
  assert.equal(departureIn('강기윤 창원시장 사퇴', ['창원시장'], '강기윤'), 'resignation');
});

test('북한 직책은 통일부 기구도의 같은 자리에 적힌 이름과 견준다', () => {
  const target = targets.find(t => t.chartKey && t.holders.length === 1);
  const people = target.holders.map(h => ({ name: h.name, no: null }));
  const seats = new Map([[target.chartKey, { people }]]), other = new Map([['다른/자리', { people }]]);
  const status = chart => reportRow(target, { articles: [] }, new Map(), chart).status;
  assert.equal(status({ seats, url: 'https://chart.example' }), 'official_names');
  assert.notEqual(status({ seats: other, url: 'https://chart.example' }), 'official_names');
  assert.notEqual(status(null), 'official_names');
});

test('공식 사이트가 열리지 않으면 마지막 정식 대조 기록과 견주고, 이름이 다르면 확인 대상으로 남긴다', () => {
  const nk = targets.find(t => t.chartKey && t.holders.length === 1), url = 'https://agency.example';
  const court = { id: 'constitutional-justice', terms: ['헌법재판관'], rosters: [{ url }], holders: ['김하나', '박두리'].map(name => ({ name, term: { sources: [], verificationSources: [] } })) };
  const row = (target, rosters, pages = new Map()) => reportRow(target, { articles: [] }, pages, null, rosters).status;
  assert.equal(row(nk, { 'north-korea': { [nk.chartKey]: [`${nk.holders[0].name}:123`] } }), 'official_names');
  assert.notEqual(row(nk, { 'north-korea': { [nk.chartKey]: ['다른이:123'] } }), 'official_names');
  assert.equal(row(court, { shared: { 'constitutional-justice': ['김하나', '박두리'] } }), 'official_names');
  assert.equal(row(court, { shared: { 'constitutional-justice': ['김하나'] } }), 'official_review');
  // 사이트가 열렸는데 이름이 없으면 옛 기록으로 덮지 않는다.
  assert.equal(row(court, { shared: { 'constitutional-justice': ['김하나', '박두리'] } }, new Map([[url, { text: '<p>김하나</p>' }]])), 'official_review');
});
