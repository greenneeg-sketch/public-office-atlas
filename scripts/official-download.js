import { setTimeout as pause } from 'node:timers/promises';

// 공식 페이지를 읽는다. 세 번 실패하면 오류로 끝내 '변동 없음'과 구분한다.
export async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000),
        headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url} 열기 실패: ${error.cause?.code ?? error.message}`);
      await pause(attempt * 5000);
    }
  }
}
