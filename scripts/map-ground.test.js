import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
// three를 받지 않고 순수한 규칙만 시험한다.
const load = async () => {
  const source = (await read('../src/map-ground.js')).replace(/^import .*$/gm, '');
  return import(`data:text/javascript,${encodeURIComponent(source)}`);
};

test('파라솔은 여름, 들꽃은 봄부터 가을, 낙엽은 가을과 12월에만 놓는다', async () => {
  const { inSeason } = await load();
  assert.deepEqual([7, 12].map(month => inSeason('summer-solid', month)), [true, false]);
  assert.deepEqual([5, 12, 1].map(month => inSeason('flowers-leaf', month)), [true, false, false]);
  assert.deepEqual([5, 1].map(month => inSeason('mound-prosecution-solid', month)), [true, false]);
  assert.deepEqual([6, 11, 12, 1].map(month => inSeason('fallen-leaf', month)), [false, true, true, false]);
  for (let month = 1; month <= 12; month++)
    for (const name of ['paving-stone', 'road-bed', 'mound-supreme-leaf', 'beach-solid']) assert.ok(inSeason(name, month));
});

test('바닥 모형의 자리 자료가 지도의 도로·건물 자리와 같다', async () => {
  const layout = JSON.parse(await read('./blender/ground-layout.json'));
  const html = await read('../index.html');
  const numbers = Object.entries(layout.court).map(([key, value]) => `${key}: ${value}`).join(', ');
  assert.ok(html.includes(`courtAccess = { ${numbers} }`), '도로 자리가 바뀌면 ground-layout.json도 다시 뽑는다');
  for (const { id, x, z } of layout.buildings) {
    const line = html.split('\n').find(text => text.includes(`id: '${id}'`) && /\bx:/.test(text));
    assert.ok(line, id);
    assert.equal(Number(/\bx: ?(-?[\d.]+)/.exec(line)[1]), x, id);
    assert.equal(Number(/\bz: ?(-?[\d.]+)/.exec(line)[1]), z, id);
  }
});
