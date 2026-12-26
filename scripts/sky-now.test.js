import assert from 'node:assert/strict';
import test from 'node:test';
import { nextMoonrise, onStage, parseSeoulWeather, seoulMoon, seoulSunPosition } from '../src/seoul-weather.js';
import { moonLine, moonName, weatherLine } from '../src/sky-now.js';

const deg = r => r * 180 / Math.PI;
const near = (actual, expected, within, what) => assert.ok(Math.abs(actual - expected) <= within, `${what}: ${actual} (기준 ${expected})`);

test('서울 하늘의 달과 해 자리가 미국 해군천문대 값과 맞는다', () => {
  // aa.usno.navy.mil/api/celnav, 37.5665N 126.978E. 달 높이는 시차를 뺀 값
  for (const [when, moonAltitude, moonAzimuth, sunAltitude, sunAzimuth] of [
    ['2026-12-26T22:30:00Z', 32.387 - .857, 266.533, -3.548, 116.939],
    ['2027-01-15T09:00:00Z', 64.042 - .419, 181.492, -4.997, 247.085]
  ]) {
    const now = Date.parse(when), moon = seoulMoon(now), sun = seoulSunPosition(now);
    near(deg(moon.altitude), moonAltitude, .5, '달 높이'); near(deg(moon.azimuth), moonAzimuth, 1, '달 방위');
    near(deg(sun.altitude), sunAltitude, .5, '해 높이'); near(deg(sun.azimuth), sunAzimuth, .5, '해 방위');
  }
});

test('달의 모양과 이름이 실제 위상을 따른다', () => {
  const at = when => seoulMoon(Date.parse(when));
  for (const [when, name, lit] of [
    ['2026-12-24T01:28:00Z', '보름달', 1], ['2026-12-30T18:59:00Z', '하현달', .5], ['2027-01-07T20:24:00Z', '삭', 0],
    ['2027-01-15T20:34:00Z', '상현달', .5], ['2026-12-27T03:00:00Z', '기우는 달', .87]
  ]) { near(at(when).lit, lit, .03, when); assert.equal(moonName(at(when).elongation), name, when); }
  // 초저녁 서쪽의 상현달은 오른쪽(서쪽, 해가 진 쪽)이 밝고, 새벽 동남쪽의 하현달은 왼쪽(동쪽)이 밝다
  assert.ok(Math.sin(at('2027-01-15T09:00:00Z').limb) > .5);
  assert.ok(Math.sin(at('2026-12-30T20:00:00Z').limb) < -.5);
});

test('달이 뜨는 시각을 찾는다', () => {
  assert.equal(nextMoonrise(Date.parse('2026-12-27T03:00:00Z')), 21, '천문대 기준 21:12');
  assert.equal(nextMoonrise(Date.parse('2027-01-14T20:00:00Z')), 11, '천문대 기준 11:14');
});

test('해와 달은 화면 왼쪽(동)에서 떠서 오른쪽(서)으로 지고, 지평선 아래면 보이지 않는다', () => {
  const frame = { half: .5, top: .17 }, place = hour => onStage(seoulSunPosition(Date.parse(`2026-12-27T${hour}:00+09:00`)), frame);
  const morning = place('09:00'), noon = place('12:33'), evening = place('16:30'), midnight = place('00:30');
  assert.ok(morning[0] < -.15 && evening[0] > .15 && Math.abs(noon[0]) < .03);
  assert.ok(noon[1] > morning[1] && noon[1] > evening[1] && noon[1] < .17);
  assert.ok(morning[2] < 0 && midnight[1] < -.5);
});

const reply = more => parseSeoulWeather({ current: { time: 1, weather_code: 0, cloud_cover: 0, ...more } });
test('구름, 안개, 바람, 천둥을 관측값에서 읽는다', () => {
  assert.equal(reply().weather.cover, 0, '맑은 날에는 구름이 없다');
  assert.equal(reply({ weather_code: 3, cloud_cover: 100 }).weather.cover, 1);
  assert.equal(reply({ visibility: 24000 }).weather.fog, 0);
  assert.ok(reply({ weather_code: 45, visibility: 300 }).weather.fog > .9);
  assert.ok(reply({ weather_code: 61, cloud_cover: 20 }).weather.cover >= .75, '비가 오면 구름도 있다');
  assert.equal(reply({ weather_code: 95 }).weather.storm, true);
  assert.deepEqual(reply({ wind_speed_10m: 12, wind_direction_10m: 90 }).weather.wind, { speed: 12, from: 90 });
});

test('지금 서울 하늘 문구', () => {
  assert.equal(weatherLine(reply({ temperature_2m: -11.9 }).info), '서울 맑음 −12°');
  assert.equal(weatherLine(reply({ temperature_2m: -.2, weather_code: 73 }).info), '서울 눈 0°');
  assert.equal(weatherLine(reply({ weather_code: 3 }).info), '서울 흐림');
  assert.equal(weatherLine(null), '서울 하늘');
  assert.equal(moonLine({ altitude: .5, azimuth: 4.65, elongation: 3.9 }), '기우는 달 · 서쪽 하늘');
  assert.equal(moonLine({ altitude: -.5, azimuth: 1, elongation: 3.9 }, 21), '기우는 달 · 21시쯤 떠요');
});

test('달의 기울기: 밝은 쪽은 달의 남북축과 거의 직각이고, 뜰 때는 왼쪽 질 때는 오른쪽으로 기운다', async () => {
  const { seoulMoon: moonAt } = await import('../src/seoul-weather.js');
  for (const time of ['2026-12-28T03:30', '2026-12-31T05:00', '2027-01-12T18:00', '2027-01-15T19:00']) {
    const { axis, limb } = moonAt(Date.parse(`${time}:00+09:00`));
    const apart = Math.abs(Math.sin(limb - axis));
    assert.ok(apart > .97, `${time} ${apart}`);
  }
  assert.ok(moonAt(Date.parse('2026-12-27T21:30:00+09:00')).axis < -.6);
  assert.ok(moonAt(Date.parse('2026-12-28T09:00:00+09:00')).axis > .4);
});

test('달 그림은 작고 로컬 서버에서도 열린다', async () => {
  const { stat, readFile } = await import('node:fs/promises');
  const { size } = await stat(new URL('../assets/moon.webp', import.meta.url));
  assert.ok(size > 20_000 && size < 150_000, `${size}바이트`);
  assert.match(await readFile(new URL('../src/server.js', import.meta.url), 'utf8'), /'\/assets\/moon\.webp'/);
});
