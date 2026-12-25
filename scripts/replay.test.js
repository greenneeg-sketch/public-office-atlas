import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { confirmFromArticles } from '../src/appointment-autoapply.js';
import { detectSuccessors, officeTargets } from '../src/extended-autoapply.js';
import { appointeeIn, listedIn, staffIn } from '../src/headline-match.js';
import { realChanges, replay, rewind, score } from '../src/replay.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const at = (title, date = '2026-11-10T03:00:00Z') => ({ title, link: 'https://news.google.com/a', date: new Date(date) });
const seat = (title, holderName) => ({ ...officeTargets(catalog).find(t => t.title === title), holderName, vacant: false, formerNames: [], actingNames: [] });

test('장관 지명과 한 제목에 실린 청와대 참모를 읽는다', () => {
  const titles = ['신임 법무장관에 홍일동 방사청장 지명…靑 정무수석 홍길동 - 연합뉴스', '이 대통령, 법무장관에 홍일동 방사청장 지명…정무수석엔 홍길동 - YTN'];
  const [change] = detectSuccessors(titles.map(t => at(t)), [seat('정무수석비서관', '김새롬')]);
  assert.equal(change?.name, '홍길동');
  assert.equal(staffIn('정무수석 홍길동·국세청장 유력 거론', ['정무수석']), null);
  assert.equal(staffIn('靑 정무수석 홍길동, 국회 찾아 여야 회동 논의', ['정무수석']), null);
});

test('따옴표 수식어, 직무대리 취임, 첫 인사 나열 제목을 읽는다', () => {
  assert.equal(appointeeIn("靑 사이버안보비서관에 ’해커 출신’ 홍길동 교수 임명", ['사이버안보비서관']), '홍길동');
  assert.equal(appointeeIn('홍길동 경남경찰청장 직무대리 취임…"믿음직한 이웃 되겠다"', ['경남경찰청장']), '홍길동');
  assert.equal(appointeeIn('홍길동 경찰청장 직무대리 취임', ['경찰청장']), null);
  assert.equal(listedIn('공소청 첫 인사…중대범죄부장 홍길동·공공안전부장 김새롬 임명', ['공공안전부장']), '김새롬');
});

test('이미 지명을 확인한 장관은 이름만 늘어놓은 재가 보도로도 확정한다', () => {
  const entry = { name: '홍길동', officeId: 'finance-minister', keywords: ['경제부총리'] };
  const list = ['李대통령, 홍길동·김새롬·박하늘 장관 임명안 재가 - 연합뉴스', '이 대통령, 홍길동·김새롬·박하늘 장관 임명안 재가 - YTN'].map(t => at(t));
  assert.ok(confirmFromArticles(list, entry));
  assert.equal(confirmFromArticles(list, { ...entry, name: '이바다' }), null);
  assert.equal(confirmFromArticles(list, { ...entry, officeId: 'nis-director' }), null);
});

test('기사 오타와 같은 계열 언론사의 받아쓰기로 바꾸지 않는다', () => {
  const read = (...titles) => { const review = []; return [detectSuccessors(titles.map(t => at(t)), [seat('경찰청장', '김종철')], review), review]; };
  assert.deepEqual(read('김종청 경찰청장 취임 - 연합뉴스', '김종청 경찰청장 취임 - 연합뉴스TV')[0], []);
  const [found, review] = read('김종청 경찰청장 취임 - 연합뉴스', '김종청 경찰청장 취임 - YTN');
  assert.deepEqual(found, []);
  assert.equal(review[0].reason, '현직자 이름과 한 글자만 다름');
  assert.equal(read('홍길동 경찰청장 취임 - 연합뉴스', '홍길동 경찰청장 취임 - YTN')[0].length, 1);
});

test('모의시험은 명단을 되돌리고 그때까지 나온 기사만 보고 다시 맞힌다', async () => {
  const from = '2026-12-05', before = rewind(catalog, from);
  const dapa = realChanges(catalog, from, '2026-12-12').find(r => r.officeId === 'dapa-chief');
  assert.ok(dapa);
  assert.ok(!before.terms.some(t => t.officeId === 'dapa-chief' && t.startsOn === dapa.date));
  const articles = ['연합뉴스', 'YTN'].map(o => at(`${dapa.name} 신임 방위사업청장 취임 - ${o}`, '2026-12-10T03:00:00Z'));
  const { log } = await replay(catalog, articles, { from, to: '2026-12-12' });
  assert.deepEqual(log.map(l => [l.officeId, l.name, l.on]), [['dapa-chief', dapa.name, '2026-12-10']]);
  const result = score(catalog, log, realChanges(catalog, from, '2026-12-12'));
  assert.equal(result.hit.length, 1);
  assert.deepEqual(result.unknown, []);
});

test('청문회를 요청한 단계에서는 바꾸지 않는다', () => {
  const entry = { name: '홍길동', officeId: 'justice-minister', keywords: ['법무부 장관', '법무장관'] };
  const early = ['李대통령, 홍길동 법무장관·김새롬 국세청장 청문요청안 재가 - 연합뉴스', '홍길동 법무장관 후보자 청문회 열린다…이 대통령, 요청안 재가 - JTBC', '이 대통령, 홍길동 법무장관 인사청문안 재가 - YTN'];
  assert.equal(confirmFromArticles(early.map(t => at(t)), entry), null);
  assert.ok(confirmFromArticles(['홍길동 법무장관 임명안 재가 - 연합뉴스', '李대통령, 홍길동 법무부 장관 임명안 재가 - YTN'].map(t => at(t)), entry));
  const named = ['신임 국세청장에 홍길동 서울지방국세청장 임명 - 연합뉴스', '국세청장에 홍길동 서울국세청장 임명 - YTN'];
  assert.deepEqual(detectSuccessors(named.map(t => at(t)), [seat('국세청장', '김새롬')]), []);
  assert.equal(detectSuccessors(['홍길동 국세청장 취임 - 연합뉴스', '홍길동 신임 국세청장 취임 - YTN'].map(t => at(t)), [seat('국세청장', '김새롬')]).length, 1);
});

test('시·도의회 의장과 국회 상임위원장을 읽고 서로 섞지 않는다', () => {
  const council = ['경기도의회 의장'];
  for (const title of ['경기도의회 의장에 민주 홍길동 선출…부의장 2명도 민주', '경기도의회 전반기 의장에 홍길동 의원 선출', '홍길동, 제12대 경기도의회 전반기 의장 당선', '경기도의회 의장에 3선 홍길동 선출']) {
    assert.equal(appointeeIn(title, council), '홍길동', title);
  }
  const health = seat('보건복지위원장', '김새롬'), steering = seat('국회운영위원장', '김새롬');
  const names = (target, ...titles) => detectSuccessors(titles.map(t => at(t)), [target]).map(c => c.name);
  assert.deepEqual(names(health, '국회 보건복지위원장에 국민의힘 3선 홍길동 의원 선출 - 데일리팜', '홍길동 의원, 국회 보건복지위원장 선출 - YTN'), ['홍길동']);
  assert.deepEqual(names(steering, '서울시의회, 운영위원장에 홍길동 의원 등 상임위원장 11명 선출 - 매일일보', '서울시의회 운영위원장에 홍길동 선출 - 서울신문'), []);
  assert.deepEqual(names(health, '보건복지위원장에 홍길동 의원 선출 - 지역신문', '홍길동 보건복지위원장 선출 - 지역일보'), []);
});

test('청와대 비서관은 동사를 줄인 제목도 읽되 내정은 읽지 않는다', () => {
  const post = ['사법제도비서관'];
  assert.equal(staffIn('청와대 사법제도비서관에 홍길동 전 내란특검보', post), '홍길동');
  assert.equal(staffIn("'사법개혁 담당' 청와대 사법제도비서관에 내란특검 출신 홍길동 변호사", post), null);
  assert.equal(staffIn('靑 사법제도비서관에 내란특검 출신 홍길동 변호사', post), '홍길동');
  assert.equal(staffIn('[단독] 靑 사법제도비서관에 특검 출신 홍길동 내정', post), null);
});
