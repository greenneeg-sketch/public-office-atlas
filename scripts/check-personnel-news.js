// 행정부·청와대·국정원·시도지사·북한·백악관·해외 지도자 인사 뉴스를
// Google 뉴스 RSS로 확인해, 최근 기사가 있으면 검토 이슈 본문을 만든다.
// 자동 반영은 하지 않는다. 공식 근거 확인 후 사람이 data/catalog.json을 고친다.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const QUERIES = [
  '장관 임명 OR 장관 후보자 지명 OR 차관 임명',
  '청와대 수석비서관 임명 OR 대통령비서실장 임명 OR 정책실장 임명',
  '국가정보원장 임명 OR 국정원 차장 임명',
  '시도지사 사임 OR 광역단체장 사퇴',
  '대법원장 임명 OR 헌법재판소장 임명 OR 대법관 임명',
  '북한 내각 총리 OR 북한 외무상 OR 국무위원회 위원장',
  '백악관 장관 임명 OR 미국 국무장관 교체',
  '총리 사임 OR 대통령 사임 OR 총리 교체'
];
const KEYWORDS = ['임명했다', '임명 강행', '지명했다', '내정했다', '취임했다', '사임했다', '사퇴했다', '사의를 표명', '해임했다', '후보자로 지명', '장관에 임명', '원장에 임명', '수석에 임명'];
const HOURS = 36;

function parseItems(xml) {
  const items = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const pick = tag => block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim();
    const title = pick('title')?.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    const link = pick('link');
    const pubDate = pick('pubDate');
    if (title && link && pubDate) items.push({ title, link, date: new Date(pubDate) });
  }
  return items;
}

const since = Date.now() - HOURS * 3600_000;
const found = new Map();
for (const query of QUERIES) {
  const url = 'https://news.google.com/rss/search?q=' +
    encodeURIComponent(`${query} when:2d`) + '&hl=ko&gl=KR&ceid=KR:ko';
  try {
    const response = await fetch(url, { headers: { 'user-agent': 'public-office-atlas personnel check' } });
    if (!response.ok) { console.error(`query failed ${response.status}: ${query}`); continue; }
    for (const item of parseItems(await response.text())) {
      if (item.date.getTime() < since) continue;
      if (!KEYWORDS.some(word => item.title.includes(word))) continue;
      if (!found.has(item.title)) found.set(item.title, item);
    }
  } catch (error) {
    console.error(`query error: ${query}: ${error.message}`);
  }
}

const items = [...found.values()].sort((a, b) => b.date - a.date).slice(0, 40);
const reportDir = process.argv.includes('--report')
  ? process.argv[process.argv.indexOf('--report') + 1] : '.';
await mkdir(reportDir, { recursive: true });
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const summary = items.length
  ? `인사 관련 최근 기사 ${items.length}건 (최근 ${HOURS}시간)`
  : `인사 관련 최근 기사 없음 (최근 ${HOURS}시간)`;
await writeFile(join(reportDir, 'summary.md'), `## 인사 변동 확인\n\n${summary}\n`);
console.log(summary);
if (items.length) {
  const lines = items.map(item =>
    `- [${item.title}](${item.link}) (${item.date.toISOString().slice(0, 16).replace('T', ' ')} UTC)`);
  await writeFile(join(reportDir, 'issue-title.txt'), `[인사 검토] ${today} 공직 인사 변동 확인`);
  await writeFile(join(reportDir, 'issue.md'),
    `최근 ${HOURS}시간 인사 관련 기사입니다. 지명/후보 발표와 실제 임명·취임·사임을 구분하고, ` +
    `공식 근거(실제 적용일)와 사진 이용 조건(공공누리/CC만)을 확인한 뒤 data/catalog.json에 반영하세요.\n\n` +
    lines.join('\n') + '\n');
}
