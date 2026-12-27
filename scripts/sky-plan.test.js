import assert from 'node:assert/strict';
import test from 'node:test';
import { addSky, bumps, cafeTables, drum, floorAt, landingAt, levels, lift, liftGate, liftWays, nearSky, onAir, plaza, parking, pond, redRing, seven, shut, skyAt, studio, suites, swingDoors, toPlan, toStage, turnDrum, usher, wallAt } from '../src/sky-plan.js';
import { createWalker, personHits, walk } from '../src/street-motion.js';
import { createVan, driveVan } from '../src/van-motion.js';

const make = () => {
  const ground = { heightAt: () => 0, blocked: () => false }, world = { surface: () => ({ ground: -9, water: -.38 }), hits: () => false };
  const body = { y: skyAt.y, cabin: 0 };
  addSky(ground, world, body);
  return { ground, world, body };
};
// 안쪽 좌표의 점들을 차례로 걸어간다
function hike(route, v = 0, cabin = 0, run = false) {
  const { ground, body } = make(), [x, z] = toStage(...route[0]), person = createWalker(x, z);
  person.y = skyAt.y + v; body.cabin = cabin;
  for (const [u, w] of route.slice(1)) {
    const [tx, tz] = toStage(u, w);
    for (let i = 0; i < 60 * 14; i++) {
      const dx = tx - person.x, dz = tz - person.z, far = Math.hypot(dx, dz);
      if (far < .12) break;
      body.y = person.y;
      usher(person, 1 / 60);
      walk(person, ground, { x: dx / far, z: dz / far, run }, 1 / 60);
    }
  }
  return { at: toPlan(person.x, person.z), v: person.y - skyAt.y };
}
const reached = ({ at }, [u, w]) => Math.hypot(at[0] - u, at[1] - w) < .3;

test('안쪽 좌표와 지도 좌표를 오가도 같은 자리다', () => {
  const [u, w] = toPlan(...toStage(-3.2, 7.7));
  assert.ok(Math.abs(u + 3.2) < 1e-9 && Math.abs(w - 7.7) < 1e-9);
});

test('광장에서 옆문으로 로비에 들어가 승강기까지 걸어간다', () => {
  for (const door of [-4.275, -1.125]) assert.ok(reached(hike([[plaza.u, plaza.w], [door, 8.2], [door, 5.2]]), [door, 5.2]), `문 ${door}`);
  const end = [lift.u, lift.w];
  assert.ok(reached(hike([[plaza.u, plaza.w], [-4.275, 8.2], [-4.275, 3.3], [-8.6, 3.6], [-10.35, 4.6], end]), end));
});

test('로비에서 카페로 드나들고, 유리벽은 막힌다', () => {
  assert.ok(reached(hike([[-3, 3.2], [-7.4, 3.2], [-7.4, 1.4]]), [-7.4, 1.4]));
  for (let u = -6.2; u < -4.8; u += .1) assert.ok(shut(u, 0, 6.5), `앞 유리 ${u}`);        // 유리를 밀면 옆의 열린 문으로는 비켜 나갈 수 있다
  assert.ok(!reached(hike([[-2.7, 0], [-2.7, -4]]), [-2.7, -4]));
});

test('카페 탁자는 어느 쪽에서 밀어도 비켜 돌아간다', () => {
  for (const [u, w] of cafeTables) for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, from = [u + Math.sin(a) * .7, w + Math.cos(a) * .7], { ground, body } = make(), [x, z] = toStage(...from), person = createWalker(x, z);
    person.y = body.y = skyAt.y;
    if (personHits(ground, x, z)) continue;
    const [tx, tz] = toStage(u - Math.sin(a) * .7, w - Math.cos(a) * .7), far = Math.hypot(tx - x, tz - z);
    if (personHits(ground, tx, tz)) continue;
    for (let i = 0; i < 150; i++) walk(person, ground, { x: (tx - x) / far, z: (tz - z) / far }, 1 / 60);
    assert.ok(Math.hypot(person.x - x, person.z - z) > .75, `탁자 ${u},${w} 방향 ${k}`);
  }
});

test('가구 속에 파묻혀도 밀면 빠져나온다', () => {
  for (const [u, w] of [...cafeTables, [-13.5, 3]]) for (let k = 0; k < 4; k++) {
    const { ground, body } = make(), [x, z] = toStage(u, w), person = createWalker(x, z), a = k * Math.PI / 2;
    person.y = body.y = skyAt.y;
    for (let i = 0; i < 90; i++) walk(person, ground, { x: Math.sin(a), z: Math.cos(a) }, 1 / 60);
    assert.equal(personHits(ground, person.x, person.z), 0, `${u},${w} ${k}`);
  }
});

test('새로 놓은 가구 사이로 층마다 오가는 길이 트여 있다', () => {
  const end = [-3, 2.4];
  assert.ok(reached(hike([[lift.u, 7], [lift.u, 2.6], end], seven, seven), end), '승강기에서 구름다리');
  assert.ok(reached(hike([[lift.u, 7], [lift.u, 2.6], [-10.4, .2], [-7.4, -.2], [-7.4, 2.4]], seven, seven), [-7.4, 2.4]), '보도국 데스크 한 바퀴');
  assert.ok(reached(hike([[plaza.u, plaza.w], [-4.275, 8.2], [-4.275, 3.6], [-4.8, .6], [-4.8, 3.6], [-7.2, 3.2]]), [-7.2, 3.2]), '안내대 옆 의자와 카페');
});

test('벽을 똑바로 밀면 옆으로 흐르지 않고 선다', () => {
  const { at } = hike([[-10, 1.5], [-10, -3]]);
  assert.ok(Math.abs(at[0] + 10) < .1 && at[1] > .1, `${at}`);
});

test('회전문으로 똑바로 걸어도 가운데 기둥에 걸리지 않고 드나든다', () => {
  for (const off of [-.35, 0, .2, .45]) for (const run of [false, true]) {
    const into = hike([[drum.u + off, 8.6], [drum.u + off, 4.6]], 0, 0, run), out = hike([[drum.u + off, 4.6], [drum.u + off, 8.6]], 0, 0, run);
    assert.ok(into.at[1] < 5, `들어가기 ${off} ${run} ${into.at}`);
    assert.ok(out.at[1] > 8, `나오기 ${off} ${run} ${out.at}`);
  }
});

test('회전문의 둥근 옆유리는 막히고, 차는 회전문으로 지나가지 못한다', () => {
  for (const side of [-1, 1]) assert.ok(shut(drum.u + side * .96, 0, drum.w));
  assert.ok(shut(drum.u, 0, drum.w));
  assert.ok(!shut(drum.u + .45, 0, drum.w));
  assert.ok(bumps(drum.u + .45, drum.w + .4, .2, .9));
});

test('회전문 안에 선 사람은 늘 날개 사이에 있다', () => {
  let angle = 1.3;
  for (let i = 0; i <= 200; i++) {
    const g = Math.PI / 2 - i / 200 * Math.PI, u = drum.u + .45 * Math.cos(g), w = drum.w + .45 * Math.sin(g);
    angle = turnDrum(angle, { u, v: 0, w }, 1 / 60);
    if (i < 40) continue;
    const blade = Math.abs(Math.atan2(Math.sin(4 * (g + angle)), Math.cos(4 * (g + angle)))) / 4;   // 날개 사이 가운데에서 벗어난 각
    assert.ok(blade < .35, `${i} ${blade}`);
  }
  assert.ok(turnDrum(1, null, .1) > 1);
});

test('붉은 고리는 테두리만 막히고 가운데는 비어 있다', () => {
  const { u, w, v, r, band } = redRing;
  assert.ok(shut(u, 0, w) && shut(u - .9, 0, w) && shut(u + .9, 0, w));
  assert.ok(!bumps(u, w + .6, .1, .8) && !bumps(u, w - .6, .1, .8) && !bumps(u + r + .3, w, .1, .8) && Math.hypot(u - pond.u, w - pond.w) < .1);
  assert.ok(bumps(u + r - band / 2, w, v - .2, v + .2) && bumps(u, w, v + r - band, v + r));
  assert.ok(!bumps(u, w, v - .4, v + .4));
  assert.ok(wallAt(u + r - band / 2, v, w) && !wallAt(u, v, w));
});

test('7층에서는 구름다리를 건너고 난간 밖으로 떨어지지 않는다', () => {
  const v = levels[1].v;
  assert.ok(reached(hike([[lift.u, lift.w], [-10.35, 2.4], [.5, 2.4]], v, v), [.5, 2.4]));
  const edge = hike([[-2, 2.4], [-2, 5]], v, v);
  assert.ok(Math.abs(edge.v - v) < .05 && edge.at[1] < 2.87);
});

test('옥상에서 계단으로 헬리포트에 오르고 끝에서 멈춘다', () => {
  const up = hike([[lift.u, lift.w], [-10.35, 7.4], [-7.7, 6.6], [-7.7, -4], [-10.35, -4.2], [-10.35, -10]], 34, 34);
  assert.ok(reached(up, [-10.35, -10]) && Math.abs(up.v - 35.5) < .05, JSON.stringify(up));
  const edge = hike([[-10.35, -11.4], [-10.35, -22]], 35.5, 34);
  assert.ok(edge.at[1] > -15.45 && Math.abs(edge.v - 35.5) < .05);
});

test('섬 어느 쪽으로 달려도 밖으로 떨어지지 않는다', () => {
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, { at, v } = hike([[plaza.u, plaza.w], [60 * Math.cos(a), 3 + 60 * Math.sin(a)]]);
    assert.ok(Number.isFinite(floorAt(at[0], v, at[1])) && Math.abs(v) < .05);
  }
});

test('승강기는 층마다 오르내릴 수 있다', () => {
  const names = v => { const ways = liftWays(v); return ways && [ways.up?.name, ways.down?.name]; };
  assert.deepEqual(names(levels[0].v), [levels[1].name, undefined]);
  assert.deepEqual(names(levels[1].v), [levels[2].name, levels[0].name]);
  assert.deepEqual(names(levels[2].v), [undefined, levels[1].name]);
  assert.equal(names(20), null);
});

test('구름다리를 건너 편집실 여섯 칸에 모두 드나들고, 책상과 벽은 막힌다', () => {
  assert.equal(suites.length, 6);
  for (const { u, w, turn, door } of suites) {
    const s = turn ? -1 : 1, way = [[-8, 2.4], [2, 2.4], [door.u, 2.4], [door.u, w + s * .9], [u - s * .1, w + s * .9]];
    assert.ok(reached(hike(way, seven), way.at(-1)), `들어가기 ${u} ${w}`);
    assert.ok(reached(hike([...way].reverse(), seven), way[0]), `나오기 ${u} ${w}`);
    assert.ok(shut(u, seven, w - s * 1.0), '책상');
    assert.ok(shut(u + s * .5, seven, door.w), '벽');
    assert.ok(shut(u + 1.7, seven, w) && shut(u - 1.7, seven, w), '칸막이');
  }
  assert.ok(shut(11.4, seven, 2.4));
});

test('편집실 문은 다가간 칸만 열리고, 닫힌 문은 막힌다', () => {
  const doors = suites.map(() => 0), { door } = suites[3], guest = { u: door.u, v: seven, w: 2.5 };
  assert.ok(shut(door.u, seven, door.w, 0, 1, doors));
  for (let i = 0; i < 60; i++) swingDoors(doors, guest, 1 / 60);
  assert.equal(doors[3], 1); assert.equal(doors.filter(open => open > 0).length, 1);
  assert.ok(!shut(door.u, seven, door.w, 0, 1, doors));
  for (let i = 0; i < 60; i++) swingDoors(doors, null, 1 / 60);
  assert.ok(doors.every(open => open === 0));
});

test('승강기가 없는 층에서는 통로로 들어가지 못한다', () => {
  assert.ok(shut(lift.u, levels[1].v, lift.w, 0));
  assert.ok(!shut(lift.u, levels[1].v, lift.w, levels[1].v));
});

test('승강기 문은 승강기가 온 층에서 다가가면 열리고, 닫혀 있으면 막힌다', () => {
  const v = levels[1].v, near = { u: lift.u, v, w: 8.8 }, run = (gate, guest, cabin, riding) => { for (let i = 0; i < 60; i++) gate = liftGate(gate, guest, cabin, riding, 1 / 60); return gate; };
  assert.equal(run(0, near, v, false), 1);
  assert.equal(run(0, near, 0, false), 0);                       // 승강기가 다른 층에 있다
  assert.equal(run(1, { ...near, w: 5 }, v, false), 0);          // 멀어지면 닫힌다
  assert.equal(run(1, { u: lift.u, v, w: lift.w }, v, true), 0); // 떠나기 전에 닫힌다
  assert.equal(run(1, { u: lift.u, v, w: 10.2 }, v, false), 1);  // 문턱에 선 사람은 끼지 않는다
  assert.ok(shut(lift.u, v, 10.18, v, 0) && !shut(lift.u, v, 10.18, v, 1) && !shut(lift.u, v, lift.w, v, 0));
});

const fly = (van, world, seconds, input) => { for (let i = 0; i < seconds * 60; i++) driveVan(van, world, { throttle: 0, turn: 0, ...input }, 1 / 60); return van; };
const vanAt = (u, v, w, mode = 'air') => { const [x, z] = toStage(u, w); return Object.assign(createVan(x, z, skyAt.yaw), { y: skyAt.y + v, mode, wings: 1 }); };

test('취재차량은 광장과 헬리포트에 내려앉는다', () => {
  const { world } = make();
  const plazaVan = fly(vanAt(parking.u, 6, parking.w), world, 5, { lift: -1 });
  assert.equal(plazaVan.mode, 'land'); assert.ok(Math.abs(plazaVan.y - skyAt.y) < .1);
  const padVan = fly(vanAt(-10.35, 42, -11.4), world, 6, { lift: -1 });
  assert.equal(padVan.mode, 'land'); assert.ok(Math.abs(padVan.y - skyAt.y - 35.5) < .1, String(padVan.y - skyAt.y));
});

test('섬 끝을 넘어 달리면 떨어지지 않고 날개를 편다', () => {
  const { world } = make(), van = vanAt(2.6, 0, 20, 'land');
  van.wings = 0;
  fly(van, world, 4, { throttle: 1, boost: true });
  assert.equal(van.mode, 'air');
  assert.ok(van.y > skyAt.y - 4, String(van.y - skyAt.y));
});

test('건물과 바위는 막고, 섬 밑의 바다는 그대로다', () => {
  const { world } = make();
  assert.ok(bumps(-10, 0, 10, 10.6) && bumps(0, 3, -10, -9.4) && !bumps(0, 3, -25, -24.4));
  const [x, z] = toStage(0, 3);
  assert.equal(world.surface(x, z, 0).water, -.38);
  assert.equal(landingAt(-10, 34.2, 0), 34);
  assert.ok(!nearSky(0, 0) && world.ceiling(0, 0) === 26 && world.ceiling(x, z) === 78);
});

test('카메라는 유리벽과 바닥을 뚫지 않는다', () => {
  for (const w of [2.2, 4.3]) assert.ok(wallAt(-6.36, 1, w), '로비 기둥');
  assert.ok(wallAt(-2, 1, 6.5) === false || wallAt(-5.6, 1, 6.5));
  assert.ok(wallAt(-3, .05, 2) && !wallAt(-3, 1.2, 3) && wallAt(-10, 15, 0));
});

test('로비에서 스튜디오로 들어가 카메라 사이를 지나 앵커석에 선다', () => {
  const seat = [studio.u - .55, studio.w - 3.05];
  const end = hike([[-1.1, 5.7], [1.6, 5.65], [2.2, 3.6], [2.6, .4], [3.2, -1.1], seat]);
  assert.ok(reached(end, seat), JSON.stringify(end));
  assert.ok(onAir(...seat, 0) && !onAir(studio.u, studio.w + 1, 0) && !onAir(...seat, levels[1].v));
});

test('스튜디오의 LED 벽과 앵커 테이블, 방 밖 벽은 막힌다', () => {
  assert.ok(shut(studio.u, 0, 1.2 - 4.4));
  assert.ok(shut(studio.u, 0, studio.w - 2.4));
  for (const [u, w] of [[.86, 3], [11, 1], [5, 6.5], [5, -4.2]]) assert.ok(shut(u, 0, w), `${u},${w}`);
  assert.ok(!shut(.86, 0, 5.65) && !shut(6.8, 0, 1.6));
  assert.ok(wallAt(5, 3, 2) && !wallAt(5, 1.5, 2) && wallAt(studio.u, 1, -3.2));
});
