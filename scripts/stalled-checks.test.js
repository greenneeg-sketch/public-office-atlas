import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { CHECKS, renderStalled, rerunnable, stalled } from './stalled-checks.js';

const now = Date.parse('2026-12-24T07:00:00Z');
const run = (hours, conclusion = 'success', event = 'workflow_dispatch') => ({ created_at: new Date(now - hours * 3600_000).toISOString(), status: 'completed', conclusion, event });
const fresh = () => Object.fromEntries(CHECKS.map(c => [c.file, [run(1)]]));

test('모두 제때 돌면 알리지 않는다', () => {
  assert.deepEqual(stalled(fresh(), now), []);
  assert.equal(renderStalled([], now).issue, null);
});

test('시작되지 않은 점검과 계속 실패한 점검을 알아챈다', () => {
  const runs = fresh();
  runs['official-pages.yml'] = [run(31)];
  runs['secretariat-roster.yml'] = [run(1, 'failure'), run(40)];
  assert.deepEqual(stalled(runs, now).map(s => [s.file, s.failing]), [['official-pages.yml', false], ['secretariat-roster.yml', true]]);
});

test('GitHub 예비 실행만 돌고 매시간 호출이 끊긴 것을 알아챈다', () => {
  const runs = fresh();
  runs['personnel-watch.yml'] = [run(1, 'success', 'schedule'), run(6)];
  assert.deepEqual(stalled(runs, now).map(s => s.name), ['매시간 실행 호출(Cloudflare)']);
});

test('기록이 없으면 멈춘 것으로 보고, 같은 멈춤은 시간이 지나도 다시 알리지 않는다', () => {
  assert.equal(stalled({ ...fresh(), 'official-pages.yml': [] }, now).length, 1);
  const runs = { ...fresh(), 'official-pages.yml': [run(31)] };
  const marker = when => renderStalled(stalled(runs, when), when).issue.match(/stalled-checks:[0-9a-f]+/)[0];
  assert.equal(marker(now), marker(now + 1800_000));
});

test('예약된 점검은 빠짐없이 지켜본다', () => {
  const files = readdirSync(new URL('../.github/workflows/', import.meta.url));
  for (const { file } of CHECKS) assert.ok(files.includes(file), file);
  assert.deepEqual(new Set(CHECKS.map(c => c.file)), new Set(['personnel-watch.yml', 'assembly-observations.yml', 'official-pages.yml', 'secretariat-roster.yml']));
});

test('화면은 여섯 시간 넘게 성공한 확인이 없으면 멈췄다고 적는다', async () => {
  const { watchText } = await import('../src/update-check.js');
  const ago = hours => watchText(new Date(now - hours * 3600_000).toISOString(), now);
  assert.deepEqual(ago(0.2), { stopped: false, text: '자동 확인 12분 전' });
  assert.equal(ago(5.9).stopped, false);
  assert.match(ago(7).text, /7시간째 멈춰/);
  assert.match(ago(72).text, /3일째 멈춰/);
  assert.equal(watchText(undefined, now), null);
});

test('화면은 브라우저가 보관한 옛 답을 쓰지 않고, 멈춘 것으로 보이면 한 번 더 확인한다', async () => {
  const { lastWatchRun, watchText } = await import('../src/update-check.js');
  const at = hours => new Date(now - hours * 3600_000).toISOString();
  const answers = (...lists) => {
    const asked = [];
    return { asked, ask: async (url, options) => { asked.push([url, options.cache]); return { ok: true, json: async () => ({ workflow_runs: lists[asked.length - 1] }) }; } };
  };
  const fine = answers([run(0.5)]);
  assert.equal(await lastWatchRun(fine.ask, now), at(0.5));
  assert.deepEqual(fine.asked.map(a => a[1]), ['no-store']);

  const old = answers([run(7)], [run(0.1, 'failure'), run(0.4), run(1.4)]);
  assert.equal(await lastWatchRun(old.ask, now), at(0.4), '두 번째 답이 최근이면 멈춘 것이 아니다');
  assert.notEqual(old.asked[0][0], old.asked[1][0]);
  assert.equal(old.asked[1][1], 'no-store');

  const really = answers([run(7)], [run(1, 'failure'), run(7)]);
  assert.equal(watchText(await lastWatchRun(really.ask, now), now).stopped, true, '정말 멈췄으면 그대로 알린다');
});

test('하루 한 번 도는 대조가 실패하면 두 시간 뒤부터 실패한 작업만 세 번까지 다시 돌린다', () => {
  const failed = (hours, attempt = 1, conclusion = 'failure') => ({ id: 7, run_attempt: attempt, created_at: new Date(now - 9 * 3600_000).toISOString(),
    updated_at: new Date(now - hours * 3600_000).toISOString(), status: 'completed', conclusion });
  const pick = list => rerunnable({ 'official-pages.yml': list }, now).map(r => r.id);
  assert.deepEqual(pick([failed(2.1)]), [7]);
  assert.deepEqual(pick([failed(0.3, 7, 'timed_out')]), [7], '시간 초과도 다시 돌린다');
  assert.deepEqual(pick([failed(0.1)]), [], '방금 실패했으면 기다린다');
  assert.deepEqual(pick([failed(2.1, 8)]), [], '여덟 번째 실패 뒤에는 멈춘다');
  assert.deepEqual(pick([{ ...failed(3), status: 'in_progress', conclusion: null }]), []);
  assert.deepEqual(pick([run(1), failed(5)]), [], '뒤에 성공한 실행이 있으면 다시 돌리지 않는다');
  assert.deepEqual(pick([{ ...failed(3), created_at: new Date(now - 21 * 3600_000).toISOString() }]), [], '다음 날 점검이 가까우면 맡긴다');
  assert.deepEqual(rerunnable({ 'personnel-watch.yml': [failed(3)] }, now), [], '매시간 도는 점검은 저절로 다시 돈다');
});
