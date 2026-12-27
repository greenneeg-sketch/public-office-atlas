import { createSurvey } from './street-survey.js?v=survey';

// 배가 다닐 수 있는 물. 섬 밖은 어디든 열려 있고, 섬에는 한강만 지나간다.
// 물 위로 나온 교각·선착장·바위는 섬에 놓인 모형을 훑어 찾으므로 옮겨도 따로 고칠 것이 없다.
const cell = .1, half = 32, size = Math.round(half * 2 / cell);
const underBridge = .24, atSea = .58;   // 이보다 높은 다리 밑은 지나가고, 바다의 선착장 바닥 밑으로는 못 들어간다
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

// scan은 street-ground.js의 createStageScan이 돌려준 것이다.
export function createWaterways({ scan, shore, riverBanks, waterHeight }) {
  let solid = new Uint8Array(size * size);
  const land = new Uint8Array(size * size), water = new Float32Array(size * size);
  const { a, b, c, gather, walk } = scan;

  function onLand(x, z) {
    if (!insideOutline(shore, x, z)) return false;
    if (Math.abs(x) >= 28.9) return false;
    const [near, far] = riverBanks(x);
    return z < near + .06 || z > far - .06;
  }
  // 해안선과 강은 바뀌지 않으므로 처음 한 번만 잰다.
  let measured = false;
  function* measure() {
    for (let row = 0; row < size; row++) { for (let column = 0; column < size; column++) {
      const x = (column + .5) * cell - half, z = (row + .5) * cell - half, at = row * size + column;
      land[at] = onLand(x, z) ? 1 : 0;
      water[at] = land[at] ? 0 : waterHeight(x, z, 0);
    } yield; }
    measured = true;
  }
  const inland = ({ x, z }) => { const at = index(x, z); return at >= 0 && land[at] === 1; };

  const survey = createSurvey(() => { const { parts, mark } = gather(); return { mark, steps: plot(parts) }; });
  function* plot(parts) {
    if (!measured) yield* measure();
    const next = new Uint8Array(size * size);
    yield* walk(parts, ['prop', 'building'], .3, () => {
      const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
      if (low > .27 || high < -.4) return;
      const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (longest < 1 && inland(a) && inland(b) && inland(c)) return;   // 섬 안쪽 물건은 배와 상관없다
      const rows = Math.min(200, Math.max(1, Math.ceil(longest / .07)));
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= rows - i; j++) {
        const u = i / rows, v = j / rows, w = 1 - u - v;
        const x = a.x * w + b.x * u + c.x * v, y = a.y * w + b.y * u + c.y * v, z = a.z * w + b.z * u + c.z * v;
        const at = index(x, z);
        if (at < 0 || next[at] || land[at]) continue;
        const clearance = y - water[at];
        if (clearance > -.03 && clearance < (water[at] < -.1 ? atSea : underBridge)) next[at] = 1;
      }
    });
    solid = next;
  }

  function blocked(x, z) {
    const at = index(x, z);
    return at >= 0 && (solid[at] === 1 || land[at] === 1);
  }
  return { survey, rebuild: survey.finish, blocked };
}
