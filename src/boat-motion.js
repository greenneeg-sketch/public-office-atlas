// 거북선 항해 계산. 화면과 떼어 두어 따로 시험한다.
// water는 { blocked(x, z) }이고 방향 yaw는 0일 때 +z를 본다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

export const boatSpeed = { top: 7, boost: 14.5, reverse: 2.4 };
// 교각 사이가 좁아, 부딪힘은 보이는 뱃전보다 조금 안쪽에서 잰다.
const hull = [[0, .94], [0, -.78]];
for (const [x, z] of [[.11, .82], [.18, .64], [.23, .4], [.24, .1], [.24, -.22], [.23, -.52], [.21, -.78]]) hull.push([x, z], [-x, z]);

export function hullHits(water, x, z, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return hull.reduce((hits, [px, pz]) => hits + Number(water.blocked(x + px * cos + pz * sin, z - px * sin + pz * cos)), 0);
}

export const createBoat = (x, z, yaw = 0, speed = 0) => ({ x, z, yaw, speed, drift: 0, rudder: 0, boosting: 0, bumped: 0, recoil: 0 });

// 해안이나 다리 기둥을 스칠 때 비껴 갈 자리: [옆으로, 뱃머리 돌림]
const grazes = [];
for (const reach of [.02, .05, .09, .14]) for (const side of [reach, -reach]) for (const bend of [0, .03, -.03]) grazes.push([side, bend]);

export function sail(boat, water, { throttle, turn, boost = false }, dt) {
  // 부딪힌 직후에는 엔진이 잠깐 쉬어 뒤로 밀려난다.
  const resting = boat.recoil > 0;
  boat.recoil = Math.max(0, boat.recoil - dt);
  const goal = resting ? 0 : boost ? boatSpeed.boost : throttle * (throttle < 0 ? boatSpeed.reverse : boatSpeed.top);
  const rate = resting ? .8 : boost ? 7.5 : throttle < 0 && boat.speed > 0 ? 5 : throttle > 0 && boat.speed < goal ? 2.6 : boat.speed > boatSpeed.top ? 4.5 : 1.3;
  boat.speed += clamp(goal - boat.speed, -rate * dt, rate * dt);
  boat.boosting = damp(boat.boosting, boost ? 1 : 0, boost ? 5 : 3, dt);
  boat.rudder = damp(boat.rudder, turn, 4.5, dt);
  boat.bumped = Math.max(0, boat.bumped - dt * 4);
  // 멈춘 배는 천천히, 달리는 배는 힘 있게 돈다. 후진할 때는 반대로 돈다.
  const pace = Math.min(1, Math.abs(boat.speed) / 3.5);
  const swing = -boat.rudder * (.40 + 1.10 * pace) * (boat.speed < -.3 && !resting ? -1 : 1) * dt;
  // 물 위에서는 돌아도 가던 쪽으로 조금 밀린다.
  boat.drift = damp(boat.drift - boat.speed * Math.sin(swing) * .55, 0, 2.6, dt);

  const steps = Math.max(1, Math.ceil(Math.hypot(boat.speed, boat.drift) * dt / .06));
  for (let i = 0; i < steps; i++) {
    const yaw = boat.yaw + swing / steps;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const along = boat.speed * dt / steps, across = boat.drift * dt / steps;
    const now = hullHits(water, boat.x, boat.z, boat.yaw);
    // 이미 걸쳐 있으면 더 걸치지 않는 쪽으로는 빠져나올 수 있다.
    const fits = (forward, side, heading) => hullHits(water, boat.x + sin * forward + cos * side, boat.z + cos * forward - sin * side, heading) <= now;
    const go = (forward, side, heading) => { boat.x += sin * forward + cos * side; boat.z += cos * forward - sin * side; boat.yaw = heading; };
    if (fits(along, across, yaw)) { go(along, across, yaw); continue; }
    const graze = along && grazes.find(([side, bend]) => fits(along, side, boat.yaw + bend));
    if (graze) {
      go(along, graze[0], boat.yaw + graze[1]);
      boat.speed *= Math.exp(-2.2 * dt / steps);
      boat.drift = 0;
      continue;
    }
    if (fits(0, 0, yaw)) boat.yaw = yaw;
    boat.bumped = Math.min(1, Math.abs(boat.speed) / 5);
    boat.speed = -Math.sign(boat.speed) * Math.max(.9, Math.abs(boat.speed) * .25);
    boat.recoil = .45;
    boat.drift = 0;
    break;
  }
  return boat;
}
