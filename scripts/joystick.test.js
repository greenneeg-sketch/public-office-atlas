import assert from 'node:assert/strict';
import test from 'node:test';
import { createJoystick, mapDirection, stickVector } from '../src/joystick.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);

test('a resting thumb does not move anything', () => {
  assert.deepEqual(stickVector(3, -2, 40), { x: 0, y: 0 });
});

test('every direction reaches the same full speed and no more', () => {
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const angle = degrees * Math.PI / 180;
    const { x, y } = stickVector(Math.cos(angle) * 90, Math.sin(angle) * 90, 40);
    near(Math.hypot(x, y), 1);
    near(Math.atan2(Math.sin(angle - Math.atan2(y, x)), Math.cos(angle - Math.atan2(y, x))), 0);
  }
});

test('a gentle push is slower than a full push', () => {
  const gentle = stickVector(16, 0, 40).x, firm = stickVector(32, 0, 40).x;
  assert.ok(gentle > 0 && gentle < firm && firm < 1);
});

test('pushing up always moves away from the camera', () => {
  for (const yaw of [0, .7, Math.PI / 2, Math.PI, -2.1]) {
    const { x, z } = mapDirection(0, -1, yaw);   // 카메라는 (sin yaw, cos yaw) 쪽에 있다
    near(x, -Math.sin(yaw));
    near(z, -Math.cos(yaw));
  }
});

test('keyboard and stick together never exceed full speed', () => {
  const { x, z } = mapDirection(1.8, -1.6, .4);
  near(Math.hypot(x, z), 1);
});

test('손을 뗀 신호를 놓쳐도 다시 짚으면 스틱이 풀린다', () => {
  const on = {}, base = { querySelector: () => ({ style: {}, offsetWidth: 40 }), classList: { add() {}, remove() {} }, hasPointerCapture: () => false, setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 120 }), addEventListener: (type, run) => { on[type] = run; } };
  const stick = createJoystick(base), touch = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, button: 0, preventDefault() {} });
  on.pointerdown(touch(1, 110, 60));
  assert.equal(stick.x, 1);
  on.pointerdown(touch(2, 10, 60));
  assert.equal(stick.x, -1);
  on.pointerup(touch(2, 10, 60));
  assert.equal(stick.x, 0);
});
