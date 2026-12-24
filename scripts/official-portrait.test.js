import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dateProblem, findPortrait, memoryProblem, namedAsMember, shapeProblem, uploadedOn, wikiPortrait } from '../src/official-portrait.js';
import { registerPortraits, rememberPortraits, renderPortraits, withoutPhoto } from './register-portraits.js';

const base = 'https://www.mma.go.kr/intro/head.do';
const find = (html, options = {}) => findPortrait(html, base, { name: '홍길동', single: true, previous: ['김이전'], ...options });

test('이름과 직함만 적힌 사진 설명이나 파일 이름으로 본인 사진을 찾는다', () => {
  assert.equal(find('<img src="/a.jpg" alt="제21대 홍 길 동 청장 사진"><p>홍길동</p>').url, 'https://www.mma.go.kr/a.jpg');
  assert.equal(find(`<img src="/f.do?name=${encodeURIComponent('홍길동 청장')}_20261211.jpg" alt=""><p>홍길동</p>`).by, 'name');
  assert.ok(!find('<img src="/a.jpg" alt="홍길동 청장, 신병 교육대 방문 격려"><p>홍길동</p>').url);
  assert.ok(!find('<img src="/text_name.png" alt="홍길동"><p>홍길동</p>').url);
  assert.ok(!find('<!-- <img src="/a.jpg" alt="홍길동 청장 사진"> --><p>홍길동</p>').url);
});

test('직책 사진은 한 사람만 소개하는 페이지에 새 이름만 있을 때 쓴다', () => {
  const html = '<img src="/logo.png" alt="병무청"><img src="/head.jpg" alt="병무청장 사진"><b>홍길동</b>';
  assert.equal(find(html).by, 'post');
  assert.match(find(html, { single: false }).reason, /여러 사람/);
  assert.match(find(html.replace('홍길동', '김이전')).reason, /아직 이름이 없음/);
  assert.match(find(html + '<p>김이전</p>').reason, /전임자/);
  assert.match(find(html + '<img src="/b.jpg" alt="차장 사진"><img src="/c.jpg" alt="병무청장 사진">').reason, /여러 장/);
});

test('이름과 전임자 이름이 한 사진에 함께 있으면 쓰지 않는다', () => {
  assert.match(find(`<img src="/f.do?n=${encodeURIComponent('김이전')}.jpg" alt="홍길동 청장 사진">`).reason, /전임자/);
});

test('역대 기관장 목록에서는 이름이 있는 칸의 사진을 쓴다', () => {
  const cell = (no, name, term) => `<li><img src="/u/${no}.jpg" alt="제 ${no}대 청장 사진"><b>${name}</b><span>${term}</span></li>`;
  assert.equal(find(cell(3, '홍길동', '2026.12.10. ~ 현재') + cell(2, '김이전', '2024 ~ 2026')).url, 'https://www.mma.go.kr/u/3.jpg');
  assert.equal(find(cell(3, '홍길동', '2026.12.10. ~ 현재') + cell(1, '홍길동', '2020 ~ 2022')).url, 'https://www.mma.go.kr/u/3.jpg');
  assert.ok(!find(cell(3, '홍길동', '2026') + cell(1, '홍길동', '2020')).url);
});

test('사진이 취임 무렵에 올라왔을 때만 쓴다. 기관이 전임자 사진을 그대로 둔 경우를 막는다', () => {
  assert.equal(uploadedOn('https://x.go.kr/upload/general/202602040933571190', '2026-12-24'), '2026-02-04');
  assert.equal(uploadedOn('https://x.go.kr/chiefcourt/1739419836471_131036.jpg', '2026-12-24'), '2025-02-13');
  assert.equal(uploadedOn('https://x.go.kr/head.jpg', '2026-12-24'), null);
  assert.equal(dateProblem([null, '2026-12-11'], '2026-12-10'), null);
  assert.equal(dateProblem(['2026-11-20'], '2026-12-10'), null);
  assert.match(dateProblem(['2019-07-26', '2026-12-11'], '2026-12-10'), /취임 전\(2019-07-26\)/);
  assert.match(dateProblem(['2026-12-02'], '2026-12-20', '2026-12-01'), /취임 전/);
  assert.equal(dateProblem(['2026-12-02'], '2026-12-20', '2024-12-01'), null);
  assert.match(dateProblem([null, null], '2026-12-10'), /날짜를 확인하지 못함/);
  assert.match(dateProblem(['2026-12-11'], null), /취임일/);
});

test('누리집을 다시 올려 파일 날짜만 새로워진 전임자 사진을 받지 않는다', () => {
  const url = 'https://x.go.kr/chief.jpg', old = { name: '김이전', hash: 'a' };
  assert.match(memoryProblem(url, 'a', '홍길동', old, '2026-12-24'), /전임자 때와 같은/);
  assert.equal(memoryProblem(url, 'b', '홍길동', old, '2026-12-24'), null);
  assert.match(memoryProblem(url, 'b', '홍길동', undefined, '2026-12-24'), /본 적이 없어/);
  assert.equal(memoryProblem('https://x.go.kr/20261211/chief.jpg', 'b', '홍길동', undefined, '2026-12-24'), null);
});

test('로고, 가로로 긴 장면, 작은 그림을 거른다', () => {
  assert.equal(shapeProblem({ width: 300, height: 400, skin: 0.106 }), null);
  assert.match(shapeProblem({ width: 300, height: 252, skin: 0.003 }), /로고/);
  assert.match(shapeProblem({ width: 900, height: 600, skin: 0.3 }), /비율/);
  assert.match(shapeProblem({ width: 60, height: 75, skin: 0.3 }), /작음/);
});

const said = (title, outlets = ['연합뉴스', 'KBS']) => outlets.map(o => ({ title: `${title} - ${o}` }));
const outletOf = title => title.split(' - ').at(-1);
test('두 매체가 의원이라고 적은 임명만 국회 명부의 사람과 잇는다', () => {
  assert.ok(namedAsMember(said('홍길동 의원, 병무청장 임명'), '홍길동', ['병무청장'], outletOf));
  assert.ok(namedAsMember(said('병무청장에 홍길동 민주당 의원 발탁'), '홍길동', ['병무청장'], outletOf));
  assert.ok(namedAsMember(said('병무청장에 재선 홍길동 의원 지명'), '홍길동', ['병무청장'], outletOf));
  assert.ok(namedAsMember(said('병무청장 후보자에 4선 홍길동 지명'), '홍길동', ['병무청장'], outletOf));
  assert.ok(!namedAsMember(said('박선원 의원, 홍길동 병무청장 임명 환영'), '홍길동', ['병무청장'], outletOf));
  assert.ok(!namedAsMember(said('홍길동 의원, 병무청장 임명', ['KBS']), '홍길동', ['병무청장'], outletOf));
  assert.ok(!namedAsMember(said('홍길동 의원 "병무청장 임명 반대"'), '홍길동', ['병무청장'], outletOf));
  assert.ok(!namedAsMember(said('병무청장에 홍길동 임명'), '홍길동', ['병무청장'], outletOf));
});

test('위키백과는 첫 문단에 그 직책이 있을 때만 정보 상자의 사진을 쓴다', () => {
  const article = "{{공직자 정보\n| 이름 = 홍길동\n| 그림 = Hong Gil-dong 2026.jpg\n}}\n'''홍길동'''은 [[병무청|병무청장]]이다.";
  assert.equal(wikiPortrait(article, ['병무청장']), 'Hong Gil-dong 2026.jpg');
  assert.equal(wikiPortrait(article, ['조달청장']), null);
  assert.equal(wikiPortrait("| 그림 = \n'''홍길동'''은 병무청장이다.", ['병무청장']), null);
});

function world() {
  return {
    organizations: [{ id: 'mma', name: '병무청', country: 'KR' }, { id: 'us', name: '미국', country: 'US' }],
    offices: [{ id: 'mma-head', organizationId: 'mma', title: '병무청장' }, { id: 'us-head', organizationId: 'us', title: '장관' }],
    people: [{ id: 'before', name: '김이전', photo: { url: 'https://www.mma.go.kr/head.jpg' } }, { id: 'auto-new', name: '홍길동' }, { id: 'us-man', name: '존' }],
    sources: [{ id: 'auto-mma-head-2026-12-10', title: 't', url: 'https://s' }],
    terms: [{ officeId: 'mma-head', personId: 'before', startsOn: '2025-01-01', endsOn: '2026-12-09', sourceIds: [] },
      { officeId: 'mma-head', personId: 'auto-new', appointmentAnnouncedOn: '2026-12-10', firstVerifiedOn: '2026-12-10', endsOn: null, sourceIds: ['auto-mma-head-2026-12-10'] },
      { officeId: 'us-head', personId: 'us-man', startsOn: '2026-01-01', endsOn: null, sourceIds: [] }]
  };
}
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(2000)]);
const run = (catalog, { modified = 'Fri, 11 Dec 2026 03:00:00 GMT', skin = 0.3, articles = [], members = [], html = '<img src="/head.jpg" alt="병무청장 사진"><b>홍길동</b>', memory = { 'mma-head': { name: '김이전', hash: 'old' } } } = {}) =>
  registerPortraits(catalog, { memory, today: '2026-12-24', members, pages: [{ url: base, officeIds: ['mma-head'] }], search: async () => articles, commons: async () => null,
    inspect: async () => ({ photo: Buffer.from('small'), width: 300, height: 400, skin }),
    fetcher: async url => url.includes('wikipedia') ? new Response('{"query":{"pages":[{"missing":true}]}}')
      : url.endsWith('.jpg') ? new Response(jpeg, { headers: { 'last-modified': modified } }) : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }) });

test('새 국내 인물의 사진을 보관하고, 덮어쓴 주소를 쓰던 전임자 사진은 뺀다', async () => {
  const catalog = world();
  assert.deepEqual(withoutPhoto(catalog).map(e => e.person.name), ['홍길동']);
  const { done, files } = await run(catalog);
  assert.equal(done.length, 1);
  assert.equal(catalog.people[1].photo.asset, './assets/officials/auto-new.jpg');
  assert.deepEqual([...files.keys()], ['assets/officials/auto-new.jpg']);
  assert.equal(catalog.sources.find(s => s.id === catalog.people[1].photo.sourceId).url, base);
  assert.equal(catalog.people[0].photo, undefined);
  assert.equal(withoutPhoto(catalog).length, 0);
});

test('옛 사진이나 로고면 아무것도 바꾸지 않는다', async () => {
  for (const options of [{ modified: 'Fri, 26 Jul 2019 03:00:00 GMT' }, { skin: 0.01 }, { html: '<img src="/head.jpg" alt="병무청장 사진"><b>김이전</b>' }]) {
    const catalog = world(), result = await run(catalog, options);
    assert.equal(result.missed.length, 1);
    assert.deepEqual(catalog, world());
  }
});

test('현직자의 사진을 기억했다가, 이름만 바뀐 페이지의 같은 사진을 받지 않는다', async () => {
  const before = world(), memory = {};
  before.people.push({ id: 'u', name: '없음' });
  before.terms = [{ ...before.terms[0], endsOn: null }];
  const page = name => async url => url.endsWith('.jpg') ? new Response(jpeg) : new Response(`<img src="/head.jpg" alt="병무청장 사진"><b>${name}</b>`);
  await rememberPortraits(before, [{ url: base, officeIds: ['mma-head'] }], memory, { today: '2026-12-01', fetcher: page('김이전') });
  assert.equal(memory['mma-head'].name, '김이전');
  const { missed } = await run(world(), { memory });
  assert.match(missed[0].reason, /전임자 때와 같은/);
});

test('사진을 기억하는 일은 정한 시간을 넘기지 않고, 날짜가 주소에 있는 공소청은 읽지 않는다', async () => {
  const before = world(), read = [];
  before.terms = [{ ...before.terms[0], endsOn: null }];
  const fetcher = async url => { read.push(url); return new Response('<b>김이전</b>'); };
  await rememberPortraits(before, [{ url: 'https://www.spo.go.kr/a', officeIds: ['mma-head'] }], {}, { today: '2026-12-01', fetcher });
  let clock = 0;
  await rememberPortraits(before, [{ url: base, officeIds: ['mma-head'] }], {}, { today: '2026-12-01', fetcher, limit: 10, now: () => (clock += 20) });
  assert.deepEqual(read, []);
});

test('현직 의원이면 국회 공식 사진에 잇는다', async () => {
  const catalog = world();
  await run(catalog, { members: [{ id: 'm001', name: '홍길동' }], articles: said('홍길동 의원, 병무청장 임명') });
  assert.equal(catalog.people[1].assemblyMemberId, 'm001');
  assert.equal(catalog.people[1].photo, undefined);
});

test('자동으로 들어온 지 2주가 지나도 사진이 없는 사람만 알린다', async () => {
  const result = await run(world(), { skin: 0 });
  assert.equal(renderPortraits(result, '2026-12-20').issue, null);
  const { issue } = renderPortraits(result, '2026-12-26');
  assert.match(issue, /병무청장 홍길동.*로고/);
  assert.match(issue, /missing-portraits:[0-9a-f]{16}/);
  assert.equal(renderPortraits(result, '2027-03-01').issue, null);
});

test('사이트에 보관한 인물 사진 파일이 실제로 있다', () => {
  const { people } = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
  for (const { photo } of people) if (photo?.asset) assert.ok(readFileSync(new URL(`../${photo.asset}`, import.meta.url)).length, photo.asset);
});
