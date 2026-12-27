import * as THREE from 'three';
import { createFireworks } from './fireworks.js';
import { countdown, isNewYearSeason, midnightStart, nearMidnight, newYearOf, show, stageAt, untilMidnight } from './new-year-show.js?v=year';

const size = .80, FLOOR = 1.04, BEAM = 2.06;          // scripts/blender/bosingak.py의 마루와 보 높이
const pull = -.889, strikeAt = 1.36, rise = 1.15;     // 당목의 자리, 당좌 높이, 불씨가 오르는 시간
const smoothstep = THREE.MathUtils.smoothstep;

// 타종 앞뒤로 당목이 움직이는 거리. t는 종을 친 순간부터의 초
export function swing(t) {
  if (t < -1.7 || t > 2.6) return 0;
  if (t < -.42) return -.26 * smoothstep(t, -1.7, -.55);
  if (t < 0) { const u = (t + .42) / .42; return -.26 + .38 * u * u; }
  return .12 * Math.exp(-2.2 * t) * Math.cos(t * 4.4);
}

// 실제 현판처럼 검은 바탕에 금색 한자이고, 오른쪽부터 普信閣으로 읽는다.
function plaque() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const g = canvas.getContext('2d');
  g.fillStyle = '#2b211b'; g.fillRect(0, 0, 512, 192);
  g.fillStyle = '#121212'; g.fillRect(14, 14, 484, 164);
  g.fillStyle = g.strokeStyle = '#e9b83f'; g.lineWidth = 4; g.lineJoin = 'round';
  g.font = '700 132px "Kaiti TC", "BiauKai", "STKaiti", "KaiTi", "Gungsuh", "AppleMyungjo", "Batang", "Noto Serif CJK KR", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  [...'閣信普'].forEach((letter, i) => { g.strokeText(letter, 103 + i * 153, 101); g.fillText(letter, 103 + i * 153, 101); });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// 앞마당의 보신각과 새해 행사. 섬(parent)이 움직이면 불꽃도 함께 움직인다.
export function createNewYear({ parent, loadScenery, lampGlow, ambient, ocean, x, z, yaw = 0, small, first = 26 }) {
  const hall = new THREE.Group();
  hall.name = 'bosingak';
  hall.position.set(x, 0, z); hall.rotation.y = yaw; hall.scale.setScalar(size);
  parent.add(hall);
  const bell = new THREE.Group(), log = new THREE.Group(), ringers = new THREE.Group();
  bell.position.set(0, BEAM, 0); log.position.set(pull, strikeAt, 0);
  hall.add(bell, log, ringers);
  ringers.visible = false;
  const lit = { value: 0 }, people = [], letters = plaque();
  const signLook = new THREE.MeshStandardMaterial({ map: letters, roughness: .7, emissive: 0xffffff, emissiveMap: letters, emissiveIntensity: 0 });
  // 등불이 닿는 마루 안쪽은 밤에 제 색으로 은은하게 밝힌다. 광원은 더하지 않는다.
  const lamplit = (strength, more = {}) => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, ...more });
    material.onBeforeCompile = shader => {
      shader.uniforms.lit = lit;
      shader.fragmentShader = 'uniform float lit;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .84, .60) * lit * ${strength.toFixed(2)};`);
    };
    material.customProgramCacheKey = () => `lamplit${strength}`;
    return material;
  };
  loadScenery('bosingak.glb', pieces => {
    const wear = (group, name, material = pieces[name].material) => {
      const mesh = new THREE.Mesh(pieces[name].geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    wear(hall, 'base'); wear(hall, 'roof');
    wear(hall, 'hall', lamplit(.42));
    wear(bell, 'bell', lamplit(.62, { roughness: .42, metalness: .35 }));
    wear(log, 'log', lamplit(.5));
    const robe = lamplit(.5);
    for (const [dx, side] of [[-.27, 1], [.27, 1], [-.27, -1], [.27, -1]]) {
      const person = new THREE.Group();
      person.position.set(pull + dx, FLOOR, side * .215);
      person.rotation.y = side > 0 ? Math.PI : 0;
      wear(person, 'ringer', robe);
      ringers.add(person); people.push({ person, dx });
    }
    const spots = [];
    for (const s of [-1, 1]) for (const lx of [-1.2, -.65, .65, 1.2]) spots.push([lx, s * 1.19]);
    const lanterns = new THREE.InstancedMesh(pieces.lantern.geometry, lamplit(1.5), spots.length), spot = new THREE.Object3D();
    spots.forEach(([lx, lz], i) => { spot.position.set(lx, BEAM - .06, lz); spot.scale.setScalar(1.15); spot.updateMatrix(); lanterns.setMatrixAt(i, spot.matrix); });
    hall.add(lanterns);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(.60, .225), signLook);
    sign.position.set(0, 2.265, 1.335); sign.rotation.x = .16;
    hall.add(sign);
  }, () => {
    const looks = [[3.7, .24, 3, .12, 0xc9c3b4], [3.1, .1, 2.4, .98, 0xd9d3c5], [3.9, .3, 3.2, 2.55, 0x454f54], [2.2, .7, 1.2, 3, 0x454f54]];
    const shell = looks.map(([w, h, d, y, color]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: .9 }));
      mesh.position.y = y; hall.add(mesh);
      return mesh;
    });
    for (const px of [-1.4, 1.4]) for (const pz of [-1.05, 1.05]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0xa03a2b }));
      post.position.set(px, 1.3, pz); hall.add(post); shell.push(post);
    }
    return shell;
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 5.4), lampGlow);
  glow.rotation.x = -Math.PI / 2; glow.position.y = .07;
  hall.add(glow);
  const touch = new THREE.Mesh(new THREE.BoxGeometry(3.7, 3.5, 3), new THREE.MeshBasicMaterial({ visible: false }));
  touch.position.y = 1.75;
  hall.add(touch);
  // 종소리가 퍼지는 금빛 고리
  const waves = Array.from({ length: 4 }, () => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = strikeAt; ring.visible = false; ring.raycast = () => {};
    hall.add(ring);
    return ring;
  });

  const fireworks = createFireworks(parent, { small });
  const events = [], flash = new THREE.Color(), tint = new THREE.Color(), side = new THREE.Vector3(), spot = new THREE.Vector3();
  let playing = false, waiting = false, s = 0, last = null, nextAt = first, power = 0, year = 0;
  const sky = { k: 0, altitude: -14, azimuth: .27 };   // 첫 화면에서 헌법재판소 뒤 바다 위로 해가 뜬다
  const event = (type, x_, y_, z_) => events.push({ type, at: parent.localToWorld(new THREE.Vector3(x_, y_, z_)) });
  function start(at) { playing = true; waiting = false; s = at; year = newYearOf(Date.now()); events.push({ type: 'start' }); }
  function stop(time, wait) { playing = waiting = false; sky.k = 0; nextAt = time + wait; }
  const passed = (at, before) => at > before && at <= s;

  return {
    hall, touch, events, sky, labelHeight: 3.75,
    // 자정 4분 전부터는 자리를 비워 둔다. 다른 사건이 종소리와 겹치지 않는다.
    get active() { return playing || waiting || nearMidnight(Date.now()); },
    get playing() { return playing; },
    get stage() { return playing ? { at: s, ...stageAt(s) } : null; },
    get season() { return isNewYearSeason(Date.now()); },
    // 보신각을 눌러 부른다. 이미 하고 있으면 그대로 둔다.
    call() { if (playing) return false; start(.5); return true; },
    cancel(time) { stop(time, 90); fireworks.clear(); },
    // may는 저절로 시작해도 되는 때인지, free는 지금 다른 사건이 없는지
    update(time, { may, free }, camera, steady, night) {
      const dt = THREE.MathUtils.clamp(time - (last ?? time), 0, .1), before = s;
      last = time;
      // 새해 0시에는 다른 사건이 있어도, 눌러서 부른 행사가 이어지고 있어도 정각에 첫 종을 친다
      const left = may ? untilMidnight(Date.now()) : null, lead = show.tolls[0] - midnightStart;
      if (left !== null && left <= lead && left > 0 && !(playing && s <= show.tolls[0])) { fireworks.clear(); start(show.tolls[0] - left); }
      else if (playing) s += dt;
      else {
        // 자정 4분 전부터는 저절로 시작하지 않고 정각을 기다린다
        waiting = may && (left !== null || isNewYearSeason(Date.now()) && time > nextAt && !nearMidnight(Date.now()));
        if (waiting && free && left === null) start(0);
      }
      lit.value = night; signLook.emissiveIntensity = night * .6;
      ringers.visible = playing || isNewYearSeason(Date.now());
      let blow = 0, since = 99;
      if (playing) for (const at of show.tolls) { if (Math.abs(s - at) < 3) blow += swing(s - at); if (s >= at) since = s - at; }
      log.position.x = pull + blow; log.position.y = strikeAt + blow * blow * .6;
      bell.rotation.z = since < 4 ? .022 * Math.exp(-since * 1.1) * Math.sin(since * 9) : 0;
      for (const { person, dx } of people) { person.position.x = pull + dx + blow * .55; person.rotation.z = (person.rotation.y ? 1 : -1) * blow * .55; }
      for (const [i, ring] of waves.entries()) {
        const age = since - i * .28;
        ring.visible = playing && age > 0 && age < 2.4;
        if (ring.visible) { ring.scale.setScalar(.35 + age * 3.4); ring.material.opacity = .55 * (1 - age / 2.4) ** 2 * (i ? .6 : 1); }
      }
      if (playing) {
        side.setFromMatrixColumn(camera.matrixWorld, 0).setY(0);
        side.lengthSq() > .01 ? side.normalize() : side.set(1, 0, 0);
        // 세로 화면에서는 산과 이름표 위로 더 높이, 더 크게 띄운다
        const lift = camera.aspect < .75 ? 9 : 0, grow = lift ? 1.35 : 1;
        for (const at of show.tolls) if (passed(at, before)) event('toll', x, 1.2, z);
        for (const { at, text } of countdown) if (passed(at, before)) fireworks.word(time, text, spot.set(0, 14 + lift, -5), 6 * grow, 1.05, side);
        for (const word of show.words) if (passed(word.at, before)) {
          word.lines.forEach((line, i) => fireworks.word(time, line === 'year' ? String(year) : line, spot.set(0, word.y + lift + ((word.lines.length - 1) / 2 - i) * word.tall * grow * 1.05, -5), word.tall * grow, word.life, side));
          event('burst', 0, word.y, -5);
          power = 1; flash.set(0xffcf6b);
        }
        for (const planned of show.shells) {
          if (planned.at < before || planned.at - rise > s) continue;
          const shell = lift ? { ...planned, y: planned.y + lift, reach: planned.reach * 1.2 } : planned;
          if (passed(shell.at - rise, before)) { fireworks.rocket(time, shell.x * .72, -1.2, shell, rise); event('launch', shell.x * .72, .2, -1.2); }
          if (passed(shell.at, before)) {
            fireworks.burst(time, shell, side);
            event(shell.kind === 'crackle' ? 'crackle' : 'burst', shell.x, shell.y, shell.z);
            flash.lerp(tint.set(shell.tone), power > .3 ? .5 : 1); power = Math.min(1, power + .55);
          }
        }
        Object.assign(sky, stageAt(s));
        if (s >= show.length) stop(time, 100 + Math.random() * 50);
      }
      power *= Math.exp(-3.4 * dt);
      if (power > .01 && !steady) {                     // 불꽃빛이 섬과 바다를 물들인다. 두 빛은 하늘 계산이 화면마다 다시 정한다
        ambient.color.lerp(flash, power * .5); ambient.intensity += power * .85;
        ocean.glint.lerp(flash, power * .85); ocean.seaColor.lerp(flash, power * .10);
      }
      fireworks.update(time);
    }
  };
}
