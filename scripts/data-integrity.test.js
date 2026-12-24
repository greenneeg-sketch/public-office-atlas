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

test('의원 명부와 후보 목록을 읽을 수 있다', () => {
  assert.ok(read('assembly-members').members.length > 250);
  const offices = ids(catalog.offices);
  for (const entry of read('appointment-watchlist')) assert.ok(entry.name && offices.has(entry.officeId), entry.name);
});
