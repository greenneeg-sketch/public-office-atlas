// 최근 자동 반영한 임명·이탈·직무정지·대행·정당 지도부를 공식 페이지와 후속 보도로 다시 확인한다.
//   node scripts/recheck-appointments.js [--report <폴더>] [--dry-run]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { judge, recentAppointments, record, renderRecheck, undoAppointment } from '../src/appointment-recheck.js';
import { judgeDeparture, judgeParty, recentDepartures, recentParty, recordDeparture, recordParty, undoDeparture, undoParty } from '../src/departure-recheck.js';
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

const assembly = await read('assembly-members');
const QUERIES = {
  appointment: e => [`${e.name} ${e.keywords[0]}`, `${e.name} 임명 취소`, `${e.name} 임명 철회`],
  vacancy: e => [`${e.name} ${e.keywords[0]}`, `${e.name} 전 ${e.keywords[0]}`, `${e.name} 사표 반려`, `${e.name} 사의 철회`],
  suspension: e => [`${e.name} ${e.keywords[0]}`, `${e.name} 직무 복귀`, `${e.name} 직무정지`],
  acting: e => [`${e.name} 직무대행`, `${e.name} 권한대행`],
  party: e => [`${e.name} ${e.party} ${e.title}`, `${e.name} 선출 취소`]
};
const checked = [];
// 임명을 되돌리면 이탈·대행 기록도 달라지므로, 앞 단계를 마친 뒤 다음 대상을 고른다.
for (const list of [() => recentAppointments(catalog, today).map(e => ({ kind: 'appointment', ...e })), () => recentDepartures(catalog, today), () => recentParty(assembly, today)]) for (const entry of list()) {
  const { kind } = entry;
  // 앞에서 이탈을 되돌리며 이미 끝낸 대행은 건너뛴다.
  if (kind === 'acting' && (entry.term.endsOn || !catalog.terms.includes(entry.term))) continue;
  const missed = stats.failures.length;
  const articles = new Map();
  const [found, ...results] = await Promise.all([kind === 'party' ? [] : readPages(entry.officeId), ...QUERIES[kind](entry).map(search)]);
  for (const article of results.flat()) articles.set(article.title, article);
  const news = [...articles.values()];
  let verdict = kind === 'party' ? judgeParty(entry, news, today) : (kind === 'appointment' ? judge : judgeDeparture)(entry, news, found, today);
  // 검색이 빠진 채로는 취소가 없었다고도, 반박 보도가 없었다고도 할 수 없다.
  if (stats.failures.length > missed) verdict = { result: 'waiting' };
  if (verdict.result === 'cancelled') {
    const undone = kind === 'party' ? undoParty(assembly, entry) : kind === 'appointment' ? undoAppointment(catalog, entry, today) : undoDeparture(catalog, entry, verdict, today);
    if (undone) reversals.push({ officeId: entry.officeId, kind, title: entry.title, name: entry.name, at: now.toISOString(),
      articles: verdict.articles.slice(0, 3).map(({ title, link }) => ({ title, link })) });
    else verdict = { ...verdict, result: 'conflict', reason: '취소 보도가 확인됐지만 앞뒤 기록이 달라져 자동으로 되돌리지 못함' };
  }
  if (['official', 'news'].includes(verdict.result)) {
    if (kind === 'party') recordParty(entry, today);
    else (kind === 'appointment' ? record : recordDeparture)(catalog, entry, verdict, today);
  }
  checked.push({ entry, verdict });
  console.log(`${entry.title} ${entry.name} ${kind}: ${verdict.result}${verdict.reason ? ` (${verdict.reason})` : ''}${verdict.url ? ` ${verdict.url}` : ''}`);
}
if (!values['dry-run'] && checked.some(c => ['official', 'news', 'cancelled'].includes(c.verdict.result))) {
  await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  if (checked.some(c => c.entry.kind === 'party')) await writeFile('data/assembly-members.json', JSON.stringify(assembly, null, 1) + '\n');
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
