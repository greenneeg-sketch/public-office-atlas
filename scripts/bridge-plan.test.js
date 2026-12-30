import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hullHits, createBoat, sail } from '../src/boat-motion.js';
import { addBridges, atPoint, bridgeAt, coastRoads, deckHalf, offBridge, pierBridges, seaBridges, seaRoads } from '../src/bridge-plan.js';
import { createDeep, seabedAt } from '../src/deep-sea.js';
import { addIsles, createIsleGround, harborIsles, isles } from '../src/gov-plan.js';
import { createWalker, walk } from '../src/street-motion.js';
import { createVan, driveVan } from '../src/van-motion.js';
import { coast, coastFile, layout, layoutFile } from './bridge-layout.js';

const plans = Object.fromEntries(isles.map(isle => { const plan = JSON.parse(readFileSync(new URL(`../assets/${isle.id}-plan.json`, import.meta.url), 'utf8')); return [isle.id, { ...plan, trees: offBridge(isle, plan.trees), lamps: offBridge(isle, plan.lamps) }]; }));
const grounds = Object.fromEntries(isles.map(({ id }) => [id, createIsleGround(plans[id])]));
// 본섬의 해안선. scripts/map-ground.test.js가 화면의 해안선과 같은지 지킨다
const mainland = (x, z) => { const a = Math.atan2(z / 25.5, x / 25.7); return Math.hypot(x / 25.7, z / 25.5) < 1 + .045 * Math.sin(a * 3 + .5) + .025 * Math.sin(a * 7 - .8); };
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
  assert.deepEqual(JSON.parse(readFileSync(coastFile, 'utf8')), JSON.parse(JSON.stringify(coast())));
});

// 섬마다 깔린 길을 한데 모아, 포장된 자리만 밟고 갈 수 있는지 본다
const court = JSON.parse(readFileSync(new URL('./blender/ground-layout.json', import.meta.url), 'utf8')).court;
const paths = {
  main: [...coastRoads.map(line => ({ line, w: 1.72 })), { line: [[court.west, court.z], [court.east, court.z]], w: court.width }],
  ...Object.fromEntries(isles.map(({ id, at }) => [id, JSON.parse(readFileSync(new URL(`./blender/${id}-layout.json`, import.meta.url), 'utf8')).roads.map(({ line, w }) => ({ w, line: line.map(([x, z]) => [x + at.x, z + at.z]) }))]))
};
const gapTo = (line, x, z) => {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1], line[i]], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
};
// 다리 어귀의 둥근 모퉁이: 둘레길과 어귀 길 사이를 반지름 1.35로 돌려 깎은 자리
const corner = (x, z) => seaRoads.some(({ ends }) => ends.some(({ isle, at, out }) => {
  if (isle === 'main') return false;
  const dx = x - at[0], dz = z - at[1], n = dx * out[0] + dz * out[1] - .85, t = Math.abs(dz * out[0] - dx * out[1]) - .85, R = 1.35;
  return n > -.85 && t > -.85 && n < R && t < R && (n < 0 || t < 0 || Math.hypot(R - n, R - t) > R);
}));
const paved = (isle, x, z) => corner(x, z) || Boolean(bridgeAt(x, z, .86)) || paths[isle].some(({ line, w }) => gapTo(line, x, z) < w / 2);
// 길을 잘게 나눈 마디 사이의 가장 짧은 길
function wayAcross(isle, from, to) {
  const spots = paths[isle].flatMap(({ line }) => line.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = line[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / .3) || 1; return Array.from({ length: n + 1 }, (_, k) => [ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }));
  const near = ([x, z]) => spots.reduce((best, p, i) => Math.hypot(p[0] - x, p[1] - z) < Math.hypot(spots[best][0] - x, spots[best][1] - z) ? i : best, 0);
  const start = near(from), goal = near(to), cost = spots.map(() => Infinity), came = [], open = new Set([start]); cost[start] = 0;
  while (open.size) {
    let i = -1; for (const j of open) if (i < 0 || cost[j] < cost[i]) i = j;
    open.delete(i); if (i === goal) break;
    spots.forEach((p, j) => { const d = Math.hypot(p[0] - spots[i][0], p[1] - spots[i][1]); if (d < .45 && cost[i] + d < cost[j] - 1e-9) { cost[j] = cost[i] + d; came[j] = i; open.add(j); } });
  }
  assert.ok(cost[goal] < Infinity, `${isle}의 두 다리 사이 길이 끊겼다`);
  const way = []; for (let i = goal; i !== undefined; i = came[i]) way.unshift(spots[i]);
  return way;
}

test('대법원 앞에서 나선 차가 날지 않고 포장된 길로만 네 섬을 돌아온다', () => {
  for (const { line, w } of Object.values(paths).flat()) assert.ok(w >= 1.2 && line.length > 1, '차보다 넉넉한 길');
  const home = [3, court.z], { world } = setting(), legs = [];
  let isle = 'main', at = home;
  for (const road of seaRoads) {
    legs.push(...wayAcross(isle, at, road.ends[0].at).map(p => ({ p, isle })), ...road.points.map(({ x, z }) => ({ p: [x, z], isle })));
    [, { isle, at }] = road.ends;
  }
  legs.push(...wayAcross(isle, at, home).map(p => ({ p, isle })));
  const van = createVan(...home, -Math.PI / 2);
  let k = 0, time = 0;
  while (k < legs.length - 1 && time < 400) {
    while (k < legs.length - 1 && Math.hypot(legs[k].p[0] - van.x, legs[k].p[1] - van.z) < 1.8) k++;
    const [x, z] = legs[k].p, want = Math.atan2(x - van.x, z - van.z), off = Math.atan2(Math.sin(want - van.yaw), Math.cos(want - van.yaw));
    const [a, b] = [legs[Math.min(k + 6, legs.length - 1)].p, legs[Math.min(k + 14, legs.length - 1)].p], turn = Math.atan2(b[0] - a[0], b[1] - a[1]) - van.yaw;
    const bends = Math.abs(off) > .3 || Math.hypot(b[0] - a[0], b[1] - a[1]) > .5 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > .4;
    driveVan(van, world, { throttle: van.speed > (bends ? 1.8 : 5) ? van.speed > 2.6 && bends ? -1 : 0 : 1, turn: Math.max(-1, Math.min(1, -off * 2.6)) }, 1 / 60); time += 1 / 60;
    const where = `${legs[k].isle} (${van.x.toFixed(1)}, ${van.z.toFixed(1)})`;
    assert.equal(van.mode, 'land', where);
    for (const [px, pz] of [[-.28, -.6], [.28, -.6], [-.28, .55], [.28, .55]]) assert.ok(paved(legs[k].isle, van.x + px * Math.cos(van.yaw) + pz * Math.sin(van.yaw), van.z - px * Math.sin(van.yaw) + pz * Math.cos(van.yaw)), `바퀴가 길을 벗어났다 ${where}`);
  }
  assert.ok(Math.hypot(van.x - home[0], van.z - home[1]) < 2 && time > 60, `돌아오지 못했다 ${time}`);
});
