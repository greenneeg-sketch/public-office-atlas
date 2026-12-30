// 정부청사 섬 셋의 자리와 땅. 화면과 떼어 두어 따로 시험한다.
// 안쪽 좌표(u, w)는 배치표(assets/<id>-plan.json)와 같다: u는 동쪽, w는 남쪽, 한 칸 약 14m. 사람·차·현관은 다른 섬과 같은 크기다.
// reach는 이 섬의 땅으로 치는 둘레, whole은 섬 전체 그림자의 반너비, view는 다가갈 때 바라보는 방향과 거리다.
export const isles = [
  { id: 'sejong', name: '정부세종청사', short: '세종', at: { x: -108, z: -150 }, reach: 67, tag: 8, whole: 63, view: { from: [.12, 1.1, 1], far: 80, tall: 108 } },
  { id: 'gwacheon', name: '정부과천청사', short: '과천', at: { x: 118, z: -160 }, reach: 46, tag: 10.5, whole: 42, view: { from: [.75, .95, 1], far: 57, tall: 78 } },
  { id: 'seoul', name: '정부서울청사', short: '서울', at: { x: 8, z: -218 }, reach: 35, tag: 9, whole: 32, view: { from: [1, .72, .62], far: 45, tall: 62 } }
];
export const nearIsle = ({ at, reach }, x, z, more = 0) => Math.hypot(x - at.x, z - at.z) < reach + more;
export const isleAt = (x, z, more = 0) => isles.find(isle => nearIsle(isle, x, z, more)) ?? null;
export const toStageAt = ({ at }, [u, w]) => ({ x: at.x + u, z: at.z + w });

const cell = .1;
const step = .35;                       // 이만큼까지는 같은 바닥으로 이어진다
export const deckDepth = .36;            // 구름다리 상판의 두께
const block = 1, span = 2, stair = 3, shut = 4;       // 밑이 막힌 지붕, 밑이 뚫린 다리, 계단, 오를 수 없는 건물
// 해안선에 대한 비율과 땅의 높이. scripts/blender/gov.py의 해변·바위와 같다.
const slope = [[1, 0], [1.012, -.05], [1.04, -.2], [1.075, -.5], [1.10, -.9], [1.22, -4], [1.42, -10], [1.72, -21]];

const toSegment = (u, w, [au, aw], [bu, bw]) => {
  const du = bu - au, dw = bw - aw, t = Math.min(1, Math.max(0, ((u - au) * du + (w - aw) * dw) / (du * du + dw * dw || 1)));
  return Math.hypot(u - au - t * du, w - aw - t * dw);
};
const edgeOf = (poly, u, w) => poly.reduce((near, a, i) => Math.min(near, toSegment(u, w, a, poly[(i + 1) % poly.length])), Infinity);
export function createIsleGround(plan) {
  const half = plan.half ?? 48, size = Math.round(half * 2 / cell), flat = plan.flat ?? ['gym', 'center', '16', '17', 'smes'];
  const index = (u, w) => {
    const column = Math.floor((u + half) / cell), row = Math.floor((w + half) / cell);
    return column < 0 || row < 0 || column >= size || row >= size ? -1 : row * size + column;
  };
  // 도형 안의 칸마다 부른다
  function fill(poly, each) {
    const rows = poly.map(p => p[1]), first = Math.max(0, Math.floor((Math.min(...rows) + half) / cell)), last = Math.min(size - 1, Math.ceil((Math.max(...rows) + half) / cell));
    for (let row = first; row <= last; row++) {
      const w = (row + .5) * cell - half, cuts = [];
      poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if ((a[1] > w) !== (b[1] > w)) cuts.push(a[0] + (b[0] - a[0]) * (w - a[1]) / (b[1] - a[1])); });
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        for (let column = Math.max(0, Math.ceil((cuts[i] + half) / cell - .5)), end = Math.min(size - 1, Math.floor((cuts[i + 1] + half) / cell - .5)); column <= end; column++) each(row * size + column, (column + .5) * cell - half, w);
      }
    }
  }
  // 도형을 reach만큼 넓혀 채운다. 다리와 지붕이 맞닿는 자리에 틈이 남지 않게 한다.
  function fillWide(poly, reach, each) {
    fill(poly, each);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(long / .05));
      for (let k = 0; k <= n; k++) for (let du = -reach; du <= reach + 1e-6; du += .05) for (let dw = -reach; dw <= reach + 1e-6; dw += .05) {
        const u = a[0] + (b[0] - a[0]) * k / n + du, w = a[1] + (b[1] - a[1]) * k / n + dw, at = index(u, w);
        if (at >= 0) each(at, u, w);
      }
    });
  }
  const high = new Float32Array(size * size), kind = new Uint8Array(size * size), base = new Uint8Array(size * size), top = new Float32Array(size * size), under = new Float32Array(size * size);     // under는 지붕 밑으로 지나갈 수 있는 높이
  const { shore, pier, hill } = plan;
  const solid = (poly, height) => fill(poly, at => { kind[at] = shut; high[at] = height; });
  for (const { id, height, poly } of plan.buildings) fill(poly, at => { if (height > high[at]) { high[at] = id === 'gym' ? height * .8 : height; kind[at] = id === 'gym' ? shut : block; } });
  // 이웃한 청사 사이의 좁은 틈은 이어진 지붕으로 본다
  const roofs = plan.buildings.filter(({ id }) => !flat.includes(id));
  for (const { height, poly } of roofs) fillWide(poly, .1, at => { if (!kind[at]) { kind[at] = 9; high[at] = height; } });
  for (let at = 0; at < kind.length; at++) if (kind[at] === 9) {                 // 다른 지붕과 맞닿지 않은 덧칠은 지운다
    const around = [at - 2, at + 2, at - size * 2, at + size * 2].map(i => kind[i]).filter(v => v === block).length;
    if (around > 1) kind[at] = 8; else kind[at] = 7;
  }
  for (let at = 0; at < kind.length; at++) if (kind[at] === 8) kind[at] = block; else if (kind[at] === 7) kind[at] = high[at] = 0;
  if (plan.library) {
    const [p0, p1, , p3] = plan.library, open = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) ? [p0, p1] : [p0, p3];
    fill(plan.library, (at, u, w) => {
      const [a, b] = open, du = b[0] - a[0], dw = b[1] - a[1], t = ((u - a[0]) * du + (w - a[1]) * dw) / (du * du + dw * dw);
      high[at] = .75 + 1.15 * Math.abs(2 * Math.min(1, Math.max(0, t)) - 1) ** 1.6; kind[at] = shut;
    });
  }
  for (const { poly, from, to, y0, y1 } of plan.bridges) {
    const du = to[0] - from[0], dw = to[1] - from[1], long = du * du + dw * dw;
    fillWide(poly, .1, (at, u, w) => { if (kind[at] !== block) { kind[at] = span; high[at] = y0 + (y1 - y0) * Math.min(1, Math.max(0, ((u - from[0]) * du + (w - from[1]) * dw) / long)); under[at] = high[at] - deckDepth; } });
  }
  for (const { at: [u0, w0], out: [ou, ow], long, half: wide, height, landing } of plan.stairs) {
    const corner = (a, d) => [u0 + ow * a + ou * d, w0 - ou * a + ow * d];
    fill([corner(-wide, -.1), corner(wide, -.1), corner(wide, long), corner(-wide, long)], (at, u, w) => {
      if (kind[at] === block) return;
      const d = (u - u0) * ou + (w - w0) * ow;
      kind[at] = stair; high[at] = height * Math.min(1, Math.max(0, (long - d) / (long - landing)));
    });
  }
  // 광화문: 무지개문 밑은 지나가고 나머지는 막힌다
  const box = ([u, w], wide, deep) => [[u - wide, w - deep], [u + wide, w - deep], [u + wide, w + deep], [u - wide, w + deep]];
  if (plan.gate) {
    const { at: middle, half: wide, deep, top: roof, arch, arches, wall: [[from], [to]], wallHeight } = plan.gate, [u0, w0] = middle;
    solid(box([(from + u0 - wide) / 2, w0], (u0 - wide - from) / 2, .12), wallHeight); solid(box([(to + u0 + wide) / 2, w0], (to - u0 - wide) / 2, .12), wallHeight);
    solid(box(middle, wide + .04, deep + .04), roof);
    for (const [shift, open] of arches) fill(box([u0 + shift, w0], open, deep + .1), at => { kind[at] = span; high[at] = roof; under[at] = arch; });
  }
  if (plan.statue) solid(box(plan.statue.at, plan.statue.half + .14, plan.statue.half + .14), plan.statue.height);
  for (const at of plan.guards ?? []) solid(box(at, .28, .38), .95);
  // 장군상, 세워 둔 차, 바위, 난간처럼 배치표에 자리와 높이만 적힌 것들
  for (const { poly, height } of plan.blocks ?? []) solid(poly, height);
  // 뒷산의 높이. 블렌더와 같은 표를 읽는다
  function rise(u, w) {
    if (!hill) return 0;
    const c = (u - hill.x0) / hill.step, r = (w - hill.z0) / hill.step, i = Math.floor(c), j = Math.floor(r);
    if (i < 0 || j < 0 || i >= hill.cols - 1 || j >= hill.rows - 1) return 0;
    const a = c - i, b = r - j, h = (m, n) => hill.h[n * hill.cols + m];
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
  }
  for (const [u, w, size, y = 0] of [...plan.trees.map(([u, w, size, , y]) => [u, w, size, y]), ...plan.lamps.map(([u, w]) => [u, w, 0])]) {
    const at = index(u, w);
    if (at >= 0 && !kind[at]) { top[at] = y + size * 1.1; base[at] = 9; }
  }
  for (let at = 0; at < high.length; at++) top[at] = Math.max(top[at], high[at]);
  const trunks = new Set(); for (let at = 0; at < base.length; at++) if (base[at] === 9) { trunks.add(at); base[at] = 0; }

  const reachAt = shore.map(([u, w]) => Math.hypot(u, w)), turn = shore.map(([u, w]) => Math.atan2(w, u)), start = turn[0];
  // 해안선까지의 거리에 대한 비율. 1보다 크면 섬 밖이다.
  function ratio(u, w) {
    const n = shore.length, at = ((Math.atan2(w, u) - start) / (Math.PI * 2) % 1 + 1) % 1 * n, i = Math.floor(at) % n, t = at - Math.floor(at);
    return Math.hypot(u, w) / (reachAt[i] * (1 - t) + reachAt[(i + 1) % n] * t);
  }
  function land(k) {
    if (k <= 1) return 0;
    const i = slope.findIndex(([far]) => far >= k);
    if (i < 0) return slope.at(-1)[1];
    const [a, low] = slope[i - 1], [b, next] = slope[i];
    return low + (next - low) * (k - a) / (b - a);
  }
  const onPier = (u, w, more = 0) => {
    const du = u - pier.at[0], dw = w - pier.at[1], along = du * pier.out[0] + dw * pier.out[1], across = Math.abs(du * pier.out[1] - dw * pier.out[0]);
    return along > -1.6 && along < pier.long + more && across < (along > pier.head.from ? pier.head.half : pier.half) + more;
  };
  const bottom = (u, w) => {
    if (onPier(u, w)) return pier.height;
    const k = ratio(u, w);
    return k > 1 ? land(k) : rise(u, w);
  };
  // 높이가 y인 몸이 이 자리에서 딛는 바닥
  function floorAt(u, w, y) {
    const at = index(u, w);
    return at >= 0 && kind[at] && y > high[at] - step ? high[at] : bottom(u, w);
  }
  return {
    ratio, land, rise, onPier, floorAt, kindAt: (u, w) => kind[index(u, w)] ?? 0, trunks,
    trunk(u, w, stands) { const at = index(u, w); if (at >= 0 && !kind[at]) { if (stands) trunks.add(at); else trunks.delete(at); } },
    topAt(u, w) { const at = index(u, w); return at < 0 ? 0 : Math.max(top[at], rise(u, w)); },
    // 걷는 사람: 벽, 나무 밑동, 난간 밖, 바다를 막는다
    blocked(u, w, y) {
      const at = index(u, w), k = at < 0 ? 0 : kind[at];
      if (k === shut && y < high[at] + .5) return true;
      if (k && y <= high[at] - step && (k !== span || y > under[at] - .85)) return true;
      if (trunks.has(at) && y < rise(u, w) + .6) return true;
      const floor = floorAt(u, w, y);
      return floor < y - .45 || floor < -.22;
    },
    hits(u, w, low, up) {
      const at = index(u, w), k = at < 0 ? 0 : kind[at];
      return Boolean(k) && low < high[at] - .02 && (k !== span || up > under[at]);
    },
    surface(u, w, y, seaLevel) {
      const at = index(u, w);
      if (at >= 0 && kind[at] && y > high[at] - .45) return { ground: high[at], water: -Infinity };
      if (onPier(u, w) && y > pier.height - .4) return { ground: pier.height, water: -Infinity };
      const k = ratio(u, w);
      return { ground: k > 1 ? land(k) : rise(u, w), water: k < 1.005 ? -Infinity : seaLevel };
    },
    // 물속의 바위까지 대략 남은 거리
    gap(u, y, w) {
      const k = ratio(u, w), far = Math.hypot(u, w) / k, i = Math.max(1, slope.findIndex(([, low]) => low <= y)), [a, low] = slope[i - 1], [b, next] = slope[i];
      return (k - (a + (b - a) * Math.min(1, Math.max(0, (y - low) / (next - low))))) * far * .8;
    }
  };
}

// 본섬과 하늘섬의 땅 위에 청사 섬들을 얹는다. groundOf(isle)은 배치표를 아직 못 받았으면 null이고, body.y는 지금 걷는 사람의 높이다.
export function addIsles(ground, world, deep, body, groundOf) {
  const { heightAt, blocked, topAt } = ground, { surface, hits } = world, { gap } = deep;
  // 이 자리가 청사 섬이면 그 섬의 땅에 묻고, 아니면 원래 땅에 묻는다
  const ask = (x, z, inside, outside) => {
    const isle = isleAt(x, z), found = isle && groundOf(isle);
    return found ? inside(found, x - isle.at.x, z - isle.at.z) : outside();
  };
  ground.heightAt = (x, z) => ask(x, z, (isle, u, w) => isle.floorAt(u, w, body.y), () => heightAt(x, z));
  ground.blocked = (x, z) => ask(x, z, (isle, u, w) => isle.blocked(u, w, body.y), () => blocked(x, z));
  ground.topAt = (x, z) => ask(x, z, (isle, u, w) => isle.topAt(u, w), () => topAt(x, z));
  world.surface = (x, z, y) => ask(x, z, (isle, u, w) => isle.surface(u, w, y, deep.seaLevel), () => surface(x, z, y));
  world.hits = (x, z, low, high) => ask(x, z, (isle, u, w) => isle.hits(u, w, low, high), () => hits(x, z, low, high));
  deep.gap = (x, y, z) => isles.reduce((least, isle) => {
    const found = nearIsle(isle, x, z, isle.reach * .7) ? groundOf(isle) : null;
    return found ? Math.min(least, found.gap(x - isle.at.x, y, z - isle.at.z)) : least;
  }, gap(x, y, z));
}
// 배는 해변과 선착장에 막힌다
export function harborIsles(water, groundOf) {
  const { blocked } = water;
  water.blocked = (x, z) => {
    const isle = isleAt(x, z), found = isle && groundOf(isle);
    if (!found) return blocked(x, z);
    const u = x - isle.at.x, w = z - isle.at.z;
    return found.ratio(u, w) < 1.055 || found.onPier(u, w, .08);
  };
}
