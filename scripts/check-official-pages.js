// 매일 기관 공식 페이지와 등록된 현직자를 대조한다.
//   node scripts/check-official-pages.js --report <폴더>   대조 결과를 쓴다
//   node scripts/check-official-pages.js --build           출처 가운데 지금 이름이 확인되는 페이지로 목록을 다시 만든다
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { WIKI_PAGES, comparePages, currentHolders, isOfficialPage, names, pageText, renderReport, rotate } from './official-pages.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, build: { type: 'boolean' } } });
if (!values.report && !values.build) throw new Error('--report 경로나 --build가 필요합니다.');
const LIST = new URL('../data/official-pages.json', import.meta.url);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));

const failures = new Map();
async function read(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return pageText(new Uint8Array(await response.arrayBuffer()), response.headers.get('content-type') ?? '');
    } catch (error) { failures.set(url, error.cause?.code ?? (error.message || error.name)); if (attempt === 1) await pause(3000); }
  }
  return null;
}
// 법원·공소청처럼 같은 기관의 페이지가 많으면 몰아서 요청할 때 거절될 수 있어, 기관마다 두 개씩만 읽는다.
async function readAll(urls) {
  const texts = new Map();
  const sites = Map.groupBy(urls, url => new URL(url).hostname.split('.').slice(-3).join('.'));
  // 법원 39곳은 서버 하나를 함께 쓰고, GitHub에서는 처음 7곳쯤만 꾸준히 열린다. 천천히 읽어도 풀리지 않아(2026-12-24)
  // 날마다 시작하는 곳을 바꾼다.
  if (sites.has('scourt.go.kr')) sites.set('scourt.go.kr', rotate(sites.get('scourt.go.kr'), today));
  await Promise.all([...sites.values()].flatMap(waiting => [0, 1].map(async () => {
    while (waiting.length) { const url = waiting.shift(); const text = await read(url); if (text) texts.set(url, text); }
  })));
  return texts;
}

if (values.build) {
  const sources = new Map(catalog.sources.map(s => [s.id, s.url]));
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const holders = currentHolders(catalog);
  const pages = new Map();
  const add = (url, officeId) => pages.set(url, (pages.get(url) ?? new Set()).add(officeId));
  // 장관 소개 페이지처럼 손으로 찾아 넣은 곳은 출처에 없으므로 지금 목록도 후보로 둔다.
  for (const { url, officeIds } of JSON.parse(await readFile(LIST, 'utf8'))) for (const id of officeIds) add(url, id);
  for (const office of catalog.offices) {
    if ((office.country ?? orgs.get(office.organizationId)?.country ?? 'KR') !== 'KR') continue;
    for (const term of catalog.terms.filter(t => t.officeId === office.id && !t.endsOn)) {
      const person = catalog.people.find(p => p.id === term.personId);
      for (const id of [...(term.verificationSourceIds ?? []), ...(term.sourceIds ?? []), ...(person.relatedSourceIds ?? [])]) {
        if (isOfficialPage(sources.get(id) ?? '')) add(sources.get(id), office.id);
      }
      for (const wiki of WIKI_PAGES) if (wiki.covers(office)) add(wiki.url, office.id);
    }
  }
  const texts = await readAll(pages.keys());
  const list = [...pages].map(([url, officeIds]) => ({ url, officeIds: [...officeIds].filter(id =>
    texts.has(url) && holders.get(id).names.every(name => names(texts.get(url), name))).sort() }))
    .filter(page => page.officeIds.length).sort((a, b) => a.url.localeCompare(b.url));
  await writeFile(LIST, JSON.stringify(list, null, 1) + '\n');
  console.log(`페이지 ${list.length}개, 직책 ${new Set(list.flatMap(p => p.officeIds)).size}개`);
}
if (values.report) {
  const pages = JSON.parse(await readFile(LIST, 'utf8'));
  const texts = await readAll(pages.map(page => page.url));
  // 이름이 없는 페이지는 잠깐의 오류일 수 있어 한 번 더 읽는다.
  const doubtful = new Set(comparePages(pages, texts, catalog, today).missing.map(m => m.url));
  if (doubtful.size) { await pause(5000); for (const [url, text] of await readAll(doubtful)) texts.set(url, text); }
  const compared = comparePages(pages, texts, catalog, today);
  // 접속 자체가 막힌 날의 결과로 이슈를 고치거나 닫지 않는다.
  if (compared.unread.length > pages.length / 3) throw new Error(`페이지 ${pages.length}개 중 ${compared.unread.length}개를 열지 못했습니다.`);
  const report = renderReport(compared, pages.length);
  await mkdir(values.report, { recursive: true });
  await writeFile(join(values.report, 'summary.md'), report.summary);
  await writeFile(join(values.report, 'unread.txt'), report.unread);
  if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
  console.log(report.summary);
  for (const url of compared.unread) console.log(`실패 이유 ${failures.get(url) ?? '내용이 거의 없음'} ${url}`);
}
