import * as THREE from 'three';
import { loadModel } from './figures.js?v=new-year';
import { doorLine, fallAngle, levels, lift, liftDoor, liftGate, nearSky, pond, rimAt, sideDoors, skyAt, studio, terraceAt, toPlan, toStage, turnDrum, usher, wallAt } from './sky-plan.js?v=lift';
import { createSkyStudio, stageDeclare, stageLight, stageUniforms } from './sky-studio.js?v=lift';

const { damp, lerp } = THREE.MathUtils;
const signature = new URL('../assets/sbs-signature.svg', import.meta.url).href;

// 본섬에서 떨어진 하늘에 떠 있는 섬과 SBS 사옥. 벽과 바닥 계산은 sky-plan.js, 모형은 scripts/blender/sky_island.py·sky_lobby.py.
export function createSkyIsland({ parent, sky, reducedMotion }) {
  const root = new THREE.Group();
  root.name = 'sky-island';
  root.position.set(skyAt.x, skyAt.y, skyAt.z);
  root.rotation.y = skyAt.yaw;
  parent.add(root);
  // 유리와 먼 빛은 하늘 색을 그대로 따른다. 조명과 거울 반사를 더하지 않아 느려지지 않는다.
  const shared = { haze: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, night: { value: 0 }, clock: { value: 0 }, toPlan: { value: new THREE.Matrix4() } };
  const material = ({ lit = false, ...settings }, kind) => {
    const made = new THREE.MeshStandardMaterial({ vertexColors: true, ...settings });
    made.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared, kind === 'stage' ? stageUniforms : {});
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toPlan; varying vec3 planAt, planTurn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nplanAt = (toPlan * modelMatrix * vec4(position, 1.0)).xyz; planTurn = mat3(toPlan) * mat3(modelMatrix) * normal;');
      const light = { glass: `
        vec3 facing = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-facing, normal), viewMatrix);
        float rim = pow(1.0 - clamp(dot(facing, normal), 0.0, 1.0), 3.0);
        vec3 seen = mirrored(bounce);
        vec3 side = abs(normalize(planTurn));
        vec2 at = vec2(side.x > side.z ? planAt.z : planAt.x, planAt.y), cell = at / vec2(.5, .515), wide = fwidth(cell);
        vec2 edge = min(fract(cell), 1.0 - fract(cell));
        float line = 1.0 - min(smoothstep(.012, .012 + wide.x * 1.4, edge.x), smoothstep(.02, .02 + wide.y * 1.4, edge.y));
        line *= 1.0 - smoothstep(.25, .7, max(wide.x, wide.y));
        vec2 room = vec2(floor(at.x / 1.5), floor(at.y / 1.545));
        float lamp = step(.42, hash(room + side.x * 7.0)) * night;
        float inner = .75 + .25 * hash(floor(cell) + 3.0);
        outgoingLight = outgoingLight * .42 * inner + seen * mix(vec3(.50, .70, .67), vec3(1.0), rim) * (.40 + .5 * rim);
        outgoingLight = mix(outgoingLight, vec3(1.0, .80, .50) * (.55 + .35 * inner), lamp * (.85 - .5 * rim));
        outgoingLight = mix(outgoingLight, vec3(.55, .62, .62) * (1.0 - .72 * night), line * .55);`,
      clear: `
        vec3 facing = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-facing, normal), viewMatrix);
        float rim = pow(1.0 - clamp(abs(dot(facing, normal)), 0.0, 1.0), 3.0);
        outgoingLight = mirrored(bounce) * vec3(.86, 1.0, .97);
        diffuseColor.a = .13 + .55 * rim;`,
      floor: `
        vec3 facing = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(dot(facing, normal), 0.0, 1.0), 2.5);
        outgoingLight = mix(outgoingLight, mix(horizon, vec3(1.0, .86, .62), night * .8) * .8, .10 + .45 * rim);`,
      stage: stageLight,
      glow: 'outgoingLight = diffuseColor.rgb * mix(.95, 1.5, night);' }[kind] ?? '';
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 haze, zenith, horizon; uniform float night, clock; varying vec3 planAt, planTurn; ${kind === 'stage' ? stageDeclare : ''}
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        vec3 mirrored(vec3 ray) {
          vec3 seen = mix(horizon, zenith, smoothstep(-.02, .55, ray.y));
          vec2 p = ray.xz / max(.12, ray.y + .1) * .9 + clock * .012;
          float cloud = smoothstep(.45, .85, drift(p) * .65 + drift(p * 2.3) * .35) * smoothstep(.0, .2, ray.y);
          seen = mix(seen, horizon * 1.18, cloud * .7);
          return mix(seen, horizon * vec3(.42, .55, .56), smoothstep(.0, -.35, ray.y));
        }`).replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>`)
        // 로비 안은 유리로 든 빛과 실내등으로 밝다
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${lit === 'studio' ? 'totalEmissiveRadiance += diffuseColor.rgb * mix(.35, .75, night);' : lit ? 'totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.20), vec3(.62, .52, .38), night);' : ''}`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, haze, .42 * smoothstep(70.0, 300.0, length(vViewPosition)));');
    };
    made.customProgramCacheKey = () => `sky-${kind}-${lit || 0}`;
    return made;
  };
  const wardrobe = lit => {
    const plain = { roughness: .82, lit }, both = { side: THREE.DoubleSide };
    const paint = material({ ...plain, roughness: .6, ...both }), glass = material({ roughness: .2, lit: false }, 'glass');
    return { stone: material(plain), paint, wood: paint, leaf: material({ ...plain, ...both }), metal: material({ roughness: .42, metalness: .25, lit }), floor: material({ roughness: .25, lit }, 'floor'),
      glass, glow: material({ ...both, lit: false }, 'glow'), clear: material({ roughness: .1, transparent: true, depthWrite: false, lit: false, ...both }, 'clear') };
  };
  const settle = (scene, looks, shade) => {
    const joints = {};
    for (const joint of [...scene.children]) {
      joints[joint.name] = joint;
      joint.traverse(mesh => {
        if (!mesh.isMesh) return;
        const look = mesh.material.name;
        mesh.material.dispose();
        mesh.material = looks[look] ?? looks.paint;
        mesh.castShadow = shade && !['clear', 'glow'].includes(look);
        mesh.receiveShadow = !['clear', 'glow', 'glass'].includes(look);
        if (look === 'clear') mesh.renderOrder = 6;
      });
      root.add(joint);
    }
    return joints;
  };

  // ---- 간판: 실제처럼 긴 두 면의 옥상과 정문 유리, 푸른 표지석에 건다
  const signs = new Image(), faces = [];
  const sheet = (w, h, draw) => {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    faces.push(() => { draw(canvas.getContext('2d'), w, h); map.needsUpdate = true; });
    return map;
  };
  const letters = (ink, x, y, width, white, symbol = true) => {
    const height = width * 73.84 / 175.59, draft = document.createElement('canvas');
    draft.width = width; draft.height = height;
    const pen = draft.getContext('2d');
    pen.drawImage(signs, 0, 0, width, height);
    if (white) { pen.globalCompositeOperation = 'source-atop'; pen.fillStyle = '#fff'; pen.fillRect(width * .45, 0, width, height); }
    if (symbol) ink.drawImage(draft, x, y); else ink.drawImage(draft, width * .46, 0, width * .54, height, x, y, width * .54, height);
  };
  const plate = (map, w, h, u, v, s, yaw, glow = true) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: glow }));
    sign.position.set(u, v, s); sign.rotation.y = yaw; sign.renderOrder = 7;
    root.add(sign);
    return sign;
  };
  const roofSign = sheet(1024, 431, ink => letters(ink, 0, 0, 1024, true)), frontSign = sheet(512, 400, ink => letters(ink, 0, 0, 948, true, false));
  plate(roofSign, 5.8, 2.44, -6.18, 35.55, -1, Math.PI / 2); plate(roofSign, 5.8, 2.44, -14.52, 35.55, -1, -Math.PI / 2);
  plate(frontSign, 1.25, .98, -2.7, 4.7, 6.62, 0);
  plate(sheet(512, 256, (ink, w, h) => { ink.fillStyle = '#0c4d96'; ink.fillRect(0, 0, w, h); letters(ink, 96, 60, 320, true); }), 2.1, 1.0, 6.7, .58, 14.67, 0);
  const wallScreen = sheet(1024, 544, (ink, w, h) => {
    const back = ink.createLinearGradient(0, 0, w, h);
    back.addColorStop(0, '#0a2f63'); back.addColorStop(.55, '#0f63ad'); back.addColorStop(1, '#0a3f7d');
    ink.fillStyle = back; ink.fillRect(0, 0, w, h);
    ink.strokeStyle = 'rgba(190,226,255,.28)'; ink.lineWidth = 3;
    for (let i = 0; i < 7; i++) { ink.beginPath(); ink.ellipse(w * .72, h * .5, 90 + i * 62, 60 + i * 46, -.35, 0, Math.PI * 2); ink.stroke(); }
    letters(ink, 70, 96, 500, true);
    ink.fillStyle = '#fff'; ink.font = '700 58px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'; ink.fillText('하늘섬 방송센터', 80, 408);
    ink.fillStyle = 'rgba(0,0,0,.34)'; ink.fillRect(0, h - 78, w, 78);
    ink.fillStyle = '#dff0ff'; ink.font = '500 32px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'; ink.fillText('공개 자료로 재구성한 모습이며 실제 내부와 다릅니다', 80, h - 28);
  });
  const menu = sheet(1024, 256, (ink, w, h) => {
    ink.fillStyle = '#2c3436'; ink.fillRect(0, 0, w, h); ink.textBaseline = 'middle';
    [['커피', '아메리카노', '카페라테', '카푸치노'], ['차', '유자차', '녹차', '대추차'], ['간식', '스콘', '샌드위치', '호두과자']].forEach(([title, ...items], i) => {
      const x = 36 + i * 341;
      ink.fillStyle = '#ffd98a'; ink.font = '700 42px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'; ink.fillText(title, x, 44);
      ink.fillStyle = '#f3efe4'; ink.font = '500 32px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'; items.forEach((item, k) => ink.fillText(item, x, 108 + k * 50));
    });
  });
  signs.addEventListener('load', () => faces.forEach(paint => paint()), { once: true });
  signs.src = signature;

  const newsroom = createSkyStudio({ sheet, plate });
  newsroom.group.visible = false;
  root.add(newsroom.group);

  // ---- 연못과 폭포, 섬 둘레의 구름
  const flow = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, drop: { value: 1 } },
    vertexShader: 'varying vec2 at; varying float far; void main() { at = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); far = length(p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 haze, horizon; uniform float clock, drop, night; varying vec2 at; varying float far;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { float down = (1.0 - at.y) * drop;
        float streak = drift(vec2(at.x * 16.0, down * .55 - clock * 2.6)) * .6 + drift(vec2(at.x * 38.0, down * 1.2 - clock * 4.2)) * .4;
        float side = smoothstep(.0, .16, at.x + (streak - .5) * .16) * smoothstep(1.0, .84, at.x + (streak - .5) * .16);
        float fade = drop > 8.0 ? smoothstep(.0, .75, at.y) : 1.0;
        vec3 water = mix(horizon * .8, vec3(1.0) * mix(1.0, .42, night), .35 + .65 * streak);
        gl_FragColor = vec4(water, side * fade * (.35 + .6 * streak));
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, .42 * smoothstep(70.0, 300.0, far)); }` });
  const pour = (angle, reach, top, long, width) => {
    const look = flow.clone();
    look.uniforms = { ...shared, drop: { value: long } };
    const shape = new THREE.PlaneGeometry(width, long, 1, 10), { position } = shape.attributes;
    for (let i = 0; i < position.count; i++) { const down = (long / 2 - position.getY(i)); position.setZ(i, Math.min(1.3, Math.sqrt(down) * .26)); position.setX(i, position.getX(i) * (1 + down * .02)); }
    const fall = new THREE.Mesh(shape, look);
    fall.position.set(Math.cos(angle) * reach, top - long / 2, 3 + Math.sin(angle) * reach);
    fall.rotation.y = Math.PI / 2 - angle; fall.renderOrder = 5;
    root.add(fall);
  };
  pour(fallAngle, rimAt(fallAngle) + .1, .06, 3.1, 1.6); pour(fallAngle, terraceAt(fallAngle) - .1, -3.12, 25, 2.2);
  const second = .72;
  pour(second, terraceAt(second) - .1, -3.12, 22, 1.7);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x6fb4bd }));
  water.rotation.x = -Math.PI / 2; water.position.set(pond.u, .03, pond.w); water.scale.set(4.1, 2.7, 1);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 8.6), water.material);
  stream.rotation.set(-Math.PI / 2, Math.PI / 2 - fallAngle, 0, 'YXZ');
  stream.position.set(Math.cos(fallAngle) * 20.6, .028, 3 + Math.sin(fallAngle) * 20.6);
  root.add(water, stream);
  const puff = document.createElement('canvas'); puff.width = puff.height = 128;
  { const ink = puff.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 6 + (i % 7) * 4, x = 64 + Math.cos(a) * r * 1.2, y = 68 + Math.sin(a) * r * .55, size = 18 + (i * 7) % 16;
      const soft = ink.createRadialGradient(x, y, 0, x, y, size); soft.addColorStop(0, 'rgba(255,255,255,.30)'); soft.addColorStop(1, 'rgba(255,255,255,0)');
      ink.fillStyle = soft; ink.fillRect(0, 0, 128, 128);
    } }
  const mist = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(puff), transparent: true, depthWrite: false, opacity: .8, fog: false });
  const clouds = Array.from({ length: 15 }, (_, i) => {
    const cloud = new THREE.Sprite(mist), size = 15 + (i * 5) % 13;
    cloud.scale.set(size, size * .58, 1); cloud.renderOrder = 4;
    cloud.userData = { turn: i * 2.4, far: 22 + (i * 7) % 16, high: -10 - (i * 3) % 7, pace: .010 + (i % 3) * .004 };
    root.add(cloud);
    return cloud;
  });

  // 멀리서도 누르기 쉬운 자리
  const touch = new THREE.Mesh(new THREE.BoxGeometry(42, 46, 34), new THREE.MeshBasicMaterial({ visible: false }));
  touch.position.set(0, 15, 1); touch.name = 'sky-touch';
  root.add(touch);

  // ---- 모형: 섬은 지도의 다른 모형을 다 받은 뒤, 로비는 처음 다가갈 때 받는다
  let set = null;
  let joints = {}, lobby = null, asked = false, ready = false;
  const inner = () => {
    if (asked) return;
    asked = true;
    loadModel('sky-studio.glb').then(scene => {
      const paint = material({ roughness: .7, lit: 'studio', side: THREE.DoubleSide }), metal = material({ roughness: .42, metalness: .2, lit: 'studio' });
      set = settle(scene, { paint, metal, stage: material({ roughness: .3, lit: 'studio' }, 'stage'), glow: material({ lit: false }, 'glow'), lamp: newsroom.lamp }, false).studio;
    }).catch(error => console.warn('하늘섬 스튜디오 모형을 불러오지 못했습니다.', error));
    loadModel('sky-lobby.glb').then(scene => {
      lobby = settle(scene, wardrobe(true), false);
      const other = lobby.door.clone();
      root.add(other);
      lobby.doors = [lobby.door, other];
      // 승강기 문 네 짝은 승강기에 붙어 다니고, 네 짝은 사람이 있는 층의 문이다
      lobby.panels = Array.from({ length: 8 }, (_, i) => { const panel = i ? lobby.panel.clone() : lobby.panel; root.add(panel); return panel; });
      plate(menu, 3.6, .9, -14.17, 1.75, 3.1, Math.PI / 2);
      plate(wallScreen, 5.3, 2.82, .66, 4.0, 2.4, -Math.PI / 2);
      faces.forEach(paint => signs.complete && paint());
    }).catch(error => { asked = false; console.warn('하늘섬 로비 모형을 불러오지 못했습니다.', error); });
  };
  const load = () => loadModel('sky-island.glb').then(scene => { joints = settle(scene, wardrobe(false), true); ready = true; })
    .catch(error => console.warn('하늘섬 모형을 불러오지 못했습니다.', error));
  setTimeout(load, 2500);

  // ---- 승강기: 부르면 오고, 타면 다음 층으로 간다
  const body = { y: skyAt.y, cabin: 0, gate: 0 };
  let ride = null;
  const here = person => { const [u, w] = toPlan(person.x, person.z); return { u, v: person.y - skyAt.y, w }; };
  const levelOf = v => levels.findIndex(level => Math.abs(level.v - v) < .6);
  const elevator = {
    get riding() { return Boolean(ride); },
    // 승강기 안에 서 있으면 다음에 갈 층
    next(person) {
      if (!nearSky(person.x, person.z) || ride) return null;
      const { u, v, w } = here(person), at = levelOf(v);
      return at >= 0 && Math.abs(u - lift.u) < .5 && Math.abs(w - lift.w) < .5 && Math.abs(body.cabin - levels[at].v) < .1 ? levels[(at + 1) % levels.length] : null;
    },
    go(person) {
      const target = elevator.next(person);
      if (!target) return false;
      ride = { from: body.cabin, to: target.v, at: 0, long: 1.6 + Math.abs(target.v - body.cabin) * .11 };
      return true;
    },
    move(person, dt) {
      body.y = person.y;
      if (nearSky(person.x, person.z)) body.gate = liftGate(body.gate, here(person), body.cabin, Boolean(ride), dt);
      if (ride) {
        // 문에서 떨어져 서고, 문이 다 닫힌 다음 떠난다
        const { u, w } = here(person);
        [person.x, person.z] = toStage(u, Math.max(w, damp(w, lift.w, 8, dt)));
        if (body.gate > 0) return true;
        ride.at = Math.min(1, ride.at + dt / ride.long);
        body.cabin = lerp(ride.from, ride.to, ride.at * ride.at * (3 - 2 * ride.at));
        person.y = body.y = skyAt.y + body.cabin;
        if (ride.at >= 1) ride = null;
        return true;
      }
      if (!nearSky(person.x, person.z)) return false;
      usher(person, dt);
      const { u, v, w } = here(person), at = levelOf(v);
      if (at < 0 || Math.hypot(u - lift.u, w - lift.w) > 5) return false;
      const gap = levels[at].v - body.cabin;                     // 기다리는 층으로 온다
      body.cabin = Math.abs(gap) > 6 ? levels[at].v - Math.sign(gap) * 6 : body.cabin + Math.sign(gap) * Math.min(Math.abs(gap), 5 * dt);
      return false;
    }
  };

  const tint = new THREE.Color(), looking = new THREE.Vector3(), sun0 = new THREE.Vector3();
  let shaded = 'home', slide = [0, 0];
  return {
    root, touch, elevator, body, studio: newsroom, labelHeight: -9,
    get ready() { return ready; },
    near: at => nearSky(at.x, at.z),
    wallAt,
    prepare: inner,
    // 하늘섬에 있는 동안에는 그림자를 만드는 빛도 하늘섬을 비춘다. 스튜디오 안에서는 그 빛이 앞쪽 조명이 된다.
    // 조명을 더하거나 빼면 지도 전체 재질을 다시 만들어 멈칫하므로 하나를 옮겨 쓴다. 빛의 자리와 세기는 매번 새로 정해진다.
    shade(sun, person) {
      const on = Boolean(person && nearSky(person.x, person.z)), { u, v, w } = on ? here(person) : {};
      const stage = on && set && v > -.5 && v < 2 && u > studio.room[0] && u < studio.room[1] && w > studio.room[2] && w < studio.room[3];
      const mode = stage ? 'stage' : on ? 'sky' : 'home', { camera } = sun.shadow;
      if (mode !== shaded) {
        shaded = mode;
        Object.assign(camera, { home: { left: -28, right: 28, top: 18, bottom: -16, near: 4, far: 80 }, sky: { left: -28, right: 28, top: 40, bottom: -24, near: 4, far: 150 },
          stage: { left: -7, right: 7, top: 7, bottom: -7, near: .05, far: 14 } }[mode]);
        camera.updateProjectionMatrix();
        if (!on) sun.target.position.set(0, 0, 0);
        sun.target.updateMatrixWorld();
      }
      if (!on) return;
      if (stage) {
        root.localToWorld(sun0.set(studio.u, .6, -1.2));
        root.localToWorld(sun.position.set(studio.u + .9, 2.5, 1.5));
        sun.color.set(0xfff3e4); sun.intensity = 2.3;
      } else {
        root.getWorldPosition(sun0);
        sun.position.normalize().multiplyScalar(74).add(sun0);
      }
      sun.target.position.copy(sun0);
      sun.target.updateMatrixWorld();
    },
    update(time, dt, camera, night, person) {
      const { top, bottom } = sky.material.uniforms;
      shared.zenith.value.copy(top.value); shared.horizon.value.copy(bottom.value);
      shared.haze.value.copy(tint.copy(bottom.value).convertLinearToSRGB());
      shared.night.value = night;
      shared.clock.value = reducedMotion.matches ? 0 : time;
      root.updateMatrixWorld();
      shared.toPlan.value.copy(root.matrixWorld).invert();
      water.material.color.copy(bottom.value).lerp(tint.set(0x1f6f80), .72).multiplyScalar(.8);
      mist.color.copy(bottom.value).lerp(tint.set(0xffffff), .75 * (1 - night) + .12);
      for (const cloud of clouds) {
        const { turn, far, high, pace } = cloud.userData, a = turn + (reducedMotion.matches ? 0 : time * pace);
        cloud.position.set(Math.cos(a) * far, high, 3 + Math.sin(a) * far);
      }
      for (const [i, [u, v, w]] of [[38, 5, 10], [-36, -4, 14], [31, 15, -24]].entries()) {
        const islet = joints[`islet${i}`];
        if (islet) { islet.position.set(u, v + (reducedMotion.matches ? 0 : Math.sin(time * .32 + i * 2) * .7), w); islet.rotation.y = i * 2 + (reducedMotion.matches ? 0 : time * .02); }
      }
      camera.getWorldPosition(looking);
      root.worldToLocal(looking);
      const close = Math.hypot(looking.x, looking.z) < 75;
      if (close) inner();
      // 스튜디오는 1층 가까이에 있을 때만 그린다
      newsroom.group.visible = Boolean(set) && close && looking.y < 6 && Math.hypot(looking.x - 3, looking.z - 3) < 24;
      if (set) set.visible = newsroom.group.visible;
      if (newsroom.group.visible) newsroom.update(time, dt, reducedMotion.matches);
      if (!lobby) return;
      for (const name of ['hall', 'cab', 'revolve']) lobby[name].visible = close;
      lobby.cab.position.set(lift.u, body.cabin, lift.w);
      const stop = levels.reduce((best, level) => Math.abs(level.v - looking.y) < Math.abs(best - looking.y) ? level.v : best, 0);
      const open = body.gate * body.gate * (3 - 2 * body.gate);
      lobby.panels.forEach((panel, i) => {
        const side = i % 2 ? 1 : -1, outer = i % 4 > 1, hall = i > 3, here = !hall || Math.abs(stop - body.cabin) < .1;
        const shutAt = outer ? .37 : .125, at = shutAt + (.52 - shutAt) * (here ? open : 0);
        panel.position.set(lift.u + side * at, hall ? stop : body.cabin, (hall ? liftDoor - .03 : liftDoor + .05) + (outer ? .012 : -.012));
        panel.visible = close;
      });
      const guest = person && nearSky(person.x, person.z) ? here(person) : null;
      if (!reducedMotion.matches || guest) lobby.revolve.rotation.y = turnDrum(lobby.revolve.rotation.y, guest, dt);
      sideDoors.forEach((at, i) => {
        const open = guest && guest.v < 1 && Math.hypot(guest.u - at, guest.w - doorLine) < 1.7 ? 1 : 0;
        slide[i] = damp(slide[i], open, 7, dt);
        lobby.doors[i].position.set(at + (i ? 1 : -1) * .9 * slide[i], 0, doorLine + .05);
        lobby.doors[i].visible = close;
      });
    }
  };
}
