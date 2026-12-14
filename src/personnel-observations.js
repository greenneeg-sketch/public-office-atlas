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
      for (const item of result.value) if (!found.has(item.title)) found.set(item.title, item);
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
  const publicOffices = /대통령|총리|장관|차관|검찰총장|국정원|대법관|대법원장|헌재|청와대|단체장|국무부|대사/u;
  const titles = new Set(fetched.flatMap(result => result.value)
    .filter(item => publicOffices.test(item.title)).map(item => item.title));
  return { status: 'partial', articles: titles.size, directFeeds: true };
}
