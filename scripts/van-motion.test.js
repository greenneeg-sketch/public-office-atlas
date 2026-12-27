import assert from 'node:assert/strict';
import test from 'node:test';
import { createVan, driveVan, vanSpeed } from '../src/van-motion.js';
import { createLoose, reachUp, resetLoose, rideOver, strike, tumble } from '../src/knock-about.js';

// z < 6은 뭍, 그 너머는 바다. hits로 단단한 벽을 더한다.
const shore = (hits = () => false) => ({ hits, surface: (x, z) => z < 6 ? { ground: 0, water: -Infinity } : { ground: Math.max(-1, (6 - z) * .4), water: -.1 } });
const field = (hits = () => false, ground = () => 0) => ({ hits, surface: (x, z) => ({ ground: ground(x, z), water: -Infinity }) });
const go = (van, world, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { driveVan(van, world, { throttle: 0, turn: 0, ...input }, 1 / 60); each?.(); } };
const settle = (items, world, seconds) => { const events = []; for (let i = 0; i < seconds * 60; i++) events.push(...tumble(items, world, 1 / 60)); return events; };
const tree = (x, z) => createLoose({ kind: 'tree', x, y: .75, z, half: [.37, .75, .37] });

test('뭍에서 바다로 그대로 달려 들어가 물에 뜨고, 바퀴를 접고 날개를 편다', () => {
  const van = createVan(0, 0);
  let splash = 0;
  go(van, shore(), 5, { throttle: 1 }, () => { splash = Math.max(splash, van.splashed); });
  assert.equal(van.mode, 'water');
  assert.ok(van.z > 20 && van.wings === 1 && splash > .5);
  assert.ok(van.y > -.3 && van.y < -.1);
});

test('물에서 뭍으로 다시 올라오면 날개를 접고 달린다', () => {
  const van = Object.assign(createVan(0, 12, Math.PI), { mode: 'water', wings: 1, y: -.27 });
  go(van, shore(), 4, { throttle: 1 });
  assert.equal(van.mode, 'land');
  assert.ok(van.z < 2 && van.wings === 0 && Math.abs(van.y) < .02);
});

test('부스터를 켜면 물에서도 하늘에서도 훨씬 빠르다', () => {
  const calm = Object.assign(createVan(0, 40), { mode: 'water' }), fast = Object.assign(createVan(0, 40), { mode: 'water' });
  go(calm, shore(), 3, { throttle: 1 }); go(fast, shore(), 3, { boost: true });
  assert.ok(fast.speed > calm.speed * 1.6 && fast.speed <= vanSpeed.waterBoost);
  assert.ok(fast.y > calm.y);                      // 물 위로 떠올라 스친다
});

test('상승하면 땅에서도 물에서도 떠오르고, 손을 떼면 그 높이를 지킨다', () => {
  for (const van of [createVan(0, 0), Object.assign(createVan(0, 40), { mode: 'water', y: -.27 })]) {
    go(van, shore(), 3, { lift: 1 });
    const high = van.y;
    assert.ok(van.mode === 'air' && high > 6 && van.wings === 1);
    go(van, shore(), 1, {});
    const held = van.y;
    go(van, shore(), 3, {});
    assert.ok(Math.abs(van.y - held) < .02);
  }
});

test('하강해 땅에 닿으면 바퀴로 서고, 물에 닿으면 뜬다', () => {
  const inland = createVan(0, -20), offshore = createVan(0, 40);
  for (const van of [inland, offshore]) { go(van, shore(), 1.5, { lift: 1 }); go(van, shore(), 5, { lift: -1 }); }
  assert.equal(inland.mode, 'land');
  assert.equal(offshore.mode, 'water');
  assert.ok(Math.abs(inland.y) < .02 && inland.wings === 0 && offshore.wings === 1);
});

test('끝없이 오르지 않는다', () => {
  const van = createVan(0, 0);
  go(van, shore(), 12, { lift: 1, boost: true });
  assert.ok(van.y < vanSpeed.ceiling + 1);
});

test('낮게 날다가 산을 만나면 비탈을 따라 넘어간다', () => {
  const hill = field(undefined, (x, z) => 7 * Math.exp(-(((z - 25) / 6) ** 2)));
  const van = createVan(0, 0);
  go(van, hill, .5, { lift: 1 });
  let lowest = Infinity;
  go(van, hill, 5, { throttle: 1 }, () => { lowest = Math.min(lowest, van.y - hill.surface(van.x, van.z).ground); });
  assert.ok(van.z > 30 && lowest >= 0);
});

test('건물은 날아서도 뚫지 못하지만 그 위로는 지나간다', () => {
  const tower = field((x, z, low) => z > 8 && z < 12 && low < 4);
  const low = createVan(0, 0), high = createVan(0, 0);
  go(low, tower, .4, { lift: 1 }); go(low, tower, 4, { boost: true }, () => assert.ok(low.z < 7.5));
  go(high, tower, 2.5, { lift: 1 }); go(high, tower, 3, { throttle: 1 });
  assert.ok(high.z > 12);
});

test('달리는 차에 치인 나무는 앞으로 날아가 눕고, 차는 계속 달린다', () => {
  const world = field(), van = createVan(0, 0), oak = tree(.1, 8), events = [];
  go(van, world, 3, { throttle: 1 }, () => { events.push(...strike(van, [oak], () => .5)); tumble([oak], world, 1 / 60); });
  assert.ok(events.length && events[0].type === 'knock');
  assert.ok(van.z > 11 && van.speed > 5);
  settle([oak], world, 8);
  assert.ok(!oak.awake && oak.z > 9);
  assert.ok(reachUp(oak) < .45, '넘어진 나무는 누워 있다');
  assert.ok(Math.abs(oak.y - reachUp(oak)) < .02, '땅에 닿아 있다');
  resetLoose(oak);
  assert.deepEqual([oak.x, oak.y, oak.z, oak.moved], [.1, .75, 8, false]);
});

test('화분과 눈사람은 세게 받으면 부서진다', () => {
  const van = Object.assign(createVan(0, 0), { speed: 6 });
  const pot = createLoose({ kind: 'planter', x: 0, y: .2, z: .8, half: [.15, .16, .31] });
  assert.equal(strike(van, [pot], () => .5)[0].type, 'smash');
  assert.ok(pot.broken);
});

test('낮은 물건은 천천히 가면 밟고 넘어간다', () => {
  const van = createVan(0, 0), bench = createLoose({ kind: 'bench', x: 0, y: .22, z: 1.6, half: [.27, .2, .15] }), events = [];
  let highest = 0;
  go(van, field(), 4, { throttle: .3 }, () => { events.push(...strike(van, [bench])); rideOver(van, [bench], 1 / 60); highest = Math.max(highest, van.rise); });
  assert.equal(events.length, 0);
  assert.ok(van.z > 4 && highest > .08 && van.rise < .01);
  assert.ok(!bench.moved);
});

test('물에 떨어진 물건은 가라앉지 않고 뜬다', () => {
  const pole = createLoose({ kind: 'lamp', x: 0, y: 1, z: 20, half: [.12, .7, .12] });
  Object.assign(pole, { awake: true, moved: true, vy: 2, wx: 3 });
  assert.ok(settle([pole], shore(), 5).some(({ type }) => type === 'splash'));
  assert.ok(pole.y > -.2 && pole.y < .1);
});

test('긴 울타리는 어느 쪽을 받아도 그 자리에서 부서지고 차는 지나간다', () => {
  const van = createVan(1.2, 0), hedge = createLoose({ kind: 'hedge', x: 0, y: .3, z: 5, half: [.3, .3, .3], line: [1.4, 0] }), events = [];
  go(van, field(), 3, { throttle: 1 }, () => events.push(...strike(van, [hedge])));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'smash');
  assert.ok(Math.abs(events[0].x - 1.2) < .05 && van.z > 9 && hedge.x === 0);
});

test('처마 밑에서 상승하면 옆으로 비켜나 끝내 떠오른다', () => {
  const eave = field((x, z, low, high) => x > -.2 && Math.abs(z) < 3 && x < 4 && high > 2 && low < 2.4), van = createVan(0, 0);
  go(van, eave, 6, { lift: 1 });
  assert.ok(van.y > 6 && van.x < -.4);
});
