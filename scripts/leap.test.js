import assert from 'node:assert/strict';
import test from 'node:test';
import { besideRide, createLeap, createTerrain, findEdge, footing, leapOff, moveLeap, perchGround, roofSpot, shoreStand } from '../src/leap.js';
import { createWalker, walk } from '../src/street-motion.js';
import { cameraNear, pushRobot, tallest, lowest } from '../src/control-plan.js';
import { chutePose, fallPose, swimPose, cameraPose } from '../src/crew-pose.js';

// 땅은 x < 10, 그 밖은 바다(수면 -.38, 깊이 20). x -4..-2, z -1..1에는 높이 4의 건물이 있다.
const seaLevel = -.38, roof = (x, z) => x > -4 && x < -2 && Math.abs(z) < 1 ? 4 : 0;
const ground = { heightAt: () => 0, blocked: (x, z) => x > 10 || roof(x, z) > 0, topAt: roof };
const world = {
  surface: x => x < 10 ? { ground: 0, water: -Infinity } : { ground: -20, water: seaLevel },
  hits: () => false,
  deep: { seaLevel, gap: (x, y) => x < 10.4 ? -1 : Math.min(y + 20, x - 10.4), away: () => ({ x: 1, y: 0, z: 0 }) }
};
const terrain = createTerrain(ground, world), dt = 1 / 60, still = { x: 0, z: 0 };
const run = (leap, walker, input, seconds, stand) => { const news = []; for (let i = 0; i < seconds * 60; i++) { const got = moveLeap(leap, walker, terrain, input, dt, stand); if (got) { news.push(got); if (got === 'land' || got === 'ashore') break; } } return news; };

test('건물 위에 서고, 가장자리에서만 뛰어내린다', () => {
  const walker = createWalker(-3, 0); walker.y = 4;
  assert.equal(terrain.support(-3, 0, 4), 4);
  assert.equal(findEdge(terrain, { x: -3, z: 0, y: 4 }, 1, 0, .6), null);
  const edge = findEdge(terrain, walker, 1, 0);
  assert.ok(edge && Math.abs(edge.drop - 4) < .01 && !edge.wet);
  const leap = leapOff(walker, 1, 0, edge);
  assert.equal(run(leap, walker, still, 6).at(-1), 'land');
  assert.ok(walker.x > -2 && walker.y === 0);
});

test('높은 데서 떨어지면 낙하산이 저절로 펴지고 천천히 내려앉는다', () => {
  const walker = createWalker(0, 0); walker.y = 23;
  const leap = createLeap(walker, 'fall'), news = run(leap, walker, { x: 0, z: 1 }, 1.5);
  assert.deepEqual(news, ['open']);
  assert.equal(leap.mode, 'chute');
  run(leap, walker, still, 3);
  assert.ok(leap.vy > -2 && leap.vy < -1.2);
  assert.equal(run(leap, walker, still, 30).at(-1), 'land');
  assert.ok(leap.hard < .1);
});

test('낙하산은 스틱 쪽으로 돌고, 하강을 누르면 빨리 내려간다', () => {
  const fall = lift => { const walker = createWalker(0, 0); walker.y = 20; const leap = createLeap(walker, 'chute'); leap.open = 1; run(leap, walker, { x: -1, z: 0, lift }, 2.5); return walker; };
  assert.ok(fall(0).x < -4);
  assert.ok(fall(-1).y < fall(0).y - 2);
});

test('바다에 떨어지면 헤엄치고, 잠수했다가 떠오른다', () => {
  const walker = createWalker(14, 0); walker.y = 3;
  const leap = createLeap(walker, 'fall');
  assert.ok(run(leap, walker, still, 4).includes('splash'));
  assert.equal(leap.mode, 'swim');
  run(leap, walker, still, 3);
  assert.ok(Math.abs(walker.y - (seaLevel - .5)) < .05);
  run(leap, walker, { ...still, lift: -1 }, 3);
  assert.ok(leap.deep && walker.y < -3);
  const held = walker.y;
  run(leap, walker, still, 2);
  assert.ok(Math.abs(walker.y - held) < .8);
  run(leap, walker, { ...still, lift: 1 }, 6);
  assert.ok(!leap.deep);
});

test('뭍 쪽으로 헤엄치면 올라선다', () => {
  const walker = createWalker(11.5, 0); walker.y = seaLevel - .5;
  const leap = createLeap(walker, 'swim'), news = run(leap, walker, { x: -1, z: 0 }, 6, shoreStand(ground, terrain, () => {}));
  assert.deepEqual(news, ['climb', 'ashore']);
  assert.ok(walker.x < 10 && Math.abs(walker.y) < .02);
});

test('지붕에서는 걸어 다니되 낭떠러지에서 멈춘다', () => {
  const walker = createWalker(-3, 0); walker.y = 4;
  for (let i = 0; i < 180; i++) walk(walker, perchGround(terrain, walker), { x: 1, z: 0 }, dt);
  assert.ok(walker.x > -2.6 && walker.x < -2 && walker.y === 4);
  assert.equal(footing(ground, terrain, walker).perch, true);
  assert.equal(footing(ground, terrain, { x: 2, z: 0, y: 0 }).perch, false);
});

test('현관 위 옥상의 설 자리와 탈것 옆자리를 찾는다', () => {
  const spot = roofSpot(terrain, { inner: { x: -2.2, z: 0 }, yaw: Math.PI / 2 });
  assert.ok(spot && spot.y === 4 && spot.x < -2.2);
  assert.ok(besideRide(terrain, { x: 5, z: 0, y: 5, yaw: 0 }));
  assert.equal(besideRide({ room: () => false }, { x: 5, z: 0, y: 5, yaw: 0 }), null);
});

test('스튜디오 카메라는 가까이에서 잡고, 막힌 데로는 밀리지 않는다', () => {
  const robots = [{ u: 0, w: 0, vu: 0, vw: 0 }, { u: 1, w: 0, vu: 0, vw: 0 }];
  assert.equal(cameraNear(robots, { u: .9, v: 0, w: 0 }), 1);
  assert.equal(cameraNear(robots, { u: 4, v: 0, w: 0 }), -1);
  assert.equal(cameraNear(robots, { u: 0, v: 6, w: 0 }), -1);
  const robot = robots[0];
  for (let i = 0; i < 300; i++) pushRobot(robot, { push: { u: 1, w: 0 }, yaw: .3, pitch: .1, lift: 9 }, u => u < 1.5, dt);
  assert.ok(robot.u > 1 && robot.u < 1.5);
  assert.equal(robot.lift, tallest);
  assert.equal(pushRobot(robot, { push: { u: 0, w: 0 }, yaw: 0, pitch: 0, lift: -9 }, () => true, dt).lift, lowest);
});

test('떨어지고 매달리고 헤엄치는 자세는 모두 셀 수 있는 값이다', () => {
  const sound = value => typeof value === 'number' ? Number.isFinite(value) : !value || typeof value !== 'object' || Object.values(value).every(sound);
  for (let t = 0; t < 7; t += .37) for (const pose of [fallPose({ time: t, land: t / 7 }), chutePose({ time: t, turn: Math.sin(t) }), swimPose({ stroke: t, move: t / 7, deep: 1 - t / 7 }), cameraPose()]) assert.ok(sound(pose) && pose.arms.length === 2 && pose.legs.length === 2);
});
