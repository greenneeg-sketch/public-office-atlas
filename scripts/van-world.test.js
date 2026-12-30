import assert from 'node:assert/strict';
import test from 'node:test';
import { createVan, driveVan } from '../src/van-motion.js';
import { createVanWorld } from '../src/van-world.js';

// 한강 다리 하나만 놓인 땅: 남북으로 비탈 1.6칸을 올라 높이 .53의 상판을 지난다. 상판 위에는 가로지르는 아치 보와 난간이 있다
const point = () => ({ x: 0, y: 0, z: 0, distanceTo(q) { return Math.hypot(this.x - q.x, this.y - q.y, this.z - q.z); } });
const deckAt = z => .045 + (.53 - .045) * Math.min(1, Math.max(0, (4.3 - Math.abs(z)) / 1.35));
const bridge = { x: 0, width: 1.7, northLanding: { y: -4.3 }, southLanding: { y: 4.3 }, hitAt: null, walkHeightAt: deckAt };
function world(wall) {
  const a = point(), b = point(), c = point(), faces = [];
  const quad = (p, q, r, s) => faces.push([p, q, r], [p, r, s]);
  for (let z = -4.3; z < 4.25; z += .1) quad([-.85, deckAt(z), z], [.85, deckAt(z), z], [.85, deckAt(z + .1), z + .1], [-.85, deckAt(z + .1), z + .1]);
  for (const x of [-.82, .82]) quad([x, .5, -2.9], [x, .85, -2.9], [x, .85, 2.9], [x, .5, 2.9]);
  if (wall) quad([-.85, .53, 0], [.85, .53, 0], [.85, 1.5, 0], [-.85, 1.5, 0]);
  const scan = { a, b, c, gather: () => ({ parts: [], mark: 0 }), *walk(parts, kinds, top, each) { for (const face of faces) { [a, b, c].forEach((v, i) => { [v.x, v.y, v.z] = face[i]; }); each('bridge'); } } };
  const made = createVanWorld({ scan, outline: [{ x: -20, y: -20 }, { x: 20, y: -20 }, { x: 20, y: 20 }, { x: -20, y: 20 }], riverBanks: () => [-2.6, 2.6], riverHeight: () => -.3, seaLevel: -.38, bridges: [bridge] });
  made.rebuild();
  return made;
}
const cross = (made, from, yaw) => { const van = createVan(0, from, yaw); for (let i = 0; i < 240; i++) driveVan(van, made, { throttle: 1, turn: 0 }, 1 / 60); return van; };

test('취재차량은 날지 않고 바퀴로 한강 다리를 오르내린다', () => {
  const made = world(false);
  const north = cross(made, 7, Math.PI), south = cross(made, -7, 0);
  assert.ok(north.z < -5 && north.mode === 'land', `북쪽으로 ${north.z}`);
  assert.ok(south.z > 5 && south.mode === 'land', `남쪽으로 ${south.z}`);
});

test('다리 위의 벽과 난간에는 막힌다', () => {
  const made = world(true);
  assert.ok(cross(made, 7, Math.PI).z > .5);
  assert.ok(made.hits(.82, 0, .7, 1) && !made.hits(.4, 1.5, .7, 1.4));
});
