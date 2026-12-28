// 걷기와 운전 계산. 화면과 떼어 두어 따로 시험한다.
// ground는 { heightAt(x, z), blocked(x, z) }이고 방향 yaw는 0일 때 +z를 본다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
export const turnBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const bodyRing = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * .13, Math.sin(i * Math.PI / 4) * .13]);
export const vanSize = { halfWidth: .34, front: .66, rear: .79 };
const vanEdge = [];
for (const z of [-.79, -.5, -.2, .1, .4, .66]) for (const x of z === -.79 || z === .66 ? [-.34, -.11, .11, .34] : [-.34, .34]) vanEdge.push([x, z]);

const hitsAt = (ground, points, x, z, yaw = 0) => {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return points.reduce((hits, [px, pz]) => hits + Number(ground.blocked(x + px * cos + pz * sin, z - px * sin + pz * cos)), 0);
};
export const personHits = (ground, x, z) => hitsAt(ground, bodyRing, x, z);
const slimEdge = vanEdge.map(([x, z]) => [x * .5, z * .72]);
export const vanHits = (ground, x, z, yaw, slim = false) => hitsAt(ground, slim ? slimEdge : vanEdge, x, z, yaw);
// 이미 걸쳐 있으면 덜 걸치는 쪽으로는 빠져나올 수 있다.
const clears = (next, now) => next === 0 || next < now;
const tooSteep = (ground, x, z, dx, dz, reach, rise) => {
  const length = Math.hypot(dx, dz) || 1;
  return ground.heightAt(x + dx / length * reach, z + dz / length * reach) - ground.heightAt(x, z) > rise;
};

export const createWalker = (x, z, yaw = 0) => ({ x, z, y: 0, yaw, vx: 0, vz: 0, lift: 0, rising: 0, step: 0, speed: 0 });

// 막히면 벽을 따라 미끄러진다. 건물이 비스듬히 서 있어도 되도록 가려던 방향에서 조금씩 틀어 본다.
// 정면이 탁자나 기둥처럼 작은 것이면 옆으로 돌아간다. 넓은 벽 앞에서는 선다.
const bends = [.3, .6, .9, 1.2];
const turned = (dx, dz, angle, scale = Math.cos(angle)) => {
  const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
  return [dx * cos + dz * sin, dz * cos - dx * sin];
};
const passing = (person, dx, dz, open) => [1.2, 1.57, 1.9].map(bend => turned(dx, dz, bend * person.side, .7)).find(way => open(...way));
function sidestep(person, ground, dx, dz, length, open) {
  const first = person.side || 1, turn = (angle, scale) => turned(dx, dz, angle, scale);
  for (const bend of bends) for (const side of [first, -first]) {
    const way = turn(bend * side);
    if (open(...way)) { person.side = side; return way; }
  }
  const fx = dx / length, fz = dz / length;
  for (const side of [first, -first]) for (const bend of [1.57, 1.9]) {
    const way = turn(bend * side, .7);
    if (open(...way) && personHits(ground, person.x + (fx * .4 + fz * side * .66), person.z + (fz * .4 - fx * side * .66)) === 0) { person.side = side; person.rounding = .3; return way; }
  }
  return null;
}
// 어쩌다 가구 속에 서게 되면 가장 가까운 빈자리로 나온다.
function climbOut(person, ground, distance) {
  for (let far = .1; far <= 1; far += .1) for (let k = 0; k < 16; k++) {
    const x = Math.sin(k * Math.PI / 8), z = Math.cos(k * Math.PI / 8);
    if (personHits(ground, person.x + x * far, person.z + z * far) || Math.abs(ground.heightAt(person.x + x * far, person.z + z * far) - person.y) > .3) continue;
    const step = Math.min(distance, far);
    person.x += x * step; person.z += z * step;
    return;
  }
}

export function walk(person, ground, { x, z, run = false, jump = false }, dt) {
  const pace = run ? 3.5 : 1.65;
  person.vx = damp(person.vx, x * pace, 11, dt);
  person.vz = damp(person.vz, z * pace, 11, dt);
  const now = personHits(ground, person.x, person.z);
  const fromX = person.x, fromZ = person.z;
  const steps = Math.max(1, Math.ceil(Math.hypot(person.vx, person.vz) * dt / .06));
  person.rounding = Math.max(0, (person.rounding ?? 0) - dt);
  const open = (dx, dz) => clears(personHits(ground, person.x + dx, person.z + dz), now) && !tooSteep(ground, person.x, person.z, dx, dz, .2, .27);
  for (let i = 0; i < steps; i++) {
    const dx = person.vx * dt / steps, dz = person.vz * dt / steps, length = Math.hypot(dx, dz);
    if (length < 1e-7) break;
    // 돌아가기로 한 동안에는 그쪽으로 마저 비켜선다. 바로 앞으로 되돌아오면 제자리에서 떤다.
    const way = person.rounding > 0 ? passing(person, dx, dz, open) ?? sidestep(person, ground, dx, dz, length, open) : open(dx, dz) ? [dx, dz] : sidestep(person, ground, dx, dz, length, open);
    if (!way) break;
    person.x += way[0]; person.z += way[1];
  }
  if (now && Math.hypot(x, z) > .05 && Math.hypot(person.x - fromX, person.z - fromZ) < .1 * dt) climbOut(person, ground, pace * dt);
  const moved = Math.hypot(person.x - fromX, person.z - fromZ);
  person.speed = dt > 0 ? moved / dt : 0;
  person.step += moved;
  if (Math.hypot(x, z) > .05) person.yaw += turnBetween(person.yaw, Math.atan2(x, z)) * (1 - Math.exp(-12 * dt));
  if (jump && person.lift === 0) person.rising = 2.7;
  person.lift = Math.max(0, person.lift + person.rising * dt);
  person.rising = person.lift > 0 ? person.rising - 7.6 * dt : 0;
  person.y = damp(person.y, ground.heightAt(person.x, person.z), 18, dt);
  return person;
}

const grazes = [[0, 0]];
for (const reach of [.02, .05, .09]) for (const side of [reach, -reach]) for (const bend of [0, .03, -.03]) grazes.push([side, bend]);

export const createCar = (x, z, yaw = 0) => ({ x, z, y: 0, yaw, speed: 0, steer: 0, travel: 0, pitch: 0, braking: false, bumped: 0, jammed: 0, slim: 0 });

export function drive(car, ground, { throttle, turn }, dt) {
  const reversing = throttle < 0 && car.speed <= .05;
  car.braking = throttle < 0 && !reversing;
  const goal = throttle > 0 ? 6.4 * throttle : reversing ? 2.4 * throttle : 0;
  const rate = car.braking ? 11 : throttle ? 4.2 : 2.2;
  car.speed += clamp(goal - car.speed, -rate * dt, rate * dt);
  // 빠를수록 핸들을 덜 꺾어 뒤집힐 듯 돌지 않게 한다.
  car.steer = damp(car.steer, turn * .84 / (1 + Math.abs(car.speed) * .22), 9, dt);
  // 기둥 사이에 앞뒤로 끼면 잠깐 차 폭을 좁게 보아 스스로 빠져나오게 한다.
  car.slim = Math.max(0, car.slim - dt);
  const slim = car.slim > 0, startX = car.x, startZ = car.z;
  const steps = Math.max(1, Math.ceil(Math.abs(car.speed) * dt / .06));
  for (let i = 0; i < steps; i++) {
    const distance = car.speed * dt / steps;
    const yaw = car.yaw - distance / .9 * Math.tan(car.steer);
    const dx = Math.sin(yaw) * distance, dz = Math.cos(yaw) * distance;
    const now = vanHits(ground, car.x, car.z, car.yaw, slim);
    const steep = distance && tooSteep(ground, car.x, car.z, dx, dz, .4, .32);
    const fits = (mx, mz, heading) => clears(vanHits(ground, car.x + mx, car.z + mz, heading, slim), now);
    if (!steep && !fits(dx, dz, yaw)) {
      // 기둥이나 벽을 스치면 옆으로 비껴 간다. 정면으로 받으면 튕겨 멈춘다.
      const nudge = distance && grazes.find(([side, bend]) =>
        fits(dx + Math.cos(yaw) * side, dz - Math.sin(yaw) * side, car.yaw + bend));
      if (nudge) {
        car.x += dx + Math.cos(yaw) * nudge[0]; car.z += dz - Math.sin(yaw) * nudge[0];
        car.yaw += nudge[1]; car.travel += distance;
        car.speed *= Math.exp(-3 * dt / steps);
        continue;
      }
    }
    if (steep || !fits(dx, dz, yaw)) {
      car.bumped = Math.abs(car.speed);
      car.speed *= -.22;
      break;
    }
    car.x += dx; car.z += dz; car.yaw = yaw; car.travel += distance;
  }
  const still = throttle && Math.hypot(car.x - startX, car.z - startZ) < .12 * dt;
  car.jammed = still ? car.jammed + dt : Math.max(0, car.jammed - dt * 2);
  if (car.jammed > .5) { car.jammed = 0; car.slim = .9; }
  const front = ground.heightAt(car.x + Math.sin(car.yaw) * .38, car.z + Math.cos(car.yaw) * .38);
  const rear = ground.heightAt(car.x - Math.sin(car.yaw) * .52, car.z - Math.cos(car.yaw) * .52);
  car.y = damp(car.y, rear + (front - rear) * .52 / .9, 16, dt);
  car.pitch = damp(car.pitch, Math.atan2(rear - front, .9), 12, dt);
  return car;
}

// 취재차량에 타고 내리는 동작. 자리는 차 기준이다(x+가 왼쪽, z+가 앞). 운전석은 왼쪽 앞에 있다.
export const vanSeat = { x: .15, y: -.012, z: .15 }, vanDoor = { x: .62, y: 0, z: -.22 }, vanStep = { x: .56, y: 0, z: .08 };   // vanDoor는 열리는 문이 닿지 않는 자리, vanStep은 문이 열린 뒤 올라타는 자리
export const inVan = (car, { x, z }) => { const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw); return { x: car.x + x * cos + z * sin, z: car.z - x * sin + z * cos }; };
export const fromVan = (car, { x, z }) => { const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw), dx = x - car.x, dz = z - car.z; return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }; };
// 서 있는 곳에서 운전석 문 앞까지, 차를 뚫지 않고 돌아가는 길
export function boardRoute({ x, z }) {
  const end = z > -.05 ? 1 : -1.12, route = [];
  if (x < -.45) route.push({ x: -.62, z: end });
  if (x < .45) route.push({ x: .62, z: end });
  return [...route, { ...vanDoor }];
}
const ease = (value, from, to) => { const t = clamp((value - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
export const rideTime = 1.6;
// at 0(문 옆에 섬)..1(문을 닫고 앉음). door 문이 열린 정도, near 문 옆에서 문 앞까지, move 문 앞에서 자리까지, seated 앉은 정도
export const rideShape = at => ({
  door: ease(at, 0, .24) * (1 - ease(at, .8, 1)), near: ease(at, .16, .42), move: ease(at, .36, .78), seated: ease(at, .46, .84), step: Math.sin(Math.PI * ease(at, .36, .78))
});

// 차 문 옆, 반대쪽, 뒤, 앞 순서로 서 있을 자리를 찾는다.
export function besideCar(car, ground) {
  const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
  for (const [x, z] of [[vanDoor.x, vanDoor.z], [-.62, .2], [.62, -.4], [-.62, -.4], [0, -1.08], [0, .98]]) {
    const at = { x: car.x + x * cos + z * sin, z: car.z - x * sin + z * cos };
    if (personHits(ground, at.x, at.z) === 0) return at;
  }
  return null;
}
// 건물 정면에서 현관 쪽으로 걸어 들어가다 막히는 곳이 현관 앞이다.
export function doorstep(ground, { x, z, yaw }, reach = 3.2) {
  const at = distance => ({ x: x + Math.sin(yaw) * distance, z: z + Math.cos(yaw) * distance });
  for (let distance = reach, walked = false; distance > 0; distance -= .05) {
    const spot = at(distance), next = at(distance - .2);
    const stopped = personHits(ground, spot.x, spot.z) > 0 || ground.heightAt(next.x, next.z) - ground.heightAt(spot.x, spot.z) > .27;
    if (stopped && walked) return { ...at(distance + .05), distance: distance + .05 };
    if (!stopped) walked = true;
  }
  return null;
}
