import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { afterElection, joinPages, localSeats, parseLocalHeads, renderLocalHeads, settleLocalHeads } from '../src/local-heads.js';
import { fetchPage } from './official-download.js';

const item = (region, text) => `<li class="list-con"><a href="#"><div class="mem-img" style="x"></div><div class="mem-con-box"><div>${region}</div>\n<p>${text}</p></div></a></li>`;
const load = () => JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
const rowsOf = catalog => {
  const orgs = new Map(catalog.organizations.map(o => [o.id, o])), people = new Map(catalog.people.map(p => [p.id, p.name]));
  return catalog.offices.filter(o => (o.aliases ?? []).includes('기초자치단체장')).map(o => {
    const org = orgs.get(o.organizationId), term = catalog.terms.find(t => t.officeId === o.id && !t.endsOn);
    return { region: orgs.get(org.parentId).name, district: org.name.split(' ').at(-1), name: term ? people.get(term.personId) : null };
  });
};
const change = (rows, region, district, name) => rows.map(row => (row.region === region && row.district === district ? { ...row, name } : row));
const holders = (catalog, id) => catalog.terms.filter(t => t.officeId === id && !t.endsOn).map(t => catalog.people.find(p => p.id === t.personId).name);
function days(catalog, before, ...later) {
  let state = { memory: {}, pending: {} }, done;
  for (const [today, rows] of [['2027-04-01', before], ...later]) { done = settleLocalHeads(catalog, localSeats(rows, catalog), state, today); state = done; }
  return done;
}

test('명단에서 지역, 시군구, 이름을 읽고 권한대행은 이름 없이 둔다', () => {
  const page = parseLocalHeads(`<h2>전국 <span>(229)</span></h2>${item('서울<span></span>특별시', '종로구 유찬종')}${item('경기도', '고양시 민경선')}${item('경상북도', '고령군 권한대행')}`);
  assert.equal(page.total, 229);
  assert.deepEqual(page.rows, [{ region: '서울특별시', district: '종로구', name: '유찬종' }, { region: '경기도', district: '고양시', name: '민경선' }, { region: '경상북도', district: '고령군', name: null }]);
  assert.throws(() => joinPages([page]), /다 읽지 못했습니다\(3\/229곳\)/);
});
test('등록된 227곳이 모두 명단의 한 줄과 이어진다', () => {
  const catalog = load(), seats = localSeats(rowsOf(catalog), catalog);
  assert.equal(seats.length, 227);
  assert.equal(new Set(seats.map(s => s.officeId)).size, 227);
});
test('바뀐 이름은 다른 날에도 같을 때만 반영하고, 이름이 같은 다른 공직자와 섞지 않는다', () => {
  const catalog = load(), before = rowsOf(catalog), after = change(before, '경기도', '수원시', '조희대');
  const [old] = holders(catalog, 'local-gyeonggi-01-head');
  assert.equal(days(catalog, before, ['2027-04-08', after]).applied.length, 0);
  assert.deepEqual(holders(catalog, 'local-gyeonggi-01-head'), [old]);
  assert.equal(days(catalog, before, ['2027-04-08', after], ['2027-04-08', after]).applied.length, 0);
  const done = days(catalog, before, ['2027-04-08', after], ['2027-04-09', after]);
  assert.equal(done.applied[0].text, `수원시 수원시장: ${old} → 조희대`);
  const term = catalog.terms.find(t => t.officeId === 'local-gyeonggi-01-head' && !t.endsOn);
  assert.ok(catalog.people.find(p => p.id === term.personId).identityReviewIds.length);
  assert.equal(catalog.terms.find(t => t.officeId === term.officeId && t.endsOn === '2027-04-07')?.endsOnEstimated, true);
});
test('보궐선거로 군수가 들어오면 권한대행을 끝낸다', () => {
  const catalog = load(), before = rowsOf(catalog), after = change(before, '경상북도', '고령군', '홍길순');
  const id = 'local-gyeongbuk-16-head';
  assert.deepEqual([holders(catalog, id).length, holders(catalog, `${id}-acting`).length], [0, 1]);
  days(catalog, before, ['2027-04-08', after], ['2027-04-09', after]);
  assert.deepEqual([holders(catalog, id), holders(catalog, `${id}-acting`)], [['홍길순'], []]);
  assert.equal(catalog.offices.find(o => o.id === id).vacant, undefined);
});
test('명단이 권한대행으로 바뀌면 전임자만 끝내고, 보도로 넣은 권한대행은 둔다', () => {
  const catalog = load(), before = rowsOf(catalog), after = change(before, '경기도', '수원시', null), id = 'local-gyeonggi-01-head';
  catalog.offices.push({ id: `${id}-acting`, organizationId: catalog.offices.find(o => o.id === id).organizationId, title: '수원시장 권한대행', country: 'KR', parentId: id });
  catalog.people.push({ id: 'deputy', name: '홍길순' });
  catalog.terms.push({ officeId: `${id}-acting`, personId: 'deputy', firstVerifiedOn: '2027-04-07', endsOn: null });
  days(catalog, before, ['2027-04-08', after], ['2027-04-09', after]);
  assert.deepEqual([holders(catalog, id), holders(catalog, `${id}-acting`)], [[], ['홍길순']]);
  assert.equal(catalog.offices.find(o => o.id === id).vacant, true);
});
test('보도로 먼저 바뀐 자리는 늦게 바뀐 명단이 되돌리거나 겹쳐 넣지 않는다', () => {
  const catalog = load(), before = rowsOf(catalog), after = change(before, '경기도', '수원시', '홍길순'), id = 'local-gyeonggi-01-head';
  const term = catalog.terms.find(t => t.officeId === id && !t.endsOn);
  Object.assign(term, { endsOn: '2027-04-02' });
  catalog.people.push({ id: 'elected', name: '홍길순' });
  catalog.terms.push({ officeId: id, personId: 'elected', firstVerifiedOn: '2027-04-03', endsOn: null });
  let done = days(catalog, before, ['2027-04-04', before], ['2027-04-05', before]);
  assert.deepEqual([done.applied.length, holders(catalog, id)], [0, ['홍길순']]);
  assert.equal(renderLocalHeads(catalog, localSeats(before, catalog), done, '2027-04-05').issue, null);
  done = days(catalog, before, ['2027-04-08', after], ['2027-04-09', after]);
  assert.deepEqual([done.applied.length, holders(catalog, id)], [0, ['홍길순']]);
});
test('선거철이 아닌데 여러 곳이 한꺼번에 바뀌면 고치지 않고 알린다', () => {
  const after = rows => rows.map((row, i) => (i < 20 ? { ...row, name: `홍길${'가나다라마바사아자차카타파하거너더러머버'[i]}` } : row));
  const run = (first, second) => { const catalog = load(), before = rowsOf(catalog); return [catalog, days(catalog, before, [first, after(before)], [second, after(before)])]; };
  const [catalog, held] = run('2027-04-08', '2027-04-09');
  assert.deepEqual([held.applied.length, held.held.length], [0, 20]);
  assert.match(renderLocalHeads(catalog, [], held, '2027-04-09').issue, /선거철이 아닌데 20곳/);
  assert.equal(run('2030-07-02', '2030-07-03')[1].applied.length, 20);
  assert.deepEqual(['2030-07-01', '2030-06-30', '2029-07-02', '2034-08-01'].map(afterElection), [true, false, false, true]);
});
test('쿠키를 받은 뒤에야 열리는 페이지를 따라가고, 다른 사이트에는 그 쿠키를 보내지 않는다', async () => {
  const seen = [];
  const site = async (url, { headers }) => {
    seen.push([url, headers.cookie ?? '']);
    const reply = (status, extra = {}) => new Response(status === 200 ? '본문' : null, { status, headers: extra });
    if (url === 'https://a.go.kr/x') return headers.cookie ? reply(302, { location: 'https://b.go.kr/y' }) : reply(302, { location: '/x', 'set-cookie': 'S=1; Path=/' });
    return reply(200);
  };
  assert.equal(await (await fetchPage('https://a.go.kr/x', {}, site)).text(), '본문');
  assert.deepEqual(seen, [['https://a.go.kr/x', ''], ['https://a.go.kr/x', 'S=1'], ['https://b.go.kr/y', '']]);
  await assert.rejects(fetchPage('https://a.go.kr/x', {}, async () => new Response(null, { status: 302, headers: { location: '/x' } })), /계속 넘어감/);
});
