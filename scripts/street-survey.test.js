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

test('돌아다니는 사람과 소품은 땅을 잴 때 빼 둔다', async () => {
  // 하나라도 빠지면 움직일 때마다 땅을 처음부터 다시 재느라 화면이 0.5초씩 멈춘다
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const moving = new RegExp(page.match(/const movingOnStage = \/(.+)\/;/)[1]);
  for (const file of ['field-editor', 'stair-editor', 'rides', 'press-drones', 'drone-relay']) {
    const names = [...(await readFile(new URL(`../src/${file}.js`, import.meta.url), 'utf8')).matchAll(/(?:root|group|desk|person|seat)\.name = '([^']+)'/g)].map(([, name]) => name);
    for (const name of names) assert.match(name, moving, `${file}.js의 ${name}`);
  }
});
