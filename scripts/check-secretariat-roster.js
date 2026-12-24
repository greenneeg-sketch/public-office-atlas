import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { settling } from '../src/roster-structure.js';
import { download } from './official-download.js';
import { ROSTER_URL, compareRoster, parseRoster, renderReport } from './secretariat-roster.js';

const { values } = parseArgs({ options: { report: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');

const remembered = JSON.parse(await readFile(new URL('../data/official-rosters.json', import.meta.url), 'utf8'));
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const rows = parseRoster(await download(ROSTER_URL));
const report = renderReport(settling(compareRoster(rows, catalog), remembered['secretariat-pending'], today), rows.length);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(report.summary);
