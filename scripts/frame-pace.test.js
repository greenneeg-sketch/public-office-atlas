import assert from 'node:assert/strict';
import test from 'node:test';
import { createPace } from '../src/frame-pace.js';

// ms 간격으로 seconds초 동안 돌린다.
const run = (pace, ms, seconds) => { for (let past = 0; past < seconds * 1000; past += ms) pace.tick(ms); };

test('느린 기기는 몇 초 안에 화소를 가장 낮은 단계까지 줄인다', () => {
  const pace = createPace(2);
  run(pace, 80, 5);
  assert.equal(pace.ratio, 1);
  assert.equal(pace.shadowEvery, 4);
});

test('빠른 기기는 선명도를 그대로 두고 그림자는 두 장면에 한 번 그린다', () => {
  const pace = createPace(2);
  run(pace, 16.7, 20);
  assert.equal(pace.ratio, 2);
  assert.equal(pace.shadowEvery, 2);
});

test('처음 불러오며 잠깐 느렸으면 60Hz 화면에서도 다시 선명해진다', () => {
  const pace = createPace(2);
  run(pace, 60, 3);
  assert.ok(pace.ratio < 2);
  run(pace, 16.7, 60);
  assert.equal(pace.ratio, 2);
});

test('올렸다가 다시 느려진 단계로는 곧바로 되돌아가지 않는다', () => {
  const pace = createPace(2);
  let changes = 0;
  // 1.25까지는 부드럽고 그보다 높으면 느린 기기
  for (let past = 0; past < 180_000;) {
    const ms = pace.ratio > 1.25 ? 26 : 16.7;
    if (pace.tick(ms)) changes++;
    past += ms;
  }
  assert.equal(pace.ratio, 1.25);
  assert.ok(changes < 12, `${changes}번 바뀜`);
});

test('다른 창에 다녀온 긴 멈춤은 느린 것으로 치지 않는다', () => {
  const pace = createPace(2);
  run(pace, 16.7, 3);
  assert.equal(pace.tick(30_000), false);
  assert.equal(pace.ratio, 2);
});
