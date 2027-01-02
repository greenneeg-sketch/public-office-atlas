import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const source = await read('../src/surface-light.js'), page = await read('../index.html');
// 브라우저 밖이라 순수한 계산만 꺼내 시험한다.
const pick = name => { const at = source.indexOf(`export function ${name}(`); return Function(`return ${source.slice(at + 7, source.indexOf('\n}\n', at) + 2)}`)(); };

test('하늘빛은 새 광원이나 환경 그림 없이 모든 재질에 들어간다', () => {
  assert.match(source, /ShaderChunk\.lights_fragment_end = /);
  assert.doesNotMatch(source, /new THREE\.(Point|Spot|Directional|Hemisphere|Ambient)Light|PMREM|TextureLoader/);
  assert.match(source, /defined\( USE_FOG \) && NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0/, '빛이 없는 장면의 재질은 건드리지 않는다');
  assert.ok(page.indexOf('surface-light.js') > 0 && page.indexOf('surface-light.js') < page.indexOf('new THREE.WebGLRenderer'), '첫 재질을 만들기 전에 불러온다');
});

test('건물 여덟 곳의 벽이 저마다 다르고 칠한 벽에는 이음매가 거의 없다', () => {
  const looks = Function(`return ${source.slice(source.indexOf('wallLooks = ') + 12, source.indexOf('\n};', source.indexOf('wallLooks = ')) + 2)}`)();
  const ids = ['assembly', 'bluehouse', 'constitutional', 'nkcabinet', 'police', 'prosecution', 'supreme', 'whitehouse'];
  assert.deepEqual(Object.keys(looks).sort(), ids);
  assert.ok(looks.whitehouse.seam < .1 && ids.filter(id => id !== 'whitehouse').every(id => looks[id].seam >= .2));
  for (const id of ids) assert.ok(looks[id].tint.every(v => v > .88 && v < 1.05), id);
});

test('등 하나에 번지는 빛도 하나다', () => {
  const spots = pick('lampSpots')([[0, 1, 0], [.1, 1, 0], [0, 1.1, .1], [3, 1, 0], [3, 1, .1]]);
  assert.equal(spots.length, 2);
  assert.ok(Math.abs(spots[1][0] - 3) < 1e-9);
});

test('풀포기는 잔디 모형이 있는 자리에만 심는다', () => {
  const at = [[0, 0], [.01, .01], [5, 5], [5.01, 5], [9, 9], [9, 9.01]].flatMap(([x, z]) => [x, 0, z]);
  const position = { getX: i => at[i * 3], getY: i => at[i * 3 + 1], getZ: i => at[i * 3 + 2] }, order = [0, 1, 0, 2, 3, 2, 4, 5, 4, 1, 0, 1];
  const spots = pick('tuftSpots')(position, { count: order.length, getX: i => order[i] });
  assert.deepEqual(spots.map(spot => Math.round(spot[0])), [0, 5, 9]);
});

test('겨울에는 느티나무 잎만 갈빛이 되고 줄기는 그대로다', () => {
  const tone = pick('russetColor'), leaf = tone([.09, .22, .07]);
  assert.ok(leaf[0] > leaf[1] && leaf[1] > leaf[2]);
  assert.equal(tone([.2, .13, .08]), null);
});

test('얼룩무늬는 가장자리가 이어지고 밝기가 고르게 퍼진다', () => {
  const map = pick('bakeNoise')(), at = (x, y) => map[y * 256 + x];
  let edge = 0, inside = 0, sum = 0;
  for (let y = 0; y < 256; y++) { edge = Math.max(edge, Math.abs(at(255, y) - at(0, y))); inside = Math.max(inside, Math.abs(at(127, y) - at(128, y))); }
  for (const value of map) sum += value / map.length;
  assert.ok(edge <= 110 && Math.abs(edge - inside) < 50, `${edge} ${inside}`);
  assert.ok(sum > 115 && sum < 140, sum);
});
