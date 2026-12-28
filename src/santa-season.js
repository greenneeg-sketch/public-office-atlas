// 산타는 해마다 서울 시간 12월 1일부터 28일까지만 온다.
export function isSantaSeason(now) {
  const seoul = new Date(now + 9 * 3600_000);
  return seoul.getUTCMonth() === 11 && seoul.getUTCDate() <= 28;
}
