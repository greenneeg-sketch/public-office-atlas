import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { ROSTER_URL, compareRoster, parseRoster, renderReport } from './secretariat-roster.js';

const { values } = parseArgs({ options: { report: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');

async function download() {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(ROSTER_URL, { signal: AbortSignal.timeout(15_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      if (attempt === 3) throw error;
      await pause(attempt * 5000);
    }
  }
}

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const rows = parseRoster(await download());
const report = renderReport(compareRoster(rows, catalog), rows.length);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(report.summary);
