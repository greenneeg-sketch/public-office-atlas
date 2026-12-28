// 취재차량과 헬기가 합체해 달에 다녀오는 순서와 우주 비행 계산. 화면과 떼어 두어 따로 시험한다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// 우주에서의 자리. 지구의 섬이 +z를 보고, 달은 그 앞에 있다. 실제보다 훨씬 가깝게 당겨 1분 안에 닿는다.
export const earth = { x: 0, y: 0, z: -56, r: 40 }, moon = { x: 44, y: 24, z: 420, r: 15 };
export const flightSpeed = { cruise: 14, boost: 30 };
const reach = 9;                 // 땅에서 이만큼 가까워지면 저절로 내려앉는다
const range = 330;               // 지구와 달 사이에서 이보다 벗어나면 돌아온다
// 단계마다 걸리는 시간(초). 움직임을 줄인 기기에서는 짧게 지나간다.
export const lasting = { merge: 9, count: 3, launch: 7.5, approach: 1.4, landing: 6.5, takeoff: 5, reentry: 2, touchdown: 6, split: 5 };
const brief = { merge: 1.6, count: 3, launch: 1.6, approach: .8, landing: 1.2, takeoff: 1.2, reentry: .8, touchdown: 1.2, split: 1 };
const after = { merge: 'count', count: 'launch', launch: 'space', approach: 'landing', landing: 'moon', takeoff: 'space', reentry: 'touchdown', touchdown: 'split', split: 'done' };
export const inSpace = phase => ['space', 'approach', 'landing', 'moon', 'takeoff', 'reentry'].includes(phase);
export const onMoon = phase => ['landing', 'moon', 'takeoff'].includes(phase);

export const createTrip = (steady = false) => ({ phase: 'merge', at: 0, time: 0, steady, goal: 'moon', ship: null, idle: 9, flown: 0, visited: false });
export const phaseTime = trip => (trip.steady ? brief : lasting)[trip.phase] ?? Infinity;
export const progress = trip => clamp(trip.at / phaseTime(trip), 0, 1);

export const heading = ({ yaw, pitch }) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });
const between = (from, to) => ({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
const length = ({ x, y, z }) => Math.hypot(x, y, z);
const aim = way => ({ yaw: Math.atan2(way.x, way.z), pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)) });
export const bodyOf = goal => goal === 'moon' ? moon : earth;
// 겉면까지 남은 거리
export const gapTo = (ship, body) => length(between(ship, body)) - body.r;

// 지구에서 막 나왔거나 달에서 막 떠오른 자리
function leaving(from, to) {
  const way = between(from, to), far = length(way), k = (from.r + reach + 1) / far;
  const ship = { x: from.x + way.x * k, y: from.y + way.y * k, z: from.z + way.z * k, ...aim(way), roll: 0, turn: 0, lean: 0, speed: 7, boosting: 0 };
  if (from === earth) ship.yaw = ship.pitch = 0;       // 섬에서 곧장 위로 솟아 나온 그대로
  return ship;
}
function enter(trip, phase) {
  trip.phase = phase; trip.at = 0;
  if (phase === 'space') { trip.ship = leaving(...(trip.goal === 'moon' ? [earth, moon] : [moon, earth])); trip.flown = 0; trip.idle = 9; }
  if (phase === 'moon') trip.visited = true;
}
// 스틱이나 단추로 지구와 달 가운데 갈 곳을 고른다. 달에 서 있으면 떠오른다.
export function headFor(trip, goal) {
  if (trip.phase === 'moon' && goal === 'earth') { trip.goal = goal; enter(trip, 'takeoff'); return true; }
  if (trip.phase !== 'space' || trip.goal === goal) return false;
  trip.goal = goal; trip.idle = 9;
  return true;
}
function fly(trip, { turn = 0, climb = 0, boost = false }, dt) {
  const { ship } = trip, target = bodyOf(trip.goal), way = between(ship, target), want = aim(way);
  trip.flown += dt;
  const steering = Math.abs(turn) > .05 || Math.abs(climb) > .05;
  trip.idle = steering ? 0 : trip.idle + dt;
  const strayed = length(between(ship, { x: 22, y: 12, z: 182 })) > range;
  // 손을 떼면 잠시 뒤 갈 곳을 향해 스스로 돈다. 너무 멀리 벗어나도 돌아온다.
  const help = strayed ? 1 : clamp((trip.idle - .9) / 1.2, 0, 1) * clamp((trip.flown - 1.2) / 1.5, 0, 1);
  const offYaw = wrap(want.yaw - ship.yaw), offPitch = want.pitch - ship.pitch;
  const byHand = strayed ? 0 : 1;
  ship.turn = damp(ship.turn, clamp(-turn * byHand * 1.05 + clamp(offYaw * 1.6, -.7, .7) * help, -1.1, 1.1), 4, dt);
  ship.lean = damp(ship.lean, clamp(climb * byHand * .85 + clamp(offPitch * 1.6, -.6, .6) * help, -.9, .9), 4, dt);
  ship.yaw = wrap(ship.yaw + ship.turn * dt);
  ship.pitch = clamp(ship.pitch + ship.lean * dt, -1.25, 1.25);
  ship.roll = damp(ship.roll, -ship.turn * .55, 4, dt);
  ship.boosting = damp(ship.boosting, boost ? 1 : 0, 3, dt);
  ship.speed = damp(ship.speed, boost ? flightSpeed.boost : flightSpeed.cruise, 1.1, dt);
  const ahead = heading(ship);
  for (const axis of ['x', 'y', 'z']) ship[axis] += ahead[axis] * ship.speed * dt;
  for (const [goal, body] of [['moon', moon], ['earth', earth]]) {
    if (gapTo(ship, body) > reach) continue;
    if (trip.flown < 3) continue;                       // 막 떠난 곳에 도로 붙들리지 않는다
    trip.goal = goal;
    enter(trip, goal === 'moon' ? 'approach' : 'reentry');
    return;
  }
}
// 한 장면 나아간다. 단계가 바뀌면 새 단계의 이름을 돌려준다.
export function stepTrip(trip, input, dt) {
  const before = trip.phase;
  trip.at += dt; trip.time += dt;
  if (trip.phase === 'space') fly(trip, input, dt);
  else if (trip.phase === 'approach' || trip.phase === 'reentry') {
    const { ship } = trip, body = bodyOf(trip.goal), way = aim(between(ship, body));
    ship.yaw = wrap(ship.yaw + wrap(way.yaw - ship.yaw) * (1 - Math.exp(-3 * dt)));
    ship.pitch += (way.pitch - ship.pitch) * (1 - Math.exp(-3 * dt));
    const ahead = heading(ship), step = Math.min(ship.speed * dt, Math.max(0, gapTo(ship, body) - 3));
    for (const axis of ['x', 'y', 'z']) ship[axis] += ahead[axis] * step;
  }
  if (trip.phase === before && trip.at >= phaseTime(trip)) enter(trip, after[trip.phase]);
  return trip.phase === before ? null : trip.phase;
}
// 화면을 덮는 정도. 장면을 갈아타는 순간을 가린다.
export function veil(trip) {
  const left = phaseTime(trip) - trip.at, long = trip.steady ? .5 : 1.1, near = value => clamp(1 - value / long, 0, 1);
  if (trip.phase === 'launch' || trip.phase === 'approach' || trip.phase === 'takeoff' || trip.phase === 'reentry') return near(left);
  if (trip.phase === 'space' || trip.phase === 'landing' || trip.phase === 'touchdown') return near(trip.at);
  return 0;
}
// 땅에서 뜬 높이. 천천히 떠올라 빨라지고, 내릴 때는 거꾸로 느려진다.
export const climbAt = k => 78 * k * k * (.35 + .65 * k);
export const sinkAt = (k, high) => high * (1 - k) ** 2.4;

// 달까지의 실제 거리(38만 km)로 바꾸어 보여 준다
const whole = Math.hypot(moon.x - earth.x, moon.y - earth.y, moon.z - earth.z) - earth.r - moon.r - 2 * reach;
export const kilometres = trip => Math.round(clamp((gapTo(trip.ship, bodyOf(trip.goal)) - reach) / whole, 0, 1.2) * 384400 / 1000) * 1000;

// 옥토끼 둘이 번갈아 떡을 찧는다. 한 마리가 내리칠 때 다른 한 마리는 공이를 든다.
export const poundBeat = 1.7;
export function pound(time, who) {
  const k = ((time / poundBeat + who * .5) % 1 + 1) % 1;
  if (k < .55) { const u = k / .55; return Math.sin(u * Math.PI / 2) ** 1.4; }       // 느긋하게 들어 올리고
  if (k < .66) return 1;
  if (k < .78) return 1 - ((k - .66) / .12) ** 2;                                       // 빠르게 내리친다
  return .06 * Math.sin((k - .78) / .22 * Math.PI);                                     // 떡이 공이를 살짝 붙든다
}
export const poundsBy = time => Math.floor(time / poundBeat + 1 - .78) + Math.floor(time / poundBeat + 1.5 - .78);

// 헬기와 차가 둘 다 땅에 나란히 서 있으면 합체할 수 있다
export function canMerge(car, heli) {
  if (!car || !heli || car.mode !== 'land' || heli.mode !== 'land') return false;
  return Math.abs(car.speed) < 1.5 && Math.abs(car.y - heli.y) < 1.2 && Math.hypot(car.x - heli.x, car.z - heli.z) < 8.5;
}
