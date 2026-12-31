// 매시간 '인사 변동 확인' 워크플로를 실행한다. GitHub 예약 실행은 몇 시간씩 건너뛰므로 여기서 직접 부른다.
// 17분 실행이 실패했으면 29분에 한 번 더 부른다. 성공했거나 도는 중이면 겹쳐 부르지 않는다.
const WORKFLOW = 'personnel-watch.yml';
const RECENT_MS = 40 * 60 * 1000;
// 매시간보다 드물게(UTC) 도는 대조. 하루 한 번 도는 것은 어제 늦게 돈 예비 실행 때문에 오늘 것을 건너뛰지 않게 3시간만 본다.
const ASSEMBLY = 'assembly-observations.yml';
const DAILY = { '47 21 * * *': 'official-pages.yml', '19 23 * * *': 'secretariat-roster.yml' };
const DAILY_RECENT_MS = 3 * 3600 * 1000, ASSEMBLY_RECENT_MS = 90 * 60 * 1000;
export const dailyWorkflow = cron => DAILY[cron] ?? null;
// 무료 계정은 예약을 다섯 개까지만 둘 수 있어, 국회의원 명부는 매시 29분 예약에서 3시간마다 함께 부른다.
export const assemblyTurn = time => { const at = new Date(time); return at.getUTCMinutes() === 29 && at.getUTCHours() % 3 === 0 ? ASSEMBLY : null; };

// 이미 돌고 있거나 40분 안에 성공한 실행이 있으면 다시 부르지 않는다.
export function alreadyChecked(runs, now, recent = RECENT_MS) {
  return (runs ?? []).some(run => {
    const age = now - Date.parse(run.created_at);
    return run.status === 'completed' ? run.conclusion === 'success' && age < recent : age < 30 * 60 * 1000;
  });
}

// request(path, init)는 GitHub API를 부른다. 결과는 { at, result }로 남긴다.
export const hourlyCheck = (request, repo, now, wait) => startWorkflow(request, repo, WORKFLOW, { ref: 'main', inputs: { scan: 'regular' } }, RECENT_MS, now, wait);
// 국회의원 명부는 3시간마다 대조하고, 오래 걸리는 전체 직책 점검은 그중 하루 한 번(한국 시간 오전 9시대)만 함께 돌린다.
// 그 한 번은 앞서 명부만 대조한 실행이 있어도 거르지 않는다. 도는 중이면 GitHub가 끝난 뒤에 이어서 돌린다.
export function dailyCheck(request, repo, workflow, now = Date.now(), wait) {
  if (workflow !== ASSEMBLY) return startWorkflow(request, repo, workflow, { ref: 'main' }, DAILY_RECENT_MS, now, wait);
  const coverage = new Date(now).getUTCHours() === 0;
  return startWorkflow(request, repo, workflow, { ref: 'main', inputs: { coverage } }, coverage ? null : ASSEMBLY_RECENT_MS, now, wait);
}

async function startWorkflow(request, repo, workflow, body, fresh, now = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms))) {
  const base = `/repos/${repo}/actions/workflows/${workflow}`;
  // fresh가 null이면 앞선 실행을 보지 않고 부른다.
  const recent = fresh === null ? null : await request(`${base}/runs?per_page=5`).catch(() => null);
  if (recent?.ok && alreadyChecked((await recent.json()).workflow_runs, now, fresh)) return { at: now, result: 'recent_run' };
  let result = 'dispatch_unavailable';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await request(`${base}/dispatches`,
      { method: 'POST', body: JSON.stringify(body) }).catch(() => null);
    if (response?.ok) return { at: now, result: 'started' };
    result = response ? `dispatch_http_${response.status}` : 'dispatch_unavailable';
    // 권한·설정 문제는 다시 해도 같으므로 일시 장애만 다시 시도한다.
    if (response && response.status < 500 && response.status !== 429) break;
    if (attempt < 3) await wait(attempt * 3000);
  }
  return { at: now, result };
}
