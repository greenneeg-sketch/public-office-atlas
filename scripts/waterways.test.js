import assert from 'node:assert/strict';
import test from 'node:test';
import { createWaterways } from '../src/waterways.js?v=survey';

const shore = Array.from({ length: 80 }, (_, i) => ({ x: 27 * Math.cos(i / 40 * Math.PI), y: 27 * Math.sin(i / 40 * Math.PI) }));
const point = () => ({ x: 0, y: 0, z: 0, distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } });
// 상자마다 윗면 한 장과 네 옆면을 삼각형으로 돌려주는 가짜 섬: [너비, 높이, 길이, x, y, z]
function build(...boxes) {
  const a = point(), b = point(), c = point();
  const walk = function* (parts, kinds, highest, visit) {
    for (const [w, h, d, x, y, z] of boxes) {
      const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
      for (const [p, q, r, s] of [[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
        [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]])
        for (const corners of [[p, q, r], [p, r, s]]) {
          [a, b, c].forEach((at, i) => { [at.x, at.y, at.z] = corners[i]; });
          visit('prop');
        }
    }
  };
  const ways = createWaterways({ scan: { a, b, c, walk, gather: () => ({ parts: [], mark: [boxes.length] }) }, shore, riverBanks: () => [-2, 2],
    waterHeight: (x, z) => Math.hypot(x, z) > 27 ? -.38 : .015 });
  ways.rebuild();
  return ways;
}

test('섬은 막히고 한강과 바다는 끝까지 열려 있다', () => {
  const { blocked } = build();
  assert.ok(blocked(0, 10) && blocked(-20, -5));
  for (let x = -40; x <= 40; x += .5) assert.equal(blocked(x, 0), false, `강 ${x}`);
  for (const [x, z] of [[0, 30], [31, 31], [500, -900], [-1e5, 1e5]]) assert.equal(blocked(x, z), false);
});

test('교각은 막히고 다리 밑은 지나간다', () => {
  const { blocked } = build([1, .1, 4, 5, .45, 0], [.3, .6, .3, 5, .2, -1]);
  assert.ok(blocked(4.88, -1) && blocked(5.12, -1));
  assert.equal(blocked(5, .8), false);
});

test('바다로 나온 선착장 바닥 밑으로는 들어가지 못한다', () => {
  assert.ok(build([3, .07, 3, 0, .15, 28.5]).blocked(0, 28.5));
});
