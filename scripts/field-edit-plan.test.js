import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { airAt, cutAt, cuts, cycle, fieldEdit, handAt, kinds, least, length, lineAt, lineUp, most, pace, places, playerEdit, sendAt, shift, shots, stairBreath, stairCuts, stairSince, stairTalks, stay, steps, talks, titleOf, togglePick, vanDay, vanStays, vanWaits, visitShape, visitTimes } from '../src/field-edit-plan.js';
import { extend } from '../src/extend.js';
import { editPose, crewPose, grips, handPoint, joints, stairPose } from '../src/crew-pose.js';

const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('차는 옆문과 접시를 모두 접은 뒤에만 움직인다', () => {
  for (let age = 0; age < cycle * 3; age += .1) {
    const { now, open, raised } = vanDay(age);
    if (now > shift + 18.7 && now < shift + 37.2 || age < 5.2) assert.ok(open === 0 && raised === 0, `${age.toFixed(1)}초`);
  }
  assert.ok(vanDay(30).open === 1 && vanDay(30).raised === 1);
  assert.ok(vanDay(0, true).open === 1, '움직임을 줄이면 열린 채로 둔다');
});

test('취재팀이 들르기로 하면 송출까지 차가 떠나지 않는다', () => {
  let some = 0, none = 0;
  for (let age = 0; age < cycle * 3; age += .5) {
    if (!vanWaits(age, 26)) { none++; continue; }
    some++;
    for (let t = 0; t < stay; t += .5) assert.equal(vanDay(age + 26 + t).open, 1, `${age}초에 정한 약속`);
    assert.ok(vanDay(age + 26 + handAt + airAt).raised > 0, '송출할 때 접시가 서 있다');
  }
  assert.ok(some && none);
});

test('영상편집기자로 걷는 동안 차는 문을 연 채 기다린다', () => {
  for (let start = 5.5; start < shift + 18.6; start += .7) {
    let age = start;
    for (let t = 0; t < 120; t += .05) age = vanStays(age, .05);
    const { open, raised } = vanDay(age);
    assert.ok(open === 1 && raised === 1, `${start.toFixed(1)}초에 붙잡은 차`);
  }
});

test('빛줄기는 접시를 접기 전에 끝난다', () => {
  for (let t = 0; t < 40; t += .1) if (fieldEdit(t).beam > 0) assert.ok(vanDay(29.5 + t).raised > .95, `${t.toFixed(1)}초`);
});

test('떠나고 닿는 때는 걷는 빠르기와 머무는 시간에 맞는다', () => {
  const { depart, arrive, leave } = visitTimes(12, 7);
  assert.ok(depart < arrive && Math.abs(leave - arrive - stay) < 1e-9 && leave < shift);
  assert.ok(Math.abs((arrive - depart) * pace - 12) < 1e-6);
});

test('카드는 두 손이 함께 뻗은 사이에 한 번만 넘어간다', () => {
  const before = visitShape(handAt - .01), after = visitShape(handAt);
  assert.equal(before.card, 'camera'); assert.equal(after.card, 'editor');
  assert.ok(after.give > .95 && after.take > .95);
  assert.equal(visitShape(-2).near, 0); assert.equal(visitShape(stay + 2).near, 0);
  for (const [from, to] of talks) assert.ok(from < to && to < stay);
});

test('건네는 손과 받는 손이 같은 자리에서 만난다', () => {
  // 차 기준 자리: src/field-editor.js의 seat, spots와 같다
  const world = ({ x, z, y, size, yaw }, [px, py, pz]) => [x + size * (px * Math.cos(yaw) + pz * Math.sin(yaw)), y + size * (py + .05), z + size * (-px * Math.sin(yaw) + pz * Math.cos(yaw))];
  const give = crewPose('camera', { reach: 1 }).arms[1], take = editPose({ take: 1 }).arms[1];
  const from = world({ x: -.66, z: .07, y: .012, size: .92, yaw: Math.PI / 2 }, handPoint(give, grips.hold));
  const to = world({ x: -.16, z: -.17, y: -.012, size: .92, yaw: Math.PI }, handPoint(take, grips.hold));
  assert.ok(gap(from, to) < .07, `손 사이 ${gap(from, to).toFixed(3)}`);
});

test('편집할 때 두 손은 자판 위에 있다', () => {
  for (const time of [0, .4, 1.3]) for (const arm of editPose({ time }).arms) {
    const [x, y, z] = handPoint(arm, grips.open);
    assert.ok(Math.abs(x) < .09 && y > .42 && y < .56 && z > .10 && z < joints.shoulder[1], [x, y, z].map(v => v.toFixed(2)).join());
  }
});

test('작업은 읽기에서 방송까지 차례로 나아가고, 카드를 받기 전에는 기다린다', () => {
  assert.equal(fieldEdit(null).step, -1);
  let last = 0;
  for (let t = 0; t < airAt + length; t += .1) { const { step, placed, air } = fieldEdit(t); assert.ok(step >= last); last = step; assert.equal(air !== null, t >= airAt - 1e-6 || step === 5); assert.ok(placed <= cuts[0].length); }
  assert.equal(last, steps.length - 1);
  assert.equal(fieldEdit(airAt + length).step, -1);
  assert.ok(fieldEdit(sendAt).press > 0 && fieldEdit(sendAt - 1).beam === 0);
  assert.equal(cutAt(0), cuts[0][0]); assert.equal(cutAt(length), cuts[0].at(-1));
});

test('새 파일은 서버의 허용 목록에 있고 방송 화면에는 연출이라고 적는다', () => {
  const server = readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
  for (const path of ['/src/field-edit-plan.js', '/src/field-editor.js', '/assets/models/field-editor.glb']) assert.ok(server.includes(`'${path}'`), path);
  assert.match(readFileSync(new URL('../src/live-billboard.js', import.meta.url), 'utf8'), /현장 편집 연출/);
});

test('계산해서 주는 값은 붙인 뒤에도 살아 있다', () => {
  let now = 1;
  const thing = extend(() => {}, { get value() { return now; }, set value(next) { now = next; } });
  now = 2; assert.equal(thing.value, 2);
  thing.value = 5; assert.equal(now, 5);
});

test('누른 차례대로 컷이 줄을 서고, 다시 누르면 빠지며 뒤 컷이 당겨진다', () => {
  let picks = [];
  for (const i of [4, 1, 3]) picks = togglePick(picks, i);
  assert.deepEqual(picks, [4, 1, 3]);
  assert.deepEqual(togglePick(picks, 1), [4, 3]);
  const line = lineUp(picks);
  assert.deepEqual(line.map(({ site, view }) => [site, view]), [4, 1, 3].map(i => [shots[i].site, shots[i].view]));
  assert.deepEqual(line.map(({ start }) => start), [0, 3, 6]);
});

test('컷은 정한 수까지만 고르고, 없는 컷은 받지 않는다', () => {
  let picks = [];
  for (let i = 0; i < shots.length; i++) picks = togglePick(picks, i);
  assert.equal(picks.length, most);
  assert.deepEqual(togglePick([0], 99), [0]);
  assert.ok(least >= 2 && least < most && most < shots.length);
});

test('고르는 동안은 방송하지 않고, 보내면 고른 순서대로 끝까지 방송한 뒤 끝난다', () => {
  assert.equal(playerEdit([], null, 5).air, null);
  const picks = [5, 0, 2], choosing = playerEdit(picks, null, 7);
  assert.equal(choosing.step, 1); assert.equal(choosing.placed, 3); assert.equal(choosing.beam, 0);
  const seen = [];
  let over = 0;
  for (let t = 0; t < 40 && !over; t += .05) {
    const edit = playerEdit(picks, t, 0);
    if (edit.over) { over = t; break; }
    if (edit.air === null) continue;
    const cut = cutAt(edit.play, edit.line), last = seen.at(-1);
    if (cut !== last && (cut.site !== last?.site || cut.view !== last?.view)) seen.push(cut);
  }
  assert.deepEqual(seen.map(({ site, view }) => [site, view]), picks.map(i => [shots[i].site, shots[i].view]));
  assert.ok(over > 9 && over < 20);
  assert.equal(playerEdit(picks, over + .1, 0).beam, 0, '방송이 끝나면 빛줄기도 끝난다');
});

test('여섯 기관 모두 풀샷, 미디엄, 깃발이나 문양, 현관 컷이 있고 인서트는 더 짧다', () => {
  assert.equal(shots.length, 30); assert.equal(kinds.length, 5);
  kinds.forEach((_, kind) => assert.equal(shots.filter(shot => shot.kind === kind).length, 6, '탭마다 여섯 컷'));
  const stills = shots.filter(shot => shot.building);
  for (const place of places) assert.deepEqual(stills.filter(shot => shot.place === place).map(({ kind }) => kind), [0, 1, 2, 3], place);
  assert.equal(new Set(stills.map(({ site, view }) => `${site}/${view}`)).size, 24);
  const line = lineUp([0, 12, 6]);
  assert.deepEqual(line.map(({ long }) => long), [3, 2, 3]);
  assert.deepEqual(line.map(({ start }) => start), [0, 3, 5]);
  for (const shot of shots) assert.match(titleOf(shot), /앞/);
});

test('자동 편집은 풀샷, 인서트, 중간 컷 차례로 잇고 떠난 곳으로 돌아가지 않는다', () => {
  for (const line of [...cuts, ...stairCuts]) {
    const seen = [];
    line.forEach((cut, i) => {
      if (cut.place !== seen.at(-1)) { assert.ok(!seen.includes(cut.place), '돌아가지 않는다'); assert.equal(cut.kind, 0, '풀샷부터 보여 준다'); seen.push(cut.place); }
      if (cut.insert) assert.ok(!line[i - 1].insert && line[i - 1].place === cut.place, '인서트는 그 건물 풀샷 뒤에 온다');
    });
    assert.ok(line.some(cut => cut.insert));
  }
});

test('저절로 나가는 방송은 차가 돌 때마다 바뀌어 여섯 기관을 모두 비춘다', () => {
  for (const lines of [cuts, stairCuts]) for (const line of lines) assert.equal(line.at(-1).start + line.at(-1).long, lines[0].at(-1).start + lines[0].at(-1).long, '길이가 같아야 차의 시간표에 맞는다');
  assert.deepEqual([...new Set(cuts.flat().map(({ place }) => place))].sort(), [...places].sort());
  for (let trips = 0; trips < 6; trips++) {
    const van = lineAt(cuts, trips).map(({ place }) => place);
    assert.ok(lineAt(stairCuts, trips).every(({ place }) => !van.includes(place)), '같은 회차에 계단은 다른 곳을 보낸다');
    assert.notEqual(lineAt(cuts, trips), lineAt(cuts, trips + 1));
  }
});

test('계단의 편집본은 취재차량이 떠나 있는 동안 나간다', () => {
  let from = null, to = null;
  for (let now = 0; now < cycle; now += .05) if (fieldEdit(stairSince(now), stairCuts[0]).air !== null) { from ??= now; to = now; }
  assert.ok(from > 29.5 + airAt + length, `차의 방송 뒤 ${from}`);
  assert.ok(from > shift + 18.7 && to < shift + 37.2, `${from.toFixed(1)}~${to.toFixed(1)}`);
  assert.ok(to - from > 7.5, '끝까지 나간다');
  let last = -1;
  for (let now = 10.1; now < to; now += .1) { const { step } = fieldEdit(stairSince(now), stairCuts[0]); assert.ok(step >= last); last = step; }
  for (let now = 0; now < cycle; now += .1) if (stairBreath(now) > 0) assert.equal(fieldEdit(stairSince(now), stairCuts[0]).step, -1, '일하는 동안에는 손을 녹이지 않는다');
  for (const [start, end] of stairTalks) assert.ok(start < end && end < cycle);
});

test('계단에서는 두 손이 무릎 위 노트북에 닿고, 쉴 때는 입김으로 손을 녹인다', () => {
  for (const time of [0, .4, 1.3]) for (const arm of stairPose({ time }).arms) {
    const [x, y, z] = handPoint(arm, grips.open);
    assert.ok(Math.abs(x) < .09 && y > .43 && y < .50 && z > .10 && z < .24, [x, y, z].map(v => v.toFixed(2)).join());
  }
  for (const arm of stairPose({ breath: 1 }).arms) { const [x, y, z] = handPoint(arm, grips.open); assert.ok(Math.abs(x) < .06 && y > .66 && z > .08, [x, y, z].map(v => v.toFixed(2)).join()); }
});

test('계단 편집에 쓰는 새 파일도 서버의 허용 목록에 있다', () => {
  const server = readFileSync(new URL('../src/server.js', import.meta.url), 'utf8');
  for (const path of ['/src/edit-desk.js', '/src/stair-editor.js', '/assets/models/stair-editor.glb', '/assets/building-footage.webp']) assert.ok(server.includes(`'${path}'`), path);
});
