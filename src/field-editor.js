import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { editPose } from './crew-pose.js?v=shots';
import { cuts } from './field-edit-plan.js?v=shots';
import { createDesk } from './edit-desk.js?v=shots';
import { extend } from './extend.js';

// 취재차량 안의 영상편집기자. 차례는 field-edit-plan.js, 모형은 scripts/blender/field_editor.py와 vehicles.py(옆문)다.
// 편집 화면은 이 지도에서 찍어 둔 그림(building-footage.webp, relay-footage.webp)으로 꾸민 연출이다.
const hinge = [-.35, .93, -.37], swing = 2.18;                               // vehicles.py의 AWNING과 같다
/** 자리는 차 기준이다. yaw는 바라보는 쪽 */
export const seat = { x: -.16, y: -.012, z: -.17, yaw: Math.PI };
export const spots = [{ x: -.72, z: -.86, yaw: .95 }, { x: -.66, z: .07, yaw: Math.PI / 2 }, { x: -.92, z: .60, yaw: 2.45 }];
const outside = { x: -.95, z: -.30, yaw: Math.PI / 2 };         // 차를 마주 보고 선다. 카메라가 차에 가리지 않는다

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
  const desk = createDesk(cuts, '취재차량에서');
  // 벽 화면은 편집 화면을, 결과 화면과 노트북은 결과를 보여준다
  const screen = (w, h, part, at, yaw, tilt = 0) => { const mesh = desk.screen(w, h, part); mesh.position.set(...at); mesh.rotation.set(tilt, yaw, 0, 'YXZ'); cabin.add(mesh); };
  screen(.448, .252, [0, 0, 640, 360], [.3140, .690, -.485], -Math.PI / 2);
  screen(.246, .1384, [640, 0, 384, 216], [.0733, .640, -.6762], -.62);
  screen(.158, .0889, [640, 0, 384, 216], [-.16, .5185, -.4262], 0, -.30);

  let asked = false, ready = false, failed = false, since = null, still = false;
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

  const spot = new THREE.Vector3(), flat = place => spot.set(place.x, 0, place.z).applyMatrix4(van.matrix);
  return extend(extend(editor, desk), {
    card, cabin, awning,
    get settled() { return failed || ready && Boolean(desk.relay?.ready); },
    /** 접시에서 전광판으로 가는 빛줄기의 세기와 떠나는 자리(차 기준을 섬 기준으로) */
    get beam() { return still ? 0 : desk.edit.beam; },
    beamFrom: at => { van.updateMatrix(); return at.set(0, 1.5, -.18).applyMatrix4(van.matrix); },
    // 열린 옆문 밖에서 손과 편집 화면을 함께 본다
    view(narrow, from, to) {
      van.updateMatrix();
      from.set(narrow ? -1.45 : -1.02, narrow ? .90 : .84, narrow ? -.62 : -.60).applyMatrix4(van.matrix);
      to.set(.05, narrow ? .36 : .50, -.36).applyMatrix4(van.matrix);
    },
    // 이 사람을 눌러 직접 걷기 시작할 때 차 밖으로 내린다
    stepOut() {
      van.updateMatrix();
      const at = flat(outside);
      person.position.set(at.x, .057, at.z); person.rotation.set(0, van.rotation.y + outside.yaw, 0); person.visible = true;
    },
    get usable() { return !failed; },
    sit() { desk.sit(); since = null; },
    rise() { if (desk.seated) since = null; desk.rise(); },
    /** 취재팀이 카드를 건넸다 */
    receive() { if (!editor.held) since = 0; },
    // shape: 옆에 와 있는 취재팀의 모습(visitShape), open: 옆문
    update({ open, shape, dt, time, steady, driven, night, passed, trips }) {
      if (open > 0 || steady || editor.held) { load(); desk.relay?.load(); desk.relay?.loadStills(); }
      const wide = ready && !driven ? open : 0;
      awning.rotation.z = -swing * wide;
      cabin.visible = wide > 0;
      still = steady;
      if (!desk.seated) since = editor.held ? null : steady ? 12 : since === null ? null : since + dt;
      const edit = desk.follow({ since, passed, steady, ready, trips }), { seated } = desk;
      if (!seated && edit.step < 0) since = null;
      lamp.value = (.16 + .62 * night) * wide; lit.value = (.24 + .36 * night) * wide;
      if (cabin.visible) desk.refresh();
      if (editor.held) card.visible = false;
      if (editor.held && !seated) return;
      person.visible = seated || wide > .02;
      if (!person.visible) return;
      van.updateMatrix();
      person.position.set(seat.x, seat.y, seat.z).applyMatrix4(van.matrix);
      person.quaternion.copy(van.quaternion); person.rotateY(seat.yaw);
      const { take = 0, point = 0, confer = 0 } = shape ?? {}, work = steady ? 0 : time;
      editor.pose(null, editPose({ take, point, press: edit.press, time: work }));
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
}
