import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('물결 무늬는 첫 접속을 늦추지 않을 만큼 작고 로컬 서버에서도 열린다', async () => {
  const { size } = await stat(new URL('../assets/sea-waves.webp', import.meta.url));
  assert.ok(size > 20_000 && size < 200_000, `${size}바이트`);
  assert.match(await read('src/server.js'), /'\/assets\/sea-waves\.webp'/);
  assert.match(await read('src/map-island.js'), /\.\/assets\/sea-waves\.webp/);
});

test('바다의 빛과 물결은 실제 해·달·바람에서 온다', async () => {
  const sky = await read('src/map-environment.js');
  for (const name of ['sunward', 'sunGlow', 'moonward', 'moonGlow', 'rough']) assert.match(sky, new RegExp(name));
  assert.match(sky, /rough\.value = .*target\.wind\.speed/);
});

test('화소를 다 낮춰도 느린 기기는 물결을 한 겹만 그린다', async () => {
  assert.match(await read('index.html'), /ocean\.light\.fine\.value = pace\.light \|\| \(pixelRatio <= 1 && pixelRatioCap > 1\) \? 0 : 1/);
});
