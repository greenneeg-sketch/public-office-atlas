import { kinds } from './ride-plan.js';

// 자전거부터 승용차까지, 땅 위를 달리는 계산. 화면과 떼어 두어 따로 시험한다.
// world는 취재차량과 같은 { surface(x, z, y) → { ground, water }, hits(x, z, low, high) }이고, stops(x, z, y)는 가벼운 것만 막는 나무·의자다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
const step = .30, cliff = 1.3;            // 밟고 넘는 높이와, 떨어지는 것으로 보는 깊이
const afloat = .42, wade = .16;           // 이만큼 잠기면 더 못 가고 헤엄친다. wade부터는 물살에 느려진다

export const createRide = (kind, x, z, yaw = 0, y = 0) => ({ kind, mode: 'ride', x, y, z, yaw, speed: 0, steer: 0, travel: 0, turned: 0, pitch: 0, roll: 0, tip: 0, bumped: 0, jammed: 0, slim: 0, splashed: 0,
  boosting: 0, braking: false, fell: '', rise: 0, nod: 0, lean: 0, wings: 0, altitude: 0 });

const edges = {};
function edgeOf(kind) {
  return edges[kind] ??= (() => {
    const { half, front, rear } = kinds[kind], points = [];
    for (let z = -rear; z <= front + .001; z += (front + rear) / 5) for (const x of [-half, half]) points.push([x, z]);
    if (half > .2) for (const z of [-rear, front]) points.push([-half / 3, z], [half / 3, z]);
    return points;
  })();
}
export function rideHits(ride, world, stops, x = ride.x, z = ride.z, yaw = ride.yaw, y = ride.y) {
  const { tall, light } = kinds[ride.kind], cos = Math.cos(yaw), sin = Math.sin(yaw), slim = ride.slim > 0 ? .5 : 1;     // 끼였을 때만 옆으로 홀쭉해진다
  let hits = 0;
  for (const [px, pz] of edgeOf(ride.kind)) {
    const at = x + px * slim * cos + pz * sin, along = z - px * slim * sin + pz * cos;
    if (world.hits(at, along, y + step, y + tall) || light && stops?.(at, along, y)) hits++;
  }
  return hits;
}
const grazes = [];
for (const reach of [.02, .05, .09, .14]) for (const side of [reach, -reach]) for (const bend of [0, .04, -.04]) grazes.push([side, bend]);

export function driveRide(ride, world, { throttle = 0, turn = 0, boost = false }, dt, stops = null) {
  if (dt <= 0) return ride;
  const { top, rush, back, push, base, bend, tips, radius } = kinds[ride.kind];
  ride.boosting = damp(ride.boosting, boost ? 1 : 0, boost ? 5 : 3, dt);
  ride.fell = ''; ride.splashed = 0;
  const reversing = throttle < 0 && !boost && ride.speed <= .05;
  ride.braking = throttle < 0 && !reversing && !boost;
  const goal = boost ? rush : throttle > 0 ? top * throttle : reversing ? back * throttle : 0;
  const rate = ride.braking ? 9 : goal && Math.abs(goal) > Math.abs(ride.speed) ? push * (1 + .5 * ride.boosting) : 1.9;
  ride.speed += clamp(goal - ride.speed, -rate * dt, rate * dt);
  // 빠를수록 핸들을 덜 꺾는다
  ride.steer = damp(ride.steer, turn * bend / (1 + Math.abs(ride.speed) * .28), tips ? 7 : 9, dt);
  ride.slim = Math.max(0, ride.slim - dt);

  const startX = ride.x, startZ = ride.z, steps = Math.max(1, Math.ceil(Math.abs(ride.speed) * dt / .06));
  const floor = (x, z) => Math.max(world.surface(x, z, ride.y).ground, ride.y - cliff);
  for (let i = 0; i < steps; i++) {
    const along = ride.speed * dt / steps, yaw = ride.yaw - along / base * Math.tan(ride.steer);
    if (!along) break;
    const dx = Math.sin(yaw) * along, dz = Math.cos(yaw) * along, way = Math.sign(along);
    const now = rideHits(ride, world, stops);
    const steep = floor(ride.x + Math.sin(yaw) * way * .35, ride.z + Math.cos(yaw) * way * .35) - floor(ride.x, ride.z) > .30;
    const fits = (side, heading) => { const next = rideHits(ride, world, stops, ride.x + dx + Math.cos(yaw) * side, ride.z + dz - Math.sin(yaw) * side, heading); return next === 0 || next < now; };
    if (!steep && fits(0, yaw)) { ride.x += dx; ride.z += dz; ride.yaw = yaw; ride.travel += along; continue; }
    // 벽이나 기둥을 스치면 비껴 간다. 정면으로 받으면 튕겨 멈춘다.
    const graze = !steep && grazes.find(([side, turned]) => fits(side, ride.yaw + turned));
    if (!graze) { ride.bumped = Math.abs(ride.speed); ride.speed *= -.22; break; }
    ride.x += dx + Math.cos(yaw) * graze[0]; ride.z += dz - Math.sin(yaw) * graze[0]; ride.yaw += graze[1]; ride.travel += along;
    ride.speed *= Math.exp(-3 * dt / steps);
  }
  const moved = Math.hypot(ride.x - startX, ride.z - startZ);
  ride.jammed = goal && moved < .12 * dt ? ride.jammed + dt : Math.max(0, ride.jammed - dt * 2);
  if (ride.jammed > .5) { ride.jammed = 0; ride.slim = .9; }
  // 페달은 힘을 줄 때만 돈다
  if (goal > 0 && ride.speed > 0) ride.turned += moved / (radius * 2.4);

  const { ground, water } = world.surface(ride.x, ride.z, ride.y), deep = water - ground;
  if (Math.max(ground, water) < ride.y - cliff) { ride.fell = 'air'; return ride; }
  if (deep > wade) ride.speed *= Math.exp(-3.4 * dt);
  if (deep > afloat) { ride.fell = 'water'; ride.splashed = Math.min(1, .35 + Math.abs(ride.speed) / 8); return ride; }
  const ahead = floor(ride.x + Math.sin(ride.yaw) * base / 2, ride.z + Math.cos(ride.yaw) * base / 2), behind = floor(ride.x - Math.sin(ride.yaw) * base / 2, ride.z - Math.cos(ride.yaw) * base / 2);
  ride.y = damp(ride.y, (ahead + behind) / 2, 16, dt);
  ride.pitch = damp(ride.pitch, clamp(Math.atan2(behind - ahead, base), -.6, .6), 12, dt);
  const force = ride.speed * ride.speed * Math.tan(ride.steer) / base;
  // 두 바퀴는 도는 쪽으로 눕고, 네 바퀴는 바깥으로 조금 쏠린다
  ride.tip = damp(ride.tip, tips ? clamp(Math.atan(force * .055), -.62, .62) : 0, 7, dt);
  ride.roll = damp(ride.roll, tips ? 0 : clamp(-force * .006, -.07, .07), 7, dt);
  return ride;
}

// 세워 둔 탈것이 이 자리를 막고 있는가. grow는 여유
export function rideCovers({ kind, x, y, z, yaw }, px, pz, low, high, grow = 0) {
  const { half, front, rear, tall } = kinds[kind];
  if (high < y || low > y + tall) return false;
  const dx = px - x, dz = pz - z, cos = Math.cos(yaw), sin = Math.sin(yaw), along = dx * sin + dz * cos;
  return Math.abs(dx * cos - dz * sin) < half + grow && along < front + grow && along > -rear - grow;
}
// 타기 전에 서는 자리와 문 옆(탈것 기준). 두 바퀴는 가까운 쪽에서, 승용차는 왼쪽 문으로 탄다.
export const boardSpot = (kind, side = 1) => kinds[kind].door ? { stand: { x: .58, z: -.20 }, step: { x: .47, z: -.02 } } : { stand: { x: side * (kinds[kind].half + .19), z: kinds[kind].hip[2] }, step: { x: side * (kinds[kind].half + .12), z: kinds[kind].hip[2] } };
// 서 있는 곳에서 타는 자리까지 탈것을 뚫지 않고 돌아가는 길
export function rideRoute(kind, { x, z }) {
  const { door, half, front, rear } = kinds[kind], { stand } = boardSpot(kind, x < 0 ? -1 : 1);
  if (!door) return [stand];
  const end = z > -.05 ? front + .28 : -rear - .28, route = [];
  if (x < -half - .05) route.push({ x: -half - .28, z: end });
  if (x < half + .05) route.push({ x: half + .28, z: end });
  return [...route, stand];
}
// 내려설 자리를 가까운 데부터: 왼쪽, 오른쪽, 뒤, 앞
export function stepOff(ride, free) {
  const { half, front, rear, hip } = kinds[ride.kind], cos = Math.cos(ride.yaw), sin = Math.sin(ride.yaw);
  for (const [x, z] of [[half + .25, kinds[ride.kind].door ? -.20 : hip[2]], [-half - .25, hip[2]], [half + .25, -.35], [-half - .25, -.35], [0, -rear - .22], [0, front + .22]]) {
    const at = { x: ride.x + x * cos + z * sin, z: ride.z - x * sin + z * cos, side: x, along: z };
    if (free(at.x, at.z)) return at;
  }
  return null;
}
