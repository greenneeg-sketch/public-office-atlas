import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { canSnow, footage, isDry, snowCovering, snowDepth, witheredColor } from '../src/seasons.js';
import { parseSeoulWeather, seoulWeatherUrl } from '../src/seoul-weather.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const start = Date.parse('2027-01-10T00:00:00+09:00');
// 시간마다 [눈 cm, 기온 °C]
const hours = list => ({ time: list.map((_, i) => start / 1000 + (i + 1) * 3600), snowfall: list.map(([snow]) => snow), temperature_2m: list.map(([, warm]) => warm) });
const after = h => start + h * 3600_000;

test('잔디는 11월부터 3월까지 누렇고 꽃밭도 그동안 빈다', () => {
  assert.deepEqual([10, 11, 12, 1, 2, 3, 4, 7].map(isDry), [false, true, true, true, true, true, false, false]);
  assert.deepEqual([10, 11, 4, 5].map(canSnow), [false, true, true, false]);
});

test('눈은 예보에 오는 만큼 그 시각에 쌓이고, 오기 전에는 쌓이지 않는다', () => {
  const night = hours([[0, -3], [0, -3], [1, -3], [2, -3], [1, -3], ...Array(60).fill([0, -5]), ...Array(48).fill([0, 6])]);
  assert.equal(snowDepth(night, after(2)), 0, '예보만 있고 아직 안 왔다');
  const half = snowDepth(night, after(2.5)), full = snowDepth(night, after(5));
  assert.ok(half > .4 && half < .6 && full > 3.8, `${half} ${full}`);
  assert.ok(snowDepth(night, after(30)) > 1.5, '영하에는 하루가 지나도 남는다');
  assert.equal(snowDepth(night, after(113)), 0, '날이 풀리면 녹는다');
  assert.ok(snowDepth(hours([[1, 0], ...Array(6).fill([0, 8])]), after(4)) === 0, '따뜻한 날의 눈은 금세 녹는다');
});

test('빈 예보나 빠진 값에는 눈을 지어내지 않는다', () => {
  assert.equal(snowDepth(undefined, start), 0);
  assert.equal(snowDepth({ time: [start / 1000], snowfall: [null], temperature_2m: [-3] }, start), 0);
  assert.deepEqual([0, .2, 3, 30].map(snowCovering), [0, 0, 1, 1]);
  assert.ok(snowCovering(1) > .3 && snowCovering(1) < .8);
});

test('서울 예보에서 시간별 강설과 기온을 받는다', () => {
  const url = new URL(seoulWeatherUrl);
  assert.equal(url.searchParams.get('hourly'), 'snowfall,temperature_2m');
  assert.ok(Number(url.searchParams.get('past_days')) + Number(url.searchParams.get('forecast_days')) <= 7);
  const hourly = hours([[1, -2]]);
  assert.equal(parseSeoulWeather({ current: { time: 1, weather_code: 0, cloud_cover: 0 }, hourly }).hourly, hourly);
});

test('풀빛과 꽃빛만 겨울빛으로 바뀐다', () => {
  const [r, g, b] = witheredColor([.21, .33, .13]);
  assert.ok(r > g && g > b, '짚빛이다');
  assert.ok(witheredColor([.69, .06, .21]), '진달래');
  assert.equal(witheredColor([.69, .06, .21], { blooms: false }), null);
  assert.equal(witheredColor([.08, .18, .06], { lawn: false }), null, '상록 울타리는 그대로다');
  assert.equal(witheredColor([.5, .47, .4]), null, '돌은 그대로다');
});

test('마른 철에는 겨울에 찍은 화면과 흙 화단을 쓴다', async () => {
  assert.equal(footage('relay', true), '../assets/relay-footage-winter.webp');
  assert.equal(footage('relay', false), '../assets/relay-footage.webp');
  const server = await read('../src/server.js');
  for (const path of ['/src/seasons.js', '/assets/models/winter.glb', ...['suite', 'relay', 'building'].map(name => `/assets/${name}-footage-winter.webp`)]) assert.ok(server.includes(`'${path}'`), path);
});
