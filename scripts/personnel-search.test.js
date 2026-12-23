import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearch, incomplete } from './personnel-search.js';

const feed = title => ({ ok: true, text: async () =>
  `<rss><item><title>${title}</title><link>https://a.example/${title}</link><pubDate>Wed, 23 Dec 2026 23:00:00 GMT</pubDate></item></rss>` });
const queries = Array.from({ length: 99 }, (_, i) => `질의${i}`);

test('검색이 연달아 실패하면 나머지는 묻지 않고 불완전으로 끝낸다', async () => {
  let asked = 0;
  const { search, searchAll, stats } = createSearch({ wait: async () => {}, fetcher: async () => { asked++; throw new Error('시간 초과'); } });
  assert.deepEqual(await searchAll(queries), []);
  assert.ok(asked <= 40, `${asked}번 물음`);
  assert.equal(stats.requests, 99);
  assert.equal(stats.failures.length, 99);
  assert.ok(incomplete(stats));
  const before = asked;
  assert.deepEqual(await search('후보자'), []);
  assert.equal(asked, before);
});

test('띄엄띄엄 실패하면 끝까지 검색한다', async () => {
  const { searchAll, stats } = createSearch({ wait: async () => {}, fetcher: async url => {
    const n = Number(new URL(url).searchParams.get('q').match(/질의(\d+)/)[1]);
    if (n % 10 < 2) throw new Error('HTTP 503');
    return feed(`기사${n}`);
  } });
  assert.equal((await searchAll(queries)).length, 79);
  assert.equal(stats.failures.length, 20);
});

test('응답이 느려 전체 제한 시간을 넘기면 남은 검색을 멈춘다', async () => {
  let clock = 0;
  const { searchAll, stats } = createSearch({ wait: async () => {}, now: () => clock, limit: 300_000,
    fetcher: async url => { clock += 7000; return feed(new URL(url).searchParams.get('q')); } });
  await searchAll(queries);
  assert.ok(clock <= 330_000);
  assert.ok(incomplete(stats));
});
