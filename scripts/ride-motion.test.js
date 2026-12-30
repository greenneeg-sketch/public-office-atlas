import assert from 'node:assert/strict';
import test from 'node:test';
import { boardSpot, createRide, driveRide, rideCovers, rideRoute, stepOff } from '../src/ride-motion.js';
import { kinds, places } from '../src/ride-plan.js';
import { bendLeg, body, pedalAt, riderPose } from '../src/ride-pose.js';

const flat = (hits = () => false) => ({ hits, surface: () => ({ ground: 0, water: -Infinity }) });
const go = (ride, world, seconds, input, stops, each) => { for (let i = 0; i < seconds * 60; i++) { driveRide(ride, world, input, 1 / 60, stops); each?.(ride); if (ride.fell) break; } return ride; };

test('종류마다 제 최고 속도까지 달리고, 부스터를 켜면 더 빠르다', () => {
  for (const [kind, { top, rush }] of Object.entries(kinds)) {
    const calm = go(createRide(kind, 0, 0), flat(), 6, { throttle: 1 }), fast = go(createRide(kind, 0, 0), flat(), 6, { throttle: 1, boost: true });
    assert.ok(Math.abs(calm.speed - top) < .1, kind); assert.ok(Math.abs(fast.speed - rush) < .1, kind);
    assert.ok(calm.z > 10 && Math.abs(calm.x) < .001);
  }
});

test('오른쪽으로 꺾으면 오른쪽으로 돌고, 두 바퀴는 도는 쪽으로 눕는다', () => {
  const bike = go(createRide('bike', 0, 0), flat(), 2, { throttle: 1, turn: 1 }), car = go(createRide('car', 0, 0), flat(), 1, { throttle: 1, turn: 1 });
  assert.ok(bike.yaw < -.5 && car.yaw < -.3);          // 앞이 z+, 왼쪽이 x+라 오른쪽은 yaw가 줄어드는 쪽
  assert.ok(bike.tip > .05 && car.tip === 0);
});

test('벽에 부딪히면 뚫지 않고 멈춘다. 나무와 의자는 가벼운 것만 막는다', () => {
  const wall = flat((x, z) => z > 5), tree = (x, z) => Math.hypot(x, z - 5) < .2;
  for (const kind of ['bike', 'moto', 'car']) assert.ok(go(createRide(kind, 0, 0), wall, 5, { throttle: 1 }).z < 5 - kinds[kind].front + .01, kind);
  let most = 0;
  go(createRide('bike', 0, 0), flat(), 2.4, { throttle: 1 }, tree, ({ bumped }) => { most = Math.max(most, bumped); });
  assert.ok(most > 0);
  assert.ok(go(createRide('car', 0, 0), flat(), 3, { throttle: 1 }, tree).z > 8);
});

test('깊은 물에 들어가면 물에 빠지고, 벼랑을 넘으면 떨어진다', () => {
  const sea = { hits: () => false, surface: (x, z) => z < 4 ? { ground: 0, water: -.1 } : { ground: Math.max(-2, (4 - z) * .4), water: -.1 } };
  const edge = { hits: () => false, surface: (x, z) => ({ ground: z < 4 ? 23 : -3, water: -.1 }) };
  assert.equal(go(createRide('car', 0, 0), sea, 6, { throttle: 1 }).fell, 'water');
  assert.equal(go(createRide('moto', 0, 0, 0, 23), edge, 6, { throttle: 1 }).fell, 'air');
});

test('내릴 때는 빈 쪽으로, 탈 때는 차를 뚫지 않고 문 앞으로 간다', () => {
  const car = createRide('car', 0, 0);
  assert.ok(stepOff(car, () => true).x > 0);
  assert.ok(stepOff(car, x => x < 0).x < 0);
  assert.equal(stepOff(car, () => false), null);
  const path = [{ x: -1, z: 0 }, ...rideRoute('car', { x: -1, z: 0 })];
  assert.deepEqual(path.at(-1), boardSpot('car').stand);
  for (let i = 1; i < path.length; i++) for (let t = 0; t <= 1; t += .05) assert.ok(!rideCovers(car, path[i - 1].x + (path[i].x - path[i - 1].x) * t, path[i - 1].z + (path[i].z - path[i - 1].z) * t, 0, .5, .1));
});

test('발이 페달에 닿고 무릎은 앞으로 굽는다', () => {
  for (let turned = 0; turned < 6.3; turned += .4) {
    const { root, lean, shape: { legs } } = riderPose('bike', { turned });
    legs.forEach(({ hip, knee }, i) => {
      assert.ok(knee > 0);
      const s = .957, y = body.hip - body.thigh * Math.cos(hip) - body.shin * Math.cos(hip + knee), z = -body.thigh * Math.sin(hip) - body.shin * Math.sin(hip + knee);
      const at = [root[1] + s * (y * Math.cos(lean) - z * Math.sin(lean)), root[2] + s * (y * Math.sin(lean) + z * Math.cos(lean))], [py, pz] = pedalAt(kinds.bike, i ? 1 : -1, turned);
      assert.ok(Math.hypot(at[0] - py - .006 - body.ankle * s, at[1] - pz + .028) < .03, `${turned} ${i}`);
    });
  }
  assert.ok(bendLeg(-.3, .1).knee > 0);
});

test('세워 둔 탈것끼리 겹치지 않고, 섬마다 여러 종류가 있다', () => {
  const all = places.map(([kind, x, z, yaw, , y = 0]) => createRide(kind, x, z, yaw, y));
  all.forEach((ride, i) => all.forEach((other, j) => {
    if (i === j) return;
    const { half, front, rear } = kinds[other.kind], cos = Math.cos(other.yaw), sin = Math.sin(other.yaw);
    for (const u of [-half, 0, half]) for (const v of [-rear, 0, front]) assert.ok(!rideCovers(ride, other.x + u * cos + v * sin, other.z - u * sin + v * cos, ride.y, ride.y + .5), `${i} ${j}`);
  }));
  for (const [x, z] of [[0, 0], [-108, -150], [118, -148], [8, -218]]) assert.ok(new Set(all.filter(ride => Math.hypot(ride.x - x, ride.z - z) < 45).map(({ kind }) => kind)).size >= 5);
  for (const [kind, , , , color] of places) assert.ok(kinds[kind].colors[color] !== undefined);
});
