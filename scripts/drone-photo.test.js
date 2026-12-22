import assert from 'node:assert/strict';
import test from 'node:test';
import { photoFrame, photoPixels } from '../src/drone-photo.js';

test('방향을 고르지 않으면 화면 방향 그대로 찍는다', () => {
  assert.deepEqual(photoFrame(844, 390), { width: 844, height: 390 });
  assert.deepEqual(photoFrame(390, 844, 'portrait'), { width: 390, height: 844 });
});

test('세로 화면에서 가로 사진을, 가로 화면에서 세로 사진을 고르면 그 방향으로 저장한다', () => {
  const wide = photoPixels(photoFrame(390, 844, 'landscape'), 1.75);
  assert.deepEqual(wide, { width: 1920, height: 1080 });
  const tall = photoPixels(photoFrame(844, 390, 'portrait'), 1.75);
  assert.deepEqual(tall, { width: 1080, height: 1920 });
});

test('화면이 이미 크면 해상도를 낮추지 않는다', () => {
  assert.deepEqual(photoPixels({ width: 1440, height: 860 }, 2), { width: 2880, height: 1720 });
});
