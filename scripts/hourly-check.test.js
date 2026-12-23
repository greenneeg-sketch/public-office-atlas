import test from 'node:test';
import assert from 'node:assert/strict';
import { hourlyCheck } from '../workers/update-check/hourly.js';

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
