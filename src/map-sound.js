// 지도의 소리. 음원 파일 없이 웹 오디오로 그때그때 만들어 낸다. 무엇을 언제 울릴지는 sound-score.js가 정한다.
import { songs, notesOf, chordOf, wander, ambienceFor, createCues } from './sound-score.js?v=sky-now';

const hz = pitch => 440 * 2 ** ((pitch - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 악기와 효과음. 실제 재생과 시험용 녹음(OfflineAudioContext)에서 함께 쓴다.
export function createEngine(ctx) {
  const rate = ctx.sampleRate;
  const master = new GainNode(ctx, { gain: .85 });
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 10, ratio: 6, attack: .004, release: .22 });
  master.connect(limiter).connect(ctx.destination);
  const bus = gain => { const node = new GainNode(ctx, { gain }); node.connect(master); return node; };
  const music = bus(.34);
  // 물속에서는 배경음악을 뺀 모든 소리가 먹먹해진다
  const veil = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: .4 });
  veil.connect(master);
  const through = gain => { const node = new GainNode(ctx, { gain }); node.connect(veil); return node; };
  const ambience = through(.5), effects = through(.75);
  let sunk = false;
  function submerge(on) { if (sunk !== on) { sunk = on; veil.frequency.setTargetAtTime(on ? 1100 : 20000, ctx.currentTime, .12); } }

  const buffer = (seconds, fill) => {
    const made = new AudioBuffer({ length: Math.round(seconds * rate), sampleRate: rate }), data = made.getChannelData(0);
    fill(data);
    return made;
  };
  const white = buffer(3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  const brown = buffer(6, d => {
    let v = 0;
    for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * .02) / 1.02; d[i] = v * 3.5; }
    const n = rate / 2 | 0;                                 // 이어 붙는 자리를 겹쳐 뚝 소리를 없앤다
    for (let i = 0; i < n; i++) d[i] = d[i] * i / n + d[d.length - n + i] * (1 - i / n);
    d.copyWithin(d.length - n, 0, 0);
  });
  const hall = new ConvolverNode(ctx, { buffer: (() => {
    const made = new AudioBuffer({ length: rate * 1.9 | 0, numberOfChannels: 2, sampleRate: rate });
    for (const c of [0, 1]) { const d = made.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.4; }
    return made;
  })() });
  const hallMusic = new GainNode(ctx, { gain: .22 }), hallEffects = new GainNode(ctx, { gain: .20 });
  hallMusic.connect(hall); hallEffects.connect(hall); hall.connect(master);
  music.connect(hallMusic); effects.connect(hallEffects);

  // ---- 재료
  const envelope = (param, when, points) => { param.setValueAtTime(points[0][1], when); for (const [at, v] of points.slice(1)) param.exponentialRampToValueAtTime(Math.max(v, .0001), when + at); };
  function tone(out, when, { type = 'sine', from, to = from, glide = .2, attack = .005, hold = 0, decay = .5, gain = .3, filter }) {
    const osc = new OscillatorNode(ctx, { type, frequency: from }), amp = new GainNode(ctx, { gain: 0 });
    osc.frequency.setValueAtTime(from, when);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, when + glide);
    envelope(amp.gain, when, [[0, .0001], [attack, gain], [attack + hold + .001, gain], [attack + hold + decay, .0001]]);
    let tail = osc;
    if (filter) tail = osc.connect(new BiquadFilterNode(ctx, filter));
    tail.connect(amp).connect(out);
    osc.start(when); osc.stop(when + attack + hold + decay + .05);
    return osc;
  }
  function hiss(out, when, { type = 'bandpass', from = 800, to = from, glide = .3, q = .8, attack = .005, hold = 0, decay = .4, gain = .4, source = white }) {
    const noise = new AudioBufferSourceNode(ctx, { buffer: source, loop: true }), filter = new BiquadFilterNode(ctx, { type, frequency: from, Q: q });
    const amp = new GainNode(ctx, { gain: 0 });
    filter.frequency.setValueAtTime(from, when);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, when + glide);
    envelope(amp.gain, when, [[0, .0001], [attack, gain], [attack + hold + .001, gain], [attack + hold + decay, .0001]]);
    noise.connect(filter).connect(amp).connect(out);
    noise.start(when, Math.random() * 2); noise.stop(when + attack + hold + decay + .05);
  }
  // 소리가 난 자리에 따라 좌우와 크기를 준다
  const placed = (pan = 0, gain = 1) => {
    const amp = new GainNode(ctx, { gain });
    amp.connect(new StereoPannerNode(ctx, { pan: clamp(pan, -.8, .8) })).connect(effects);
    return amp;
  };

  // ---- 악기
  let stage = new GainNode(ctx, { gain: 1 });                                        // 지금 부르는 곡. 산타가 오면 그 곡만 잦아들게 한다
  stage.connect(music);
  function hush() { stage.gain.setTargetAtTime(0, ctx.currentTime, .25); }
  function musicBox(pitch, when, power = 1, out = stage) {
    const f = hz(pitch), long = clamp(2.6 - (pitch - 60) * .04, 1.2, 3);
    for (const [ratio, gain, decay] of [[1, .30, long], [2.005, .07, long * .6], [3.01, .05, long * .32], [6.27, .03, .16]])
      tone(out, when, { from: f * ratio, attack: .003, decay, gain: gain * power });
  }
  function pad(pitches, when, length, power = 1) {
    for (const pitch of pitches) tone(stage, when, { type: 'triangle', from: hz(pitch), attack: Math.min(.35, length * .3), hold: length * .5, decay: length * .7, gain: .055 * power, filter: { type: 'lowpass', frequency: 900 } });
  }
  const strings = new Map();
  function gayageum(pitch, when, power = 1, bend = 0) {
    if (!strings.has(pitch)) strings.set(pitch, buffer(3, d => {      // 줄 하나를 뜯어 떨게 한다(카플러스-스트롱)
      const n = Math.round(rate / hz(pitch)), line = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
      for (let i = 0; i < n; i++) line[i] = (line[i] + line[(i + 1) % n]) / 2;
      for (let i = 0; i < d.length; i++) { const k = i % n, v = line[k]; d[i] = v * Math.min(1, (d.length - i) / 3000); line[k] = (v + line[(k + 1) % n]) * .4982; }
    }));
    const pluck = new AudioBufferSourceNode(ctx, { buffer: strings.get(pitch) }), amp = new GainNode(ctx, { gain: .42 * power });
    if (bend) { pluck.detune.setValueAtTime(0, when + .18); pluck.detune.linearRampToValueAtTime(200 * bend, when + .42); pluck.detune.linearRampToValueAtTime(0, when + .85); }
    pluck.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600 })).connect(amp).connect(music);
    pluck.start(when);
  }
  function sleighBells(when, power = 1, out = effects) {
    for (const f of [3150, 4270, 5230, 6380, 7710]) tone(out, when + Math.random() * .012, { from: f * (.99 + Math.random() * .02), attack: .002, decay: .10 + Math.random() * .12, gain: .030 * power });
    hiss(out, when, { type: 'highpass', from: 6200, attack: .002, decay: .07, gain: .05 * power });
  }

  // ---- 효과음
  const sounds = {
    tap(out, t) { tone(out, t, { from: 620, to: 430, glide: .05, decay: .10, gain: .30 }); tone(out, t, { from: 1480, decay: .035, gain: .10 }); },
    laser(out, t) { tone(out, t, { type: 'sawtooth', from: 2100, to: 240, glide: .16, decay: .20, gain: .16, filter: { type: 'lowpass', frequency: 4200 } }); tone(out, t, { from: 900, to: 90, glide: .2, decay: .26, gain: .3 }); hiss(out, t, { from: 4200, to: 900, glide: .12, decay: .12, gain: .12 }); },
    // 자전거 따르릉과 자동차 경적
    ring(out, t) { for (const late of [0, .09, .18, .42, .51, .60]) for (const [f, g] of [[2350, .16], [3560, .09], [4980, .05]]) tone(out, t + late, { from: f, decay: .28, gain: g }); },
    honk(out, t) { for (const late of [0, .26]) for (const [f, g] of [[392, .16], [494, .14], [784, .05]]) tone(out, t + late, { type: 'sawtooth', from: f, attack: .012, hold: late ? .30 : .10, decay: .07, gain: g }); },
    step(out, t) { hiss(out, t, { from: 900, to: 420, glide: .08, decay: .10, gain: .20 }); },
    beam(out, t) {
      for (const [f, d] of [[180, 1], [272, .7], [363, .5]]) tone(out, t, { type: 'sawtooth', from: f * .5, to: f * 2.2, glide: 4, attack: .5, hold: 2.6, decay: 1.1, gain: .07 * d, filter: { type: 'bandpass', frequency: 900, Q: 1.4 } });
    },
    // 포탈을 그려 나가는 지글거림과, 빨려 들어가는 바람
    spell(out, t) {
      hiss(out, t, { type: 'highpass', from: 2600, to: 5200, glide: 1.5, attack: .25, hold: 1.0, decay: .7, gain: .10 });
      for (let i = 0; i < 26; i++) hiss(out, t + i * .06 + Math.random() * .05, { from: 3200 + Math.random() * 4200, q: 3, attack: .001, decay: .03 + Math.random() * .05, gain: .10 + Math.random() * .16 });
      for (const [f, late] of [[196, 0], [294, .35], [392, .7], [587, 1.15]]) tone(out, t + late, { type: 'triangle', from: f, to: f * 1.01, attack: .12, hold: .3, decay: 1.5, gain: .07 });
    },
    // 홀로그램이 떠오르는 맑은 울림
    beam(out, t) {
      for (const [f, late] of [[523, 0], [784, .12], [1047, .24], [1568, .36]]) tone(out, t + late, { type: 'sine', from: f, to: f * 1.005, attack: .06, hold: .15, decay: 1.1, gain: .055 });
      hiss(out, t, { from: 1800, to: 6200, glide: .9, q: 1.2, attack: .2, decay: .7, gain: .05 });
    },
    warp(out, t) {
      hiss(out, t, { from: 260, to: 2400, glide: .55, q: 1.1, attack: .30, decay: .75, gain: .42, source: brown }); hiss(out, t, { from: 900, to: 5200, glide: .5, q: .8, attack: .28, decay: .5, gain: .16 });
      tone(out, t, { from: 92, to: 210, glide: .6, attack: .15, decay: .8, gain: .20 });
    },
    collapse(out, t) {
      tone(out, t, { from: 92, to: 30, glide: .7, decay: 1.2, gain: .8 });
      hiss(out, t, { type: 'lowpass', from: 2400, to: 160, glide: 1.4, decay: 1.9, gain: .6 });
      for (let i = 0; i < 9; i++) hiss(out, t + .12 + Math.random() * 1.2, { from: 500 + Math.random() * 1600, q: 3, decay: .06 + Math.random() * .12, gain: .28 });
    },
    stomp(out, t) { tone(out, t, { from: 74, to: 32, glide: .22, decay: .42, gain: .7 }); hiss(out, t, { type: 'lowpass', from: 420, to: 120, decay: .28, gain: .35 }); },
    surge(out, t) { hiss(out, t, { type: 'lowpass', from: 300, to: 1500, glide: 1.3, attack: .9, hold: .5, decay: 2.2, gain: .5 }); hiss(out, t + .6, { from: 2600, attack: .5, decay: 1.8, gain: .12 }); },
    roar(out, t) {
      const mouth = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 320, Q: 1.1 }), amp = new GainNode(ctx, { gain: 1.5 });
      mouth.frequency.setValueAtTime(260, t); mouth.frequency.linearRampToValueAtTime(820, t + .5); mouth.frequency.linearRampToValueAtTime(240, t + 1.9);
      mouth.connect(amp).connect(out);
      for (const f of [58, 61.5, 87, 117]) {
        const osc = tone(mouth, t, { type: 'sawtooth', from: f * .85, to: f * 1.3, glide: .5, attack: .14, hold: .8, decay: 1.1, gain: .22 });
        const growl = new OscillatorNode(ctx, { frequency: 23 + Math.random() * 6 }), depth = new GainNode(ctx, { gain: f * .16 });
        growl.connect(depth).connect(osc.frequency); growl.start(t); growl.stop(t + 2.4);
      }
      hiss(mouth, t, { from: 700, q: .5, attack: .12, hold: .7, decay: 1, gain: .5 });
    },
    breath(out, t) { hiss(out, t, { type: 'lowpass', from: 700, to: 1900, glide: .3, attack: .06, hold: .5, decay: .6, gain: .6 }); hiss(out, t, { from: 3000, attack: .1, hold: .4, decay: .5, gain: .10 }); tone(out, t, { from: 70, to: 48, glide: .8, attack: .05, hold: .4, decay: .5, gain: .35 }); },
    dragon(out, t) { sounds.wind(out, t); for (const f of [146, 220]) tone(out, t + .2, { type: 'triangle', from: f, to: f * 1.5, glide: .9, attack: .35, hold: .5, decay: 1.6, gain: .13 }); },
    wind(out, t) { hiss(out, t, { from: 300, to: 900, glide: .8, attack: .5, hold: .3, decay: 1.4, gain: .35 }); },
    thunder(out, t) {
      hiss(out, t, { type: 'highpass', from: 1500, attack: .002, decay: .16, gain: .5 });
      hiss(out, t + .04, { type: 'lowpass', from: 900, to: 70, glide: 2.6, attack: .02, hold: .3, decay: 3, gain: 1, source: brown });
      tone(out, t + .05, { from: 62, to: 28, glide: 1.4, decay: 2, gain: .5 });
    },
    hangar(out, t) { tone(out, t, { type: 'sawtooth', from: 70, to: 104, glide: 1.5, attack: .2, hold: 1.2, decay: .4, gain: .16, filter: { type: 'lowpass', frequency: 420 } }); hiss(out, t, { from: 1800, attack: .05, decay: .5, gain: .16 }); sounds.clank(out, t + 1.7); },
    clank(out, t) { for (const [f, g] of [[210, .30], [537, .16], [1130, .08]]) tone(out, t, { type: 'triangle', from: f, decay: .20, gain: g }); hiss(out, t, { type: 'lowpass', from: 500, decay: .12, gain: .25 }); },
    ignite(out, t) { hiss(out, t, { type: 'lowpass', from: 200, to: 2200, glide: .5, attack: .1, hold: .3, decay: 1, gain: .6 }); tone(out, t, { from: 50, to: 80, glide: .5, attack: .1, decay: 1, gain: .4 }); },
    clash(out, t) { for (const f of [1870, 2790, 3920, 5150]) tone(out, t, { from: f * (.97 + Math.random() * .06), attack: .001, decay: .16 + Math.random() * .25, gain: .07 }); hiss(out, t, { type: 'highpass', from: 3500, attack: .001, decay: .05, gain: .25 }); },
    gong(out, t) { for (const [f, g, d] of [[98, .3, 3.2], [147.5, .16, 2.6], [221, .10, 2], [311, .06, 1.4]]) tone(out, t, { from: f * 1.02, to: f, glide: .5, attack: .01, decay: d, gain: g }); },
    whale(out, t) { tone(out, t, { from: 110, to: 176, glide: 1.4, attack: .5, hold: .8, decay: 1.6, gain: .26 }); tone(out, t + .1, { type: 'triangle', from: 221, to: 340, glide: 1.4, attack: .6, hold: .5, decay: 1.4, gain: .07 }); },
    // 고래의 노래, 물방울, 음파 탐지기
    song(out, t) {
      const rises = [[196, 311, 1.7], [294, 165, 2.1], [147, 262, 1.4]], [from, to, long] = rises[Math.floor(Math.random() * rises.length)];
      for (const [k, g] of [[1, .20], [2.01, .06], [3.02, .025]]) tone(out, t, { from: from * k, to: to * k, glide: long, attack: .5, hold: long * .6, decay: 1.8, gain: g });
      tone(out, t + long + 1.1, { from: to * .75, to: to * .5, glide: 1.2, attack: .3, hold: .5, decay: 1.6, gain: .14 });
    },
    bubble(out, t) { for (let i = 0; i < 9; i++) { const f = 260 + Math.random() * 520; tone(out, t + i * .06 + Math.random() * .06, { from: f, to: f * 2.1, glide: .08, attack: .006, decay: .09, gain: .10 }); } },
    sonar(out, t) { for (const [after, g] of [[0, .10], [.55, .035], [1.1, .012]]) tone(out, t + after, { from: 1046, to: 1020, glide: .5, attack: .006, decay: .85, gain: g }); },
    cannon(out, t) { tone(out, t, { from: 130, to: 34, glide: .25, decay: .7, gain: .8 }); hiss(out, t, { type: 'lowpass', from: 3200, to: 200, glide: .5, decay: .8, gain: .6 }); },
    splash(out, t) { hiss(out, t, { from: 1500, to: 600, glide: .4, attack: .01, decay: .55, gain: .4 }); },
    hit(out, t) { hiss(out, t, { type: 'lowpass', from: 1800, to: 240, glide: .3, decay: .5, gain: .55 }); tone(out, t, { from: 160, to: 60, glide: .15, decay: .3, gain: .4 }); for (let i = 0; i < 4; i++) hiss(out, t + Math.random() * .3, { from: 900 + Math.random() * 1200, q: 4, decay: .06, gain: .3 }); },
    drum(out, t) { tone(out, t, { from: 128, to: 72, glide: .10, decay: .45, gain: .6 }); hiss(out, t, { from: 420, decay: .06, gain: .25 }); },
    win(out, t) { [60, 64, 67, 72].forEach((p, i) => tone(out, t + i * .13, { type: 'triangle', from: hz(p), decay: i === 3 ? 1.2 : .3, gain: .22 })); },
    // 큰 종: 낮은 울림 둘이 조금 어긋나 맥놀이를 만든다
    toll(out, t) {
      for (const [f, g, d] of [[82, .42, 7], [82.9, .34, 7], [164.5, .20, 5], [246, .14, 3.6], [331, .10, 2.6], [447, .06, 1.6], [612, .04, .9]]) tone(out, t, { from: f, attack: .012, decay: d, gain: g });
      hiss(out, t, { type: 'lowpass', from: 700, to: 200, glide: .1, attack: .002, decay: .12, gain: .35 });
    },
    launch(out, t) { tone(out, t, { from: 520, to: 1500, glide: 1, attack: .08, hold: .4, decay: .6, gain: .035 }); hiss(out, t, { from: 900, to: 2600, glide: 1, attack: .06, hold: .3, decay: .7, gain: .08 }); },
    burst(out, t) { tone(out, t, { from: 96, to: 34, glide: .3, decay: .8, gain: .7 }); hiss(out, t, { type: 'lowpass', from: 2600, to: 180, glide: .8, attack: .003, decay: 1.3, gain: .5 }); },
    crackle(out, t) { sounds.burst(out, t); for (let i = 0; i < 26; i++) hiss(out, t + .5 + Math.random() * 1.1, { type: 'highpass', from: 3200 + Math.random() * 2500, attack: .001, decay: .03 + Math.random() * .03, gain: .10 + Math.random() * .12 }); },
    drop(out, t) { [84, 88, 91, 96].forEach((p, i) => tone(out, t + i * .06, { from: hz(p), attack: .002, decay: .5, gain: .10 })); hiss(out, t, { from: 700, to: 1400, attack: .08, decay: .3, gain: .10 }); },
    land(out, t) { tone(out, t, { from: 190, to: 95, glide: .08, decay: .16, gain: .30 }); hiss(out, t, { type: 'lowpass', from: 1100, decay: .10, gain: .16 }); tone(out, t + .05, { from: hz(91), attack: .002, decay: .4, gain: .05 }); },
    open(out, t) { for (let i = 0; i < 7; i++) tone(out, t + i * .045, { from: hz(79 + [0, 4, 7, 12, 16, 19, 24][i]), attack: .002, decay: .5, gain: .06 }); },
    // 허, 허, 허: 성대 소리를 '오' 입모양의 울림으로 거르고 숨소리를 앞에 붙인다
    hohoho(out, t) {
      [0, .40, .80, 1.24].forEach((at, i) => {
        const when = t + at, long = i === 3 ? .44 : .22, base = [132, 124, 116, 104][i];
        const throat = new GainNode(ctx, { gain: 1 });
        for (const [f, q, g] of [[430, 7, 1.5], [780, 8, .9], [2450, 9, .18]]) throat.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f, Q: q })).connect(new GainNode(ctx, { gain: g })).connect(out);
        tone(throat, when + .05, { type: 'sawtooth', from: base * 1.12, to: base * .86, glide: long, attack: .035, hold: long * .5, decay: long * .8, gain: .85 });
        tone(throat, when + .05, { type: 'sawtooth', from: base * 1.13, to: base * .865, glide: long, attack: .035, hold: long * .5, decay: long * .8, gain: .35 });
        hiss(out, when, { from: 900, q: .7, attack: .02, decay: .11, gain: .14 });
      });
    },
    bird(out, t) {
      const base = 2500 + Math.random() * 1500, count = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) tone(out, t + i * (.11 + Math.random() * .05), { from: base * (1 + Math.random() * .2), to: base * (.75 + Math.random() * .6), glide: .07, attack: .01, decay: .08, gain: .05 });
    },
    owl(out, t) { for (const [at, long] of [[0, .22], [.42, .12], [.62, .5]]) tone(out, t + at, { from: 372, to: 345, glide: long, attack: .05, hold: long * .5, decay: long, gain: .10 }); },
    cricket(out, t) { for (let i = 0; i < 3; i++) tone(out, t + i * .052, { from: 4350, attack: .008, hold: .012, decay: .022, gain: .022 }); }
  };
  // 짧게 끊기는 소리는 귀에 작게 들려 크기를 맞춘다
  const trim = { step: 4, tap: 1.4, stomp: 2.2, clank: 3, clash: 4.5, cannon: 1.8, splash: 3, hit: 2.4, drum: 2.2, collapse: 1.5, land: 2.2, cricket: 2, bird: 1.5, toll: 1.5, drop: 1.4, open: 1.4, win: 1.3 };
  function play(name, { when = ctx.currentTime, pan = 0, gain = 1 } = {}) {
    if (sounds[name] && gain > .02) sounds[name](placed(pan, gain * (trim[name] ?? 1)), Math.max(when, ctx.currentTime) + .005);
  }

  // ---- 이어지는 소리: 처음 필요할 때 만들고, 세기만 바꾼다
  const makers = {
    sea: out => { swell(out, loop(brown, { type: 'lowpass', frequency: 620 }), .11, .55); swell(out, loop(white, { type: 'bandpass', frequency: 1900, Q: .5 }), .13, .05, .045); },
    wind: out => { const [from, filter] = loop(white, { type: 'bandpass', frequency: 420, Q: 1.6 }, true); wobble(filter.frequency, .07, 170); swell(out, from, .09, .20, .15); },
    rain: out => { loop(white, { type: 'highpass', frequency: 2600 }).connect(new GainNode(ctx, { gain: .07 })).connect(out); loop(brown, { type: 'bandpass', frequency: 700, Q: .4 }).connect(new GainNode(ctx, { gain: .35 })).connect(out); },
    jet: out => { loop(brown, { type: 'lowpass', frequency: 900 }).connect(new GainNode(ctx, { gain: .8 })).connect(out); loop(white, { type: 'bandpass', frequency: 1300, Q: .6 }).connect(new GainNode(ctx, { gain: .10 })).connect(out); },
    fire: out => { loop(brown, { type: 'lowpass', frequency: 1400 }).connect(new GainNode(ctx, { gain: .7 })).connect(out); loop(white, { type: 'bandpass', frequency: 2600, Q: .5 }).connect(new GainNode(ctx, { gain: .05 })).connect(out); },
    sparks: out => { swell(out, loop(white, { type: 'highpass', frequency: 4200 }), 9, .05, .035); swell(out, loop(white, { type: 'bandpass', frequency: 2300, Q: 3 }), 13, .05, .045); },
    wake: out => { swell(out, loop(white, { type: 'bandpass', frequency: 1000, Q: .4 }), .7, .16, .05); },
    deep: out => { swell(out, loop(brown, { type: 'lowpass', frequency: 190 }), .09, .9, .3); swell(out, loop(white, { type: 'bandpass', frequency: 640, Q: 2.4 }), .31, .012, .01); },
    hum: out => {
      const throb = new GainNode(ctx, { gain: .12 }); wobble(throb.gain, 5.2, .07); throb.connect(out);
      for (const f of [146, 148.6, 293]) drone(f, 'triangle', throb, wobbleBy(.33, 9));
    },
    engine: out => { const pipe = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 380 }), amp = new GainNode(ctx, { gain: .10 }); pipe.connect(amp).connect(out); motors.engine = [drone(46, 'sawtooth', pipe), drone(69.4, 'square', pipe)]; },
    chopper: out => {                                   // 날개가 공기를 치는 소리와 터빈 소리
      const beat = new GainNode(ctx, { gain: .55 }); wobble(beat.gain, 13.5, .5); beat.connect(out);
      loop(brown, { type: 'lowpass', frequency: 330 }).connect(new GainNode(ctx, { gain: 1.1 })).connect(beat);
      loop(white, { type: 'bandpass', frequency: 850, Q: .7 }).connect(new GainNode(ctx, { gain: .10 })).connect(beat);
      const whine = new GainNode(ctx, { gain: .006 }); whine.connect(out); for (const f of [1180, 1786]) drone(f, 'triangle', whine);
    },
    rotor: out => { const pipe = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1500 }), amp = new GainNode(ctx, { gain: .035 }); pipe.connect(amp).connect(out); for (const f of [182, 187, 193.5, 199]) drone(f, 'sawtooth', pipe); }
  };
  const motors = {};
  function loop(source, filter, both) {
    const noise = new AudioBufferSourceNode(ctx, { buffer: source, loop: true }), node = new BiquadFilterNode(ctx, filter);
    noise.connect(node); noise.start(ctx.currentTime, Math.random() * 2);
    return both ? [node, node] : node;
  }
  function drone(frequency, type, out, shake) { const osc = new OscillatorNode(ctx, { type, frequency }); shake?.(osc.frequency); osc.connect(out); osc.start(); return osc; }
  function wobble(param, speed, depth) { const lfo = new OscillatorNode(ctx, { frequency: speed }), amp = new GainNode(ctx, { gain: depth }); lfo.connect(amp).connect(param); lfo.start(); }
  const wobbleBy = (speed, depth) => param => wobble(param, speed, depth);
  function swell(out, from, speed, level, depth = level * .4) { const amp = new GainNode(ctx, { gain: level }); wobble(amp.gain, speed, depth); wobble(amp.gain, speed * .37, depth * .5); from.connect(amp).connect(out); }
  const running = new Map();
  function hold(name, level, { pan = 0, pace = 1 } = {}) {
    let node = running.get(name);
    if (!node) {
      if (level < .01) return;
      const gain = new GainNode(ctx, { gain: 0 }), side = new StereoPannerNode(ctx, { pan: 0 });
      gain.connect(side).connect(['sea', 'wind', 'rain'].includes(name) ? ambience : effects);
      makers[name](gain);
      running.set(name, node = { gain, side });
    }
    node.gain.gain.setTargetAtTime(level, ctx.currentTime, .25);
    node.side.pan.setTargetAtTime(clamp(pan, -.8, .8), ctx.currentTime, .2);
    if (motors[name]) motors[name].forEach((osc, i) => osc.frequency.setTargetAtTime([46, 69.4][i] * pace, ctx.currentTime, .15));
  }

  // 캐럴 한 곡을 when부터 적어 두고 끝나는 시각을 돌려준다
  function sing(name, when, power = 1) {
    stage = new GainNode(ctx, { gain: 1 }); stage.connect(music);
    const song = songs[name], beat = 60 / song.bpm, notes = notesOf(song), total = notes.at(-1).end;
    for (const { pitch, start, beats } of notes) if (pitch) { musicBox(pitch + (song.slow ? 12 : 0), when + start * beat, power * (start % song.beats ? .85 : 1)); if (song.slow && beats >= 2) musicBox(pitch, when + start * beat, .35 * power); }
    const lead = song.pickup ?? 0;
    song.chords.forEach((name, bar) => {
      const at = when + (lead + bar * song.beats) * beat, chord = chordOf(name);
      if (at >= when + total * beat - .01) return;
      if (song.slow) { pad(chord.map(p => p + 12), at, song.beats * beat, power); [0, 2, 1].forEach((k, i) => musicBox(chord[k] + 12, at + i * beat, .30 * power)); }
      else {
        musicBox(chord[0], at, .55 * power);
        for (let k = 1; k < song.beats; k++) for (const p of chord.slice(1)) musicBox(p + 12, at + k * beat, .22 * power);
      }
    });
    return when + total * beat;
  }
  return { ctx, master, music, ambience, effects, submerge, play, hold, sing, hush, gayageum, sleighBells, sounds };
}

const programme = ['silent', 'wish', 'halls', 'jingle'];

// christmas()는 지금 캐럴을 틀 철인지. button은 소리 켜기, musicButton은 배경음악만 끄기. 브라우저가 소리를 막으므로 누르기 전에는 아무 소리도 나지 않는다.
export function createMapSound({ button, musicButton, christmas }) {
  const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 저장이 막힌 브라우저에서는 이번 방문에만 기억한다 */ } };
  const recall = key => { try { return localStorage.getItem(key); } catch { return null; } };
  let on = recall('atlas-sound') === 'on', musicOn = recall('atlas-music') !== 'off';
  let engine = null, quiet = false, lastBells = 0;
  let nextSong = 0, songAt = 0, wanderStep, wasSanta = false, wasNewYear = false;
  let nextSonar = 0, nextWhale = 0;
  let nextBird = 0, nextCricket = 0, nextOwl = 0, nextDrum = 0;
  const cues = createCues();

  function show() {
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? '지도 소리 끄기' : '지도 소리 켜기');
    button.querySelector('span').textContent = on ? '소리 켜짐' : '소리 켜기';
    musicButton.hidden = !on;
    musicButton.setAttribute('aria-pressed', String(musicOn));
    musicButton.setAttribute('aria-label', musicOn ? '배경음악 끄기' : '배경음악 켜기');
  }
  function wake() {
    if (!on) return;
    if (!engine) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      engine = createEngine(new Context());
      songAt = engine.ctx.currentTime + 1.2;
      if (!musicOn) engine.music.gain.value = 0;
    }
    if (engine.ctx.state !== 'running' && !document.hidden) void engine.ctx.resume();
  }
  button.addEventListener('click', () => {
    on = !on; remember('atlas-sound', on ? 'on' : 'off');
    if (on) { wake(); cues.reset(); engine?.play('tap'); }
    else void engine?.ctx.suspend();
    show();
  });
  musicButton.addEventListener('click', () => { musicOn = !musicOn; remember('atlas-music', musicOn ? 'on' : 'off'); show(); });
  // 지난번에 켜 둔 사람은 화면을 처음 누를 때 이어서 켠다
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void engine?.ctx.suspend(); else { cues.reset(); wake(); } });
  show();

  const place = (state, at) => at ? state.hear(at) : { pan: 0, gain: .8 };
  function playMusic(state, now) {
    const level = musicOn ? .34 : 0;
    engine.music.gain.setTargetAtTime(level, now, .3);
    if (!musicOn) return;
    const santa = Boolean(state.santa);
    if (santa && !wasSanta) {                            // 썰매가 오면 부르던 곡을 멈추고 징글벨을 부른다
      engine.hush(); songAt = now + .5;
    }
    wasSanta = santa;
    // 새해 행사 동안은 종과 불꽃 소리만 듣고, 해가 뜨면 가야금을 뜯는다
    if (state.newYear && !wasNewYear) engine.hush();
    if (state.newYear && !state.newYear.dawn) songAt = now + 1.5;
    wasNewYear = Boolean(state.newYear);
    if (now < songAt - .4) return;
    const at = Math.max(songAt, now + .05);
    if (santa) songAt = engine.sing('jingle', at, 1.1) + .01;
    else if (christmas() && !state.newYear) { songAt = engine.sing(programme[nextSong++ % programme.length], at) + 9; }
    else {
      const { phrase, step, rest } = wander(Math.random, wanderStep);
      wanderStep = step;
      for (const { pitch, at: after, bend, soft } of phrase) engine.gayageum(pitch, at + after, soft, bend);
      songAt = at + rest;
    }
  }
  return {
    get on() { return on && engine !== null; },
    get engine() { return engine; },
    play(name, at, state, power = 1) {
      if (!on || quiet || engine?.ctx.state !== 'running') return;
      const { pan, gain } = at ? state.hear(at) : { pan: 0, gain: .8 };
      engine.play(name, { pan, gain: gain * power });
    },
    // state: hear(자리) → {pan, gain}, month·night·rain·snow·sea, 각 사건의 상태, loops: {이름: {level, at, pace}}, broadcast: 방송 소리가 켜졌는지
    update(state) {
      if (!on || engine?.ctx.state !== 'running') return;
      const now = engine.ctx.currentTime;
      if (quiet !== state.broadcast) { quiet = state.broadcast; engine.master.gain.setTargetAtTime(quiet ? 0 : .85, now, .2); }
      engine.submerge(Boolean(state.under));
      const around = state.under ? { sea: 0, wind: 0, rain: 0 } : ambienceFor(state);
      for (const name of ['sea', 'wind', 'rain']) engine.hold(name, around[name]);
      if (now > nextBird) { if (around.birds) engine.play('bird', { pan: Math.random() * 1.6 - .8, gain: around.birds * (.4 + Math.random() * .6) }); nextBird = now + 1.5 + Math.random() * 5; }
      if (now > nextCricket) { if (around.crickets) engine.play('cricket', { pan: Math.random() * 1.6 - .8, gain: around.crickets * (.5 + Math.random() * .5) }); nextCricket = now + .3 + Math.random() * .5; }
      if (now > nextOwl) { if (around.owl && nextOwl) engine.play('owl', { pan: Math.random() * 1.2 - .6, gain: around.owl }); nextOwl = now + 25 + Math.random() * 40; }
      for (const { name, at, power } of cues.step(now, state)) { const { pan, gain } = place(state, at); engine.play(name, { pan, gain: gain * power }); }
      for (const [name, { level, at, pace }] of Object.entries(state.loops)) {
        const { pan, gain } = at ? state.hear(at) : { pan: 0, gain: 1 };
        engine.hold(name, level * gain, { pan, pace });
      }
      if (!state.under) { nextSonar = now + 2.5; nextWhale = now + 5; }
      if (now > nextSonar) { engine.play('sonar', { gain: .5 }); nextSonar = now + 8; }
      if (now > nextWhale) { const { pan, gain } = state.hear(state.under.whale); engine.play('song', { pan, gain: Math.max(.3, gain) }); nextWhale = now + 13 + Math.random() * 12; }
      if (state.fighting && now > nextDrum) { engine.play('drum', { gain: .6 }); engine.play('drum', { when: now + .28, gain: .35 }); nextDrum = now + 1.12; }
      if (state.santa && now > lastBells) {
        const { pan, gain } = place(state, state.santa.at), out = new GainNode(engine.ctx, { gain: clamp(gain * 1.1, .25, 1.2) });
        out.connect(new StereoPannerNode(engine.ctx, { pan })).connect(engine.effects);
        for (const [after, power] of [[0, 1], [.158, .5], [.316, .8], [.474, .5]]) engine.sleighBells(now + .02 + after, power, out);
        lastBells = now + .632;
      }
      playMusic(state, now);
    }
  };
}
