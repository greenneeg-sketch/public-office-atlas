// 차에 치인 나무·가로등·벤치가 날아가고 구르고 눕는 계산. 화면과 떼어 두어 따로 시험한다.
// 물건은 상자로 보고, x·y·z는 상자 가운데, q는 처음 놓인 자세에서 돌아간 정도(사원수)다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = t => t * t * (3 - 2 * t);

// reach는 받침이나 줄기의 굵기. 적지 않으면 상자 크기로 잰다. smash는 세게 받으면 산산조각 나는 것.
export const looseKinds = {
  tree: { mass: 1, reach: .13 }, lamp: { mass: .7, reach: .1 }, signal: { mass: .7, reach: .12 }, post: { mass: .4, reach: .08 },
  bench: { mass: .5 }, bollard: { mass: .15 }, car: { mass: 2.6 }, shelter: { mass: 1.8 },
  planter: { mass: .4, smash: true }, snowman: { mass: .4, smash: true }, hedge: { mass: .9, smash: true, rooted: true }
};
const climbable = .56, gentle = 2.7;   // 이보다 낮은 것은 천천히 가면 밟고 넘는다

// line은 울타리처럼 긴 것의 가운데에서 끝까지 [x, z]. rooted는 날아가지 않고 부서지기만 한다.
export function createLoose({ kind, x, y, z, half, id, line = null }) {
  const { mass = .5, reach, smash = false, rooted = false } = looseKinds[kind] ?? {};
  return { id, kind, mass, smash, rooted, line, reach: reach ?? Math.sqrt(half[0] * half[2]), half, home: [x, y, z], x, y, z, q: [0, 0, 0, 1],
    vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, awake: false, broken: false, moved: false, under: false, still: 0 };
}
export function resetLoose(item) {
  [item.x, item.y, item.z] = item.home;
  Object.assign(item, { q: [0, 0, 0, 1], vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, awake: false, broken: false, moved: false, under: false, still: 0 });
}
// 돌아간 상자의 세 축이 위아래로 얼마나 향하는지
function upward([x, y, z, w]) { return [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)]; }
const axis = ([x, y, z, w], i) => i === 0 ? [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)]
  : i === 1 ? [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)] : [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
export const reachUp = ({ q, half }) => upward(q).reduce((sum, up, i) => sum + Math.abs(up) * half[i], 0);

function spin(item, dt) {
  const { q, wx, wy, wz } = item, [x, y, z, w] = q, h = dt / 2;
  const next = [x + h * (wx * w + wy * z - wz * y), y + h * (wy * w + wz * x - wx * z), z + h * (wz * w + wx * y - wy * x), w - h * (wx * x + wy * y + wz * z)];
  const length = Math.hypot(...next);
  item.q = next.map(value => value / length);
}

// 차가 물건에 닿았으면 치거나(사건을 돌려준다) 밟고 넘게 한다. random은 시험할 때 고정한다.
export function strike(van, items, random = Math.random) {
  const events = [], sin = Math.sin(van.yaw), cos = Math.cos(van.yaw), pace = Math.abs(van.speed);
  for (const item of items) {
    if (item.broken) continue;
    let dx = item.x - van.x, dz = item.z - van.z;
    if (item.line) {
      const [lx, lz] = item.line, t = clamp(-(dx * lx + dz * lz) / (lx * lx + lz * lz), -1, 1);
      dx += lx * t; dz += lz * t;
    }
    if (Math.abs(dx) > 2.2 || Math.abs(dz) > 2.2) { item.under = false; continue; }
    const across = dx * cos - dz * sin, along = dx * sin + dz * cos, high = reachUp(item), top = item.y + high;
    const lying = item.moved && high < item.half[1] * .7;
    const wide = lying ? Math.min(.3, item.half[1] * .4) : item.reach;
    // 날개를 편 동안에는 날개 끝까지 친다.
    const span = .33 + (van.wings > .6 && van.y + .3 > item.y - high && van.y + .3 < top ? .62 : 0);
    const inside = Math.abs(across) < span + wide && along < .66 + wide && along > -.79 - wide
      && van.y < top - .02 && van.y + .7 > item.y - high;
    if (!inside) { item.under = false; continue; }
    if (item.under) continue;
    if (van.mode === 'land' && pace < gentle && top - van.y < climbable && Math.abs(across) < .33 + wide) { item.under = true; continue; }
    if (item.awake && Math.hypot(item.vx, item.vz) > pace * .8) continue;   // 이미 튕겨 나가는 중
    const way = Math.sign(van.speed) || Math.sign(along) || 1, side = Math.abs(across) < .05 ? (random() < .5 ? -1 : 1) : Math.sign(across);
    const push = Math.max(pace, 1.1) / (.75 + item.mass * .42), out = side * (.5 + push * .28) * (.7 + random() * .6), on = way * push * (1.02 + random() * .22);
    item.vx = sin * on + cos * out;
    item.vz = cos * on - sin * out;
    item.vy = (.7 + push * .36) * (.8 + random() * .4) / Math.sqrt(.6 + item.mass * .5);
    const tumble = way * clamp(push / (item.half[1] * 1.7), 1.2, 9) * (.8 + random() * .4);
    item.wx = cos * tumble; item.wz = -sin * tumble - side * tumble * .25; item.wy = side * random() * 3;
    item.awake = item.moved = true; item.still = 0;
    const power = Math.min(1, pace / 9);
    van.speed *= 1 - Math.min(.45, item.mass * .11);
    if (item.rooted || item.smash && pace > 1.8) { item.broken = true; item.awake = false; }
    events.push({ type: item.broken ? 'smash' : 'knock', item, power, x: van.x + dx, z: van.z + dz });
  }
  return events;
}

// 밟고 넘는 물건 위에서 차가 얼마나 들리고 기우는지
// 터진 자리 둘레의 물건을 바깥으로 날린다. 가까울수록 세다.
export function burst(spot, items, reach, power, random = Math.random) {
  const events = [];
  for (const item of items) {
    if (item.broken) continue;
    const dx = item.x - spot.x, dz = item.z - spot.z, gap = Math.hypot(dx, dz), high = reachUp(item);
    if (gap > reach + item.reach || spot.y > item.y + high + reach * .5 || spot.y < item.y - high - reach) continue;
    const near = clamp(1.15 - gap / (reach + item.reach), .25, 1), angle = gap > .05 ? Math.atan2(dx, dz) : random() * Math.PI * 2;
    const push = power * near / (.75 + item.mass * .42), sin = Math.sin(angle), cos = Math.cos(angle);
    item.vx = sin * push; item.vz = cos * push;
    item.vy = (.8 + push * .5) * (.8 + random() * .4) / Math.sqrt(.6 + item.mass * .5);
    const spin = clamp(push / (item.half[1] * 1.7), 1.2, 9) * (.8 + random() * .4);
    item.wx = cos * spin; item.wz = -sin * spin; item.wy = (random() - .5) * 5;
    item.awake = item.moved = true; item.still = 0; item.under = false;
    if (item.rooted || item.smash && near > .4) { item.broken = true; item.awake = false; }
    events.push({ type: item.broken ? 'smash' : 'knock', item, power: Math.min(1, push / 6), x: item.x, z: item.z });
  }
  return events;
}
// 광선이 지나는 점이 물건에 닿았는지 본다.
export const touches = (items, x, y, z) => items.some(item => !item.broken && Math.abs(y - item.y) < reachUp(item)
  && Math.hypot(x - item.x, z - item.z) < Math.max(.16, item.reach));

export function rideOver(van, items, dt) {
  const sin = Math.sin(van.yaw), cos = Math.cos(van.yaw), corner = [0, 0, 0, 0];
  for (const item of items) {
    if (!item.under) continue;
    const top = clamp(item.y + reachUp(item) - van.y, 0, climbable) * .8;
    const wide = Math.max(.16, Math.min(.32, item.reach));
    [[-.3, .38], [.3, .38], [-.3, -.52], [.3, -.52]].forEach(([px, pz], i) => {
      const gap = Math.hypot(van.x + px * cos + pz * sin - item.x, van.z - px * sin + pz * cos - item.z);
      corner[i] = Math.max(corner[i], top * ease(clamp(1.35 - gap / (wide + .28), 0, 1)));
    });
  }
  const [fl, fr, rl, rr] = corner, soft = 1 - Math.exp(-14 * dt);
  van.rise += ((fl + fr + rl + rr) / 4 - van.rise) * soft;
  van.nod += (Math.atan2((rl + rr - fl - fr) / 2, .9) - van.nod) * soft;
  van.lean += (Math.atan2((fr + rr - fl - rl) / 2, .6) - van.lean) * soft;
}

export function tumble(items, world, dt) {
  const events = [];
  for (const item of items) {
    if (!item.awake || item.broken) continue;
    item.vy -= 9 * dt;
    const x = item.x + item.vx * dt, z = item.z + item.vz * dt;
    if (world.hits(x, z, item.y - .05, item.y + .1)) { item.vx *= -.35; item.vz *= -.35; item.wx *= .5; item.wz *= .5; }
    else { item.x = x; item.z = z; }
    item.y += item.vy * dt;
    spin(item, dt);
    const { ground, water } = world.surface(item.x, item.z, item.y), wet = water > ground + .03;
    const floor = wet ? water - .06 : ground, rest = floor + reachUp(item) * (wet ? .35 : 1);
    if (item.y > rest + .01) { item.still = 0; continue; }
    const fell = -item.vy;
    item.y = rest;
    if (fell > 1.6 && item.touched !== true) events.push({ type: wet ? 'splash' : 'thud', item, power: Math.min(1, fell / 6) });
    item.touched = fell > .6;
    item.vy = fell > .7 && !wet ? fell * .32 : 0;
    const grip = Math.exp(-(wet ? 1.1 : 4.5) * dt);
    item.vx *= grip; item.vz *= grip;
    // 넓은 면이 바닥에 닿도록 눕는다. 길쭉한 것은 서 있기보다 눕는 쪽을 고른다.
    const up = upward(item.q);
    const flat = [0, 1, 2].reduce((best, i) => Math.abs(up[i]) / item.half[i] > Math.abs(up[best]) / item.half[best] ? i : best, 1);
    const [ax, , az] = axis(item.q, flat), way = Math.sign(up[flat]) || 1, calm = Math.exp(-7 * dt), pull = 34 * dt;
    // 축 a를 위(0,1,0)로 돌리는 방향은 a × 위 = (-az, 0, ax)
    item.wx = item.wx * calm - way * az * pull; item.wz = item.wz * calm + way * ax * pull; item.wy *= calm;
    const quiet = Math.hypot(item.vx, item.vz) < .06 && Math.hypot(item.wx, item.wy, item.wz) < .12 && Math.abs(item.vy) < .1;
    item.still = quiet ? item.still + dt : 0;
    if (item.still > .4) { item.awake = false; item.touched = false; }
  }
  return events;
}
