// 실패로 표시되지도 않고 아예 시작되지 않은 점검을 찾는다.
import { createHash } from 'node:crypto';

// hours: 마지막 성공(또는 호출) 뒤 이만큼 지나면 멈춘 것으로 본다. 2026-12-24까지의 실제 간격보다 넉넉히 잡았다.
// 매시간 호출은 길어도 2시간, GitHub 예약만 쓰는 국회의원 대조는 14시간, 하루 한 번 도는 대조는 24시간이었다.
export const CHECKS = [
  { file: 'personnel-watch.yml', name: '매시간 실행 호출(Cloudflare)', hours: 5, called: true },
  { file: 'personnel-watch.yml', name: '인사 변동 확인', hours: 18 },
  { file: 'assembly-observations.yml', name: '국회의원 명부 대조', hours: 20 },
  { file: 'official-pages.yml', name: '기관 공식 페이지·북한·해외 대조', hours: 30 },
  { file: 'secretariat-roster.yml', name: '청와대 비서관급 명단 대조', hours: 30 }
];

// runs: 파일 이름 → GitHub 실행 기록(최근 것부터)
export function stalled(runs, now) {
  return CHECKS.flatMap(({ file, name, hours, called }) => {
    const list = runs[file] ?? [];
    const good = list.find(r => (called ? r.event === 'workflow_dispatch' : r.conclusion === 'success'));
    const age = good ? (now - Date.parse(good.created_at)) / 3600_000 : Infinity;
    if (age <= hours) return [];
    return [{ file, name, last: good?.created_at ?? null, failing: !called && list[0] !== good && list[0]?.conclusion === 'failure' }];
  });
}

// 하루 한 번 도는 대조가 실패하면 다음 날까지 기다리지 않고, 15분 뒤부터 실패한 작업만 다시 돌린다(합쳐서 여덟 번까지).
// 다시 돌면 다른 컴퓨터가 배정되어 막혔던 사이트가 열리는 때가 많다.
const DAILY = ['official-pages.yml', 'secretariat-roster.yml'];
export function rerunnable(runs, now) {
  return DAILY.flatMap(file => {
    const last = runs[file]?.[0];
    return last?.status === 'completed' && ['failure', 'timed_out'].includes(last.conclusion) && last.run_attempt < 8
      && now - Date.parse(last.updated_at) >= 15 * 60_000 && now - Date.parse(last.created_at) < 20 * 3600_000 ? [{ file, id: last.id, attempt: last.run_attempt }] : [];
  });
}

const kst = iso => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export function renderStalled(list, now) {
  const lines = list.map(s => `- **${s.name}**: ${s.last ? `마지막 ${s.name.includes('호출') ? '호출' : '성공'} ${kst(s.last)}` : '성공한 기록 없음'}, `
    + (s.failing ? '그 뒤로 계속 실패함' : '그 뒤로 시작되지 않음') + ` [실행 기록](https://github.com/greenneeg-sketch/public-office-atlas/actions/workflows/${s.file})`);
  const fingerprint = createHash('sha256').update(list.map(s => `${s.name} ${s.last} ${s.failing}`).join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 자동 점검이 도는지 확인 (${kst(now)})\n\n${lines.length ? lines.join('\n') : `점검 ${CHECKS.length}가지가 모두 제때 돌고 있습니다.`}\n`,
    issue: lines.length ? `아래 자동 점검이 제때 돌지 않았습니다. 그동안 바뀐 인사가 사이트에 없을 수 있습니다.\n\n${lines.join('\n')}\n\n`
      + `다시 돌기 시작하면 이 이슈는 자동으로 닫힙니다.\n\n<!-- stalled-checks:${fingerprint} -->\n` : null
  };
}
