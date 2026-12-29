import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { editPose } from './crew-pose.js?v=field';
import { cutAt, fieldEdit, least, playerEdit, shots, togglePick } from './field-edit-plan.js';
import { box, font } from './screen-paint.js';
import { extend } from './extend.js';

// 취재차량 안의 영상편집기자. 차례는 field-edit-plan.js, 모형은 scripts/blender/field_editor.py와 vehicles.py(옆문)다.
// 편집 화면은 이 지도에서 찍어 둔 그림(relay-footage.webp)으로 꾸민 연출이다.
const hinge = [-.35, .93, -.37], swing = 2.18;                               // vehicles.py의 AWNING과 같다
/** 자리는 차 기준이다. yaw는 바라보는 쪽 */
export const seat = { x: -.16, y: -.012, z: -.17, yaw: Math.PI };
export const spots = [{ x: -.72, z: -.86, yaw: .95 }, { x: -.66, z: .07, yaw: Math.PI / 2 }, { x: -.92, z: .60, yaw: 2.45 }];
const outside = { x: -.95, z: -.30, yaw: Math.PI / 2 };         // 차를 마주 보고 선다. 카메라가 차에 가리지 않는다
const titles = { 0: '국회 앞 현장 취재', 2: '이 시각 대법원 앞' };

// 그늘진 차 안과 옆문 안쪽을 등 빛으로 밝힌다. 조명 수는 늘리지 않는다
const lit = { value: 0 };
export const strip = new THREE.MeshBasicMaterial({ color: 0xffefcb, toneMapped: false });
export function bay(material) {
  material.emissive.set(0xffffff);
  material.onBeforeCompile = shader => {
    shader.uniforms.bay = lit;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bay;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(1., .95, .86) * bay;');
  };
  material.customProgramCacheKey = () => 'edit-bay';
  return material;
}

export function createFieldEditor(stage, van, makeReporter) {
  const lamp = { value: 0 };                                                 // 차 안의 등과 화면 빛. 이 사람만 밝힌다
  const editor = makeReporter({ role: 'speaker', wear: ['body-puffer', 'badge-puffer', 'bag', 'head-w', 'hair-tail', 'glasses', 'sneaker'], jacket: 0x2d5f8a, shirt: 0xe8e2d3, pants: 0x2b3138, skin: 0xe2ad90, hair: 0x2e2522, stature: 1, lamp });
  const { person, head, hands } = editor;
  person.name = 'field-video-editor'; person.visible = false;
  stage.add(person);
  const cabin = new THREE.Group(), awning = new THREE.Group(), card = new THREE.Group();
  cabin.name = 'van-edit-bay'; awning.name = 'van-awning'; cabin.visible = card.visible = false;
  awning.position.set(...hinge); van.add(cabin, awning);
  // 한 장의 그림을 벽 화면(왼쪽)과 결과 화면·노트북(오른쪽)이 나눠 쓴다
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 360;
  const ink = canvas.getContext('2d'), sheet = new THREE.CanvasTexture(canvas); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  const glass = new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false });
  const screen = (w, h, [u, v, uw, vh], at, yaw, tilt = 0) => {
    const shape = new THREE.PlaneGeometry(w, h), { uv } = shape.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * uw) / 1024, 1 - (v + (1 - uv.getY(i)) * vh) / 360);
    const mesh = new THREE.Mesh(shape, glass);
    mesh.position.set(...at); mesh.rotation.set(tilt, yaw, 0, 'YXZ'); cabin.add(mesh);
  };
  screen(.448, .252, [0, 0, 640, 360], [.3140, .690, -.485], -Math.PI / 2);
  screen(.246, .1384, [640, 0, 384, 216], [.0733, .640, -.6762], -.62);
  screen(.158, .0889, [640, 0, 384, 216], [-.16, .5185, -.4262], 0, -.30);

  let seated = false, asked = false, ready = false, failed = false, drawn = '', since = null, shown = null, picks = [], sent = null, preview = 0;
  const load = () => {
    if (asked) return;
    asked = true;
    loadFigure('field-editor.glb').then(parts => {
      const inside = Object.fromEntries(parts.get('cabin').map(({ look, material }) => [look, look === 'lamp' ? strip : bay(material.clone())]));
      wearFigure(cabin, parts.get('cabin'), inside); wearFigure(card, parts.get('card'));
      const phones = new THREE.Group(); phones.position.y = .05; wearFigure(phones, parts.get('neckset')); person.add(phones);
      ready = true;
    }).catch(error => { failed = true; console.warn('현장 편집석을 불러오지 못했습니다.', error); });
  };

  const text = (words, x, y, size, tone = '#e8edf0', weight = 700) => { ink.font = `${weight} ${size}px ${font}`; ink.fillStyle = tone; ink.fillText(words, x, y); };
  const frame = (cut, x, y, w, h, slide = .5) => { if (!field.relay?.tile(ink, cut.view, cut.site, x, y, w, h, slide)) { box(ink, '#22405f', x, y, w, h); } };
  // 편집 화면: 위에 결과, 아래에 시간줄. 컷이 하나씩 붙는다
  function draw(edit) {
    const { step, name, placed, title, play, done, air, line, total, picks: chosen } = edit, cut = cutAt(play, line), waiting = step < 0;
    const slide = cut ? (play - cut.start) / cut.long : 0;
    box(ink, '#171b1f', 0, 0, 1024, 360); box(ink, '#252b31', 0, 0, 640, 40);
    ink.textAlign = 'left'; text('현장 편집', 14, 29, 24); text(name, 140, 29, 24, air !== null || step === 4 ? '#ff7b6e' : waiting ? '#a7b1b8' : '#8ec2ff');
    if (!waiting) { box(ink, '#3a424a', 440, 16, 186, 10); box(ink, step > 3 ? '#e0453a' : '#57a0ff', 440, 16, 186 * done, 10); }
    // 촬영본. 직접 고를 때는 여섯 컷에 고른 차례를 적는다
    if (chosen) shots.forEach((shot, i) => {
      const x = 12 + (i % 3) * 80, y = 62 + Math.floor(i / 3) * 62, order = chosen.indexOf(i);
      frame(shot, x, y, 74, 44);
      if (order < 0) return;
      ink.strokeStyle = '#ffd24a'; ink.lineWidth = 4; ink.strokeRect(x + 2, y + 2, 70, 40);
      box(ink, '#ffd24a', x, y, 22, 24); text(String(order + 1), x + 5, y + 19, 20, '#221a02');
    });
    else line.forEach((c, i) => {
      const x = 14 + (i % 2) * 118, y = 52 + Math.floor(i / 2) * 72;
      if (waiting) { ink.strokeStyle = '#3d464e'; ink.lineWidth = 2; ink.strokeRect(x, y, 110, 62); return; }
      if (step === 0 && done * 4 < i) { box(ink, '#20262b', x, y, 110, 62); return; }
      frame(c, x, y, 110, 62);
      if (step === 1 && done * 4 > i) { ink.strokeStyle = '#ffd24a'; ink.lineWidth = 5; ink.strokeRect(x + 2, y + 2, 106, 58); }
    });
    if (waiting || !cut) text(waiting ? '촬영본을 기다립니다' : '첫 컷을 골라 주세요', 284, 128, 24, '#a7b1b8'); else frame(cut, 256, 52, 370, 134, slide);
    // 시간줄
    const left = 14, wide = 612, long = chosen ? 12 : total, unit = wide / long;
    box(ink, '#101316', 0, 200, 640, 160);
    for (let s = 0; s <= long; s++) box(ink, '#5b666f', left + s * unit, 204, 2, 8);
    box(ink, '#1d2227', left, 216, wide, 30); box(ink, '#1d2227', left, 252, wide, 58); box(ink, '#1d2227', left, 316, wide, 34);
    if (title) { box(ink, '#e0a040', left + .3 * unit, 218, (total - (chosen ? .6 : 3.6)) * unit * title, 26); if (title === 1) text(titles[line[0].site], left + .3 * unit + 10, 238, 19, '#2a1c05'); }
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
      if (title === 1) { box(ink, 'rgba(8,20,44,.85)', 664, 166, 264, 36); box(ink, '#d3382f', 664, 166, 8, 36); text(titles[cut.site], 682, 192, 25, '#fff'); }
      if (step >= 4) { box(ink, '#d3202c', 916, 12, 96, 36); text(step === 4 ? '송출' : '방송', 940, 39, 26, '#fff'); }
    }
    sheet.needsUpdate = true;
  }

  const spot = new THREE.Vector3(), flat = place => spot.set(place.x, 0, place.z).applyMatrix4(van.matrix);
  const field = extend(editor, {
    card, cabin, awning, relay: null, edit: fieldEdit(null), speech: null,
    get settled() { return failed || ready && Boolean(this.relay?.ready); },
    get air() { return this.edit.air; },
    get beam() { return shown?.steady ? 0 : this.edit.beam; },
    /** 전광판에 낼 화면. 그릴 그림이 없으면 false */
    paint(pen, x, y, w, h) { const cut = cutAt(this.edit.play, this.edit.line); return Boolean(this.relay?.tile(pen, cut.view, cut.site, x, y, w, h, .5)); },
    get cutIndex() { return this.edit.line.indexOf(cutAt(this.edit.play, this.edit.line)); },
    get title() { return titles[cutAt(this.edit.play, this.edit.line).site]; },
    // 이 사람을 눌러 직접 걷기 시작할 때 차 밖으로 내린다
    stepOut() {
      van.updateMatrix();
      const at = flat(outside);
      person.position.set(at.x, .057, at.z); person.rotation.set(0, van.rotation.y + outside.yaw, 0); person.visible = true;
    },
    get seated() { return seated; },
    get usable() { return !failed; },
    /** 직접 움직이다가 편집석에 앉는다. 컷을 고르고(pick) 보내면(send) 고른 차례대로 방송한다 */
    sit() { seated = true; since = sent = null; preview = 0; },
    rise() { if (seated) since = sent = null; seated = false; },
    get picks() { return picks; },
    get sending() { return sent !== null; },
    pick(i) { if (sent === null) { picks = togglePick(picks, i); preview = 0; } },
    send() { if (!seated || sent !== null || picks.length < least) return false; sent = 0; return true; },
    /** 취재팀이 카드를 건넸다 */
    receive() { if (!editor.held) since = 0; },
    // shape: 옆에 와 있는 취재팀의 모습(visitShape), open: 옆문
    update({ open, shape, dt, time, steady, driven, night, passed }) {
      if (open > 0 || steady || editor.held) { load(); this.relay?.load(); }
      const wide = ready && !driven ? open : 0;
      awning.rotation.z = -swing * wide;
      cabin.visible = wide > 0;
      shown = { steady };
      if (seated) {
        preview += passed;
        if (sent !== null) sent += ready ? passed : 0;
        this.edit = playerEdit(picks, sent, steady ? 0 : preview);
        if (this.edit.over) { sent = null; preview = 0; this.edit = playerEdit(picks, null, 0); }
      } else {
        since = steady ? 12 : since === null ? null : since + dt;
        this.edit = fieldEdit(editor.held ? null : since);
        if (this.edit.step < 0) since = null;
      }
      lamp.value = (.16 + .62 * night) * wide; lit.value = (.24 + .36 * night) * wide;
      if (cabin.visible) { const { step, play, done } = this.edit, key = `${step < 0 ? 0 : seated ? `${Math.floor(play * 8)}/${Math.floor(done * 24)}/${picks}` : Math.floor((since ?? 0) * 8)}|${step}|${Boolean(this.relay?.ready)}`; if (key !== drawn) { drawn = key; draw(this.edit); } }
      if (editor.held) card.visible = false;
      if (editor.held && !seated) return;
      person.visible = seated || wide > .02;
      if (!person.visible) return;
      van.updateMatrix();
      person.position.set(seat.x, seat.y, seat.z).applyMatrix4(van.matrix);
      person.quaternion.copy(van.quaternion); person.rotateY(seat.yaw);
      const { take = 0, point = 0, confer = 0 } = shape ?? {}, work = steady ? 0 : time;
      editor.pose(null, editPose({ take, point, press: this.edit.press, time: work }));
      const glance = Math.sin(work * .55) * (1 - Math.max(take, point));
      head.rotation.set(.20 - .12 * Math.max(take, point) + .03 * Math.sin(work * 1.3), .95 * take - .55 * point * (.55 + .45 * Math.sin(work * 1.6)) + .95 * confer * (1 - point) - .20 * glance, 0);
    },
    // 카드를 들고 있는 손에 붙인다
    hold(hand) {
      card.visible = Boolean(hand) && ready;
      if (hand && card.parent !== hand) { hand.add(card); card.position.set(0, -.062, .012); card.rotation.set(0, Math.PI / 2, 0); }
    },
    hands
  });
  return field;
}
