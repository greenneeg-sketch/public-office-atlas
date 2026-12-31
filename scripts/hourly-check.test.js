import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblyTurn, dailyCheck, dailyWorkflow, hourlyCheck } from '../workers/update-check/hourly.js';

const now = Date.parse('2026-12-23T03:17:00Z');
const run = (minutesAgo, status, conclusion) => ({ created_at: new Date(now - minutesAgo * 60_000).toISOString(), status, conclusion });
function fakeGitHub(runs, ...answers) {
  const sent = [];
  const request = async (path, init) => {
    if (!init) return { ok: true, json: async () => ({ workflow_runs: runs }) };
    sent.push([path, JSON.parse(init.body)]);
    const status = answers[Math.min(sent.length, answers.length) - 1];
    if (status === null) throw new Error('timeout');
    return { ok: status === 204, status };
  };
  return { sent, check: () => hourlyCheck(request, 'owner/repo', now, async () => {}) };
}

test('한 시간 전에 돌았으면 정기 확인을 실행한다', async () => {
  const github = fakeGitHub([run(60, 'completed', 'success')], 204);
  assert.equal((await github.check()).result, 'started');
  assert.deepEqual(github.sent, [['/repos/owner/repo/actions/workflows/personnel-watch.yml/dispatches', { ref: 'main', inputs: { scan: 'regular' } }]]);
});

test('방금 성공했거나 도는 중이면 겹쳐 실행하지 않는다', async () => {
  for (const recent of [run(10, 'completed', 'success'), run(3, 'in_progress', null), run(1, 'queued', null)]) {
    const github = fakeGitHub([recent], 204);
    assert.equal((await github.check()).result, 'recent_run');
    assert.equal(github.sent.length, 0);
  }
});

test('방금 실패했거나 오래 멈춘 실행은 다시 돌린다', async () => {
  for (const stale of [run(10, 'completed', 'failure'), run(50, 'queued', null)]) {
    assert.equal((await fakeGitHub([stale], 204).check()).result, 'started');
  }
});

test('일시 장애는 다시 시도하고 권한 문제는 바로 알린다', async () => {
  const flaky = fakeGitHub([], 502, null, 204);
  assert.equal((await flaky.check()).result, 'started');
  assert.equal(flaky.sent.length, 3);
  const denied = fakeGitHub([], 403);
  assert.equal((await denied.check()).result, 'dispatch_http_403');
  assert.equal(denied.sent.length, 1);
});

test('하루 한 번 도는 대조는 제시간에 부르고, 오늘 이미 성공했으면 부르지 않는다', async () => {
  assert.equal(dailyWorkflow('47 21 * * *'), 'official-pages.yml');
  assert.equal(dailyWorkflow('19 23 * * *'), 'secretariat-roster.yml');
  assert.equal(dailyWorkflow('17,29 * * * *'), null);
  const check = async (runs) => {
    const sent = [];
    const { result } = await dailyCheck(async (path, init) => {
      if (!init) return { ok: true, json: async () => ({ workflow_runs: runs }) };
      sent.push([path, JSON.parse(init.body)]);
      return { ok: true, status: 204 };
    }, 'owner/repo', 'official-pages.yml', now, async () => {});
    return [result, sent];
  };
  // 어제 늦게 돈 예비 실행(약 20시간 전)이 오늘 실행을 막으면 안 된다.
  assert.deepEqual(await check([run(20 * 60, 'completed', 'success')]),
    ['started', [['/repos/owner/repo/actions/workflows/official-pages.yml/dispatches', { ref: 'main' }]]]);
  assert.deepEqual(await check([run(90, 'completed', 'success')]), ['recent_run', []]);
});

test('wrangler 예약과 코드가 아는 예약이 같다', async () => {
  const { readFile } = await import('node:fs/promises');
  const { triggers } = JSON.parse(await readFile(new URL('../workers/update-check/wrangler.jsonc', import.meta.url), 'utf8'));
  assert.deepEqual(triggers.crons.filter(cron => !dailyWorkflow(cron)), ['17,29 * * * *']);
  assert.equal(triggers.crons.filter(dailyWorkflow).length, 2);
});

test('국회의원 명부는 3시간마다 부르고, 전체 직책 점검은 하루 한 번만 함께 돌린다', async () => {
  const day = Array.from({ length: 24 }, (_, hour) => [17, 29].map(minute => Date.UTC(2026, 11, 31, hour, minute, 4))).flat();
  assert.deepEqual(day.filter(assemblyTurn).map(at => new Date(at).toISOString().slice(11, 16)),
    ['00:29', '03:29', '06:29', '09:29', '12:29', '15:29', '18:29', '21:29']);
  const check = async (runs, hour) => {
    const at = Date.parse(`2026-12-31T${hour}:29:00Z`), sent = [];
    const { result } = await dailyCheck(async (path, init) => {
      if (!init) return { ok: true, json: async () => ({ workflow_runs: runs.map(ago => ({ created_at: new Date(at - ago * 60_000).toISOString(), status: 'completed', conclusion: 'success' })) }) };
      sent.push(JSON.parse(init.body));
      return { ok: true, status: 204 };
    }, 'owner/repo', 'assembly-observations.yml', at, async () => {});
    return [result, sent];
  };
  // 바로 앞 차례(3시간 전)가 이번 차례를 막으면 안 된다.
  assert.deepEqual(await check([179], '03'), ['started', [{ ref: 'main', inputs: { coverage: false } }]]);
  assert.deepEqual(await check([179], '00'), ['started', [{ ref: 'main', inputs: { coverage: true } }]]);
  assert.deepEqual(await check([50], '03'), ['recent_run', []]);
  // 전체 직책 점검은 앞서 명부만 대조한 실행이 있어도 거르지 않는다.
  assert.deepEqual(await check([45], '00'), ['started', [{ ref: 'main', inputs: { coverage: true } }]]);
});
