// 옛 기사가 새 날짜로 다시 나와도 인사를 바꾸지 않는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { dropOldNews, findOldNews, sameEvent } from '../src/stale-news.js';

const HEALTH = ['보건복지부 장관', '복지부 장관'];
const minister = { type: 'successor', officeId: 'health-minister', title: '보건복지부 장관', name: '유시민' };
const at = (title, date) => ({ title, link: `https://a.example/${encodeURIComponent(title)}`, date: new Date(`${date}T03:00:00Z`) });
function fakeSearch(archive, { fail = false } = {}) {
  const stats = { failures: [] }, asked = [];
  return { stats, asked, search: async (query, period) => {
    asked.push(`${query} ${period}`);
    if (fail) { stats.failures.push({ query }); return []; }
    return archive.filter(a => a.title.includes(query.split(' ')[0]));
  } };
}

test('같은 사람이 예전에 이미 그 자리에 있었으면 옛 기사로 본다', async () => {
  const tools = fakeSearch([at('유시민 보건복지부 장관 취임 - 연합뉴스', '2006-02-10'), at('유시민 복지부 장관 "연금 개혁" - 한겨레', '2007-03-02')]);
  const found = await findOldNews(minister, HEALTH, { ...tools, today: '2026-12-25' });
  assert.equal(found.old.date.getUTCFullYear(), 2006);
  assert.match(tools.asked[0], /before:2026-09-26/);
});

test('새로 임명된 사람은 예전 이력이 있어도 막지 않는다', async () => {
  const archive = ['홍길동 전 보건복지부 차관 인터뷰 - 가', '홍길동, 보건복지부 장관 표창 수상 - 나', '홍길동 보건복지부 장관 후보자 청문회 - 다', '홍길동 보건복지부 차관 취임 - 라',
    '홍길동 전 보건복지부 장관 비서관 - 마', '보건복지부 장관 만난 홍길동 교수 - 바', '홍길동 보건복지부장관 표창 - 사'].map(t => at(t, '2024-05-01'));
  assert.deepEqual(await findOldNews({ ...minister, name: '홍길동' }, HEALTH, { ...fakeSearch(archive), today: '2026-12-25' }), {});
  // 석 달이 지나지 않은 보도는 이번 인사의 일이다.
  assert.deepEqual(await findOldNews({ ...minister, name: '홍길동' }, HEALTH, { ...fakeSearch([at('홍길동 복지부 장관 취임 - 가', '2026-12-01')]), today: '2026-12-25' }), {});
  // 선거에 나선 사람을 시장이라고 줄여 적은 제목
  assert.equal(sameEvent('최원용 평택시장 출마…"K-반도체·30분 생활권 도시 만들겠다"', { type: 'successor', name: '최원용' }, ['평택시장']), false);
  assert.equal(sameEvent('이석배 주러시아대사 이임', { type: 'successor', name: '이석배' }, ['주러시아대사']), true);
});

test('대행과 정당 지도부의 옛 보도도 가린다', () => {
  assert.ok(sameEvent('김길동 국무총리 직무대행 "민생 최우선"', { type: 'acting', name: '김길동' }, ['국무총리']));
  assert.ok(!sameEvent('김길동 국무총리 취임', { type: 'acting', name: '김길동' }, ['국무총리']));
  const leader = { type: 'party-leadership', party: '더불어민주당', title: '원내대표', name: '박찬대' };
  assert.ok(sameEvent('민주당 새 원내대표에 박찬대 선출', leader, []));
  assert.ok(sameEvent('박찬대 민주당 원내대표 "예산안 협의"', leader, []));
  assert.ok(!sameEvent('박찬대 민주당 원내대표 후보 등록', leader, []));
  assert.ok(!sameEvent('박찬대 전 민주당 원내대표', leader, []));
  assert.ok(!sameEvent('박찬대 민주당 원내대표 직무대행', leader, []));
  assert.ok(!sameEvent('박찬대 인천시장 취임', leader, []));
});

test('옛 인사는 버리고, 예전 보도를 찾지 못한 채 검색이 실패하면 다음에 다시 본다', async () => {
  const fresh = { ...minister, name: '홍길동' };
  const archive = [at('유시민 보건복지부 장관 취임 - 연합뉴스', '2006-02-10')];
  const logs = [];
  const kept = await dropOldNews([minister, fresh], () => HEALTH, { ...fakeSearch(archive), today: '2026-12-25', log: line => logs.push(line) });
  assert.deepEqual(kept.map(c => c.name), ['홍길동']);
  assert.match(logs.join('\n'), /유시민.*2006-02-10/);
  const blocked = [];
  assert.deepEqual(await dropOldNews([fresh], () => HEALTH, { ...fakeSearch([], { fail: true }), today: '2026-12-25', log: line => blocked.push(line) }), []);
  assert.match(blocked[0], /다음/);
});
