import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressModel } from './christmas.js?v=new-year';
import { createQueue, loadRank, persist } from './load-order.js?v=again';

// 모형마다 내용으로 만든 표(scripts/model-versions.js가 index.html에 적는다). 브라우저에 남은 옛 모형과 새 코드가 섞이지 않는다.
const versions = JSON.parse(globalThis.document?.getElementById('model-versions')?.textContent || '{}');

// 모형 파일은 모두 이 줄을 거쳐, 첫 화면에 크게 보이는 것부터 받는다. onStart는 차례가 되어 받기 시작할 때 부른다.
const queue = createQueue(5);
// 조금 뒤에 볼 모형은 after(초) 뒤에 줄을 선다. 드물게 보이는 모형은 쓰는 쪽에서 필요할 때 부른다.
export async function loadModel(file, onStart, after = 0) {
  if (after) await new Promise(resolve => setTimeout(resolve, after * 1000));
  return queue(loadRank(file), () => persist(async again => {
    if (!again) onStart?.();
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const url = new URL(`../assets/models/${file}?v=${versions[file] ?? 'order'}${again ? `-${again}` : ''}`, import.meta.url).href;
    return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
  }));
}

// 산·나무·다리 모델을 읽어 물체 이름마다 { geometry, material }을 돌려준다.
async function loadPieces(file, onStart) {
  const scene = await loadModel(file, onStart);
  scene.updateMatrixWorld(true);
  const pieces = {};
  scene.traverse(mesh => {
    if (mesh.isMesh) pieces[mesh.name] = { geometry: plainGeometry(mesh), material: mesh.material };
  });
  return pieces;
}

// 받기 시작하고 3초 안에 오지 않거나 실패하면 buildShell이 코드로 만든 옛 모양을 세운다(물체 목록을 돌려준다).
export function loadScenery(file, place, buildShell) {
  let shell;
  const showShell = () => { shell ??= buildShell(); };
  let fallback;
  loadPieces(file, () => { fallback = setTimeout(showShell, 3000); }).then(pieces => {
    clearTimeout(fallback);
    for (const [name, { material }] of Object.entries(pieces)) dressModel(file, name, material);
    place(pieces);
    for (const part of shell ?? []) part.removeFromParent();
  }).catch(error => {
    clearTimeout(fallback); showShell();
    console.warn(`${file} 모델을 불러오지 못해 기본 모양을 보여줍니다.`, error);
  });
}

// scripts/blender/figure.py가 만든 모델을 읽는다. 관절 이름마다 { look, geometry, material } 목록을 돌려준다.
// 같은 파일은 한 번만 받는다. 좌표는 관절 기준이며, 압축된 정수 좌표를 실수로 풀어 두므로 합치거나 뼈대에 묶을 수 있다.
const figures = new Map();
export function loadFigure(file, after) {
  if (!figures.has(file)) figures.set(file, readFigure(file, after));
  return figures.get(file);
}

async function readFigure(file, after) {
  const scene = await loadModel(file, undefined, after);
  const joints = new Map();
  for (const joint of scene.children) {
    const parts = [];
    joint.position.set(0, 0, 0);
    joint.updateMatrixWorld(true);
    joint.traverse(mesh => {
      if (mesh.isMesh) parts.push({ look: mesh.material.name, geometry: plainGeometry(mesh), material: mesh.material });
    });
    joints.set(joint.name, parts);
  }
  return joints;
}

function plainGeometry({ geometry: source, matrixWorld }) {
  const { position, normal, color } = source.attributes;
  const geometry = new THREE.BufferGeometry();
  const point = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(matrixWorld);
  const points = new Float32Array(position.count * 3), normals = new Float32Array(points.length);
  const colors = color && new Float32Array(points.length);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).toArray(points, i * 3);
    point.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3);
    if (color) colors.set([color.getX(i), color.getY(i), color.getZ(i)], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (color) geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(source.index.clone());
  source.dispose();
  return geometry;
}

// 관절의 조각들을 그룹에 붙인다. materials에 재질 이름이 있으면 그 재질을 쓴다.
export function wearFigure(group, parts, materials = {}) {
  return parts.map(({ look, geometry, material }) => {
    const mesh = new THREE.Mesh(geometry, materials[look] ?? material);
    group.add(mesh);
    return mesh;
  });
}
