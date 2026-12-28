import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { isSantaSeason } from '../src/santa-season.js';

const source = await readFile(new URL('../src/christmas.js', import.meta.url), 'utf8');
const isChristmasSeason = new Function(`const seoulMonth = ${source.match(/seoulMonth = (.*);/)[1]}; return ${source.match(/isChristmasSeason = (.*);/)[1]}`)();

test('크리스마스 장식은 서울 시간 12월 한 달만 걸린다', () => {
  assert.equal(isChristmasSeason(Date.parse('2026-11-30T23:59:59+09:00')), false);
  assert.equal(isChristmasSeason(Date.parse('2026-12-01T00:00:00+09:00')), true);
  assert.equal(isChristmasSeason(Date.parse('2026-12-31T23:59:59+09:00')), true);
  assert.equal(isChristmasSeason(Date.parse('2027-01-01T00:00:00+09:00')), false);
});

test('산타는 해마다 서울 시간 12월 1일부터 28일까지만 온다', async () => {
  assert.equal(isSantaSeason(Date.parse('2026-12-28T18:00:00+09:00')), false, '2026년은 일찍 끝냈다');
  for (const year of [2027, 2028, 2030]) {
    for (const [at, comes] of [['11-30T23:59:59', false], ['12-01T00:00:00', true], ['12-28T23:59:59', true], ['12-29T00:00:00', false]]) assert.equal(isSantaSeason(Date.parse(`${year}-${at}+09:00`)), comes, `${year}-${at}`);
  }
  // 저절로 올 때도, 달을 눌러 부를 때도 같은 기간을 본다.
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const line of page.split('\n').filter(line => /santa\.(call|update)\(/.test(line))) assert.match(line, /santaSeason/);
});
