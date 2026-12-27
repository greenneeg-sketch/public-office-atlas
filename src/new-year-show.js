// 새해 행사의 순서표: 보신각 타종 → 한강 불꽃놀이 → 첫 해돋이. 그리는 일은 new-year.js와 fireworks.js가 한다.
const second = 1000, minute = 60 * second, hour = 60 * minute;
const inSeoul = now => new Date(now + 9 * hour);
const smoothstep = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// 12월 31일부터 1월 7일까지(서울 시간) 저절로 되풀이된다.
export function isNewYearSeason(now) {
  const date = inSeoul(now), month = date.getUTCMonth() + 1, day = date.getUTCDate();
  return month === 12 && day === 31 || month === 1 && day <= 7;
}
export const newYearOf = now => inSeoul(now).getUTCFullYear() + (inSeoul(now).getUTCMonth() === 11 ? 1 : 0);
// 새해 0시까지 남은 초. 마지막 1분이 아니면 null이다.
export function untilMidnight(now) {
  const next = Date.UTC(newYearOf(now), 0, 1) - 9 * hour, left = (next - now) / second;
  return left >= 0 && left <= 60 ? left : null;
}

// 정각을 앞둔 4분 동안은 거북이 섬이나 산타 같은 다른 사건을 새로 시작하지 않는다.
export function nearMidnight(now) {
  const left = (Date.UTC(newYearOf(now), 0, 1) - 9 * hour - now) / second;
  return left > 0 && left <= 240;
}

// 제야의 종은 서른세 번이지만 여기서는 열한 번으로 줄인다.
const tolls = Array.from({ length: 11 }, (_, i) => 4 + i * 4);
const dawn = 49, length = 78;
export const countdown = Array.from({ length: 10 }, (_, i) => ({ at: tolls[0] - 10 + i, text: String(10 - i) }));
export const midnightStart = countdown[0].at - 4;

const tones = { gold: 0xffc65c, red: 0xff4b4b, blue: 0x4f8dff, green: 0x55e08a, violet: 0xb67bff, white: 0xfff2d8, pink: 0xff7fb4, sky: 0x6fe0ff };
function plan() {
  let seed = 20270101;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = list => list[Math.floor(random() * list.length)], out = [];
  const shell = (at, x, y, z, kind, tone, reach = 4, second = 'gold') => out.push({ at, x, y, z, kind, tone: tones[tone], second: tones[second], reach: reach * 1.4 });
  const colors = Object.keys(tones);
  // 여는 불꽃 셋, 하나씩 천천히
  shell(13.6, 0, 14, -3, 'peony', 'gold', 5.2, 'white');
  shell(15.0, -8.5, 12, -2, 'ring', 'sky', 4, 'pink');
  shell(15.5, 8.5, 12, -2, 'ring', 'pink', 4, 'sky');
  shell(17.2, 0, 14.2, -4, 'taeguk', 'red', 4.6, 'blue');
  for (let at = 24; at < 40.4; at += .62) {
    const x = (random() * 2 - 1) * 14, kind = pick(['peony', 'peony', 'willow', 'ring', 'crackle', 'palm']);
    shell(at, x, 9.6 + random() * 6, -1 - random() * 6, kind, kind === 'willow' ? 'gold' : pick(colors), 3 + random() * 2, pick(colors));
  }
  // 마무리: 양쪽에서 부채꼴로 겹쳐 쏜다
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) shell(40.6 + i * .26, side * (15 - i * 1.6), 9 + i * .7, -2, i % 2 ? 'crackle' : 'peony', i % 2 ? 'gold' : pick(colors), 3.4, 'white');
  for (const x of [-9.5, 0, 9.5]) shell(43.2, x, 15.5, -4, 'willow', 'gold', 5.4, 'white');
  return out.sort((a, b) => a.at - b.at);
}

export const show = {
  tolls, dawn, length, shells: plan(),
  // 불꽃으로 쓰는 글자. year는 그해 숫자로 바뀐다.
  words: [{ at: 20.4, lines: ['year'], y: 14.6, tall: 6.4, life: 3.4 }, { at: 45.4, lines: ['새해 복', '많이 받으세요'], y: 14, tall: 3.9, life: 4.4 }]
};

// k는 하늘을 얼마나 이 행사에 맡기는지(0~1), dim은 하늘을 얼마나 어둡게 할지(0~1), altitude는 해의 높이(도).
export function stageAt(s) {
  return {
    k: smoothstep(s, 0, 3.5) * (1 - smoothstep(s, length - 6, length)),
    dim: smoothstep(s, 8, 12.5) * (1 - smoothstep(s, dawn - 1, dawn + 6)),          // 불꽃 색이 살도록 하늘을 더 어둡게 한다
    altitude: s < dawn ? -14 : -8 + 14.5 * smoothstep(s, dawn, dawn + 19),
    fireworks: s > 13 && s < dawn + 1, dawn: s >= dawn
  };
}
