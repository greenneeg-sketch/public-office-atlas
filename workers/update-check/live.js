// 전광판에 띄울 SBS 뉴스 유튜브 라이브의 주소를 찾는다. 방송을 새로 열 때마다 영상 번호가 바뀐다.
export const LIVE_PAGE = 'https://www.youtube.com/@sbsnews8/live';
export const LIVE_LIST = 'https://www.youtube.com/@sbsnews8/streams';
const FRESH_MS = 3 * 60 * 1000;
const RETRY_MS = 30 * 1000;
const KEEP_MS = 12 * 3600 * 1000;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

// 재생할 수 있는 방송이면 { id, title }, 방송이 없으면 null. 알아볼 수 없는 페이지는 오류로 알린다.
export function readLive(html) {
  const canonical = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/([^"]+)"/)?.[1];
  if (canonical?.startsWith('channel/')) return null;
  const id = canonical?.match(/^watch\?v=([\w-]{11})$/)?.[1];
  const status = html.match(/"playabilityStatus":\{"status":"([A-Z_]+)"/)?.[1];
  if (!id || !status || status === 'LOGIN_REQUIRED') throw new Error(`알 수 없는 유튜브 페이지: ${status ?? '상태 없음'}`);
  // isLiveNow는 방송 중에도 가끔 빠진다. 그때는 '재생 가능 + 이어지는 라이브'로 판단한다.
  const onAir = /"isLiveNow":true/.test(html) || (status === 'OK' && html.includes('"liveStreamability":{'));
  if (!onAir || !/"playableInEmbed":true/.test(html)) return null;
  const title = (html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/ - YouTube$/, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name]);
  return { id, title };
}

// 채널의 '라이브' 목록에서 방송 중 표시가 붙은 첫 영상. 목록은 로그인 확인에 덜 막힌다.
export function readLiveList(html) {
  const cards = html.split('"lockupViewModel":{').slice(1);
  if (!cards.length) throw new Error('알 수 없는 유튜브 라이브 목록');
  const card = cards.find(text => text.includes('BADGE_STYLE_LIVE"'));
  if (!card) return null;
  const id = card.match(/"contentId":"([\w-]{11})"/)?.[1];
  if (!id) throw new Error('라이브 목록에서 영상 번호를 찾지 못함');
  const title = card.match(/"lockupMetadataViewModel":\{"title":\{"content":("(?:[^"\\]|\\.)*")/)?.[1];
  return { id, title: title ? JSON.parse(title) : '' };
}

async function findLive(load, loadList) {
  try {
    return readLive(await load());
  } catch (error) {
    if (!loadList) throw error;
    console.warn('SBS live page blocked, reading the list', error);
    return readLiveList(await loadList());
  }
}

// saved는 지난번 결과다. 못 읽었을 때는 반나절까지만 아는 주소를 그대로 쓴다.
export async function currentLive(saved, now, load, loadList) {
  if (saved && now - saved.checkedAt < (saved.failed ? RETRY_MS : FRESH_MS)) return saved;
  try {
    const live = await findLive(load, loadList);
    return { id: live?.id ?? null, title: live?.title ?? null, checkedAt: now, foundAt: now };
  } catch (error) {
    console.error('SBS live lookup failed', error);
    const known = saved?.id && now - saved.foundAt < KEEP_MS;
    return { id: known ? saved.id : null, title: known ? saved.title : null, checkedAt: now, foundAt: saved?.foundAt ?? 0, failed: true };
  }
}

export const loadLivePage = () => loadPage(LIVE_PAGE);
export const loadLiveList = () => loadPage(LIVE_LIST);

async function loadPage(address) {
  const response = await fetch(address, {
    headers: { 'Accept-Language': 'ko', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' },
    signal: AbortSignal.timeout(5_000)
  });
  if (!response.ok) throw new Error(`YouTube HTTP ${response.status}`);
  return response.text();
}
