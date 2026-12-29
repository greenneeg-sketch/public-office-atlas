import * as THREE from 'three';
import { cutAt, fieldEdit, least, lineAt, playerEdit, shots, titleOf, togglePick } from './field-edit-plan.js?v=shots';
import { box, font } from './screen-paint.js';

// 현장 편집석 하나: 저절로 붙거나 직접 고른 컷의 상태와 편집 화면. 취재차량(field-editor.js)과 국회 계단(stair-editor.js)이 하나씩 갖는다.
/** lines는 저절로 붙는 차례들(차가 돌 때마다 다음 것), place는 전광판에 적을 보낸 곳 */
export function createDesk(lines, place) {
  // 한 장의 그림을 편집 화면(왼쪽)과 결과 화면(오른쪽)이 나눠 쓴다
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 360;
  const ink = canvas.getContext('2d'), sheet = new THREE.CanvasTexture(canvas); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  const glass = new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false });
  let relay = null, edit = fieldEdit(null, lines[0]), seated = false, picks = [], sent = null, preview = 0, drawn = '';

  const text = (words, x, y, size, tone = '#e8edf0', weight = 700) => { ink.font = `${weight} ${size}px ${font}`; ink.fillStyle = tone; ink.fillText(words, x, y); };
  const frame = (cut, x, y, w, h, slide = .5) => { if (!relay?.tile(ink, cut, x, y, w, h, slide)) box(ink, '#22405f', x, y, w, h); };
  // 편집 화면: 위에 결과, 아래에 시간줄. 컷이 하나씩 붙는다
  function draw(edit) {
    const { step, name, placed, title, play, done, air, line, total, picks: chosen } = edit, cut = cutAt(play, line), waiting = step < 0;
    const slide = cut ? (play - cut.start) / cut.long : 0;
    box(ink, '#171b1f', 0, 0, 1024, 360); box(ink, '#252b31', 0, 0, 640, 40);
    ink.textAlign = 'left'; text('현장 편집', 14, 29, 24); text(name, 140, 29, 24, air !== null || step === 4 ? '#ff7b6e' : waiting ? '#a7b1b8' : '#8ec2ff');
    if (!waiting) { box(ink, '#3a424a', 440, 16, 186, 10); box(ink, step > 3 ? '#e0453a' : '#57a0ff', 440, 16, 186 * done, 10); }
    // 촬영본. 직접 고를 때는 모든 컷을 갈래마다 한 줄로 놓고 고른 차례를 적는다
    if (chosen) shots.forEach((shot, i) => {
      const x = 12 + (i % 6) * 40, y = 50 + Math.floor(i / 6) * 28, order = chosen.indexOf(i);
      frame(shot, x, y, 38, 26);
      if (order < 0) return;
      ink.strokeStyle = '#ffd24a'; ink.lineWidth = 3; ink.strokeRect(x + 1.5, y + 1.5, 35, 23);
      box(ink, '#ffd24a', x, y, 17, 19); text(String(order + 1), x + 4, y + 15, 16, '#221a02');
    });
    else line.forEach((c, i) => {
      const x = 14 + (i % 2) * 118, y = 52 + Math.floor(i / 2) * 72;
      if (waiting) { ink.strokeStyle = '#3d464e'; ink.lineWidth = 2; ink.strokeRect(x, y, 110, 62); return; }
      if (step === 0 && done * line.length < i) { box(ink, '#20262b', x, y, 110, 62); return; }
      frame(c, x, y, 110, 62);
      if (step === 1 && done * line.length > i) { ink.strokeStyle = '#ffd24a'; ink.lineWidth = 5; ink.strokeRect(x + 2, y + 2, 106, 58); }
    });
    if (waiting || !cut) text(waiting ? '촬영본을 기다립니다' : '첫 컷을 골라 주세요', 284, 128, 24, '#a7b1b8'); else frame(cut, 256, 52, 370, 134, slide);
    // 시간줄
    const left = 14, wide = 612, long = chosen ? 15 : total, unit = wide / long;
    box(ink, '#101316', 0, 200, 640, 160);
    for (let s = 0; s <= long; s++) box(ink, '#5b666f', left + s * unit, 204, 2, 8);
    box(ink, '#1d2227', left, 216, wide, 30); box(ink, '#1d2227', left, 252, wide, 58); box(ink, '#1d2227', left, 316, wide, 34);
    if (title) { box(ink, '#e0a040', left + .3 * unit, 218, (total - (chosen ? .6 : 3.6)) * unit * title, 26); if (title === 1) text(titleOf(line[0]), left + .3 * unit + 10, 238, 19, '#2a1c05'); }
    line.forEach((c, i) => {
      const come = Math.max(0, Math.min(1, (placed - i) * 2.5));
      if (!come) return;
      const x = left + c.start * unit, w = c.long * unit - 4;
      ink.globalAlpha = .3 + .7 * come; box(ink, '#3a6da8', x, 252 - 14 * (1 - come), w, 58); frame(c, x + 3, 262 - 14 * (1 - come), Math.min(w - 6, 84), 45); ink.globalAlpha = 1;
      if (come === 1) { box(ink, '#23503d', x, 316, w, 34); ink.fillStyle = '#8fe0b4'; for (let k = 4; k < w - 4; k += 6) { const tall = 6 + 22 * Math.abs(Math.sin(k * .21 + i * 2) * Math.sin(k * .05 + i)); ink.fillRect(x + k, 333 - tall / 2, 3, tall); } }
    });
    if (cut && !waiting) box(ink, '#ff5a4a', left + play * unit - 2, 202, 4, 156);
    // 결과 화면
    if (waiting || !cut) { box(ink, '#1c3c5c', 640, 0, 384, 216); ink.textAlign = 'center'; text(waiting ? '촬영본 대기' : '컷 고르기', 832, 120, 42, '#b9d4ec'); ink.textAlign = 'left'; }
    else {
      frame(cut, 640, 0, 384, 216, slide);
      if (title === 1) { box(ink, 'rgba(8,20,44,.85)', 664, 166, 264, 36); box(ink, '#d3382f', 664, 166, 8, 36); text(titleOf(cut), 682, 192, 25, '#fff'); }
      if (step >= 4) { box(ink, '#d3202c', 916, 12, 96, 36); text(step === 4 ? '송출' : '방송', 940, 39, 26, '#fff'); }
    }
    sheet.needsUpdate = true;
  }

  const now = () => cutAt(edit.play, edit.line);
  return {
    place,
    get relay() { return relay; }, set relay(value) { relay = value; },
    get edit() { return edit; },
    get air() { return edit.air; },
    /** 전광판에 낼 화면. 그릴 그림이 없으면 false */
    paint: (pen, x, y, w, h) => Boolean(relay?.tile(pen, now(), x, y, w, h, .5)),
    get cutIndex() { return edit.line.indexOf(now()); },
    get title() { return titleOf(now()); },
    get seated() { return seated; },
    /** 편집석에 앉는다. 컷을 고르고(pick) 보내면(send) 고른 차례대로 방송한다 */
    sit() { seated = true; sent = null; preview = 0; },
    rise() { seated = false; sent = null; },
    get picks() { return picks; },
    get sending() { return sent !== null; },
    pick(i) { if (sent === null) { picks = togglePick(picks, i); preview = 0; } },
    send() { if (!seated || sent !== null || picks.length < least) return false; sent = 0; return true; },
    screen(w, h, [u, v, uw, vh]) {
      const shape = new THREE.PlaneGeometry(w, h), { uv } = shape.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * uw) / 1024, 1 - (v + (1 - uv.getY(i)) * vh) / 360);
      return new THREE.Mesh(shape, glass);
    },
    /** since: 저절로 붙이기 시작한 뒤의 시간(null이면 기다린다), passed: 직접 편집할 때 흐르는 시간 */
    follow({ since, passed, steady, ready, trips = 0 }) {
      if (!seated) { edit = fieldEdit(since, lineAt(lines, trips)); return edit; }
      preview += passed;
      if (sent !== null) sent += ready ? passed : 0;
      edit = playerEdit(picks, sent, steady ? 0 : preview);
      if (edit.over) { sent = null; preview = 0; edit = playerEdit(picks, null, 0); }
      return edit;
    },
    /** 화면이 보일 때 부른다. 달라진 때만 다시 그린다 */
    refresh() {
      const { step, play, done, placed, title } = edit;
      const key = `${step}|${step < 0 ? 0 : `${Math.floor(play * 8)}/${Math.floor(done * 24)}/${Math.floor(placed * 8)}/${Math.floor(title * 8)}/${seated}${picks}`}|${Boolean(relay?.ready)}`;
      if (key !== drawn) { drawn = key; draw(edit); }
    }
  };
}
