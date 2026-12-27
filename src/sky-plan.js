// 하늘섬의 자리와, 그 위 SBS 사옥의 벽·바닥·승강기. 화면과 떼어 두어 따로 시험한다.
// 안쪽 좌표(u, v, w)는 scripts/blender/sky_island.py와 같다: 윗면이 v=0, 정문이 +w, 사무동이 -u, 스튜디오동이 +u.
import { makeWay } from './hologram-plan.js?v=relay';
export const skyAt = { x: 92, y: 23, z: -262, yaw: -.62, reach: 50 };
const cos = Math.cos(skyAt.yaw), sin = Math.sin(skyAt.yaw);
export const toPlan = (x, z) => { const dx = x - skyAt.x, dz = z - skyAt.z; return [dx * cos - dz * sin, dx * sin + dz * cos]; };
export const toStage = (u, w) => [skyAt.x + u * cos + w * sin, skyAt.z - u * sin + w * cos];
export const nearSky = (x, z, more = 0) => Math.hypot(x - skyAt.x, z - skyAt.z) < skyAt.reach + more;

const F = 1.545;
export const levels = [
  { name: '1층 로비', v: 0 }, { name: '7층 구름다리', v: 6 * F }, { name: '옥상 헬리포트', v: 34 }
];
export const lift = { u: -10.35, w: 10.72, half: .48 };
// 승강기 앞문: 유리 네 짝이 둘씩 양옆으로 겹쳐 열린다. gate는 0이면 닫힘, 1이면 다 열림
export const liftDoor = lift.w - .54;
export function liftGate(gate, guest, cabin, riding, dt) {
  const open = !riding && guest && Math.abs(guest.v - cabin) < .1 && Math.abs(guest.u - lift.u) < 1 && guest.w > lift.w - 2.6;
  return Math.min(1, Math.max(0, gate + (open ? dt : -dt) / .5));
}
// 승강기 안에서 고를 수 있는 위층과 아래층
export function liftWays(v) {
  const at = levels.findIndex(level => Math.abs(level.v - v) < .6);
  return at < 0 ? null : { up: levels[at + 1] ?? null, down: levels[at - 1] ?? null };
}
export const plaza = { u: -2.7, w: 18.4, yaw: Math.PI }, parking = { u: 2.6, w: 18.6, yaw: Math.PI };
// 1층 뉴스 스튜디오: 부메랑형 테이블의 중심과 방 [u0, u1, w0, w1], 휘어진 LED 벽
export const studio = { u: 5.8, w: 1.6, room: [.95, 10.6, -3.9, 6.2], high: 2.9 };
export const screenWall = { u: 5.8, w: 1.2, r: 4.4, from: 205 * Math.PI / 180, to: 335 * Math.PI / 180, low: .1, high: 2.05 };
export const sideDoors = [-4.275, -1.125], doorLine = 6.5;
// 회전문: 양옆은 둥근 유리(가로축에서 bend 라디안까지), 앞뒤로 열려 있다
export const drum = { u: -2.7, w: 6.5, r: .96, high: 2.1, bend: .75 };
// 연못 가운데의 붉은 고리: 네모난 단면의 띠를 둥글게 말아 세운 조형물. 띠 너비 band, 두께 deep
export const redRing = { u: -10, w: 15.8, v: 1.65, r: 1.55, band: .36, deep: .3 };
// 연못 앞쪽에서 고리까지 놓은 디딤돌과 둥근 돌단, 고리의 아래 테두리. 밟는 높이이고 돌이 없으면 0이다.
export const ringDeck = { steps: { half: .62, from: 1, to: 3.2, high: .16 }, dais: { u: 1.15, w: 1.15, high: .3 } };
export function deckAt(u, w) {
  const du = Math.abs(u - redRing.u), dw = w - redRing.w, { steps, dais } = ringDeck;
  if (du < 1 && Math.abs(dw) < redRing.deep / 2) return redRing.v - redRing.r + redRing.band;
  if ((du / dais.u) ** 2 + (dw / dais.w) ** 2 < 1) return dais.high;
  return du < steps.half && dw > steps.from && dw < steps.to ? steps.high : 0;
}
// 옥상 헬리포트. 취재헬기는 계단 쪽에 문을 두고 옆으로 선다.
export const helipad = { u: -10.35, w: -11.7, r: 4, v: 35.5, yaw: Math.PI / 2 };
const pad = { u: -10.35, w: -11.4, r: 4, v: 35.5 };

// 섬 가장자리(sky_island.py의 rim)와 아래 테라스, 거꾸로 선 바위
const middle = 3;
export const rimAt = a => 25 * (1 + .035 * Math.sin(3 * a + .6) + .022 * Math.sin(5 * a + 2.1) + .012 * Math.sin(9 * a));
export const terraceAt = a => rimAt(a) + 3.1 + .35 * Math.sin(4 * a + 1);
const around = (u, w) => [Math.atan2(w - middle, u), Math.hypot(u, w - middle)];

// 벽: [u0, u1, v0, v1, w0, w1]
export const seven = 6 * F;
// 구름다리 건너편의 편집실 여섯 칸(scripts/blender/sky_suite.py): 복도 양옆에 셋씩, 칸의 가운데와 문의 자리
const hallway = { u0: .8, u1: 11.28, w0: 1.675, w1: 3.125 }, half = { u: 1.65, w: 1.575 };
export const suites = [2.8, 6.2, 9.6].flatMap(u => [
  { u, w: .1, turn: 0, door: { u: u - .95, w: 1.725 } }, { u, w: 4.7, turn: Math.PI, door: { u: u + .95, w: 3.075 } }
]);
const suiteWalls = suites.flatMap(({ u, w, turn, door }) => {
  const s = turn ? -1 : 1, span = (a, b) => [Math.min(w + s * a, w + s * b), Math.max(w + s * a, w + s * b)], wide = (a, b) => [Math.min(u + s * a, u + s * b), Math.max(u + s * a, u + s * b)];
  const low = seven - .1, high = 7 * F - .08;
  return [
    [...wide(-1.75, -1.65), low, high, ...span(-1.6, 1.6)], [...wide(1.65, 1.75), low, high, ...span(-1.6, 1.6)], [...wide(-1.7, 1.7), low, high, ...span(-1.7, -1.55)],
    [...wide(-1.7, -1.25), low, high, ...span(1.575, 1.675)], [...wide(-.65, 1.7), low, high, ...span(1.575, 1.675)], [...wide(-1.25, -.65), seven + 1.14, high, ...span(1.575, 1.675)],
    [...wide(-1.24, 1.24), low, seven + .75, ...span(-1.4, -.66)], [...wide(.92, 1.6), low, seven + .92, ...span(1.08, 1.6)]        // 책상, 장비장
  ];
});
// 편집실 문은 다가가면 안쪽으로 열린다. doors는 문마다 열린 정도
export function swingDoors(doors, guest, dt) {
  suites.forEach(({ door }, i) => {
    const near = guest && Math.abs(guest.v - seven) < 1 && Math.hypot(guest.u - door.u, guest.w - door.w) < 1.05;
    doors[i] = Math.min(1, Math.max(0, doors[i] + (near ? dt : -dt) / .45));
  });
}
const walls = [
  // 사무동: 남쪽 유리, 1층 안쪽 벽, 승강기 앞을 비운 동쪽 코어, 1층과 7층 사이·7층과 옥상 사이는 통째로 막는다
  [-14.6, -14.3, 0, 33.9, -9.9, 9], [-14.4, -6.25, 0, 3.12, -10, .02], [-14.4, -11, 0, 33.9, 6.5, 9.1], [-9.7, -6.2, 0, 33.9, 6.5, 9.1],
  [-6.5, -6.2, 0, 3.1, 5.4, 6.6], [-13.95, -13.1, 0, 1, .95, 5.25], [-14.4, -6.25, 3.05, seven - .1, -10, 6.5], [-14.4, -6.25, 7 * F - .08, 33.9, -10, 6.5],
  // 7층 사무 공간: 안쪽 벽, 아트리움 쪽 유리(구름다리 문은 비운다), 책상과 회의 탁자
  [-14.4, -6.25, seven - .1, 7 * F, -10, -1], [-6.45, -6.2, seven - .1, 7 * F, -1, 1.95], [-6.45, -6.2, seven - .1, 7 * F, 2.85, 6.6],
  [-14, -11.95, seven - .1, seven + .6, -.8, 5.7], [-9.3, -7.7, seven - .1, seven + .6, 3.95, 5.75], [-13.9, -6.7, seven - .1, seven + .6, -1, -.68],
  // 카페의 소파, 7층 보도국 데스크와 복사기·정수기
  [-10.75, -7.65, 0, .6, 0, .68], [-9.85, -8.05, seven - .1, seven + .8, .62, 1.48], [-9.4, -8.9, seven - .1, seven + .6, 5.95, 6.5], [-8.65, -7.6, seven - .1, seven + .7, 6.1, 6.5],
  // 진입로의 돌 벤치
  ...[-5.6, .2].flatMap(u => [10.7, 13.3, 15.9].map(w => [u - .18, u + .18, 0, .36, w - .65, w + .65])),
  // 승강기 통로의 유리
  [4, 7.6, 0, .62, 5.2, 6.2],                                  // 스튜디오 뒤쪽 무인 부조정실의 조종대
  [-11.08, -10.97, 0, 36, 9, 11.45], [-9.73, -9.62, 0, 36, 9, 11.45], [-11, -9.7, 0, 36, 11.24, 11.45],
  // 아트리움 앞뒤 유리와 문 위
  [-6.3, -4.76, 0, 16, 6.44, 6.56], [-.64, .9, 0, 16, 6.44, 6.56], [-4.76, -.64, 2.0, 16, 6.44, 6.56], [-6.3, .9, 0, 16, -1.66, -1.54],
  // 스튜디오동, 대나무 화단과 긴 의자, 안내대, 게이트
  [.78, .95, 0, 12.4, -13.4, 1.93], [.78, .95, 0, 12.4, 2.87, 5.2], [.78, .95, 0, seven - .1, 1.93, 2.87], [.78, .95, seven + 1.3, 12.4, 1.93, 2.87], [.78, .95, 0, 12.4, 6.1, 12.6], [.78, .95, 1.5, 12.4, 5.2, 6.1],
  [.95, 10.6, 2.9, seven - .1, -3.9, 6.2], [.95, 10.6, 7 * F - .08, 12.4, -3.9, 6.2],
  [.95, 10.6, 0, 12.4, -13.4, -3.9], [.95, 10.6, 0, 12.4, 6.2, 12.6], [10.6, 13.1, 0, seven - .1, -13.4, 12.6], [10.6, 13.1, 7 * F - .08, 12.4, -13.4, 12.6], [11.28, 13.1, seven - .1, 7 * F, -13.4, 12.6],
  [.95, 1.12, seven - .1, 7 * F, 1.6, 1.86], [.95, 1.12, seven - .1, 7 * F, 2.94, 3.2], ...suiteWalls,
   [-.06, .9, 0, .9, -1.4, 4.9], [-.74, -.06, 0, .5, -1.2, .4], [-.74, -.06, 0, .5, .7, 4.5],
  [-4.2, -1.2, 0, .6, .2, .95], ...[-12.4, -11.08, -9.62, -8.3].map(u => [u - .06, u + .06, 0, .5, 5.5, 6.3]),
  // 구름다리 난간
  [-6.3, .9, seven - .1, seven + .6, 1.93, 1.99], [-6.3, .9, seven - .1, seven + .6, 2.81, 2.87],
  // 옥상: 난간, 기계실, 철탑, 계단 난간
  [-14.5, -14.2, 34, 34.5, -9.9, 9], [-6.5, -6.2, 34, 34.5, -9.9, 9], [-14.4, -11, 34, 34.5, 8.8, 9.1], [-9.7, -6.3, 34, 34.5, 8.8, 9.1],
  [-14.4, -11.21, 34, 34.5, -10, -9.7], [-9.49, -6.3, 34, 34.5, -10, -9.7],
  [-12, -8.7, 34, 35.5, -1.45, 2.05], [-13.85, -12.65, 34, 34.9, -9.15, -5.9], [-11.05, -9.65, 34, 47.5, 3.95, 5.35], [-11.27, -11.17, 34, 35.9, -7.45, -5.2], [-9.53, -9.43, 34, 35.9, -7.45, -5.2],
  // 붉은 고리를 세로로 잘게 나눈 위아래 토막
  ...Array.from({ length: 17 }, (_, i) => {
    const { u, w, v, r, band, deep } = redRing, wide = 2 * r / 17, u0 = u - r + i * wide;
    const far = Math.min(Math.abs(u0 - u), Math.abs(u0 + wide - u)), outer = Math.sqrt(r * r - far * far), inner = Math.sqrt(Math.max(0, (r - band) ** 2 - (far + wide) ** 2));
    return [[u0, u0 + wide, v - outer, v - inner, w - deep / 2, w + deep / 2], [u0, u0 + wide, v + inner, v + outer, w - deep / 2, w + deep / 2]];
  }).flat()
];
const ringWalls = walls.slice(-34);
// 기둥: [u, w, 반지름, v0, v1]
const pines = [[9.6, 15.6], [13.2, 14.8], [16.6, 9], [8.4, 19.4], [12.2, 18.4], [-17.6, 5.4], [-17.4, 12], [17.4, 1.6], [-18.6, -3.6]];
export const cafeTables = [[-11.4, 2], [-11.6, 4.4], [-7.9, 4.8], [-9.4, 2.9]];
const posts = [
  ...[-5, -3.47, -1.93, -.4].map(u => [u, 7.25, .09, 0, 4]), ...[2.2, 4.3].map(w => [-6.36, w, .18, 0, 3.1]),
  [3, 2.1, .4, 0, .7], [8.6, 2.1, .4, 0, .7],       // 스튜디오 모니터
  [-9.2, 1.12, .24, 0, .4], [-5.75, -1, .24, 0, .5], [-5.75, -.05, .24, 0, .5], [-5.2, -.52, .2, 0, .4], [-5.58, 1.8, .3, 0, 1.3], [-5.72, 7.55, .27, 0, .8], [.32, 7.55, .27, 0, .8],      // 로비 탁자·안락의자·안내판, 현관 화분
  ...cafeTables.map(([u, w]) => [u, w, .4, 0, .6]),
  ...[[-6.75, 0, .35], [-14, 0, 5.75], [-6.65, seven, 6.2], [-14, seven, 6.1]].map(([u, v, w]) => [u, w, .2, v, v + .9]),      // 화분
  ...[-5.6, .2].flatMap(u => [9.4, 12, 14.6, 17.2].map(w => [u, w, .18, 0, 1.7])),
  [3.5, -18.4, 2.4, -3, 20], ...pines.map(([u, w]) => [u, w, .24, 0, 3]),
  ...[-4.6, -2, .8, 3.4].flatMap(w => [-14.05, -6.65].map(u => [u, w, .1, 34, 36.7]))
];
export const pond = { u: -10, w: 15.8 };
const inPond = (u, w) => Math.hypot((u - pond.u) / 4.3, (w - pond.w) / 2.9) < 1 || (() => {      // 연못과 폭포로 가는 물길
  const [a, r] = around(u, w);
  return r > 16.5 && Math.abs(a - fallAngle) * r < .95;
})();
export const fallAngle = Math.atan2(pond.w - middle, pond.u);

const inside = ([u0, u1, , , w0, w1], u, w, more = 0) => u > u0 - more && u < u1 + more && w > w0 - more && w < w1 + more;
const inShaft = (u, w) => u > -11 && u < -9.7 && w < 11.25;                            // 승강기 앞 통로와 승강기
const onRoof = (u, w) => u > -14.4 && u < -6.3 && w > -9.9 && w < 9 || inShaft(u, w) && w > 8.8;
const onSeven = (u, w) => u > -14.3 && u < -6.2 && w > -1 && w < 6.5 || inShaft(u, w) && w > 6.4 || u > -6.5 && u < 1.2 && w > 1.95 && w < 2.85
  || u > hallway.u0 && u < hallway.u1 && w > hallway.w0 && w < hallway.w1 || suites.some(suite => Math.abs(u - suite.u) < half.u && Math.abs(w - suite.w) < half.w + .1);

// 스튜디오의 휘어진 것들: LED 벽과 그 뒤, 앵커 테이블
const inStudio = (u, v, w) => v < studio.high && u > studio.room[0] && u < studio.room[1] && w > studio.room[2] && w < studio.room[3];
const onSet = (u, v, w, more = 0) => {
  if (!inStudio(u, v, w)) return false;
  if (w < -.6 + more && Math.hypot(u - screenWall.u, w - screenWall.w) > screenWall.r - .06 - more) return true;
  const r = Math.hypot(u - studio.u, w - studio.w);
  return v < .35 + more && r > 2.03 - more && r < 2.72 + more && studio.w - w > (Math.abs(u - studio.u) - more) * .966;
};
// 회전문의 옆유리와 가운데 기둥
const onDrum = (u, v, w, more = 0) => {
  const du = Math.abs(u - drum.u), dw = Math.abs(w - drum.w), r = Math.hypot(du, dw);
  return v > -.5 && v < drum.high && (r < .06 + more || Math.abs(r - drum.r) < .05 + more && Math.atan2(dw, du) < drum.bend);
};
// 스튜디오에서 앵커나 로봇 카메라와 겹친 사람을 옆으로, 회전문에 들어선 사람을 가운데 기둥 옆으로 비켜 보낸다. 들어갈 때와 나올 때 모두 오른쪽으로 돈다.
export function usher(person, dt) {
  if (!nearSky(person.x, person.z)) return;
  const [u, w] = toPlan(person.x, person.z), v = person.y - skyAt.y, aside = Math.abs(v) < 1 && (makeWay(guests.host, u, w, dt) ?? guests.robots.map(robot => makeWay(robot, u, w, dt, .36)).find(Boolean));
  if (aside) { if (!shut(aside[0], v, aside[1])) [person.x, person.z] = toStage(...aside); return; }
  const du = u - drum.u, dw = w - drum.w, r = Math.hypot(du, dw);
  if (Math.abs(person.y - skyAt.y) > 1 || r > 1.25 || Math.abs(du) > .8) return;
  const side = Math.abs(du) > .12 ? Math.sign(du) : dw > 0 ? 1 : -1, gap = side * .45 - du;
  [person.x, person.z] = toStage(u + Math.sign(gap) * Math.min(Math.abs(gap), 3 * dt), w);
}
// 회전문 날개의 각도. 비었을 때는 천천히 돌고, 사람이 들어서면 그 사람을 날개 사이에 두고 함께 돈다.
export function turnDrum(angle, guest, dt) {
  const du = guest ? guest.u - drum.u : 9, dw = guest ? guest.w - drum.w : 9;
  if (!guest || guest.v > 1 || Math.hypot(du, dw) > 1.25) return angle + .5 * dt;
  const off = angle + Math.atan2(dw, du), gap = off - Math.round(off / (Math.PI / 2)) * Math.PI / 2;
  return angle - gap * (1 - Math.exp(-16 * dt));
}
// 홀로그램 앞을 걷는 앵커의 지금 자리(hologram-show.js가 적는다)
export const guests = { host: null, robots: [] };
// 앵커가 서는 자리: 테이블과 LED 벽 사이
export const onAir = (u, w, v) => inStudio(u, v, w) && v > -.5 && Math.abs(u - studio.u) < 1.7 && w < studio.w - 2.4 && Math.hypot(u - studio.u, w - studio.w) > 2.7;

// 높이 v에 선 사람의 발밑 바닥. 없으면 -Infinity
export function floorAt(u, v, w) {
  if (v > 33.4) {
    if (Math.hypot(u - pad.u, w - pad.w) < pad.r && v > 34.9) return pad.v;
    if (u > -11.15 && u < -9.55 && w < -5.25 && w > -7.8) return 34 + 1.5 * Math.min(1, (-5.25 - w) / 2.16);
    if (onRoof(u, w)) return 34;
    return -Infinity;
  }
  if (v > 6 * F - .6 && v < 6 * F + 2.4) return onSeven(u, w) ? 6 * F : -Infinity;
  const [a, r] = around(u, w);
  return r < rimAt(a) ? deckAt(u, w) : -Infinity;
}
// 사람이 설 수 없는 곳. cabin은 승강기가 멈춘 높이다.
export function shut(u, v, w, cabin = 0, gate = 1, doors = null) {
  const floor = floorAt(u, v, w);
  if (floor < v - .7 || floor > v + .7) return true;
  if (v < 3) {
    const [a, r] = around(u, w);
    if (r > rimAt(a) * .985 || inPond(u, w) && !deckAt(u, w)) return true;
  }
  if (Math.abs(u - lift.u) < .58 && Math.abs(w - lift.w) < .5 && Math.abs(cabin - v) > .3) return true;   // 승강기가 없는 통로
  if (gate < .75 && Math.abs(w - liftDoor) < .06 && Math.abs(u - lift.u) < .65) return true;
  if (doors && Math.abs(v - seven) < 1 && suites.some(({ door }, i) => doors[i] < .55 && Math.abs(w - door.w) < .06 && Math.abs(u - door.u) < .32)) return true;
  if (onSet(u, v, w) || onDrum(u, v, w)) return true;
  const low = v + .3, high = v + .82;
  return walls.some(wall => wall[2] < high && wall[3] > low && inside(wall, u, w))
    || posts.some(([pu, pw, r, v0, v1]) => v0 < high && v1 > low && Math.hypot(u - pu, w - pw) < r);
}
const slabs = [
  ...Array.from({ length: 21 }, (_, i) => [-11, -9.7, (i + 2) * F - .14, (i + 2) * F, 6.5, 10.1]), [-6.3, .9, seven - .3, seven, 1.9, 2.9], [-14.3, -6.4, 36.55, 37, -5, 3.6]
];
const glassRoof = u => 15.8 - (u + 6.3) / 4.5;
const inAtrium = (u, w) => u > -6.3 && u < .9 && w > -1.6 && w < 6.5;
// 카메라가 들어가면 안 되는 곳. 둘레 room만큼 떨어진다.
export function wallAt(u, v, w, room = .14) {
  if (inAtrium(u, w) && Math.abs(v - glassRoof(u)) < room + .1) return true;
  if (onSet(u, v, w, room) || onDrum(u, v, w, room)) return true;
  if (Math.abs(v - drum.high) < room + .06 && Math.hypot(u - drum.u, w - drum.w) < 1 + room) return true;
  for (const wall of walls) if (v > wall[2] - room && v < wall[3] + room && inside(wall, u, w, room)) return true;
  for (const wall of slabs) if (v > wall[2] - room && v < wall[3] + room && inside(wall, u, w, room)) return true;
  for (const [pu, pw, r, v0, v1] of posts) if ((r > .3 || r > .15 && v1 > 3) && v > v0 && v < v1 + room && Math.hypot(u - pu, w - pw) < r + room) return true;
  const floor = floorAt(u, v, w);
  return Number.isFinite(floor) && v < floor + room;
}

// ---- 날아온 취재차량: 건물은 통째로 단단하고, 섬과 지붕과 헬리포트에 내려앉는다
const hulls = [[-14.6, -6.2, 0, 34, -10, 9.1], [.7, 13.1, 0, 12.4, -13.4, 12.6], [-14.3, -6.4, 36.6, 37, -5, 3.6], [-11.1, -9.6, 0, 36.4, 9, 11.5]];
const underside = (r, edge) => -3.4 - 13 * (1 - Math.min(1, r / edge) ** 1.6);
export function landingAt(u, v, w) {
  let floor = -Infinity;
  const [a, r] = around(u, w), rim = rimAt(a), edge = terraceAt(a);
  const rest = top => { if (v > top - .7 && top > floor) floor = top; };
  if (r < rim) rest(deckAt(u, w)); else if (r < edge) rest(-3.1);
  for (const hull of hulls) if (inside(hull, u, w)) rest(hull[3]);
  if (inAtrium(u, w)) rest(glassRoof(u));
  if (Math.hypot(u - pad.u, w - pad.w) < pad.r) rest(pad.v);
  return floor;
}
export function bumps(u, w, low, high) {
  const [a, r] = around(u, w), edge = terraceAt(a);
  if (r < edge && high > underside(r, edge) && low < (r < rimAt(a) ? -.35 : -3.45)) return true;
  if (Math.abs(r - rimAt(a) * .995) < .16 && low < .1 && high > -.35) return true;         // 난간은 치지 않고 턱만 막는다
  if (inAtrium(u, w) && low < glassRoof(u) - .35 && high > 0) return true;
  if (Math.hypot(u - pad.u, w - pad.w) < pad.r + .9 && low < pad.v - .35 && high > pad.v - .5) return true;
  if (low < drum.high && high > 0 && Math.hypot(u - drum.u, w - drum.w) < 1) return true;
  return hulls.some(hull => low < hull[3] - .35 && high > hull[2] && inside(hull, u, w))
    || ringWalls.some(part => low < part[3] && high > part[2] && inside(part, u, w))
    || posts.some(([pu, pw, pr, v0, v1]) => pr > .15 && low < v1 && high > v0 && Math.hypot(u - pu, w - pw) < pr)
    || low < 47.5 && high > 34 && Math.abs(u + 10.35) < .7 && Math.abs(w - 4.65) < .7;
}

// 섬 땅과 취재차량의 세계에 하늘섬을 더한다. body.y는 지금 걷는 사람의 높이, body.cabin은 승강기 높이(안쪽 좌표)다.
export function addSky(ground, world, body) {
  const { heightAt, blocked } = ground, { surface, hits } = world;
  ground.heightAt = (x, z) => {
    if (!nearSky(x, z)) return heightAt(x, z);
    const [u, w] = toPlan(x, z), floor = floorAt(u, body.y - skyAt.y, w);
    return skyAt.y + (Number.isFinite(floor) ? floor : body.y - skyAt.y);
  };
  ground.blocked = (x, z) => {
    if (!nearSky(x, z)) return blocked(x, z);
    const [u, w] = toPlan(x, z);
    return shut(u, body.y - skyAt.y, w, body.cabin, body.gate, body.doors);
  };
  world.surface = (x, z, y) => {
    const sea = surface(x, z, y);
    if (!nearSky(x, z)) return sea;
    const [u, w] = toPlan(x, z), floor = landingAt(u, y - skyAt.y, w);
    return Number.isFinite(floor) ? { ground: skyAt.y + floor, water: -Infinity } : sea;
  };
  world.hits = (x, z, low, high) => nearSky(x, z) ? bumps(...toPlan(x, z), low - skyAt.y, high - skyAt.y) : hits(x, z, low, high);
  // 하늘섬에 가까워질수록 더 높이 날 수 있다.
  world.ceiling = (x, z) => 26 + 52 * Math.min(1, Math.max(0, (240 - Math.hypot(x - skyAt.x, z - skyAt.z)) / 130));
}
