import assert from 'node:assert/strict';
import test from 'node:test';
import { besideCar, createCar, createWalker, doorstep, drive, personHits, vanHits, walk } from '../src/street-motion.js';

const field = (blocked = () => false, heightAt = () => 0) => ({ blocked, heightAt });
const repeat = (seconds, step) => { for (let i = 0; i < seconds * 60; i++) step(1 / 60); };

test('걷기보다 달리기가 빠르고, 가는 쪽을 바라본다', () => {
  const slow = createWalker(0, 0), fast = createWalker(0, 0);
  repeat(2, dt => { walk(slow, field(), { x: 1, z: 0 }, dt); walk(fast, field(), { x: 1, z: 0, run: true }, dt); });
  assert.ok(slow.x > 2.8 && fast.x > slow.x * 1.8);
  assert.ok(Math.abs(slow.yaw - Math.PI / 2) < .01);
});

test('벽은 뚫지 못하고 비스듬히 걸으면 벽을 따라 간다', () => {
  const person = createWalker(0, 0), wall = field(x => x > 1);
  repeat(3, dt => walk(person, wall, { x: .7, z: .7, run: true }, dt));
  assert.ok(person.x < 1 && person.z > 4);
  assert.equal(personHits(wall, person.x, person.z), 0);
});

test('낮은 턱은 오르고 높은 벽면은 오르지 못한다', () => {
  const low = createWalker(0, 0), high = createWalker(0, 0);
  repeat(2, dt => {
    walk(low, field(undefined, x => x > 1 ? .15 : 0), { x: 1, z: 0 }, dt);
    walk(high, field(undefined, x => x > 1 ? .8 : 0), { x: 1, z: 0 }, dt);
  });
  assert.ok(low.x > 2 && Math.abs(low.y - .15) < .01);
  assert.ok(high.x < 1);
});

test('뛰면 떠올랐다가 다시 땅에 선다', () => {
  const person = createWalker(0, 0);
  walk(person, field(), { x: 0, z: 0, jump: true }, 1 / 60);
  assert.ok(person.lift > 0);
  repeat(1, dt => walk(person, field(), { x: 0, z: 0 }, dt));
  assert.equal(person.lift, 0);
});

test('차는 앞으로 가고, 오른쪽으로 꺾고, 멈춘 뒤에 후진한다', () => {
  const car = createCar(0, 0);
  repeat(1.5, dt => drive(car, field(), { throttle: 1, turn: 0 }, dt));
  assert.ok(car.z > 3 && Math.abs(car.x) < .001);
  repeat(.4, dt => drive(car, field(), { throttle: 1, turn: 1 }, dt));
  assert.ok(car.x < 0 && car.yaw < 0);   // 뒤에서 보면 +z를 볼 때 오른쪽은 -x
  drive(car, field(), { throttle: -1, turn: 0 }, 1 / 60);
  assert.ok(car.braking && car.speed > 0);
  repeat(2.5, dt => drive(car, field(), { throttle: -1, turn: 0 }, dt));
  assert.ok(car.speed < -1 && !car.braking);
});

test('차는 전속력으로 달려도 벽을 뚫지 않고, 부딪힌 뒤 빠져나온다', () => {
  const car = createCar(0, 0), wall = field((x, z) => z > 8);
  repeat(8, dt => { drive(car, wall, { throttle: 1, turn: 0 }, dt); assert.ok(car.z < 7.6); });
  assert.equal(vanHits(wall, car.x, car.z, car.yaw, true), 0);
  const stuck = car.z;
  repeat(1.5, dt => drive(car, wall, { throttle: -1, turn: 0 }, dt));
  assert.ok(car.z < stuck - 1);
});

test('내릴 때는 막히지 않은 쪽에 선다', () => {
  const car = createCar(0, 0);
  assert.ok(besideCar(car, field(x => x > .4)).x < 0);
  assert.equal(besideCar(car, field(() => true)), null);
});

test('현관 앞은 건물 정면에서 막히기 바로 전 자리다', () => {
  const step = doorstep(field((x, z) => z < 1.5), { x: 0, z: 0, yaw: 0 });
  assert.ok(step.z > 1.6 && step.z < 1.75);
  assert.equal(doorstep(field(() => true), { x: 0, z: 0, yaw: 0 }), null);
});

test('기둥을 비스듬히 받아도 끼지 않고 비껴 지나간다', () => {
  const pole = field((x, z) => Math.hypot(x - .28, z - 3) < .08), car = createCar(0, 0);
  repeat(3, dt => { drive(car, pole, { throttle: 1, turn: 0 }, dt); assert.equal(vanHits(pole, car.x, car.z, car.yaw), 0); });
  assert.ok(car.z > 5);
});

test('앞뒤 기둥 사이에 꽉 끼어도 빠져나온다', () => {
  const posts = [[-.36, .72], [.36, .72], [-.36, -.85], [.36, -.85], [-.42, 0], [.42, 0]];
  const pit = field((x, z) => posts.some(([a, b]) => Math.hypot(x - a, z - b) < .07)), car = createCar(0, 0);
  repeat(6, dt => drive(car, pit, { throttle: 1, turn: 0 }, dt));
  assert.ok(car.z > 2);
});
