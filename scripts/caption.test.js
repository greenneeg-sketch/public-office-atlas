import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPeopleApi } from '../src/people-api.js';
import { captionFromSearch } from '../src/caption.js';

const atlas = await loadPeopleApi();

test('caption: role title line', () => {
  const result = captionFromSearch(atlas.search({ q: '국회의장', date: '2026-12-11' }));
  assert.equal(result.status, 'ok');
  assert.equal(result.caption.line, '조정식 국회의장');
});

test('caption: same-name people are ambiguous, not merged', () => {
  const result = captionFromSearch(atlas.search({ q: '박지원' }));
  assert.equal(result.status, 'ambiguous');
  assert.ok(result.candidates.length >= 2);
  assert.equal(new Set(result.candidates.map(c => c.id)).size, result.candidates.length);
});

test('caption: past date uses that date officeholder', () => {
  const result = captionFromSearch(atlas.search({ q: '행안위원장', date: '2026-03-30' }));
  assert.equal(result.status, 'ok');
  assert.equal(result.caption.name, '신정훈');
});
