// 인사 자동 반영에 쓰는 뉴스 검색. 검색어를 그대로 보내고, 실패한 검색은 세어 '변동 없음'과 구분한다.
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// 한 검색어에 직책 하나와 변동 하나만 넣는다. 여러 낱말을 OR로 묶으면 Google이 기사를 절반 넘게 빠뜨린다
// (2026-12-23 확인: 장관 47건 대 105건, 청장 43건 대 86건).
const each = (offices, changes) => offices.flatMap(office => changes.map(change => `${office} ${change}`));
// 정기 확인이 매번 훑는 검색어. 장관급부터 기초단체장까지 모든 자동 반영 직책을 덮는다.
export const REGULAR_QUERIES = [
  ...each(['장관'], ['임명', '취임', '임명안 재가', '지명', '사의', '면직', '사퇴', '퇴임', '직무대행']),
  ...each(['국무총리'], ['지명', '취임', '사의']), ...each(['국정원장', '합참의장'], ['임명', '취임']),
  ...each(['차관'], ['임명', '취임', '사의', '면직']), ...each(['청장'], ['임명', '취임', '사의', '퇴임', '직무대행']),
  ...each(['국세청장', '관세청장', '방위사업청장', '소방청장', '해양경찰청장'], ['임명']), ...each(['경찰청장'], ['임명', '취임', '직무대행']),
  '시도경찰청장 인사', ...each(['참모총장'], ['임명', '취임']), '해병대사령관 취임',
  ...each(['청와대 비서실장', '청와대 수석', '청와대 비서관', '청와대 대변인'], ['임명', '사의']), '국가안보실장 임명', '국가안보실 차장 임명',
  '경호처장 임명', '공정거래위원장 임명', '금융위원장 임명', ...each(['한국은행 총재', '금융감독원장'], ['임명', '취임']), '방송미디어통신위원장 임명', '국무조정실장 임명', '감사원장 임명', '처장 임명',
  '헌법재판소장 취임', ...each(['대법원장'], ['취임', '권한대행']), '법원행정처장 임명', '검찰총장 임명', '검찰총장 직무대행',
  ...each(['공소청장', '중수청장'], ['임명', '취임']), '공수처장 임명', '원자력안전위원장 임명', '국가교육위원장 임명', ...each(['고등법원장', '지방법원장'], ['취임']), '법원장 인사',
  ...each(['주미대사', '주중대사', '주일대사'], ['임명']), ...each(['교육감'], ['취임', '사퇴', '직무정지', '권한대행']),
  ...each(['도지사'], ['취임', '사퇴', '권한대행']), ...each(['시장', '군수', '구청장'], ['사퇴', '별세', '당선무효', '직무정지', '권한대행']),
  '시장 보궐선거 당선', '군수 보궐선거 당선', '구청장 보궐선거 당선', '시의회 의장 선출', '도의회 의장 선출',
  '당대표 선출', '원내대표 선출', '신임 당대표', '새 대표 선출', '정책위의장 임명', '사무총장 임명', '비대위원장 임명', '국회의장 선출', '상임위원장 선출'
];
export const FULL_QUERIES = [...REGULAR_QUERIES,
  '차관급 인사 임명', '외청장 임명', '국정원 차장 임명', '중앙선거관리위원장 선출', '법제처장 임명', '조달청장 임명', '통계청장 임명',
  ...each(['시장', '군수', '구청장'], ['직 상실', '취임']), '의회 의장 사퇴', '지방공소청장 취임', '청장 이임식', '장관 이임식'];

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

// Google이 이 서버에 답하지 않으면 검색마다 30초씩 걸려 실행이 15분 제한에 잘린다(2026-12-24 08:17).
// 잇달아 giveUpAfter건 실패하거나 모두 합쳐 limit을 넘기면, 남은 검색은 묻지 않고 실패로 적는다.
export function createSearch({ fetcher = fetch, days = 3, gap = 600, wait = pause, giveUpAfter = 9, limit = 5 * 60_000, now = Date.now } = {}) {
  const stats = { requests: 0, failures: [] };
  const startedAt = now();
  let missed = 0;
  async function search(query, period = `when:${days}d`) {
    stats.requests++;
    const stopped = missed >= giveUpAfter ? '연달아 실패해 검색을 멈춤' : now() - startedAt >= limit ? '제한 시간을 넘겨 검색을 멈춤' : null;
    if (stopped) { stats.failures.push({ query, reason: stopped }); return []; }
    const url = 'https://news.google.com/rss/search?' + new URLSearchParams({ q: `${query} ${period}`, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetcher(url, { headers: { 'user-agent': 'public-office-atlas appointment check' }, signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const articles = parseFeed(await response.text());
        missed = 0;
        await wait(gap);
        return articles;
      } catch (error) {
        if (attempt === 3) { missed++; stats.failures.push({ query, reason: error.message }); return []; }
        await wait(attempt * 2500);
      }
    }
  }
  async function searchAll(queries, period) {
    const seen = new Map();
    const waiting = [...queries];
    const worker = async () => {
      while (waiting.length) for (const article of await search(waiting.shift(), period)) {
        if (!seen.has(article.title)) seen.set(article.title, article);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return [...seen.values()];
  }
  return { search, searchAll, stats };
}
// 검색의 5분의 1 넘게 실패하면 '변동 없음'이라고 말할 수 없다.
export const incomplete = stats => stats.failures.length > stats.requests / 5;
