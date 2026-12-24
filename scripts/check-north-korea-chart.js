// 매일 통일부 권력기구도와 등록된 북한 현직자를 대조한다.
//   node scripts/check-north-korea-chart.js --report <폴더> [--catalog <파일>]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { CHART_URLS, compareChart, parseChart, renderReport } from './north-korea-chart.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, catalog: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url} 열기 실패: ${error.cause?.code ?? error.message}`);
      await pause(attempt * 5000);
    }
  }
}

const catalog = JSON.parse(await readFile(values.catalog ?? new URL('../data/catalog.json', import.meta.url), 'utf8'));
const pages = Object.fromEntries(await Promise.all(Object.entries(CHART_URLS).map(async ([page, url]) => [page, await download(url)])));
const seats = parseChart(pages);
const report = renderReport(compareChart(seats, catalog), seats.size);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(report.summary);
