// 느린 기기를 위한 가벼운 화면: 몇 픽셀로만 보이는 부품은 그리지 않고, 고른 상태를 기억한다.
const KEY = 'atlas-light-view', TINY = 18 / 730;            // 화면 짧은 변의 이 비율보다 작게 보이는 부품은 건너뛴다(노트북에서 18픽셀)
export const FAINT = 5 / 730;                               // 휴대폰은 평소에도 점으로만 보이는 부품을 건너뛴다(화면에서 3픽셀쯤)
export const TINY_LAYER = 5;                               // 건너뛴 부품을 모아 두는 층. 누르기 판정에는 넣는다

export function recall(storage = () => localStorage) {
  try { return storage().getItem(KEY); } catch { return null; }
}
export function remember(value, storage = () => localStorage) {
  try { storage().setItem(KEY, value); } catch { /* 저장이 막힌 브라우저에서는 이번 방문에만 쓴다 */ }
}

// 그래픽 가속이 꺼져 CPU로 그리는 브라우저인지 이름으로 가린다.
export const drawnByCpu = name => /swiftshader|llvmpipe|basic render|software/i.test(name ?? '');

export function createTinyCuller(THREE, scene) {
  const middle = new THREE.Vector3(), tiny = 1 << TINY_LAYER;
  function visit(part, eye, scale, tooSmall) {
    if (!part.visible) return;
    if (part.isMesh && !part.isInstancedMesh && part.frustumCulled && (part.layers.mask === 1 || part.layers.mask === tiny)) {
      const { geometry, matrixWorld } = part;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const { center, radius } = geometry.boundingSphere;
      const distance = middle.copy(center).applyMatrix4(matrixWorld).distanceTo(eye);
      part.layers.mask = 2 * radius * matrixWorld.getMaxScaleOnAxis() * scale < tooSmall * distance ? tiny : 1;
    }
    for (const child of part.children) visit(child, eye, scale, tooSmall);
  }
  const eye = new THREE.Vector3();
  return {
    cull(camera, width, height, share = TINY) {
      visit(scene, eye.setFromMatrixPosition(camera.matrixWorld), height / 2 / Math.tan(camera.fov * Math.PI / 360) * camera.zoom, share * Math.min(width, height, 730));
    },
    restore() { scene.traverse(part => { if (part.layers.mask === tiny) part.layers.mask = 1; }); }
  };
}
