import test from 'node:test';
import assert from 'node:assert/strict';
import { countdown, isNewYearSeason, midnightStart, nearMidnight, show, stageAt, untilMidnight, newYearOf } from '../src/new-year-show.js?v=year';

const seoul = text => Date.parse(`${text}+09:00`);

test('새해 행사는 서울 시간 12월 31일부터 1월 7일까지 저절로 되풀이된다', () => {
  for (const [at, on] of [['2026-12-30T23:59:59', false], ['2026-12-31T00:00:00', true], ['2027-01-01T00:00:00', true],
    ['2027-01-07T23:59:59', true], ['2027-01-08T00:00:00', false], ['2027-07-01T00:00:00', false]]) assert.equal(isNewYearSeason(seoul(at)), on, at);
});

test('하늘에 쓰는 해는 연말이면 다음 해, 아니면 그해다', () => {
  assert.equal(newYearOf(seoul('2026-12-31T23:59:00')), 2027);
  assert.equal(newYearOf(seoul('2027-01-01T00:00:01')), 2027);
  assert.equal(newYearOf(seoul('2027-12-31T12:00:00')), 2028);
});

test('자정에는 첫 종소리가 0시 정각에 울리고 10부터 1까지 센다', () => {
  const before = seoul('2026-12-31T23:59:30');
  assert.equal(untilMidnight(before), 30);
  assert.equal(untilMidnight(seoul('2027-01-01T00:00:00')), 0);
  assert.equal(untilMidnight(seoul('2026-12-30T23:59:50')), null, '새해 자정만 센다');
  assert.equal(untilMidnight(seoul('2027-01-01T00:00:20')), null);
  assert.deepEqual(countdown.map(({ text }) => text), ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']);
  for (const { at, text } of countdown) assert.equal(show.tolls[0] - at, Number(text), `${text}`);
  assert.ok(midnightStart < countdown[0].at, '숫자보다 먼저 시작한다');
});

test('종은 열한 번 치고, 불꽃은 종소리가 시작된 뒤 뜨며 해가 뜨기 전에 끝난다', () => {
  assert.equal(show.tolls.length, 11);
  assert.ok(show.shells.length > 40);
  for (const { at, x, y, z } of show.shells) {
    assert.ok(at > show.tolls[2] && at + 3 < show.dawn + 3, `${at}`);
    assert.ok(Math.abs(x) < 17 && y > 7 && y < 19 && z < 3 && z > -9, `${x}, ${y}, ${z}`);
  }
  assert.ok(show.tolls.at(-1) < show.dawn);
});

test('하늘은 밤에서 해돋이로 갔다가 실제 시각으로 돌아온다', () => {
  assert.equal(stageAt(0).k, 0);
  assert.equal(stageAt(20).k, 1);
  assert.ok(stageAt(20).altitude < -10);
  assert.ok(stageAt(show.dawn + 20).altitude > 5);
  assert.equal(stageAt(show.length).k, 0);
  let last = -90;
  for (let s = show.dawn; s < show.length; s += .5) { const { altitude } = stageAt(s); assert.ok(altitude >= last); last = altitude; }
});

test('자정을 앞둔 4분 동안만 다른 사건을 막는다', () => {
  assert.equal(nearMidnight(seoul('2026-12-31T23:55:00')), false);
  assert.equal(nearMidnight(seoul('2026-12-31T23:56:30')), true);
  assert.equal(nearMidnight(seoul('2026-12-31T23:59:59')), true);
  assert.equal(nearMidnight(seoul('2027-01-01T00:00:01')), false);
  assert.equal(nearMidnight(seoul('2026-12-28T23:59:00')), false);
});
