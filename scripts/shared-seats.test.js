// 여러 명이 함께 맡는 자리(국회부의장, 대법관, 헌법재판관)와 예결위원장을 공식 명단으로 고치는 기능
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decideShared, parseChair, parseConstitutional, parseDeputies, parseInaugurations, parseSupreme, renderShared, settleShared } from '../src/shared-seats.js';
import { download } from './official-download.js';
import { pageHtml } from './official-pages.js';
import { officeholdersOn } from '../src/catalog.js';
import { recentChanges } from '../src/update-progress.js';
import { withoutPhoto } from './register-portraits.js';

const supreme = (...people) => `<ul>${people.map(([name], i) => `<li><div class="photo"><a href="#" rel="layer${i}"><img src="http://file.scourt.go.kr/${i}.jpg" alt="${name}" ></a></div>
  <div class="name"><a class="layerBtn" href="#" rel="layer${i}">${name}</a></div></li>`).join('')}</ul>
  ${people.map(([name, text]) => `<div class="layerCon"><div class="name"></div><div class="name">2021.05</div><div class="career"><span class="title">${name} 대법관</span><span><p>&nbsp;${name} 대법관은 1995년 3월 1일 법관으로 임용되어 ${text ?? ''}</p></span></div></div>`).join('')}`;
const NAMES = ['천대엽', '오경미', '오석준', '서경환', '권영준', '엄상필', '신숙희', '노경필', '박영재', '이숙연', '마용주', '김성수'];
const justices = (...names) => `<h4>헌법재판소장</h4><img alt="김상환"><ul class="justices thumb"><!-- <li><button><img alt="Lee">이미선 재판관</button></li> -->
  ${names.map(n => `<li><button type="button">\n<img alt="${n} 재판관" src="/a.png">${n}\n\t\t재판관\n</button></li>`).join('')}</ul><ul class="justices detail"><li>유남석 재판관</li></ul>`;
const EIGHT = ['김형두', '정정미', '정형식', '김복형', '조한창', '정계선', '마은혁', '오영준'];

test('대법원 페이지에서 이름과 임명일을 읽는다', () => {
  const read = parseSupreme(supreme(...NAMES.slice(0, 9).filter(n => !['신숙희', '권영준'].includes(n)).map(n => [n]), ['이숙연', '재직하다가 2024년 8월 6일 대법관으로 임명되었습니다.'], ['마용주', '대법관으로 제청되어 2025년 4월 9일 임명되었습니다.'],
    ['신숙희', '재직하다가 2024. 2. 29. 대법관으로 임명되었습니다.'], ['권영준', '오던 중 2023. 7. 대법관으로 임명되었습니다.']));
  const starts = Object.fromEntries(read.map(p => [p.name, p.startsOn]));
  assert.equal(read[0].name, '천대엽');
  assert.equal(starts['이숙연'], '2024-08-06');
  assert.equal(starts['마용주'], '2025-04-09');
  assert.equal(starts['신숙희'], '2024-02-29');
  assert.equal(starts['권영준'], undefined);
  assert.throws(() => parseSupreme('<p>점검 중</p>'), /대법관/);
  assert.throws(() => parseSupreme(supreme(['천대엽'], ['오경미'])), /대법관/);
});

test('헌법재판소 페이지에서 소장과 숨겨 둔 옛 이름을 빼고 재판관만 읽는다', () => {
  assert.deepEqual(parseConstitutional(justices(...EIGHT)).map(p => p.name), EIGHT);
  assert.throws(() => parseConstitutional(justices('김형두')), /재판관/);
  const history = `<span class="yearNum">2024</span><ul><li><span class="month">9월</span><dl><dt>20일</dt><dd>이은애 재판관 퇴임</dd><dt>23일</dt><dd>김복형 재판관 취임</dd></dl></li></ul>
    <span class="yearNum">2025</span><ul><li><span class="month">1월</span><dl><dt>2일</dt><dd>조한창·정계선 재판관 취임</dd></dl></li><li><span class="month">7월</span><dl><dt>24일</dt><dd>김상환 헌법재판소장, 오영준 재판관 취임</dd><dt>25일~28일</dt><dd>정정미 재판관 국제회의 참석</dd></dl></li></ul>`;
  assert.deepEqual(parseInaugurations(history), { 김복형: '2024-09-23', 조한창: '2025-01-02', 정계선: '2025-01-02', 오영준: '2025-07-24' });
});

test('국회 페이지에서 부의장과 예결위원장을 읽는다', () => {
  const page = '<h4>남 인 순</h4>\n<p>국회부의장</p><h4>박  덕  흠</h4>\n\t<p>국회부의장</p><h5>학력</h5>';
  assert.deepEqual(parseDeputies(page).map(p => p.name), ['남인순', '박덕흠']);
  assert.throws(() => parseDeputies('<h4>조정식</h4><p>국회의장</p>'), /부의장/);
  const row = (name, chair) => `<input type="hidden" name="committeeName" id="committeeName" value="${name}"><input type="hidden" name="committeeEngNm" value="x"><input name="charmn" id="charmn" value="${chair}">`;
  assert.deepEqual(parseChair(row('운영위원회', '한병도 (더불어민주당)') + row('예산결산특별위원회', '이광재 (더불어민주당)'), '예산결산특별위원회'), [{ name: '이광재', party: '더불어민주당' }]);
  assert.deepEqual(parseChair(row('예산결산특별위원회', ''), '예산결산특별위원회'), []);
  assert.throws(() => parseChair(row('운영위원회', '한병도 (더불어민주당)'), '예산결산특별위원회'), /예산결산/);
});

test('EUC-KR로 된 페이지도 글자가 깨지지 않게 읽는다', async () => {
  const bytes = new Uint8Array([...Buffer.from('<meta charset="euc-kr">'), 0xB4, 0xEB, 0xB9, 0xFD, 0xB0, 0xFC]);
  const fetcher = async () => new Response(bytes, { headers: { 'content-type': 'text/html' } });
  const read = async res => pageHtml(new Uint8Array(await res.arrayBuffer()), res.headers.get('content-type'));
  assert.match(await download('https://a.go.kr', { fetcher, read }), /대법관/);
});

const seat = (key, names) => ({ key, officeId: key, title: key, people: names.map(name => (typeof name === 'string' ? { name } : name)) });
test('바뀐 명단은 다른 날 한 번 더 같을 때만 확정하고, 한꺼번에 많이 사라지면 보류한다', () => {
  const memory = { 'supreme-justice': [...NAMES].sort() };
  const changed = seat('supreme-justice', [...NAMES.slice(1), '새대법']);
  const first = decideShared([changed], memory, {}, '2027-05-10');
  assert.deepEqual(first.ready, []);
  assert.equal(first.pending['supreme-justice'].since, '2027-05-10');
  // 같은 날 다시 돌려도 확정하지 않는다.
  assert.deepEqual(decideShared([changed], memory, first.pending, '2027-05-10').ready, []);
  const second = decideShared([changed], memory, first.pending, '2027-05-11');
  assert.equal(second.ready[0].since, '2027-05-10');
  // 이튿날 원래대로 돌아오면 잊는다. 또 다른 명단이면 날짜를 다시 센다.
  assert.deepEqual(decideShared([seat('supreme-justice', NAMES)], memory, first.pending, '2027-05-11').pending, {});
  assert.equal(decideShared([seat('supreme-justice', NAMES.slice(1))], memory, first.pending, '2027-05-11').pending['supreme-justice'].since, '2027-05-11');
  const mass = decideShared([seat('supreme-justice', NAMES.slice(5))], memory, { 'supreme-justice': { people: NAMES.slice(5).sort(), since: '2027-05-09' } }, '2027-05-10');
  assert.deepEqual(mass.ready, []);
  assert.match(mass.held[0].reason, /한꺼번에/);
  // 부의장 두 명은 임기가 함께 끝나므로 모두 바뀌어도 된다.
  const both = decideShared([seat('deputy-speaker', ['가나다', '라마바'])], { 'deputy-speaker': ['남인순', '박덕흠'] }, { 'deputy-speaker': { people: ['가나다', '라마바'], since: '2028-06-06' } }, '2028-06-07');
  assert.equal(both.ready.length, 1);
  // 읽지 못한 자리의 대기 기록은 남긴다.
  assert.deepEqual(decideShared([], memory, first.pending, '2027-05-11').pending, first.pending);
});

const catalogOf = () => ({
  organizations: [{ id: 'judiciary', name: '사법부' }, { id: 'district-court-daegu', name: '대구지방법원' }, { id: 'legislature', name: '국회' }, { id: 'a', name: '가나부' }],
  offices: [{ id: 'supreme-justice', title: '대법관', organizationId: 'judiciary' }, { id: 'district-court-daegu-chief', title: '대구지방법원장', organizationId: 'district-court-daegu' },
    { id: 'deputy-speaker', title: '국회부의장', organizationId: 'legislature' }, { id: 'x', title: '차관', organizationId: 'a' }],
  people: [{ id: 'cheon', name: '천대엽', photo: {} }, { id: 'oh', name: '오경미', photo: {} }, { id: 'chief', name: '홍길동', photo: {} }, { id: 'other', name: '김새롬', photo: {} }, { id: 'nam', name: '남인순', assemblyMemberId: 'm1' }, { id: 'park', name: '박덕흠', assemblyMemberId: 'm2' }].map(p => ({ relatedSourceIds: [], ...p })),
  terms: [{ officeId: 'supreme-justice', personId: 'cheon', startsOn: '2021-05-08', endsOn: null, sourceIds: ['s'] }, { officeId: 'supreme-justice', personId: 'oh', startsOn: '2021-09-17', endsOn: null, lastVerifiedOn: '2026-12-11', sourceIds: ['s'] },
    { officeId: 'district-court-daegu-chief', personId: 'chief', startsOn: '2026-02-01', endsOn: null, sourceIds: ['s'] }, { officeId: 'x', personId: 'other', endsOn: null, sourceIds: ['s'] },
    { officeId: 'deputy-speaker', personId: 'nam', startsOn: '2026-06-05', endsOn: null, sourceIds: ['s'] }, { officeId: 'deputy-speaker', personId: 'park', startsOn: '2026-06-05', endsOn: null, sourceIds: ['s'] }],
  sources: [{ id: 's', url: 'https://a.go.kr' }]
});
const members = [{ id: 'm1', name: '남인순' }, { id: 'm2', name: '박덕흠' }, { id: 'm3', name: '박지원' }, { id: 'm4', name: '박지원' }, { id: 'm5', name: '주호영' }];
const state = (memory, pending = {}) => ({ memory, pending });
const openNames = (catalog, id) => catalog.terms.filter(t => t.officeId === id && !t.endsOn).map(t => catalog.people.find(p => p.id === t.personId).name);

test('물러난 한 사람만 끝내고 새 사람을 넣으며 나머지는 그대로 둔다', () => {
  const catalog = catalogOf();
  const seats = [seat('supreme-justice', ['오경미', { name: '홍길동', startsOn: '2027-05-09' }])];
  const memory = { 'supreme-justice': ['오경미', '천대엽'] };
  const one = settleShared(catalog, seats, state(memory), { today: '2027-05-10', members });
  assert.deepEqual(one.applied, []);
  assert.deepEqual(catalog.terms, catalogOf().terms);
  const two = settleShared(catalog, seats, one, { today: '2027-05-11', members });
  assert.deepEqual(openNames(catalog, 'supreme-justice'), ['오경미', '홍길동']);
  assert.match(two.applied[0].text, /천대엽 → 홍길동/);
  // 바뀐 날 화면에는 새 사람뿐 아니라 남은 사람도 그대로 나와야 한다.
  const shown = officeholdersOn({ ...catalog, asOf: '2026-12-25' }, '2026-12-25', true, Date.parse('2027-05-11')).find(o => o.id === 'supreme-justice');
  assert.deepEqual(shown.holders.map(h => h.name), ['오경미', '홍길동']);
  const [left] = catalog.terms;
  // 임기 6년이 끝날 무렵 사라졌으면 임기 마지막 날에 물러난 것으로 적는다.
  assert.deepEqual([left.endsOn, left.endsOnEstimated], ['2027-05-07', true]);
  // 법원장이던 같은 사람을 새로 만들지 않고, 법원장 자리는 비운다.
  assert.equal(catalog.people.length, 6);
  assert.equal(catalog.terms.at(-1).startsOn, '2027-05-09');
  assert.equal(catalog.offices[1].vacant, true);
  assert.deepEqual(openNames(catalog, 'district-court-daegu-chief'), []);
  assert.ok(catalog.sources.some(s => s.id === catalog.terms.at(-1).sourceIds[0] && s.kind === 'official'));
  assert.deepEqual(two.memory['supreme-justice'], ['오경미', '홍길동']);
  assert.deepEqual(two.pending, {});
  const change = recentChanges(catalog, '2027-05-12', 30).find(c => c.title === '사법부 대법관');
  assert.deepEqual([change.before, change.after], ['천대엽', '홍길동']);
});

test('후임 없이 물러나도 남은 사람은 현직이고, 이름만 같은 다른 부처 사람과 잇지 않는다', () => {
  const catalog = catalogOf(), memory = { 'supreme-justice': ['오경미', '천대엽'] };
  const gone = settleShared(catalog, [seat('supreme-justice', ['오경미'])], state(memory, { 'supreme-justice': { people: ['오경미'], since: '2026-12-25' } }), { today: '2026-12-26', members });
  assert.deepEqual(openNames(catalog, 'supreme-justice'), ['오경미']);
  assert.equal(catalog.terms[0].endsOn, '2026-12-24');
  assert.ok(!catalog.offices[0].vacant);
  assert.deepEqual(recentChanges(catalog, '2026-12-27', 30).map(c => [c.before, c.after]), [['천대엽', null]]);
  settleShared(catalog, [seat('supreme-justice', ['오경미', '김새롬'])], { ...gone, pending: { 'supreme-justice': { people: ['김새롬', '오경미'], since: '2027-01-02' } } }, { today: '2027-01-03', members });
  const fresh = catalog.people.at(-1);
  assert.equal(fresh.name, '김새롬');
  assert.notEqual(fresh.id, 'other');
  assert.deepEqual(fresh.identityReviewIds, ['other']);
  assert.ok(withoutPhoto(catalog).find(e => e.person === fresh).posts[0].automatic);
});

test('새 부의장은 국회의원 명부에서 한 사람으로 정해질 때만 넣는다', () => {
  const catalog = catalogOf(), memory = { 'deputy-speaker': ['남인순', '박덕흠'] };
  const ready = names => ({ 'deputy-speaker': { people: [...names].sort(), since: '2027-01-02' } });
  const twins = settleShared(catalog, [seat('deputy-speaker', ['남인순', '박지원'])], state(memory, ready(['남인순', '박지원'])), { today: '2027-01-03', members });
  assert.deepEqual(openNames(catalog, 'deputy-speaker'), ['남인순', '박덕흠']);
  assert.match(twins.held[0].reason, /박지원/);
  assert.deepEqual(twins.memory, memory);
  assert.equal(twins.pending['deputy-speaker'].since, '2027-01-02');
  const done = settleShared(catalog, [seat('deputy-speaker', ['남인순', '주호영'])], state(memory, ready(['남인순', '주호영'])), { today: '2027-01-03', members });
  assert.deepEqual(openNames(catalog, 'deputy-speaker'), ['남인순', '주호영']);
  assert.equal(catalog.people.at(-1).assemblyMemberId, 'm5');
  assert.equal(done.held.length, 0);
});

test('처음 읽은 명단은 기억만 하고, 명단과 사이트가 어긋나면 알린다', () => {
  const catalog = catalogOf();
  const seats = [seat('supreme-justice', ['오경미', '홍길동'])];
  const first = settleShared(catalog, seats, state(undefined), { today: '2026-12-25', members });
  assert.deepEqual(catalog.terms, catalogOf().terms);
  assert.deepEqual(first.memory, { 'supreme-justice': ['오경미', '홍길동'] });
  const report = renderShared(catalog, seats, first, [], '2026-12-25');
  assert.match(report.issue, /천대엽/);
  assert.match(report.issue, /<!-- shared-seats:[0-9a-f]{16} -->/);
  // 하루 기다리는 변화는 아직 알리지 않는다.
  const waiting = settleShared(catalog, seats, state({ 'supreme-justice': ['오경미', '천대엽'] }), { today: '2026-12-25', members });
  assert.equal(renderShared(catalog, seats, waiting, [], '2026-12-25').issue, null);
  assert.match(renderShared(catalog, seats, waiting, [], '2026-12-25').summary, /내일/);
  assert.match(renderShared(catalog, [], { ...waiting, held: [] }, ['대법관: 시간 초과'], '2026-12-25').summary, /시간 초과/);
});

test('실제 자료의 네 자리는 기억한 공식 명단과 같다', () => {
  const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
  const memory = read('official-rosters').shared;
  assert.deepEqual(Object.keys(memory).sort(), ['budget-accounts-chair', 'constitutional-justice', 'deputy-speaker', 'supreme-justice']);
  assert.equal(read('catalog').terms.filter(t => t.officeId === 'budget-accounts-chair' && !t.endsOn).length, 1);
});
