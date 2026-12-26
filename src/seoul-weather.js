const latitude = 37.5665;
const longitude = 126.978;
const timeZone = 'Asia/Seoul';
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const seoulOffset = 9 * hour;
const degrees = Math.PI / 180;
const noWeather = { cover: .48, haze: 0, rain: 0, snow: 0 };

export const seoulWeatherUrl = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude, longitude, timezone: timeZone, timeformat: 'unixtime',
  current: 'weather_code,cloud_cover', daily: 'sunrise,sunset', forecast_days: '2'
});

const precipitation = new Map([
  [51, [.34, 0]], [53, [.45, 0]], [55, [.56, 0]], [56, [.36, 0]], [57, [.53, 0]],
  [61, [.5, 0]], [63, [.72, 0]], [65, [1, 0]], [66, [.55, 0]], [67, [.82, 0]],
  [71, [0, .55]], [73, [0, .78]], [75, [0, 1]], [77, [0, .58]],
  [80, [.5, 0]], [81, [.73, 0]], [82, [1, 0]], [85, [0, .62]], [86, [0, 1]],
  [95, [.88, 0]], [96, [.88, .29]], [99, [1, .43]]
]);

export function parseSeoulWeather({ current, daily } = {}) {
  if (!Number.isFinite(current?.time) || !Number.isInteger(current.weather_code)
      || !Number.isFinite(current.cloud_cover) || current.cloud_cover < 0 || current.cloud_cover > 100) {
    throw new TypeError('Invalid Seoul weather response');
  }
  const forecast = daily?.time?.map((date, index) => ({
    date: date * 1000, sunrise: daily.sunrise?.[index] * 1000, sunset: daily.sunset?.[index] * 1000
  })).filter(({ date, sunrise, sunset }) => sunrise > date && sunrise < sunset && sunset < date + day) ?? [];
  const { weather_code: code, cloud_cover: cloud } = current;
  const fog = code === 45 || code === 48;
  const [rain, snow] = precipitation.get(code) ?? [0, 0];
  return {
    observedAt: current.time * 1000, forecast,
    weather: {
      rain, snow, cover: .36 + .64 * cloud / 100,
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
    return { night, weather, sun: seoulSunPosition(now) };
  };
}
