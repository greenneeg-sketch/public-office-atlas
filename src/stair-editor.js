import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { stairPose } from './crew-pose.js?v=shots';
import { stairBreath, stairCuts, stairSince, stairTalks } from './field-edit-plan.js?v=shots';
import { createDesk } from './edit-desk.js?v=shots';
import { extend } from './extend.js';

// 국회 계단에 앉아 노트북으로 마감하는 영상편집기자. 차례는 field-edit-plan.js, 소품은 scripts/blender/stair_editor.py다.
// spot은 계단에 앉는 자리(섬 기준 x·z와 바라보는 쪽 yaw), tread는 앉는 단의 높이다.
const size = .92, hip = .435, tread = .184, ground = .057, back = -.035;   // back: 방석과 소품이 놓이는 줄
const lidTilt = -.32, hinge = [.0035, -.062];                                // stair_editor.py의 노트북과 같다
const lap = { y: .497, z: .166, tilt: -.05 };                                // 앉은 사람 기준의 노트북 자리
export function createStairEditor(stage, spot, makeReporter) {
  const lamp = { value: 0 }, glow = { value: new THREE.Vector4() };          // glow: 화면 빛이 나오는 자리와 세기
  const editor = makeReporter({ role: 'speaker', wear: ['body-puffer', 'badge-puffer', 'head-b', 'hair-comma', 'sneaker'], jacket: 0xb58a3c, shirt: 0x34404a, pants: 0x3a4350, skin: 0xd9a283, hair: 0x2a2320, stature: 1, lamp, glow });
  const { person, head } = editor;
  person.name = 'stair-video-editor'; person.visible = false;
  const laptop = new THREE.Group(), beside = new THREE.Group(), cup = new THREE.Group(), root = new THREE.Group();
  laptop.name = 'stair-laptop'; root.name = 'stair-desk'; root.visible = false;
  root.position.set(spot.x, 0, spot.z); root.rotation.y = spot.yaw;
  beside.position.set(0, tread, back); beside.scale.setScalar(size);
  cup.position.set(.150, tread + .09 + .036 * size, -.175); cup.scale.setScalar(size);
  root.add(beside, cup, laptop); stage.add(root, person);
  const desk = createDesk(stairCuts, '국회 계단에서');
  const screen = desk.screen(.184, .1035, [0, 0, 640, 360]);
  screen.position.set(0, hinge[0] + .064 * Math.cos(lidTilt), hinge[1] + .064 * Math.sin(lidTilt) + .0014); screen.rotation.x = lidTilt;
  laptop.add(screen); laptop.scale.setScalar(size);

  let asked = false, ready = false, failed = false, waited = 0, still = false, talk = null, slide = 0;
  const load = () => {
    if (asked) return;
    asked = true;
    loadFigure('stair-editor.glb').then(parts => {
      wearFigure(laptop, parts.get('laptop')); wearFigure(beside, parts.get('beside')); wearFigure(cup, parts.get('cup'));
      const phones = new THREE.Group(); phones.position.y = .05; wearFigure(phones, parts.get('neckset')); person.add(phones);
      ready = true;
    }).catch(error => { failed = true; console.warn('국회 계단의 편집기자를 불러오지 못했습니다.', error); });
  };
  // 노트북은 앉으면 무릎에, 일어나면 방석 위에 있다
  const rest = held => {
    if (held) { laptop.position.set(0, tread + .018 * size + .004, back); laptop.rotation.set(0, 0, 0); }
    else { laptop.position.set(0, tread + .045 + (lap.y - hip) * size, lap.z * size); laptop.rotation.set(lap.tilt, Math.PI, 0, 'YXZ'); }
  };
  const place = (at, x, y, z) => { root.updateMatrix(); return at.set(x, y, z).applyMatrix4(root.matrix); };
  const light = new THREE.Vector3();
  rest(false);
  return extend(extend(editor, desk), {
    root,
    get settled() { return failed || ready && Boolean(desk.relay?.ready); },
    get usable() { return ready; },
    get beam() { return still ? 0 : desk.edit.beam; },
    beamFrom: at => place(at, 0, .75, .16),
    /** 지금 할 말. { text, opacity } 또는 null */
    get talk() { return talk; },
    /** 국회가 갈라져 열리면 앉은 쪽 계단을 따라 옆으로 간다 */
    set shift(distance) { slide = distance; root.position.set(spot.x - slide * Math.cos(spot.yaw), 0, spot.z + slide * Math.sin(spot.yaw)); },
    // 왼쪽 어깨 옆에서 손과 편집 화면, 앞마당을 함께 본다
    view(narrow, from, to, short) { place(from, narrow ? .40 : .37, narrow ? .92 : .76, narrow ? -.22 : -.10); place(to, short ? .06 : .03, short ? .215 : narrow ? .20 : .30, short ? .19 : narrow ? .24 : .22); },
    /** 앉을 수 있는 자리에 서 있는가 */
    beside({ x, y, z }) { const at = place(light, 0, 0, .35); return ready && Math.abs(y - ground) < .3 && Math.hypot(x - at.x, z - at.z) < .7; },
    // 계단을 마주 보고 선다. 카메라가 앞마당 쪽에 와서 깃발과 처마에 가리지 않는다
    stepOut() { place(person.position, 0, ground, .62); person.rotation.set(0, spot.yaw + Math.PI, 0); person.visible = true; },
    // now: 취재차량의 하루(vanDay)와 같은 시계
    update({ now, trips, dt, passed, time, steady, night }) {
      waited += passed || dt;
      if (waited > 12 || steady || editor.held) { load(); desk.relay?.load(); desk.relay?.loadStills(); }
      still = steady; talk = null;
      root.visible = ready;
      const away = editor.held && !desk.seated, edit = desk.follow({ since: editor.held ? null : steady ? 12 : stairSince(now), passed, steady, ready, trips });
      lamp.value = 0;
      if (!ready) { if (!editor.held) person.visible = false; glow.value.w = 0; return; }
      desk.refresh(); rest(away);
      if (away) { glow.value.w = 0; return; }
      person.visible = true;
      place(person.position, 0, tread + .045 - hip * size, 0); person.rotation.set(0, spot.yaw, 0);
      // 화면은 얼굴을 비춘다. 낮에는 거의 보이지 않는다
      place(light, 0, laptop.position.y + .06, laptop.position.z + .05); stage.localToWorld(light);
      glow.value.set(light.x, light.y, light.z, .06 + 1.15 * night);
      const work = steady ? 0 : time, breath = steady || desk.seated ? 0 : stairBreath(now), airing = !desk.seated && edit.air !== null ? Math.min(1, edit.air / .8) : 0;
      editor.pose(null, stairPose({ breath, press: edit.press, time: work }));
      // 붙이는 동안 화면을 보다가 가끔 앞마당을 살피고, 방송이 나가면 전광판 쪽을 본다
      const glance = Math.max(0, Math.sin(work * .31) - .82) / .18 * (1 - breath) * (1 - airing) * (desk.seated ? 0 : 1);
      head.rotation.set(.40 - .30 * glance - .22 * breath - .52 * airing + .02 * Math.sin(work * 1.2), .55 * glance * Math.sign(Math.sin(work * .155)) - .62 * airing + .06 * Math.sin(work * .9) * (1 - airing), 0);
      if (steady || editor.held) return;
      const said = stairTalks.find(([from, to]) => now > from && now < to);
      if (said) talk = { text: said[2], opacity: Math.min(1, (now - said[0]) / .25, (said[1] - now) / .25) };
    }
  });
}
