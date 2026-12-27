import test from 'node:test';
import assert from 'node:assert/strict';
import { cutAt, cuts, editState, gradeState, gradeLong, length, round, shots, steps, titles } from '../src/edit-plan.js';

test('컷은 빈틈없이 이어지고 자막은 영상 안에 있다', () => {
  for (const [i, cut] of cuts.entries()) { assert.ok(cut.shot >= 0 && cut.shot < shots); if (i) assert.equal(cut.start, cuts[i - 1].start + cuts[i - 1].long); }
  assert.ok(titles.every(([at, long]) => at + long <= length));
  assert.equal(cutAt(-1), cuts[0]);
  assert.equal(cutAt(length + 1), cuts.at(-1));
});

test('편집은 여섯 단계를 차례로 밟고, 한 바퀴 안에서는 되돌아가지 않는다', () => {
  let last = editState(0);
  const seen = new Set([0]);
  for (let t = .05; t < round; t += .05) {
    const now = editState(t);
    for (const key of ['step', 'progress', 'scanned', 'placed', 'sound', 'titles']) assert.ok(now[key] >= last[key], `${key} ${t}`);
    assert.ok(now.play >= 0 && now.play < length && now.shot >= 0 && now.shot < shots);
    if (now.step === 4) assert.equal(now.shot, cutAt(now.play).shot);
    seen.add(now.step); last = now;
  }
  assert.equal(seen.size, steps.length);
  assert.ok(last.placed === cuts.length && last.sound === 1 && last.titles === titles.length);
  assert.equal(editState(round).step, 0);
});

test('색보정은 장면마다 보정 전에서 시작해 맞춘 화면으로 끝난다', () => {
  for (let i = 0; i < cuts.length * 2; i++) {
    const from = gradeState(i * gradeLong + .01), to = gradeState((i + 1) * gradeLong - .01);
    assert.equal(from.shot, cuts[i % cuts.length].shot);
    assert.ok(from.amount === 0 && to.amount === 1 && to.nodes === 5);
    assert.ok(to.wheels.every(({ x, y, level }) => Math.hypot(x, y) < .85 && level > .1 && level < .9));
  }
});
