// '공직 인물 뉴스'의 기사가 등록된 사실만 말하는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { articlesFrom, leadOf, openSeats, pickPress, refreshPress } from '../src/news-articles.js';

const base = () => ({
  organizations: [{ id: 'justice', country: 'KR', kind: 'ministry', name: '법무부' }, { id: 'executive', country: 'KR', kind: 'executive', name: '행정부' },
    { id: 'court', country: 'KR', kind: 'judiciary', name: '사법부' }, { id: 'nk', country: 'KP', kind: 'government', name: '조선노동당' }],
  offices: [{ id: 'jm', organizationId: 'justice', title: '법무부 장관' }, { id: 'jv', organizationId: 'justice', title: '차관' },
    { id: 'judge', organizationId: 'court', title: '대법관' }, ...[1, 2, 3, 4].map(n => ({ id: `nk${n}`, organizationId: 'nk', title: `당 ${n}부장` }))],
  people: [{ id: 'a', name: '김하나' }, { id: 'b', name: '박두리' }, { id: 'c', name: '이세찬' }, ...[1, 2, 3, 4].map(n => ({ id: `n${n}`, name: `리${n}` }))],
  terms: [
    { officeId: 'jm', personId: 'a', startsOn: '2025-07-01', endsOn: '2026-12-09', endsOnEstimated: true, sourceIds: ['s1'] },
    { officeId: 'jm', personId: 'b', appointmentAnnouncedOn: '2026-12-10', endsOn: null, sourceIds: ['s2'] }],
  sources: [{ id: 's1', title: '옛 자료', url: 'https://a.example/1' }, { id: 's2', title: '연합뉴스 · 박두리 임명', url: 'https://a.example/2', datedOn: '2026-12-10' }]
});
const on = { today: '2026-12-25', days: 45 };

test('임명 기사에는 새 사람과 전임자, 근거가 함께 나온다', () => {
  const [article, ...rest] = articlesFrom(base(), on);
  assert.equal(rest.length, 0);
  assert.equal(article.headline, '법무부 장관에 박두리');
  assert.equal(article.previous.name, '김하나');
  assert.match(article.body.join(' '), /박두리 법무부 장관의 임명이 12월 10일 발표됐다/);
  assert.match(article.body.join(' '), /전임은 김하나/);
  assert.doesNotMatch(article.body.join(' '), /12월 9일/, '추정한 퇴임일은 사실처럼 쓰지 않는다');
  assert.deepEqual(article.sources.map(s => s.url), ['https://a.example/2']);
  assert.equal(article.section, '정부');
});

test('날짜를 모르거나 아직 오지 않은 임기는 기사로 쓰지 않는다', () => {
  const c = base();
  c.terms = [{ officeId: 'jm', personId: 'b', firstVerifiedOn: '2026-12-20', endsOn: null, sourceIds: [] },
    { officeId: 'jv', personId: 'c', startsOn: '2027-01-01', endsOn: null, sourceIds: [] }];
  assert.deepEqual(articlesFrom(c, on), []);
});

test('기관 이름이 빠진 북한 직책에는 기관을 붙인다', () => {
  const c = base();
  c.offices.push({ id: 'spa', organizationId: 'nk', title: '위원장 (의장 겸임)' });
  c.terms = [{ officeId: 'spa', personId: 'n1', startsOn: '2026-12-22', endsOn: null, sourceIds: [] }];
  assert.equal(articlesFrom(c, on)[0].headline, '북한 조선노동당 위원장에 리1');
});

test('여러 명이 맡는 자리는 전임자를 짝짓지 않는다', () => {
  const c = base();
  c.terms = [{ officeId: 'judge', personId: 'a', startsOn: '2020-01-01', endsOn: '2026-12-01', sourceIds: [] },
    { officeId: 'judge', personId: 'b', startsOn: '2024-01-01', endsOn: null, sourceIds: [] },
    { officeId: 'judge', personId: 'c', startsOn: '2026-12-02', endsOn: null, sourceIds: [] }];
  assert.equal(articlesFrom(c, on).find(a => a.person.name === '이세찬').previous, null);
});

test('같은 날 한 기관에서 여럿이 바뀌면 기사 하나로 묶는다', () => {
  const c = base();
  c.terms = [1, 2, 3, 4].map(n => ({ officeId: `nk${n}`, personId: `n${n}`, startsOn: '2026-12-21', endsOn: null, sourceIds: [] }));
  const list = articlesFrom(c, on);
  assert.equal(list.length, 1);
  assert.equal(list[0].members.length, 4);
  assert.equal(list[0].section, '북한·해외');
  assert.match(list[0].headline, /4명/);
});

test('내정은 임명이라고 쓰지 않는다', () => {
  const c = base();
  c.terms[1].label = '전원회의에서 내정. 선출·임명은 확인되지 않음';
  const [article] = articlesFrom(c, on);
  assert.equal(article.headline, '법무부 장관에 박두리 내정');
  assert.doesNotMatch(article.body[0], /임명이/);
});

test('차관처럼 짧은 직책에는 기관 이름을 붙이고, 공석과 대행을 찾는다', () => {
  const c = base();
  c.terms.push({ officeId: 'jv', personId: 'c', startsOn: '2026-12-02', endsOn: null, sourceIds: [] });
  assert.ok(articlesFrom(c, on).some(a => a.headline === '법무부 차관에 이세찬'));
  c.offices.push({ id: 'jm-acting', organizationId: 'justice', title: '법무부 장관 직무대행' });
  c.offices[0].vacant = true;
  c.terms = [{ officeId: 'jm', personId: 'a', startsOn: '2025-07-01', endsOn: '2026-12-09', sourceIds: [] }, { officeId: 'jm-acting', personId: 'c', startsOn: '2026-12-10', endsOn: null, sourceIds: [] }];
  assert.deepEqual(openSeats(c).map(s => [s.title, s.acting?.name]), [['법무부 장관', '이세찬']]);
});

test('머리기사는 최근 국내 인사 가운데 무거운 자리를 고른다', () => {
  const list = [{ date: '2026-12-22', section: '북한·해외', weight: 1 }, { date: '2026-12-21', section: '정부', weight: 2 }, { date: '2026-12-19', section: '정부', weight: 3 }, { date: '2026-11-20', section: '정부', weight: 3 }];
  assert.equal(leadOf(list).date, '2026-12-19');
  assert.equal(leadOf([]), null);
});

test('언론 보도는 등록된 현직자의 인사 소식만 고른다', () => {
  const at = title => ({ title, link: 'https://news.google.com/x', date: new Date('2026-12-23T01:00:00Z') });
  const targets = [{ officeId: 'jm', title: '법무부 장관', keywords: ['법무부 장관', '법무장관'], holderName: '박두리' }];
  const picked = pickPress([at('박두리 법무부 장관 취임 첫 현장 방문 - 가일보'), at('박두리 법무부 장관 취임 첫 현장 방문 - 나일보'), at('박두리 법무부 장관 취임 논란 확산 - 다일보'),
    at('[사설] 박두리 법무부 장관 취임에 바란다 - 라일보'), at('최옛날 법무부 장관 공식 취임 - 마일보'), at('박두리 법무부 장관, 예산안 설명 - 바일보'), at('박두리 법무부 장관, 1심에서 당선무효형 - 사일보')], targets);
  assert.deepEqual(picked.map(p => [p.title, p.outlet, p.officeId]), [['박두리 법무부 장관 취임 첫 현장 방문', '가일보', 'jm']]);
});

test('언론 보도를 갱신하면 새 기사를 더하고 오래됐거나 물러난 사람의 것은 뺀다', () => {
  const now = new Date('2026-12-25T00:00:00Z');
  const target = (officeId, title, holderName) => ({ officeId, title, keywords: [title], holderName });
  const targets = [target('jm', '법무부 장관', '박두리'), target('fm', '외교부 장관', '이세찬'), target('um', '통일부 장관', '정다섯')];
  const item = (title, date, officeId) => ({ title, outlet: '가일보', link: 'https://news.google.com/x', date, officeId });
  const previous = [item('박두리 법무부 장관 취임', '2026-12-23T00:00:00.000Z', 'jm'), item('김하나 통일부 장관 취임', '2026-12-23T00:00:00.000Z', 'um'), item('이세찬 외교부 장관 취임', '2026-12-10T00:00:00.000Z', 'fm')];
  const found = [{ title: '정다섯 통일부 장관 임명 - 나일보', link: 'https://news.google.com/y', date: '2026-12-24T00:00:00.000Z' }];
  assert.deepEqual(refreshPress(previous, found, targets, now).map(p => p.title), ['정다섯 통일부 장관 임명', '박두리 법무부 장관 취임']);
  assert.deepEqual(refreshPress([previous[0]], [], targets, now), [previous[0]], '바뀐 것이 없으면 그대로여야 커밋이 쌓이지 않는다');
});

test('실제 자료로 만든 기사에 빈 값이나 어긋난 이름이 없다', async () => {
  const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
  const list = articlesFrom(catalog, { today: '2026-12-25', days: 45 });
  assert.equal(new Set(list.map(a => a.id)).size, list.length);
  for (const a of list) assert.doesNotMatch(`${a.headline} ${a.body.join(' ')}`, /undefined|null|NaN|\(\)/, a.id);
});
