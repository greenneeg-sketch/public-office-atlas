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

test('배율이 1인 노트북도 계속 느리면 가벼운 화면으로 넘어간다', () => {
  const pace = createPace(1);
  run(pace, 40, 7);
  assert.equal(pace.light, 0, '불러오는 동안에는 기다린다');
  run(pace, 40, 5);
  assert.equal(pace.light, 1);
  assert.equal(pace.ratio, .75);
  run(pace, 40, 5);
  assert.equal(pace.light, 2);
  assert.ok(pace.ratio < .75 && pace.interval > 0);
});

test('1초에 두 장 그리는 아주 느린 기기도 놓치지 않는다', () => {
  const pace = createPace(1);
  run(pace, 500, 20);
  assert.equal(pace.light, 2);
});

test('잠깐 느려진 것으로는 가벼운 화면을 켜지 않는다', () => {
  const pace = createPace(1);
  run(pace, 16.7, 12);
  for (let i = 0; i < 6; i++) { run(pace, 60, 1); run(pace, 16.7, 4); }
  assert.equal(pace.light, 0);
});

test('직접 끄면 느려도 다시 켜지 않고, 부드러워져도 가벼운 화면의 화소는 그대로다', () => {
  const pace = createPace(1, { light: 1 });
  run(pace, 16.7, 20);
  assert.equal(pace.ratio, .75);
  pace.choose(false);
  assert.equal(pace.ratio, 1);
  run(pace, 50, 30);
  assert.equal(pace.light, 0);
});

test('촘촘한 휴대폰 화면은 뭉개지지 않을 만큼만 화소를 낮춘다', () => {
  const pace = createPace(1.75, { light: 1 });
  assert.equal(pace.ratio, 1);
});

test('한 번 멈칫한 것으로는 화소를 낮추지 않는다', () => {
  const pace = createPace(1.75);
  run(pace, 16.7, 12);
  for (let i = 0; i < 10; i++) { pace.tick(540); assert.equal(pace.ratio, 1.75); run(pace, 16.7, 3); assert.equal(pace.ratio, 1.75); }
});

test('한때 무거워서 낮춘 화소도 한참 부드러우면 다시 올려 본다', () => {
  const pace = createPace(1.75);
  run(pace, 16.7, 12); run(pace, 28, 6);             // 무거운 구간
  run(pace, 16.7, 6.5); run(pace, 28, 4);            // 올리자마자 또 무거운 구간
  assert.ok(pace.ratio < 1.75);
  run(pace, 16.7, 120);
  assert.equal(pace.ratio, 1.75);
});
