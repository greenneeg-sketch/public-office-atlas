// 드론 중계망의 차례: 속보 훈련이 뜨면 드론 세 대가 전광판 위에서 현장으로 날아가 찍고 돌아온다. 화면과 떼어 두어 따로 시험한다.
// 모두 연출이다. 실제 사건처럼 보이지 않게 늘 '속보 훈련'이라고 적는다.
export const cycle = 84, first = 16;                          // 처음 접속하고 16초 뒤에 시작한다
export const beats = { alert: 3, fly: 9, film: 30, back: 9 };
const arrive = beats.alert + beats.fly, leave = arrive + beats.film, over = leave + beats.back;
const clamp = value => Math.max(0, Math.min(1, value)), ease = value => (value = clamp(value)) * value * (3 - 2 * value);
const mix = (a, b, k) => a + (b - a) * k;

export function relayState(time, sites) {
  const run = time - first, turn = Math.floor(run / cycle), left = run - turn * cycle;
  if (run < 0 || left >= over) return { phase: 'rest', turn: Math.max(0, turn), site: 0, left: 0, live: null, lead: 0, beam: 0 };
  const phase = left < beats.alert ? 'alert' : left < arrive ? 'fly' : left < leave ? 'film' : 'back', live = phase === 'film' ? left - arrive : null;
  return { phase, turn, site: turn % sites, left, live, lead: live === null ? 0 : Math.floor(live / 5) % 3, beam: live === null ? 0 : ease(live / 1.2) * ease((beats.film - live) / 1.2) };
}

// 드론 i가 갈 자리와 바라볼 곳. site: {x, z, yaw}(yaw는 현장이 보는 쪽), station: 출발하는 자리. 쉴 때는 null
export function relayGoal(i, { phase, left }, site, station, time = 0, still = false) {
  if (phase === 'rest' || phase === 'alert' || still && phase !== 'film') return null;
  const angle = site.yaw + [-.75, .05, .80][i] + (still ? 0 : .16 * Math.sin(time * (.21 + i * .04) + i * 2)), far = [2.5, 3.5, 2.7][i];
  const post = { x: site.x + Math.sin(angle) * far, y: [1.55, 3.1, 2.2][i] + (still ? 0 : .10 * Math.sin(time * .5 + i)), z: site.z + Math.cos(angle) * far };
  const home = { x: station.x + (i - 1) * .75, y: station.y, z: station.z };
  const gone = still ? 1 : phase === 'fly' ? ease((left - beats.alert - i * .5) / (beats.fly - 1)) : phase === 'film' ? 1 : 1 - ease((left - leave - i * .5) / (beats.back - 1));
  const lift = 16 * gone * (1 - gone);                         // 건물 위로 넘어간다
  return { at: { x: mix(home.x, post.x, gone), y: mix(home.y, post.y, gone) + lift, z: mix(home.z, post.z, gone) },
    to: phase === 'back' && gone < .97 ? { x: home.x + (home.x - post.x), y: home.y, z: home.z + (home.z - post.z) } : { x: site.x, y: 1, z: site.z } };
}
