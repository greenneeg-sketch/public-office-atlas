// 인사 자동 반영에 쓰는 뉴스 검색. 검색어를 그대로 보내고, 실패한 검색은 세어 '변동 없음'과 구분한다.
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const JOIN = '(임명 OR 취임)';
const LEAVE = '(사임 OR 사퇴 OR 면직 OR 해임 OR 퇴임 OR 별세)';
// 정기 확인이 매번 훑는 검색어. 장관급부터 기초단체장까지 모든 자동 반영 직책을 덮는다.
export const REGULAR_QUERIES = [
  '장관 (임명 OR 재가 OR 취임)', '장관 (지명 OR 내정)', '장관 (사의 OR 면직 OR 사임 OR 사퇴 OR 퇴임)', '장관 (직무대행 OR 권한대행)',
  `국무총리 (지명 OR 임명 OR 사의 OR 사임)`, `(국정원장 OR 합참의장 OR 대통령비서실장) (지명 OR 내정 OR 임명 OR 취임 OR 사의)`,
  `차관 ${JOIN}`, `차관 ${LEAVE}`, `청장 ${JOIN}`, `청장 (사의 OR 사임 OR 면직 OR 직무대행 OR 퇴임)`,
  `(국세청장 OR 관세청장 OR 조달청장 OR 방위사업청장 OR 소방청장) ${JOIN}`, `(경찰청장 OR 해양경찰청장) ${JOIN}`,
  `(시도경찰청장 OR 지방경찰청장) (인사 OR 취임)`, `(참모총장 OR 해병대사령관) ${JOIN}`,
  `청와대 (수석비서관 OR 비서관 OR 대변인) (임명 OR 사의 OR 사임)`, '(국가안보실장 OR 정책실장 OR 경호처장) (임명 OR 사의)',
  `(공정거래위원장 OR 금융위원장 OR 방송통신위원장 OR 국무조정실장) ${JOIN}`, `(처장 OR 감사원장 OR 헌법재판소장) ${JOIN}`,
  `(대법원장 OR 법원행정처장 OR 검찰총장 OR 공소청장) (임명 OR 취임 OR 사의 OR 권한대행)`, `(고등법원장 OR 지방법원장) (보임 OR 취임)`,
  `(주미대사 OR 주중대사 OR 주일대사) (임명 OR 부임 OR 내정)`, '교육감 (취임 OR 당선 OR 사퇴 OR 별세 OR 직무정지)',
  '도지사 (취임 OR 당선 OR 사퇴 OR 별세 OR 권한대행)', '시장 (사퇴 OR 별세 OR 당선무효 OR 직무정지)', '군수 (사퇴 OR 별세 OR 당선무효 OR 직무정지)',
  '구청장 (사퇴 OR 별세 OR 당선무효 OR 직무정지)', '(시장 OR 군수 OR 구청장) 권한대행', '(시장 OR 군수 OR 구청장) 보궐선거 당선',
  '(시의회 OR 도의회) 의장 선출', '(당대표 OR 원내대표) 선출', '(국회의장 OR 상임위원장) 선출'
];
export const FULL_QUERIES = [...REGULAR_QUERIES,
  '차관급 인사 임명', '외청장 임명', '청와대 비서관 교체', '국정원 차장 임명', '중앙선거관리위원장 (선출 OR 사임)', '법제처장 임명',
  '시도지사 사퇴', '구청장 직 상실', '시장 직 상실', '군수 직 상실', '교육감 권한대행', '의회 의장 사퇴', '지방공소청장 (임명 OR 취임)', '이임식 청장'];

export function parseFeed(xml) {
  if (!/<rss[\s>]/i.test(xml) || !/<\/rss>/i.test(xml)) throw new Error('RSS 응답 형식 오류');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const pick = tag => item.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim();
    const title = pick('title')?.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const link = pick('link');
    const date = new Date(pick('pubDate') ?? '');
    return title && link && Number.isFinite(date.getTime()) ? [{ title, link, date }] : [];
  });
}

export function createSearch({ fetcher = fetch, days = 3, gap = 600, wait = pause } = {}) {
  const stats = { requests: 0, failures: [] };
  async function search(query, period = `when:${days}d`) {
    stats.requests++;
    const url = 'https://news.google.com/rss/search?' + new URLSearchParams({ q: `${query} ${period}`, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetcher(url, { headers: { 'user-agent': 'public-office-atlas appointment check' }, signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const articles = parseFeed(await response.text());
        await wait(gap);
        return articles;
      } catch (error) {
        if (attempt === 3) { stats.failures.push({ query, reason: error.message }); return []; }
        await wait(attempt * 2500);
      }
    }
  }
  async function searchAll(queries, period) {
    const seen = new Map();
    for (const query of queries) for (const article of await search(query, period)) {
      if (!seen.has(article.title)) seen.set(article.title, article);
    }
    return [...seen.values()];
  }
  return { search, searchAll, stats };
}
// 검색의 5분의 1 넘게 실패하면 '변동 없음'이라고 말할 수 없다.
export const incomplete = stats => stats.failures.length > stats.requests / 5;
