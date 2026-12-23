import * as THREE from 'three';

// 사람과 취재차량이 다닐 수 있는 땅. 섬에 놓인 모형을 그대로 훑어 바닥 높이와 막힌 자리를 만든다.
// 그래서 건물·나무·가로등을 옮기거나 더해도 따로 고칠 것이 없다.
const cell = .1, half = 27, size = Math.round(half * 2 / cell);
const stepHeight = .30, bodyHeight = .82;   // 이보다 낮은 턱은 밟고, 이 사이에 걸리는 것은 막는다
const index = (x, z) => {
  const column = Math.floor((x + half) / cell), row = Math.floor((z + half) / cell);
  return column < 0 || row < 0 || column >= size || row >= size ? -1 : row * size + column;
};

export function insideOutline(outline, x, z) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i], b = outline[j];
    if ((a.y > z) !== (b.y > z) && x < (b.x - a.x) * (z - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// classify(mesh): 'skip' 움직이거나 상관없는 것 · 'land' 산과 둔덕 · 'water' 연못 · 'building' 건물 · 'prop' 나머지
export function createStreetGround({ stage, outline, riverBanks, bridges, decks, classify }) {
  const floor = new Float32Array(size * size), solid = new Uint8Array(size * size);
  const wet = new Uint8Array(size * size), top = new Float32Array(size * size);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const place = new THREE.Matrix4(), toStage = new THREE.Matrix4(), copy = new THREE.Matrix4();
  const bounds = new THREE.Box3();

  const bridgeAt = (x, z) => bridges.find(bridge => Math.abs(x - bridge.x) <= bridge.width / 2 + .04
    && z >= bridge.northLanding.y && z <= bridge.southLanding.y);
  const deckAt = (x, z) => decks.find(deck => {
    const dx = x - deck.x, dz = z - deck.z, cos = Math.cos(deck.angle), sin = Math.sin(deck.angle);
    const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
    return deck.parts.some(part => Math.abs(across) <= part.halfWidth && along >= part.from && along <= part.to);
  });

  function eachTriangle(kinds, highest, visit) {
    stage.updateWorldMatrix(true, true);
    toStage.copy(stage.matrixWorld).invert();
    stage.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.material.visible === false) return;
      const kind = classify(mesh);
      if (!kinds.includes(kind)) return;
      const { position } = mesh.geometry.attributes, order = mesh.geometry.index;
      if (!position) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const count = order ? order.count : position.count;
      for (let copyIndex = 0; copyIndex < (mesh.isInstancedMesh ? mesh.count : 1); copyIndex++) {
        place.multiplyMatrices(toStage, mesh.matrixWorld);
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(copyIndex, copy); place.multiply(copy); }
        if (kind === 'prop' && bounds.copy(mesh.geometry.boundingBox).applyMatrix4(place).min.y > highest) continue;
        for (let i = 0; i < count; i += 3) {
          const at = n => order ? order.getX(i + n) : i + n;
          a.fromBufferAttribute(position, at(0)).applyMatrix4(place);
          b.fromBufferAttribute(position, at(1)).applyMatrix4(place);
          c.fromBufferAttribute(position, at(2)).applyMatrix4(place);
          visit(kind);
        }
      }
    });
  }

  // 위에서 내려다본 삼각형 안의 칸마다 높이를 구한다.
  function fill(paint) {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-7) return;
    const from = (...v) => Math.max(0, Math.ceil((Math.min(...v) + half) / cell - .5));
    const to = (...v) => Math.min(size - 1, Math.floor((Math.max(...v) + half) / cell - .5));
    for (let row = from(a.z, b.z, c.z), last = to(a.z, b.z, c.z); row <= last; row++) {
      const z = (row + .5) * cell - half;
      for (let column = from(a.x, b.x, c.x), end = to(a.x, b.x, c.x); column <= end; column++) {
        const x = (column + .5) * cell - half;
        const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
        const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
        if (u >= -.001 && v >= -.001 && u + v <= 1.001) paint(row * size + column, a.y + u * (b.y - a.y) + v * (c.y - a.y));
      }
    }
  }

  function rebuild() {
    floor.fill(-1); solid.fill(0); wet.fill(0); top.fill(0);
    eachTriangle(['land', 'prop', 'building', 'water'], .32, kind => {
      if (kind === 'water') return fill(i => { wet[i] = 1; });
      if (kind !== 'land' && Math.max(a.y, b.y, c.y) > .32) return;
      fill((i, y) => { if (y > floor[i]) floor[i] = y; if (kind === 'land' && y > top[i]) top[i] = y; });
    });
    for (let i = 0; i < floor.length; i++) if (floor[i] < -.02) floor[i] = -.02;
    eachTriangle(['prop', 'building'], 9, kind => {
      const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
      if (kind === 'prop' && high < stepHeight) return;
      const rows = Math.min(160, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .07)));
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= rows - i; j++) {
        const u = i / rows, v = j / rows, w = 1 - u - v;
        const x = a.x * w + b.x * u + c.x * v, y = a.y * w + b.y * u + c.y * v, z = a.z * w + b.z * u + c.z * v;
        const at = index(x, z);
        if (at < 0) continue;
        if (kind === 'building' && y > top[at]) top[at] = y;
        if (high < stepHeight || low > 9) continue;
        const under = bridgeAt(x, z)?.walkHeightAt(z) ?? floor[at];
        if (y > under + stepHeight && y < under + bodyHeight) solid[at] = 1;
      }
    });
  }

  function smoothFloor(x, z) {
    const column = (x + half) / cell - .5, row = (z + half) / cell - .5;
    const c0 = Math.floor(column), r0 = Math.floor(row), fx = column - c0, fz = row - r0;
    const read = (r, q) => floor[Math.min(size - 1, Math.max(0, r)) * size + Math.min(size - 1, Math.max(0, q))];
    return (read(r0, c0) * (1 - fx) + read(r0, c0 + 1) * fx) * (1 - fz) + (read(r0 + 1, c0) * (1 - fx) + read(r0 + 1, c0 + 1) * fx) * fz;
  }
  function heightAt(x, z) {
    const bridge = bridgeAt(x, z);
    if (bridge) return Math.max(bridge.walkHeightAt(z), 0);
    const deck = deckAt(x, z);
    return deck ? deck.height : smoothFloor(x, z);
  }
  // 발이 닿을 수 없는 곳: 바다, 강, 무너진 다리, 벽과 기둥
  function blocked(x, z) {
    const at = index(x, z);
    if (at < 0 || solid[at]) return true;
    if (deckAt(x, z)) return false;
    if (wet[at]) return true;
    const bridge = bridgeAt(x, z), [near, far] = riverBanks(x);
    if (z > near && z < far) return !bridge || bridge.hitAt !== null;
    return !insideOutline(outline, x, z);
  }
  // 카메라가 벽이나 산 속으로 들어가는지 볼 때 쓰는 높이
  const topAt = (x, z) => { const at = index(x, z); return at < 0 ? 0 : top[at]; };
  return { rebuild, heightAt, blocked, topAt };
}
