// 하늘섬 뉴스 스튜디오의 홀로그램 방송 차례. 화면과 떼어 두어 따로 시험한다.
// 좌표는 건물 기준(u, w)이고, yaw가 0이면 카메라(+w) 쪽을 본다.
export const table = { u: 5.8, w: 1.15, r: .82 };
export const inRoom = ({ u, v = 0, w }) => v < 2.9 && u > .95 && u < 10.6 && w > -3.9 && w < 6.2;       // sky-plan.js의 studio.room과 같다
export const apart = .32;                                 // makeWay의 기본 거리와 같다
const walkR = 1.22;

// who: 0 앵커, 1 현장 기자. 가상의 대화이며 실제 인물의 말이 아니다.
export const stages = [
  { name: 'building', long: 22, lines: [[1.6, 3.6, 0, '국회의사당을 홀로그램으로 띄웠습니다.'], [6.2, 4.2, 0, '기둥 스물네 개가 지붕을 받치고 있고요,'], [11, 3.8, 0, '둥근 지붕의 지름은 46미터입니다.'], [16.4, 4.4, 0, '바로잡습니다. 지름은 64미터입니다.']] },
  { name: 'link', long: 25, lines: [[.8, 3, 0, '국회 앞 기자를 연결합니다.'], [4.8, 3.6, 1, '네, 저는 국회 앞에 나와 있습니다.'], [9.2, 3.2, 0, '현장은 어떻게 취재하고 있습니까?'], [13, 4.4, 1, '드론 세 대가 저희와 함께 찍고 있습니다.'], [18.4, 3.4, 1, '새 소식이 들어오면 다시 전하겠습니다.']] },
  { name: 'weather', long: 14, lines: [[1.4, 3.4, 0, '한반도를 띄워 보겠습니다.'], [5.6, 5, 0, 'weather']] }
];
export const round = stages.reduce((sum, { long }) => sum + long, 0);
const clamp = value => Math.max(0, Math.min(1, value)), ease = value => (value = clamp(value)) * value * (3 - 2 * value);
const mix = (a, b, t) => a + (b - a) * t;

// 서울의 지금 날씨 한 줄. 받은 자료가 없으면 지어내지 않는다.
export function weatherLine(info) {
  if (!info?.text || !Number.isFinite(info.temperature)) return '서울의 날씨 자료를 기다리고 있습니다.';
  const degrees = Math.round(info.temperature);
  return `지금 서울은 ${info.text}, ${degrees < 0 ? `영하 ${-degrees}` : degrees}도입니다.`;
}

// air: 사람이 앵커석에서 방송 중이면 현장 연결만 되풀이한다. still: 움직임 줄이기에서는 장면만 바뀐다.
export function hologramState(time, { air = false, still = false } = {}) {
  let left = air ? time % stages[1].long : ((time % round) + round) % round, index = air ? 1 : 0;
  if (!air) while (left >= stages[index].long) left -= stages[index++].long;
  const { name, long, lines } = stages[index];
  const shown = from => still ? 1 : ease((left - from) / 1.5) * ease((long - .15 - left) / 1.1);
  const line = lines.find(([at, wide]) => left >= at && left < at + wide) ?? null;
  const say = line && { who: line[2], text: line[3], level: still ? 1 : ease((left - line[0]) / .25) * ease((line[0] + line[1] - left) / .25) };
  // 앵커는 홀로그램 뒤를 돌아 반대편으로 걷는다: 왼쪽 → 오른쪽(의사당), 오른쪽 → 왼쪽(날씨)
  const walk = index === 0 ? ease((left - 5) / 6) : index === 1 ? 1 : 1 - ease((left - 6.5) / 5), part = still ? (index === 1 ? 1 : 0) : walk;
  const turn = Math.PI * (1 + part), u = table.u + walkR * Math.cos(turn), w = table.w + walkR * Math.sin(turn) * .92;
  const pace = still ? 0 : index === 0 ? pulse((left - 5) / 6) : index === 2 ? pulse((left - 6.5) / 5) : 0;
  return { name, left, walk: part, pace,
    building: name === 'weather' ? 0 : name === 'building' ? (still ? 1 : ease((left - .2) / 2)) : still ? 1 : ease((long - .15 - left) / 1.1),
    aside: name === 'link' ? (still ? 1 : ease(left / 1.8)) : 0,
    reporter: name === 'link' ? shown(3) : 0, land: name === 'weather' ? shown(.5) : 0,
    say, anchor: { u, w, yaw: facing(u, w, index, say, pace, index === 2) } };
}
const pulse = value => value <= 0 || value >= 1 ? 0 : Math.min(1, 5 * value * (1 - value) * 1.2);
function facing(u, w, index, say, pace, back) {
  const to = Math.atan2(table.u - u, table.w - w), front = Math.atan2(Math.sin(to) * .55, 1);
  if (index === 1) return say?.who === 1 || !say ? Math.atan2(table.u - u, .55) : front;
  // 걸을 때는 가는 쪽으로 몸을 튼다
  return mix(front, (back ? -1 : 1) * 1.15, Math.min(1, pace));
}
// 앵커와 몸이 겹친 사람이 비켜설 자리. 막아 세우면 앵커가 걸어올 때 갇히므로 옆으로 밀어낸다.
export function makeWay(host, u, w, dt, apart = .32) {
  if (!host) return null;
  const du = u - host.u, dw = w - host.w, r = Math.hypot(du, dw);
  if (r >= apart) return null;
  const step = Math.min(apart - r, 2.6 * dt), x = r > .01 ? du / r : 0, z = r > .01 ? dw / r : 1;
  return [u + x * step, w + z * step];
}

// 한반도의 바닷가와 국경을 어림한 점(경도, 위도). 모양만 알아보게 한 그림이며 측량 자료가 아니다.
export const coast = [[124.35, 39.95], [124.9, 40.45], [125.7, 40.8], [126.3, 41.3], [126.9, 41.75], [127.6, 41.45], [128.15, 41.4], [128.1, 42], [128.9, 42.05], [129.35, 42.4], [129.75, 42.45], [130.1, 42.95], [130.5, 42.6], [130.68, 42.3],
  [130.2, 42.2], [129.75, 41.75], [129.7, 41.2], [129.7, 40.85], [129.2, 40.65], [128.6, 40.2], [128, 40], [127.55, 39.75], [127.5, 39.3], [127.9, 39.1], [128.35, 38.65], [128.65, 38.15], [129, 37.7], [129.35, 37.2], [129.45, 36.7], [129.4, 36.1], [129.57, 36.05], [129.5, 35.65], [129.25, 35.25], [129, 35.08],
  [128.6, 35.05], [128.6, 34.75], [128.1, 34.9], [127.75, 34.75], [127.4, 34.5], [126.9, 34.4], [126.5, 34.3], [126.3, 34.7], [126.45, 35.1], [126.45, 35.55], [126.7, 35.9], [126.5, 36.3], [126.15, 36.7], [126.4, 36.95], [126.85, 37], [126.65, 37.4], [126.55, 37.75], [126.1, 37.75], [125.7, 37.75], [125.3, 37.7], [124.75, 38], [125, 38.25], [124.9, 38.6], [125.3, 38.75], [125.15, 39.2], [125.45, 39.5], [125, 39.65], [124.6, 39.75]];
export const isles = [[126.55, 33.38, .38, .17], [130.87, 37.5, .09, .08], [131.87, 37.24, .06, .05]];      // 제주도, 울릉도, 독도
export const seoul = [126.98, 37.57];
export const onMap = ([lon, lat]) => [(lon - 127.7) * .104, (lat - 33) * .131];      // 폭과 높이(건물 좌표의 길이)
