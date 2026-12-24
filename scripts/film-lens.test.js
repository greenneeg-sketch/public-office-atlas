import test from 'node:test';
import assert from 'node:assert/strict';
import { blurPower, cropView, filmFrame, filmSize, lensFov, lensRange, recordingType, sliderToLens, lensToSlider, tapeTime, videoSize } from '../src/film-lens.js';

const close = (a, b, gap) => assert.ok(Math.abs(a - b) <= gap, `${a} ≠ ${b}`);

test('렌즈 막대는 양 끝에서 12mm와 300mm이고 왕복해도 값이 같다', () => {
  close(sliderToLens(0), lensRange.min, 1e-9);
  close(sliderToLens(1), lensRange.max, 1e-9);
  for (const mm of [12, 28, 50, 135, 300]) close(sliderToLens(lensToSlider(mm)), mm, 1e-9);
  assert.equal(lensToSlider(5), 0);
  assert.equal(lensToSlider(900), 1);
});

test('50mm 렌즈의 화각은 풀프레임과 같다', () => {
  close(lensFov(50, 3 / 2), 27, .3);          // 가로 36×24 필름의 세로 화각
  assert.ok(lensFov(200, 1.5) < lensFov(28, 1.5));
});

test('사진 틀은 고른 비율을 지키며 위아래 단추 자리를 비운다', () => {
  for (const [w, h] of [[390, 844], [844, 390], [1400, 850]])
    for (const [shape, ratio] of [['story', 9 / 16], ['square', 1], ['wide', 16 / 9]]) {
      const frame = filmFrame(w, h, shape, { top: 60, bottom: 120 });
      close(frame.width / frame.height, ratio, 1e-9);
      assert.ok(frame.x >= 0 && frame.x + frame.width <= w && frame.y >= 60 && frame.y + frame.height <= h - 120 + 1e-9, `${w}×${h} ${shape}`);
    }
  assert.deepEqual(filmFrame(390, 844, 'full', { top: 60, bottom: 120 }), { x: 0, y: 0, width: 390, height: 844 });
});

test('저장 크기는 짧은 변 1080이고, 동영상은 짝수이며 휴대폰에서는 720이다', () => {
  assert.deepEqual(filmSize({ width: 90, height: 160 }), { width: 1080, height: 1920 });
  assert.deepEqual(filmSize({ width: 160, height: 90 }), { width: 1920, height: 1080 });
  assert.deepEqual(filmSize({ width: 77, height: 77 }), { width: 1080, height: 1080 });
  assert.deepEqual(videoSize({ width: 90, height: 160 }, true), { width: 720, height: 1280 });
  const odd = videoSize({ width: 390, height: 844 }, true);
  assert.equal(odd.width % 2 + odd.height % 2, 0);
  assert.ok(Math.max(...Object.values(videoSize({ width: 390, height: 2000 }, false))) <= 1920);
});

test('사진은 화면에서 틀 안쪽만 담는다', () => {
  const view = cropView({ x: 100, y: 60, width: 200, height: 100 }, { width: 2000, height: 1000 });
  assert.deepEqual(view(500, 400), { fullWidth: 5000, fullHeight: 4000, x: 1000, y: 600, width: 2000, height: 1000 });
});

test('조리개를 열거나 망원으로 갈수록 많이 흐려진다', () => {
  const base = blurPower(50, 2.8, 1.6);
  assert.ok(blurPower(50, 1.2, 1.6) > base * 2);
  assert.ok(blurPower(135, 2.8, 1.6) > base * 7);
  // 50mm f/1.2로 2m 앞을 찍으면 먼 배경은 화면 높이의 2%쯤 번진다.
  close(blurPower(50, 1.2, 1.5) / (2000 - 50), .0223, .001);
});

test('어디서나 열리는 MP4를 먼저 고르고, 없으면 WebM, 둘 다 안 되면 비운다', () => {
  assert.equal(recordingType(type => type.startsWith('video/')).ending, 'mp4');
  assert.equal(recordingType(type => type.includes('webm')).ending, 'webm');
  assert.equal(recordingType(() => false), null);
});

test('녹화 시간은 분과 초로 보여 준다', () => {
  assert.equal(tapeTime(0), '0:00');
  assert.equal(tapeTime(9.9), '0:09');
  assert.equal(tapeTime(75), '1:15');
});
