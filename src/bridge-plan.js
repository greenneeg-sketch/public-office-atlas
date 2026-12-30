// 섬과 섬을 잇는 다리 넷의 길과 땅. 화면과 떼어 두어 따로 시험한다.
// 본섬 → 세종 → 서울 → 과천 → 본섬으로 한 바퀴가 이어진다. 모형은 scripts/blender/sea_bridges.py가 같은 길을 따라 만든다.
// 길을 고치면 `node scripts/bridge-layout.js`로 배치표를 다시 쓰고 모형도 다시 만든다.
import { isles, toStageAt } from './gov-plan.js?v=wide';

// ends는 다리가 닿는 길 위의 자리와 바다 쪽 방향, high는 가운데 노면 높이, body는 곧게 뻗은 본 다리의 반길이,
// piers는 본 다리의 큰 기둥 [길 방향 자리, 옆 자리, 옆 반너비, 길 방향 반너비, 꼭대기]이다. 옆 자리는 양쪽에 하나씩 선다.
const on = (id, at, out) => { const { x, z } = toStageAt(isles.find(isle => isle.id === id), at); return { isle: id, at: [x, z], out }; };
export const seaBridges = [
  { id: 'gwangan', name: '광안대교', city: '대한민국 부산', note: '바다 위 현수교', color: '#e8ecee',
    ends: [{ isle: 'main', at: [-22.6, 9.6], out: [-1, 0] }, on('sejong', [17.027, 38.245], [.435, .901])],
    high: 3.6, body: 36, piers: [[-20, 1.5, .24, .34, 11.4], [20, 1.5, .24, .34, 11.4], [-29.4, .7, .72, 1.2, 3.1], [29.4, .7, .72, 1.2, 3.1]] },
  { id: 'golden', name: '금문교', city: '미국 샌프란시스코', note: '주황빛 현수교', color: '#c5432b',
    ends: [on('sejong', [40.013, -13.001], [.846, -.533]), on('seoul', [-13.882, 8.015], [-.873, .487])],
    high: 3.4, body: 22.5, piers: [[-14, 1.46, .26, .36, 12.6], [14, 1.46, .26, .36, 12.6], [-22, .7, .72, .5, 1.4], [22, .7, .72, .5, 1.4]] },
  { id: 'tower', name: '타워브리지', city: '영국 런던', note: '탑 사이가 열리는 도개교', color: '#4f93bd',
    ends: [on('seoul', [11.023, 16.974], [.982, .187]), on('gwacheon', [-30.935, -13.773], [-.856, -.518])],
    high: 3.3, body: 19, piers: [[-5.6, 1.92, .72, 1.3, 9.2], [5.6, 1.92, .72, 1.3, 9.2], [-5.6, .6, .62, 1.3, 2.7], [5.6, .6, .62, 1.3, 2.7], [-18, 1.7, .42, .55, 6.4], [18, 1.7, .42, .55, 6.4], [-18, .65, .66, .55, 1.9], [18, .65, .66, .55, 1.9]] },
  { id: 'harbour', name: '하버브리지', city: '오스트레일리아 시드니', note: '강철 아치교', color: '#77838a',
    ends: [on('gwacheon', [-13.908, 31.238], [-.203, .979]), { isle: 'main', at: [23, 9.6], out: [1, 0] }],
    high: 3.6, body: 26, piers: [[-23.6, 2.1, .78, 1.05, 7.6], [23.6, 2.1, .78, 1.05, 7.6], [-23.6, .7, .72, 1.05, 3.1], [23.6, .7, .72, 1.05, 3.1]] }
];
export const deckHalf = 1.1, railAt = 1.03;       // 상판의 반너비와 난간 자리
export const lead = 2.2;                          // 섬 길에서 갈라져 나와 상판이 시작되는 데까지의 평평한 어귀
// 본섬 남쪽: 대법원 앞길의 양 끝에서 다리 어귀까지 이어지는 길의 가운데 선. scripts/blender/ground.py가 같은 길을 깐다
export const roadHalf = .86;
export const coastRoads = [
  [[-5.4, 9.6], [-6.9, 9.8], [-10.6, 11.05], [-14.5, 10.6], [-18.6, 9.75], [-22.6, 9.6], [-24.8, 9.6]],
  [[8.9, 9.6], [10.6, 9.75], [14, 10.45], [18.2, 10], [23, 9.6], [25.2, 9.6]]
].map(smooth);
function smooth(knots) {
  const out = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const [p, a, b, q] = [knots[i - 1] ?? knots[i], knots[i], knots[i + 1], knots[i + 2] ?? knots[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3);
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map(j => a[j] + .5 * t * (b[j] - p[j] + t * (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j] + t * (3 * (a[j] - b[j]) + q[j] - p[j]))))); }
  }
  return [...out, knots.at(-1)];
}
export const offCoastRoad = (x, z, room) => coastRoads.every(line => line.every(([a, b]) => Math.hypot(a - x, b - z) > roadHalf + room));
const thick = .42, grade = .24, foot = 2, crest = 8, low = .05, stride = .5;
const hull = 1.5;                                 // 거북선의 물 위 높이
const lane = 7.5;                                 // 이어지는 다리의 기둥 간격

// 끝에서 s만큼 온 자리의 높이: 완만히 오르기 시작해 고른 비탈로 오르다 천천히 평평해진다
export function rise(s, high) {
  s -= lead;
  const even = (high - low) / grade - (foot + crest) / 2, top = foot + even + crest;
  if (s <= 0) return low;
  if (s >= top) return high;
  if (s < foot) return low + grade * s * s / foot / 2;
  if (s < foot + even) return low + grade * (s - foot / 2);
  return high - grade * (top - s) ** 2 / crest / 2;
}

function route(bridge) {
  const [a, b] = bridge.ends, reach = 9, from = a.at.map((v, i) => v + a.out[i] * reach), to = b.at.map((v, i) => v + b.out[i] * reach);
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), axis = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], tip = sign => middle.map((v, i) => v + axis[i] * bridge.body * sign);
  // 뭍에서 본 다리까지는 매끈하게 휜 길
  const curve = (p, out, q, way) => {
    const pull = Math.hypot(q[0] - p[0], q[1] - p[1]) * .42, c = p.map((v, i) => v + out[i] * pull), d = q.map((v, i) => v + way[i] * pull);
    return Array.from({ length: 80 }, (_, i) => { const t = i / 80, k = 1 - t; return p.map((v, j) => k ** 3 * v + 3 * k * k * t * c[j] + 3 * k * t * t * d[j] + t ** 3 * q[j]); });
  };
  const back = axis.map(v => -v), rough = [...curve(a.at, a.out, tip(-1), back), ...Array.from({ length: 80 }, (_, i) => tip(-1).map((v, j) => v + (tip(1)[j] - v) * i / 80)), ...curve(b.at, b.out, tip(1), axis).reverse()];
  rough.splice(160, 0, tip(1)); rough.push(b.at.slice());
  // 고른 간격으로 다시 나눈다
  const along = [0];
  for (let i = 1; i < rough.length; i++) along.push(along[i - 1] + Math.hypot(rough[i][0] - rough[i - 1][0], rough[i][1] - rough[i - 1][1]));
  const length = along.at(-1), n = Math.round(length / stride), points = [];
  for (let i = 0, k = 0; i <= n; i++) {
    const s = length * i / n;
    while (k < rough.length - 2 && along[k + 1] < s) k++;
    const t = (s - along[k]) / (along[k + 1] - along[k] || 1), [x, z] = rough[k].map((v, j) => v + (rough[k + 1][j] - v) * t);
    points.push({ s, x, z, y: rise(Math.min(s, length - s), bridge.high) });
  }
  points.forEach((point, i) => {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(n, i + 1)], far = Math.hypot(q.x - p.x, q.z - p.z);
    point.tx = (q.x - p.x) / far; point.tz = (q.z - p.z) / far;
  });
  return { points, length, middle, axis, centre: along[80] + bridge.body };
}

const roads = seaBridges.map(bridge => {
  const { points, length, middle, axis, centre } = route(bridge), put = (t, across) => [middle[0] + axis[0] * t - axis[1] * across, middle[1] + axis[1] * t + axis[0] * across];
  const blocks = bridge.piers.flatMap(([t, across, wide, deep, top]) => [-1, 1].map(side => { const [x, z] = put(t, across * side); return { x, z, tx: axis[0], tz: axis[1], wide, deep, top }; }));
  // 이어지는 다리를 받치는 기둥. 뭍 위의 낮은 자리에는 세우지 않는다
  const props = [];
  for (const [from, to] of [[0, centre - bridge.body], [centre + bridge.body, length]]) {
    const n = Math.max(1, Math.round((to - from) / lane));
    for (let i = 0; i <= n; i++) {
      const at = points[Math.round((from + (to - from) * i / n) / length * (points.length - 1))];
      if (at.y < 1.3 || bridge.piers.some(([t]) => Math.abs(Math.abs(at.s - centre) - Math.abs(t)) < 2)) continue;      // 큰 기둥 바로 옆에도 세우지 않는다
      props.push({ s: at.s, top: at.y - thick });
      blocks.push({ x: at.x, z: at.z, tx: at.tx, tz: at.tz, wide: .78, deep: .2, top: at.y - thick });
    }
  }
  // 가까운 마디를 빨리 찾는 칸
  const grid = new Map(), room = 3;
  points.forEach(({ x, z }, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const key = `${Math.floor(x / room) + a},${Math.floor(z / room) + b}`; (grid.get(key) ?? grid.set(key, []).get(key)).push(i); } });
  const xs = points.map(p => p.x), zs = points.map(p => p.z);
  return { ...bridge, points, length, middle, axis, centre, blocks, props, grid, room, bounds: [Math.min(...xs) - 4, Math.max(...xs) + 4, Math.min(...zs) - 4, Math.max(...zs) + 4] };
});
export const seaRoads = roads;

// 이 자리의 다리: 길을 따라 온 거리 s, 가운데에서 옆으로 벗어난 만큼 across, 노면 높이 y
export function bridgeAt(x, z, wide = deckHalf) {
  for (const road of roads) {
    const [x0, x1, z0, z1] = road.bounds;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const near = road.grid.get(`${Math.floor(x / road.room)},${Math.floor(z / road.room)}`);
    if (!near) continue;
    let best = -1, least = Infinity;
    for (const i of near) { const p = road.points[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < least) { least = d; best = i; } }
    const p = road.points[best], along = (x - p.x) * p.tx + (z - p.z) * p.tz, across = (z - p.z) * p.tx - (x - p.x) * p.tz, s = p.s + along;
    if (Math.abs(across) > wide || s < 0 || s > road.length) continue;
    return { road, s, across, y: rise(Math.min(s, road.length - s), road.high), tx: p.tx, tz: p.tz };
  }
  return null;
}
export const atPoint = (road, s) => road.points[Math.min(road.points.length - 1, Math.max(0, Math.round(s / road.length * (road.points.length - 1))))];
// 다리가 놓인 자리의 나무와 가로등은 심지 않는다. 섬 안쪽 좌표 [u, w, …]의 목록을 거른다
export const offBridge = (isle, list) => list.filter(([u, w]) => { const { x, z } = toStageAt(isle, [u, w]); return !bridgeAt(x, z, deckHalf + .75); });

const inBlock = ({ x: cx, z: cz, tx, tz, wide, deep }, x, z, more = 0) => Math.abs((x - cx) * tx + (z - cz) * tz) < deep + more && Math.abs((z - cz) * tx - (x - cx) * tz) < wide + more;
const blockAt = (x, z, more = 0) => {
  for (const { bounds: [x0, x1, z0, z1], blocks } of roads) if (x > x0 && x < x1 && z > z0 && z < z1) for (const block of blocks) if (inBlock(block, x, z, more)) return block;
  return null;
};
const railed = ({ road, s }) => s > lead + 2.4 && s < road.length - lead - 2.4;
const rests = (deck, y) => y > deck.y - .45;

// 섬들의 땅 위에 다리를 얹는다. body.y는 지금 걷는 사람(또는 몰고 있는 차)의 높이다.
export function addBridges(ground, world, deep, body) {
  const { heightAt, blocked } = ground, { surface, hits } = world, { gap } = deep;
  ground.heightAt = (x, z) => { const deck = bridgeAt(x, z), base = heightAt(x, z); return deck && rests(deck, body.y) ? Math.max(deck.y, base) : base; };
  ground.blocked = (x, z) => {
    const deck = bridgeAt(x, z, deckHalf + .1);
    if (deck && rests(deck, body.y)) return Math.abs(deck.across) > railAt - .06 && (railed(deck) || blocked(x, z));
    if (deck && deck.y - thick < body.y + .85) return true;              // 비탈 밑의 낮은 틈
    return Boolean(blockAt(x, z)) || blocked(x, z);
  };
  world.surface = (x, z, y) => {
    const base = surface(x, z, y), deck = bridgeAt(x, z);
    return deck && rests(deck, y) ? { ground: Math.max(deck.y, base.ground), water: -Infinity } : base;
  };
  world.hits = (x, z, low, high) => {
    const deck = bridgeAt(x, z, deckHalf + .1);
    if (deck && low < deck.y - .3 && (high > deck.y - thick || deck.y < 1.3)) return true;
    if (deck && railed(deck) && Math.abs(deck.across) > railAt - .06 && low < deck.y + .36 && high > deck.y - .3) return true;
    const block = blockAt(x, z);
    if (block && low < block.top) return true;
    return !(deck && low > deck.y - .3 && deck.y > .12) && hits(x, z, low, high);      // 다리 위에서는 밑에 깔린 바위에 걸리지 않는다
  };
  // 물속의 기둥까지 남은 거리
  deep.gap = (x, y, z) => {
    let least = gap(x, y, z);
    for (const { bounds: [x0, x1, z0, z1], blocks } of roads) {
      if (x < x0 - 6 || x > x1 + 6 || z < z0 - 6 || z > z1 + 6) continue;
      for (const { x: cx, z: cz, tx, tz, wide, deep: thickness, top } of blocks) {
        const a = Math.abs((x - cx) * tx + (z - cz) * tz) - thickness, b = Math.abs((z - cz) * tx - (x - cx) * tz) - wide, c = y - top;
        if (Math.max(a, b, c) > least) continue;
        least = Math.min(least, Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0));
      }
    }
    return least;
  };
}
// 배는 상판이 높은 데로만 지나가고 기둥에 막힌다
export function pierBridges(water, seaLevel) {
  const { blocked } = water;
  water.blocked = (x, z) => { const deck = bridgeAt(x, z); return Boolean(deck && deck.y - thick < seaLevel + hull || blockAt(x, z, .06)) || blocked(x, z); };
}
