// 자동 반영이 고친 데이터가 온전한지 본다. 특정 인물이 현직인지는 묻지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { officeholdersOn } from '../src/catalog.js';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const catalog = read('catalog');
const ids = list => new Set(list.map(item => item.id));

test('ID가 겹치지 않는다', () => {
  for (const key of ['organizations', 'offices', 'people', 'sources']) {
    assert.equal(ids(catalog[key]).size, catalog[key].length, key);
  }
});

test('재임 기록은 등록된 직책·인물·출처를 가리키고 날짜 순서가 맞다', () => {
  const offices = ids(catalog.offices), people = ids(catalog.people), sources = ids(catalog.sources);
  for (const term of catalog.terms) {
    const where = `${term.officeId} ${term.personId}`;
    assert.ok(offices.has(term.officeId), where);
    assert.ok(people.has(term.personId), where);
    for (const id of [...(term.sourceIds ?? []), ...(term.verificationSourceIds ?? [])]) assert.ok(sources.has(id), `${where} ${id}`);
    const start = term.startsOn ?? term.firstVerifiedOn;
    if (start && term.endsOn) assert.ok(start <= term.endsOn, `${where} ${start}~${term.endsOn}`);
  }
});

test('공석으로 표시한 직책에는 현직자가 없다', () => {
  for (const office of catalog.offices.filter(o => o.vacant)) {
    assert.deepEqual(catalog.terms.filter(t => t.officeId === office.id && !t.endsOn), [], office.id);
  }
});

test('명단에서 사라진 직책에는 현직자와 딸린 직책이 없다', () => {
  const retired = ids(catalog.offices.filter(o => o.structureUntil));
  assert.deepEqual(catalog.terms.filter(t => retired.has(t.officeId) && !t.endsOn), []);
  assert.deepEqual(catalog.offices.filter(o => !o.structureUntil && retired.has(o.parentId)), []);
});

test('한 사람이 같은 직책을 동시에 두 번 맡지 않는다', () => {
  const open = catalog.terms.filter(t => !t.endsOn).map(t => `${t.officeId} ${t.personId} ${t.label ?? ''}`);
  assert.deepEqual(open.filter((key, i) => open.indexOf(key) !== i), []);
});

test('공개 화면이 현직자 목록을 만들 수 있다', () => {
  const shown = officeholdersOn(catalog, catalog.asOf, true, Date.now());
  assert.ok(shown.some(office => office.holders.length));
});

// 2026-12-25: 여러 명이 맡는 자리에서 한 명만 바꾸면 나머지의 확인일이 직책보다 뒤처져 화면에서 사라질 수 있었다.
test('여러 명이 맡는 자리의 현직자가 화면에 모두 나온다', () => {
  const shown = new Map(officeholdersOn(catalog, catalog.asOf, true, Date.now()).map(o => [o.id, [...o.holders, ...o.electionRecords].map(h => h.id)]));
  const shared = [...Map.groupBy(catalog.terms.filter(t => !t.endsOn && !(t.startsOn > catalog.asOf)), t => t.officeId)].filter(([, terms]) => terms.length > 1);
  assert.deepEqual(shared.flatMap(([id, terms]) => terms.filter(t => shown.has(id) && !shown.get(id).includes(t.personId)).map(t => `${id} ${t.personId}`)), []);
});

test('의원 명부와 후보 목록을 읽을 수 있다', () => {
  assert.ok(read('assembly-members').members.length > 250);
  const offices = ids(catalog.offices);
  for (const entry of read('appointment-watchlist')) assert.ok(entry.name && offices.has(entry.officeId), entry.name);
});

// 2026-12-24: 10월에 출범한 중수청이 석 달 가까이 빠져 있었다. 정부조직법의 처·청·위원회와 독립 기관이 모두 있는지 본다.
test('중앙행정기관과 독립 수사·교육 기관의 기관장 직책이 모두 있다', () => {
  const titles = new Set(catalog.offices.filter(o => !o.structureUntil).map(o => o.title));
  const wanted = ['법제처장', '식품의약품안전처장', '인사혁신처장', '지식재산처장', '국가데이터처장', '기획예산처 장관', '국세청장', '관세청장', '조달청장', '우주항공청장',
    '재외동포청장', '검찰총장', '중대범죄수사청장', '병무청장', '방위사업청장', '경찰청장', '소방청장', '국가유산청장', '농촌진흥청장', '산림청장', '질병관리청장', '기상청장', '해양경찰청장',
    '행정중심복합도시건설청장', '새만금개발청장', '방송미디어통신위원장', '공정거래위원장', '금융위원장', '금융감독원장', '한국은행 총재', '국민권익위원장', '개인정보보호위원장', '원자력안전위원장', '국가교육위원장', '고위공직자범죄수사처장'];
  assert.deepEqual(wanted.filter(title => !titles.has(title)), []);
});
