import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle } from '../src/sea-battle.js';
import { createBoat } from '../src/boat-motion.js';

const open = { blocked: () => false };
let seed = 7;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
function run(battle, ship, seconds, each = () => {}) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) { each(i / 60); events.push(...battle.update(1 / 60, ship, open)); }
  return events;
}
const kinds = events => events.map(event => event.type);
const foeAt = (x, z, yaw = 0) => ({ x, z, yaw, speed: 0, strength: 3, burning: 0, sinking: 0, reload: 99, side: 1 });

test('섬 가까이에서는 적선이 나오지 않고 먼바다에서만 나온다', () => {
  const battle = createBattle(random);
  assert.deepEqual(kinds(run(battle, createBoat(8, 29), 20)), []);
  const events = run(battle, createBoat(0, 45), 6);
  assert.ok(events.some(event => event.type === 'wave'));
  assert.ok(battle.foes.length >= 2);
  for (const foe of battle.foes) assert.ok(Math.hypot(foe.x, foe.z) > 31);
});

test('적선은 막힌 곳에 나오지 않는다', () => {
  const battle = createBattle(random);
  const ship = createBoat(0, 45);
  for (let i = 0; i < 600; i++) battle.update(1 / 60, ship, { blocked: (x, z) => z > 40 && x > 0 });
  assert.ok(battle.foes.length && battle.foes.every(foe => !(foe.z > 40 && foe.x > .5)));
});

test('대포는 양옆으로 나가고 다시 쏘려면 장전해야 한다', () => {
  const battle = createBattle(random), ship = createBoat(0, 100);
  assert.equal(battle.fire(ship), true);
  assert.equal(battle.fire(ship), false);
  assert.ok(battle.balls.some(ball => ball.vx > 5) && battle.balls.some(ball => ball.vx < -5));
  run(battle, ship, 2);
  assert.equal(battle.fire(ship), true);
});

test('옆에 있는 적선은 포탄을 맞고 가라앉는다', () => {
  const battle = createBattle(random), ship = createBoat(0, 100);
  battle.foes.push(foeAt(6, 100));
  const events = run(battle, ship, 8, () => battle.fire(ship));
  assert.ok(kinds(events).includes('hit') && kinds(events).includes('sink') && kinds(events).includes('won'));
  assert.equal(battle.sunk, 1);
});

test('용머리 불은 앞에 있는 적선만 태운다', () => {
  const battle = createBattle(random), ship = createBoat(0, 100);
  const ahead = foeAt(0, 103.5, 1.5), behind = foeAt(0, 96, 1.5);
  battle.foes.push(ahead, behind);
  battle.breathe(ship);
  run(battle, ship, .8);
  assert.ok(ahead.burning > 0 && ahead.strength < 3);
  assert.equal(behind.strength, 3);
});

test('부스터로 들이받으면 크게 부서지고, 두 배가 겹치지 않는다', () => {
  const battle = createBattle(random), ship = createBoat(0, 100, 0, 14);
  const foe = foeAt(0, 101.4, 1.5);
  battle.foes.push(foe);
  const events = run(battle, ship, .2);
  assert.ok(kinds(events).includes('ram') && foe.strength <= 1 && ship.speed < 10);
  assert.ok(Math.hypot(foe.x - ship.x, foe.z - ship.z) >= 1);
});

test('적의 포탄에 맞아도 흔들릴 뿐 가라앉지 않는다', () => {
  const battle = createBattle(random), ship = createBoat(0, 100);
  battle.foes.push({ ...foeAt(5, 100), reload: 0 }, { ...foeAt(-5, 100), reload: 0 }, { ...foeAt(0, 105), reload: 0 });
  const events = run(battle, ship, 40);
  assert.ok(kinds(events).includes('struck'));
  assert.ok(Number.isFinite(ship.x) && ship.speed >= 0);
});

test('멀리 달아나거나 섬으로 돌아오면 싸움이 끝난다', () => {
  const battle = createBattle(random), ship = createBoat(0, 45);
  run(battle, ship, 6);
  Object.assign(ship, { x: 0, z: 400 });
  assert.ok(kinds(run(battle, ship, .1)).includes('escaped'));
  assert.equal(battle.foes.length, 0);
});
