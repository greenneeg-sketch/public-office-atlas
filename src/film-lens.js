// 촬영 기자의 카메라에서 쓰는 계산. 화면이나 three.js 없이 시험한다. 렌즈 수치는 풀프레임(대각선 43.27mm) 기준이다.
export const lensRange = { min: 12, start: 28, max: 300 };
export const stops = [1.2, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
const span = Math.log(lensRange.max / lensRange.min);
const limit = (value, low, high) => Math.min(high, Math.max(low, value));

export const clampLens = mm => limit(mm, lensRange.min, lensRange.max);
export const sliderToLens = value => lensRange.min * Math.exp(span * value);
export const lensToSlider = mm => Math.log(clampLens(mm) / lensRange.min) / span;

const sensorHeight = aspect => 43.27 / Math.sqrt(1 + aspect * aspect);
export const lensFov = (mm, aspect) => 2 * Math.atan(sensorHeight(aspect) / 2 / mm) * 180 / Math.PI;

const shapes = { story: 9 / 16, square: 1, wide: 16 / 9 };
/** 화면(px)에서 사진에 담기는 자리. room은 위아래 단추가 차지하는 높이다. */
export function filmFrame(screenWidth, screenHeight, shape, room) {
  const ratio = shapes[shape];
  if (!ratio) return { x: 0, y: 0, width: screenWidth, height: screenHeight };
  const tall = screenHeight - room.top - room.bottom;
  const width = Math.min(screenWidth - 24, tall * ratio), height = width / ratio;
  return { x: (screenWidth - width) / 2, y: room.top + (tall - height) / 2, width, height };
}

function scaled({ width, height }, short, long) {
  const scale = Math.min(short / Math.min(width, height), long / Math.max(width, height));
  return { width: width * scale, height: height * scale };
}
export function filmSize(frame) {
  const { width, height } = scaled(frame, 1080, 4096);
  return { width: Math.round(width), height: Math.round(height) };
}
// 동영상 압축기는 짝수 크기만 받는다.
export function videoSize(frame, small) {
  const { width, height } = scaled(frame, small ? 720 : 1080, small ? 1600 : 1920);
  return { width: Math.round(width / 2) * 2, height: Math.round(height / 2) * 2 };
}

/** 화면 가운데 틀만 원하는 크기로 그리게 하는 camera.setViewOffset 값 */
export function cropView(frame, size) {
  const scale = size.width / frame.width;
  return (screenWidth, screenHeight) => ({
    fullWidth: screenWidth * scale, fullHeight: screenHeight * scale,
    x: frame.x * scale, y: frame.y * scale, width: size.width, height: size.height
  });
}

/** 흐림 세기. (초점 거리mm - 렌즈mm)로 나누면 한없이 먼 점이 번지는 반지름(화면 높이에 대한 비율)이다. */
export const blurPower = (mm, stop, aspect) => mm * mm / stop / sensorHeight(aspect) / 2;

const types = [
  ['video/mp4;codecs=avc1.640028', 'mp4'], ['video/mp4;codecs=avc1.42E01F', 'mp4'], ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm']
];
export function recordingType(supported) {
  const found = types.find(([type]) => supported(type));
  return found ? { type: found[0], ending: found[1] } : null;
}

export function tapeTime(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
