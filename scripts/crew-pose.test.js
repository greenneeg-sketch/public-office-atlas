import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crewPose, ridePose, wheelAt, joints, reachArm, gearPoint, handPoint, grips } from '../src/crew-pose.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, limit, what) => assert.ok(gap(a, b) < limit, `${what}: ${gap(a, b).toFixed(4)} (${a.map(v => v.toFixed(3))} / ${b.map(v => v.toFixed(3))})`);
const [right, left] = [0, 1];
const still = { record: 1 };
const moods = [still, {}, { swing: 1 }, { swing: -1 }, { swing: 1, run: 1 }, { swing: -1, run: 1 },
  { record: 1, gesture: 1 }, { record: 1, emphasis: 1 }, { record: 1, reach: 1 }, { record: .5, swing: .4 }, { record: 1, jot: 1, time: .1 }, { air: 1 }];
const world = (arm, place) => handPoint(arm, place);

test('팔은 늘어나거나 줄지 않고, 닿지 않는 곳은 그쪽으로 뻗기만 한다', () => {
  for (const [side, target] of [[-1, [-.2, .75, .15]], [1, [.05, .6, .2]], [1, [2, 2, 2]], [-1, [-.122, .64, .01]]]) {
    const { shoulder, elbow, wrist } = reachArm(side, target, [0, -1, -.3]);
    assert.ok(Math.abs(gap(shoulder, elbow) - (joints.shoulder[1] - joints.elbow)) < 1e-6);
    assert.ok(Math.abs(gap(elbow, wrist) - (joints.elbow - joints.wrist)) < 1e-6);
  }
  near(reachArm(-1, [-.2, .75, .15], [0, -1, 0]).wrist, [-.2, .75, .15], 1e-6, '닿는 곳');
});

test('촬영 기자는 서 있거나 걷거나 뛰어도 오른손으로 카메라 손잡이를 쥐고 있다', () => {
  for (const mood of moods) {
    const { arms, gear } = crewPose('camera', mood);
    near(world(arms[right], grips.cup), gearPoint(gear, [-.057, 0, .139]), .004, JSON.stringify(mood));
  }
});

test('카메라는 오른쪽 어깨에 얹혀 있고 뷰파인더가 오른쪽 눈앞에 온다', () => {
  const { gear } = crewPose('camera', still);
  const [x, y] = gearPoint(gear, [0, -.064, -.03]);
  assert.ok(x < -.09 && x > -.16 && y > .670 && y < .705, `어깨 받침 ${x.toFixed(3)}, ${y.toFixed(3)}`);
  const finder = gearPoint(gear, [.100, .063, .032]);
  near(finder, [-.0305, joints.head + .0085, .085], .03, '뷰파인더');
});

test('기자는 오른손에 마이크 손잡이를 쥐고, 방송할 때는 입 앞에 댄다', () => {
  for (const mood of moods) {
    const { arms, gear } = crewPose('microphone', mood);
    near(world(arms[right], grips.grip), gear.at, .004, JSON.stringify(mood));
  }
  const top = gearPoint(crewPose('microphone', still).gear, [0, .12, 0]);
  near(top, [0, joints.head - .053, .125], .05, '입 앞의 마이크');
  const low = gearPoint(crewPose('microphone', { swing: .5 }).gear, [0, .12, 0]);
  assert.ok(low[1] < .66, `걸을 때는 내린다 ${low[1]}`);
});

test('취재 기자는 왼손바닥에 수첩을 받치고, 적을 때 펜촉이 종이에 닿는다', () => {
  for (const mood of moods) {
    const { arms, gear } = crewPose('notebook', mood);
    near(world(arms[left], grips.hold), gearPoint(gear, [0, -.006, 0]), .004, JSON.stringify(mood));
  }
  for (const time of [0, .3, .7, 1.4]) {
    const { arms, gear } = crewPose('notebook', { record: 1, jot: 1, time });
    const tip = world(arms[right], grips.pen);
    const paper = [[-.03, .006, 0], [.03, .006, 0], [0, .006, -.03], [0, .006, .03]].map(place => gap(gearPoint(gear, place), tip));
    assert.ok(Math.min(...paper) < .045, `종이까지 ${Math.min(...paper).toFixed(3)}`);
    const above = [0, 1, 2].reduce((sum, i) => sum + (tip[i] - gear.at[i]) * gear.up[i], 0);
    assert.ok(Math.abs(above - .006) < .004, `종이에서 뜬 높이 ${above.toFixed(4)}`);
  }
});

test('빈손으로 걸으면 팔과 다리가 엇갈려 흔들리고 뒤로 간 다리만 무릎이 굽는다', () => {
  const { arms, legs } = crewPose('speaker', { swing: 1 });
  assert.ok(legs[right].hip > 0 && legs[left].hip < 0);
  assert.ok(arms[right].wrist[2] > .02 && arms[left].wrist[2] < 0);
  assert.ok(legs[right].knee > legs[left].knee);
});

test('관절 자리는 블렌더로 만든 모델과 같다', () => {
  const model = readFileSync(new URL('./blender/press.py', import.meta.url), 'utf8');
  const [, ...arm] = model.match(/SHOULDER, ELBOW, WRIST = \(([.\d]+), ([.\d]+)\), ([.\d]+), ([.\d]+)/);
  assert.deepEqual(arm.map(Number), [joints.shoulder[0], joints.shoulder[1], joints.elbow, joints.wrist]);
  const [, ...leg] = model.match(/KNEE, ANKLE, HIP = ([.\d]+), ([.\d]+), ([.\d]+)/);
  assert.deepEqual(leg.map(Number), [joints.knee, joints.ankle, joints.hip[1]]);
  assert.equal(Number(model.match(/^HEAD = ([.\d]+)/m)[1]), joints.head);
});

test('차에 앉으면 두 손이 핸들 테를 쥐고, 핸들을 돌려도 놓지 않는다', () => {
  for (const steer of [0, .5, -.5, 2]) {
    const { arms, legs, gear } = ridePose({ steer });
    for (const arm of arms) {
      const hand = handPoint(arm, grips.grip), away = hand.map((v, i) => v - wheelAt.at[i]);
      assert.ok(Math.abs(Math.hypot(...away) - wheelAt.radius) < .006, `핸들에서 벗어난 손: ${Math.hypot(...away)}`);
    }
    assert.ok(gear === null && legs.every(({ hip, knee }) => hip < -1.3 && knee > .9));
  }
  const { legs, arms } = ridePose({ seated: 0 });
  assert.ok(legs.every(({ hip }) => Math.abs(hip) < .01) && arms.every(({ wrist }) => wrist[1] < .5), '서 있을 때는 팔다리를 편다');
});
