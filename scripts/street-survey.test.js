import assert from 'node:assert/strict';
import test from 'node:test';
import { createSurvey } from '../src/street-survey.js';

function field(length = 10) {
  const log = { mark: [1, 2, 3], steps: 0, built: 0, now: 0 };
  const survey = createSurvey(() => ({ mark: [...log.mark], steps: (function* () { for (let i = 0; i < length; i++) { log.steps++; log.now++; yield; } log.built++; })() }), () => log.now);
  return { log, survey };
}

test('조금씩 재고, 다 재면 알려 준다', () => {
  const { log, survey } = field();
  survey.check();
  assert.equal(survey.work(4), false);
  assert.equal(log.steps, 4);
  while (!survey.work(4));
  assert.deepEqual([log.built, survey.pending, survey.ready], [1, false, true]);
});

test('미리 재 두었고 모형이 그대로면 다시 재지 않고, 모형이 움직이면 다시 잰다', () => {
  const { log, survey } = field();
  survey.finish(); survey.finish();
  assert.deepEqual([log.built, log.steps], [1, 10]);
  log.mark[1] += .001; survey.finish();                 // 떨림은 움직인 것으로 보지 않는다
  assert.equal(log.built, 1);
  log.mark[1] += .5; survey.finish();
  assert.equal(log.built, 2);
});

test('재던 중에 급히 필요하면 남은 만큼만 잰다', () => {
  const { log, survey } = field();
  survey.check(); survey.work(6); survey.finish();
  assert.deepEqual([log.built, log.steps], [1, 10]);
});

test('한가할 때는 모형을 다 받아 두 번 이어 같을 때 시작한다', () => {
  const { log, survey } = field();
  survey.check(true); assert.equal(survey.pending, false);
  log.mark.push(4); survey.check(true); assert.equal(survey.pending, false);
  survey.check(true); assert.equal(survey.pending, true);
});
