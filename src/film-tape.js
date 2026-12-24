import { recordingType } from './film-lens.js';

export const longestTape = 120;   // 초. 휴대폰 메모리가 넘치지 않는 길이

/** 사진과 동영상에 지도 이름과 찍은 날짜를 넣는다. */
export function signPicture(context, width, height) {
  const unit = Math.min(width, height) / 1080, margin = 44 * unit, band = 190 * unit;
  const shade = context.createLinearGradient(0, height - band, 0, height);
  shade.addColorStop(0, 'rgba(8,20,28,0)');
  shade.addColorStop(1, 'rgba(8,20,28,.62)');
  context.fillStyle = shade;
  context.fillRect(0, height - band, width, band);
  const face = '-apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  context.fillStyle = '#fff';
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  context.font = `800 ${38 * unit}px ${face}`;
  context.fillText('공직 인물 지도', margin, height - margin);
  context.textAlign = 'right';
  context.font = `600 ${28 * unit}px ${face}`;
  context.fillText(new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(new Date()), width - margin, height - margin);
}

export const recordingWay = () => typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream
  ? null : recordingType(type => MediaRecorder.isTypeSupported(type));

/** 화면 캔버스에서 틀 안쪽만 옮겨 그리며 녹화한다. */
export function startTape({ screen, size, small, signed, done, failed }) {
  const { type, ending } = recordingWay();
  const canvas = Object.assign(document.createElement('canvas'), size);
  const context = canvas.getContext('2d', { alpha: false });
  const parts = [];
  let stream = null, recorder = null, from = 0, drawn = -Infinity;
  // 첫 장면을 그린 뒤에 녹화를 시작한다. 빈 캔버스부터 담으면 동영상이 검은 화면으로 시작한다.
  function roll() {
    stream = canvas.captureStream(30);
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: small ? 6e6 : 1e7 });
    recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
    recorder.onerror = () => { console.warn('녹화가 도중에 멈췄습니다'); tape.stop(); };
    recorder.onstop = () => {
      for (const track of stream.getTracks()) track.stop();
      if (parts.length) done(new Blob(parts, { type: type.split(';')[0] }), ending);
      else failed();
    };
    recorder.start(1000);
    from = performance.now();
  }
  const tape = {
    get seconds() { return recorder ? (performance.now() - from) / 1000 : 0; },
    // 지도를 그린 바로 그 프레임 안에서 불러야 캔버스가 비어 있지 않다.
    draw({ x, y, width, height }, scale) {
      const now = performance.now();
      if (now - drawn < 30) return;
      drawn = now;
      context.drawImage(screen, x * scale, y * scale, width * scale, height * scale, 0, 0, canvas.width, canvas.height);
      if (signed) signPicture(context, canvas.width, canvas.height);
      if (!recorder) roll();
    },
    stop() {
      if (!recorder) failed();
      else if (recorder.state !== 'inactive') recorder.stop();
    }
  };
  return tape;
}

let sound = null, noise = null;
/** 셔터 소리: 앞막과 뒤막이 0.1초 사이로 열리고 닫힌다. */
export function shutterSound() {
  const Sound = window.AudioContext || window.webkitAudioContext;
  if (!Sound) return;
  sound ??= new Sound();
  if (sound.state === 'suspended') sound.resume().catch(() => {});
  if (!noise) {
    noise = sound.createBuffer(1, sound.sampleRate, sound.sampleRate);
    const wave = noise.getChannelData(0);
    for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
  }
  const now = sound.currentTime;
  for (const [at, pitch, volume, length] of [[0, 3200, .5, .035], [.004, 900, .32, .05], [.105, 2600, .4, .04], [.108, 700, .27, .06]]) {
    const source = sound.createBufferSource(), band = sound.createBiquadFilter(), gain = sound.createGain();
    source.buffer = noise;
    band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = 1.4;
    gain.gain.setValueAtTime(.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(volume, now + at + .002);
    gain.gain.exponentialRampToValueAtTime(.0001, now + at + length);
    source.connect(band).connect(gain).connect(sound.destination);
    source.start(now + at, Math.random() * .8, length + .02);
  }
}
