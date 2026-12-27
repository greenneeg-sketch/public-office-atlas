import { personHits } from './street-motion.js?v=sortie';

// 취재헬기가 뜨고, 기울여 날고, 내려앉는 계산. 화면과 떼어 두어 따로 시험한다.
// world는 취재차량과 같은 { surface(x, z, y), hits(x, z, low, high), ceiling(x, z) }이다. y는 스키드 바닥의 높이다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

export const heliSpeed = { cruise: 12, boost: 22, reverse: 5, climb: 5 };
const idle = .35, spin = 2.4;        // 시동을 건 채 서 있을 때의 날개 빠르기, 다 돌기까지 걸리는 시간(초)
const hover = 1.05;                  // 내려앉을 수 없는 곳 위에 떠 있는 가장 낮은 높이
const skids = [[-.36, .55], [.36, .55], [-.36, -.45], [.36, -.45]];
// 몸통·꼬리·날개가 부딪히는 점 [x, z, 아래, 위]
const parts = [];
for (const z of [-.6, -.2, .2, .6, 1]) for (const x of [-.36, .36]) parts.push([x, z, .34, 1.1]);
for (const z of [-1.1, -1.6, -2.1]) parts.push([0, z, .6, 1.2]);
for (let i = 0; i < 12; i++) parts.push([Math.cos(i * Math.PI / 6) * 1.55, .1 + Math.sin(i * Math.PI / 6) * 1.55, 1.32, 1.46]);

export const createHeli = (x, y, z, yaw = 0) => ({ kind: 'heli', x, y, z, yaw, mode: 'land', speed: 0, slip: 0, vy: 0, steer: 0, pitch: 0, roll: 0, rotor: 0, turned: 0, boosting: 0, altitude: 0, bumped: 0, touched: 0, refused: '', latch: 0 });

export function heliTouches(world, x, y, z, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return parts.reduce((hits, [px, pz, low, high]) => hits + Number(world.hits(x + px * cos + pz * sin, z - px * sin + pz * cos, y + low, y + high)), 0);
}
const local = (heli, x, z) => { const dx = x - heli.x, dz = z - heli.z, cos = Math.cos(heli.yaw), sin = Math.sin(heli.yaw); return [dx * cos - dz * sin, dx * sin + dz * cos]; };
// 세워 둔 헬기의 몸통과 스키드. 꼬리와 날개 밑으로는 지나다닌다.
export function heliBlocks(heli, x, z, low, high) {
  const [px, pz] = local(heli, x, z);
  return high > heli.y && low < heli.y + 1.2 && Math.abs(px) < .46 && pz > -.8 && pz < 1.2;
}
// 문 옆, 반대쪽, 앞 순서로 서 있을 자리를 찾는다.
export function besideHeli(heli, ground) {
  const cos = Math.cos(heli.yaw), sin = Math.sin(heli.yaw);
  for (const [x, z] of [[.78, .5], [-.78, .5], [.78, -.2], [-.78, -.2], [.4, 1.5], [-.4, 1.5]]) {
    const at = { x: heli.x + x * cos + z * sin, z: heli.z - x * sin + z * cos };
    if (Math.abs(ground.heightAt(at.x, at.z) - heli.y) < .5 && personHits(ground, at.x, at.z) === 0) return at;
  }
  return null;
}

function footing(heli, world) {
  const cos = Math.cos(heli.yaw), sin = Math.sin(heli.yaw);
  const { ground, water } = world.surface(heli.x, heli.z, heli.y), feet = skids.map(([x, z]) => world.surface(heli.x + x * cos + z * sin, heli.z - x * sin + z * cos, heli.y));
  const heights = [ground, ...feet.map(foot => foot.ground)], top = Math.max(...heights), wet = water > ground + .03 || feet.some(foot => foot.water > foot.ground + .03);
  const refused = wet ? 'water' : top - Math.min(...heights) > .3 ? 'slope' : '';
  return { top: Math.max(top, water), refused };
}

export function flyHeli(heli, world, { throttle = 0, turn = 0, lift = 0, boost = false, manned = true }, dt) {
  if (dt <= 0) return heli;
  heli.boosting = damp(heli.boosting, boost && heli.mode === 'air' ? 1 : 0, boost ? 4 : 3, dt);
  heli.touched = 0;
  if (Math.sign(lift) !== heli.latch) heli.latch = 0;
  const wanted = heli.mode === 'air' || manned && lift > 0 ? 1 : manned ? idle : 0;
  heli.rotor = clamp(heli.rotor + clamp(wanted - heli.rotor, -dt / (spin * 1.6), dt / spin), 0, 1);
  heli.turned += heli.rotor * 27 * dt;
  if (heli.mode === 'land') {
    heli.speed = heli.slip = heli.vy = heli.altitude = 0;
    heli.steer = damp(heli.steer, 0, 6, dt); heli.pitch = damp(heli.pitch, 0, 8, dt); heli.roll = damp(heli.roll, 0, 8, dt);
    heli.refused = '';
    if (lift > 0 && heli.rotor > .9) { heli.mode = 'air'; heli.vy = .3; }
    return heli;
  }
  const goal = boost ? heliSpeed.boost : throttle * (throttle < 0 ? heliSpeed.reverse : heliSpeed.cruise);
  const before = heli.speed, rate = boost ? 9 : goal && Math.abs(goal) > Math.abs(heli.speed) ? 6 : 5;
  heli.speed += clamp(goal - heli.speed, -rate * dt, rate * dt);
  heli.steer = damp(heli.steer, turn, 4.5, dt);
  const pace = clamp(heli.speed / heliSpeed.cruise, -1, 1.4), swing = -heli.steer * (1.65 - .35 * Math.abs(pace)) * dt;
  heli.slip = damp(heli.slip, heli.steer * Math.max(0, pace) * 1.6, 2.4, dt);     // 빠르게 돌면 바깥으로 조금 밀린다
  // 기체는 속도를 바꾸는 쪽으로 기울고, 빠를수록 코를 숙인다.
  const push = (heli.speed - before) / dt;
  heli.pitch = damp(heli.pitch, clamp(push * .035 + pace * .13, -.32, .42), 3.2, dt);
  heli.roll = damp(heli.roll, heli.steer * (.10 + .42 * Math.abs(pace)), 3.6, dt);

  const steps = Math.max(1, Math.ceil(Math.abs(heli.speed) * dt / .12));
  for (let i = 0; i < steps; i++) {
    const yaw = heli.yaw + swing / steps, along = heli.speed * dt / steps, side = -heli.slip * dt / steps;
    const now = heliTouches(world, heli.x, heli.y, heli.z, heli.yaw);
    const spot = (ahead, across, heading) => [heli.x + Math.sin(yaw) * ahead + Math.cos(yaw) * across, heli.z + Math.cos(yaw) * ahead - Math.sin(yaw) * across, heading];
    const fits = ([x, z, heading]) => { const next = heliTouches(world, x, heli.y, z, heading); return next === 0 || next < now; };
    const found = [spot(along, side, yaw), spot(along, .1, heli.yaw), spot(along, -.1, heli.yaw), spot(0, 0, yaw)].findIndex(fits);
    if (found === 0) [heli.x, heli.z, heli.yaw] = spot(along, side, yaw);
    else if (found === 1 || found === 2) { [heli.x, heli.z] = spot(along, found === 1 ? .1 : -.1, heli.yaw); heli.speed *= Math.exp(-3 * dt / steps); }
    else {
      if (found === 3) heli.yaw = yaw;
      if (Math.abs(heli.speed) > .2) heli.bumped = Math.abs(heli.speed);
      heli.speed *= -.3; heli.slip = 0;
      break;
    }
  }

  const { top, refused } = footing(heli, world), low = refused ? top + hover : top, sin = Math.sin(heli.yaw), cos = Math.cos(heli.yaw), way = heli.speed < 0 ? -1 : 1;
  const down = clamp((heli.y - low) / 1.6, .22, 1);                               // 땅에 가까워지면 천천히 내려온다
  heli.vy = damp(heli.vy, lift * heliSpeed.climb * (1 + .7 * heli.boosting) * (lift < 0 ? down : 1), 3.4, dt);
  if (heli.y > (world.ceiling?.(heli.x, heli.z) ?? 26) && heli.vy > 0) heli.vy = 0;
  let y = heli.y + heli.vy * dt;
  const ahead = Math.max(...[1.5, 1.5 + Math.abs(heli.speed) * .3].map(far => { const { ground, water } = world.surface(heli.x + sin * far * way, heli.z + cos * far * way, heli.y); return Math.max(ground, water); }));
  const moving = Math.abs(heli.speed) > 1, safe = Math.max(low, moving ? ahead + .8 : -Infinity);
  if (y < safe && (lift >= 0 && heli.latch !== -1 || refused || moving)) y = damp(heli.y, safe, 5, dt);
  y = Math.max(y, top);
  let tight = false;
  if (y !== heli.y) {
    const now = heliTouches(world, heli.x, heli.y, heli.z, heli.yaw), next = heliTouches(world, heli.x, y, heli.z, heli.yaw);
    if (next > now) { tight = y < heli.y; y = heli.y; heli.vy = 0; }
  }
  heli.y = y;
  heli.altitude = Math.max(0, y - top);
  heli.refused = lift < 0 && refused && y < low + .25 ? refused : tight ? 'tight' : '';
  if (lift < 0 && !refused && Math.abs(heli.speed) < 2.2 && y <= top + .015) {
    Object.assign(heli, { mode: 'land', y: top, vy: 0, speed: 0, slip: 0, touched: 1, latch: -1 });
  }
  return heli;
}
