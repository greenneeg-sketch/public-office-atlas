import { setTimeout as pause } from 'node:timers/promises';

// 공식 페이지를 읽는다. 세 번 실패하면 오류로 끝내 '변동 없음'과 구분한다.
export async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      // 요청이 많다고 하면 상대가 정한 시간만큼(없으면 30초, 길어도 60초) 기다린다.
      if (res.status === 429) await pause(Math.min(Number(res.headers.get('retry-after')) || 30, 60) * 1000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url} 열기 실패: ${error.cause?.code ?? error.message}`);
      await pause(attempt * 5000);
    }
  }
}

// 여러 기관이 서버 하나를 함께 쓰면 몰아서 읽을 때 접속을 끊는다. 하나씩 쉬어 가며 읽고,
// 끊기면 오래 쉬었다가 두 번까지 다시 읽는다. 그래도 안 되면 더 두드리지 않고 멈춘다.
export async function readSite(urls, read, { gap = 4000, rest = 45_000, wait = pause } = {}) {
  const texts = new Map();
  for (const [i, url] of urls.entries()) {
    if (i) await wait(gap);
    let text = await read(url);
    for (let retry = 0; !text && retry < 2; retry++) { await wait(rest); text = await read(url); }
    if (!text) break;
    texts.set(url, text);
  }
  return texts;
}
