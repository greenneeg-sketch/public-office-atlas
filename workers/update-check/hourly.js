// 매시간 '인사 변동 확인' 워크플로를 실행한다. GitHub 예약 실행은 몇 시간씩 건너뛰므로 여기서 직접 부른다.
const WORKFLOW = 'personnel-watch.yml';
const RECENT_MS = 40 * 60 * 1000;

// 이미 돌고 있거나 40분 안에 성공한 실행이 있으면 다시 부르지 않는다.
export function alreadyChecked(runs, now) {
  return (runs ?? []).some(run => {
    const age = now - Date.parse(run.created_at);
    return run.status === 'completed' ? run.conclusion === 'success' && age < RECENT_MS : age < 30 * 60 * 1000;
  });
}

// request(path, init)는 GitHub API를 부른다. 결과는 { at, result }로 남긴다.
export async function hourlyCheck(request, repo, now = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms))) {
  const base = `/repos/${repo}/actions/workflows/${WORKFLOW}`;
  const recent = await request(`${base}/runs?per_page=5`).catch(() => null);
  if (recent?.ok && alreadyChecked((await recent.json()).workflow_runs, now)) return { at: now, result: 'recent_run' };
  let result = 'dispatch_unavailable';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await request(`${base}/dispatches`,
      { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { scan: 'regular' } }) }).catch(() => null);
    if (response?.ok) return { at: now, result: 'started' };
    result = response ? `dispatch_http_${response.status}` : 'dispatch_unavailable';
    // 권한·설정 문제는 다시 해도 같으므로 일시 장애만 다시 시도한다.
    if (response && response.status < 500 && response.status !== 429) break;
    if (attempt < 3) await wait(attempt * 3000);
  }
  return { at: now, result };
}
