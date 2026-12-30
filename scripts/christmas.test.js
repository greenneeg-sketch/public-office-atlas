import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { isSantaSeason } from '../src/santa-season.js';

const source = await readFile(new URL('../src/christmas.js', import.meta.url), 'utf8');

test('눈과 크리스마스 장식, 캐럴은 산타와 같은 기간에만 나온다', () => {
  assert.match(source, /export const isChristmasSeason = isSantaSeason;/);
  assert.match(source, /export const christmas = isChristmasSeason\(Date\.now\(\)\);/);
  assert.equal(isSantaSeason(Date.parse('2026-12-30T12:00:00+09:00')), false, '2026년은 사용자 요청으로 걷었다');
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
