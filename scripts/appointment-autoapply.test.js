import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAppointment, confirmFromArticles, photoIdentifies } from '../src/appointment-autoapply.js';
import { identityReviewLines, settledReview } from '../src/personnel-observations.js';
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

const confirmedOn = (approvalOn, startsOn = null) => ({ approvalOn, startsOn, articles: [art('임명 재가')] });
const twoOffices = () => ({
  sources: [], offices: [{ id: 'army-chief', title: '육군참모총장' }, { id: entry.officeId, title: '문화체육관광부 장관' }],
  people: [{ id: 'general', name: '강유정', photo: { url: 'general.jpg' } }, { id: 'previous', name: '전임자' }],
  terms: [
    { officeId: 'army-chief', personId: 'general', startsOn: '2026-12-03', endsOn: null, lastVerifiedOn: '2026-12-14', sourceIds: [] },
    { officeId: entry.officeId, personId: 'previous', startsOn: '2025-07-21', endsOn: null, lastVerifiedOn: '2026-12-11', sourceIds: [] }
  ]
});

test('다른 직책의 동명이인과 합치지 않고 확인 대상으로 남긴다', () => {
  const catalog = twoOffices();
  const person = applyAppointment(catalog, entry, confirmedOn('2026-12-14'));
  assert.notEqual(person.id, 'general');
  assert.equal(person.photo, undefined);
  assert.deepEqual(person.identityReviewIds, ['general']);
  assert.match(identityReviewLines(catalog)[0], /강유정: 문화체육관광부 장관 .*육군참모총장 \(`general`\)/);
  assert.deepEqual(catalog.terms.filter(t => t.personId === 'general').map(t => t.officeId), ['army-chief']);
});

test('같은 직책을 맡았던 사람은 기존 인물 기록을 쓴다', () => {
  const catalog = twoOffices();
  catalog.terms.push({ officeId: entry.officeId, personId: 'general', startsOn: '2020-01-01', endsOn: '2021-01-01', sourceIds: [] });
  assert.equal(applyAppointment(catalog, entry, confirmedOn('2026-12-14')).id, 'general');
});

test('한 직책이 자동으로 거듭 교체돼도 인물 ID가 겹치지 않는다', () => {
  const catalog = twoOffices();
  applyAppointment(catalog, { ...entry, name: '첫째' }, confirmedOn('2026-12-14'));
  applyAppointment(catalog, { ...entry, name: '둘째' }, confirmedOn('2026-12-20'));
  assert.equal(new Set(catalog.people.map(p => p.id)).size, catalog.people.length);
  const open = catalog.terms.filter(t => t.officeId === entry.officeId && !t.endsOn);
  assert.deepEqual(open.map(t => catalog.people.find(p => p.id === t.personId).name), ['둘째']);
});

test('효력일 보도가 없으면 전임자 종료일을 추정으로 표시하고 확인일은 늘리지 않는다', () => {
  const previous = confirmed => {
    const catalog = twoOffices();
    applyAppointment(catalog, entry, confirmed);
    return catalog.terms.find(t => t.personId === 'previous');
  };
  const estimated = previous(confirmedOn('2026-12-14'));
  assert.equal(estimated.endsOn, '2026-12-13');
  assert.equal(estimated.endsOnEstimated, true);
  assert.equal(estimated.lastVerifiedOn, '2026-12-11');
  const reported = previous(confirmedOn('2026-12-14', '2026-12-15'));
  assert.equal(reported.endsOn, '2026-12-14');
  assert.equal(reported.endsOnEstimated, undefined);
});

test('사진은 이름과 직책이 함께 적힌 파일만 쓴다', () => {
  const page = (title, description) => ({ title, imageinfo: [{ extmetadata: { ImageDescription: { value: description } } }] });
  assert.equal(photoIdentifies(page('File:강유정.jpg', '배구 선수'), entry), false);
  assert.equal(photoIdentifies(page('File:강유정.jpg', '<p>문체부 장관 강유정</p>'), entry), true);
  assert.equal(photoIdentifies(page('File:취임식.jpg', '문체부 장관'), entry), false);
});

test('확인이 온전하고 남은 단서가 없을 때만 검토 이슈를 닫는다', () => {
  const clean = { people: [], terms: [], offices: [] };
  assert.equal(settledReview({ failed: false, review: [] }, clean), true);
  assert.equal(settledReview({ failed: true, review: [] }, clean), false);
  assert.equal(settledReview({ failed: false, review: [{}] }, clean), false);
  assert.equal(settledReview(null, clean), false);
  assert.equal(settledReview({ failed: false, review: [] }, { ...clean, people: [{ id: 'a', name: '가', identityReviewIds: ['b'] }] }), false);
});
