// watchlist 후보자의 임명 확정을 뉴스에서 확인하면 catalog에 자동 반영한다.
// 확정 기준은 src/appointment-autoapply.js 참고 (매체 2곳 이상, 재가/임명 확정 표현).
import { readFile, writeFile } from 'node:fs/promises';
import { confirmFromArticles, applyAppointment, discoverFromArticles, photoIdentifies } from '../src/appointment-autoapply.js';
import { officeTargets, detectVacancies, detectSuccessors, detectActing, detectPartyLeadership,
  applyVacancy, applySuccessor, applyActing, applyPartyLeadership } from '../src/extended-autoapply.js';

const dryRun = process.argv.includes('--dry-run');
// '최신 정보 확인' 버튼(workflow_dispatch)으로 실행되면 전 직위 심층 스캔:
// 질의를 넓히고 기간을 7일로 늘리고, 구글 뉴스 과부하를 피해 간격을 둔다.
const fullScan = process.argv.includes('--full') || process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
let watchlist = JSON.parse(await readFile('data/appointment-watchlist.json', 'utf8'));

async function articlesFor(entry) {
  const q = encodeURIComponent(`${entry.name} ${entry.keywords[0]} 임명 재가 when:${fullScan ? '7d' : '3d'}`);
  const res = await fetch(`https://news.google.com/rss/search?q=${q}&hl=ko&gl=KR&ceid=KR:ko`,
    { headers: { 'user-agent': 'public-office-atlas appointment check' }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const pick = tag => m[1].match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim();
    const title = pick('title')?.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    const link = pick('link'), pubDate = pick('pubDate');
    if (title && link && pubDate) items.push({ title, link, date: new Date(pubDate) });
  }
  return items;
}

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

async function broadArticles(queries) {
  const seen = new Map();
  for (const q of queries) {
    for (const a of await articlesFor({ name: '', keywords: [q] }).catch(() => [])) {
      if (!seen.has(a.title)) seen.set(a.title, a);
    }
    if (fullScan) await sleep(700);
  }
  return [...seen.values()];
}

// 1) 모르는 인사 발견: 넓은 인사 뉴스를 훑어 새 후보자를 watchlist에 추가
try {
  const broad = await broadArticles(['장관 지명', '장관 임명 재가', '국정원장 지명', '합참의장 내정', '대통령비서실장 임명',
    ...(fullScan ? ['장관 사임', '장관 해임', '국무총리 사임'] : [])]);
  const discovered = discoverFromArticles(broad, catalog, watchlist);
  for (const d of discovered) { watchlist.push(d); console.log(`발견: ${d.name} (${d.officeId}) watchlist 추가`); }
  if (discovered.length && !dryRun) {
    await writeFile('data/appointment-watchlist.json', JSON.stringify(watchlist, null, 2) + '\n');
  }
} catch (e) { console.error('발견 단계 실패', e.message); }

const applied = [];
for (const entry of [...watchlist]) {
  try {
    const confirmed = confirmFromArticles(await articlesFor(entry), entry);
    if (!confirmed) { console.log(`${entry.name}: 미확정`); continue; }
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
// 2) 확장 범위: 기초자치단체장·교육감·법원장·시도의회 의장·정당 지도부 변동 자동 반영.
// 확정(매체 2곳 이상, 직책+지역 정확 일치)일 때만 반영하고 애매하면 건너뛴다.
const extended = [];
try {
  const queries = ['시장 사임', '군수 사임', '구청장 사임', '기초자치단체장 별세', '시장 직무정지',
    '보궐선거 시장 당선', '보궐선거 군수 당선', '교육감 사임', '교육감 취임', '교육감 당선',
    '지방법원장 보임', '고등법원장 보임', '법원장 취임', '당대표 선출', '원내대표 선출',
    '시장 권한대행', '군수 권한대행', '시의회 의장 선출', '도의회 의장 선출', '시의회 의장 사임', '도의회 의장 사임',
    // 나머지 국내 직책 전부: 차관·외청장·청와대·시도지사·경찰/공소청·헌법기관 등
    '차관 임명', '차관 사임', '외청장 임명', '청장 임명', '청장 취임', '처장 임명', '원장 임명',
    '수석비서관 임명', '비서관 임명', '청와대 대변인 임명', '국가안보실장 임명', '대통령경호처장 임명',
    '시도지사 사임', '도지사 사임', '광역시장 사임', '보궐선거 도지사 당선', '시도지사 권한대행',
    '경찰청장 임명', '시도경찰청장 인사', '검찰총장 임명', '공소청장 인사', '지방공소청장 인사',
    '대법원장 임명', '법원행정처장 임명', '헌법재판소장 임명', '감사원장 임명', '선관위원장 선출',
    '공정거래위원장 임명', '금융위원장 임명', '국무조정실장 임명', '법제처장 임명',
    '국정원 차장 임명', '합참의장 임명', '참모총장 임명', '대사 임명', '주미대사 임명',
    '국회의장 선출', '상임위원장 선출', '위원장 선출 국회', '인사이동 임명 취임'];
  const broad = await broadArticles(fullScan ? queries : queries.slice(0, 20));
  const targets = officeTargets(catalog);
  console.log(`스캔 대상 직책 ${targets.length}개, 기사 ${broad.length}건 (${fullScan ? '전 직위 심층' : '정기'})`);
  for (const change of detectVacancies(broad, targets)) {
    if (applyVacancy(catalog, change)) extended.push(`${change.title} ${change.name} ${change.type}`);
  }
  for (const change of detectSuccessors(broad, officeTargets(catalog))) {
    applySuccessor(catalog, change);
    extended.push(`${change.title} ${change.name} 취임 ${change.startsOn}`);
  }
  for (const change of detectActing(broad, officeTargets(catalog))) {
    applyActing(catalog, change);
    extended.push(`${change.title} 권한대행 ${change.name}`);
  }
  const assembly = JSON.parse(await readFile('data/assembly-members.json', 'utf8'));
  let assemblyChanged = false;
  for (const change of detectPartyLeadership(broad, assembly)) {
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
} catch (e) { console.error('확장 단계 실패', e.message); }

console.log(applied.length || extended.length
  ? `자동 반영 ${applied.length + extended.length}건` : '자동 반영 없음');
