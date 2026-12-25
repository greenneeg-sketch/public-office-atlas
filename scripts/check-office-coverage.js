import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { automationMethods } from './automation-methods.js';
import { CHART_URLS, parseChart } from './north-korea-chart.js';
import { PATIENT, download as officialDownload, fetchPage } from './official-download.js';
import { coverageTargets, readFeed, reportRow, searchQuery } from './office-coverage.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, offline: { type: 'boolean' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');
const now = Date.now();
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const data = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const targets = coverageTargets(catalog, now);
const batches = [];
for (let i = 0; i < targets.length; i += 4) batches.push(targets.slice(i, i + 4));

async function download(url, maxBytes = 2_000_000) {
  const res = await fetchPage(url, { signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('자료 크기 초과');
    }
    chunks.push(value);
  }
  const charset = /charset=([\w-]+)/i.exec(res.headers.get('Content-Type') ?? '')?.[1];
  return new TextDecoder(charset).decode(Buffer.concat(chunks));
}

async function limited(items, concurrency, task) {
  const result = [];
  let index = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (index < items.length) {
      const item = index++;
      result[item] = await task(items[item]);
    }
  }));
  return result;
}

const feedFor = batch => {
  const english = batch.every(target => target.country === 'US');
  const query = searchQuery(batch);
  const url = new URL('https://news.google.com/rss/search');
  const market = english ? { hl: 'en-US', gl: 'US', ceid: 'US:en' } : { hl: 'ko', gl: 'KR', ceid: 'KR:ko' };
  url.search = new URLSearchParams({ q: query, ...market });
  return url;
};

const rosterUrls = [...new Set(targets.flatMap(target => target.rosters.map(source => source.url)))];
// 기구도를 못 읽으면 마지막 정식 대조 기록과 견준다.
async function readChart() {
  if (values.offline) return null;
  try {
    const pages = await Promise.all(Object.entries(CHART_URLS).map(async ([page, url]) => [page, await officialDownload(url, { waits: PATIENT })]));
    return { seats: parseChart(Object.fromEntries(pages)), url: CHART_URLS.state };
  } catch (error) { console.error(`통일부 기구도 확인 실패: ${error.message}`); return null; }
}
const [feeds, rosterPages, chart] = await Promise.all([
  limited(batches, 4, async batch => {
    if (values.offline) return { error: '오프라인 검증' };
    const url = feedFor(batch);
    try {
      let xml;
      try { xml = await download(url); }
      catch (error) {
        if (!/HTTP (429|50[234])/.test(error.message)) throw error;
        await pause(2000);
        xml = await download(url);
      }
      return { articles: readFeed(xml, now) };
    } catch (error) {
      return { error: error.message };
    } finally {
      await pause(650);
    }
  }),
  limited(rosterUrls, 3, async url => {
    try { return [url, values.offline ? null : { text: await download(url) }]; }
    catch { return [url, null]; }
  }),
  readChart()
]);
const pages = new Map(rosterPages);
const rosters = await data('official-rosters');
const rows = batches.flatMap((batch, i) => batch.map(target => reportRow(target, feeds[i], pages, chart, rosters)));
const labels = { review: '인사 보도 검토', search_error: '뉴스 조회 실패', official_names: '공식 자료에 등록 이름 있음',
  official_review: '공식 자료 추가 확인', no_signal: '관련 보도 없음 · 재임 미확인' };
const counts = Object.fromEntries(Object.keys(labels).map(status => [status, rows.filter(row => row.status === status).length]));
const summary = { runId: process.env.GITHUB_RUN_ID ?? null, checkedAt: new Date().toISOString(), total: targets.length,
  searched: rows.filter(row => !row.feedError).length, counts,
  automation: automationMethods(catalog, { rosters, foreign: await data('foreign-offices'), pages: await data('official-pages'), seen: await data('official-page-names') }) };

function csv(values) {
  return values.map(value => {
    const cell = String(value ?? '');
    return `"${(/^[\s]*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell).replaceAll('"', '""')}"`;
  }).join(',');
}

const header = ['직위 ID', '국가', '기관', '직위', '등록 인물', '결과', '검색어', '기사 제목', '기사 링크',
  '이름이 나온 공식 자료', '열지 못한 공식 자료', '등록 출처', '조회 오류'];
const ordered = [...rows].sort((a, b) => Object.keys(labels).indexOf(a.status) - Object.keys(labels).indexOf(b.status));
const table = ordered.map(row => csv([row.id, row.country, row.organization, row.title,
  row.holders.map(holder => holder.name).join(' / '), labels[row.status], row.terms.slice(0, 2).join(' / '),
  row.news.map(article => article.title).join(' / '), row.news.map(article => article.link).join(' '),
  row.rosterNames.map(([url, names]) => `${names.join('·')} ${url}`).join(' / '), row.unavailable.join(' '),
  row.sourceLinks.join(' '), row.feedError]));
const markdown = ['## 전체 조직도 확인', '', `등록 직위 ${summary.total}개 · 뉴스 조회 성공 ${summary.searched}개`, '',
  ...Object.entries(labels).map(([key, label]) => `- ${label} ${counts[key]}개`), '',
  '공식 자료에서 이름이 발견됐거나 최근 기사에 변동 보도가 없더라도 현재 재임을 보장하지 않습니다.',
  '개별 의원의 명단 대조는 이 실행의 국회의원 명부 대조 결과에 표시합니다.', '',
  '[직위별 결과표 CSV](https://raw.githubusercontent.com/greenneeg-sketch/public-office-atlas/assembly-observations/coverage/latest.csv)', ''];
await mkdir(values.report, { recursive: true });
await Promise.all([
  writeFile(join(values.report, 'latest.json'), JSON.stringify(summary) + '\n'),
  writeFile(join(values.report, 'latest.csv'), '\uFEFF' + [csv(header), ...table].join('\r\n') + '\r\n'),
  writeFile(join(values.report, 'summary.md'), markdown.join('\n'))
]);
console.log(markdown.join('\n'));
