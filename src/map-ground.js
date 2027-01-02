import * as THREE from 'three';
import { seoulMonth } from './christmas.js?v=new-year';
import { wither } from './seasons.js?v=1';
import { plantTufts } from './surface-light.js?v=sky-light';

// 계절마다 놓이는 것. 월은 서울 시간이다. 적지 않은 것은 늘 있다.
const seasons = [
  [/^flowers|^mound-.*-solid$/, [4, 5, 6, 7, 8, 9, 10]],
  [/^fallen/, [10, 11, 12]],
  [/^summer/, [6, 7, 8]]
];
export const inSeason = (name, month) => seasons.every(([pattern, months]) => !pattern.test(name) || months.includes(month));

// 길·앞마당·풀·해변 소품(scripts/blender/ground.py). mounds는 둔덕이 놓일 건물 그룹,
// oldParts는 모형이 올 때까지 보이는 간단한 바닥이다.
export function createGround({ parent, loadScenery, roadMaterial, mounds, oldParts, onMound }) {
  const month = seoulMonth(Date.now());
  const lay = pieces => {
    for (const [name, { geometry, material }] of Object.entries(pieces)) {
      if (!inSeason(name, month)) continue;
      if (name.startsWith('meadow')) { parent.add(plantTufts(geometry, innerWidth < 700)); continue; }      // 잎이 너무 가늘어 안 보이던 풀은 같은 자리의 큰 포기로 바꿔 심는다
      const mound = /^mound-(\w+)-/.exec(name)?.[1];
      const mesh = new THREE.Mesh(geometry, name === 'road-bed' ? roadMaterial : material);
      if (name === 'road-bed') layAsphalt(geometry);
      if (/^mound-.*-leaf/.test(name)) wither(geometry);                 // 겨울 풀은 누렇다
      if (/^(flowers|fallen)/.test(name)) faceUp(geometry, material);
      mesh.name = `ground-${name}`;
      mesh.castShadow = /^(beach|summer|mound)/.test(name);
      mesh.receiveShadow = true;
      (mound ? mounds[mound] : parent).add(mesh);
      if (mound) onMound(mesh, mound);
    }
  };
  loadScenery('ground.glb', pieces => {
    lay(pieces);
    for (const part of oldParts) part.removeFromParent();
  }, () => []);
  loadScenery('ground-extras.glb', lay, () => []);
  if (inSeason('flowers', month)) loadScenery('ground-warm.glb', lay, () => []);     // 파라솔 철은 꽃 철 안에 있다
}

function layAsphalt(geometry) {
  const { position } = geometry.attributes, uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) uv.set([position.getX(i) / 16.9, position.getZ(i) / 1.5], i * 2);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.deleteAttribute('color');
}

// 얇은 풀잎이 땅과 같은 밝기로 빛을 받게 한다. 양면 재질은 뒷면의 빛 방향을 뒤집으므로 면을 두 벌 만든다.
function faceUp(geometry, material) {
  const { normal } = geometry.attributes, front = geometry.index.array, both = new front.constructor(front.length * 2);
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  both.set(front);
  for (let i = 0; i < front.length; i += 3) both.set([front[i], front[i + 2], front[i + 1]], front.length + i);
  geometry.setIndex(new THREE.BufferAttribute(both, 1));
  material.side = THREE.FrontSide;
}
