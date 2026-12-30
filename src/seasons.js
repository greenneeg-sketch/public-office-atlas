// 계절과 날씨가 땅에 남기는 모습: 겨울의 누런 잔디와 빈 화단, 예보대로 쌓이고 녹는 눈. 달은 서울 시간이다.
export const monthOf = now => new Date(now + 9 * 3600_000).getUTCMonth() + 1;
export const isDry = month => month >= 11 || month <= 3;           // 잔디가 마르고 꽃밭을 비우는 달
export const canSnow = month => month >= 11 || month <= 4;         // 눈이 쌓일 수 있는 달에만 눈 셰이더를 넣는다
const month = monthOf(Date.now());
export const dry = isDry(month), snowy = canSnow(month);

// 잔디 무늬(초록)에 곱해 누렇게 만든다.
export const lawnTint = dry ? [2.75, 1.62, 1.32] : [1, 1, 1];
// 미리 찍어 둔 화면은 푸른 철과 마른 철 두 벌이다.
export const footage = (name, isWinter = dry) => `../assets/${name}-footage${isWinter ? '-winter' : ''}.webp`;

// 풀빛은 짚빛으로, 진달래와 철쭉의 꽃빛은 마른 가지빛으로 바꾼다. 색은 0~1의 선형 값이다.
export function witheredColor([r, g, b], { lawn = true, blooms = true } = {}) {
  const light = .3 * r + .6 * g + .1 * b;
  if (lawn && g > r * 1.08 && g > b * 1.2) return [light * 1.62, light * 1.42, light * .80];
  if (blooms && r > g * 1.12 && b > g * .9) return [light * .62, light * .46, light * .27];
  return null;
}
export function wither(geometry, kinds) {
  const color = geometry.attributes.color;
  if (!dry || !color) return geometry;
  for (let i = 0; i < color.count; i++) {
    const next = witheredColor([color.getX(i), color.getY(i), color.getZ(i)], kinds);
    if (next) color.setXYZ(i, ...next.map(value => Math.min(1, value)));
  }
  color.needsUpdate = true;
  return geometry;
}

// 시간별 예보(강설 cm, 기온 °C)로 지금 쌓여 있을 눈의 깊이(cm)를 센다. 추워도 조금씩 가라앉고, 볕과 영상의 기온에 녹는다.
// 예보의 적설 값은 다 녹은 뒤에도 1cm로 남아 있을 때가 있어 쓰지 않는다. snowfall[i]는 time[i]까지 한 시간 동안 온 눈이다.
export function snowDepth({ time = [], snowfall = [], temperature_2m: warmth = [] } = {}, now) {
  let depth = 0;
  for (let i = 0; i < time.length; i++) {
    const part = Math.min(1, Math.max(0, (now - time[i] * 1000) / 3600_000 + 1));
    if (!part) break;
    if (!Number.isFinite(snowfall[i]) || !Number.isFinite(warmth[i])) continue;
    const hour = new Date(time[i] * 1000 + 9 * 3600_000).getUTCHours();
    const melt = .03 + .15 * Math.max(0, warmth[i]) + (hour > 9 && hour <= 17 ? .07 : 0);
    depth = Math.max(0, depth + (snowfall[i] - melt) * part);
  }
  return depth;
}
// 0.2cm부터 희끗희끗하고 3cm면 다 덮인다.
export const snowCovering = depth => { const t = Math.min(1, Math.max(0, (depth - .2) / 2.8)); return t * (2 - t); };

// 셰이더가 함께 쓰는 값. shine은 흐린 낮의 눈이 잿빛으로 보이지 않게 낮에만 밝힌다.
export const snowLevel = { value: 0 }, snowShine = { value: 1 };
export function settleSnow(depth, night, rate) {
  snowLevel.value += (snowCovering(depth) - snowLevel.value) * rate;
  if (snowLevel.value < .002) snowLevel.value = 0;
  snowShine.value = 1 + .75 * (1 - night);
}
