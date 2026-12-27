// 편집실 컴퓨터가 혼자 편집하고 색보정하는 차례. 화면과 떼어 두어 따로 시험한다.
// 장면(shot)은 assets/suite-footage.webp의 여덟 칸 가운데 하나다.
export const shots = 8;
export const cuts = [[2, 3], [0, 2.5], [4, 3.5], [1, 3], [5, 2], [6, 3.5], [3, 3], [7, 2.5], [1, 2], [4, 3]].map(([shot, long]) => ({ shot, long }));
{ let start = 0; for (const cut of cuts) { cut.start = start; start += cut.long; } }
export const length = cuts.at(-1).start + cuts.at(-1).long;
export const titles = [[.3, 2.5], [5.8, 3], [14.3, 3], [20.8, 4]];
export const steps = [['장면 분석', 6], ['컷 나눠 붙이기', 15], ['소리 크기 맞춤', 4], ['자막 넣기', 4], ['확인 재생', length], ['완성', 3]];
export const round = steps.reduce((sum, [, long]) => sum + long, 0);
export const gradeLong = 5;
const clamp = value => Math.max(0, Math.min(1, value)), ease = value => (value = clamp(value)) * value * (3 - 2 * value);
export const cutAt = play => cuts.findLast(cut => play >= cut.start) ?? cuts[0];

export function editState(time) {
  let left = ((time % round) + round) % round, step = 0;
  const progress = left / round;
  while (left >= steps[step][1]) left -= steps[step++][1];
  const done = clamp(left / steps[step][1]), share = k => step > k ? 1 : step < k ? 0 : done;
  const placed = share(1) * cuts.length, newest = cuts[Math.min(cuts.length, Math.max(1, Math.ceil(placed))) - 1];
  const play = step === 4 ? left : step > 4 ? length - .01 : step === 1 ? newest.start + newest.long * (placed % 1) : step ? (left * 2.2) % length : 0;
  return { step, name: steps[step][0], progress, scanned: share(0) * shots, placed, sound: ease(share(2)), titles: share(3) * titles.length, play,
    shot: step ? cutAt(play).shot : Math.min(shots - 1, Math.floor(share(0) * shots)) };
}

// 색보정은 편집과 따로 장면마다 5초씩 돈다: 보정 전 → 바퀴와 곡선이 움직이며 맞춰짐 → 맞춘 화면
export function gradeState(time) {
  const turn = Math.floor(time / gradeLong), index = ((turn % cuts.length) + cuts.length) % cuts.length, left = time - turn * gradeLong;
  const amount = ease((left - .7) / 2.8), aim = k => Math.sin(index * 2.4 + k * 1.9);
  return { index, shot: cuts[index].shot, amount, nodes: clamp((left - .5) / 3) * 5,
    wheels: [0, 1, 2].map(k => ({ x: aim(k) * .55 * amount, y: aim(k + 5) * .5 * amount, level: .5 + aim(k + 9) * .28 * amount })),
    curve: .22 * amount };
}
