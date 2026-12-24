// 해외 인사 가운데 아직 정하지 못한 변화를 요약하고, 오래 정해지지 않으면 이슈 본문을 만든다.
//   node scripts/check-foreign-holders.js --report <폴더>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { renderForeignReport } from '../src/foreign-holders.js';

const { values } = parseArgs({ options: { report: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');
const read = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const rosters = await read('official-rosters');
const report = renderForeignReport(rosters.foreign, rosters['foreign-pending'] ?? {}, await read('catalog'), today);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(report.summary);
