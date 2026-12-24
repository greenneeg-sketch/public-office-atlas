// '최신 정보 확인' 창에 보여 줄 내용을 계산한다. 화면을 만들지 않는 순수 함수만 둔다.

// 버튼이 돌리는 작업(assembly-observations.yml)의 단계. seconds는 2026-12-24 실행에서 잰 시간으로, 전체에서 차지하는 몫이 된다.
export const STAGES = [
  { label: '준비', seconds: 5, steps: ['Set up job'] },
  { label: '뉴스에서 임명·사임 찾아 반영', seconds: 45, steps: ['Apply confirmed appointments'] },
  { label: '애매한 단서 정리', seconds: 15, steps: ['Check that official Assembly photos can be fetched', 'Check personnel news', 'Open or update the personnel review issue'] },
  { label: '국회의원 명부 대조', seconds: 15, steps: ['Verify comparison rules', 'Check public rosters', 'Save matching observations to the archive branch'] },
  { label: '조직도 모든 직위 확인', seconds: 55, steps: ['Check each position and write coverage report'] },
  { label: '결과표 저장', seconds: 5, steps: ['Publish the coverage report'] }
];

/** 단계별 상태와 전체 진행률. 서버가 단계를 알려 주지 않으면 null */
export function progressOf(state, now) {
  const blank = (percent, first) => ({ percent, stages: STAGES.map(({ label }, i) => ({ label, state: i ? 'waiting' : first })) });
  if (state.phase === 'done') return { percent: 100, stages: STAGES.map(({ label }) => ({ label, state: 'done' })) };
  if (state.phase === 'queued') return blank(1, 'running');
  if (!Array.isArray(state.steps)) return null;
  const steps = new Map(state.steps.map(s => [s.name, s]));
  const begun = STAGES.map(stage => stage.steps.some(name => steps.has(name)));
  const total = STAGES.reduce((sum, s) => sum + s.seconds, 0);
  let covered = 0;
  const stages = STAGES.map((stage, i) => {
    const seen = stage.steps.map(name => steps.get(name)).filter(Boolean);
    if (seen.some(s => s.conclusion === 'failure')) return { label: stage.label, state: 'failed' };
    if (seen.length === stage.steps.length && seen.every(s => s.status === 'completed') || begun.slice(i + 1).some(Boolean)) {
      covered += stage.seconds;
      return { label: stage.label, state: 'done' };
    }
    if (!seen.length) return { label: stage.label, state: 'waiting' };
    // 도는 중인 단계는 걸린 시간으로 어림하되, 끝났다는 소식이 오기 전에는 다 채우지 않는다.
    const elapsed = Math.max(0, now - Math.min(...seen.map(s => s.startedAt))) / 1000;
    covered += stage.seconds * 0.95 * (1 - Math.exp(-1.5 * elapsed / stage.seconds));
    return { label: stage.label, state: state.phase === 'failed' ? 'failed' : 'running' };
  });
  if (!begun.some(Boolean)) return blank(1, 'running');
  return { percent: Math.max(1, Math.min(99, Math.floor(covered / total * 100))), stages };
}

const AUTO = /^(?:auto|president-roster|nk-chart|foreign|shared-seat)-.*\d{4}-\d{2}-\d{2}$/;
/** 최근 며칠 사이 자동으로 바뀐 직위. 새 것부터 */
export function recentChanges(catalog, today, days) {
  const from = new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const orgs = new Map(catalog.organizations.map(o => [o.id, o.name]));
  const sources = new Map(catalog.sources.filter(s => AUTO.test(s.id) && s.datedOn >= from && s.datedOn <= today).map(s => [s.id, s]));
  return catalog.offices.flatMap(office => {
    const terms = catalog.terms.filter(t => t.officeId === office.id);
    const open = terms.filter(t => !t.endsOn);
    const pick = (term, key) => (term?.[key] ?? []).map(id => sources.get(id)).find(Boolean);
    const now = open.find(t => pick(t, 'sourceIds'));
    const left = terms.filter(t => t.endsOn).sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0];
    const source = pick(now, 'sourceIds') ?? (open.length ? null : pick(left, 'verificationSourceIds'));
    // 여러 명이 함께 맡는 자리는 이번에 들어오고 나간 사람을 모두 적는다.
    const shared = [...sources.values()].filter(s => s.id.startsWith(`shared-seat-${office.id}-`)).sort((a, b) => b.datedOn.localeCompare(a.datedOn))[0];
    if (!source && !shared) return [];
    const org = orgs.get(office.organizationId) ?? '';
    const title = office.organizationId === 'executive' || office.title.includes(org) ? office.title : `${org} ${office.title}`;
    if (shared && (!source || source.id === shared.id)) {
      const who = list => list.map(t => people.get(t.personId)).join(', ') || null;
      return [{ title, before: who(terms.filter(t => t.endsOn && t.verificationSourceIds?.includes(shared.id))), after: who(terms.filter(t => t.sourceIds?.includes(shared.id))), on: shared.datedOn, url: shared.url }];
    }
    return [{ title,
      before: left ? people.get(left.personId) : null, after: now ? people.get(now.personId) : null, on: source.datedOn, url: source.url }];
  }).sort((a, b) => b.on.localeCompare(a.on) || a.title.localeCompare(b.title, 'ko'));
}

const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim();
/** 자동으로 정하지 못해 열려 있는 검토 항목 */
export function issueLines(issues) {
  return issues.filter(issue => !issue.pull_request && /^\[/.test(issue.title)).map(issue => ({
    title: issue.title.replace(/^\[[^\]]*\]\s*/, ''), url: issue.html_url, more: issue.comments ?? 0,
    items: (issue.body ?? '').split('\n').filter(line => line.startsWith('- ')).map(line => plain(line.slice(2)))
  }));
}
