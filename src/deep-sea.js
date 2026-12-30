// 바닷속의 모양과 바다 생물이 헤엄치는 계산. 화면과 떼어 두어 따로 시험한다.
// 섬은 커다란 바다거북의 등이다. 거북이는 가만히 떠 있고 그 밑으로 지나갈 수 있다.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (value, from, to) => { const t = clamp((value - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
const turnBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// 해저의 높이. src/undersea.js의 셰이더가 같은 식(seabedShape)으로 그린다.
export const seabedAt = (x, z) => -19 + 1.3 * Math.sin(x * .061 + 1.3 * Math.sin(z * .043)) + 1.0 * Math.sin(z * .083 + .7) + .3 * Math.sin(x * .23 + z * .19);
export const seabedShape = `float seabedAt(vec2 p) {
  return -19.0 + 1.3 * sin(p.x * .061 + 1.3 * sin(p.y * .043)) + sin(p.y * .083 + .7) + .3 * sin(p.x * .23 + p.y * .19);
}`;

// 등딱지 옆면(해안선에 대한 비율, 높이)은 scripts/blender/island_turtle.py, 배는 scripts/blender/undersea.py와 같다.
const rim = [[1.030, .5], [1.030, -.12], [1.067, -.47], [1.105, -1.12], [1.142, -2.06], [1.166, -3.04], [1.166, -3.80], [1.137, -4.30], [1.085, -4.72], [1.02, -5.08], [.92, -5.42]];
const edge = .92, brink = -5.42, belly = 2.4;
export const bellyAt = ratio => brink - belly * Math.sqrt(Math.max(0, 1 - (ratio / edge) ** 2));
const outline = angle => 1 + .045 * Math.sin(angle * 3 + .5) + .025 * Math.sin(angle * 7 - .8);
export function shoreRatio(x, z) {
  const u = x / 25.7, v = z / 25.5;
  return Math.hypot(u, v) / outline(Math.atan2(v, u));
}
function shellGap(x, y, z) {
  const ratio = shoreRatio(x, z);
  if (y < brink) return ratio < edge ? bellyAt(ratio) - y : Math.hypot((ratio - edge) * 25.6, brink - y);
  const i = Math.max(1, rim.findIndex(([, height]) => height <= y)), [ra, ya] = rim[i - 1], [rb, yb] = rim[i];
  return (ratio - mix(ra, rb, clamp((y - ya) / (yb - ya), 0, 1))) * 25.6;
}
// 물 밑에서 거북이의 머리와 지느러미발이 있는 자리(src/island-turtle.js의 rest 자세). [x, y, z, 반지름 셋]
export const restingLimbs = [[1.4, -4.6, 36, 4.3, 3.7, 6.6], [1.0, -4.8, 28.6, 3.2, 3.0, 4]];
for (const side of [-1, 1]) {
  for (const [x, z, reach] of [[27.8, 15.1, 4.2], [32.9, 15.4, 3.6], [36.2, 14.1, 2.4]]) restingLimbs.push([side * x, -4.7, z, reach, 1.9, reach]);
  restingLimbs.push([side * 22.6, -4.7, -18, 2.6, 1.3, 2.6]);
}
function limbGap(x, y, z) {
  let gap = Infinity;
  for (const [cx, cy, cz, rx, ry, rz] of restingLimbs) {
    const u = (x - cx) / rx, v = (y - cy) / ry, w = (z - cz) / rz, k = Math.hypot(u, v, w);
    gap = Math.min(gap, k < 1e-4 ? -Math.min(rx, ry, rz) : k * (k - 1) / Math.hypot(u / rx, v / ry, w / rz));
  }
  return gap;
}

// gap은 가장 가까운 단단한 것까지의 대략적인 거리(안쪽은 음수), away는 그것에서 멀어지는 방향이다.
export function createDeep(seaLevel) {
  // gap은 다른 섬이 더해지면 바뀔 수 있어, 언제나 deep에 붙은 것을 부른다
  const deep = {
    seaLevel, gap: (x, y, z) => Math.min(shellGap(x, y, z), limbGap(x, y, z), y - seabedAt(x, z)),
    // 잠수할 만큼 깊은 바다인지
    open: (x, z) => deep.gap(x, seaLevel - 1.4, z) > 1,
    away(x, y, z) {
      const e = .05, { gap } = deep, dx = gap(x + e, y, z) - gap(x - e, y, z), dy = gap(x, y + e, z) - gap(x, y - e, z), dz = gap(x, y, z + e) - gap(x, y, z - e);
      const long = Math.hypot(dx, dy, dz) || 1;
      return [dx / long, dy / long, dz / long];
    }
  };
  return deep;
}

// 몸을 단단한 것에서 clear만큼 떼어 놓는다. 부딪친 세기(0~1)를 돌려준다.
export function keepClear(deep, body, clear) {
  let hard = 0;
  for (let i = 0; i < 3; i++) {
    const short = clear - deep.gap(body.x, body.y, body.z);
    if (short <= 0) break;
    const [x, y, z] = deep.away(body.x, body.y, body.z);
    body.x += x * short; body.y += y * short; body.z += z * short;
    hard = Math.max(hard, -(x * Math.sin(body.yaw) + z * Math.cos(body.yaw)));
  }
  return hard;
}

// ---- 바다 생물
const fract = value => value - Math.floor(value);
export const hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

// 물고기 떼는 섬 거북이 둘레를 돈다. radius는 앞발 끝(38)보다 멀거나 배 밑이라 몸에 닿지 않는다.
export const schools = [
  { kind: 0, count: 90, radius: 47, height: -5, sway: 2.0, pace: .040, size: .46, spread: [2.6, 1.1, 4.2] },
  { kind: 0, count: 70, radius: 13, height: -11.4, sway: 1.0, pace: -.11, size: .42, spread: [2.0, .9, 3.6] },
  { kind: 1, count: 34, radius: 44, height: -14.5, sway: .8, pace: -.030, size: .50, spread: [2.2, 1.0, 2.6] },
  { kind: 1, count: 30, radius: 57, height: -13.2, sway: 1.1, pace: .026, size: .54, spread: [2.4, 1.1, 2.6] },
  { kind: 2, count: 26, radius: 51, height: -9.6, sway: 1.6, pace: -.034, size: .82, spread: [2.4, 1.2, 3.4] },
  { kind: 2, count: 20, radius: 20, height: -14.2, sway: .8, pace: .075, size: .74, spread: [1.8, .8, 2.8] }
];
// 어디서든 물고기가 보이도록, 잠수한 차에서 조금 떨어져 느긋하게 따라오는 떼. 거북이나 바닥에 가까우면 비켜 간다.
export const companions = [
  { kind: 1, count: 26, radius: 6.5, height: .8, sway: .7, pace: .16, size: .40, spread: [1.6, .8, 2.0] },
  { kind: 0, count: 44, radius: 9, height: 2.0, sway: 1.0, pace: -.13, size: .36, spread: [1.8, .8, 3.0] }
];
export function companionCenter(school, index, time, anchor, deep) {
  const center = schoolCenter(school, index, time);
  center.x += anchor.x; center.z += anchor.z; center.y = Math.min(center.y + anchor.y, deep.seaLevel - 2.4);
  keepClear(deep, center, 1.8);
  return center;
}
export function schoolCenter(school, index, time) {
  const angle = index * 2.4 + time * school.pace;
  const radius = school.radius + 2.2 * Math.sin(time * .11 + index * 1.7);
  return { x: Math.sin(angle) * radius, y: school.height + school.sway * Math.sin(time * .17 + index), z: Math.cos(angle) * radius,
    yaw: angle + (school.pace > 0 ? Math.PI / 2 : -Math.PI / 2) };
}
// 다가오는 것(threat)에서 갈라져 비켜난다. fish는 { x, y, z, yaw, dodge:[x, y, z] }이고 자리를 고쳐 쓴다.
export function swimFish(fish, school, center, n, time, threat, dt) {
  const a = hash(n, 1), b = hash(n, 2), c = hash(n, 3);
  const across = (a * 2 - 1) * school.spread[0] + .35 * Math.sin(time * (.5 + b) + n);
  const along = (c * 2 - 1) * school.spread[2] + .5 * Math.sin(time * (.3 + a * .4) + n * 2.1);
  const up = (b * 2 - 1) * school.spread[1] + .25 * Math.sin(time * (.6 + c) + n * .7);
  const sin = Math.sin(center.yaw), cos = Math.cos(center.yaw);
  const x = center.x + across * cos + along * sin, y = center.y + up, z = center.z - across * sin + along * cos;
  let push = [0, 0, 0];
  if (threat) {
    const dx = x + fish.dodge[0] - threat.x, dy = y + fish.dodge[1] - threat.y, dz = z + fish.dodge[2] - threat.z;
    const far = Math.hypot(dx, dy, dz) || 1, fear = 1 - smooth(far, .8, 3.4);
    push = [dx, dy * .6, dz].map((v, i) => fish.dodge[i] * .9 + v / far * fear * 3.2).map(v => clamp(v, -3.4, 3.4));
    if (!fear) push = [0, 0, 0];
  }
  const ease = 1 - Math.exp(-(push[0] || push[2] ? 5 : .8) * dt);
  const before = [fish.x, fish.z];
  for (let i = 0; i < 3; i++) fish.dodge[i] += (push[i] - fish.dodge[i]) * ease;
  fish.x = x + fish.dodge[0]; fish.y = Math.max(y + fish.dodge[1], seabedAt(x, z) + .4); fish.z = z + fish.dodge[2];
  const mx = fish.x - before[0], mz = fish.z - before[1], going = Math.hypot(mx, mz);
  if (going > 1e-4 && going < 2) fish.yaw += turnBetween(fish.yaw, Math.atan2(mx, mz)) * (1 - Math.exp(-6 * dt));
  else if (going >= 2) fish.yaw = center.yaw;
}

// 상어는 둘레를 순찰하다가 가까이 온 것을 한동안 맴돌고 흥미를 잃는다. 부딪쳐 오지는 않는다.
export const createShark = index => {
  const angle = index * 2.3 + .4;
  return { x: Math.sin(angle) * 52, y: -9, z: Math.cos(angle) * 52, yaw: angle + Math.PI / 2, pitch: 0, bank: 0, speed: 2.2, beat: index * 2, index, curious: 0, bored: 0 };
};
export function swimShark(shark, deep, target, time, dt) {
  const { index } = shark;
  const far = target ? Math.hypot(target.x - shark.x, target.y - shark.y, target.z - shark.z) : Infinity;
  shark.bored = Math.max(0, shark.bored - dt);
  if (far < 13 && !shark.bored) shark.curious = Math.min(1, shark.curious + dt * .7);
  else shark.curious = Math.max(0, shark.curious - dt * .5);
  shark.watched = shark.curious ? (shark.watched ?? 0) + dt : 0;
  if (shark.watched > 16) { shark.bored = 22; shark.watched = 0; }
  let goal;
  if (shark.curious > .3 && !shark.bored) {
    const around = Math.atan2(shark.x - target.x, shark.z - target.z) + .7;      // 둘레를 앞서 돌 자리
    goal = [target.x + Math.sin(around) * 4.6, target.y + .8 * Math.sin(time * .4 + index), target.z + Math.cos(around) * 4.6];
  } else {
    const angle = Math.atan2(shark.x, shark.z) + .28, radius = 50 + 6 * Math.sin(time * .05 + index * 2);
    goal = [Math.sin(angle) * radius, -9 + 3.4 * Math.sin(time * .09 + index * 1.9), Math.cos(angle) * radius];
  }
  const wish = 2.0 + 1.5 * shark.curious + (far < 16 && target ? Math.min(3, Math.abs(target.speed) * .4) * shark.curious : 0);
  shark.speed += clamp(wish - shark.speed, -2 * dt, 2 * dt);
  const swing = clamp(turnBetween(shark.yaw, Math.atan2(goal[0] - shark.x, goal[2] - shark.z)) * 1.6, -.95, .95);
  shark.yaw += swing * dt;
  shark.bank += (-swing * .45 - shark.bank) * (1 - Math.exp(-2.5 * dt));
  const climb = clamp((goal[1] - shark.y) * .45, -1.1, 1.1);
  shark.pitch += (-climb / Math.max(2, shark.speed) * .8 - shark.pitch) * (1 - Math.exp(-2 * dt));
  shark.x += Math.sin(shark.yaw) * shark.speed * dt; shark.z += Math.cos(shark.yaw) * shark.speed * dt; shark.y += climb * dt;
  shark.y = Math.min(shark.y, deep.seaLevel - 1.6);
  keepClear(deep, shark, 1.5);
  if (target) {                                       // 몸이 닿기 전에 비켜 간다
    const dx = shark.x - target.x, dy = shark.y - target.y, dz = shark.z - target.z, close = Math.hypot(dx, dy, dz) || 1;
    if (close < 2.6) { const out = (2.6 - close) * (1 - Math.exp(-5 * dt)) / close; shark.x += dx * out; shark.y += dy * out; shark.z += dz * out; }
  }
  shark.beat += dt * (1.6 + shark.speed * 1.15);
}

// 어미 고래와 새끼. 거북이 앞발과 머리 바깥을 크게 돈다.
export function whaleAt(time, calf = false) {
  const angle = time * .026 + 1.1 - (calf ? .11 : 0), radius = 59 + 4 * Math.sin(angle * 2) - (calf ? 5.5 : 0);
  const height = at => -8.4 + 2.6 * Math.sin(at * 3) + (calf ? 1.9 : 0);
  return { x: Math.sin(angle) * radius, y: height(angle), z: Math.cos(angle) * radius, yaw: angle + Math.PI / 2 - .06 * Math.cos(angle * 2) * 2,
    pitch: -Math.atan(7.8 * Math.cos(angle * 3) / radius) };
}
// 고래의 몸통(길이 방향 알약)에서 떨어지게 민다.
export function besideWhale(body, whale, size) {
  const sin = Math.sin(whale.yaw), cos = Math.cos(whale.yaw), dx = body.x - whale.x, dy = body.y - whale.y, dz = body.z - whale.z;
  const along = clamp(dx * sin + dz * cos, -6 * size, 5.4 * size), ox = dx - along * sin, oz = dz - along * cos;
  const far = Math.hypot(ox, dy, oz) || 1, short = 1.75 * size + .75 - far;
  if (short <= 0) return false;
  body.x += ox / far * short; body.y += dy / far * short; body.z += oz / far * short;
  return true;
}
