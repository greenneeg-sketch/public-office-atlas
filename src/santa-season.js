// 산타는 해마다 서울 시간 12월 1일부터 28일까지만 온다. 2026년은 사용자 요청으로 28일 낮에 먼저 끝냈다.
export function isSantaSeason(now) {
  const seoul = new Date(now + 9 * 3600_000);
  return seoul.getUTCFullYear() > 2026 && seoul.getUTCMonth() === 11 && seoul.getUTCDate() <= 28;
}
