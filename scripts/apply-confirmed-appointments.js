// watchlist 후보자의 임명 확정을 뉴스에서 확인하면 catalog에 자동 반영한다.
// 확정 기준은 src/appointment-autoapply.js 참고 (매체 2곳 이상, 재가/임명 확정 표현).
import { readFile, writeFile } from 'node:fs/promises';
import { confirmFromArticles, applyAppointment, discoverFromArticles } from '../src/appointment-autoapply.js';
import { officeTargets, detectVacancies, detectSuccessors, detectActing, detectPartyLeadership,
  applyVacancy, applySuccessor, applyActing, applyPartyLeadership } from '../src/extended-autoapply.js';

const dryRun = process.argv.includes('--dry-run');
const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
let watchlist = JSON.parse(await readFile('data/appointment-watchlist.json', 'utf8'));

async function articlesFor(entry) {
  const q = encodeURIComponent(`${entry.name} ${entry.keywords[0]} 임명 재가 when:3d`);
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

async function commonsPhoto(name) {
  try {
    const q = encodeURIComponent(name);
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&format=json`,
      { headers: { 'user-agent': 'public-office-atlas' }, signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    for (const page of Object.values(data.query?.pages ?? {})) {
      if (!page.title.includes(name)) continue;
      const ii = page.imageinfo?.[0];
      const license = ii?.extmetadata?.LicenseShortName?.value ?? '';
      if (!/CC|Public domain/i.test(license)) continue;
      return { url: ii.url.split('?')[0], sourceId: undefined, credit: 'Wikimedia Commons', rights: license };
    }
  } catch { /* 사진 없이 진행 */ }
  return null;
}

// 1) 모르는 인사 발견: 넓은 인사 뉴스를 훑어 새 후보자를 watchlist에 추가
try {
  const broad = [];
  for (const q of ['장관 지명', '장관 임명 재가', '국정원장 지명', '합참의장 내정', '대통령비서실장 임명']) {
    broad.push(...await articlesFor({ name: '', keywords: [q] }).catch(() => []));
  }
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
    const photo = await commonsPhoto(entry.name);
    if (photo) {
      photo.sourceId = `auto-${entry.officeId}-photo`;
      if (!catalog.sources.some(s => s.id === photo.sourceId)) {
        catalog.sources.push({ id: photo.sourceId, title: `${entry.name} 사진 원문 (Wikimedia Commons)`, url: 'https://commons.wikimedia.org' });
      }
    }
    applyAppointment(catalog, entry, confirmed, photo);
    watchlist = watchlist.filter(w => w !== entry);
    applied.push(`${entry.name} (${entry.officeId}) 임기 시작 ${confirmed.startsOn}`);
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
  const broad = [];
  for (const q of ['시장 사임', '군수 사임', '구청장 사임', '기초자치단체장 별세', '시장 직무정지',
    '보궐선거 시장 당선', '보궐선거 군수 당선', '교육감 사임', '교육감 취임', '교육감 당선',
    '지방법원장 보임', '고등법원장 보임', '법원장 취임', '당대표 선출', '원내대표 선출',
    '시장 권한대행', '군수 권한대행', '시의회 의장 선출', '도의회 의장 선출', '시의회 의장 사임', '도의회 의장 사임']) {
    broad.push(...await articlesFor({ name: '', keywords: [q] }).catch(() => []));
  }
  const targets = officeTargets(catalog);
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
