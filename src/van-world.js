import { createSurvey } from './street-survey.js?v=survey';

// 취재차량이 달리고 뜨고 나는 세계. 건물과 산과 다리만 단단하고, 치면 날아가는 물건(looseOf)은 빼고 잰다.
const cell = .1, half = 32, size = Math.round(half * 2 / cell);
const layer = .125, bottom = -.6, layers = 64;      // 칸마다 높이를 .125씩 나눠 막힌 층을 적는다
const index = (x, z) => {
  const column = Math.floor((x + half) / cell), row = Math.floor((z + half) / cell);
  return column < 0 || row < 0 || column >= size || row >= size ? -1 : row * size + column;
};
const layerAt = y => Math.min(layers - 1, Math.max(0, Math.floor((y - bottom) / layer)));
const bits = (from, to) => from > to ? 0 : (to - from === 31 ? 0xffffffff : ((1 << (to - from + 1)) - 1) << from) >>> 0;

// scan은 createStageScan이 돌려준 것이고, 종류는 land·bank·prop·building·bridge·shore다. bank는 밟고 오르내리기만 하는 강둑이다.
export function createVanWorld({ scan, outline, riverBanks, riverHeight, seaLevel, bridges, deep }) {
  const masks = () => [new Uint32Array(size * size), new Uint32Array(size * size)];
  let bed = new Float32Array(size * size), solid = masks(), span = masks();
  let bedNext, solidNext, spanNext;                  // 재고 있는 새 판. 다 재면 위의 것과 바꾼다
  const inland = new Uint8Array(size * size);        // 1 섬 안, 2 강
  const { a, b, c, gather, walk } = scan;
  let measured = false;

  function* measure() {
    const reach = outline.reduce((far, { x, y }) => Math.max(far, Math.abs(x), Math.abs(y)), 0);
    for (let column = 0; column < size; column++) {
      const x = (column + .5) * cell - half, banks = Math.abs(x) < 29 ? riverBanks(x) : null;
      if (Math.abs(x) > reach && !banks) continue;
      // 이 세로줄이 섬 윤곽선과 만나는 곳들
      const cuts = [];
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length];
        if ((a.x > x) !== (b.x > x)) cuts.push(a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x));
      });
      for (let row = 0; row < size; row++) {
        const z = (row + .5) * cell - half;
        inland[row * size + column] = banks && z > banks[0] && z < banks[1] ? 2 : cuts.filter(cut => cut > z).length % 2;
      }
      yield;
    }
    measured = true;
  }
  // 위에서 내려다본 삼각형 안의 칸에 가장 높은 바닥을 적는다.
  function pave(kind) {
    if (kind === 'prop' && Math.max(a.y, b.y, c.y) > .32) return;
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
        if (u < -.001 || v < -.001 || u + v > 1.001) continue;
        const at = row * size + column, y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        if (kind === 'shore' && inland[at] === 2) continue;   // 해안 모래는 강어귀에서 그리지 않는다
        if (y > bedNext[at]) bedNext[at] = y;
      }
    }
  }
  function build(kind) {
    const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
    if (low > bottom + layer * layers || high < bottom) return;
    const rows = Math.min(160, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .07)));
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= rows - i; j++) {
      const u = i / rows, v = j / rows, w = 1 - u - v;
      const at = index(a.x * w + b.x * u + c.x * v, a.z * w + b.z * u + c.z * v);
      if (at < 0) continue;
      const y = a.y * w + b.y * u + c.y * v, deep = layerAt(y);
      (kind === 'bridge' && y > .3 ? spanNext : solidNext)[deep >> 5][at] |= 1 << (deep & 31);
    }
  }

  const bridgeAt = (x, z) => bridges.find(bridge => bridge.hitAt === null && Math.abs(x - bridge.x) <= bridge.width / 2 + .04
    && z >= bridge.northLanding.y && z <= bridge.southLanding.y);
  function floorAt(x, z) {
    const column = (x + half) / cell - .5, row = (z + half) / cell - .5;
    const c0 = Math.floor(column), r0 = Math.floor(row);
    if (c0 < 0 || r0 < 0 || c0 >= size - 1 || r0 >= size - 1) return -9;
    const fx = column - c0, fz = row - r0, at = r0 * size + c0;
    return (bed[at] * (1 - fx) + bed[at + 1] * fx) * (1 - fz) + (bed[at + size] * (1 - fx) + bed[at + size + 1] * fx) * fz;
  }
  function* plot(parts) {
    if (!measured) yield* measure();
    bedNext = new Float32Array(size * size); solidNext = masks(); spanNext = masks();
    for (let i = 0; i < bedNext.length; i++) bedNext[i] = inland[i] === 1 ? -.02 : -1;
    yield* walk(parts, ['land', 'bank', 'prop', 'shore', 'building', 'bridge'], bottom + layer * layers, kind => {
      if (kind !== 'building' && kind !== 'bridge') pave(kind);
      if (kind === 'prop' || kind === 'building' || kind === 'bridge') build(kind);
    });
    [bed, solid, span] = [bedNext, solidNext, spanNext];
  }
  const survey = createSurvey(() => { const { parts, mark } = gather(); return { mark, steps: plot(parts) }; });
  return {
    deep,
    survey, rebuild: survey.finish,
    // y는 차의 높이다. 다리 위에 있는지 밑에 있는지 가린다.
    surface(x, z, y) {
      const at = index(x, z), where = at < 0 ? 0 : inland[at];
      let ground = floorAt(x, z);
      const bridge = bridgeAt(x, z), deck = bridge?.walkHeightAt(z);
      if (bridge && y > deck - .4) ground = Math.max(ground, deck);
      return { ground, water: where === 1 ? -Infinity : where === 2 ? Math.max(seaLevel, riverHeight(x)) : seaLevel };
    },
    hits(x, z, low, high) {
      const at = index(x, z);
      if (at < 0 || high < bottom || low > bottom + layer * layers) return false;
      // 다리에 오르는 차 앞의 비탈 노면은 벽이 아니다. 난간 안쪽에서는 노면보다 조금 위부터 잰다
      const bridge = bridgeAt(x, z), deck = bridge && Math.abs(x - bridge.x) < bridge.width / 2 - .1 ? bridge.walkHeightAt(z) : Infinity;
      const from = layerAt(low > deck - .15 ? Math.max(low, deck + .22) : low), to = layerAt(high);
      // 물에 떠 있으면 다리 상판 밑으로 지나간다. 교각만 막는다.
      const under = low < .16;
      for (const part of [0, 1]) {
        const mask = bits(Math.max(from, part * 32) - part * 32, Math.min(to, part * 32 + 31) - part * 32);
        if (solid[part][at] & mask || !under && span[part][at] & mask) return true;
      }
      return false;
    }
  };
}
