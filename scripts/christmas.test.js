import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/christmas.js', import.meta.url), 'utf8');
const isChristmasSeason = new Function(`const seoulMonth = ${source.match(/seoulMonth = (.*);/)[1]}; return ${source.match(/isChristmasSeason = (.*);/)[1]}`)();

test('크리스마스 장식은 서울 시간 12월 한 달만 걸린다', () => {
  assert.equal(isChristmasSeason(Date.parse('2026-11-30T23:59:59+09:00')), false);
  assert.equal(isChristmasSeason(Date.parse('2026-12-01T00:00:00+09:00')), true);
  assert.equal(isChristmasSeason(Date.parse('2026-12-31T23:59:59+09:00')), true);
  assert.equal(isChristmasSeason(Date.parse('2027-01-01T00:00:00+09:00')), false);
});
