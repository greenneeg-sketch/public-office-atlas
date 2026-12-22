import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// scripts/blender/figure.py가 만든 모델을 읽는다. 관절 이름마다 { look, geometry, material } 목록을 돌려준다.
// 좌표는 관절 기준이며, 압축된 정수 좌표를 실수로 풀어 두므로 합치거나 뼈대에 묶을 수 있다.
export async function loadFigure(file) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const url = new URL(`../assets/models/${file}`, import.meta.url).href;
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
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
  const colors = new Float32Array(points.length);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).toArray(points, i * 3);
    point.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3);
    colors.set([color.getX(i), color.getY(i), color.getZ(i)], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
