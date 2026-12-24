// '최신 정보 확인' 스캔의 순수 로직 (Worker와 테스트가 함께 쓴다).

// catalog에서 직책별 현재 재임자 이름을 뽑는다.
export function holdersFromCatalog(catalog) {
  const people = new Map((catalog.people ?? []).map(p => [p.id, p.name]));
  const holders = {};
  for (const office of catalog.offices ?? []) {
    const term = (catalog.terms ?? []).find(t => t.officeId === office.id && !t.endsOn);
    holders[office.id] = { title: office.title, name: term ? people.get(term.personId) ?? null : null };
  }
  return holders;
}

// 스캔 전후 재임자 비교로 반영된 변동 목록을 만든다.
export function diffHolders(before, after) {
  const changes = [];
  for (const [officeId, now] of Object.entries(after ?? {})) {
    const was = before?.[officeId];
    if (!was || was.name === now.name) continue;
    changes.push({ officeId, title: now.title, before: was.name, after: now.name });
  }
  return changes.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
}

// workflow_dispatch 직후 실행 목록에서 이번 스캔에 해당하는 실행을 고른다.
export function pickRun(runs, startedAt) {
  const candidates = (runs ?? [])
    .filter(run => run.event === 'workflow_dispatch')
    .filter(run => new Date(run.created_at).getTime() >= Math.floor(startedAt / 1000) * 1000)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  return candidates[0] ?? null;
}

export function runPhase(run) {
  if (!run) return 'queued';
  if (run.status !== 'completed') return 'running';
  return run.conclusion === 'success' ? 'done' : 'failed';
}

// 실행의 작업 목록에서 시작한 단계만 추린다. 화면이 진행률을 계산하는 데 쓴다.
export const stepsOf = ({ jobs } = {}) => (jobs ?? []).flatMap(job => job.steps ?? []).filter(step => step.started_at && step.status !== 'queued')
  .map(step => ({ name: step.name, status: step.status, conclusion: step.conclusion, startedAt: Date.parse(step.started_at),
    completedAt: step.completed_at ? Date.parse(step.completed_at) : null }));
