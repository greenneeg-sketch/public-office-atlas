import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hullHits, createBoat, sail } from '../src/boat-motion.js';
import { addBridges, atPoint, bridgeAt, deckHalf, offBridge, pierBridges, seaBridges, seaRoads } from '../src/bridge-plan.js';
import { createDeep, seabedAt } from '../src/deep-sea.js';
import { addIsles, createIsleGround, harborIsles, isles } from '../src/gov-plan.js';
import { createWalker, walk } from '../src/street-motion.js';
import { createVan, driveVan } from '../src/van-motion.js';
import { layout, layoutFile } from './bridge-layout.js';

const plans = Object.fromEntries(isles.map(isle => { const plan = JSON.parse(readFileSync(new URL(`../assets/${isle.id}-plan.json`, import.meta.url), 'utf8')); return [isle.id, { ...plan, trees: offBridge(isle, plan.trees), lamps: offBridge(isle, plan.lamps) }]; }));
const grounds = Object.fromEntries(isles.map(({ id }) => [id, createIsleGround(plans[id])]));
const mainland = (x, z) => Math.hypot(x, z) < 24.5;
const setting = () => {
  const body = { y: 0 }, deep = createDeep(-.38), water = { blocked: mainland };
  const ground = { heightAt: () => 0, blocked: (x, z) => !mainland(x, z), topAt: () => 0 };
  const world = { deep, surface: (x, z) => mainland(x, z) ? { ground: 0, water: -Infinity } : { ground: -9, water: -.38 }, hits: () => false };
  addIsles(ground, world, deep, body, ({ id }) => grounds[id]); harborIsles(water, ({ id }) => grounds[id]); addBridges(ground, world, deep, body); pierBridges(water, -.38);
  return { body, ground, world, deep, water };
};
const turnTo = (van, road, s) => { const p = atPoint(road, s), want = Math.atan2(p.x - van.x, p.z - van.z); return Math.max(-1, Math.min(1, -Math.atan2(Math.sin(want - van.yaw), Math.cos(want - van.yaw)) * 2.4)); };

test('다리 넷이 섬 넷을 한 바퀴로 잇는다', () => {
  assert.deepEqual(seaBridges.map(({ ends }) => ends.map(end => end.isle)), [['main', 'sejong'], ['sejong', 'seoul'], ['seoul', 'gwacheon'], ['gwacheon', 'main']]);
  for (const road of seaRoads) {
    assert.ok(road.centre - road.body > 2 && road.length - road.centre - road.body > 2, `${road.name}: 본 다리가 뭍까지 닿는다`);
    for (let i = 2; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i];
      assert.ok(Math.abs(b.y - a.y) < .13, `${road.name} 비탈 ${b.s}`);
      assert.ok(Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) < .09, `${road.name} 굽이 ${b.s}`);
    }
  }
});

test('섬에 닿는 자리는 건물과 선착장에서 떨어진 땅이다', () => {
  for (const { name, points } of seaRoads) for (const p of points) for (const isle of isles) {
    const ground = grounds[isle.id];
    for (const side of [-deckHalf, 0, deckHalf]) {
      const u = p.x - p.tz * side - isle.at.x, w = p.z + p.tx * side - isle.at.z;
      if (Math.hypot(u, w) < isle.reach) assert.ok(!ground.kindAt(u, w) && !ground.onPier(u, w) && ground.rise(u, w) < .05, `${name} ${p.s}`);
    }
  }
});

test('취재차량은 다리마다 양쪽으로 땅에 붙은 채 건너고, 부스터로도 떨어지지 않는다', () => {
  for (const boost of [false, true]) for (const back of [false, true]) for (const road of seaRoads) {
    const { world } = setting(), at = s => back ? road.length - s : s, first = atPoint(road, at(0)), next = atPoint(road, at(2));
    const van = createVan(first.x, first.z, Math.atan2(next.x - first.x, next.z - first.z));
    let time = 0, most = 0;
    while (time < 60) {
      const here = bridgeAt(van.x, van.z), s = here ? here.s : at(road.length);
      if (back ? s < 1.5 : s > road.length - 1.5) break;
      driveVan(van, world, { throttle: 1, turn: turnTo(van, road, s + (back ? -3 : 3)), boost }, 1 / 60); time += 1 / 60;
      assert.equal(van.mode, 'land', `${road.name} ${s.toFixed(1)}`);
      most = Math.max(most, Math.abs(here?.across ?? 0));
    }
    assert.ok(time < road.length / 4, `${road.name} ${back} ${boost}: ${time}`);
    assert.ok(most < .8, `${road.name} 옆으로 ${most}`);
  }
});

test('난간은 차와 사람을 붙들고, 차는 어디서나 돌아 나올 수 있다', () => {
  for (const road of seaRoads) for (const part of [.2, .5, .8]) {
    const { world, ground, body } = setting(), p = atPoint(road, road.length * part);
    const van = Object.assign(createVan(p.x, p.z, Math.atan2(p.tx, p.tz) + .9), { y: p.y });
    for (let i = 0; i < 240; i++) driveVan(van, world, { throttle: 1, turn: 0, boost: i > 120 }, 1 / 60);
    assert.ok(bridgeAt(van.x, van.z) && van.mode === 'land', road.name);
    const x = van.x, z = van.z;
    for (let i = 0; i < 180; i++) driveVan(van, world, { throttle: -1, turn: 0 }, 1 / 60);
    assert.ok(Math.hypot(van.x - x, van.z - z) > .6, `${road.name} ${part}에서 끼었다`);
    const person = Object.assign(createWalker(p.x, p.z), { y: p.y }); body.y = p.y;
    for (let i = 0; i < 300; i++) { walk(person, ground, { x: -p.tz, z: p.tx, run: true }, 1 / 60); body.y = person.y; }
    assert.ok(Math.abs(bridgeAt(person.x, person.z).across) < 1 && person.y > p.y - .3, road.name);
  }
});

test('거북선은 다리 가운데 밑을 지나고 기둥에는 막힌다', () => {
  const { water, deep } = setting();
  for (const road of seaRoads) {
    const [x, z] = road.middle, [ax, az] = road.axis, yaw = Math.atan2(-az, ax), boat = createBoat(x - Math.sin(yaw) * 8, z - Math.cos(yaw) * 8, yaw, 5);
    for (let i = 0; i < 180; i++) sail(boat, water, { throttle: 1, turn: 0 }, 1 / 60);
    assert.ok((boat.x - x) * Math.sin(yaw) + (boat.z - z) * Math.cos(yaw) > 6, road.name);
    const [block] = road.blocks;
    assert.ok(hullHits(water, block.x, block.z, 0) > 0);
    assert.ok(deep.gap(block.x, -5, block.z) < 0 && deep.gap(x, -5, z) > 1, `${road.name} 물속`);
    assert.ok(seabedAt(x, z) < -15);
  }
});

test('차는 다리 밑으로 물 위를 달리고, 날다가 다리에 내려앉는다', () => {
  for (const road of seaRoads) {
    const { world } = setting(), [x, z] = road.middle, [ax, az] = road.axis, yaw = Math.atan2(-az, ax);
    const boat = Object.assign(createVan(x - Math.sin(yaw) * 6, z - Math.cos(yaw) * 6, yaw), { y: -.5, mode: 'water', wings: 1, speed: 5 });
    for (let i = 0; i < 150; i++) driveVan(boat, world, { throttle: 1, turn: 0 }, 1 / 60);
    assert.ok((boat.x - x) * Math.sin(yaw) + (boat.z - z) * Math.cos(yaw) > 5 && boat.y < 0, `${road.name} 밑`);
    const plane = Object.assign(createVan(x, z, Math.atan2(ax, az)), { y: road.high + 3, mode: 'air', wings: 1 });
    for (let i = 0; i < 240; i++) driveVan(plane, world, { throttle: 0, turn: 0, lift: -1 }, 1 / 60);
    assert.ok(plane.mode === 'land' && Math.abs(plane.y - road.high) < .1, `${road.name} 위`);
  }
});

test('블렌더 배치표는 다리의 길과 같다', () => {
  assert.deepEqual(JSON.parse(readFileSync(layoutFile, 'utf8')), JSON.parse(JSON.stringify(layout())));
});
