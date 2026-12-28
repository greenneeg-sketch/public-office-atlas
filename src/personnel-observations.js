const QUERIES = [
  '장관 임명 OR 장관 후보자 지명 OR 차관 임명',
  '청와대 수석비서관 임명 OR 대통령비서실장 임명 OR 정책실장 임명',
  '국가정보원장 임명 OR 국정원 차장 임명',
  '시도지사 사임 OR 광역단체장 사퇴',
  '대법원장 임명 OR 헌법재판소장 임명 OR 대법관 임명',
  '북한 내각 총리 OR 북한 외무상 OR 국무위원회 위원장',
  '백악관 장관 임명 OR 미국 국무장관 교체',
  '총리 사임 OR 대통령 사임 OR 총리 교체',
  // 기초자치단체장·법원장·교육감·시도의회 의장·정당 지도부는 확정 시 자동 반영되지만,
  // 애매한 변동(사의 표명, 정기인사 명단 등)은 검토 이슈로 잡는다.
  '시장 사임 OR 군수 사임 OR 구청장 사임 OR 기초자치단체장 사퇴',
  '시도교육감 사임 OR 교육감 취임 OR 교육감 사퇴',
  '고등법원장 인사 OR 지방법원장 인사 OR 법원장 정기인사',
  '당대표 선출 OR 원내대표 선출 OR 정당 지도부 교체',
  '시의회 의장 선출 OR 도의회 의장 선출 OR 시의회 의장 사임 OR 도의회 의장 사임',
  // 나머지 국내 직책: 확정 시 자동 반영되지만 애매한 변동은 검토 이슈로 잡는다
  '차관 임명 OR 차관 사임 OR 외청장 임명 OR 청장 취임',
  '수석비서관 임명 OR 비서관 임명 OR 청와대 대변인 교체',
  '경찰청장 임명 OR 시도경찰청장 인사 OR 검찰총장 임명 OR 공소청장 인사',
  '감사원장 임명 OR 공정거래위원장 임명 OR 금융위원장 임명 OR 국무조정실장 임명',
  '한국은행 총재 임명 OR 한은 총재 지명 OR 금융감독원장 임명 OR 금감원장 사의',
  '대사 임명 OR 참모총장 임명 OR 국정원 차장 임명 OR 법원행정처장 임명',
  '국회의장 선출 OR 상임위원장 선출 OR 시도지사 권한대행'
];
const KEYWORDS = ['임명했다', '임명 강행', '지명했다', '내정했다', '취임했다', '사임했다', '사퇴했다', '사의를 표명', '사의를 밝혔다', '해임했다', '후보자로 지명', '장관에 임명', '원장에 임명', '수석에 임명', '선출됐다', '당선됐다', '보임됐다', '전보됐다', '정기인사'];
// 한 분야 기사가 검토 목록을 독점하지 않도록 질의별 상한을 둔다.
const MAX_PER_QUERY = 8;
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

async function readFeed(url, since, fetcher) {
  const response = await fetcher(url, {
    headers: { 'user-agent': 'public-office-atlas personnel check' },
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const xml = await response.text();
  if (!/<rss[\s>]/i.test(xml) || !/<\/rss>/i.test(xml)) throw new Error('RSS 응답 형식 오류');
  return parseItems(xml).filter(item =>
    item.date.getTime() >= since && KEYWORDS.some(word => item.title.includes(word)));
}

export async function checkPersonnelNews(now = Date.now(), fetcher = fetch) {
  const since = now - HOURS * 3600_000;
  const found = new Map();
  const errors = [];
  for (let start = 0; start < QUERIES.length; start += 4) {
    const queries = QUERIES.slice(start, start + 4);
    const results = await Promise.allSettled(queries.map(query => readFeed(
      'https://news.google.com/rss/search?q=' + encodeURIComponent(`${query} when:2d`) + '&hl=ko&gl=KR&ceid=KR:ko',
      since, fetcher)));
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        errors.push({ query: queries[index], reason: result.reason.message });
        return;
      }
      const newest = [...result.value].sort((a, b) => b.date - a.date).slice(0, MAX_PER_QUERY);
      for (const item of newest) if (!found.has(item.title)) found.set(item.title, item);
    });
  }
  const items = [...found.values()].sort((a, b) => b.date - a.date).slice(0, 40);
  return { items, errors, hours: HOURS, checkedQueries: QUERIES.length - errors.length };
}

export async function checkDirectPersonnelNews(now = Date.now(), fetcher = fetch) {
  const feeds = [
    'https://www.yna.co.kr/rss/politics.xml',
    'https://news.sbs.co.kr/news/SectionRssFeed.do?sectionId=01&plink=RSSREADER'
  ];
  const since = now - HOURS * 3600_000;
  const results = await Promise.allSettled(feeds.map(url => readFeed(url, since, fetcher)));
  const fetched = results.filter(result => result.status === 'fulfilled');
  if (!fetched.length) return { status: 'unavailable' };
  const publicOffices = /대통령|총리|장관|차관|검찰총장|국정원|대법관|대법원장|헌재|청와대|단체장|국무부|대사|한은|한국은행|금감원|금융감독원/u;
  const titles = new Set(fetched.flatMap(result => result.value)
    .filter(item => publicOffices.test(item.title)).map(item => item.title));
  return { status: 'partial', articles: titles.size, directFeeds: true };
}

// 자동 반영이 새로 등록한 인물 중, 이름이 같은 기존 인물이 있어 사람이 확인할 대상
export function identityReviewLines(catalog) {
  const roles = id => catalog.terms.filter(t => t.personId === id)
    .map(t => catalog.offices.find(o => o.id === t.officeId)?.title).join(', ') || '직책 기록 없음';
  return catalog.people.filter(p => p.identityReviewIds?.length).map(p =>
    `- ${p.name}: ${roles(p.id)} (\`${p.id}\`) ↔ `
    + p.identityReviewIds.map(id => `${roles(id)} (\`${id}\`)`).join(' / '));
}

// 확인이 온전히 끝났고 정하지 못한 단서도 동명이인도 없을 때만 검토 이슈를 닫는다.
export const settledReview = (result, catalog) =>
  Boolean(result) && !result.failed && !result.review.length && !identityReviewLines(catalog).length;
