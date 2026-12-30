// 무인 부조정실이 화면을 고르는 차례와, 로봇 카메라 세 대의 자리. 화면과 떼어 두어 따로 시험한다.
// 실제 인공지능이 고르는 것이 아니라, 대사에 맞춰 미리 정한 차례를 보여 주는 연출이다.
import { table } from './hologram-plan.js?v=relay';
export const sources = ['카메라 1', '카메라 2', '카메라 3', '현장 기자', '드론', '확인 자료'];
export const DRONE = 4;
// [시작, 내보낼 화면, 고른 까닭]
export const cuts = {
  building: [[0, 1, '장면 시작, 전체 화면'], [5, 0, '앵커가 걷기 시작, 따라가는 카메라'], [11, 2, '설명을 시작, 가까운 화면'], [14.4, 5, '틀린 숫자 발견, 확인 자료'], [18, 2, '바로잡는 말, 앵커 화면']],
  link: [[0, 0, '앵커가 기자를 부름'], [4.6, 3, '기자가 대답, 현장 화면'], [9, 1, '둘의 대화, 전체 화면'], [12.8, 4, '드론 이야기, 드론 화면'], [18.2, 3, '마무리 말, 현장 화면']],
  weather: [[0, 1, '한반도가 떠오름, 전체 화면'], [5.4, 2, '날씨 설명, 가까운 화면'], [10.6, 5, '숫자 안내, 확인 자료']]
};
const order = Object.keys(cuts);
// air: 방송 중에는 현장 연결만 되풀이된다. relay: 드론 화면이 들어온 지 몇 초인지(없으면 null)
export function directorState({ name, left }, { air = false, relay = null } = {}) {
  const list = cuts[name], at = list.findLastIndex(([start]) => left >= start), following = air ? name : order[(order.indexOf(name) + 1) % order.length];
  const next = (list[at + 1] ?? cuts[following][0])[1];
  if (relay !== null && relay >= 0 && relay < 8) return { on: DRONE, next: list[at][1] === DRONE ? next : list[at][1], why: '드론 화면 도착, 바로 연결', since: relay };
  return { on: list[at][1], next, why: list[at][2], since: left - list[at][0] };
}

export const homes = [{ u: 4.1, w: 3.05 }, { u: 5.8, w: 3.5 }, { u: 7.5, w: 3.05 }];
export const robotR = .24, robotApart = .36;
// 카메라 i가 서고 싶은 자리와 바라볼 곳. now는 hologramState의 값이다.
export function robotGoal(i, { name, left, walk, aside, reporter, anchor }) {
  const home = homes[i], on = { u: anchor.u, w: anchor.w, v: .74 }, middle = { u: table.u, w: table.w, v: name === 'weather' ? .85 : .55 };
  if (i === 0) return { u: home.u - .15 + .5 * (1 - walk), w: home.w - .1 * aside, lift: .03, to: { u: anchor.u * .55 + table.u * .45, w: anchor.w, v: .70 } };
  if (i === 1) return { u: home.u + .42 * Math.sin(left * .24), w: home.w - .3 * Math.min(1, left / 12), lift: .10, to: middle };
  return { u: home.u + .1 - .5 * walk * (1 - aside), w: home.w + .12 * aside, lift: .02 + .05 * aside, to: reporter > .5 ? { u: table.u - .12, w: table.w + .3, v: .74 } : on };
}
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const createRobots = () => homes.map(home => ({ ...home, lift: 0, yaw: Math.PI, pitch: 0, vu: 0, vw: 0 }));
// 천천히 밀고, 앞에 사람이 있으면 멈춘다. still이면 바로 그 자리에 선다.
export function driveRobot(robot, goal, dt, { guest = null, still = false } = {}) {
  const blocked = guest && Math.abs(guest.v ?? 0) < 1 && Math.hypot(guest.u - robot.u, guest.w - robot.w) < .62;
  if (still) Object.assign(robot, { u: goal.u, w: goal.w, lift: goal.lift, vu: 0, vw: 0 });
  else {
    const du = goal.u - robot.u, dw = goal.w - robot.w, far = Math.hypot(du, dw), pace = blocked ? 0 : Math.min(.42, far * 1.4), k = damp(blocked ? 14 : 4, dt);
    robot.vu += ((far ? du / far : 0) * pace - robot.vu) * k; robot.vw += ((far ? dw / far : 0) * pace - robot.vw) * k;
    robot.u += robot.vu * dt; robot.w += robot.vw * dt;
    robot.lift += (goal.lift - robot.lift) * damp(1.6, dt);
  }
  const du = goal.to.u - robot.u, dw = goal.to.w - robot.w, turn = Math.atan2(du, dw) - robot.yaw, nod = Math.atan2(.69 + robot.lift - goal.to.v, Math.hypot(du, dw));
  robot.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (still ? 1 : damp(3.2, dt));
  robot.pitch += (nod - robot.pitch) * (still ? 1 : damp(3.2, dt));
  return robot;
}

// 사람이 잡은 스튜디오 카메라. 가까이 선 사람이 잡을 수 있는 카메라의 번호나 -1
export const cameraNear = (robots, { u, v, w }, reach = .85) => Math.abs(v) > 1 ? -1 : robots.reduce((best, robot, i) => { const far = Math.hypot(robot.u - u, robot.w - w); return far < reach && (best < 0 || far < Math.hypot(robots[best].u - u, robots[best].w - w)) ? i : best; }, -1);
export const dolly = .95, lensHigh = .69, tallest = .42, lowest = -.16;       // 미는 빠르기, 렌즈의 기본 높이와 오르내리는 폭
// push {u, w}는 미는 방향, yaw·pitch는 카메라가 보는 쪽(건물 좌표, pitch는 아래가 +). free(u, w)는 그 자리가 비었는지
export function pushRobot(robot, { push, yaw, pitch, lift }, free, dt) {
  const ease = 1 - Math.exp(-3.5 * dt);
  robot.vu += (push.u * dolly - robot.vu) * ease; robot.vw += (push.w * dolly - robot.vw) * ease;
  const u = robot.u + robot.vu * dt, w = robot.w + robot.vw * dt;
  const clear = (a, b) => [[0, 0], [robotR, 0], [-robotR, 0], [0, robotR], [0, -robotR]].every(([x, z]) => free(a + x, b + z));
  if (clear(u, w)) { robot.u = u; robot.w = w; } else if (clear(u, robot.w)) { robot.u = u; robot.vw = 0; } else if (clear(robot.u, w)) { robot.w = w; robot.vu = 0; } else robot.vu = robot.vw = 0;
  robot.yaw = yaw; robot.pitch = pitch;
  robot.lift = Math.min(tallest, Math.max(lowest, lift));
  return robot;
}
