import test from 'node:test';
import assert from 'node:assert/strict';
import { coast, hologramState, inRoom, apart, isles, makeWay, onMap, round, seoul, stages, table, weatherLine } from '../src/hologram-plan.js';
import { guests, shut, skyAt, studio, toPlan, toStage, usher } from '../src/sky-plan.js';

test('의사당, 현장 연결, 날씨가 차례로 나오고 대사는 겹치지 않는다', () => {
  const seen = [];
  for (let t = 0; t < round; t += .05) { const { name } = hologramState(t); if (seen.at(-1) !== name) seen.push(name); }
  assert.deepEqual(seen, ['building', 'link', 'weather']);
  for (const { long, lines } of stages) for (const [i, [at, wide]] of lines.entries()) assert.ok(at + wide <= (lines[i + 1]?.[0] ?? long));
});

test('앵커는 튀지 않고 걷고, 홀로그램과 테이블에 닿지 않는다', () => {
  let last = hologramState(round - .02).anchor;
  for (let t = 0; t < round; t += .02) {
    const { anchor } = hologramState(t), desk = Math.hypot(anchor.u - studio.u, anchor.w - studio.w);
    assert.ok(Math.hypot(anchor.u - last.u, anchor.w - last.w) < .03, `${t}`);
    assert.ok(Math.hypot(anchor.u - table.u, anchor.w - table.w) > table.r + .15 && desk < 1.88);
    last = anchor;
  }
});

test('기자는 대답하는 동안 다 나타나 있고, 장면이 바뀌기 전에 사라진다', () => {
  const start = stages[0].long;
  for (const [at, wide, who] of stages[1].lines) if (who) for (let t = at; t < at + wide; t += .1) assert.ok(hologramState(start + t).reporter > .95);
  assert.ok(hologramState(start + stages[1].long - .05).reporter < .01 && hologramState(start + stages[1].long - .05).building < .01);
  assert.ok(hologramState(start - .05).building === 1 && hologramState(start + .05).building === 1);
});

test('방송 중에는 현장 연결만, 움직임 줄이기에서는 멈춘 모습만 나온다', () => {
  for (let t = 0; t < 60; t += .5) assert.equal(hologramState(t, { air: true }).name, 'link');
  for (let t = 0; t < round; t += .5) { const now = hologramState(t, { still: true }); assert.ok([0, 1].includes(now.reporter) && [0, 1].includes(now.walk) && now.pace === 0); }
});

test('날씨는 받은 자료만 말한다', () => {
  assert.equal(weatherLine({ text: '맑음', temperature: -3.2 }), '지금 서울은 맑음, 영하 3도입니다.');
  assert.equal(weatherLine({ text: '비', temperature: -.3 }), '지금 서울은 비, 0도입니다.');
  assert.match(weatherLine(null), /기다리고/);
});

test('앵커가 걸어와도 갇히지 않고 옆으로 비켜난다', () => {
  const skip = { x: 0, y: skyAt.y, z: 0 };
  for (const [u, w] of [[table.u, table.w - 1.12], [table.u + 1.2, table.w + .05], [table.u - 1.25, table.w - .1]]) {
    const person = { ...skip }; [person.x, person.z] = toStage(u, w);
    for (let t = 0; t < round; t += 1 / 60) { guests.host = hologramState(t).anchor; usher(person, 1 / 60); }
    for (let i = 0; i < 60; i++) usher(person, 1 / 60);
    const [pu, pw] = toPlan(person.x, person.z);
    assert.ok(!shut(pu, 0, pw), '벽 속에 들어가지 않는다');
    assert.ok(Math.hypot(pu - guests.host.u, pw - guests.host.w) > apart - .02, '겹쳐 서지 않는다');
  }
  guests.host = null;
  assert.equal(makeWay(null, 1, 1, .1), null);
});

test('서울은 한반도 안에, 섬들은 바다에 있다', () => {
  const inside = ([x, y]) => coast.reduce((hit, [ax, ay], i) => { const [bx, by] = coast.at(i - 1); return ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !hit : hit; }, false);
  assert.ok(inside(seoul) && isles.every(isle => !inside(isle)));
  for (const point of [...coast, ...isles]) { const [x, y] = onMap(point); assert.ok(Math.abs(x) < .5 && y >= 0 && y < 1.35); }
});

test('자막은 스튜디오 안에서만 보인다', () => {
  const [u0, u1, w0, w1] = studio.room;
  assert.ok(inRoom({ u: u0 + .1, v: 1, w: w1 - .1 }) && inRoom({ u: u1 - .1, v: 1, w: w0 + .1 }));
  assert.ok(!inRoom({ u: u0 - .1, v: 1, w: 2 }) && !inRoom({ u: 5, v: 1, w: w1 + .1 }) && !inRoom({ u: 5, v: studio.high + .1, w: 2 }));
});
