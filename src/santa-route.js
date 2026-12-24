// 산타 썰매가 나는 길. 섬 한 바퀴 → 건물 사이 → 달까지. 거리 s로 자리를 돌려준다(three.js 없이 계산해 시험한다).
// 섬 위의 길은 섬 좌표이고, 달 앞을 지나는 길은 보는 사람과 달 사이에 놓여 어디서 보든 보름달을 가로지른다.
const trail = [
  [-50, 26, -82], [-34, 19, -48], [-18, 13.6, -26], [-1, 12.4, -20.5], [16, 11.4, -18.5], [25.4, 9.6, -8], [26.5, 7.4, 6], [17.5, 6.2, 17.5], [4, 6.6, 22.5], [-10, 6.2, 22],
  [-22.5, 6.2, 14.5], [-26, 5.6, 4], [-24.9, 4.3, -1.6], [-21, 3.1, -2], [-16.8, 2.1, -1.2], [-14.1, 1.8, 2.2], [-13.8, 1.8, 6], [-11.4, 2, 9.7],
  [-6.6, 2.1, 9.6], [-3.7, 1.9, 5.6], [-3.9, 1.8, 0], [-3.7, 2.4, -5.2], [-2.6, 4.5, -8.6], [.6, 5.9, -8.6], [3.1, 4.4, -7.2], [3.8, 2.4, -3.8],
  [3.2, 1.8, .6], [3.2, 1.8, 6.4], [5.8, 2, 10.5], [10.6, 2.1, 9.9], [13, 2, 5.8], [13.2, 2.3, 0], [14.8, 4, -6.2], [20.4, 6.4, -7.2],
  [23.6, 7.6, -.5], [20.6, 7.8, 9.8], [10, 7.6, 12.8], [-3, 7.4, 11.4], [-14.5, 7.6, 9], [-22.4, 9.4, 1.5], [-27, 12, -9]
];
const AHEAD = 118, SIDE = .30, LEAVE = .62;      // 보는 사람과의 거리, 달 왼쪽·오른쪽으로 벌어진 각도
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = a => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };

function spline(points, t) {
  const i = Math.min(points.length - 2, Math.floor(t)), k = t - i;
  const at = j => j < 0 ? add(points[0], add(points[0], points[1], -1)) : j >= points.length
    ? add(points.at(-1), add(points.at(-1), points.at(-2), -1)) : points[j];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k ** 3));
}

export function createRoute() {
  const table = [{ s: 0, t: 0 }];
  let before = spline(trail, 0), length = 0;
  for (let i = 1; i <= (trail.length - 1) * 40; i++) {
    const p = spline(trail, i / 40);
    length += Math.hypot(...add(p, before, -1));
    table.push({ s: length, t: i / 40 });
    before = p;
  }
  const island = length, end = trail.at(-1), leaving = unit(add(spline(trail, trail.length - 1), spline(trail, trail.length - 1.02), -1));
  const across = AHEAD * (SIDE + LEAVE);
  // 달 앞에 들어서기까지의 길이는 보는 자리에 따라 달라지므로, 첫 화면에서 잰 길이로 고정하고 그 안에서 나눈다.
  const outward = 118;

  function onIsland(s) {
    let low = 0, high = table.length - 1;
    while (high - low > 1) { const mid = (low + high) >> 1; if (table[mid].s <= s) low = mid; else high = mid; }
    const a = table[low], b = table[high];
    return spline(trail, a.t + (b.t - a.t) * Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))));
  }
  function facing(eye, moon) {
    const forward = unit([moon.x - eye.x, moon.y - eye.y, moon.z - eye.z]);
    const right = unit([-forward[2], 0, forward[0]]);
    const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
    return { eye: [eye.x, eye.y, eye.z], forward, right, up };
  }
  const crossing = ({ eye, forward, right, up }, angle) => {
    const away = AHEAD * (1 + Math.max(0, angle - .16) * .5);
    return add(add(add(eye, forward, away * Math.cos(angle)), right, away * Math.sin(angle)), up, away * (.10 * angle - .012));
  };
  function outwardAt(k, view) {
    const to = crossing(view, -SIDE), into = unit(add(crossing(view, -SIDE + .01), to, -1));
    const [p, q] = [add(end, leaving, 34), add(to, into, -34)], r = 1 - k;
    return end.map((_, i) => r ** 3 * end[i] + 3 * r * r * k * p[i] + 3 * r * k * k * q[i] + k ** 3 * to[i]);
  }
  let known = null, marks = null;
  function measured(eye, moon) {                    // 달로 가는 굽은 길도 같은 빠르기로 가도록 거리표를 만든다
    const key = [eye.x, eye.y, eye.z, moon.x, moon.z].map(v => v.toFixed(2)).join();
    if (key !== known) {
      known = key;
      const view = facing(eye, moon);
      marks = [0];
      let last = outwardAt(0, view);
      for (let i = 1; i <= 60; i++) { const p = outwardAt(i / 60, view); marks.push(marks[i - 1] + Math.hypot(...add(p, last, -1))); last = p; }
    }
    return marks;
  }
  return {
    island, moon: island + outward + AHEAD * SIDE, length: island + outward + across,
    at(s, eye, moon) {
      let p;
      if (s <= island) p = s < 0 ? add(onIsland(0), unit(add(onIsland(1), onIsland(0), -1)), s) : onIsland(s);
      else {
        const view = facing(eye, moon), rest = s - island;
        if (rest >= outward) p = crossing(view, (rest - outward) / AHEAD - SIDE);
        else {
          const list = measured(eye, moon), goal = rest / outward * list[60];
          let i = 1;
          while (i < 60 && list[i] < goal) i++;
          p = outwardAt((i - 1 + (goal - list[i - 1]) / (list[i] - list[i - 1])) / 60, view);
        }
      }
      return { x: p[0], y: p[1], z: p[2] };
    }
  };
}

const ease = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// 거리에 따른 빠르기(1초에 가는 거리). 멀리서 빠르게 와서 섬 위는 천천히, 달 앞은 더 천천히 지난다.
export function pace(route, s) {
  const arrive = 21 - 12 * ease(s, 60, 130);
  const climb = 13 * ease(s, route.island - 45, route.island + 30);
  const slow = ease(s, route.moon - 48, route.moon - 14) * (1 - ease(s, route.moon + 12, route.moon + 40));
  return (arrive + climb) * (1 - slow) + 4.6 * slow;
}

// 선물을 떨어뜨리는 자리: 섬 위를 나는 동안 고르게
export function dropPoints(route) {
  const spots = [];
  for (let s = 62; s < route.island - 22; s += 11.5) {
    const { x, z } = route.at(s, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: -1 });
    if (Math.hypot(x / 22.5, z / 20.5) < 1) spots.push(s);
  }
  return spots;
}
