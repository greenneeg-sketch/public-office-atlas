import assert from 'node:assert/strict';
import test from 'node:test';
import { boardRoute, fromVan, inVan, rideShape, vanDoor, vanSeat, vanStep, besideCar, createCar, createWalker, doorstep, drive, personHits, vanHits, walk } from '../src/street-motion.js';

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

test('어느 쪽에서 타도 차를 뚫지 않고 운전석 문 앞으로 간다', () => {
  for (const start of [{ x: -.7, z: .3 }, { x: -.6, z: -.6 }, { x: 0, z: 1 }, { x: .1, z: -1.1 }, { x: .8, z: -.4 }]) {
    let from = start;
    const route = boardRoute(start);
    assert.deepEqual(route.at(-1), vanDoor);
    for (const to of route) {
      for (let t = 0; t <= 1; t += .05) {
        const x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
        assert.ok(Math.abs(x) > .36 || z > .69 || z < -.8, `차 안을 지난다: ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
      from = to;
    }
  }
});

test('차 기준 자리와 땅 위 자리를 서로 되돌릴 수 있다', () => {
  const car = createCar(3, -2, 1.1), back = fromVan(car, inVan(car, vanDoor));
  assert.ok(Math.abs(back.x - vanDoor.x) < 1e-9 && Math.abs(back.z - vanDoor.z) < 1e-9);
});

test('문이 열린 동안에만 드나들고, 타고 나면 문이 닫힌다', () => {
  assert.deepEqual([rideShape(0).door, rideShape(0).move, rideShape(1).door, rideShape(1).move, rideShape(1).seated], [0, 0, 0, 1, 1]);
  for (let at = 0; at <= 1; at += .02) { const { move, door } = rideShape(at); if (move > .05 && move < .95) assert.ok(door > .8, `닫힌 문을 지난다: ${at}`); }
});

test('열리고 닫히는 문이 타는 사람을 스치지 않는다', () => {
  // 문은 (.335, .47)을 축으로 1.3라디안까지 열리고 길이는 약 .5다.
  const mix = (a, b, k) => a + (b - a) * k;
  for (let at = 0; at <= 1; at += .01) {
    const { door, near, move } = rideShape(at), turn = 1.3 * door;
    const x = mix(mix(vanDoor.x, vanStep.x, near), vanSeat.x, move), z = mix(mix(vanDoor.z, vanStep.z, near), vanSeat.z, move);
    if (x < .4) continue;                                // 차 안에 들어온 뒤
    const dx = Math.sin(turn), dz = -Math.cos(turn), along = Math.max(0, Math.min(.5, (x - .335) * dx + (z - .47) * dz));
    const gap = Math.hypot(x - .335 - dx * along, z - .47 - dz * along);
    assert.ok(gap > .17, `문이 몸에 닿는다: ${at.toFixed(2)} ${gap.toFixed(3)}`);
  }
});
