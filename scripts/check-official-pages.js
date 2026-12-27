// 매일 기관 공식 페이지와 등록된 현직자를 대조한다.
//   node scripts/check-official-pages.js --report <폴더>   대조 결과를 쓴다
//     --apply 를 함께 주면, 바뀐 이름이 보도로도 확인된 직책을 data/catalog.json에 먼저 반영한다
//     --courts 를 함께 주면, 이번 시간 차례인 법원만 읽는다. 일부만 본 결과라 이슈 글은 쓰지 않는다
//   node scripts/check-official-pages.js --build           출처 가운데 지금 이름이 확인되는 페이지로 목록을 다시 만든다
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { WIKI_PAGES, chairText, comparePages, courtTurn, currentHolders, isOfficialPage, isPostPage, names, pageText, readCourts, readSites, renderReport } from './official-pages.js';
import { applyPageSuccessor, pageSuccessor, rememberPage, successorOffices, twoDays } from './official-successor.js';
import { confirmHolders } from '../src/roster-autoapply.js';
import { withoutReversed } from '../src/appointment-recheck.js';
import { fetchPage } from './official-download.js';
import { SHARED_SEATS } from '../src/shared-seats.js';
import { createSearch } from './personnel-search.js';

const { values } = parseArgs({ options: { report: { type: 'string' }, build: { type: 'boolean' }, apply: { type: 'boolean' }, courts: { type: 'boolean' } } });
if (!values.report && !values.build) throw new Error('--report 경로나 --build가 필요합니다.');
const LIST = new URL('../data/official-pages.json', import.meta.url);
const SEEN = new URL('../data/official-page-names.json', import.meta.url);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));

const failures = new Map();
async function load(url) {
  const response = await fetchPage(url, { signal: AbortSignal.timeout(12_000),
    headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return pageText(new Uint8Array(await response.arrayBuffer()), response.headers.get('content-type') ?? '');
}
async function read(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await load(url);
    } catch (error) { failures.set(url, error.cause?.code ?? (error.message || error.name)); if (attempt === 1) await pause(3000); }
  }
  return null;
}
// 몰아서 요청하면 거절되므로 기관마다 두 개씩, 모두 합쳐 16개까지만 함께 읽는다.
async function readAll(urls) {
  if (values.courts) {
    const result = await readCourts([...urls], load, pause);
    for (const [url, reason] of result.failures) failures.set(url, reason);
    return result.texts;
  }
  // 못 읽은 법원은 매시간 차례(--courts)가 메운다.
  const { texts, skipped } = await readSites([...urls], read, { today });
  for (const url of skipped) failures.set(url, '같은 기관의 페이지가 이어서 열리지 않아 건너뜀');
  return texts;
}

if (values.build) {
  const sources = new Map(catalog.sources.map(s => [s.id, s.url]));
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const holders = currentHolders(catalog);
  const pages = new Map();
  const add = (url, officeId) => pages.set(url, (pages.get(url) ?? new Set()).add(officeId));
  // 장관 소개 페이지처럼 손으로 찾아 넣은 곳은 출처에 없으므로 지금 목록도 후보로 둔다.
  for (const { url, officeIds } of JSON.parse(await readFile(LIST, 'utf8'))) for (const id of officeIds) if (!SHARED_SEATS.some(s => s.officeId === id)) add(url, id);
  for (const office of catalog.offices) {
    if ((office.country ?? orgs.get(office.organizationId)?.country ?? 'KR') !== 'KR') continue;
    if (SHARED_SEATS.some(s => s.officeId === office.id)) continue; // 명단 전체를 따로 견준다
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
  const all = JSON.parse(await readFile(LIST, 'utf8'));
  const pages = values.courts ? courtTurn(all, Date.now()) : all;
  const chairs = new Map(pages.flatMap(({ url, officeIds }) => officeIds.filter(id => /^council-/.test(id)).map(id => [url, id])));
  const holding = currentHolders(catalog);
  const postsOf = new Map(pages.map(page => [page.url, page.officeIds]));
  const readPages = async urls => {
    const read = new Map();
    for (const [url, text] of await readAll(urls)) {
      if (text.length >= 150 && !isPostPage(text, postsOf.get(url), holding)) { failures.set(url, `다른 화면이 열림: ${text.replace(/\s+/g, ' ').trim().slice(0, 80)}`); continue; }
      read.set(url, chairs.has(url) ? chairText(text, holding.get(chairs.get(url))?.names ?? [], holding.get(chairs.get(url))) : text);
    }
    return read;
  };
  const texts = await readPages(pages.map(page => page.url));
  // 이름이 없는 페이지는 잠깐의 오류일 수 있어 한 번 더 읽는다.
  const doubtful = new Set(comparePages(pages, texts, catalog, today).missing.map(m => m.url));
  if (doubtful.size) {
    await pause(5000);
    const again = await readPages(doubtful);
    for (const url of doubtful) if (again.has(url)) texts.set(url, again.get(url)); else texts.delete(url);
  }
  const reasons = new Map();
  const applied = [];
  if (values.apply) {
    const reversals = JSON.parse(await readFile(new URL('../data/appointment-reversals.json', import.meta.url), 'utf8'));
    const { search, stats } = createSearch({ days: 45 });
    const seen = JSON.parse(await readFile(SEEN, 'utf8').catch(() => '{}'));
    const offices = successorOffices(pages, catalog, today);
    for (const { urls, holderName } of offices) for (const url of urls) {
      if (holderName && names(texts.get(url) ?? '', holderName)) rememberPage(seen, url, holderName, texts.get(url));
    }
    const gone = offices.map(target => [target, target.urls.filter(url => (texts.get(url)?.length ?? 0) >= 150).map(url => ({ url, text: texts.get(url) }))])
      .filter(([target, read]) => read.length && !read.some(p => names(p.text, target.previous)));
    for (const [target, read] of gone) {
      const missed = stats.failures.length;
      const articles = new Map();
      for (const keyword of target.keywords.filter(k => !k.includes(target.title) || k === target.title).slice(0, 3)) {
        for (const query of [keyword, `${keyword} 취임`]) for (const article of await search(query)) articles.set(article.title, article);
      }
      const news = withoutReversed([...articles.values()], reversals);
      // 검색이 빠진 채로는 전임자를 현직으로 부르는 보도가 없었다고 할 수 없다.
      const result = stats.failures.length > missed ? { reason: '뉴스 검색에 실패해 다음에 다시 확인함' } : twoDays(target, read, pageSuccessor(target, read, news, today), seen, today, news);
      if (result.name) { applyPageSuccessor(catalog, result, today, news); applied.push(`${target.title}: ${target.previous} → ${result.name}`); }
      else reasons.set(target.officeId, result.reason);
    }
    // 매시간 도는 법원 차례는, 아침에 못 읽어 밀린 곳만 맡는다.
    const confirmed = confirmHolders(catalog, comparePages(pages, texts, catalog, today).confirmed, today, values.courts ? 10 : 7);
    console.log(`확인일을 올린 현직자 ${confirmed}명`);
    if (applied.length || confirmed) await writeFile(new URL('../data/catalog.json', import.meta.url), JSON.stringify(catalog, null, 1) + '\n');
    const listed = new Set(all.map(p => p.url));
    const kept = Object.entries(seen).filter(([url]) => listed.has(url)).sort(([a], [b]) => a.localeCompare(b));
    await writeFile(SEEN, `{\n${kept.map(([url, memory]) => ` ${JSON.stringify(url)}: ${JSON.stringify(memory)}`).join(',\n')}\n}\n`);
    for (const line of applied) console.log(`반영: ${line}`);
    for (const [id, reason] of reasons) console.log(`보류: ${id} (${reason})`);
  }
  const compared = comparePages(pages, texts, catalog, today);
  for (const m of compared.missing) m.reason = reasons.get(m.officeId);
  // 접속 자체가 막힌 날의 결과로 이슈를 고치거나 닫지 않는다.
  if (!values.courts && compared.unread.length > pages.length / 3) throw new Error(`페이지 ${pages.length}개 중 ${compared.unread.length}개를 열지 못했습니다. ${[...Map.groupBy(compared.unread, url => failures.get(url))].map(([why, list]) => `${why} ${list.length}개`).join(', ')}`);
  const report = renderReport(compared, pages.length);
  await mkdir(values.report, { recursive: true });
  await writeFile(join(values.report, 'summary.md'), report.summary);
  await writeFile(join(values.report, 'unread.txt'), report.unread);
  // main이 먼저 바뀌어 다시 돌 때 앞서 쓴 이슈가 남지 않게 한다.
  if (report.issue && !values.courts) await writeFile(join(values.report, 'issue.md'), report.issue); else await rm(join(values.report, 'issue.md'), { force: true });
  console.log(report.summary);
  for (const url of compared.unread) console.log(`실패 이유 ${failures.get(url) ?? '내용이 거의 없음'} ${url}`);
}
