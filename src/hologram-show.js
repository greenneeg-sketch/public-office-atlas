import * as THREE from 'three';
import { loadModel } from './figures.js?v=new-year';
import { crewPose, signPose } from './crew-pose.js?v=relay';
import { createFigure } from './press-figure.js?v=relay';
import { coast, hologramState, inRoom, isles, onMap, seoul, table, weatherLine } from './hologram-plan.js?v=relay';

import { checkState, interpret } from './interpret-plan.js';

// 뉴스 스튜디오의 홀로그램: 떠오르는 국회의사당, 국회 앞에서 연결된 기자, 한반도 날씨. 차례는 hologram-plan.js.
// 의사당은 지도에서 쓰는 모형 그대로다. 앵커와 기자는 지어낸 사람이다.
const font = '"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const damp = (rate, dt) => 1 - Math.exp(-rate * dt), { lerp } = THREE.MathUtils;

export function createHologramShow({ toPlan }) {
  const group = new THREE.Group(), clock = { value: 0 };
  group.name = 'hologram-show';
  // 빛으로 그린 물체. 먼저 깊이만 그려 안쪽 면이 비치지 않게 하고, 아래에서 위로 떠오르게 한다.
  const holo = (low, high, tint = 0x58c8ff, body = .30) => ({
    show: { value: 0 }, low: { value: low }, high: { value: high }, tint: { value: new THREE.Color(tint) }, body: { value: body }, dim: { value: 1 }
  });
  const rise = 'float edge = mix(low - .02, high + .02, show); if (planY > edge) discard;';
  const paint = (uniforms, only) => new THREE.ShaderMaterial({
    transparent: !only, colorWrite: !only, depthWrite: only, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...uniforms, toPlan, clock },
    vertexShader: 'uniform mat4 toPlan; varying vec3 seen; varying float planY; void main() { vec4 p = modelMatrix * vec4(position, 1.0); planY = (toPlan * p).y; p = viewMatrix * p; seen = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float show, low, high, body, dim, clock; uniform vec3 tint; varying vec3 seen; varying float planY;
      void main() { ${rise}
        vec3 n = normalize(cross(dFdx(seen), dFdy(seen)));
        float face = abs(dot(n, normalize(seen))), rim = pow(1.0 - face, 1.6);
        float beat = planY * 62.0 - clock * .55, line = mix(.80 + .20 * sin(beat * 6.28318), .80, smoothstep(.25, .7, fwidth(beat)));
        float glow = smoothstep(.07, 0.0, edge - planY) * (1.0 - smoothstep(.97, 1.0, show));
        gl_FragColor = vec4(tint * (.55 + .75 * face * abs(n.y * .5 + .6) + rim) + glow, clamp((body + .55 * rim + .25 * abs(n.y)) * line + glow, 0.0, .96) * dim * min(1.0, show * 6.0)); }` });
  function wear(target, geometry, uniforms, matrix) {
    for (const [only, order] of [[true, 8], [false, 9]]) {
      const mesh = new THREE.Mesh(geometry, paint(uniforms, only));
      mesh.renderOrder = order;
      if (matrix) mesh.applyMatrix4(matrix);
      target.add(mesh);
    }
  }

  // 국회의사당
  const hall = holo(0, 1), house = new THREE.Group();
  group.add(house);
  loadModel('assembly.glb').then(scene => {
    scene.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(scene), middle = size.getCenter(new THREE.Vector3()), wide = 1 / Math.max(size.max.x - size.min.x, size.max.z - size.min.z);
    house.userData.tall = (size.max.y - size.min.y) * wide;
    const fit = new THREE.Matrix4().makeScale(wide, wide, wide).multiply(new THREE.Matrix4().makeTranslation(-middle.x, -size.min.y, -middle.z));
    scene.traverse(mesh => { if (mesh.isMesh) wear(house, mesh.geometry, hall, fit.clone().multiply(mesh.matrixWorld)); });
  }).catch(error => console.warn('홀로그램 의사당을 불러오지 못했습니다.', error));

  // 한반도: 어림한 모양의 얇은 판과 서울의 표시
  const ground = holo(0, 1, 0x63f0d2, .62), land = new THREE.Group(), shape = new THREE.Shape(coast.map(point => new THREE.Vector2(...onMap(point))));
  const rounds = isles.map(([lon, lat, w, h]) => { const [x, y] = onMap([lon, lat]), one = new THREE.Shape(); one.absellipse(x, y, Math.max(.008, w * .104), Math.max(.008, h * .131), 0, Math.PI * 2); return one; });
  wear(land, new THREE.ExtrudeGeometry([shape, ...rounds], { depth: .05, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1, curveSegments: 10 }), ground);
  const [sx, sy] = onMap(seoul), pin = new THREE.Mesh(new THREE.SphereGeometry(.020, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }));
  pin.position.set(sx, sy, .075); land.add(pin);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, depthWrite: false, toneMapped: false }));
  ripple.position.set(sx, sy, .07); ripple.renderOrder = 10; land.add(ripple);
  land.position.set(table.u, .18, table.w); land.rotation.x = -.12;
  group.add(land);

  // 바닥의 투사 고리와 빛기둥
  const light = new THREE.MeshBasicMaterial({ color: 0x5cc4ff, transparent: true, opacity: .8, depthWrite: false, toneMapped: false });
  const ringAt = (r, at) => { const ring = new THREE.Mesh(new THREE.RingGeometry(r - .018, r, 64), light); ring.rotation.x = -Math.PI / 2; ring.position.set(...at); ring.renderOrder = 6; group.add(ring); return ring; };
  const beamPaint = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { power: { value: 0 } },
    vertexShader: 'varying float high; void main() { high = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float power; varying float high; void main() { gl_FragColor = vec4(vec3(.20, .55, .95) * pow(1.0 - high, 2.2) * .34 * power, 1.0); }' });
  const beamAt = (r, tall, at) => { const beam = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r, tall, 48, 1, true), beamPaint); beam.position.set(at[0], at[1] + tall / 2, at[2]); beam.renderOrder = 7; group.add(beam); return beam; };
  const floor = [ringAt(table.r, [table.u, .034, table.w]), ringAt(table.r - .07, [table.u, .034, table.w]), beamAt(table.r, 1.2, [table.u, .034, table.w])];
  const spot = [ringAt(.24, [0, .034, 0]), beamAt(.24, 1.05, [0, .034, 0])];

  // 앵커와, 홀로그램으로 연결된 기자
  const anchor = createFigure({ role: 'speaker', name: 'studio-anchor', wear: ['body-suit', 'tie', 'head-b', 'hair-part', 'shoe'], jacket: 0x27395c, lapel: 0x1f2d4a, pants: 0x232b3a, skin: 0xd8a688, hair: 0x2a2320 });
  const reporter = createFigure({ role: 'microphone', name: 'hologram-reporter', wear: ['body-slim', 'scarf', 'badge-slim', 'head-w', 'hair-bob', 'shoe'], jacket: 0x9d464b, lapel: 0x7c3a3e, pants: 0x252b31, skin: 0xe2ad90, hair: 0x302b29 });
  group.add(anchor.person, reporter.person);
  // 수어 통역 아바타. 손놀림은 시늉이며 실제 수어가 아니라고 안내판에 적는다.
  const signer = createFigure({ role: 'speaker', name: 'sign-avatar', wear: ['body-suit', 'tie', 'head-w', 'hair-bob', 'shoe'], jacket: 0x24303a, lapel: 0x1b252d, pants: 0x20282f, skin: 0xe6b496, hair: 0x241f1e });
  group.add(signer.person);
  const beam = holo(0, .98), signBeam = holo(0, .98, 0x7de0c8), veiled = new WeakSet(), veils = new Map([[beam, new Map()], [signBeam, new Map()]]);
  const veil = (source, beam) => {
    const known = veils.get(beam);
    if (known.has(source)) return known.get(source);
    const made = source.clone();
    Object.assign(made, { transparent: true, customProgramCacheKey: () => 'hologram-reporter' });
    made.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      Object.assign(shader.uniforms, { ...beam, toPlan, clock });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toPlan; varying float planY;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nplanY = (toPlan * modelMatrix * vec4(transformed, 1.0)).y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float show, low, high, clock; uniform vec3 tint; varying float planY;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${rise}`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float beat = planY * 62.0 - clock * .55, line = mix(.86 + .14 * sin(beat * 6.28318), .86, smoothstep(.25, .7, fwidth(beat)));
          float rim = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.0), glow = smoothstep(.07, 0.0, edge - planY) * (1.0 - smoothstep(.97, 1.0, show));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(.3, .6, .1))) * tint * 1.7, .42) * 1.12 * line + tint * (.07 + .60 * rim) + glow;
          gl_FragColor.a = min(1.0, show * 6.0) * (.84 + .16 * rim);`);
    };
    known.set(source, made);
    return made;
  };

  // 말하는 사람 위에 뜨는 자막
  const canvas = document.createElement('canvas'); canvas.width = 1100; canvas.height = 390;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const caption = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.16 * 390 / 1100).translate(0, .1 - 1.16 * 195 / 1100, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
  caption.renderOrder = 14; caption.visible = false; group.add(caption);
  let written = '';
  // more: [영어, 일본어, 확인 자료]. 옆 안내판이 보이지 않는 화면에서는 한국어 아래에 함께 적는다.
  const write = (who, words, more) => {
    const key = who + words + (more ?? '');
    if (written === key) return;
    written = key;
    const ink = canvas.getContext('2d'), { width: w } = canvas;
    ink.clearRect(0, 0, w, 390); ink.textAlign = 'center'; ink.textBaseline = 'middle';
    let size = 50;
    do ink.font = `700 ${size}px ${font}`; while (ink.measureText(words).width > w - 60 && (size -= 2) > 24);
    const wide = Math.min(w, ink.measureText(words).width + 60);
    ink.fillStyle = 'rgba(6,20,40,.88)'; ink.beginPath(); ink.roundRect((w - wide) / 2, 58, wide, 96, 22); ink.fill();
    ink.fillStyle = '#fff'; ink.fillText(words, w / 2, 108);
    ink.font = `700 32px ${font}`; const tag = ink.measureText(who).width + 34;
    ink.fillStyle = who === '앵커' ? '#0f63ad' : '#b2333a'; ink.beginPath(); ink.roundRect((w - wide) / 2 + 14, 16, tag, 50, 12); ink.fill();
    ink.fillStyle = '#fff'; ink.textAlign = 'left'; ink.fillText(who, (w - wide) / 2 + 31, 42);
    more?.forEach((line, i) => {
      let small = 36;
      do ink.font = `600 ${small}px ${font}`; while (ink.measureText(line).width > w - 50 && (small -= 2) > 20);
      const wide = ink.measureText(line).width + 40, y = 164 + i * 56;
      ink.fillStyle = 'rgba(6,20,40,.78)'; ink.beginPath(); ink.roundRect((w - wide) / 2, y, wide, 50, 12); ink.fill();
      ink.fillStyle = ['#bfe6ff', '#ffe2a8', line.startsWith('자료와 다름') ? '#ffc06a' : '#6fe0a4'][i]; ink.textAlign = 'center'; ink.fillText(line, w / 2, y + 27);
    });
    map.needsUpdate = true;
  };

  const noted = (text, now) => {
    const check = checkState(now, show.weather), lines = interpret(text, show.weather) ?? [];
    return check && check.verdict !== 'seek' && lines.length ? [...lines, `${check.verdict === 'fix' ? '자료와 다름' : '자료 확인'}: ${check.truth} (${check.source})`] : lines;
  };
  let stepped = 0, last = null, name = '', since = null, seat = null;
  const show = {
    group, weather: null, cue: null,
    host: null,                                             // 앵커가 서 있는 자리. 겹친 사람을 옆으로 비켜 보낸다.
    // eye: 카메라의 건물 좌표, guest: 직접 조종하는 사람의 건물 좌표, air: 앵커석에서 방송 중, narrow: 세로 화면, span: 거리 1에서 보이는 폭
    update(time, dt, { still, air, eye, guest, narrow, span }) {
      if (air && since === null) { since = time; seat = guest ? { u: guest.u, w: guest.w } : { u: 5.8, w: -1.6 }; }
      else if (!air) since = null;
      const now = hologramState(air ? time - since : time, { air, still });
      clock.value = still ? 0 : time;
      if (now.name !== name) { if (name) this.cue?.(now.name); name = now.name; }
      const side = air && seat.u > table.u ? -1 : 1, by = narrow ? .52 : .80;
      const stand = air ? { u: seat.u + side * by, w: Math.max(-1.78, seat.w - .12) } : { u: table.u - .12, w: table.w + .30 };

      // 의사당: 방송 중에는 앵커의 반대편 어깨 뒤에, 아니면 가운데에 있다가 기자 뒤로 물러난다
      const size = air ? (narrow ? .62 : .86) : lerp(1.42, 1.18, now.aside), base = air ? .40 : .10, sway = still ? 0 : Math.sin(time * .22) * .35;
      house.position.set(air ? seat.u - side * (narrow ? .46 : .92) : table.u, base, air ? -2.12 : lerp(table.w, table.w - .26, now.aside));
      house.rotation.y = sway * (1 - .6 * now.aside); house.scale.setScalar(size);
      hall.low.value = base; hall.high.value = base + (house.userData.tall ?? .6) * size; hall.show.value = now.building; hall.dim.value = 1 - .35 * now.aside * !air;
      ground.low.value = .15; ground.high.value = 1.55; ground.show.value = now.land;
      land.rotation.y = still ? .15 : Math.sin(time * .35) * .30;
      pin.visible = ripple.visible = now.land > .75;
      const wave = still ? .5 : time * .6 % 1; ripple.scale.setScalar(.02 + wave * .10); ripple.material.opacity = 1 - wave;

      const power = Math.max(now.building, now.reporter, now.land);
      for (const part of floor) part.visible = !air;
      for (const part of spot) { part.visible = now.reporter > .01; part.position.x = stand.u; part.position.z = stand.w; }
      light.opacity = .30 + .5 * power; beamPaint.uniforms.power.value = power;

      // 기자
      for (const [who, light] of [[reporter, beam], [signer, signBeam]]) who.person.traverse(mesh => { if (mesh.isMesh && !veiled.has(mesh)) { mesh.material = veil(mesh.material, light); mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 11; veiled.add(mesh); } });
      const telling = now.say?.who === 1 ? now.say.level : 0, asked = now.say?.who === 0 ? now.say.level : 0;
      reporter.person.position.set(stand.u, .03, stand.w);
      reporter.person.rotation.y = lerp(reporter.person.rotation.y, side * (air ? -1 : 1) * (.18 + .5 * asked), still ? 1 : damp(4, dt));
      beam.show.value = now.reporter;
      reporter.apply(crewPose('microphone', { record: 1, emphasis: telling * (.55 + .45 * Math.sin(time * 6.2)) * !still, time }));
      reporter.head.rotation.x = still ? 0 : telling * .05 * Math.sin(time * 4.4) + asked * .06 * Math.sin(time * 2.6);

      // 앵커
      const { u, w, yaw } = now.anchor, { person } = anchor;
      person.visible = !air;
      this.host = air ? null : { u, w };
      if (last !== null) stepped += Math.hypot(u - person.position.x, w - person.position.z);
      last = time;
      const speaking = now.say?.who === 0 ? now.say.level : 0, swing = Math.sin(stepped * 9) * now.pace;
      person.position.set(u, .03 + Math.abs(swing) * .014, w);
      const turn = yaw - person.rotation.y;
      person.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (still ? 1 : damp(5, dt));
      anchor.apply(crewPose('speaker', { swing, emphasis: speaking * (.6 + .4 * Math.sin(time * 5.2)) * !still, gesture: speaking * .8, time }));
      anchor.head.rotation.x = still ? 0 : speaking * .05 * Math.sin(time * 4.1);

      // 수어 아바타: 보통은 통역 안내판 옆에, 방송 중에는 테이블 위에 작게 선다
      { const talking = now.say?.level ?? 0, tiny = air ? .25 : narrow ? .66 : .92;
        const u = air ? seat.u + side * (narrow ? .27 : .40) : narrow ? 4.72 : 9.62, w = air ? 1.6 - Math.sqrt(2.38 ** 2 - (u - 5.8) ** 2) : narrow ? -.10 : -.12;
        signer.person.position.set(u, air ? .346 : .03, w); signer.person.scale.setScalar(tiny);
        signer.person.rotation.y = air ? 0 : Math.atan2(5.8 - u, 4.4) * .8;
        signBeam.low.value = signer.person.position.y; signBeam.high.value = signBeam.low.value + .98 * tiny; signBeam.show.value = 1;
        signer.apply(signPose(still ? 0 : time, still ? talking && 1 : talking));
        signer.head.rotation.x = still ? 0 : talking * .05 * Math.sin(time * 3.1); }

      // 자막은 벽에 가리지 않으므로 보는 눈이 스튜디오 안에 있을 때만 띄운다
      caption.visible = Boolean(now.say) && now.say.level > .02 && inRoom(eye);
      if (caption.visible) {
        const from = now.say.who ? stand : air ? seat : { u, w }, text = now.say.text === 'weather' ? weatherLine(this.weather) : now.say.text;
        write(now.say.who ? '국회 앞 기자' : '앵커', text, air || narrow ? noted(text, now) : null);
        caption.material.opacity = now.say.level;
        caption.position.set(narrow ? air ? eye.u : table.u : from.u, air ? (narrow ? 1.40 : 1.13) : 1.08 + .1 * caption.scale.x, from.w + .02);
        caption.rotation.y = Math.atan2(eye.u - caption.position.x, eye.w - from.w);
        // 가까이서도 화면 밖으로 넘치지 않게 거리에 맞춘다
        caption.scale.setScalar(Math.min(air && !narrow ? 1.05 : 2.1, (narrow ? .72 : .42) * span * Math.hypot(eye.u - caption.position.x, eye.w - from.w) / 1.16));
      }
      return now;
    }
  };
  return show;
}
