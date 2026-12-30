import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDeep, keepClear } from '../src/deep-sea.js';
import { createHeli, flyHeli } from '../src/heli-motion.js';
import { addIsles, createIsleGround, harborIsles, isleAt, isles, nearIsle, toStageAt as stageOf } from '../src/gov-plan.js';
import { createWalker, personHits, walk } from '../src/street-motion.js';
import { createVan, driveVan } from '../src/van-motion.js';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const plans = Object.fromEntries(isles.map(({ id }) => [id, JSON.parse(read(`../assets/${id}-plan.json`))])), grounds = Object.fromEntries(isles.map(({ id }) => [id, createIsleGround(plans[id])]));
const source = read('../src/gov-island.js'), sitesOf = id => [...source.split(`const ${id} = [`)[1].split('\n];')[0].matchAll(/\{ id: '([^']+)', name: '[^']+', wing: '[^']+', offices: \[([^\]]+)\]/g)];
const plan = plans.sejong, sejongAt = isles[0].at, toStageAt = at => stageOf(isles[0], at);
const setting = () => {
  const isle = grounds.sejong, body = { y: 0 }, deep = createDeep(-.38), water = { blocked: () => false };
  const ground = { heightAt: () => 0, blocked: () => false, topAt: () => 0 }, world = { deep, surface: () => ({ ground: -9, water: -.38 }), hits: () => false };
  addIsles(ground, world, deep, body, ({ id }) => grounds[id]); harborIsles(water, ({ id }) => grounds[id]);
  return { isle, body, ground, world, deep, water };
};

test('섬마다 기관의 현관이 하나씩 있고 직책은 모두 명단에 있다', () => {
  const offices = new Set(JSON.parse(read('../data/catalog.json')).offices.map(office => office.id));
  assert.deepEqual(isles.map(({ id }) => sitesOf(id).length), [22, 5, 7]);
  for (const { id } of isles) {
    assert.deepEqual(sitesOf(id).map(site => site[1]).sort(), plans[id].doors.map(door => door.id).sort());
    for (const [, site, list] of sitesOf(id)) for (const [, office] of list.matchAll(/'([^']+)'/g)) assert.ok(offices.has(office), `${site}: ${office}`);
  }
  const all = isles.flatMap(({ id }) => plans[id].doors.map(door => door.id));
  assert.equal(new Set(all).size, all.length);
});

test('섬끼리도, 본섬과도 겹치지 않는다', () => {
  for (const isle of isles) {
    assert.ok(!nearIsle(isle, 0, 0, 34), isle.id);
    assert.ok(Math.max(...plans[isle.id].shore.map(([u, w]) => Math.hypot(u, w))) * 1.1 < isle.reach, isle.id);
    for (const other of isles) if (other !== isle) assert.ok(Math.hypot(isle.at.x - other.at.x, isle.at.z - other.at.z) > isle.reach + other.reach, `${isle.id}-${other.id}`);
  }
});

// 광장에서 걸어서 닿는 자리를 모두 찾는다
function wander(id) {
  const isle = grounds[id], { plaza } = plans[id], s = .15, seen = new Set(), queue = [[Math.round(plaza.at[0] / s), Math.round(plaza.at[1] / s), 0]];
  const key = (i, j, up) => `${i},${j},${up}`, level = (u, w, y) => y > isle.rise(u, w) + .7 ? 1 : 0;
  while (queue.length) {
    const [i, j, y] = queue.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = (i + a) * s, w = (j + b) * s, floor = isle.floorAt(u, w, y), at = key(i + a, j + b, level(u, w, floor));
      if (seen.has(at) || Math.abs(floor - y) > .27 || personHits({ blocked: (x, z) => isle.blocked(x, z, y) }, u, w)) continue;
      seen.add(at); queue.push([i + a, j + b, floor]);
    }
  }
  return (u, w, y) => [-2, -1, 0, 1, 2].some(a => [-2, -1, 0, 1, 2].some(b => seen.has(key(Math.round(u / s) + a, Math.round(w / s) + b, level(u, w, y)))));
}
test('광장에서 모든 현관과 선착장까지 걸어갈 수 있고, 세종은 계단으로 이어진 옥상을 다 돈다', () => {
  for (const { id } of isles) {
    const reached = wander(id);
    for (const { id: door, x, z, yaw } of plans[id].doors) assert.ok(reached(x + Math.sin(yaw) * .4, z + Math.cos(yaw) * .4, 0), door);
    assert.ok(reached(...plans[id].quay.at, 0), id);
    if (id === 'gwacheon') { const { hill } = plans[id], top = hill.h.indexOf(Math.max(...hill.h)); assert.ok(reached(hill.x0 + top % hill.cols * hill.step, hill.z0 + Math.floor(top / hill.cols) * hill.step + 1, hill.h[top]), '관악산 꼭대기'); }
    if (id === 'seoul') { const { at } = plans[id].gate; assert.ok(reached(at[0], at[1], 0) && reached(at[0], at[1] - 2, 0), '광화문 안쪽'); }
    if (id !== 'sejong') continue;
    for (const { id: wing, poly } of plan.buildings) {
      if (['gym', 'center', '16', '17', 'smes', 'annex'].includes(wing)) continue;
      const [u, w] = poly.reduce(([a, b], p, i) => { const q = poly[(i + 1) % poly.length]; return grounds.sejong.blocked((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 3) ? [a, b] : [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }, poly[0]);
      assert.ok(reached(u, w, 2), `${wing}동 옥상`);
    }
  }
});

test('차는 광화문 가운데 문을 지나고 문기둥에는 막히며, 관악산 비탈을 오른다', () => {
  const { world } = setting(), seoul = isles[2], { gate } = plans.seoul, at = stageOf(seoul, [gate.at[0], gate.at[1] + 2.5]), van = createVan(at.x, at.z, Math.PI);
  for (let i = 0; i < 240; i++) driveVan(van, world, { throttle: 1, turn: 0 }, 1 / 60);
  assert.ok(van.z - seoul.at.z < gate.at[1] - 1.5, `문을 못 지남 ${van.z - seoul.at.z}`);
  assert.ok(world.hits(at.x + .9, seoul.at.z + gate.at[1], .3, .9));
  const { hill } = plans.gwacheon, top = hill.h.indexOf(Math.max(...hill.h)), peak = stageOf(isles[1], [hill.x0 + top % hill.cols * hill.step, hill.z0 + Math.floor(top / hill.cols) * hill.step]);
  assert.ok(world.surface(peak.x, peak.z, 9).ground > 5);
  const climber = createVan(peak.x + 2, peak.z + 8, Math.atan2(-2, -8)); let high = 0;
  Object.assign(climber, { y: world.surface(climber.x, climber.z, 9).ground });
  for (let i = 0; i < 400; i++) { driveVan(climber, world, { throttle: 1, turn: 0 }, 1 / 60); high = Math.max(high, climber.y); }
  assert.ok(high > 4.5, `오른 높이 ${high}`);
});

test('계단을 걸어 옥상에 오르고 난간 밖으로 떨어지지 않는다', () => {
  for (const { at, out, long, height } of plan.stairs) {
    const { ground, body } = setting(), foot = toStageAt([at[0] + out[0] * (long + .5), at[1] + out[1] * (long + .5)]), person = createWalker(foot.x, foot.z);
    for (let i = 0; i < 240; i++) { walk(person, ground, { x: -out[0], z: -out[1] }, 1 / 60); body.y = person.y; }
    assert.ok(Math.abs(person.y - height) < .05, `높이 ${person.y}`);
    const inward = Math.atan2(-out[0], -out[1]);
    for (let turn = 0; turn < 8; turn++) for (let i = 0; i < 240; i++) {
      walk(person, ground, { x: Math.sin(inward + turn * 2.4), z: Math.cos(inward + turn * 2.4), run: true }, 1 / 60); body.y = person.y;
      assert.ok(person.y > .4 || turn > 0 && personHits(ground, person.x, person.z) === 0);
    }
  }
});

test('차는 바다에서 뭍으로 오르고, 건물에는 막히고, 구름다리 밑을 지난다', () => {
  const { world } = setting(), [u, w] = plan.shore[33], van = createVan(sejongAt.x + u * 1.5, sejongAt.z + w * 1.5, Math.atan2(-u, -w));
  Object.assign(van, { mode: 'water', y: -.4 });
  for (let i = 0; i < 300 && van.mode !== 'land'; i++) driveVan(van, world, { throttle: 1, turn: 0 }, 1 / 60);
  assert.equal(van.mode, 'land');
  const { from, to, poly } = plan.bridges[1], mid = toStageAt([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
  assert.ok(poly.length && world.surface(mid.x, mid.z, 0).ground === 0 && !world.hits(mid.x, mid.z, .3, 1), '다리 밑');
  assert.ok(world.surface(mid.x, mid.z, 2.2).ground > 1.6, '다리 위');
  const door = plan.doors[0], start = toStageAt([door.x + Math.sin(door.yaw) * 2, door.z + Math.cos(door.yaw) * 2]), car = createVan(start.x, start.z, door.yaw + Math.PI);
  for (let i = 0; i < 180; i++) driveVan(car, world, { throttle: 1, turn: 0 }, 1 / 60);
  assert.ok((car.x - sejongAt.x - door.x) * Math.sin(door.yaw) + (car.z - sejongAt.z - door.z) * Math.cos(door.yaw) > .4);
});

test('헬기는 옥상에 내려앉고, 배와 잠수함은 섬을 뚫지 않는다', () => {
  const { world, water, deep } = setting(), roof = plan.buildings.find(({ id }) => id === '16'), centre = roof.poly.reduce(([a, b], p) => [a + p[0] / roof.poly.length, b + p[1] / roof.poly.length], [0, 0]), at = toStageAt(centre);
  const heli = Object.assign(createHeli(at.x, roof.height + 3, at.z), { mode: 'air', rotor: 1 });
  for (let i = 0; i < 600 && heli.mode !== 'land'; i++) flyHeli(heli, world, { lift: -1 }, 1 / 60);
  assert.equal(heli.mode, 'land'); assert.ok(Math.abs(heli.y - roof.height) < .01);
  assert.ok(water.blocked(sejongAt.x, sejongAt.z) && !water.blocked(sejongAt.x + 62, sejongAt.z));
  const sub = { x: sejongAt.x + 42, y: -6, z: sejongAt.z, yaw: 0 };
  for (let i = 0; i < 400; i++) keepClear(deep, sub, .8);
  assert.ok(deep.gap(sub.x, sub.y, sub.z) > .7);
  assert.equal(isleAt(sejongAt.x, sejongAt.z).id, 'sejong'); assert.equal(isleAt(0, 0), null);
  for (const { id, at } of isles) assert.ok(water.blocked(at.x, at.z) && grounds[id].gap(3, -6, 0) < 0, id);
});

test('청사 섬은 본섬이 아니라 바다에 서 있어 거북이가 본섬을 들어 올려도 떠오르지 않는다', () => {
  assert.match(read('../index.html'), /createGovIsland\(\{ isle, parent: scene,/);
});

test('이순신 장군상은 세종대왕상 남쪽에 서 있고, 동상·차·바위·난간에는 부딪힌다', () => {
  const { admiral, statue } = plans.seoul, isle = grounds.seoul;
  assert.ok(admiral[1] > statue.at[1] + 6 && Math.abs(admiral[0] - statue.at[0]) < 1);
  assert.ok(isle.blocked(...admiral, 0) && isle.hits(...admiral, .2, .8) && isle.topAt(...admiral) > 3);
  for (const { id } of isles) {
    assert.equal(plans[id].flags.length, 3, id);
    for (const { poly } of plans[id].blocks) {
      const centre = [0, 1].map(k => poly.reduce((sum, p) => sum + p[k], 0) / poly.length);
      assert.ok(grounds[id].blocked(...centre, grounds[id].rise(...centre)), `${id} ${centre}`);
      for (const { x, z, yaw } of plans[id].doors) assert.ok(Math.hypot(centre[0] - x - Math.sin(yaw) * .8, centre[1] - z - Math.cos(yaw) * .8) > .6, `${id} 현관 앞이 막힘`);
    }
  }
});

test('물감 차례는 블렌더와 화면이 같다', () => {
  const paint = read('./blender/gov_parts.py').match(/PAINT = \[(.*)\]/)[1].split(',').length;
  assert.equal(paint, 16); assert.equal(source.match(/const colours = \[(.*)\]/)[1].split(',').length, paint);
});

test('소재판의 차례는 블렌더와 화면이 같고, 서버가 소재판과 발치 그늘을 내보낸다', () => {
  const korean = { granite: '화강암', ashlar: '다듬은 돌쌓기', tile: '기와', bronze: '청동', mail: '비늘갑옷', lacquer: '옻칠한 나무', panel: '석재 판', rock: '바위', grass: '풀', paving: '돌 포장', plank: '널판', leaf: '나뭇잎', dancheong: '단청' };
  const baked = [...read('./blender/gov_surfaces.py').matchAll(/^# (\d+) ([^:\n]+):/gm)].map(([, n, name]) => [Number(n), name]);
  const skins = Object.fromEntries([...read('../src/gov-island.js').match(/export const SKIN = \{([^}]+)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(([, name, n]) => [name, Number(n)]));
  assert.equal(baked.length, 13);
  for (const [name, n] of Object.entries(skins)) assert.equal(baked[n][1], korean[name], name);
  const server = read('../src/server.js');
  for (const file of ['gov-surfaces', 'sejong-shade', 'gwacheon-shade', 'seoul-shade']) assert.ok(server.includes(`/assets/${file}.webp`), file);
});

test('두 동상의 모형과 그림은 짝이 맞고, 없어도 섬은 뜬다', () => {
  const raw = file => readFileSync(new URL(file, import.meta.url)), sheet = raw('../assets/statues.webp'), glb = raw('../assets/models/statues.glb');
  assert.equal(source.match(/const carving = '([0-9a-f]+)'/)[1], createHash('sha256').update(sheet).digest('hex').slice(0, 8), '그림을 새로 구우면 carving도 바꾼다');
  const server = read('../src/server.js');
  for (const file of ['/assets/statues.webp', '/assets/models/statues.glb']) assert.ok(server.includes(`'${file}'`), file);
  const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  assert.deepEqual(model.materials.map(material => material.name).sort(), ['admiral', 'king']);
  for (const { primitives } of model.meshes) for (const { attributes } of primitives) assert.ok('TEXCOORD_0' in attributes);
  assert.deepEqual(Object.keys(JSON.parse(read('./blender/statues-far.json'))).sort(), ['admiral', 'king']);
  assert.match(source, /동상을 불러오지 못했습니다[^\n]*return null/);
});
