import assert from 'node:assert/strict';
import test from 'node:test';
import { boatSpeed, createBoat, hullHits, sail } from '../src/boat-motion.js';

const sea = (blocked = () => false) => ({ blocked });
const repeat = (seconds, step) => { for (let i = 0; i < seconds * 60; i++) step(1 / 60); };
const ahead = { throttle: 1, turn: 0 };

test('배는 최대 속력까지만 빨라지고, 부스터를 쓰면 그 속력을 넘는다', () => {
  const boat = createBoat(0, 0);
  repeat(12, dt => sail(boat, sea(), ahead, dt));
  assert.ok(boat.speed > boatSpeed.top * .97 && boat.speed <= boatSpeed.top);
  repeat(4, dt => sail(boat, sea(), { ...ahead, boost: true }, dt));
  assert.ok(boat.speed > boatSpeed.top * 1.8 && boat.speed <= boatSpeed.boost);
});

test('부스터를 놓으면 다시 최대 속력으로 돌아온다', () => {
  const boat = createBoat(0, 0);
  repeat(5, dt => sail(boat, sea(), { ...ahead, boost: true }, dt));
  repeat(6, dt => sail(boat, sea(), ahead, dt));
  assert.ok(boat.speed <= boatSpeed.top + .01 && boat.boosting < .02);
});

test('부스터만 눌러도 앞으로 나간다', () => {
  const boat = createBoat(0, 0);
  repeat(2, dt => sail(boat, sea(), { throttle: 0, turn: 0, boost: true }, dt));
  assert.ok(boat.z > 5);
});

test('오른쪽으로 꺾으면 오른쪽으로 돌고, 멈춘 배도 천천히 방향을 바꾼다', () => {
  const boat = createBoat(0, 0), still = createBoat(0, 0);
  repeat(2, dt => { sail(boat, sea(), { throttle: 1, turn: 1 }, dt); sail(still, sea(), { throttle: 0, turn: 1 }, dt); });
  assert.ok(boat.x < -.5 && boat.yaw < -.8);   // 뒤에서 보면 +z를 볼 때 오른쪽은 -x
  assert.ok(still.yaw < -.2 && Math.hypot(still.x, still.z) < .3);
});

test('뒤로 당기면 멈춘 뒤 후진한다', () => {
  const boat = createBoat(0, 0);
  repeat(2, dt => sail(boat, sea(), ahead, dt));
  repeat(6, dt => sail(boat, sea(), { throttle: -1, turn: 0 }, dt));
  assert.ok(boat.speed < -1);
});

test('부스터로 달려도 육지를 뚫지 않고, 부딪힌 뒤 빠져나온다', () => {
  const boat = createBoat(0, 0), shore = sea((x, z) => z > 20);
  repeat(6, dt => { sail(boat, shore, { ...ahead, boost: true }, dt); assert.equal(hullHits(shore, boat.x, boat.z, boat.yaw), 0); });
  const stopped = boat.z;
  repeat(3, dt => sail(boat, shore, { throttle: -1, turn: 0 }, dt));
  assert.ok(boat.z < stopped - 1);
});

test('육지에 비스듬히 닿으면 멈추지 않고 해안을 따라 미끄러진다', () => {
  const boat = createBoat(0, 0, .35), shore = sea(x => x > 3);
  repeat(8, dt => { sail(boat, shore, ahead, dt); assert.equal(hullHits(shore, boat.x, boat.z, boat.yaw), 0); });
  assert.ok(boat.z > 20);
});

test('좁은 곳에 걸친 채 시작해도 빠져나온다', () => {
  const boat = createBoat(0, 0), rock = sea((x, z) => x > .2 && z < .2);
  assert.ok(hullHits(rock, 0, 0, 0) > 0);
  repeat(4, dt => sail(boat, rock, ahead, dt));
  assert.ok(boat.z > 5);
});

test('먼바다까지 막힘 없이 나간다', () => {
  const boat = createBoat(0, 0);
  repeat(60, dt => sail(boat, sea(), { ...ahead, boost: true }, dt));
  assert.ok(boat.z > 700);
});

test('교각 사이에 뱃머리가 끼어도 튕겨 나와 방향을 돌려 빠져나온다', () => {
  // 앞이 좁아지는 틈에 부스터로 밀어 넣는다
  const wedge = sea((x, z) => z > 3 && Math.abs(x) > Math.max(.05, .8 - (z - 3)));
  const boat = createBoat(0, 0);
  repeat(4, dt => sail(boat, wedge, { ...ahead, boost: true }, dt));
  repeat(6, dt => sail(boat, wedge, { throttle: 1, turn: 1, boost: true }, dt));
  assert.ok(Math.hypot(boat.x, boat.z) > 15, `${boat.x}, ${boat.z}`);
});
