import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmFromArticles } from '../src/appointment-autoapply.js';

const entry = { name: '강유정', officeId: 'culture-minister', keywords: ['문화체육관광부 장관', '문체부 장관'] };
const art = (title, day = 14) => ({ title, link: 'https://example.com', date: new Date(Date.UTC(2026, 11, day, 3)) });

test('재가 보도 2곳 이상이면 확정으로 판정한다', () => {
  const r = confirmFromArticles([
    art('李대통령, 한준호·강유정 문체부 장관 임명 재가 - 연합뉴스'),
    art('강유정 문화체육관광부 장관 임명 재가…15일 취임식 - 뉴시스')
  ], entry);
  assert.ok(r);
  assert.equal(r.approvalOn, '2026-12-14');
  assert.equal(r.startsOn, '2026-12-15');
});

test('지명·청문 단계는 확정으로 치지 않는다', () => {
  assert.equal(confirmFromArticles([
    art('강유정 문체부 장관 후보자 지명 - 연합뉴스'),
    art('강유정 문화체육관광부 장관 청문회 파행 - 뉴시스')
  ], entry), null);
});

test('한 매체만으로는 확정하지 않는다', () => {
  assert.equal(confirmFromArticles([
    art('강유정 문체부 장관 임명 재가 - 연합뉴스')
  ], entry), null);
});

import { discoverFromArticles } from '../src/appointment-autoapply.js';

test('모르는 후보자 지명을 제목에서 발견한다', () => {
  const catalog = { people: [{ id: 'a', name: '조현' }], terms: [{ officeId: 'foreign-affairs-minister', personId: 'a', endsOn: null }] };
  const found = discoverFromArticles([
    art('李대통령, 외교부 장관에 임웅순 지명 - 연합뉴스'),
    art('외교부 장관에 임웅순 지명…청문회 앞둬 - 뉴시스'),
    art('홍익표 통일부 장관 후보자 지명 - 뉴시스'),
    art('통일부 장관에 홍익표 지명 - 한겨레'),
    art('조현 외교부 장관 사퇴 논란 - 한겨레')
  ], catalog, []);
  assert.deepEqual(found.map(f => f.name).sort(), ['임웅순', '홍익표']);
});

test('현직과 같은 이름은 발견하지 않는다', () => {
  const catalog = { people: [{ id: 'a', name: '조현' }], terms: [{ officeId: 'foreign-affairs-minister', personId: 'a', endsOn: null }] };
  assert.equal(discoverFromArticles([art('외교부 장관에 조현 임명 - 연합뉴스')], catalog, []).length, 0);
});
