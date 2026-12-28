// 한국은행 총재와 금융감독원장이 바뀌면 보도만으로, 또는 공식 페이지와 맞춰 자동으로 바뀌는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applySuccessor, detectSuccessors, detectVacancies, officeTargets } from '../src/extended-autoapply.js';
import { pageSuccessor, successorOffices } from './official-successor.js';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
// 실제 자리에 가상의 현직자를 앉혀, 사람이 바뀌어도 시험은 그대로 쓴다.
function catalog() {
  const { offices, organizations } = read('catalog');
  const ids = ['bok-governor', 'fss-governor'];
  return { offices, organizations, sources: [], people: [{ id: 'a', name: '김전임' }, { id: 'b', name: '박전임' }],
    terms: ids.map((officeId, i) => ({ officeId, personId: 'ab'[i], startsOn: '2025-01-02', endsOn: null, sourceIds: [] })) };
}
const art = title => ({ title, link: 'https://example.com', date: new Date('2027-01-05T03:00:00Z') });
const both = title => [art(`${title} - 연합뉴스`), art(`${title} - 뉴시스`)];
const found = articles => detectSuccessors(articles, officeTargets(catalog()), []).map(c => `${c.officeId} ${c.name}`);

test('취임·임명 보도 두 곳이면 새 사람을 읽는다', () => {
  for (const title of ['홍길동 한국은행 총재 취임', '홍길동 신임 한은 총재 취임', '李대통령, 한국은행 총재에 홍길동 임명안 재가']) assert.deepEqual(found(both(title)), ['bok-governor 홍길동'], title);
  for (const title of ['홍길동 금융감독원장 취임', '신임 금감원장에 홍길동 임명', '금융위, 금감원장에 홍길동 변호사 임명 제청…대통령 재가']) {
    const names = found(both(title));
    assert.deepEqual(names, title.includes('제청') ? [] : ['fss-governor 홍길동'], title);
  }
});

test('지명 단계, 다른 나라 중앙은행, 한 매체 보도로는 바꾸지 않는다', () => {
  for (const title of ['한국은행 총재에 홍길동 지명', '李대통령, 신임 한은 총재 후보자에 홍길동', '홍길동 일본은행 총재 취임', '홍길동 전 한국은행 총재, 연구원장 취임', '홍길동 금감원 부원장 임명']) {
    assert.deepEqual(found(both(title)), [], title);
  }
  assert.deepEqual(found([art('홍길동 한국은행 총재 취임 - 연합뉴스')]), []);
});

test('물러나면 공석으로, 새 사람이 오면 앞사람 임기를 끝낸다', () => {
  const c = catalog();
  assert.deepEqual(detectVacancies(both('박전임 금융감독원장 사표 수리'), officeTargets(c), []).map(v => v.officeId), ['fss-governor']);
  const [change] = detectSuccessors(both('홍길동 금융감독원장 취임'), officeTargets(c), []);
  applySuccessor(c, change);
  const open = c.terms.filter(t => t.officeId === 'fss-governor' && !t.endsOn);
  assert.equal(open.length, 1);
  assert.equal(c.people.find(p => p.id === open[0].personId).name, '홍길동');
});

test('공식 페이지가 먼저 바뀌어도 보도와 맞춰 새 사람을 읽는다', () => {
  const today = '2027-01-06', targets = successorOffices(read('official-pages'), catalog(), today);
  for (const [id, text, title] of [['bok-governor', '한국은행 총재 홍길동 임기 2027', '홍길동 한은 총재 "물가 안정"'], ['fss-governor', '금융감독원 원장 성명 홍길동', '홍길동 금감원장 "소비자 보호"']]) {
    const target = targets.find(t => t.officeId === id);
    assert.ok(target, `${id}의 공식 페이지가 없음`);
    assert.equal(pageSuccessor(target, [{ url: target.urls[0], text }], both(title), today).name, '홍길동');
  }
});
