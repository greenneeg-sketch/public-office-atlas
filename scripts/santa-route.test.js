import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoute, dropPoints, pace } from '../src/santa-route.js';

// [가운데 x, z, 반너비, 반깊이, 높이] — 지도에서 잰 건물 자리
const buildings = [[-9, 4.3, 3.3, 2.4, 4.4], [-18, 4.6, 2.6, 1.6, 5.2], [7.8, 5.4, 2.6, 2.6, 5], [18, 5.2, 2.6, 1.7, 5.2],
  [-8.6, -6.2, 3.4, 2.6, 3.4], [.2, -6.6, 2.6, 1.8, 3], [7.8, -6.8, 2.6, 2.6, 3.2], [-19, -5.2, 1.7, 1.8, 3],
  [-12.6, 16.2, 1.7, .8, 4.4], [1.5, 16.2, 1.4, 1.4, 4.7], [12.9, 15.6, 1, 1, 3.4], [-5, 18.2, 1.6, 1.35, 2.9]];
const camera = { x: -.7, y: 13, z: 47.6 }, moon = { x: -79.4, y: 34, z: -164.6 };
const route = createRoute();
const walk = (from, to, step = .25) => Array.from({ length: Math.floor((to - from) / step) }, (_, i) => from + i * step);

test('썰매는 건물에 부딪히지 않고 건물 사이로 낮게 지난다', () => {
  let low = 0;
  for (const s of walk(0, route.island)) {
    const p = route.at(s, camera, moon);
    for (const [x, z, w, d, h] of buildings) {
      if (Math.abs(p.x - x) < w + .72 && Math.abs(p.z - z) < d + .72) assert.ok(p.y > h, `${s.toFixed(1)}: ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
    }
    assert.ok(p.y > 1.05, `${s.toFixed(1)}에서 땅에 닿는다`);
    if (p.y < 3 && Math.abs(p.x) < 22 && Math.abs(p.z) < 10) low += .25;
  }
  assert.ok(low > 30, `건물 높이 아래로 난 거리 ${low}`);
});

test('섬을 한 바퀴 돈다', () => {
  const quarters = new Set(walk(0, route.island, 1).map(s => route.at(s, camera, moon)).filter(p => Math.hypot(p.x, p.z) > 15)
    .map(p => Math.floor((Math.atan2(p.z, p.x) + Math.PI) / (Math.PI / 4)) % 8));
  assert.equal(quarters.size, 8);
});

test('길이 끊기거나 갑자기 꺾이지 않는다', () => {
  let before = null, heading = null;
  for (const s of walk(0, route.length - .5, .5)) {
    const p = route.at(s, camera, moon);
    if (before) {
      const d = [p.x - before.x, p.y - before.y, p.z - before.z], n = Math.hypot(...d);
      assert.ok(n > .2 && n < .9, `${s}: 간격 ${n}`);
      if (heading) assert.ok(d.reduce((sum, v, i) => sum + v / n * heading[i], 0) > .86, `${s}에서 꺾인다`);
      heading = d.map(v => v / n);
    }
    before = p;
  }
});

test('어느 자리에서 보든 보름달 한가운데를 가로지른다', () => {
  for (const eye of [camera, { x: 30, y: 20, z: 10 }, { x: -20, y: 6, z: -25 }]) {
    const to = ['x', 'y', 'z'].map(k => moon[k] - eye[k]), far = Math.hypot(...to);
    let nearest = Infinity;
    for (const s of walk(route.moon - 20, route.moon + 20)) {
      const p = route.at(s, eye, moon), q = ['x', 'y', 'z'].map(k => p[k] - eye[k]), n = Math.hypot(...q);
      assert.ok(n < far * .8, '달보다 앞에 있어야 그림자로 보인다');
      nearest = Math.min(nearest, Math.acos(Math.min(1, q.reduce((sum, v, i) => sum + v * to[i], 0) / n / far)));
    }
    assert.ok(nearest < .02, `달 가운데와 ${nearest}라디안`);
  }
});

test('선물은 섬 위에서만 떨어뜨린다', () => {
  const spots = dropPoints(route);
  assert.ok(spots.length >= 12);
  for (const s of spots) {
    const p = route.at(s, camera, moon);
    assert.ok(Math.hypot(p.x / 24, p.z / 22) < 1, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
});

test('한 번 나는 데 1분을 넘기지 않고, 달 앞에서는 천천히 난다', () => {
  let s = 0, time = 0, onMoon = 0;
  while (s < route.length && time < 200) {
    const v = pace(route, s);
    assert.ok(v > 1);
    s += v / 60; time += 1 / 60;
    if (Math.abs(s - route.moon) < 9.5) onMoon += 1 / 60;
  }
  assert.ok(time > 30 && time < 60, `${time}초`);
  assert.ok(onMoon > 3, `달 앞 ${onMoon}초`);
});
