// 괴수와 로봇이 땅과 바다와 하늘을 오가는 계산. 화면과 떼어 두어 따로 시험한다.
// terrain은 { ground(x, z, y) → 딛는 높이, wall(x, z, low, high) → 막혔는가 }다. ground는 바다에서는 떠 있을 높이를 준다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const giants = {
  kaiju: { walk: 5.4, swim: 5.0, fly: 9.5, rush: 21, climb: 7, tall: 3.2, girth: .75, step: .95, ceiling: 34 },
  robot: { walk: 4.2, swim: 6.4, fly: 10.5, rush: 24, climb: 8, tall: 2.3, girth: .5, step: .37, ceiling: 34 }
};
const world = { x: 0, z: -110, reach: 235 };       // 섬들을 모두 품는 바다

export const createGiant = (kind, x, z, yaw = 0, y = 0) => ({ kind, x, y, z, yaw, vx: 0, vy: 0, vz: 0, speed: 0, stride: 0, flying: false, wings: 0, lean: 0, bank: 0, boosting: 0, floor: y, afloat: false, landed: false, climbTo: -Infinity });

const ring = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
function touches({ kind, y }, terrain, x, z) {
  const { girth, step, tall } = giants[kind];
  let hits = 0;
  for (const [a, b] of ring) if (terrain.wall(x + a * girth, z + b * girth, y + step, y + tall)) hits++;
  return hits;
}
// 날아오르면 이만큼은 저절로 떠오른다
const liftOff = 3.4;
export function takeOff(giant) { giant.flying = true; giant.climbTo = giant.y + liftOff; giant.vy = Math.max(giant.vy, 5.5); }

// x·z는 지도 방향의 입력(길이 최대 1), lift는 상승(1)·하강(-1)
export function moveGiant(giant, terrain, { x = 0, z = 0, lift = 0, boost = false }, dt) {
  giant.landed = false;
  if (dt <= 0) return giant;
  const spec = giants[giant.kind], push = Math.hypot(x, z);
  giant.boosting = damp(giant.boosting, boost && push > .1 ? 1 : 0, boost ? 4 : 2.5, dt);
  const calm = giant.flying ? spec.fly : giant.afloat ? spec.swim : spec.walk;
  const pace = calm + ((giant.flying ? spec.rush : calm * 1.7) - calm) * giant.boosting, rate = giant.flying ? 3.2 : 8;
  giant.vx = damp(giant.vx, x * pace, rate, dt); giant.vz = damp(giant.vz, z * pace, rate, dt);

  // 큰 걸음은 잘게 나눠 벽을 건너뛰지 않는다. 비스듬히 닿으면 벽을 따라 미끄러진다.
  let stuck = false;
  const steps = Math.max(1, Math.ceil(Math.hypot(giant.vx, giant.vz) * dt / .12));
  for (let i = 0; i < steps; i++) {
    const dx = giant.vx * dt / steps, dz = giant.vz * dt / steps, now = touches(giant, terrain, giant.x, giant.z);
    const free = (nx, nz) => {
      if (terrain.ground(nx, nz, giant.y) > giant.y + spec.step) return false;
      const next = touches(giant, terrain, nx, nz);
      return next === 0 || next < now || now > 5;          // 이미 끼어 있으면 어디로든 빠져나온다
    };
    if (free(giant.x + dx, giant.z + dz)) { giant.x += dx; giant.z += dz; continue; }
    stuck = true;
    if (free(giant.x + dx, giant.z)) { giant.x += dx; giant.vz *= .6; }
    else if (free(giant.x, giant.z + dz)) { giant.z += dz; giant.vx *= .6; }
    else { giant.vx *= .3; giant.vz *= .3; stuck = true; break; }
  }
  const away = Math.hypot(giant.x - world.x, giant.z - world.z);
  if (away > world.reach) { giant.x = world.x + (giant.x - world.x) * world.reach / away; giant.z = world.z + (giant.z - world.z) * world.reach / away; }
  giant.speed = Math.hypot(giant.vx, giant.vz);

  giant.floor = terrain.ground(giant.x, giant.z, giant.y);
  giant.afloat = Boolean(terrain.sea?.(giant.x, giant.z, giant.y)) && giant.y < giant.floor + .4;
  if (giant.flying) {
    // 앞이 건물이나 산에 막히면 저절로 떠올라 넘어간다. 밑에 지붕이 있으면 그 위에 머문다
    if (lift < 0 || giant.y >= giant.climbTo) giant.climbTo = -Infinity;
    const want = lift < 0 ? -spec.climb : Math.max(lift * spec.climb * (1 + .6 * giant.boosting), stuck && push > .1 ? 6 : 0, giant.y < giant.climbTo ? 4.5 : 0), low = giant.floor + (lift < 0 ? 0 : .9);
    giant.vy = damp(giant.vy, giant.y < low ? Math.max(want, (low - giant.y) * 4) : want, 5, dt);
    giant.y = Math.min(spec.ceiling, giant.y + giant.vy * dt);
    if (lift < 0 && giant.y <= giant.floor + .08) { giant.flying = false; giant.landed = true; }
  } else if (giant.y > giant.floor + .02) giant.vy = Math.max(-15, giant.vy - 17 * dt);
  if (!giant.flying && giant.y > giant.floor + .02 || giant.vy > 0 && !giant.flying) giant.y += giant.vy * dt;
  if (giant.y < giant.floor) {
    if (giant.vy < -7) giant.landed = true;
    giant.y = giant.flying ? giant.floor : damp(giant.y, giant.floor, 14, dt);
    if (giant.floor - giant.y < .01) giant.y = giant.floor;
    giant.vy = Math.max(0, giant.vy);
  } else if (!giant.flying && giant.y <= giant.floor + .02) { giant.y = giant.floor; giant.vy = 0; }

  let turned = 0;
  if (push > .05) { turned = turnTo(giant.yaw, Math.atan2(x, z)) * (1 - Math.exp(-(giant.flying ? 4.5 : 11) * dt)); giant.yaw += turned; }
  giant.stride += giant.flying ? 0 : giant.speed * dt;
  giant.wings = damp(giant.wings, giant.flying ? 1 : 0, giant.flying ? 4 : 3, dt);
  giant.lean = damp(giant.lean, giant.flying ? .35 + .65 * clamp(giant.speed / spec.fly, 0, 1) : 0, 4, dt);
  giant.bank = damp(giant.bank, giant.flying ? clamp(-turned / dt * .28, -.6, .6) : 0, 4, dt);
  return giant;
}
export const onGround = giant => !giant.flying && giant.y <= giant.floor + .06;
export function jump(giant, power = 7.4) { if (onGround(giant)) { giant.vy = power; giant.y += .03; return true; } return false; }

// 총구에서 나간 빛이 처음 닿는 자리. solid(x, y, z)가 참이면 맞은 것이다
export function trace(from, way, solid, far = 60, stride = .16) {
  for (let along = 1; along < far; along += stride) {
    const x = from.x + way.x * along, y = from.y + way.y * along, z = from.z + way.z * along;
    if (solid(x, y, z)) return { x, y, z, along, hit: true };
  }
  return { x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far, along: far, hit: false };
}
