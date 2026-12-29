// 현장 편집의 차례: 취재팀이 취재차량에 들러 메모리카드를 건네고, 영상편집기자가 차 안에서 붙여 전광판으로 보낸다.
// 화면과 떼어 두어 따로 시험한다. 방송은 연출이다.
export const shift = 38, cycle = shift * 2;            // 기자단이 자리를 바꾸는 시간. 차는 두 번에 한 번 떠난다
export const pace = 1.48, stay = 8, handAt = 1.6;       // 걷는 빠르기, 차 옆에 머무는 시간, 카드가 넘어가는 때
const back = 37.2, away = shift + 18.7;                // 차가 자리에 돌아와 서는 때와 떠나는 때
const clamp = value => Math.max(0, Math.min(1, value)), ease = value => (value = clamp(value)) * value * (3 - 2 * value);
const during = (t, from, to, soft = .5) => ease((t - from) / soft) * ease((to - t) / soft);

/** 차의 하루. phase는 길 위의 자리를 정하는 때(서 있는 동안은 멈춘다), raised는 접시, open은 옆문이다. */
export function vanDay(age, steady = false) {
  const now = steady ? 14 : ((age % cycle) + cycle) % cycle, first = steady || age < cycle, second = now >= shift;
  const from = first ? 5.45 : .1;
  return { now, trips: Math.floor(Math.max(0, age) / cycle), phase: second ? now - shift : Math.min(now, 18), first: first && !second,
    since: now - from, raised: clamp((now - from) / 2.6) * clamp((away - .2 - now) / 2.4), open: ease((now - from - 2) / 1.6) * ease((away - 3.4 - now) / 1.4) };
}
/** 영상편집기자로 걷는 동안의 차. 문과 접시가 다 열린 때에 멈춰 기다리고, 닫히던 중이면 되돌려 연다. */
export function vanStays(age, dt) {
  const { open, raised, now } = vanDay(age);
  return open === 1 && raised === 1 ? age : now > shift + 8 ? age - dt : age + dt;
}
/** 지금부터 wait초 뒤에 온 취재팀이 볼일을 마칠 때까지 차가 서 있는가 */
export function vanWaits(age, wait) {
  const come = (age + wait) % cycle;
  return come > (age + wait < cycle ? 10 : 4) && come + stay + 16 < away;
}
/** 국회에서 차까지, 차에서 대법원까지의 길이로 떠나고 닿는 때를 정한다. */
export function visitTimes(toVan, toCourt) {
  const leave = shift - toCourt / pace, arrive = leave - stay;
  return { depart: Math.max(9, arrive - toVan / pace), arrive, leave };
}
/** 차 옆에 닿고 t초가 지난 모습 */
export function visitShape(t) {
  return { near: ease(t + .6) * ease((stay + .5 - t) / 1.1), give: during(t, .4, 2.5), take: during(t, .7, 3.0),
    card: t < .2 || t > 3.4 ? null : t < handAt ? 'camera' : 'editor', confer: during(t, 3.4, 7.3), point: during(t, 3.7, 6.8) };
}
export const talks = [[.5, 2.3, 'camera', '촬영본 여기요!'], [3.3, 5.0, 'editor', '이 컷부터 붙일게요.'], [5.2, 7.1, 'reporter', '좋아요, 바로 보내죠!']];

// 촬영본. 건물 컷은 building-footage.webp(가로 기관 여섯, 세로 풀샷·미디엄·깃발과 문양·현관), 취재 컷은 relay-footage.webp의 줄(site)과 칸(view)이다.
export const places = ['국회', '대법원', '헌법재판소', '청와대', '경찰청', '공소청'];
export const kinds = ['풀샷', '미디엄', '깃발·문양', '현관', '취재'];
export const shots = [
  ...kinds.slice(0, 4).flatMap((name, kind) => places.map((place, view) => ({ name: place, full: `${place} ${name}`, place, kind, site: kind, view, building: true, insert: kind > 1 }))),
  ...[['국회', 0], ['대법원', 2]].flatMap(([place, site]) => ['왼쪽', '정면', '오른쪽'].map((side, view) =>
    ({ name: `${place} ${side}`, full: `${place} 앞 취재 ${side}`, place, kind: 4, site, view, building: false, insert: false })))
];
export const titleOf = ({ place }) => place === '국회' ? '국회 앞 현장 취재' : `이 시각 ${place} 앞`;
const join = list => { let start = 0; return list.map(([i, long]) => { const cut = { ...shots[i], long, start }; start += long; return cut; }); };
const lengthOf = line => line.length ? line.at(-1).start + line.at(-1).long : 0;
// 저절로 붙는 차례: 풀샷, 인서트, 중간 컷. 떠난 곳으로 돌아가지 않는다. 차가 한 바퀴 돌 때마다 다음 묶음으로 바뀐다
const [house, court, constitution, blue, police, prosecution] = places.keys(), wide = 0, medium = 6, flag = 12, door = 18, crew = 24;
const visit = (place, insert, last = medium + place) => [[wide + place, 3], [insert + place, 2], [last, 3]];
export const cuts = [[...visit(house, flag, crew + 2), [wide + court, 3]], [...visit(constitution, door), [wide + blue, 3]], [...visit(police, flag), [wide + prosecution, 3]]].map(join);
export const stairCuts = [visit(blue, flag), visit(prosecution, door), visit(court, flag)].map(join);
export const lineAt = (lines, trips) => lines[trips % lines.length];
export const length = lengthOf(cuts[0]);
export const steps = [['촬영본 읽기', 2.5], ['컷 고르기', 5], ['컷 붙이기', 8], ['자막 넣기', 3], ['송출', 3], ['방송 중', length]];
export const sendAt = steps.slice(0, 4).reduce((sum, [, long]) => sum + long, 0), airAt = sendAt + steps[4][1];
export const cutAt = (play, line = cuts[0]) => line.findLast(cut => play >= cut.start) ?? line[0];

/** 카드를 받고 since초가 지난 작업. null이면 촬영본을 기다린다. */
export function fieldEdit(since, line = cuts[0]) {
  const total = lengthOf(line);
  if (since === null || since < 0 || since >= airAt + total) return { line, total, step: -1, name: '촬영본 기다리는 중', done: 0, placed: 0, title: 0, play: 0, beam: 0, press: 0, air: null };
  let step = 0, left = since;
  while (left >= steps[step][1]) left -= steps[step++][1];
  const done = left / steps[step][1], share = k => step > k ? 1 : step < k ? 0 : done;
  return { line, total, step, name: steps[step][0], done, placed: share(2) * line.length, title: share(3), air: step === 5 ? left : null,
    play: step === 5 ? left : step === 2 ? done * total : (since * 1.1) % total, beam: during(since, sendAt + .5, airAt + 3, 1), press: during(since, sendAt - .3, sendAt + 1, .3) };
}

// 국회 계단의 영상편집기자는 취재차량의 하루(76초)에 맞춰 천천히 붙이다가, 차가 떠나 있는 동안 노트북으로 보낸다.
const begins = 10, sends = 60.5;
export const stairSince = now => now < begins ? null : now < sends ? (now - begins) / (sends - begins) * sendAt : sendAt + now - sends;
/** 손을 입가에 모아 녹이는 정도 */
export const stairBreath = now => during(now, 3, 8.6, .9);
export const stairTalks = [[46, 49, '마감 5분 전이에요!'], [64, 66.6, '보냈습니다!']];

// 직접 앉아 편집할 때: 촬영본 가운데 골라 누른 차례대로 붙인다
export const least = 2, most = 5, shotLong = 3, insertLong = 2;
/** 누르면 맨 뒤에 붙고, 다시 누르면 빠진다. 꽉 차면 더 받지 않는다. */
export const togglePick = (picks, i) => picks.includes(i) ? picks.filter(pick => pick !== i) : shots[i] && picks.length < most ? [...picks, i] : picks;
export const lineUp = picks => join(picks.map(i => [i, shots[i].insert ? insertLong : shotLong]));
const titling = 1.5, sending = 3;
/** 고른 컷(picks)과 보내고 지난 시간(since, 고르는 중이면 null). 미리 보기는 time을 따라 되풀이한다. */
export function playerEdit(picks, since, time) {
  const line = lineUp(picks), total = lengthOf(line), base = { line, total, picks, placed: picks.length, beam: 0, press: 0, title: 0, air: null, over: false };
  if (since === null) return { ...base, step: 1, name: '컷 고르기', done: picks.length / most, play: total ? time % total : 0 };
  const airs = titling + sending, step = since < titling ? 3 : since < airs ? 4 : 5, air = step === 5 ? Math.min(since - airs, total) : null;
  return { ...base, step, name: steps[step][0], done: step === 3 ? since / titling : step === 4 ? (since - titling) / sending : air / total, title: clamp(since / titling), air, play: air ?? 0,
    over: since >= airs + total, beam: during(since, titling + .5, airs + 3, 1), press: during(since, 0, 1.2, .3) };
}
