import { snowDepth } from './seasons.js?v=1';

const latitude = 37.5665;
const longitude = 126.978;
const timeZone = 'Asia/Seoul';
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const seoulOffset = 9 * hour;
const degrees = Math.PI / 180;
const noWeather = { cover: .3, haze: 0, rain: 0, snow: 0, fog: 0, storm: false, wind: { speed: 6, from: 270 } };

export const seoulWeatherUrl = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude, longitude, timezone: timeZone, timeformat: 'unixtime',
  current: 'weather_code,cloud_cover,temperature_2m,visibility,wind_speed_10m,wind_direction_10m', daily: 'sunrise,sunset',
  hourly: 'snowfall,temperature_2m', past_days: '5', forecast_days: '2'      // 지난 닷새의 눈까지 세어 아직 남은 눈을 안다
});

const precipitation = new Map([
  [51, [.34, 0]], [53, [.45, 0]], [55, [.56, 0]], [56, [.36, 0]], [57, [.53, 0]],
  [61, [.5, 0]], [63, [.72, 0]], [65, [1, 0]], [66, [.55, 0]], [67, [.82, 0]],
  [71, [0, .55]], [73, [0, .78]], [75, [0, 1]], [77, [0, .58]],
  [80, [.5, 0]], [81, [.73, 0]], [82, [1, 0]], [85, [0, .62]], [86, [0, 1]],
  [95, [.88, 0]], [96, [.88, .29]], [99, [1, .43]]
]);

const words = new Map([
  [0, '맑음'], [1, '대체로 맑음'], [2, '구름 조금'], [3, '흐림'], [45, '안개'], [48, '안개'],
  [51, '이슬비'], [53, '이슬비'], [55, '이슬비'], [56, '어는 이슬비'], [57, '어는 이슬비'],
  [61, '약한 비'], [63, '비'], [65, '강한 비'], [66, '어는 비'], [67, '어는 비'],
  [71, '약한 눈'], [73, '눈'], [75, '강한 눈'], [77, '싸락눈'], [80, '소나기'], [81, '소나기'], [82, '강한 소나기'],
  [85, '소낙눈'], [86, '강한 소낙눈'], [95, '천둥번개'], [96, '천둥번개와 우박'], [99, '천둥번개와 우박']
]);

export function parseSeoulWeather({ current, daily, hourly } = {}) {
  if (!Number.isFinite(current?.time) || !Number.isInteger(current.weather_code)
      || !Number.isFinite(current.cloud_cover) || current.cloud_cover < 0 || current.cloud_cover > 100) {
    throw new TypeError('Invalid Seoul weather response');
  }
  const forecast = daily?.time?.map((date, index) => ({
    date: date * 1000, sunrise: daily.sunrise?.[index] * 1000, sunset: daily.sunset?.[index] * 1000
  })).filter(({ date, sunrise, sunset }) => sunrise > date && sunrise < sunset && sunset < date + day) ?? [];
  const { weather_code: code, cloud_cover: cloud } = current;
  const { visibility, temperature_2m: temperature, wind_speed_10m: speed, wind_direction_10m: from } = current;
  const thin = Number.isFinite(visibility) ? Math.min(1, Math.max(0, (5000 - visibility) / 5000)) : 0;
  const fog = code === 45 || code === 48 ? Math.max(.7, thin) : thin * .8;
  const [rain, snow] = precipitation.get(code) ?? [0, 0];
  return {
    observedAt: current.time * 1000, forecast, hourly,
    weather: {
      rain, snow, fog, storm: code >= 95, cover: Math.max(cloud / 100, rain || snow ? .75 : 0),
      haze: Math.max(fog, .65 * (cloud / 100) ** 1.6, rain * .95, snow * .78),
      wind: Number.isFinite(speed) && Number.isFinite(from) ? { speed, from } : noWeather.wind
    },
    info: { text: words.get(code) ?? '날씨', temperature }
  };
}

export function seoulIsNight(now, forecast = []) {
  const startOfDay = Math.floor((now + seoulOffset) / day) * day - seoulOffset;
  const today = forecast.find(entry => entry.date === startOfDay);
  if (today) return now < today.sunrise || now >= today.sunset;

  // NOAA general solar position equations, used before the first forecast arrives.
  const date = new Date(now + seoulOffset);
  const january = Date.UTC(date.getUTCFullYear(), 0, 1);
  const yearLength = (Date.UTC(date.getUTCFullYear() + 1, 0, 1) - january) / day;
  const gamma = 2 * Math.PI / yearLength * ((now + seoulOffset - january) / day - .5);
  const cos = Math.cos(gamma), sin = Math.sin(gamma), cos2 = Math.cos(2 * gamma), sin2 = Math.sin(2 * gamma);
  const equation = 229.18 * (.000075 + .001868 * cos - .032077 * sin - .014615 * cos2 - .040849 * sin2);
  const declination = .006918 - .399912 * cos + .070257 * sin - .006758 * cos2 + .000907 * sin2
    - .002697 * Math.cos(3 * gamma) + .00148 * Math.sin(3 * gamma);
  const localMinutes = (now - startOfDay) / minute;
  const angle = (localMinutes + equation + 4 * longitude - seoulOffset / minute - 720) / 4 * degrees;
  const cosZenith = Math.sin(latitude * degrees) * Math.sin(declination)
    + Math.cos(latitude * degrees) * Math.cos(declination) * Math.cos(angle);
  return cosZenith < Math.cos(90.833 * degrees);
}

const smoothstep = (value, min, max) => {
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return t * t * (3 - 2 * t);
};

// NOAA general solar position: altitude/azimuth (radians, azimuth from
// north clockwise) plus continuous daylight/twilight factors so lighting
// can follow the sun instead of switching day/night in one step.
export function seoulSunPosition(now) {
  const startOfDay = Math.floor((now + seoulOffset) / day) * day - seoulOffset;
  const date = new Date(now + seoulOffset);
  const january = Date.UTC(date.getUTCFullYear(), 0, 1);
  const yearLength = (Date.UTC(date.getUTCFullYear() + 1, 0, 1) - january) / day;
  const gamma = 2 * Math.PI / yearLength * ((now + seoulOffset - january) / day - .5);
  const cos = Math.cos(gamma), sin = Math.sin(gamma), cos2 = Math.cos(2 * gamma), sin2 = Math.sin(2 * gamma);
  const equation = 229.18 * (.000075 + .001868 * cos - .032077 * sin - .014615 * cos2 - .040849 * sin2);
  const declination = .006918 - .399912 * cos + .070257 * sin - .006758 * cos2 + .000907 * sin2
    - .002697 * Math.cos(3 * gamma) + .00148 * Math.sin(3 * gamma);
  const localMinutes = (now - startOfDay) / minute;
  const hourAngle = (localMinutes + equation + 4 * longitude - seoulOffset / minute - 720) / 4 * degrees;
  const lat = latitude * degrees;
  const sinAltitude = Math.sin(lat) * Math.sin(declination)
    + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.min(1, Math.max(-1, sinAltitude)));
  const azimuth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)
  ) + Math.PI;
  return { altitude, azimuth, ...sunlightAt(altitude / degrees) };
}

// 달의 자리와 모양. 천체력(Astronomical Almanac)의 약식 계산으로 0.3도 안팎까지 맞는다.
// lit은 밝은 부분의 비율, limb은 밝은 쪽이 향하는 각(하늘을 마주 보고 위에서 시계 방향, 라디안).
export function seoulMoon(now) {
  const T = (now / day + 2440587.5 - 2451545) / 36525, sin = d => Math.sin(d * degrees), cos = d => Math.cos(d * degrees);
  const longitudeOf = 218.32 + 481267.881 * T + 6.29 * sin(135 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T)
    + .66 * sin(235.7 + 890534.22 * T) + .21 * sin(269.9 + 954397.74 * T) - .19 * sin(357.5 + 35999.05 * T) - .11 * sin(186.5 + 966404.03 * T);
  const latitudeOf = 5.13 * sin(93.3 + 483202.02 * T) + .28 * sin(228.2 + 960400.89 * T) - .28 * sin(318.3 + 6003.15 * T) - .17 * sin(217.6 - 407332.21 * T);
  const parallax = .9508 + .0518 * cos(135 + 477198.87 * T) + .0095 * cos(259.3 - 413335.36 * T) + .0078 * cos(235.7 + 890534.22 * T);
  const sunLongitude = 280.46 + 36000.771 * T + 1.915 * sin(357.528 + 35999.05 * T) + .02 * sin(715.06 + 71998.1 * T);
  const tilt = 23.439 - .013 * T;
  const x = cos(latitudeOf) * cos(longitudeOf);
  const y = cos(tilt) * cos(latitudeOf) * sin(longitudeOf) - sin(tilt) * sin(latitudeOf);
  const z = sin(tilt) * cos(latitudeOf) * sin(longitudeOf) + cos(tilt) * sin(latitudeOf);
  const siderealAngle = (280.46062 + 360.98564737 * T * 36525 + longitude) * degrees;
  const hourAngle = siderealAngle - Math.atan2(y, x), declination = Math.asin(z), lat = latitude * degrees;
  const geocentric = Math.asin(Math.sin(lat) * z + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle));
  const altitude = geocentric - parallax * degrees * Math.cos(geocentric);
  const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)) + Math.PI;
  const sun = seoulSunPosition(now), turn = 2 * Math.PI;
  const elongation = (((longitudeOf - sunLongitude) * degrees) % turn + turn) % turn;
  // 달의 북쪽은 거의 황도의 북극을 향한다. 화면에서 위쪽을 0으로 한 기울기.
  const poleHour = siderealAngle - 1.5 * Math.PI, poleHeight = Math.asin(Math.sin(lat) * cos(tilt) + Math.cos(lat) * sin(tilt) * Math.cos(poleHour));
  const poleAzimuth = Math.atan2(Math.sin(poleHour), Math.cos(poleHour) * Math.sin(lat) - Math.cos(lat) / Math.tan(tilt * degrees)) + Math.PI;
  const bearing = (high, toward) => Math.atan2(Math.cos(high) * Math.sin(toward - azimuth),
    Math.sin(high) * Math.cos(altitude) - Math.cos(high) * Math.sin(altitude) * Math.cos(toward - azimuth));
  return {
    axis: bearing(poleHeight, poleAzimuth),
    altitude, azimuth, elongation, lit: (1 - Math.cos(elongation) * cos(latitudeOf)) / 2,
    limb: bearing(sun.altitude, sun.azimuth)
  };
}

// 다음에 달이 뜨는 시각(서울의 시). 10분 단위로 찾는다.
export function nextMoonrise(now) {
  for (let t = now; t < now + 26 * hour; t += 10 * minute) {
    if (seoulMoon(t).altitude <= 0 && seoulMoon(t + 10 * minute).altitude > 0) return new Date(t + seoulOffset + 35 * minute).getUTCHours();
  }
  return null;
}

// 첫 화면은 북쪽을 보지만 해와 달은 남쪽 하늘을 지난다. 남쪽 하늘을 화면 앞에 옮겨 담아 왼쪽(동)에서 떠 오른쪽(서)으로 지게 한다.
// 첫 화면에 보이는 하늘은 낮으므로 높이는 top(라디안)까지로 줄이고, 지평선 아래는 그대로 둔다.
export function onStage({ altitude, azimuth }, { half, top }) {
  const side = Math.min(1.15, Math.max(-1.15, (azimuth - Math.PI) / (Math.PI * 2 / 3))) * half;
  const height = altitude > 0 ? top * Math.sin(altitude) ** .8 : altitude;
  return [Math.sin(side) * Math.cos(height), Math.sin(height), -Math.cos(side) * Math.cos(height)];
}

export function sunlightAt(altitudeDegrees) {
  return {
    // 0 below the horizon, 1 once the sun is well up.
    daylight: smoothstep(altitudeDegrees, -1.5, 11),
    // Peaks around sunrise/sunset for warm sky and long shadows.
    twilight: smoothstep(altitudeDegrees, -7, -1) * (1 - smoothstep(altitudeDegrees, 2.5, 12))
  };
}

export function connectSeoulWeather() {
  let latest;
  let refreshing = false;
  let nextRefresh = 0;

  async function refresh() {
    refreshing = true;
    try {
      const response = await fetch(seoulWeatherUrl, { signal: AbortSignal.timeout(9000), cache: 'no-cache' });
      if (!response.ok) throw new Error('Seoul weather unavailable');
      latest = parseSeoulWeather(await response.json());
      const age = Date.now() - latest.observedAt;
      nextRefresh = Date.now() + (age > 45 * minute ? minute : 5 * minute);
    } catch {
      nextRefresh = Date.now() + minute;
    } finally {
      refreshing = false;
    }
  }

  return now => {
    if (!refreshing && now >= nextRefresh) refresh();
    const night = seoulIsNight(now, latest?.forecast);
    const recent = latest && now - latest.observedAt <= 45 * minute;
    const weather = recent ? latest.weather : noWeather;
    // 예보가 잠시 끊겨도 받아 둔 시간별 예보로 눈을 이어 센다
    return { night, weather, snowOnGround: snowDepth(latest?.hourly, now), info: recent ? latest.info : null, sun: seoulSunPosition(now), moon: seoulMoon(now) };
  };
}
