const latitude = 37.5665;
const longitude = 126.978;
const timeZone = 'Asia/Seoul';
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const seoulOffset = 9 * hour;
const degrees = Math.PI / 180;
const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const noWeather = { label: null, cover: .48, haze: 0, rain: 0, snow: 0 };

export const seoulWeatherUrl = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude, longitude, timezone: timeZone, timeformat: 'unixtime',
  current: 'weather_code,cloud_cover,temperature_2m', daily: 'sunrise,sunset', forecast_days: '2'
});

const precipitation = new Map([
  [51, ['이슬비', .34, 0]], [53, ['이슬비', .45, 0]], [55, ['이슬비', .56, 0]],
  [56, ['어는 이슬비', .36, 0]], [57, ['어는 이슬비', .53, 0]],
  [61, ['비', .5, 0]], [63, ['비', .72, 0]], [65, ['강한 비', 1, 0]],
  [66, ['어는 비', .55, 0]], [67, ['어는 비', .82, 0]],
  [71, ['눈', 0, .55]], [73, ['눈', 0, .78]], [75, ['강한 눈', 0, 1]],
  [77, ['싸락눈', 0, .58]], [80, ['소나기', .5, 0]], [81, ['소나기', .73, 0]],
  [82, ['강한 소나기', 1, 0]], [85, ['눈 소나기', 0, .62]], [86, ['강한 눈 소나기', 0, 1]],
  [95, ['뇌우', .88, 0]], [96, ['우박을 동반한 뇌우', .88, .29]], [99, ['우박을 동반한 뇌우', 1, .43]]
]);
const skyLabels = ['맑음', '대체로 맑음', '구름 많음', '흐림'];

export function parseSeoulWeather({ current, daily } = {}) {
  if (!Number.isFinite(current?.time) || !Number.isInteger(current.weather_code)
      || !Number.isFinite(current.cloud_cover) || current.cloud_cover < 0 || current.cloud_cover > 100) {
    throw new TypeError('Invalid Seoul weather response');
  }
  const forecast = daily?.time?.map((date, index) => ({
    date: date * 1000, sunrise: daily.sunrise?.[index] * 1000, sunset: daily.sunset?.[index] * 1000
  })).filter(({ date, sunrise, sunset }) => sunrise > date && sunrise < sunset && sunset < date + day) ?? [];
  const { weather_code: code, cloud_cover: cloud, temperature_2m: temperature } = current;
  const fog = code === 45 || code === 48;
  const effect = precipitation.get(code);
  const [label, rain, snow] = effect ?? [fog ? '안개' : skyLabels[code] ?? null, 0, 0];
  return {
    observedAt: current.time * 1000, forecast, temperature,
    weather: {
      label, rain, snow, cover: .36 + .64 * cloud / 100,
      haze: Math.max(fog ? 1 : .65 * cloud / 100, rain * .95, snow * .78)
    }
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

export function connectSeoulWeather(status) {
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
    const reading = weather.label
      ? weather.label + (Number.isFinite(latest.temperature) ? ` ${Math.round(latest.temperature)}°C` : '')
      : refreshing && !latest ? '날씨 확인 중' : '날씨 정보 없음';
    const label = `서울 ${timeFormat.format(now)} · ${reading}`;
    if (status.textContent !== label) {
      status.textContent = label;
      status.title = weather.label ? `기준 시각 ${timeFormat.format(latest.observedAt)} KST` : '';
    }
    return { night, weather };
  };
}
