import { setTimeout as pause } from 'node:timers/promises';

// 가끔 몇 분씩 연결되지 않는 사이트(통일부)에 쓰는 대기 시간. 모두 합쳐 4분쯤 버틴다.
export const PATIENT = [5000, 20_000, 60_000, 120_000];

// 공식 페이지를 읽는다. 끝내 실패하면 오류로 끝내 '변동 없음'과 구분한다.
export async function download(url, { waits = [5000, 10_000], wait = pause, fetcher = fetch, read = res => res.text() } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetcher(url, { signal: AbortSignal.timeout(20_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      // 요청이 많다고 하면 상대가 정한 시간만큼(없으면 30초, 길어도 60초) 기다린다.
      if (res.status === 429) await wait(Math.min(Number(res.headers.get('retry-after')) || 30, 60) * 1000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await read(res);
    } catch (error) {
      if (attempt === waits.length) throw new Error(`${url} 열기 실패: ${error.cause?.code ?? error.message}`);
      await wait(waits[attempt]);
    }
  }
}

// 법무부·경찰청·국토교통부·외교부는 처음 접속하면 쿠키를 주고 같은 주소로 다시 보낸다.
// fetch는 쿠키를 돌려주지 않아 끝없이 넘어가므로, 한 번 읽는 동안만 쿠키를 들고 따라간다.
export async function fetchPage(url, options = {}, fetcher = fetch) {
  const jars = new Map();
  for (let hop = 0; hop < 10; hop++) {
    const { hostname } = new URL(url);
    const jar = jars.get(hostname) ?? jars.set(hostname, new Map()).get(hostname);
    const cookie = [...jar].map(pair => pair.join('=')).join('; ');
    const response = await fetcher(url, { ...options, redirect: 'manual', headers: { ...options.headers, ...(cookie ? { cookie } : {}) } });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^\s*([^=;\s]+)=([^;]*)/.exec(line) ?? [];
      if (name) jar.set(name, value);
    }
    const next = response.status >= 300 && response.status < 400 && response.headers.get('location');
    if (!next) return response;
    await response.body?.cancel();
    url = new URL(next, url).href;
  }
  throw new Error('주소가 계속 넘어감');
}
