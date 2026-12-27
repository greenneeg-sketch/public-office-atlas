import test from 'node:test';
import assert from 'node:assert/strict';
import { besideHeli, createHeli, flyHeli, heliBlocks, heliTouches } from '../src/heli-motion.js';
import { addSky, helipad, skyAt, toPlan, toStage } from '../src/sky-plan.js';

const flat = (over = {}) => ({ surface: () => ({ ground: 0, water: -Infinity }), hits: () => false, ceiling: () => 60, ...over });
const still = { throttle: 0, turn: 0, lift: 0, boost: false };
function run(heli, world, order, seconds, each) {
  for (let i = 0; i < seconds * 60; i++) { flyHeli(heli, world, { ...still, ...order }, 1 / 60); each?.(heli); }
  return heli;
}
const flying = (world, y = 12) => { const heli = createHeli(0, y, 0); Object.assign(heli, { mode: 'air', rotor: 1 }); return run(heli, world, {}, .5); };
const skyWorld = () => {
  const ground = { heightAt: () => 0, blocked: () => false }, world = { surface: () => ({ ground: -1, water: 0 }), hits: () => false };
  addSky(ground, world, { y: skyAt.y + helipad.v, cabin: 0 });
  return world;
};

test('날개가 충분히 돈 뒤에야 떠오른다', () => {
  const heli = createHeli(0, 0, 0);
  run(heli, flat(), { lift: 1 }, .5);
  assert.equal(heli.mode, 'land'); assert.equal(heli.y, 0); assert.ok(heli.rotor > .1);
  run(heli, flat(), { lift: 1 }, 3);
  assert.equal(heli.mode, 'air'); assert.ok(heli.y > 3);
});

test('땅에 서 있을 때는 앞으로 밀어도 미끄러지지 않는다', () => {
  const heli = run(createHeli(0, 0, 0), flat(), { throttle: 1, turn: 1 }, 2);
  assert.deepEqual([heli.x, heli.z, heli.yaw], [0, 0, 0]);
});

test('손을 떼면 제자리에 멈춰 높이를 지킨다', () => {
  const heli = run(flying(flat()), flat(), { throttle: 1 }, 3);
  assert.ok(heli.speed > 9 && heli.pitch > .1, `${heli.speed} ${heli.pitch}`);
  run(heli, flat(), {}, 5);
  const { x, y, z } = heli;
  run(heli, flat(), {}, 2);
  assert.ok(Math.hypot(heli.x - x, heli.z - z) < .1 && Math.abs(heli.y - y) < .05 && Math.abs(heli.pitch) < .03);
});

test('제자리에서 돌고, 달리며 돌 때는 안쪽으로 기운다', () => {
  const spot = run(flying(flat()), flat(), { turn: 1 }, 1);
  assert.ok(spot.yaw < -.8 && Math.hypot(spot.x, spot.z) < .1);
  const fast = run(run(flying(flat()), flat(), { throttle: 1 }, 2), flat(), { throttle: 1, turn: 1 }, .8);
  assert.ok(fast.roll > .2, `${fast.roll}`);
});

test('부스터는 더 빠르고 뒤로도 난다', () => {
  assert.ok(run(flying(flat()), flat(), { boost: true }, 4).speed > 18);
  assert.ok(run(flying(flat()), flat(), { throttle: -1 }, 2).speed < -2);
});

test('천장을 넘지 않는다', () => {
  const heli = run(flying(flat(), 55), flat(), { lift: 1, boost: true }, 5);
  assert.ok(heli.y < 61);
});

test('끝까지 내리면 부드럽게 내려앉고, 버튼을 누르고 있어도 그대로 선다', () => {
  const heli = run(flying(flat(), 5), flat(), { lift: -1 }, 6);
  assert.equal(heli.mode, 'land'); assert.equal(heli.y, 0);
  assert.ok(Math.abs(heli.pitch) < .02 && Math.abs(heli.roll) < .02);
});

test('물 위에는 내려앉지 않고 낮게 떠 있는다', () => {
  const sea = flat({ surface: () => ({ ground: -3, water: 0 }) }), heli = run(flying(sea, 5), sea, { lift: -1 }, 6);
  assert.equal(heli.mode, 'air'); assert.ok(heli.y > .5 && heli.y < 1.5); assert.equal(heli.refused, 'water');
});

test('가파른 비탈에는 내려앉지 않는다', () => {
  const hill = flat({ surface: (x, z) => ({ ground: z * .8, water: -Infinity }) }), heli = run(flying(hill, 5), hill, { lift: -1 }, 6);
  assert.equal(heli.mode, 'air'); assert.equal(heli.refused, 'slope');
});

test('잔디나 낮은 턱 위에는 내려앉고, 나무에 걸리면 걸렸다고 알린다', () => {
  const grass = flat({ hits: (x, z, low) => low < .2 }), low = run(flying(grass, 5), grass, { lift: -1 }, 6);
  assert.equal(low.mode, 'land');
  const tree = flat({ hits: (x, z, low) => Math.hypot(x - .3, z - .2) < .3 && low < 2 }), high = run(flying(tree, 5), tree, { lift: -1 }, 6);
  assert.equal(high.mode, 'air'); assert.equal(high.refused, 'tight');
});

test('벽은 뚫지 못하고, 받은 뒤에는 빠져나온다', () => {
  const wall = flat({ hits: (x, z) => z > 8 && z < 9 }), heli = flying(wall);
  run(heli, wall, { boost: true }, 4, ({ x, y, z, yaw }) => assert.equal(heliTouches(wall, x, y, z, yaw), 0));
  assert.ok(heli.z < 8);
  const from = heli.z;
  run(heli, wall, { throttle: -1 }, 3);
  assert.ok(heli.z < from - 2);
});

test('앞이 산비탈이면 저절로 떠올라 넘어간다', () => {
  const hill = flat({ surface: (x, z) => ({ ground: Math.max(0, Math.min(10, (z - 10) * .8)), water: -Infinity }) });
  const heli = run(flying(hill, 3), hill, { throttle: 1 }, 4, ({ x, y, z }) => assert.ok(y > hill.surface(x, z).ground - .01));
  assert.ok(heli.z > 25);
});

test('헬리포트에서 떠올라 섬 밖을 돌고 헬리포트에 다시 내려앉는다', () => {
  const world = skyWorld(), [x, z] = toStage(helipad.u, helipad.w), heli = createHeli(x, skyAt.y + helipad.v, z, skyAt.yaw + helipad.yaw);
  run(heli, world, { lift: 1 }, 3);
  assert.equal(heli.mode, 'air');
  run(heli, world, { throttle: 1 }, 1.5); run(heli, world, {}, 3);
  assert.ok(Math.hypot(heli.x - x, heli.z - z) > 6);
  Object.assign(heli, { x, z });
  run(heli, world, { lift: -1 }, 5);
  assert.equal(heli.mode, 'land');
  assert.ok(Math.abs(heli.y - skyAt.y - helipad.v) < .01);
});

test('하늘섬 아래 바위와 사옥을 뚫고 지나가지 않는다', () => {
  const world = skyWorld(), [x, z] = toStage(-10.35, 40), heli = createHeli(x, skyAt.y + 20, z, skyAt.yaw + Math.PI);
  Object.assign(heli, { mode: 'air', rotor: 1 });
  run(heli, world, { boost: true }, 6);
  assert.ok(toPlan(heli.x, heli.z)[1] > 10);
});

test('세워 둔 헬기는 사람과 차를 막고, 내릴 자리는 옆에 있다', () => {
  const heli = createHeli(10, 0, 5, 1);
  assert.ok(heliBlocks(heli, 10, 5, .3, .8)); assert.ok(!heliBlocks(heli, 12.5, 5, .3, .8)); assert.ok(!heliBlocks(heli, 10, 5, 4, 5));
  const spot = besideHeli(heli, { heightAt: () => 0, blocked: (x, z) => heliBlocks(heli, x, z, .3, .8) });
  assert.ok(spot && Math.hypot(spot.x - 10, spot.z - 5) < 1.4);
  assert.equal(besideHeli(heli, { heightAt: () => 0, blocked: () => true }), null);
});

test('낭떠러지 쪽으로는 내리지 않는다', () => {
  const heli = createHeli(0, 10, 0);
  const spot = besideHeli(heli, { heightAt: x => x > .4 ? 0 : 10, blocked: () => false });
  assert.ok(spot.x < 0);
});
