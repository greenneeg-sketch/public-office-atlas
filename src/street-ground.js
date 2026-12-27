import * as THREE from 'three';
import { insideOutline } from './waterways.js?v=survey';
import { createSurvey } from './street-survey.js?v=survey';

// 사람과 취재차량이 다닐 수 있는 땅. 섬에 놓인 모형을 그대로 훑어 바닥 높이와 막힌 자리를 만든다.
// 그래서 건물·나무·가로등을 옮기거나 더해도 따로 고칠 것이 없다.
const cell = .1, half = 27, size = Math.round(half * 2 / cell);
const stepHeight = .30, bodyHeight = .82;   // 이보다 낮은 턱은 밟고, 이 사이에 걸리는 것은 막는다
const index = (x, z) => {
  const column = Math.floor((x + half) / cell), row = Math.floor((z + half) / cell);
  return column < 0 || row < 0 || column >= size || row >= size ? -1 : row * size + column;
};

// 섬에 놓인 보이는 모형의 삼각형을 섬 좌표로 하나씩 돌려준다. 꼭짓점은 a, b, c에 담긴다.
// whole(찾는 일)은 연출로 숨은 건물을 잠깐 온전히 세워 놓고 찾게 한다.
export function createStageScan(stage, classify, whole = find => find()) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const place = new THREE.Matrix4(), toStage = new THREE.Matrix4(), copy = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  // 재는 동안 화면이 움직여도 되도록 모형의 목록과 자리를 먼저 적어 둔다.
  function gather() {
    const parts = [], mark = [];
    whole(() => {
      stage.updateWorldMatrix(true, true);
      toStage.copy(stage.matrixWorld).invert();
      stage.traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.material.visible === false) return;
        const kind = classify(mesh);
        if (kind === 'skip' || !mesh.geometry.attributes.position) return;
        const at = new THREE.Matrix4().multiplyMatrices(toStage, mesh.matrixWorld), e = at.elements;
        parts.push({ mesh, kind, at });
        mark.push(mesh.geometry.id, mesh.isInstancedMesh ? mesh.count * 1000 + mesh.instanceMatrix.version : 0, e[12], e[13], e[14], e[0], e[5], e[8]);
      });
    });
    return { parts, mark };
  }
  // 삼각형마다 visit을 부르고, 가끔 멈춰 부른 쪽이 쉬어 갈 수 있게 한다.
  function* walk(parts, kinds, highest, visit) {
    let steps = 0;
    for (const { mesh, kind, at } of parts) {
      if (!kinds.includes(kind)) continue;
      const { position } = mesh.geometry.attributes, order = mesh.geometry.index;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const count = order ? order.count : position.count;
      for (let copyIndex = 0; copyIndex < (mesh.isInstancedMesh ? mesh.count : 1); copyIndex++) {
        place.copy(at);
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(copyIndex, copy); place.multiply(copy); }
        if (kind === 'prop' && bounds.copy(mesh.geometry.boundingBox).applyMatrix4(place).min.y > highest) continue;
        const here = place.clone();
        for (let i = 0; i < count; i += 3) {
          a.fromBufferAttribute(position, order ? order.getX(i) : i).applyMatrix4(here);
          b.fromBufferAttribute(position, order ? order.getX(i + 1) : i + 1).applyMatrix4(here);
          c.fromBufferAttribute(position, order ? order.getX(i + 2) : i + 2).applyMatrix4(here);
          visit(kind);
          if (++steps % 24 === 0) yield;
        }
      }
    }
  }
  return { a, b, c, gather, walk };
}

// classify(mesh): 'skip' 움직이거나 상관없는 것 · 'land' 산과 둔덕 · 'water' 연못 · 'building' 건물 · 'prop' 나머지
export function createStreetGround({ stage, outline, riverBanks, bridges, decks, classify, whole }) {
  const blank = () => ({ floor: new Float32Array(size * size).fill(-1), solid: new Uint8Array(size * size), wet: new Uint8Array(size * size), top: new Float32Array(size * size) });
  let { floor: floorNow, solid: solidNow, wet: wetNow, top: topNow } = blank();
  const { a, b, c, gather, walk } = createStageScan(stage, classify, whole);
  // 다리 가까이의 칸만 다리인지 물어본다
  const byBridge = new Uint8Array(size * size);
  for (const { x, width, northLanding, southLanding } of bridges)
    for (let i = Math.floor((x - width / 2 + half) / cell) - 1; i <= Math.ceil((x + width / 2 + half) / cell) + 1; i++)
      for (let j = Math.floor((northLanding.y + half) / cell) - 1; j <= Math.ceil((southLanding.y + half) / cell) + 1; j++)
        if (i >= 0 && j >= 0 && i < size && j < size) byBridge[j * size + i] = 1;

  const bridgeAt = (x, z) => bridges.find(bridge => Math.abs(x - bridge.x) <= bridge.width / 2 + .04
    && z >= bridge.northLanding.y && z <= bridge.southLanding.y);
  const deckAt = (x, z) => decks.find(deck => {
    const dx = x - deck.x, dz = z - deck.z, cos = Math.cos(deck.angle), sin = Math.sin(deck.angle);
    const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
    return deck.parts.some(part => Math.abs(across) <= part.halfWidth && along >= part.from && along <= part.to);
  });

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

  const survey = createSurvey(() => { const { parts, mark } = gather(); return { mark, steps: measure(parts) }; });
  // 새 판에 재고, 다 재면 한꺼번에 바꾼다. 재는 동안에는 지난번 땅을 쓴다.
  function* measure(parts) {
    const next = blank(), { floor, solid, wet, top } = next;
    yield* walk(parts, ['land', 'prop', 'building', 'water'], .32, kind => {
      if (kind === 'water') return fill(i => { wet[i] = 1; });
      if (kind !== 'land' && Math.max(a.y, b.y, c.y) > .32) return;
      fill((i, y) => { if (y > floor[i]) floor[i] = y; if (kind === 'land' && y > top[i]) top[i] = y; });
    });
    for (let i = 0; i < floor.length; i++) if (floor[i] < -.02) floor[i] = -.02;
    yield;
    yield* walk(parts, ['prop', 'building'], 9, kind => {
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
        const under = (byBridge[at] ? bridgeAt(x, z)?.walkHeightAt(z) : undefined) ?? floor[at];
        if (y > under + stepHeight && y < under + bodyHeight) solid[at] = 1;
      }
    });
    ({ floor: floorNow, solid: solidNow, wet: wetNow, top: topNow } = next);
  }

  function smoothFloor(x, z) {
    const column = (x + half) / cell - .5, row = (z + half) / cell - .5;
    const c0 = Math.floor(column), r0 = Math.floor(row), fx = column - c0, fz = row - r0;
    const read = (r, q) => floorNow[Math.min(size - 1, Math.max(0, r)) * size + Math.min(size - 1, Math.max(0, q))];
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
    if (at < 0 || solidNow[at]) return true;
    if (deckAt(x, z)) return false;
    if (wetNow[at]) return true;
    const bridge = bridgeAt(x, z), [near, far] = riverBanks(x);
    if (z > near && z < far) return !bridge || bridge.hitAt !== null;
    return !insideOutline(outline, x, z);
  }
  // 카메라가 벽이나 산 속으로 들어가는지 볼 때 쓰는 높이
  const topAt = (x, z) => { const at = index(x, z); return at < 0 ? 0 : topNow[at]; };
  return { survey, rebuild: survey.finish, heightAt, blocked, topAt };
}
