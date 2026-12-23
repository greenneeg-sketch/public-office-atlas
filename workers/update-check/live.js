// 전광판에 띄울 SBS 뉴스 유튜브 라이브의 주소를 찾는다. 방송을 새로 열 때마다 영상 번호가 바뀐다.
export const LIVE_PAGE = 'https://www.youtube.com/@sbsnews8/live';
const FRESH_MS = 3 * 60 * 1000;
const KEEP_MS = 12 * 3600 * 1000;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

// 재생할 수 있는 방송이면 { id, title }, 방송이 없으면 null. 알아볼 수 없는 페이지는 오류로 알린다.
export function readLive(html) {
  const canonical = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/([^"]+)"/)?.[1];
  if (canonical?.startsWith('channel/')) return null;
  const id = canonical?.match(/^watch\?v=([\w-]{11})$/)?.[1];
  const status = html.match(/"playabilityStatus":\{"status":"([A-Z_]+)"/)?.[1];
  if (!id || !status || status === 'LOGIN_REQUIRED') throw new Error(`알 수 없는 유튜브 페이지: ${status ?? '상태 없음'}`);
  if (!/"isLiveNow":true/.test(html) || !/"playableInEmbed":true/.test(html)) return null;
  const title = (html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/ - YouTube$/, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name]);
  return { id, title };
}

// saved는 지난번 결과다. 못 읽었을 때는 반나절까지만 아는 주소를 그대로 쓴다.
export async function currentLive(saved, now, load) {
  if (saved && now - saved.checkedAt < FRESH_MS) return saved;
  try {
    const live = readLive(await load());
    return { id: live?.id ?? null, title: live?.title ?? null, checkedAt: now, foundAt: now };
  } catch (error) {
    console.error('SBS live lookup failed', error);
    const known = saved?.id && now - saved.foundAt < KEEP_MS;
    return { id: known ? saved.id : null, title: known ? saved.title : null, checkedAt: now, foundAt: saved?.foundAt ?? 0 };
  }
}

export async function loadLivePage() {
  const response = await fetch(LIVE_PAGE, {
    headers: { 'Accept-Language': 'ko', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' },
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`YouTube HTTP ${response.status}`);
  return response.text();
}
