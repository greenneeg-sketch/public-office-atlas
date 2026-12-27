import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrone, escort, flyDrone, makeRoom, sortie, wingSize } from '../src/wing-motion.js';

const lead = { x: 3, y: .06, z: -2, yaw: .8 }, middle = { x: 3.3, y: .06, z: -2.4 }, home = { x: 3, y: 1.08, z: -2 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('세 대는 서로 부딪히지 않고 사람 머리 위쪽에 뜬다', () => {
  for (let t = 0; t < 60; t += .5) {
    const spots = Array.from({ length: wingSize }, (_, i) => escort(i, { lead, middle }, t).at);
    for (const [i, a] of spots.entries()) {
      assert.ok(a.y - .06 > 1.05 && a.y < 2.1 && Math.hypot(a.x - middle.x, a.z - middle.z) < 2);
      for (const b of spots.slice(i + 1)) assert.ok(gap(a, b) > .24, `${t} ${gap(a, b)}`);
    }
  }
});

test('취재를 시작하면 어깨 위에서 떠오르고, 끝나면 돌아와 접힌다', () => {
  const drone = createDrone(), goal = escort(1, { lead, middle }, 0);
  for (let i = 0; i < 60; i++) flyDrone(drone, sortie(drone, null, home, false), 1 / 60);
  assert.ok(!drone.placed && drone.size === 0, '취재 전에는 뜨지 않는다');
  flyDrone(drone, sortie(drone, goal, home, true), 1 / 60);
  assert.ok(gap(drone, home) < .1 && drone.size < .1);
  for (let i = 0; i < 240; i++) flyDrone(drone, sortie(drone, goal, home, true), 1 / 60);
  assert.ok(gap(drone, goal.at) < .02 && drone.size === 1 && Math.abs(drone.pitch) < .02);
  const walking = { ...home };
  for (let i = 0; i < 300; i++) { walking.x += 1.48 / 60; flyDrone(drone, sortie(drone, null, walking, false), 1 / 60); }
  assert.ok(!drone.placed && drone.size === 0, '걷기 시작한 사람에게도 돌아온다');
});

test('접히는 중에 취재가 다시 시작되면 다시 뜬다', () => {
  const drone = createDrone(), goal = escort(0, { lead, middle }, 0);
  for (let i = 0; i < 120; i++) flyDrone(drone, sortie(drone, goal, home, true), 1 / 60);
  for (let i = 0; i < 40; i++) flyDrone(drone, sortie(drone, null, home, false), 1 / 60);
  for (let i = 0; i < 180; i++) flyDrone(drone, sortie(drone, goal, home, true), 1 / 60);
  assert.ok(drone.size === 1 && gap(drone, goal.at) < .03);
});

test('벽 쪽 드론은 사람 곁으로 다가서고, 자리가 없으면 뜨지 않는다', () => {
  const goal = { at: { x: -1, y: 1.4, z: 0 }, to: { x: 0, y: .8, z: 0 } };
  assert.ok(makeRoom(goal, x => x > -.6).at.x > -.6);
  assert.equal(makeRoom(goal, () => false), null);
  const drone = createDrone();
  flyDrone(drone, sortie(drone, null, home, true), 1 / 60);
  assert.ok(!drone.placed);
});

test('멈칫해도 튀지 않는다', () => {
  const drone = createDrone();
  for (let i = 0; i < 200; i++) flyDrone(drone, sortie(drone, escort(0, { lead, middle }, i * .05), home, true), .05);
  assert.ok(gap(drone, escort(0, { lead, middle }, 10).at) < .2);
});
