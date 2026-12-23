import assert from 'node:assert/strict';
import test from 'node:test';
import { liveAddress, nearestView, quadTransform, viewDistance } from '../src/live-view.js';

const place = (m, x, y) => {
  const w = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
};

test('영상의 네 모서리가 전광판의 네 모서리에 정확히 놓인다', () => {
  const corners = [[100, 80], [520, 110], [500, 330], [90, 360]];
  const m = quadTransform(640, 360, corners);
  for (const [i, [x, y]] of [[0, 0], [640, 0], [640, 360], [0, 360]].entries()) {
    const at = place(m, x, y);
    assert.ok(Math.hypot(at[0] - corners[i][0], at[1] - corners[i][1]) < 1e-6);
  }
});

test('정면이면 기울임 없이 옮기고 줄이기만 한다', () => {
  const m = quadTransform(200, 100, [[10, 20], [110, 20], [110, 70], [10, 70]]);
  assert.ok(Math.abs(m[0] - .5) < 1e-9 && Math.abs(m[5] - .5) < 1e-9 && Math.abs(m[3]) < 1e-12 && Math.abs(m[7]) < 1e-12);
});

test('가로 화면과 세로 화면 모두 전광판이 단추 자리를 남기고 들어온다', () => {
  for (const [width, height, fov] of [[1280, 800, 49], [390, 844, 102], [844, 390, 49]]) {
    const d = viewDistance({ fov, width, height, screenWidth: 5.76, screenHeight: 3.24 });
    const pixels = height / (2 * Math.tan(fov * Math.PI / 360) * d);
    assert.ok(d >= nearestView);
    assert.ok(5.76 * pixels <= width * .961, `${width} 가로`);
    assert.ok(3.24 * pixels <= height - 140, `${width} 세로`);
  }
});

test('방송 주소는 올바른 영상 번호로만 만든다', () => {
  assert.match(liveAddress('CGGsYNWXMz0', 'https://a.example'), /^https:\/\/www\.youtube\.com\/embed\/CGGsYNWXMz0\?.*mute=1/);
  for (const id of [null, '', 'x"onload=', '../../evil00']) assert.equal(liveAddress(id, 'https://a.example'), null);
});
