// 매일 통일부 권력기구도와 등록된 북한 현직자를 대조한다.
//   node scripts/check-north-korea-chart.js --report <폴더> [--catalog <파일>]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { settling } from '../src/roster-structure.js';
import { PATIENT, download } from './official-download.js';
import { CHART_URLS, compareChart, parseChart, renderReport } from './north-korea-chart.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, catalog: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');

const remembered = JSON.parse(await readFile(new URL('../data/official-rosters.json', import.meta.url), 'utf8'));
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const catalog = JSON.parse(await readFile(values.catalog ?? new URL('../data/catalog.json', import.meta.url), 'utf8'));
const pages = Object.fromEntries(await Promise.all(Object.entries(CHART_URLS).map(async ([page, url]) => [page, await download(url, { waits: PATIENT })])));
const seats = parseChart(pages);
const report = renderReport(settling(compareChart(seats, catalog), remembered['north-korea-pending'], today), seats.size);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(report.summary);
