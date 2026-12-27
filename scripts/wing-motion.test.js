import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrone, escort, escortOne, flyDrone, makeRoom, wingSize } from '../src/wing-motion.js';

const lead = { x: 3, y: .06, z: -2, yaw: .8 }, middle = { x: 3.3, y: .06, z: -2.4, yaw: 2 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('세 대는 서로 부딪히지 않고 사람 머리 위쪽에 뜬다', () => {
  for (const moving of [0, .5, 1]) for (let t = 0; t < 60; t += .5) {
    const spots = Array.from({ length: wingSize }, (_, i) => escort(i, { lead, middle, moving }, t).at);
    for (const [i, a] of spots.entries()) {
      assert.ok(a.y - .06 > 1.05 && a.y < 2.1 && Math.hypot(a.x - middle.x, a.z - middle.z) < 2);
      for (const b of spots.slice(i + 1)) assert.ok(gap(a, b) > .24, `${moving} ${t} ${gap(a, b)}`);
    }
  }
  for (let t = 0; t < 30; t += .5) {
    const [a, b, c] = [0, 1, 2].map(i => escortOne(i, lead, t).at);
    assert.ok(gap(a, b) > .5 && gap(b, c) > .5 && gap(a, c) > .5);
  }
});

test('달리는 사람을 놓치지 않고 따라가다가, 서면 가만히 뜬다', () => {
  const person = { ...lead, yaw: 0 }, drone = createDrone();
  for (let i = 0; i < 360; i++) { if (i < 240) person.z += 3.5 / 60; flyDrone(drone, escortOne(1, person, 0), 1 / 60); assert.ok(gap(drone, escortOne(1, person, 0).at) < 1.4); }
  assert.ok(gap(drone, escortOne(1, person, 0).at) < .02 && Math.hypot(drone.vx, drone.vz) < .02 && Math.abs(drone.pitch) < .02 && drone.size === 1);
});

test('벽 쪽 드론은 사람 곁으로 다가서고, 자리가 없으면 접힌다', () => {
  const goal = escortOne(1, { x: 0, y: 0, z: 0, yaw: 0 }, 0);
  assert.ok(goal.at.x < -.4);
  const near = makeRoom(goal, x => x > -.3);
  assert.ok(near.at.x > -.3);
  assert.equal(makeRoom(goal, () => false), null);
  const drone = flyDrone(createDrone(), goal, .5);
  for (let i = 0; i < 30; i++) flyDrone(drone, null, 1 / 60);
  assert.ok(drone.size === 0 && !drone.placed);
});

test('순간이동하면 새 자리에서 다시 펼쳐지고, 멈칫해도 튀지 않는다', () => {
  const drone = createDrone(), here = { x: 0, y: 0, z: 0, yaw: 0 };
  for (let i = 0; i < 60; i++) flyDrone(drone, escortOne(0, here, 0), 1 / 60);
  const there = { ...here, x: 90 };
  flyDrone(drone, escortOne(0, there, 0), 1 / 60);
  assert.ok(gap(drone, escortOne(0, there, 0).at) < .05 && drone.size < .1);
  for (let i = 0; i < 200; i++) flyDrone(drone, escortOne(0, there, i * .05), .05);
  assert.ok(gap(drone, escortOne(0, there, 10).at) < .2);
});
