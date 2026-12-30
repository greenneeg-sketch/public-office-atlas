import { personHits, turnBetween } from './street-motion.js?v=door';
import { keepClear } from './deep-sea.js?v=sejong';

// 사람이 가장자리에서 뛰어내려 떨어지고, 낙하산으로 내려오고, 바다에서 헤엄치는 계산. 화면과 떼어 두어 따로 시험한다.
// 사람(walker)의 y는 발밑 높이다. 물에서는 몸의 가운데가 y + middle에 있다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

export const middle = .45;
export const leapSpeed = { gravity: 9.5, fall: 11, sink: 1.7, dive: 3.6, glide: 4.2, drift: 2.4, swim: 1.7, sprint: 3.2, rise: 1.6 };
const afloat = .50;                    // 물에 떠 있을 때 발이 수면에서 잠긴 깊이
const wade = .42;                      // 이보다 깊으면 걷지 못하고 헤엄친다
const deepest = .9;                    // 잠수할 수 있는지 볼 때 재는 깊이
const mainland = 27;                   // 본섬의 지붕 높이(topAt)를 재 둔 범위

// ground는 걷는 땅, world는 차가 달리는 세계다. 둘을 합쳐 위에서 떨어지는 사람이 디딜 곳을 찾는다.
export function createTerrain(ground, world) {
  const roofAt = (x, z) => { const top = Math.abs(x) < mainland && Math.abs(z) < mainland ? ground.topAt(x, z) : 0; return top > .35 ? top : -Infinity; };
  const terrain = {
    deep: world.deep,
    // 높이 y에 있는 사람 밑에서 가장 높은 바닥
    support(x, z, y) { const floor = world.surface(x, z, y).ground, roof = roofAt(x, z); return roof <= y + .35 ? Math.max(floor, roof) : floor; },
    water: (x, z, y) => world.surface(x, z, y).water,
    wall: (x, z, low, high) => world.hits(x, z, low, high) || (roof => roof > low + .02 && Number.isFinite(roof))(roofAt(x, z)),
    room: (x, z, low, high) => [[0, 0], [.13, 0], [-.13, 0], [0, .13], [0, -.13]].every(([dx, dz]) => !terrain.wall(x + dx, z + dz, low, high)),
    canDive: (x, z) => Boolean(world.deep) && world.surface(x, z, world.deep.seaLevel).water <= world.deep.seaLevel + .02 && world.deep.gap(x, world.deep.seaLevel - deepest, z) > .4
  };
  return terrain;
}
// 지붕과 모래톱처럼 걷는 땅에 없는 곳을 딛고 다닐 때의 바닥. 낭떠러지와 벽에서 멈춘다.
export const perchGround = (terrain, walker) => ({
  heightAt: (x, z) => Math.max(terrain.support(x, z, walker.y), walker.y - .6),
  blocked(x, z) {
    const floor = terrain.support(x, z, walker.y);
    return floor < walker.y - .55 && !(terrain.water(x, z, walker.y) > walker.y - .5) || floor > walker.y + .35 || terrain.wall(x, z, walker.y + .38, walker.y + .8);
  }
});
export const depthAt = (terrain, { x, z, y }) => terrain.water(x, z, y) - terrain.support(x, z, y);

// 바라보는 쪽에 뛰어내릴 가장자리가 있는지 본다. 난간은 넘고, 벽이 있으면 뛰지 않는다. { far, drop, wet } 또는 null
export function findEdge(terrain, { x, z, y }, dx, dz, reach = 1.35) {
  for (let far = .15; far <= reach; far += .1) {
    const px = x + dx * far, pz = z + dz * far;
    if (terrain.wall(px, pz, y + .56, y + 1)) return null;
    const floor = terrain.support(px, pz, y), water = terrain.water(px, pz, y), wet = water > floor + wade;
    if (!wet && floor > y - .8) continue;
    const nx = px + dx * .25, nz = pz + dz * .25;                       // 좁은 틈은 가장자리가 아니다
    if (terrain.wall(nx, nz, y + .56, y + 1) || !wet && terrain.support(nx, nz, y) > y - .8) return null;
    return { far, drop: y - Math.max(floor, wet ? water : -Infinity), wet };
  }
  return null;
}

// mode: fall 떨어짐 · chute 낙하산 · swim 헤엄 · climb 물 밖으로 오름
export const createLeap = (walker, mode, { vx = 0, vy = 0, vz = 0, over = 0, chute = true } = {}) => ({
  mode, vx, vy, vz, at: 0, open: 0, over, base: walker.y, chute, stroke: 0, sub: 0, tilt: 0, bank: 0, splash: 0, depth: 0, altitude: 0, deep: false, latch: 0, path: null
});
// 가장자리에서 밖으로 뛴다
export function leapOff(walker, dx, dz, edge) {
  const pace = Math.max(1.8, (edge.far + .25) / .6);
  walker.yaw = Math.atan2(dx, dz);
  return createLeap(walker, 'fall', { vx: dx * pace, vy: edge.wet && edge.drop < .8 ? 1.9 : 2.6, vz: dz * pace, over: edge.far + .3 });
}

function slide(leap, walker, terrain, low, high, dt) {
  const distance = Math.hypot(leap.vx, leap.vz) * dt, steps = Math.max(1, Math.ceil(distance / .08));
  for (let i = 0; i < steps; i++) {
    const mx = leap.vx * dt / steps, mz = leap.vz * dt / steps;
    const open = (x, z) => terrain.room(x, z, low, high) || !terrain.room(walker.x, walker.z, low, high) && !terrain.wall(x, z, low, high);
    if (open(walker.x + mx, walker.z + mz)) { walker.x += mx; walker.z += mz; }
    else if (open(walker.x + mx, walker.z)) { walker.x += mx; leap.vz = 0; }
    else if (open(walker.x, walker.z + mz)) { walker.z += mz; leap.vx = 0; }
    else { leap.vx *= -.2; leap.vz *= -.2; return true; }
    leap.over = Math.max(0, leap.over - Math.hypot(mx, mz));
  }
  return false;
}
function face(walker, x, z, rate, dt) { if (Math.hypot(x, z) > .05) walker.yaw += turnBetween(walker.yaw, Math.atan2(x, z)) * (1 - Math.exp(-rate * dt)); }

// 한 화면만큼 움직인다. 땅에 닿으면 'land', 물에 빠지면 'splash', 낙하산이 펴지면 'open', 물 밖으로 다 오르면 'ashore'를 돌려준다.
// stand(x, z, y)는 물가에서 올라설 수 있는 높이나 null
export function moveLeap(leap, walker, terrain, { x = 0, z = 0, run = false, jump = false, lift = 0 }, dt, stand = () => null) {
  if (dt <= 0) return null;
  leap.at += dt;
  leap.splash = 0;
  if (leap.mode === 'swim') return swim(leap, walker, terrain, { x, z, run, lift }, dt, stand);
  if (leap.mode === 'climb') {
    const k = Math.min(1, leap.at / .7), [from, to] = leap.path, ease = k * k * (3 - 2 * k);
    walker.x = from[0] + (to[0] - from[0]) * ease; walker.z = from[2] + (to[2] - from[2]) * ease;
    walker.y = from[1] + (to[1] - from[1]) * Math.sin(k * Math.PI / 2) + .10 * Math.sin(k * Math.PI);
    return k >= 1 ? 'ashore' : null;
  }
  const floor = terrain.support(walker.x, walker.z, walker.y), water = terrain.water(walker.x, walker.z, walker.y), wet = water > floor + wade;
  const rest = wet ? water : floor;
  leap.altitude = Math.max(0, walker.y - rest);
  let news = null;
  if (leap.mode === 'fall') {
    leap.vy = Math.max(-leapSpeed.fall, leap.vy - leapSpeed.gravity * dt);
    leap.vx = damp(leap.vx, x * 3.4, leap.over ? .2 : 1.4, dt); leap.vz = damp(leap.vz, z * 3.4, leap.over ? .2 : 1.4, dt);
    face(walker, x, z, 5, dt);
    // 높은 곳에서 떨어지면 낙하산이 저절로 펴진다. 달리기를 누르고 있으면 낮아질 때까지 미룬다.
    const high = leap.altitude > 2.2 && leap.vy < 0;
    if (leap.chute && high && (jump || (run ? leap.altitude < 7 : leap.at > .9 || leap.altitude < 3.4))) { leap.mode = 'chute'; leap.open = 0; leap.at = 0; news = 'open'; }
  } else {
    leap.open = Math.min(1, leap.open + dt / .8);
    const push = Math.hypot(x, z), before = walker.yaw;
    face(walker, x, z, 1.5, dt);
    leap.bank = damp(leap.bank, clamp(turnBetween(before, walker.yaw) / dt * .5, -.5, .5), 3, dt);
    const near = clamp(leap.altitude / 1.6, .35, 1);                      // 땅에 가까워지면 줄을 당겨 살짝 내려앉는다
    const pace = push > .05 ? leapSpeed.glide * push : leapSpeed.drift, sink = (lift < 0 ? leapSpeed.dive : leapSpeed.sink) * near;
    leap.vx = damp(leap.vx, Math.sin(walker.yaw) * pace * (.5 + .5 * near), 1.6, dt); leap.vz = damp(leap.vz, Math.cos(walker.yaw) * pace * (.5 + .5 * near), 1.6, dt);
    leap.vy = damp(leap.vy, -sink, 1 + 4 * leap.open, dt);
  }
  slide(leap, walker, terrain, Math.max(walker.y + .12, leap.over ? leap.base + .56 : -Infinity), Math.max(walker.y, leap.over ? leap.base : -Infinity) + .9, dt);
  walker.speed = Math.hypot(leap.vx, leap.vz);
  walker.y += leap.vy * dt;
  // 옆으로 옮겨 간 자리의 바닥으로 다시 본다
  const under = terrain.support(walker.x, walker.z, walker.y - leap.vy * dt + .02), sea = terrain.water(walker.x, walker.z, walker.y - leap.vy * dt);
  if (sea > under + wade) {
    if (walker.y > sea - .3) return news;
    leap.splash = clamp(-leap.vy / 9, .25, 1);
    Object.assign(leap, { mode: 'swim', at: 0, open: 0, over: 0, vx: leap.vx * .3, vz: leap.vz * .3, vy: Math.max(leap.vy * .35, -2.6), latch: 0 });
    return 'splash';
  }
  if (walker.y > under || leap.vy > 0) return news;
  leap.hard = clamp((-leap.vy - 2) / 7, 0, 1);
  walker.y = under;
  return 'land';
}

function swim(leap, walker, terrain, { x, z, run, lift }, dt, stand) {
  const push = Math.min(1, Math.hypot(x, z)), pace = run ? leapSpeed.sprint : leapSpeed.swim;
  leap.vx = damp(leap.vx, x * pace, 2.6, dt); leap.vz = damp(leap.vz, z * pace, 2.6, dt);
  face(walker, x, z, 5, dt);
  const water = terrain.water(walker.x, walker.z, walker.y), top = water - afloat, below = top - walker.y;
  const dive = below > .2 || lift < 0;
  leap.deep = below > .3;
  const allowed = terrain.canDive(walker.x, walker.z);
  leap.shallow = lift < 0 && !allowed && below < .25;
  // 뜨고 가라앉기: 단추를 놓으면 물속에서는 그 깊이에 머물고, 수면 가까이에서는 떠오른다
  const want = lift < 0 ? allowed || below > .25 ? -leapSpeed.rise * (run ? 1.6 : 1) : 0 : lift > 0 ? leapSpeed.rise * (run ? 1.6 : 1) : below < .35 ? clamp(below * 3, -1, 1) : 0;
  leap.vy = damp(leap.vy, want, 3.2, dt);
  walker.y += leap.vy * dt;
  if (walker.y > top) { walker.y = damp(walker.y, top, 6, dt); leap.vy = Math.min(leap.vy, 0); }
  const fromX = walker.x, fromZ = walker.z, mx = leap.vx * dt, mz = leap.vz * dt;
  if (leap.deep && allowed) {
    walker.x += mx; walker.z += mz;
    const body = { x: walker.x, y: walker.y + middle, z: walker.z, yaw: walker.yaw };
    keepClear(terrain.deep, body, .42);
    Object.assign(walker, { x: body.x, z: body.z, y: Math.min(body.y - middle, top) });
  } else {
    const open = (px, pz) => { const here = terrain.water(px, pz, water), floor = terrain.support(px, pz, water - .2); return here > floor + wade - .06 && !terrain.wall(px, pz, water - .35, water + .28); };
    if (open(walker.x + mx, walker.z + mz)) { walker.x += mx; walker.z += mz; }
    else if (open(walker.x + mx, walker.z)) { walker.x += mx; leap.vz *= .5; }
    else if (open(walker.x, walker.z + mz)) { walker.z += mz; leap.vx *= .5; }
    else leap.vx = leap.vz = 0;
    if (below > .2 && !allowed) walker.y = damp(walker.y, top, 4, dt);
  }
  const moved = Math.hypot(walker.x - fromX, walker.z - fromZ);
  walker.speed = moved / dt;
  leap.stroke += (1.1 + walker.speed * 1.7) * dt;
  leap.depth = Math.max(0, water - walker.y - middle);
  leap.sub = clamp(leap.sub + (leap.deep ? dt : -dt) / .7, 0, 1);
  const flat = clamp(walker.speed / 1.1, 0, 1);
  leap.tilt = damp(leap.tilt, .22 + 1.16 * flat + (dive ? clamp(-leap.vy * .32, -.75, .6) + .25 * (1 - flat) : 0), 4, dt);
  leap.bank = damp(leap.bank, 0, 3, dt);
  // 물가에 대고 가면 올라선다
  if (push > .3 && below < .35 && lift >= 0 && moved < pace * push * dt * .55 + 1e-5) {
    leap.push = (leap.push ?? 0) + dt;
    if (leap.push > .22) for (let far = .2; far <= 1.3; far += .1) {
      const px = walker.x + x / push * far, pz = walker.z + z / push * far, height = stand(px, pz, water);
      if (height === null) continue;
      leap.push = 0;
      leap.path = [[walker.x, walker.y, walker.z], [px, height, pz]];
      Object.assign(leap, { mode: 'climb', at: 0, vx: 0, vy: 0, vz: 0 });
      return 'climb';
    }
  } else leap.push = 0;
  return null;
}
// 물가에서 올라설 수 있는 자리인가. sync(y)는 걷는 땅에 지금 높이를 알려 준다.
export function shoreStand(ground, terrain, sync) {
  return (x, z, water) => {
    sync(water + .3);
    const height = ground.heightAt(x, z);
    if (height > water - .3 && height < water + 1 && personHits(ground, x, z) === 0) return height;
    const floor = terrain.support(x, z, water + .3), depth = water - floor;          // 모래톱
    return depth < wade - .1 && depth > -1 && terrain.room(x, z, floor + .38, floor + .8) ? floor : null;
  };
}
// 떨어진 자리에서 가장 가까운 설 곳. 걷는 땅이면 perch가 거짓이고, 지붕이나 모래톱이면 참이다.
export function footing(ground, terrain, { x, z, y }) {
  const plain = (px, pz) => Math.abs(ground.heightAt(px, pz) - y) < .35 && personHits(ground, px, pz) === 0;
  if (plain(x, z)) return { x, z, y: ground.heightAt(x, z), perch: false };
  const perch = terrain.room(x, z, y + .38, y + .8);
  if (!perch || y < .35) for (let far = .15; far <= 1.6; far += .15) for (let i = 0; i < 12; i++) {
    const px = x + Math.sin(i * Math.PI / 6) * far, pz = z + Math.cos(i * Math.PI / 6) * far;
    if (plain(px, pz)) return { x: px, z: pz, y: ground.heightAt(px, pz), perch: false };
  }
  return { x, z, y, perch: true };
}
// 건물 위에서 서기 좋은 자리: 현관 뒤쪽 지붕에서 평평하고 앞이 트인 곳
export function roofSpot(terrain, { inner, yaw }) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let best = null, most = -Infinity;
  for (let back = 0; back <= 3.6; back += .15) for (let side = -2.1; side <= 2.1; side += .15) {
    const x = inner.x - fx * back + fz * side, z = inner.z - fz * back - fx * side, y = terrain.support(x, z, 40);
    if (y < .9) continue;
    let rough = 0;
    for (const [dx, dz] of [[.2, 0], [-.2, 0], [0, .2], [0, -.2], [.14, .14], [-.14, -.14]]) rough = Math.max(rough, Math.abs(terrain.support(x + dx, z + dz, 40) - y));
    if (rough > .16) continue;
    const edge = findEdge(terrain, { x, z, y }, fx, fz, 1.7), score = Math.min(y, 6) * .35 - rough * 5 - back * .12 - Math.abs(side) * .12 + (edge ? 1 : 0);
    if (score > most) { most = score; best = { x, z, y, yaw }; }
  }
  return best;
}
// 탈것 옆으로 빠져나올 자리. 없으면 null
export function besideRide(terrain, { x, z, y, yaw }, out = .85, height = .15) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  for (const [across, along] of [[out, 0], [-out, 0], [out, -.7], [-out, -.7], [0, -1.7], [0, 1.6]]) {
    const at = { x: x + across * cos + along * sin, z: z - across * sin + along * cos, y: y + height };
    if (terrain.room(at.x, at.z, at.y + .1, at.y + .9)) return at;
  }
  return null;
}
