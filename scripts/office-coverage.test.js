import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { officeholdersOn } from '../src/catalog.js';
import { coverageTargets, readFeed, reportRow, searchQuery } from './office-coverage.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const now = Date.parse('2026-12-19T15:00:00Z');

test('모든 등록 직위에 검색어를 배정한다', () => {
  const targets = coverageTargets(catalog, now);
  assert.deepEqual(targets.map(target => target.id), catalog.offices.map(office => office.id));
  assert.ok(targets.some(target => target.country === 'KP'));
  assert.ok(targets.some(target => target.holders.length > 1));
  for (const target of targets) {
    assert.ok(target.terms.length >= 1, target.id);
    assert.match(searchQuery([target]), /when:14d$/);
  }
});

test('RSS의 유효한 최근 기사만 쓰며 오류 페이지는 실패로 처리한다', () => {
  const makeItem = date => `<item><title>인사 &amp; 취임</title><link>https://news.google.com/article/a</link><pubDate>${date}</pubDate></item>`;
  const xml = `<rss><channel>${makeItem('Fri, 18 Dec 2026 12:00:00 GMT')}${makeItem('Tue, 1 Dec 2026 12:00:00 GMT')}</channel></rss>`;
  assert.deepEqual(readFeed(xml, now).map(article => article.title), ['인사 & 취임']);
  assert.throws(() => readFeed('<html>Too many requests</html>', now));
});

test('직위가 다른 뉴스, 공식 자료 미확인, 조회 실패를 구분한다', () => {
  const url = 'https://agency.example/current';
  const target = { terms: ['서울시 교육감'], rosters: [{ url }], holders: [{ name: '김도시', term: { sources: [], verificationSources: [] } }] };
  const oldNames = new Map([[url, { text: '<script>김도시</script><p>최도시</p>' }]]);
  const exactNames = new Map([[url, { text: '<p>김도시</p>' }]]);
  const neighboringNews = { articles: [{ title: '부산시 교육감 취임 - 언론', date: now }] };
  const matchingNews = { articles: [{ title: '서울시 교육감 취임 - 언론', date: now }] };
  assert.equal(reportRow(target, neighboringNews, oldNames).status, 'official_review');
  assert.equal(reportRow(target, neighboringNews, exactNames).status, 'official_names');
  assert.equal(reportRow(target, { error: 'HTTP 429' }, exactNames).status, 'search_error');
  assert.equal(reportRow(target, matchingNews, exactNames).status, 'review');
});

test('결과표의 등록 인물은 공개 화면의 최신 현직자와 같다', () => {
  const shown = new Map(officeholdersOn(catalog, catalog.asOf, true, now).map(office => [office.id, office.holders.map(p => p.name)]));
  for (const target of coverageTargets(catalog, now)) assert.deepEqual(target.holders.map(p => p.name), shown.get(target.id), target.id);
  assert.ok(coverageTargets(catalog, now).find(target => target.id === 'president').holders.length);
});

test('한 기관에 같은 이름의 직위를 두 번 등록하지 않는다', () => {
  const names = catalog.offices.map(office => `${office.organizationId} ${office.title}`);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), []);
});
