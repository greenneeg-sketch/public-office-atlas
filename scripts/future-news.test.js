import test from 'node:test';
import assert from 'node:assert/strict';
import { hologramState, round, stages, weatherLine } from '../src/hologram-plan.js';
import { checks, checkState, interpret } from '../src/interpret-plan.js';
import { createRobots, cuts, directorState, DRONE, driveRobot, robotGoal, robotR, sources } from '../src/control-plan.js';
import { beats, cycle, first, relayGoal, relayState } from '../src/relay-plan.js';
import { parseSeoulWeather } from '../src/seoul-weather.js';
import { createDrone, flyDrone } from '../src/wing-motion.js';
import { signPose } from '../src/crew-pose.js';
import { guests, shut, toPlan, toStage, skyAt, usher } from '../src/sky-plan.js';

test('모든 대사와 모든 날씨에 영어·일본어 자막이 있다', () => {
  for (const { lines } of stages) for (const [, , , text] of lines) if (text !== 'weather') assert.equal(interpret(text)?.length, 2, text);
  assert.equal(interpret(weatherLine(null)).length, 2);
  for (const code of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) {
    const day = 1798243200, info = parseSeoulWeather({ current: { time: day, weather_code: code, cloud_cover: 50, temperature_2m: -3.4 }, daily: { time: [day - 32400], sunrise: [day - 5000], sunset: [day + 30000] } }).info;
    assert.ok(info.text);
    const both = interpret(weatherLine(info), info);
    assert.ok(both && both[0].includes('−3°C') && both[1].includes('氷点下3度'), `${code} ${info.text}`);
  }
  assert.equal(interpret('처음 보는 말'), null);
});

test('확인 자료는 말이 나온 뒤에 붙고, 틀린 숫자는 바로잡는 말보다 먼저 찾는다', () => {
  for (const { name, long, lines } of stages) for (const [at, wide, , , , source] of checks[name]) {
    assert.ok(at + wide <= long && source && lines.some(([from]) => at >= from && at - from < 1));
  }
  const at = left => checkState({ name: 'building', left });
  assert.equal(at(12).verdict, 'seek'); assert.equal(at(13.5).verdict, 'fix');
  assert.ok(stages[0].lines.find(([, , , text]) => text.startsWith('바로잡습니다'))[0] > 13.5);
  assert.equal(checkState({ name: 'weather', left: 9 }, null).verdict, 'seek', '자료가 없으면 맞다고 하지 않는다');
  assert.equal(checkState({ name: 'weather', left: 9 }, { text: '맑음', temperature: 2 }).truth, '맑음, 2도');
});

test('부조정실은 늘 다른 화면을 다음으로 준비하고, 드론 화면이 오면 바로 넘긴다', () => {
  for (const { name, long } of stages) {
    for (const [i, [start]] of cuts[name].entries()) assert.ok(start < long && (!i || start - cuts[name][i - 1][0] >= 3));
    for (let left = 0; left < long; left += .1) {
      const now = directorState({ name, left });
      assert.ok(now.on !== now.next && sources[now.on] && sources[now.next] && now.since >= 0, `${name} ${left}`);
      const cut = directorState({ name, left }, { relay: 2 });
      assert.ok(cut.on === DRONE && cut.next !== DRONE);
    }
  }
  for (let left = 0; left < 25; left += .1) assert.notEqual(directorState({ name: 'link', left }, { air: true }).on, directorState({ name: 'link', left }, { air: true }).next);
});

test('로봇 카메라는 서로, 그리고 앵커와 홀로그램에 부딪히지 않고 천천히 움직인다', () => {
  const robots = createRobots();
  for (let t = 0; t < round * 2; t += 1 / 60) {
    const now = hologramState(t);
    robots.forEach((robot, i) => {
      const { u, w } = robot;
      driveRobot(robot, robotGoal(i, now), 1 / 60);
      assert.ok(Math.hypot(robot.u - u, robot.w - w) < .5 / 60);
      assert.ok(Math.hypot(robot.u - 5.8, robot.w - 1.15) > .84 + robotR && Math.hypot(robot.u - now.anchor.u, robot.w - now.anchor.w) > .6);
      for (const [x, z] of [[3, 2.1], [8.6, 2.1]]) assert.ok(Math.hypot(robot.u - x, robot.w - z) > .4 + robotR);
      for (const other of robots) if (other !== robot) assert.ok(Math.hypot(robot.u - other.u, robot.w - other.w) > robotR * 2 + .2);
    });
  }
});

test('로봇 카메라는 사람 앞에서 멈추고, 겹친 사람은 갇히지 않는다', () => {
  const [robot] = createRobots(), from = robot.u;
  for (let i = 0; i < 120; i++) driveRobot(robot, { u: 6, w: robot.w, lift: 0, to: { u: 5.8, w: 1, v: .7 } }, 1 / 60, { guest: { u: from + .5, v: 0, w: robot.w } });
  assert.ok(robot.u - from < .15);
  const person = { y: skyAt.y }; [person.x, person.z] = toStage(robot.u + .05, robot.w);
  guests.robots = [robot];
  for (let i = 0; i < 60; i++) usher(person, 1 / 60);
  guests.robots = [];
  const [u, w] = toPlan(person.x, person.z);
  assert.ok(Math.hypot(u - robot.u, w - robot.w) > .34 && !shut(u, 0, w));
});

test('드론 중계는 출동, 촬영, 귀환을 되풀이하고 튀지 않게 난다', () => {
  const sites = [{ x: -9, z: 8, yaw: 0 }, { x: -5, z: 18, yaw: 0 }, { x: 7, z: 9, yaw: 0 }], station = { x: -12.6, y: 4.2, z: 16.2 }, seen = [];
  assert.equal(relayState(0, 3).phase, 'rest');
  const drones = [0, 1, 2].map(createDrone);
  let last = null;
  for (let t = first; t < first + cycle * 3; t += 1 / 30) {
    const state = relayState(t, 3);
    if (seen.at(-1) !== state.phase) seen.push(state.phase);
    drones.forEach((drone, i) => {
      const before = { ...drone }, goal = relayGoal(i, state, sites[state.site], station, t);
      flyDrone(drone, goal, 1 / 30);
      if (before.placed && drone.placed) assert.ok(Math.hypot(drone.x - before.x, drone.y - before.y, drone.z - before.z) < .5, `${t}`);
      if (state.live > 1.5) assert.ok(Math.hypot(drone.x - goal.at.x, drone.y - goal.at.y, drone.z - goal.at.z) < .4 && drone.size === 1);
    });
    if (state.phase === 'rest' && last === 'rest') last = 'rest'; else last = state.phase;
  }
  assert.deepEqual(seen.slice(0, 5), ['alert', 'fly', 'film', 'back', 'rest']);
  assert.ok(new Set([0, 1, 2].map(k => relayState(first + cycle * k + 20, 3).site)).size === 3 && beats.film > 20);
  assert.ok(drones.every(drone => !drone.placed), '쉬는 동안에는 날지 않는다');
});

test('수어 아바타의 팔은 끊기지 않고 움직인다', () => {
  let last = null;
  for (let t = 0; t < 12; t += 1 / 60) {
    const { arms } = signPose(t, 1);
    for (const [i, { wrist, elbow }] of arms.entries()) {
      assert.ok([...wrist, ...elbow].every(Number.isFinite) && wrist[2] > 0);
      if (last) assert.ok(Math.hypot(...wrist.map((v, k) => v - last[i].wrist[k])) < .03);
    }
    last = arms;
  }
});
