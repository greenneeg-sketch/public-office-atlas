// 기자단을 따라다니는 촬영 드론 세 대의 자리와 움직임. 화면과 떼어 두어 따로 시험한다.
// 방향 yaw는 0일 때 +z를 본다. 사람 키는 약 .95다.
export const wingSize = 3;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const mix = (a, b, k) => a + (b - a) * k;
const spot = ({ x, y, z, yaw }, ahead, side, high) => ({ x: x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, y: y + high, z: z + Math.cos(yaw) * ahead - Math.sin(yaw) * side });
const above = ({ x, y, z }, high) => ({ x, y: y + high, z });

// 팀과 함께 다닐 때 i번째 드론이 떠 있을 자리와 바라볼 곳.
// lead는 방송 기자, middle은 팀 한가운데(yaw는 팀이 가는 쪽), moving은 걷는 정도(0~1)다.
export function escort(i, { lead, middle, moving }, time) {
  const sway = Math.sin(time * (.37 + i * .06) + i * 2.1);
  const still = [
    { at: spot(lead, .78, .30 + .22 * sway, 1.18 + .05 * sway), to: above(lead, .80) },                                      // 기자의 얼굴을 앞에서
    { at: { x: middle.x + Math.sin(time * .26) * 1.15, y: middle.y + 1.42 + .08 * sway, z: middle.z + Math.cos(time * .26) * 1.15 }, to: above(middle, .62) },   // 둘레를 돌며
    { at: spot({ ...middle, yaw: lead.yaw }, -.95, -.75 + .3 * sway, 1.86), to: above(spot({ ...lead }, .5, 0, 0), .5) }       // 뒤쪽 위에서 넓게
  ][i];
  const walk = [
    { at: spot(middle, 1.15, .28 * sway, 1.22), to: above(middle, .72) },          // 앞에서 뒤로 날며
    { at: spot(middle, .12, .92 + .1 * sway, 1.34), to: above(middle, .66) },
    { at: spot(middle, -1.05, -.45 + .15 * sway, 1.72), to: above(middle, .55) }
  ][i];
  const k = moving * moving * (3 - 2 * moving), join = (a, b) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
  return { at: join(still.at, walk.at), to: join(still.to, walk.to) };
}
// 직접 조종하는 사람 곁에서는 시점보다 낮은 앞쪽 양옆에 떠서 휴대폰의 좁은 화면에도 들어온다.
export function escortOne(i, person, time) {
  const sway = Math.sin(time * (.5 + i * .07) + i * 2.3);
  const at = [spot(person, 1.45, .46 + .06 * sway, .92), spot(person, .75, -.50 + .04 * sway, .84 + .03 * sway), spot(person, .25, .52, 1.0 + .03 * sway)][i];
  return { at, to: i === 1 ? above(spot(person, 1.6, 0, 0), .6) : above(person, .78) };
}
// 벽이나 나무에 걸리면 바라보던 사람 쪽으로 다가선다. 그래도 자리가 없으면 null
export function makeRoom({ at, to }, clear) {
  for (const near of [1, .72, .5, .32]) for (const drop of [0, .2]) {
    const x = mix(to.x, at.x, near), z = mix(to.z, at.z, near), y = at.y - drop;
    if (clear(x, y, z)) return { at: { x, y, z }, to };
  }
  return null;
}

export const createDrone = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, size: 0, placed: false });
// goal이 null이면 접혀 사라지고, 너무 멀어지면 새 자리에서 다시 펼쳐진다.
export function flyDrone(drone, goal, dt) {
  if (!goal) { drone.size = Math.max(0, drone.size - dt * 4); if (!drone.size) drone.placed = false; return drone; }
  const { at, to } = goal;
  if (drone.placed && Math.hypot(at.x - drone.x, at.y - drone.y, at.z - drone.z) > 7) { drone.placed = false; drone.size = 0; }
  if (!drone.placed) Object.assign(drone, { ...at, vx: 0, vy: 0, vz: 0, yaw: Math.atan2(to.x - at.x, to.z - at.z), pitch: 0, roll: 0, placed: true });
  drone.size = Math.min(1, drone.size + dt * 2.5);
  let pushX = 0, pushZ = 0;
  const steps = Math.max(1, Math.ceil(dt / .02)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    pushX = (at.x - drone.x) * 26 - drone.vx * 8.6; pushZ = (at.z - drone.z) * 26 - drone.vz * 8.6;
    const pushY = (at.y - drone.y) * 30 - drone.vy * 10;
    drone.vx += pushX * h; drone.vy += pushY * h; drone.vz += pushZ * h;
    drone.x += drone.vx * h; drone.y += drone.vy * h; drone.z += drone.vz * h;
  }
  const turn = Math.atan2(to.x - drone.x, to.z - drone.z) - drone.yaw;
  drone.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * damp(7, dt);
  // 가는 쪽으로 몸을 기울인다
  const sin = Math.sin(drone.yaw), cos = Math.cos(drone.yaw), lean = value => Math.max(-.42, Math.min(.42, value));
  const goX = pushX * .035 + drone.vx * .10, goZ = pushZ * .035 + drone.vz * .10;
  drone.pitch += (lean(goX * sin + goZ * cos) - drone.pitch) * damp(8, dt);
  drone.roll += (lean(-(goX * cos - goZ * sin)) - drone.roll) * damp(8, dt);
  return drone;
}
