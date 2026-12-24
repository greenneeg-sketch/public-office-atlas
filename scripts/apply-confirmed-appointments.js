// watchlist 후보자의 임명 확정을 뉴스에서 확인하면 catalog에 자동 반영한다.
// 확정 기준은 src/appointment-autoapply.js 참고 (매체 2곳 이상, 재가/임명 확정 표현).
import { readFile, writeFile } from 'node:fs/promises';
import { confirmFromArticles, applyAppointment, discoverFromArticles, photoIdentifies } from '../src/appointment-autoapply.js';
import { officeTargets, detectVacancies, detectSuccessors, detectActing, detectPartyLeadership, previousOffice,
  applyVacancy, applySuccessor, applyActing, applyPartyLeadership } from '../src/extended-autoapply.js';
import { withoutReversed } from '../src/appointment-recheck.js';
import { dropOldNews, findOldNews } from '../src/stale-news.js';
import { createSearch, FULL_QUERIES, incomplete, REGULAR_QUERIES } from './personnel-search.js';

const dryRun = process.argv.includes('--dry-run');
// '최신 정보 확인' 버튼(workflow_dispatch)으로 실행되면 질의를 넓히고 기간을 7일로 늘린다. 매시간 실행은 SCAN=regular로 구분한다.
const fullScan = process.argv.includes('--full') || (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.SCAN !== 'regular');
const { search, searchAll, stats } = createSearch({ days: fullScan ? 7 : 3 });
const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
let watchlist = JSON.parse(await readFile('data/appointment-watchlist.json', 'utf8'));
const review = [];
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const errors = [];
// Google이 옛 기사에 새 날짜를 붙이는 일이 있어, 바꾸기 직전에 예전에도 같은 보도가 있었는지 찾는다.
const recentOnly = changes => {
  const targets = new Map(officeTargets(catalog).map(t => [t.officeId, t.keywords]));
  return dropOldNews(changes, c => targets.get(c.officeId) ?? c.keywords ?? [], { search, stats, today });
};
// 되돌린 임명은 그전 기사로 다시 반영하지 않는다.
const reversals = JSON.parse(await readFile('data/appointment-reversals.json', 'utf8'));
const articlesFor = async entry => withoutReversed(await search(`${entry.name} ${entry.keywords[0]} (임명 OR 재가 OR 취임)`), reversals);

async function commonsPhoto(entry) {
  try {
    const q = encodeURIComponent(entry.name);
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&format=json`,
      { headers: { 'user-agent': 'public-office-atlas' }, signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    for (const page of Object.values(data.query?.pages ?? {})) {
      if (!photoIdentifies(page, entry)) continue;
      const ii = page.imageinfo?.[0];
      const license = ii?.extmetadata?.LicenseShortName?.value ?? '';
      if (!/CC|Public domain/i.test(license)) continue;
      return { url: ii.url.split('?')[0], sourceId: undefined, credit: 'Wikimedia Commons', rights: license };
    }
  } catch { /* 사진 없이 진행 */ }
  return null;
}

const broad = withoutReversed(await searchAll(fullScan ? FULL_QUERIES : REGULAR_QUERIES), reversals);

// '공직 인물 뉴스'의 언론 보도 목록이 같은 검색을 되풀이하지 않게 모은 기사를 넘긴다.
if (process.env.PRESS_ARTICLES) await writeFile(process.env.PRESS_ARTICLES, JSON.stringify(broad));

// 1) 모르는 인사 발견: 장관급 지명·임명 기사에서 새 후보자를 찾아 watchlist에 추가
try {
  const discovered = await recentOnly(discoverFromArticles(broad, catalog, watchlist).map(d => ({ type: 'successor', title: d.keywords[0], ...d })))
    .then(list => list.map(({ type, title, ...d }) => d));
  const known = officeTargets(catalog);
  for (const d of discovered) {
    const previousOfficeId = previousOffice(d.name, d.officeId, broad, known);
    if (previousOfficeId) d.previousOfficeId = previousOfficeId;
    watchlist.push(d); console.log(`발견: ${d.name} (${d.officeId}) watchlist 추가`);
  }
  if (discovered.length && !dryRun) {
    await writeFile('data/appointment-watchlist.json', JSON.stringify(watchlist, null, 2) + '\n');
  }
} catch (e) { errors.push(`발견 단계: ${e.message}`); }

const applied = [];
for (const entry of [...watchlist]) {
  try {
    const confirmed = confirmFromArticles(await articlesFor(entry), entry);
    if (!confirmed) { console.log(`${entry.name}: 미확정`); continue; }
    if (!(await recentOnly([{ type: 'successor', title: entry.keywords[0], officeId: entry.officeId, name: entry.name, keywords: entry.keywords }])).length) continue;
    const photo = await commonsPhoto(entry);
    if (photo) {
      photo.sourceId = `auto-${entry.officeId}-photo`;
      if (!catalog.sources.some(s => s.id === photo.sourceId)) {
        catalog.sources.push({ id: photo.sourceId, title: `${entry.name} 사진 원문 (Wikimedia Commons)`, url: 'https://commons.wikimedia.org' });
      }
    }
    applyAppointment(catalog, entry, confirmed, photo);
    watchlist = watchlist.filter(w => w !== entry);
    const date = confirmed.startsOn ? `임기 시작 ${confirmed.startsOn}` : `임명 확인 ${confirmed.approvalOn}`;
    applied.push(`${entry.name} (${entry.officeId}) ${date}`);
    console.log(`적용: ${applied[applied.length - 1]}`);
  } catch (e) {
    console.error(`${entry.name}: 확인 실패 ${e.message}`);
  }
}
if (applied.length && !dryRun) {
  await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  await writeFile('data/appointment-watchlist.json', JSON.stringify(watchlist, null, 2) + '\n');
}
// 2) 나머지 국내 직책과 장관급의 이탈·후임·대행, 정당 지도부 변동 자동 반영.
// 확정(매체 2곳 이상, 이름과 직책이 붙어 있음)일 때만 반영하고 애매하면 review에 남긴다.
const extended = [];
try {
  const targets = officeTargets(catalog);
  console.log(`스캔 대상 직책 ${targets.length}개, 기사 ${broad.length}건 (${fullScan ? '전 직위 심층' : '정기'})`);
  for (const change of await recentOnly(detectVacancies(broad, targets, review))) {
    if (applyVacancy(catalog, change)) extended.push(`${change.title} ${change.name} ${change.type}`);
  }
  for (const change of await recentOnly(detectSuccessors(broad, officeTargets(catalog), review))) {
    // 지명 때 확인해 둔 전 직책
    change.previousOfficeId ??= watchlist.find(w => w.officeId === change.officeId && w.name === change.name)?.previousOfficeId;
    applySuccessor(catalog, change);
    extended.push(`${change.title} ${change.name} 취임 ${change.startsOn}`);
  }
  for (const change of await recentOnly(detectActing(broad, officeTargets(catalog), review))) {
    applyActing(catalog, change);
    extended.push(`${change.title} 권한대행 ${change.name}`);
  }
  const assembly = JSON.parse(await readFile('data/assembly-members.json', 'utf8'));
  let assemblyChanged = false;
  for (const change of await recentOnly(detectPartyLeadership(broad, assembly, review))) {
    if (applyPartyLeadership(assembly, change)) {
      assemblyChanged = true;
      extended.push(`${change.party} ${change.title} ${change.previousName}→${change.name}`);
    }
  }
  if (extended.length && !dryRun) {
    await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
    if (assemblyChanged) await writeFile('data/assembly-members.json', JSON.stringify(assembly, null, 1) + '\n');
  }
  for (const line of extended) console.log(`확장 적용: ${line}`);
} catch (e) { errors.push(`확장 단계: ${e.message}`); }

// 사람에게 알릴 단서에서도 옛 기사를 뺀다. 검색이 많아지지 않게 열 건까지만 보고, 확인하지 못한 단서는 그대로 알린다.
try {
  const clues = review.filter(r => ['successor', 'acting', 'party-leadership'].includes(r.type) && r.reason !== '전에 이 직책을 맡았던 사람').slice(0, 10);
  const targets = new Map(officeTargets(catalog).map(t => [t.title, t.keywords]));
  for (const clue of clues.filter(c => targets.has(c.title))) {
    const { old } = await findOldNews(clue, targets.get(clue.title), { search, stats, today });
    if (!old) continue;
    review.splice(review.indexOf(clue), 1);
    console.log(`옛 기사로 보고 알리지 않음: ${clue.title} ${clue.name} (${old.date.toISOString().slice(0, 10)} '${old.title}')`);
  }
} catch (e) { errors.push(`옛 기사 확인: ${e.message}`); }

// 이미 임명돼 현직이 된 사람은 후보 목록에서 뺀다.
const holders = new Map(officeTargets(catalog).map(t => [t.officeId, t.holderName]));
const waiting = watchlist.filter(w => holders.get(w.officeId) !== w.name);
if (waiting.length !== watchlist.length && !dryRun) {
  await writeFile('data/appointment-watchlist.json', JSON.stringify(waiting, null, 2) + '\n');
}

console.log(applied.length || extended.length
  ? `자동 반영 ${applied.length + extended.length}건` : '자동 반영 없음');
for (const { query, reason } of stats.failures) console.error(`검색 실패: ${query}: ${reason}`);
for (const line of errors) console.error(`오류: ${line}`);
const failed = incomplete(stats) || errors.length > 0;
console.log(`뉴스 검색 ${stats.requests}건 중 ${stats.requests - stats.failures.length}건 성공, 사람이 확인할 단서 ${review.length}건`);
if (failed) console.log('이번 확인은 불완전해 변동이 없다고 볼 수 없습니다.');
if (process.env.PERSONNEL_RESULT) {
  await writeFile(process.env.PERSONNEL_RESULT, JSON.stringify({ applied: [...applied, ...extended], review, errors, failed,
    articles: broad.length, requests: stats.requests, failures: stats.failures }) + '\n');
}
