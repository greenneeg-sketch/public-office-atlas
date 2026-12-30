import { footage } from './seasons.js?v=1';
import * as THREE from 'three';
import { cutAt, cuts, editState, gradeState, length, shots, steps, titles } from './edit-plan.js';
import { box, dice, font, shot } from './screen-paint.js';

// 편집실 화면: 컴퓨터가 혼자 편집하고 색보정하는 모습. 여섯 방이 그림 네 장을 함께 쓰고, 들여다보는 방이 있을 때만 새로 그린다.
// 취재 영상은 이 지도의 장면을 찍은 그림(suite-footage.webp)이다. 실제 방송 화면이나 실제 편집 프로그램이 아니다.
const lines = ['해 질 녘 보신각', '하늘섬 위로 지는 해', '불 켜진 저녁 광장', '청와대 앞 취재 현장'];
const ink1 = '#e8edf0', ink2 = '#9aa5ad', blue = '#57a0ff', green = '#5fc28a', amber = '#e0a040', red = '#ff5a4a';
const { clamp } = THREE.MathUtils;
const stamp = seconds => `00:00:${String(Math.floor(seconds)).padStart(2, '0')}:${String(Math.floor(seconds % 1 * 30)).padStart(2, '0')}`;

export function createSuiteShow() {
  const board = (w, h) => {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return { ink: canvas.getContext('2d'), map, w, h };
  };
  const work = board(1536, 436), check = board(480, 270), air = board(480, 270), wall = board(960, 540);
  let sheet = null, asked = false;

  // 취재 영상 한 장면. slide(0~1)만큼 천천히 옮겨 가고, grade가 0이면 보정 전의 뿌연 화면이다.
  function frame(ink, index, x, y, w, h, grade = 1, slide = .5) {
    if (sheet) {
      const way = index % 2 ? 1 - slide : slide, zoom = .90, cw = sheet.width / 4, ch = sheet.height / 2;
      ink.drawImage(sheet, (index % 4 + (1 - zoom) * way) * cw, (Math.floor(index / 4) + (1 - zoom) * .5) * ch, cw * zoom, ch * zoom, x, y, w, h);
    } else shot(ink, x, y, w, h, 1);
    if (grade < 1) { ink.globalAlpha = .52 * (1 - grade); box(ink, '#93998f', x, y, w, h); ink.globalAlpha = 1; }
  }
  const text = (ink, words, x, y, size = 14, tone = ink1, weight = 600, align = 'left') => { ink.font = `${weight} ${size}px ${font}`; ink.fillStyle = tone; ink.textAlign = align; ink.fillText(words, x, y); ink.textAlign = 'left'; };
  const bar = (ink, x, y, w, h, share, tone) => { box(ink, '#353c43', x, y, w, h); box(ink, tone, x, y, w * clamp(share, 0, 1), h); };
  const slideAt = play => { const cut = cutAt(play); return clamp((play - cut.start) / cut.long, 0, 1); };
  const caption = (ink, state, w, h) => {
    const k = titles.findIndex(([at, long], i) => i < state.titles && state.play >= at && state.play < at + long);
    if (k < 0) return;
    box(ink, 'rgba(8,20,44,.82)', w * .07, h * .80, w * .62, h * .11); box(ink, '#d3382f', w * .07, h * .80, w * .012, h * .11);
    text(ink, lines[k], w * .10, h * .878, h * .062, '#fff', 700);
  };
  const wipe = (ink, look, x, y, w, h, slide) => {
    frame(ink, look.shot, x, y, w, h, 0, slide);
    const cut = w * look.amount;
    if (cut < 1) return;
    ink.save(); ink.beginPath(); ink.rect(x, y, cut, h); ink.clip(); frame(ink, look.shot, x, y, w, h, 1, slide); ink.restore();
    if (look.amount < 1) box(ink, '#fff', x + cut - 1, y, 2, h);
  };

  function drawEdit(ink, edit) {
    box(ink, '#1a1d21', 0, 0, 904, 436); box(ink, '#262b31', 0, 0, 904, 26);
    text(ink, '자동 편집', 12, 19, 16, ink1, 700); text(ink, edit.name, 96, 19, 15, '#8ec2ff');
    bar(ink, 640, 9, 210, 8, edit.progress, blue); text(ink, `${Math.floor(edit.progress * 100)}%`, 896, 18, 14, ink1, 600, 'right');
    // 취재 영상 묶음: 분석이 끝난 장면에 표시가 붙는다
    for (let i = 0; i < shots; i++) {
      const x = 10 + (i % 3) * 84, y = 36 + Math.floor(i / 3) * 62;
      frame(ink, i, x, y, 78, 44, 0);
      bar(ink, x, y + 47, 78, 4, edit.scanned - i, green);
      if (edit.scanned >= i + 1) { ink.fillStyle = green; ink.beginPath(); ink.arc(x + 69, y + 9, 6, 0, 7); ink.fill(); ink.strokeStyle = '#12301f'; ink.lineWidth = 2; ink.beginPath(); ink.moveTo(x + 66, y + 9); ink.lineTo(x + 68.5, y + 12); ink.lineTo(x + 72, y + 6); ink.stroke(); }
      else if (edit.scanned > i) { ink.strokeStyle = amber; ink.lineWidth = 2; ink.strokeRect(x + 1, y + 1, 76, 42); }
    }
    // 결과 화면
    ink.save(); ink.translate(270, 36); frame(ink, edit.shot, 0, 0, 320, 180, 1, slideAt(edit.play)); caption(ink, edit, 320, 180); ink.restore();
    // 할 일 목록
    steps.slice(0, 5).forEach(([name], i) => {
      const y = 58 + i * 33, now = edit.step === i, over = edit.step > i;
      ink.fillStyle = over ? green : now ? amber : '#454d55'; ink.beginPath(); ink.arc(614, y - 5, 6, 0, 7); ink.fill();
      text(ink, name, 630, y, 16, now ? '#fff' : over ? '#c2cbd1' : '#77828b', now ? 700 : 500);
      if (over) text(ink, '끝', 890, y, 14, green, 600, 'right');
      else if (now) text(ink, [`${Math.floor(edit.scanned)} / ${shots}`, `${Math.floor(edit.placed)} / ${cuts.length}`, `${Math.round(-9 - 14 * edit.sound)} LKFS`, `${Math.floor(edit.titles)} / ${titles.length}`, stamp(edit.play)][i], 890, y, 14, amber, 600, 'right');
    });
    // 시간줄
    const left = 50, wide = 846, unit = wide / length, rows = [250, 278, 336, 380];
    box(ink, '#121518', 0, 226, 904, 210);
    for (let s = 0; s <= length; s++) box(ink, s % 5 ? '#39414a' : '#7c8791', left + s * unit, 230, 1, s % 5 ? 6 : 12);
    [['자막', 24], ['영상', 54], ['현장음', 40], ['음악', 40]].forEach(([name, tall], i) => { box(ink, '#1e2328', 0, rows[i], left - 4, tall); box(ink, '#181c20', left, rows[i], wide, tall); text(ink, name, 5, rows[i] + tall / 2 + 5, 12, ink2); });
    titles.forEach(([at, long], i) => { const come = clamp(edit.titles - i, 0, 1); if (come) { box(ink, amber, left + at * unit, rows[0] + 1, long * unit * come, 22); if (come === 1) { ink.save(); ink.beginPath(); ink.rect(left + at * unit, rows[0], long * unit - 4, 24); ink.clip(); text(ink, lines[i], left + at * unit + 5, rows[0] + 17, 12, '#2a1c04', 700); ink.restore(); } } });
    cuts.forEach(({ shot: index, start, long }, i) => {
      const come = clamp((edit.placed - i) * 3, 0, 1);
      if (!come) return;
      const x = left + start * unit, w = long * unit - 2, slow = 1 - (1 - come) ** 3, y = rows[1] - 26 * (1 - slow);
      ink.globalAlpha = .35 + .65 * slow;
      box(ink, come < 1 ? '#5f9be0' : '#3a6da8', x, y, w, 54);
      frame(ink, index, x + 2, y + 9, Math.min(w - 4, 72), 41, 1);
      ink.globalAlpha = 1;
      if (come < 1) return;
      const roll = dice(31 + i * 7), loud = (.35 + .65 * ((i * 37) % 10) / 10) * (1 - edit.sound) + .62 * edit.sound;
      box(ink, '#23503d', x, rows[2], w, 40); ink.fillStyle = '#8fe0b4';
      for (let k = 2; k < w - 3; k += 4) { const tall = 38 * loud * (.25 + .75 * Math.abs(Math.sin(k * .09 + i)) * roll()); ink.fillRect(x + k, rows[2] + 20 - tall / 2, 2.4, tall); }
    });
    if (edit.sound) { const w = wide * edit.sound; box(ink, '#4b3a72', left, rows[3], w, 40); ink.fillStyle = '#b9a3ec'; for (let k = 2; k < w; k += 5) { const tall = 8 + 16 * Math.abs(Math.sin(k * .031) * Math.sin(k * .17)); ink.fillRect(left + k, rows[3] + 20 - tall / 2, 3, tall); } }
    const head = left + edit.play * unit;
    box(ink, red, head - 1, 228, 2, 208); box(ink, red, head - 6, 228, 12, 8);
  }

  const wheelTones = ['#d9534f', '#c9b04a', '#5fae5a', '#4aa8b0', '#4f6fd0', '#b05ab0', '#d9534f'];
  function drawGrade(ink, look, time) {
    ink.save(); ink.translate(912, 0);
    box(ink, '#1a1a1d', 0, 0, 624, 436); box(ink, '#29292e', 0, 0, 624, 26);
    text(ink, '자동 색보정', 12, 19, 16, ink1, 700); text(ink, look.amount < 1 ? `장면 ${look.index + 1} 맞추는 중` : `장면 ${look.index + 1} 맞춤`, 112, 19, 15, look.amount < 1 ? '#f0b060' : green);
    text(ink, `${look.index + 1} / ${cuts.length}`, 614, 18, 14, ink1, 600, 'right');
    wipe(ink, look, 10, 36, 336, 189, (time % 5) / 5);
    text(ink, '보정 후', 18, 217, 13, look.amount > .2 ? '#fff' : 'rgba(255,255,255,0)', 700); if (look.amount < .8) text(ink, '보정 전', 338, 217, 13, '#fff', 700, 'right');
    // 처리 단계: 차례로 불이 들어온다
    box(ink, '#212125', 356, 36, 258, 189);
    const spots = [[366, 52], [452, 52], [538, 52], [538, 140], [452, 140]];
    ink.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ink.strokeStyle = look.nodes > i + 1 ? green : '#4a4a52'; ink.beginPath(); const x = i === 2 ? 62 : 34; ink.moveTo(spots[i][0] + x, spots[i][1] + 20); ink.lineTo(spots[i + 1][0] + x, spots[i + 1][1] + 20); ink.stroke(); }
    ['밝기', '색온도', '피부', '하늘', '마무리'].forEach((name, i) => {
      const [x, y] = spots[i], on = clamp(look.nodes - i, 0, 1);
      box(ink, on >= 1 ? green : on > 0 ? amber : '#4a4a52', x - 2, y - 2, 72, 44); frame(ink, look.shot, x, y, 68, 40, look.amount * on);
      text(ink, name, x + 34, y + 58, 13, on ? ink1 : '#7d7d86', 600, 'center');
    });
    // 색바퀴 셋
    ['어두운 곳', '중간', '밝은 곳'].forEach((name, i) => {
      const x = 62 + i * 116, y = 328, { x: dx, y: dy, level } = look.wheels[i], ring = ink.createConicGradient(0, x, y);
      wheelTones.forEach((tone, k) => ring.addColorStop(k / 6, tone));
      text(ink, name, x, 258, 14, '#c9c9ce', 600, 'center');
      ink.strokeStyle = ring; ink.lineWidth = 8; ink.beginPath(); ink.arc(x, y, 46, 0, 7); ink.stroke();
      ink.strokeStyle = '#3a3a41'; ink.lineWidth = 1; ink.beginPath(); ink.moveTo(x - 40, y); ink.lineTo(x + 40, y); ink.moveTo(x, y - 40); ink.lineTo(x, y + 40); ink.stroke();
      ink.fillStyle = '#fff'; ink.beginPath(); ink.arc(x + dx * 40, y + dy * 40, 6, 0, 7); ink.fill();
      bar(ink, x - 46, 398, 92, 7, level, '#c9c9ce'); text(ink, (level - .5).toFixed(2), x, 424, 13, ink2, 600, 'center');
    });
    // 곡선과 파형
    box(ink, '#212125', 372, 240, 116, 186); ink.strokeStyle = '#3a3a41'; ink.lineWidth = 1;
    for (let k = 1; k < 4; k++) { ink.beginPath(); ink.moveTo(372 + k * 29, 240); ink.lineTo(372 + k * 29, 426); ink.moveTo(372, 240 + k * 46); ink.lineTo(488, 240 + k * 46); ink.stroke(); }
    ink.strokeStyle = '#fff'; ink.lineWidth = 2.5; ink.beginPath(); ink.moveTo(376, 422); ink.bezierCurveTo(376 + 36 + 40 * look.curve, 422 - 60 + 150 * look.curve, 484 - 36 - 40 * look.curve, 244 + 60 - 150 * look.curve, 484, 244); ink.stroke();
    box(ink, '#0c0f11', 496, 240, 118, 186);
    const roll = dice(100 + look.index * 13), spread = .30 + .52 * look.amount;
    ['rgba(255,100,90,.62)', 'rgba(100,235,130,.62)', 'rgba(105,160,255,.62)'].forEach((tone, k) => {
      ink.fillStyle = tone;
      for (let i = 0; i < 150; i++) { const u = roll(), v = roll(), lift = .5 + (Math.sin(u * 5 + k * (1.4 - look.amount) + look.index) * .5 * v) * spread * 1.1 + (v - .5) * spread * .4; ink.fillRect(498 + (k + u * .92) * 38, 240 + 186 * (1 - clamp(lift, .04, .96)), 2, 2); }
    });
    ink.restore();
  }
  const drawWork = (edit, look, time) => { box(work.ink, '#050607', 0, 0, work.w, work.h); drawEdit(work.ink, edit); drawGrade(work.ink, look, time); };
  // 드론 중계가 들어오면 100인치와 방송용 모니터가 그 화면으로 바뀐다
  const receive = (ink, i, w, h) => {
    if (!relay?.paint(ink, i, 0, 0, w, h)) return false;
    box(ink, 'rgba(8,20,44,.85)', 0, h * .86, w, h * .14); box(ink, '#d3382f', 0, h * .86, w * .20, h * .14);
    text(ink, '속보 훈련', w * .10, h * .945, h * .058, '#fff', 800, 'center'); text(ink, `드론 ${i + 1} 수신 중 · ${relay.name}`, w * .225, h * .945, h * .056, '#fff', 700);
    return true;
  };
  function drawWall({ ink, w, h }, edit) { if (receive(ink, relay?.state.lead ?? 0, w, h)) return; frame(ink, edit.shot, 0, 0, w, h, 1, slideAt(edit.play)); caption(ink, edit, w, h); }
  function drawCheck(edit) {
    const { ink, w, h } = check;
    if (receive(ink, ((relay?.state.lead ?? 0) + 1) % 3, w, h)) return;
    frame(ink, edit.shot, 0, 0, w, h, 1, slideAt(edit.play)); caption(ink, edit, w, h);
    ink.strokeStyle = 'rgba(255,255,255,.55)'; ink.lineWidth = 1.5; ink.strokeRect(w * .05, h * .05, w * .9, h * .9); ink.strokeRect(w * .1, h * .1, w * .8, h * .8);
    box(ink, 'rgba(0,0,0,.6)', 10, 8, 118, 24); text(ink, stamp(edit.play), 18, 25, 15);
  }
  function drawAir(look, time) {
    const { ink, w, h } = air;
    wipe(ink, look, 0, 0, w, h, (time % 5) / 5);
    box(ink, 'rgba(0,0,0,.6)', 0, h - 34, w, 34); text(ink, look.amount < 1 ? '색 맞추는 중' : '색 맞춤 끝', 14, h - 11, 18, look.amount < 1 ? '#ffc070' : '#8fe0b4', 700); bar(ink, 150, h - 21, w - 166, 8, look.amount, look.amount < 1 ? amber : green);
  }

  let beat = -1, drawn = null, relay = null;
  const draw = (turn, time) => {
    const edit = editState(time), look = gradeState(time);
    if (turn === 0) { drawWork(edit, look, time); work.map.needsUpdate = true; }
    else if (turn === 1) { drawWall(wall, edit); wall.map.needsUpdate = true; }
    else if (turn === 2) { drawCheck(edit); check.map.needsUpdate = true; }
    else { drawAir(look, time); air.map.needsUpdate = true; }
  };
  return {
    maps: { work: work.map, check: check.map, air: air.map, wall: wall.map },
    // index는 들여다보는 방(없으면 -1). 방마다 다른 대목을 편집하고 있다.
    update(time, index, still, feed = null) {
      relay = feed;
      if (!asked) {
        asked = true;
        const picture = new Image();
        picture.onload = () => { sheet = picture; drawn = null; };
        picture.onerror = () => console.warn('편집실 취재 영상을 불러오지 못해 기본 그림을 보여줍니다.');
        picture.src = new URL(footage('suite'), import.meta.url).href;
      }
      if (index < 0) return;
      // 한 번에 한 장씩 돌아가며 그린다: 큰 화면 둘은 1초에 8번쯤, 작은 화면 둘은 4번쯤
      const now = still ? 34 + index * 7 : time + index * 13.7, key = `${index}${still}${Boolean(sheet)}${still && relay ? `${relay.state.phase}${relay.state.lead}` : ''}`;
      if (key !== drawn) { drawn = key; for (let turn = 0; turn < 4; turn++) draw(turn, now); return; }
      const next = Math.floor(time * 24);
      if (still || next === beat) return;
      beat = next;
      draw([0, 1, 2, 0, 1, 3][next % 6], now);
    }
  };
}
