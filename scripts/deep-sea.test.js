import assert from 'node:assert/strict';
import test from 'node:test';
import { besideWhale, companionCenter, companions, createDeep, createShark, restingLimbs, schoolCenter, schools, seabedAt, seabedShape, shoreRatio, swimFish, swimShark, whaleAt } from '../src/deep-sea.js';
import { createVan, driveVan, vanSpeed } from '../src/van-motion.js';

const sea = -.38, deep = createDeep(sea);
const world = { deep, hits: () => false, surface: (x, z) => shoreRatio(x, z) < 1.04 ? { ground: 0, water: -Infinity } : { ground: -1, water: sea } };
const go = (van, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { driveVan(van, world, { throttle: 0, turn: 0, ...input }, 1 / 60); each?.(); } };
const afloat = (x, z, yaw = 0) => Object.assign(createVan(x, z, yaw), { mode: 'water', y: sea - .17, wings: 1 });

test('바다에서 하강하면 잠수함이 되고, 손을 떼면 그 깊이를 지킨다', () => {
  const van = afloat(0, 60);
  go(van, 2.5, { lift: -1 });
  assert.equal(van.mode, 'dive');
  assert.ok(van.sub === 1 && van.depth > 5);
  go(van, 1, {});
  const held = van.y;
  go(van, 3, {});
  assert.ok(Math.abs(van.y - held) < .05);
});

test('떠오르면 물 위에서 멈추고, 단추를 다시 눌러야 하늘로 오른다', () => {
  const van = afloat(0, 60);
  go(van, 1.5, { lift: -1 }); go(van, 5, { lift: 1 });
  assert.equal(van.mode, 'water');
  go(van, .1, {}); go(van, 1, { lift: 1 });
  assert.equal(van.mode, 'air');
});

test('부스터를 켜고 떠오르면 물을 뚫고 하늘로 솟구친다', () => {
  const van = afloat(0, 60);
  go(van, 2, { lift: -1 }); go(van, 3, { lift: 1, boost: true });
  assert.equal(van.mode, 'air');
});

test('하늘에서 내려앉으면 먼저 물에 뜨고, 다시 눌러야 잠수한다', () => {
  const van = afloat(0, 60);
  go(van, 1, { lift: 1 }); go(van, 6, { lift: -1 });
  assert.equal(van.mode, 'water');
  go(van, .1, {}); go(van, 1, { lift: -1 });
  assert.equal(van.mode, 'dive');
});

test('해안 가까운 얕은 곳에서는 잠수하지 않고 알려 준다', () => {
  const van = afloat(26.9, 0);
  go(van, .5, { lift: -1 });
  assert.ok(van.mode === 'water' && van.shallow);
});

test('살짝만 잠겨도 지붕이 물 밖에 걸리지 않게 가라앉는다', () => {
  const van = afloat(0, 60);
  go(van, .1, { lift: -1 }); go(van, 3, {});
  assert.ok(van.mode === 'dive' && van.depth > .85);
});

test('거북이 배 밑을 지나 반대편으로 나온다', () => {
  const van = Object.assign(afloat(-60, -3, Math.PI / 2), { mode: 'dive', y: -11.5 });
  let least = Infinity;
  go(van, 20, { throttle: 1 }, () => { least = Math.min(least, deep.gap(van.x, van.y, van.z)); });
  assert.ok(van.x > 50 && least > .7);
});

test('거북이 몸과 해저를 뚫지 못한다', () => {
  for (const [x, y, z, yaw, lift] of [[-60, -3, 0, Math.PI / 2, 0], [0, -4.6, 60, Math.PI, 0], [50, -4.7, 15, -Math.PI / 2, 0], [0, -11, 0, 0, 1], [70, -10, 20, 0, -1]]) {
    const van = Object.assign(afloat(x, z, yaw), { mode: 'dive', y });
    go(van, 9, { boost: true, lift }, () => assert.ok(deep.gap(van.x, van.y, van.z) > .55, `${van.x} ${van.y} ${van.z}`));
  }
});

test('물속 속도는 부스터를 켜면 두 배다', () => {
  const calm = Object.assign(afloat(0, 60), { mode: 'dive', y: -8 }), fast = structuredClone(calm);
  go(calm, 3, { throttle: 1 }); go(fast, 3, { boost: true });
  assert.ok(Math.abs(calm.speed - vanSpeed.dive) < .1 && Math.abs(fast.speed - vanSpeed.diveBoost) < .1);
});

test('화면이 그리는 해저와 계산하는 해저가 같다', () => {
  const body = seabedShape.match(/return ([^;]+);/)[1].replace(/\bsin\b/g, 'Math.sin').replace(/p\.x/g, 'X').replace(/p\.y/g, 'Z');
  const drawn = new Function('X', 'Z', `return ${body}`);
  for (const [x, z] of [[0, 0], [13, -40], [-77, 120]]) assert.ok(Math.abs(drawn(x, z) - seabedAt(x, z)) < 1e-9);
});

test('물고기 떼와 고래의 길은 거북이와 해저에 닿지 않고 물속에 있다', () => {
  for (let time = 0; time < 400; time += 1.7) {
    schools.forEach((school, i) => { const { x, y, z } = schoolCenter(school, i, time); assert.ok(deep.gap(x, y, z) > .9, `떼 ${i} ${time} ${deep.gap(x, y, z)}`); assert.ok(y < sea - 1.5); });
    for (const calf of [false, true]) { const { x, y, z } = whaleAt(time, calf); assert.ok(deep.gap(x, y, z) > 3 && y < sea - 2.5, `고래 ${time} ${y}`); }
  }
});

test('차를 따라오는 떼는 차가 어디에 있든 거북이와 해저를 비켜 물속에 있다', () => {
  for (const anchor of [{ x: 0, y: -11, z: 0 }, { x: 30, y: -2, z: 30 }, { x: 57, y: -17, z: -39 }, { x: 0, y: -8, z: 40 }]) {
    for (let time = 0; time < 60; time += .9) companions.forEach((school, i) => {
      const { x, y, z } = companionCenter(school, i, time, anchor, deep);
      assert.ok(deep.gap(x, y, z) > 1 && y < sea - 1, `${time} ${deep.gap(x, y, z)} ${y}`);
    });
  }
});

test('물고기는 다가오는 차를 비켜났다가 돌아온다', () => {
  const school = schools[0], center = schoolCenter(school, 0, 5), fish = { x: center.x, y: center.y, z: center.z, yaw: 0, dodge: [0, 0, 0] };
  const run = (threat, seconds) => { for (let i = 0; i < seconds * 60; i++) swimFish(fish, school, center, 3, 5, threat, 1 / 60); };
  run(null, 1);
  const home = { ...fish }, threat = { x: fish.x + .4, y: fish.y, z: fish.z };
  run(threat, 1.5);
  assert.ok(Math.hypot(fish.x - threat.x, fish.z - threat.z) > 1.5);
  run(null, 8);
  assert.ok(Math.hypot(fish.x - home.x, fish.z - home.z) < .05);
});

test('상어는 가까운 차를 맴돌다 흥미를 잃고, 몸을 부딪치지 않는다', () => {
  const shark = createShark(0), van = { x: shark.x + 6, y: shark.y, z: shark.z, speed: 0 };
  let close = 0, least = Infinity, bored = false;
  for (let i = 0; i < 60 * 40; i++) {
    swimShark(shark, deep, van, i / 60, 1 / 60);
    const far = Math.hypot(shark.x - van.x, shark.y - van.y, shark.z - van.z);
    if (far < 8) close++;
    if (i > 60) least = Math.min(least, far);
    bored ||= shark.bored > 0;
    assert.ok(deep.gap(shark.x, shark.y, shark.z) > 1);
  }
  assert.ok(close > 60 * 6 && least > 1.9 && bored, `${close} ${least} ${bored}`);
});

test('상어는 오래 헤엄쳐도 거북이 둘레를 벗어나지 않는다', () => {
  for (const index of [0, 1, 2]) {
    const shark = createShark(index);
    for (let i = 0; i < 30 * 300; i++) { swimShark(shark, deep, null, i / 30, 1 / 30); assert.ok(shark.y < sea - 1.5 && Math.hypot(shark.x, shark.z) < 75); }
  }
});

test('고래 몸에 닿으면 밀려난다', () => {
  const whale = whaleAt(10), body = { x: whale.x + .3, y: whale.y + .2, z: whale.z };
  assert.ok(besideWhale(body, whale, 1));
  assert.ok(Math.hypot(body.x - whale.x, body.y - whale.y, body.z - whale.z) > 2.4);
  assert.equal(besideWhale({ x: whale.x, y: whale.y + 5, z: whale.z }, whale, 1), false);
});

test('거북이 팔다리 자리는 좌우가 같다', () => {
  assert.equal(restingLimbs.filter(([x]) => x > 20).length, restingLimbs.filter(([x]) => x < -20).length);
});
