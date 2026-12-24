// 예약된 점검이 제때 돌았는지 GitHub 실행 기록으로 확인한다.
//   node scripts/check-stalled.js --report <폴더>
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHECKS, renderStalled, stalled } from './stalled-checks.js';

const folder = process.argv[process.argv.indexOf('--report') + 1];
if (!process.argv.includes('--report') || !folder) throw new Error('--report 폴더가 필요합니다.');
const token = process.env.GH_TOKEN;
const list = async (file, query) => {
  const response = await fetch(`https://api.github.com/repos/greenneeg-sketch/public-office-atlas/actions/workflows/${file}/runs?branch=main&per_page=30${query}`, {
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'public-office-atlas', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  });
  if (!response.ok) throw new Error(`${file} 실행 기록 HTTP ${response.status}`);
  return (await response.json()).workflow_runs;
};
// 실패가 30번 넘게 이어져도 마지막 성공을 찾도록 성공한 실행을 따로 묻는다.
const runs = Object.fromEntries(await Promise.all([...new Set(CHECKS.map(c => c.file))].map(async file => {
  const [recent, good, called] = await Promise.all([list(file, ''), list(file, '&status=success'), list(file, '&event=workflow_dispatch')]);
  return [file, [...new Map([...recent, ...good, ...called].map(r => [r.id, r])).values()].sort((a, b) => b.created_at.localeCompare(a.created_at))];
})));
const { summary, issue } = renderStalled(stalled(runs, Date.now()), Date.now());
await mkdir(folder, { recursive: true });
await writeFile(join(folder, 'summary.md'), summary);
if (issue) await writeFile(join(folder, 'issue.md'), issue);
console.log(summary);
