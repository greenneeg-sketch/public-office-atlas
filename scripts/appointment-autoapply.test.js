import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAppointment, confirmFromArticles } from '../src/appointment-autoapply.js';
import { officeholdersOn } from '../src/catalog.js';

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

test('임기 시작일이 기사에 없으면 첫 임명 확인일을 따로 기록한다', () => {
  const confirmed = confirmFromArticles([
    art('강유정 문체부 장관 임명 재가 - 연합뉴스'),
    art('강유정 문체부 장관 임명 재가 - 뉴시스', 15)
  ], entry);
  assert.equal(confirmed.startsOn, null);
  assert.equal(confirmed.approvalOn, '2026-12-14');
  const catalog = { offices: [{ id: entry.officeId }], terms: [], people: [], sources: [] };
  applyAppointment(catalog, entry, confirmed);
  assert.equal(catalog.terms[0].startsOn, undefined);
  assert.equal(catalog.terms[0].firstVerifiedOn, '2026-12-14');
});

test('두 매체가 청문요청안 재가를 보도해도 임명으로 처리하지 않는다', () => {
  assert.equal(confirmFromArticles([
    art('강유정 문체부 장관 후보자 인사청문요청안 재가 - 연합뉴스'),
    art('강유정 문체부 장관 인청요구서 재가 - 뉴스1')
  ], entry), null);
});

test('자동 반영된 후임은 한국 시각 임기 시작일에 최신 조회로 전환된다', () => {
  const catalog = {
    asOf: '2026-12-11', sources: [],
    offices: [{ id: entry.officeId, title: '문화체육관광부 장관' }],
    people: [{ id: 'previous', name: '전임자', relatedSourceIds: [] }],
    terms: [{ officeId: entry.officeId, personId: 'previous', startsOn: '2025-07-21', endsOn: null,
      lastVerifiedOn: '2026-12-11', sourceIds: [] }]
  };
  applyAppointment(catalog, entry, {
    approvalOn: '2026-12-14', startsOn: '2026-12-15', articles: [art('취임')]
  });
  const namesAt = time => officeholdersOn(catalog, catalog.asOf, true, Date.parse(time))[0].holders.map(p => p.name);
  assert.deepEqual(namesAt('2026-12-14T23:59:59+09:00'), ['전임자']);
  assert.deepEqual(namesAt('2026-12-15T00:00:00+09:00'), ['강유정']);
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
