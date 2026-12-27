import { createCar, drive } from './street-motion.js?v=sortie';
import { keepClear } from './deep-sea.js?v=deep';

// 취재차량이 땅을 달리고, 물에 뜨고, 하늘을 날고, 바닷속으로 잠수하는 계산. 화면과 떼어 두어 따로 시험한다.
// world는 { surface(x, z, y) → { ground, water }, hits(x, z, low, high) }이다. 물이 없는 곳의 water는 -Infinity다.
// 잠수할 바다가 있으면 world.deep(deep-sea.js의 createDeep)을 둔다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

export const vanSpeed = { land: 6.4, landBoost: 10, water: 8, waterBoost: 15, air: 11, airBoost: 20, reverse: 3, climb: 4.6, ceiling: 26, dive: 6.5, diveBoost: 13, sink: 3.2 };
const step = .30, tall = .72;        // 이보다 낮은 것은 밟고 넘고, 지붕까지 걸리는 것은 막힌다
const cliff = 1.3;                    // 이보다 깊게 꺼진 곳은 낭떠러지다
const draft = .17;                   // 물에 잠기는 깊이
const cruise = .95, hull = .8;          // 물속에서 머무는 가장 얕은 깊이와, 벽에서 떨어지는 거리
const unfold = 1.15, linger = .7, reshape = 1.3;    // 날개를 펴는 시간과, 뭍에 오른 뒤 접기 시작할 때까지의 시간

const body = [];
for (const z of [-.76, -.4, 0, .36, .63]) for (const x of [-.32, .32]) body.push([x, z]);
body.push([0, -.76], [0, .63]);

export const createVan = (x, z, yaw = 0) => ({ ...createCar(x, z, yaw), mode: 'land', vy: 0, roll: 0, wings: 0, dry: 0, boosting: 0, rise: 0, nod: 0, lean: 0, splashed: 0, altitude: 0, depth: 0, sub: 0, latch: 0, shallow: false });

export function vanTouches(world, x, y, z, yaw, low = .12) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return body.reduce((hits, [px, pz]) => hits + Number(world.hits(x + px * cos + pz * sin, z - px * sin + pz * cos, y + low, y + tall)), 0);
}
const wetAt = ({ ground, water }) => water > ground + .03;
const afloat = (water, van) => water - draft + .07 * Math.min(1, Math.abs(van.speed) / vanSpeed.water) + .13 * van.boosting;

const grazes = [];
for (const reach of [.03, .07, .12, .18]) for (const side of [reach, -reach]) for (const bend of [0, .04, -.04]) grazes.push([side, bend]);

export function driveVan(van, world, { throttle, turn, lift = 0, boost = false }, dt) {
  if (dt <= 0) return van;
  van.boosting = damp(van.boosting, boost ? 1 : 0, boost ? 5 : 3, dt);
  van.splashed = 0;
  van.shallow = false;
  // 떠오르거나 내려앉는 동안 누르고 있던 단추는, 한 번 뗄 때까지 다음 변신으로 이어지지 않는다. 부스터를 켜면 그대로 솟구친다.
  if (Math.sign(lift) !== van.latch) van.latch = 0;
  if (lift < 0 && van.mode === 'water' && !van.latch) {
    if (world.deep?.open(van.x, van.z)) { van.mode = 'dive'; van.vy = Math.min(van.vy, -1.2); van.splashed = .5; }
    else van.shallow = true;
  }
  if (lift > 0 && van.mode !== 'air' && van.mode !== 'dive' && !van.latch) { van.mode = 'air'; van.vy = Math.max(van.vy, .6); van.y += van.rise; van.rise = 0; }
  if (van.mode === 'land') rollOn(van, world, throttle, turn, boost, dt);
  else if (van.mode === 'dive') dive(van, world.deep, throttle, turn, lift, boost, dt);
  else glide(van, world, throttle, turn, lift, boost, dt);

  van.dry = van.mode === 'land' ? van.dry + dt : 0;
  const open = van.mode !== 'land' || van.dry < linger && van.wings > 0;
  van.wings = clamp(van.wings + (open ? dt : -dt) / unfold, 0, 1);
  van.sub = clamp(van.sub + (van.mode === 'dive' ? dt : -dt) / reshape, 0, 1);
  van.depth = van.mode === 'dive' ? world.deep.seaLevel - van.y : 0;
  const { ground, water } = world.surface(van.x, van.z, van.y);
  van.altitude = Math.max(0, van.y - Math.max(ground, water - draft));
  return van;
}

// 처마나 전광판에 걸려 오르내리지 못하면 트인 쪽으로 조금씩 비켜난다.
function slipAside(van, world, y, before, dt) {
  const now = vanTouches(world, van.x, before, van.z, van.yaw);
  for (let reach = .1; reach <= 1.3; reach += .15) for (let i = 0; i < 12; i++) {
    const x = Math.cos(i * Math.PI / 6), z = Math.sin(i * Math.PI / 6);
    if (vanTouches(world, van.x + x * reach, y, van.z + z * reach, van.yaw)) continue;
    const nextX = van.x + x * 1.6 * dt, nextZ = van.z + z * 1.6 * dt;
    if (vanTouches(world, nextX, before, nextZ, van.yaw) > now) continue;
    van.x = nextX; van.z = nextZ;
    return;
  }
}

function dive(van, deep, throttle, turn, lift, boost, dt) {
  const goal = boost ? vanSpeed.diveBoost : throttle * (throttle < 0 ? vanSpeed.reverse : vanSpeed.dive);
  const rate = boost ? 8 : throttle < 0 && van.speed > 0 ? 6 : throttle > 0 && van.speed < goal ? 4 : 2.6;
  van.speed += clamp(goal - van.speed, -rate * dt, rate * dt);
  van.braking = throttle < 0 && van.speed > .1;
  van.steer = damp(van.steer, turn * .5, 5, dt);
  const pace = Math.min(1, Math.abs(van.speed) / 5);
  van.yaw -= van.steer * 2 * (.75 + .55 * pace) * (van.speed < -.3 ? -1 : 1) * dt;
  van.vy = damp(van.vy, lift * vanSpeed.sink * (1 + .8 * van.boosting), 3.4, dt);
  // 떠오르는 중이 아니면 물 밖으로 지붕이 나오지 않는 깊이를 지킨다.
  if (lift <= 0 && van.y > deep.seaLevel - cruise) van.vy = Math.min(van.vy, -1.1);
  const along = van.speed * dt;
  van.x += Math.sin(van.yaw) * along; van.z += Math.cos(van.yaw) * along; van.y += van.vy * dt;
  van.travel += along;
  const before = van.y, hit = keepClear(deep, van, hull);
  if (hit > .35) { van.bumped = Math.abs(van.speed) * hit; van.speed *= Math.exp(-7 * hit * dt); }
  if (before !== van.y) van.vy = damp(van.vy, 0, 8, dt);
  van.pitch = damp(van.pitch, clamp(-van.vy * .13, -.5, .5), 3.4, dt);
  van.roll = damp(van.roll, van.steer * .55 * pace, 3, dt);
  if (lift > 0 && van.y > deep.seaLevel - .32) {
    van.mode = 'water'; van.latch = boost ? 0 : 1;
    van.splashed = Math.min(1, .35 + van.vy * .1);
    van.y = Math.min(van.y, deep.seaLevel);
  }
}

function rollOn(van, world, throttle, turn, boost, dt) {
  const ground = {
    heightAt: (x, z) => Math.max(world.surface(x, z, van.y).ground, van.y - cliff),
    blocked: (x, z) => world.hits(x, z, van.y + step, van.y + tall)
  };
  drive(van, ground, { throttle: boost ? vanSpeed.landBoost / vanSpeed.land : throttle, turn }, dt);
  van.roll = damp(van.roll, van.speed * van.steer * .045, 10, dt);
  van.vy = 0;
  const here = world.surface(van.x, van.z, van.y);
  if (Math.max(here.ground, here.water) < van.y - cliff) {      // 하늘섬 끝에서 달려 나가면 그대로 난다
    van.mode = 'air'; van.vy = -.4;
    return;
  }
  if (!wetAt(here)) return;
  van.mode = 'water';
  van.splashed = Math.min(1, .25 + Math.abs(van.speed) / 8);
}

function glide(van, world, throttle, turn, lift, boost, dt) {
  const flying = van.mode === 'air';
  const top = flying ? vanSpeed.air : vanSpeed.water, fast = flying ? vanSpeed.airBoost : vanSpeed.waterBoost;
  const goal = boost ? fast : throttle * (throttle < 0 ? vanSpeed.reverse : top);
  const rate = boost ? 10 : throttle < 0 && van.speed > 0 ? 8 : throttle > 0 && van.speed < goal ? 5 : flying ? 3.4 : 2.4;
  van.speed += clamp(goal - van.speed, -rate * dt, rate * dt);
  van.braking = throttle < 0 && van.speed > .1;
  van.steer = damp(van.steer, turn * .5, 6, dt);
  const pace = Math.min(1, Math.abs(van.speed) / 5);
  const swing = -van.steer * 2 * (.75 + .75 * pace) * (van.speed < -.3 ? -1 : 1) * dt;

  const steps = Math.max(1, Math.ceil(Math.abs(van.speed) * dt / .08));
  for (let i = 0; i < steps; i++) {
    const along = van.speed * dt / steps, yaw = van.yaw + swing / steps;
    const now = vanTouches(world, van.x, van.y, van.z, van.yaw);
    const spot = (side, heading) => [van.x + Math.sin(yaw) * along + Math.cos(yaw) * side, van.z + Math.cos(yaw) * along - Math.sin(yaw) * side, heading];
    // 뭍이 가파르게 솟은 곳은 물에서 오를 수 없다. 날 때는 비탈을 따라 떠오른다.
    const fits = ([x, z, heading]) => vanTouches(world, x, van.y, z, heading) <= now
      && (flying || world.surface(x + Math.sin(yaw) * Math.sign(along) * .5, z + Math.cos(yaw) * Math.sign(along) * .5, van.y).ground < van.y + .8);
    let next = spot(0, yaw), grazed = false;
    if (!fits(next)) {
      const graze = along && grazes.map(([side, bend]) => spot(side, van.yaw + bend)).find(fits);
      if (!graze) {
        van.bumped = Math.abs(van.speed);
        van.speed *= -.3;
        break;
      }
      next = graze; grazed = true;
    }
    [van.x, van.z, van.yaw] = next;
    van.travel += along;
    if (grazed) van.speed *= Math.exp(-2.5 * dt / steps);
  }

  const here = world.surface(van.x, van.z, van.y), wet = wetAt(here);
  const sin = Math.sin(van.yaw), cos = Math.cos(van.yaw);
  const ends = [.6, -.7].map(at => world.surface(van.x + sin * at, van.z + cos * at, van.y).ground);
  const float = afloat(here.water, van);
  if (flying) {
    van.vy = damp(van.vy, lift * vanSpeed.climb * (1 + .6 * van.boosting) * (.3 + .7 * van.wings), 5, dt);
    if (van.y > (world.ceiling?.(van.x, van.z) ?? vanSpeed.ceiling) && van.vy > 0) van.vy = 0;
    const floor = Math.max(here.ground, ...ends, float), before = van.y;
    let y = van.y + van.vy * dt;
    // 앞이 산비탈이면 저절로 떠올라 넘어간다.
    const ahead = world.surface(van.x + sin * (.8 + van.speed * .22), van.z + cos * (.8 + van.speed * .22), van.y).ground;
    const safe = Math.max(floor, ahead) + .3;
    if (lift >= 0 && y < safe) y = damp(y, safe, 5, dt);
    y = Math.max(y, floor);
    if (vanTouches(world, van.x, y, van.z, van.yaw) > vanTouches(world, van.x, before, van.z, van.yaw)) {
      if (lift) slipAside(van, world, y, before, dt);
      y = before; van.vy = 0;
    }
    van.y = y;
    van.pitch = damp(van.pitch, clamp(-van.vy * .075, -.36, .3) + .03 * van.boosting, 5, dt);
    van.roll = damp(van.roll, van.steer * (.35 + .95 * pace), 4, dt);
    if (lift < 0 && y <= floor + .02) {
      van.splashed = wet ? Math.min(1, .3 - van.vy * .15 + Math.abs(van.speed) / 14) : 0;
      van.mode = wet ? 'water' : 'land';
      van.latch = boost ? 0 : -1;                       // 부스터를 켜고 내리꽂으면 그대로 잠수한다
      van.vy = 0;
    }
    return;
  }
  // 바닥이 물 밑에 얕게 있으면 바퀴가 닿아 그대로 기어오른다.
  const height = Math.max(float, here.ground);
  van.y = damp(van.y, height, height > van.y ? 11 : 6, dt);
  const planing = Math.min(1, Math.abs(van.speed) / vanSpeed.water);
  van.pitch = damp(van.pitch, -.05 * planing - .05 * van.boosting + (van.braking ? .06 : 0), 4, dt);
  van.roll = damp(van.roll, van.steer * .5 * pace, 5, dt);
  if (!wet) { van.mode = 'land'; van.jammed = van.slim = 0; }
}
