// 최근 자동 반영한 임명을 공식 페이지와 후속 보도로 다시 확인한다.
//   node scripts/recheck-appointments.js [--report <폴더>] [--dry-run]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { judge, recentAppointments, record, renderRecheck, undoAppointment } from '../src/appointment-recheck.js';
import { pageText } from './official-pages.js';
import { createSearch, incomplete } from './personnel-search.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, 'dry-run': { type: 'boolean' } } });
const read = async name => JSON.parse(await readFile(`data/${name}.json`, 'utf8'));
const now = new Date();
const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const catalog = await read('catalog');
const reversals = await read('appointment-reversals');
const pages = await read('official-pages');
const { search, stats } = createSearch({ days: 14 });

async function readPages(officeId) {
  const texts = await Promise.all(pages.filter(p => p.officeIds.includes(officeId)).map(async ({ url }) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      return response.ok ? { url, text: pageText(new Uint8Array(await response.arrayBuffer()), response.headers.get('content-type') ?? '') } : null;
    } catch { return null; }
  }));
  return texts.filter(Boolean);
}

const checked = [];
for (const entry of recentAppointments(catalog, today)) {
  const missed = stats.failures.length;
  const articles = new Map();
  for (const query of [`${entry.name} ${entry.keywords[0]}`, `${entry.name} 임명 취소`, `${entry.name} 임명 철회`]) for (const article of await search(query)) articles.set(article.title, article);
  const found = await readPages(entry.officeId);
  let verdict = judge(entry, [...articles.values()], found, today);
  // 검색이 빠진 채로는 취소가 없었다고도, 반박 보도가 없었다고도 할 수 없다.
  if (stats.failures.length > missed) verdict = { result: 'waiting' };
  if (verdict.result === 'cancelled' && !undoAppointment(catalog, entry, today)) {
    verdict = { ...verdict, result: 'conflict', reason: '취소 보도가 확인됐지만 전임자 기록이 달라져 자동으로 되돌리지 못함' };
  }
  if (verdict.result === 'cancelled') {
    reversals.push({ officeId: entry.officeId, title: entry.title, name: entry.name, at: now.toISOString(),
      articles: verdict.articles.slice(0, 3).map(({ title, link }) => ({ title, link })) });
  }
  if (['official', 'news'].includes(verdict.result)) record(catalog, entry, verdict, today);
  checked.push({ entry, verdict });
  console.log(`${entry.title} ${entry.name}: ${verdict.result}${verdict.reason ? ` (${verdict.reason})` : ''}${verdict.url ? ` ${verdict.url}` : ''}`);
}
if (!values['dry-run'] && checked.some(c => ['official', 'news', 'cancelled'].includes(c.verdict.result))) {
  await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  await writeFile('data/appointment-reversals.json', JSON.stringify(reversals, null, 1) + '\n');
}
const { summary, issue } = renderRecheck(checked, reversals, today);
console.log(summary);
if (values.report) {
  await mkdir(values.report, { recursive: true });
  await writeFile(join(values.report, 'summary.md'), summary);
  if (issue) await writeFile(join(values.report, 'issue.md'), issue);
}
if (stats.failures.length) console.error(`검색 실패 ${stats.failures.length}/${stats.requests}건`);
if (stats.requests && incomplete(stats)) process.exitCode = 1;
