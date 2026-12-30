import { wither } from './seasons.js?v=1';
import * as THREE from 'three';
import { loadModel } from './figures.js?v=year';
import { doorLine, fallAngle, guests, levels, lift, liftDoor, liftGate, liftWays, nearSky, pond, rimAt, sideDoors, skyAt, studio, suites, swingDoors, terraceAt, toPlan, toStage, turnDrum, usher, wallAt } from './sky-plan.js?v=relay';
import { createDeskScreens, createNewsWall, createSkySuites } from './sky-suites.js?v=relay';
import { createSkyStudio, stageDeclare, stageLight, stageUniforms } from './sky-studio.js?v=rides';

const { damp, lerp } = THREE.MathUtils;
const signature = new URL('../assets/sbs-signature.svg', import.meta.url).href;

// 본섬에서 떨어진 하늘에 떠 있는 섬과 SBS 사옥. 벽과 바닥 계산은 sky-plan.js, 모형은 scripts/blender/sky_island.py·sky_lobby.py.
// warm(group)은 화면에 내놓기 전에 그래픽 칩이 재질을 미리 준비하게 하고, upload(texture)는 그림을 미리 올린다.
export function createSkyIsland({ parent, sky, reducedMotion, warm = async () => {}, upload = () => {} }) {
  const root = new THREE.Group();
  root.name = 'sky-island';
  root.position.set(skyAt.x, skyAt.y, skyAt.z);
  root.rotation.y = skyAt.yaw;
  parent.add(root);
  // 유리와 먼 빛은 하늘 색을 그대로 따른다. 조명과 거울 반사를 더하지 않아 느려지지 않는다.
  const shared = { haze: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, night: { value: 0 }, clock: { value: 0 }, toPlan: { value: new THREE.Matrix4() } };
  // 소재 무늬(sky-surfaces.webp)와 방 안 둘레 그림(sky-rooms.webp)은 섬에 다가갈 때 받아 이 자리에 끼운다
  const blank = new THREE.DataArrayTexture(new Uint8Array(28).fill(128), 1, 1, 7); blank.needsUpdate = true;
  const nothing = new THREE.DataTexture(new Uint8Array([60, 66, 68, 255]), 1, 1); nothing.needsUpdate = true;
  Object.assign(shared, { skins: { value: blank }, rooms: { value: nothing } });
  const material = ({ lit = false, skin, ...settings }, kind) => {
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
        vec3 deep = vec3(0.0); float lamp = 0.0;
        vec3 way = normalize(planAt - (toPlan * vec4(cameraPosition, 1.0)).xyz);
        vec3 into = side.x > side.z ? vec3(way.z, way.y, abs(way.x)) : vec3(way.x, way.y, abs(way.z));
        if (planAt.x < -6.0) {                                       // 사무동: 층마다 방이 있고 천장등·블라인드·책상이 보인다
          vec2 size = vec2(1.5, 1.545), room = floor(at / size), low = room * size;
          vec3 step3 = vec3((into.x > 0.0 ? low.x + size.x - at.x : low.x - at.x) / (abs(into.x) < 1e-4 ? 1e-4 : into.x), (into.y > 0.0 ? low.y + size.y - at.y : low.y - at.y) / (abs(into.y) < 1e-4 ? 1e-4 : into.y), 1.9 / max(.02, into.z));
          float go = min(step3.x, min(step3.y, step3.z));
          vec3 hit = vec3(at + into.xy * go, into.z * go);
          vec2 in2 = (hit.xy - low) / size;
          float tone = hash(room + 5.0), far = smoothstep(.55, .08, max(wide.x, wide.y));
          lamp = step(.42, hash(room + side.x * 7.0)) * night;
          vec3 wall = mix(vec3(.62, .60, .55), vec3(.42, .52, .58), step(.6, tone));
          vec3 found = step3.y < min(step3.x, step3.z) ? (into.y > 0.0 ? vec3(.70) + 1.6 * smoothstep(.04, .02, abs(fract(hit.z / .95) - .5)) * smoothstep(.42, .38, abs(in2.x - .5)) : vec3(.20, .23, .25)) : wall * (step3.z < step3.x ? .8 : 1.0);
          float desk = step(in2.y, .20 + .16 * step(.5, hash(vec2(floor(hit.x * 2.6), room.y)))) * step(step3.z, step3.x) * step(step3.z, step3.y);
          found = mix(found, vec3(.16, .17, .18) + .12 * tone, desk);
          deep = mix(vec3(.34), found * (1.0 - .16 * hit.z), far) * mix(vec3(.40, .46, .46), vec3(1.15, .92, .62), lamp) * (1.0 - .72 * night * (1.0 - step(.01, lamp)));
          float drop = 1.0 - .62 * hash(floor(cell / vec2(1.0, 3.0)) + 11.0) * step(.68, hash(floor(cell / vec2(1.0, 3.0)) + 2.0)), high = fract(at.y / 1.545);
          float slat = .82 + .18 * smoothstep(.2, .5, abs(fract(at.y * 26.0) - .5)) * smoothstep(.6, .2, fwidth(at.y * 26.0));
          deep = mix(deep, vec3(.46, .53, .52) * slat * mix(1.0 - .8 * night, 1.0, lamp), smoothstep(drop - .004, drop + .004, high) * .85);
        } else {                                                     // 스튜디오동: 뒤에 벽을 둔 이중 외피
          vec2 back = at + into.xy * (.26 / max(.12, into.z));
          vec2 seam = abs(fract(back / vec2(1.0, .7725)) - .5);
          deep = vec3(.42, .50, .49) * (.86 + .14 * hash(floor(back / vec2(1.0, .7725)))) * (1.0 - .45 * smoothstep(.485, .495, max(seam.x, seam.y)) * smoothstep(.3, .05, wide.x)) * (1.0 - .8 * night);
        }
        float wave = drift(at * vec2(1.7, 1.1)) - .5;                // 판마다 조금씩 휜 유리
        seen = mirrored(normalize(bounce + vec3(.05, .09, .03) * wave + .035 * (hash(floor(cell)) - .5)));
        // 실제 사옥처럼 짙은 청록 유리. 사무동이 스튜디오동보다 짙다
        float dark = planAt.x < -6.0 ? 1.0 : .45;
        outgoingLight = deep * mix(mix(vec3(.34, .53, .55), vec3(.045, .150, .145), dark), vec3(.90, .88, .80), lamp) * (1.0 - rim) + reflectedLight.directSpecular * .5 + seen * mix(mix(vec3(.62, .74, .75), vec3(.11, .26, .25), dark), vec3(.82, .95, .94), rim) * (.42 + .5 * rim);
        outgoingLight = mix(outgoingLight, mix(vec3(.55, .62, .62), vec3(.09, .17, .165), dark) * (1.0 - .72 * night), line * .55);`,
      clear: `
        vec3 facing = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-facing, normal), viewMatrix);
        float rim = pow(1.0 - clamp(abs(dot(facing, normal)), 0.0, 1.0), 3.0);
        outgoingLight = mirrored(bounce) * vec3(.86, 1.0, .97);
        diffuseColor.a = .13 + .55 * rim;`,
      stage: stageLight,
      glow: 'outgoingLight = diffuseColor.rgb * mix(.95, 1.5, night);' }[kind] ?? (skin && lit ? `
        #ifdef USE_COLOR_ALPHA
          float shine = vColor.a * vColor.a * 2.2;                   // Blender로 구운 빛
        #else
          float shine = .8;
        #endif
        vec3 facing = normalize(vViewPosition), ray = normalize(mat3(toPlan) * inverseTransformDirection(reflect(-facing, normal), viewMatrix));
        bool suite = planAt.x > .96 && planAt.y > 9.0;
        bool open = planAt.y < 9.0 && planAt.x > -6.3 || planAt.x > -6.2 && !suite;
        float slope = pow(1.0 - clamp(abs(dot(facing, normal)), 0.0, 1.0), 4.0);
        vec3 lampTone = suite ? vec3(1.06, .99, .90) : planAt.y > 8.0 ? vec3(1.0, 1.0, .98) : open ? mix(vec3(1.0), vec3(1.12, .98, .80), night) : vec3(1.05, .98, .88);
        outgoingLight = reflectedLight.directDiffuse * (suite ? 0.0 : open ? .5 : .28) + reflectedLight.directSpecular * (suite ? 0.0 : .5) + diffuseColor.rgb * lampTone * (suite ? .15 + shine * 1.9 : .10 + shine * 1.5) * (open ? mix(1.0, .74 - .30 * smoothstep(2.5, 11.0, planAt.y), night) : mix(1.0, .9, night));
        ${skin.gloss ? `outgoingLight = mix(outgoingLight, around(ray, ${skin.blur.toFixed(1)}) * mix(vec3(1.0), diffuseColor.rgb * 1.3, ${(skin.tinted ?? 0).toFixed(2)}), ${skin.gloss.toFixed(3)} + ${(skin.rim ?? .4).toFixed(2)} * slope);` : ''}` : skin?.gloss ? `
        vec3 facing = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-facing, normal), viewMatrix);
        outgoingLight += (mirrored(bounce) * mix(vec3(1.0), diffuseColor.rgb, .5) - outgoingLight * .5) * (${skin.gloss.toFixed(3)} + .35 * pow(1.0 - clamp(abs(dot(facing, normal)), 0.0, 1.0), 4.0));` : '');
      const dress = skin ? `
        vec3 lay = abs(normalize(planTurn));
        vec2 on = lay.y > .6 ? planAt.xz : lay.x > lay.z ? planAt.zy : planAt.xy;
        vec3 grain = texture(skins, vec3(on / ${skin.size.toFixed(3)}, ${skin.layer.toFixed(1)})).rgb - .502;
        diffuseColor.rgb *= 1.0 + grain.r * ${skin.tone.toFixed(2)};
        ${skin.seam ? `{ vec2 grid = on / vec2(.8333, .7725), soft = fwidth(grid), edge = abs(fract(grid + .5) - .5);
          float cut = lay.y > .6 ? 0.0 : max(smoothstep(.007 + soft.x, .007, edge.x) * smoothstep(.12, .02, soft.x), smoothstep(.007 + soft.y, .007, edge.y) * smoothstep(.12, .02, soft.y));
          float rain = drift(vec2(on.x * 9.0, on.y * .35)) * drift(vec2(on.x * 2.3, on.y * .8));
          diffuseColor.rgb *= (.975 + .05 * hash(floor(grid) + 1.7)) * (1.0 - .42 * cut) * (1.0 - .16 * rain * step(lay.y, .6)); }` : ''}` : '';
      const relief = skin?.bump ? `
        { mat3 toEye = mat3(viewMatrix) * transpose(mat3(toPlan)); float turnUp = gl_FrontFacing ? 1.0 : -1.0;
          vec3 across = lay.y > .6 || lay.x <= lay.z ? vec3(1, 0, 0) : vec3(0, 0, 1), up = lay.y > .6 ? vec3(0, 0, 1) : vec3(0, 1, 0);
          normal = normalize(normal + toEye * (across * grain.g - up * grain.b) * ${(skin.bump * 2).toFixed(2)}); }` : '';
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 haze, zenith, horizon; uniform float night, clock; uniform mat4 toPlan; uniform mediump sampler2DArray skins; uniform sampler2D rooms; varying vec3 planAt, planTurn; ${kind === 'stage' ? stageDeclare : ''}
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        vec3 mirrored(vec3 ray) {
          vec3 seen = mix(horizon, zenith, smoothstep(-.02, .55, ray.y));
          vec2 p = ray.xz / max(.12, ray.y + .1) * .9 + clock * .012;
          float cloud = smoothstep(.45, .85, drift(p) * .65 + drift(p * 2.3) * .35) * smoothstep(.0, .2, ray.y);
          seen = mix(seen, horizon * 1.22 + .10 * (1.0 - night), cloud * .85);
          return mix(seen, horizon * vec3(.42, .55, .56), smoothstep(.0, -.35, ray.y));
        }
        // 방의 벽까지 뻗은 빛줄기를 구해, 방 한가운데서 그려 둔 둘레 그림에서 읽는다(sky_light.py의 EYES와 같은 자리)
        vec3 around(vec3 ray, float blur) {
          if (planAt.x > .96 && planAt.y > 9.0) return vec3(.10, .105, .115) + vec3(.9, .78, .6) * smoothstep(.90, .97, ray.y);
          bool upper = planAt.y > 8.0, hall = planAt.x > -6.3;
          vec3 low = upper ? vec3(-14.3, 9.27, -1.0) : hall ? vec3(-6.3, 0.0, -1.6) : vec3(-14.3, 0.0, .05);
          vec3 high = upper ? vec3(-6.3, 10.73, 6.5) : hall ? vec3(.9, 15.0, 6.5) : vec3(-6.3, 3.02, 6.5);
          vec3 eye = upper ? vec3(-9.8, 10.2, 2.6) : hall ? vec3(-2.7, 1.5, 2.6) : vec3(-9.6, 1.4, 3.2);
          vec3 run = (mix(low, high, step(0.0, ray)) - planAt) / (ray + vec3(1e-5));
          vec3 to = normalize(planAt + ray * max(0.0, min(run.x, min(run.y, run.z))) - eye);
          float strip = upper ? 2.0 : hall ? 0.0 : 1.0, tall = clamp(asin(to.y) / 3.14159 + .5, .02, .98);
          vec2 at = vec2(atan(to.x, -to.z) / 6.28319 + .5, 1.0 - (strip + 1.0 - tall) / 6.0);
          return mix(textureLod(rooms, at, blur).rgb, textureLod(rooms, at - vec2(0.0, .5), blur).rgb, night);
        }`).replace('#include <color_fragment>', `#include <color_fragment>\n${dress}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief}`)
        .replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>`)
        // 로비 안은 유리로 든 빛과 실내등으로 밝다
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${lit === 'studio' ? 'totalEmissiveRadiance += diffuseColor.rgb * mix(.35, .75, night);' : lit && !skin ? 'totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.20), vec3(.62, .52, .38), night);' : ''}`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, haze, .42 * smoothstep(70.0, 300.0, length(vViewPosition)));');
    };
    made.customProgramCacheKey = () => `sky-${kind}-${lit || 0}-${skin ? Object.values(skin).join() : ''}`;
    return made;
  };
  const wardrobe = lit => {
    const plain = { roughness: .82, lit }, both = { side: THREE.DoubleSide };
    // layer는 sky-surfaces.webp의 몇 번째 무늬, size는 무늬 한 장의 폭, tone은 짙기, bump는 요철, gloss는 비침
    const paint = { layer: 0, size: .7, tone: 1, bump: .35, ...lit ? { gloss: .02, blur: 4, rim: .22 } : {} };
    const metal = { layer: 4, size: .5, tone: .8, bump: .18, gloss: lit ? .34 : .2, blur: 2.5, rim: .4, tinted: .8 };
    return { stone: material({ ...plain, skin: { layer: 2, size: .9, tone: 1, bump: .55 } }), paint: material({ ...plain, roughness: .6, ...both, skin: paint }),
      panel: material({ ...plain, roughness: .5, skin: { layer: 0, size: 1.1, tone: 1, bump: .12, gloss: .07, seam: 1 } }), concrete: material({ ...plain, skin: { layer: 5, size: 1.75, tone: 1.1, bump: .6 } }),
      wood: material({ ...plain, roughness: .5, skin: { layer: 3, size: .8, tone: 1.3, bump: .3, ...lit ? { gloss: .04, blur: 3, rim: .4 } : {} } }), carpet: material({ ...plain, roughness: 1, skin: { layer: 6, size: .5, tone: 1.1, bump: .5 } }),
      leaf: material({ ...plain, ...both }), metal: material({ roughness: .42, metalness: .25, lit, skin: metal }), floor: material({ roughness: .3, lit, skin: { layer: 1, size: .8, tone: 1, bump: .04, gloss: .09, blur: .8, rim: .62 } }),
      glass: material({ roughness: .2, lit: false }, 'glass'), glow: material({ ...both, lit: false }, 'glow'), clear: material({ roughness: .1, transparent: true, depthWrite: false, lit: false, ...both }, 'clear') };
  };
  // 모형이 한꺼번에 와도 하나씩 준비해 한 장면에 하나만 내놓는다. 몰아서 내놓으면 화면이 1초 넘게 멈춘다.
  let line = Promise.resolve();
  const inTurn = task => { const turn = line.then(task); line = turn.catch(() => {}).then(() => new Promise(next => setTimeout(next, 40))); return turn; };
  const settle = async (scene, looks, shade, more = null) => {
    const joints = {}, waiting = new THREE.Group();
    for (const joint of [...scene.children]) {
      joints[joint.name] = joint;
      joint.traverse(mesh => {
        if (!mesh.isMesh) return;
        const look = mesh.material.name;
        if (joint.name === 'land') wither(mesh.geometry, { blooms: false });      // 겨울 잔디
        mesh.material.dispose();
        mesh.material = looks[look] ?? looks.paint;
        mesh.castShadow = shade && !['clear', 'glow'].includes(look);
        mesh.receiveShadow = !['clear', 'glow', 'glass'].includes(look);
        if (look === 'clear') mesh.renderOrder = 6;
      });
      waiting.add(joint);
    }
    await warm(waiting);
    if (more) await warm(more);
    if (waiting.children.length) root.add(...waiting.children);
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
  // 로비 바닥의 로고와 층 안내판
  const inlay = sheet(512, 512, (ink, w, h) => {
    ink.clearRect(0, 0, w, h); ink.strokeStyle = 'rgba(70,80,84,.75)'; ink.lineWidth = 5; ink.beginPath(); ink.arc(w / 2, h / 2, 246, 0, 7); ink.stroke(); ink.lineWidth = 2; ink.beginPath(); ink.arc(w / 2, h / 2, 230, 0, 7); ink.stroke();
    ink.globalAlpha = .92; letters(ink, 76, 180, 360, false); ink.globalAlpha = 1;
  });
  const guide = sheet(384, 832, (ink, w, h) => {
    ink.fillStyle = '#14212a'; ink.fillRect(0, 0, w, h); letters(ink, 28, 30, 210, true);
    const font = '"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    [['옥상', '헬리포트', 'SBS 취재헬기'], ['7층', '보도국', '구름다리 · 편집실 1–6'], ['1층', '로비', '카페 · 뉴스 스튜디오']].forEach(([floor, name, more], i) => {
      const y = 190 + i * 200;
      ink.fillStyle = i === 2 ? '#0f63ad' : '#1e2f3a'; ink.fillRect(20, y, w - 40, 176);
      ink.fillStyle = '#ffd27a'; ink.font = `700 50px ${font}`; ink.fillText(floor, 38, y + 68);
      ink.fillStyle = '#fff'; ink.font = `700 40px ${font}`; ink.fillText(name, 160, y + 66);
      ink.fillStyle = '#c3d4de'; ink.font = `500 27px ${font}`; ink.fillText(more, 38, y + 134);
    });
  });
  signs.addEventListener('load', () => faces.forEach(paint => paint()), { once: true });
  signs.src = signature;

  const newsroom = createSkyStudio({ sheet, plate, toPlan: shared.toPlan });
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

  // ---- 모형: 먼 모습(sky-far.glb)은 지도의 다른 모형을 다 받은 뒤, 자세한 모습(sky-island.glb)과 로비는 처음 다가갈 때 받는다
  let set = null;
  const outside = wardrobe(false);
  let fine = null, rooms = null;
  let joints = {}, lobby = null, board = null, emblem = null, asked = false, ready = false;
  const inner = () => {
    if (asked) return;
    asked = true;
    // 무늬 일곱 장을 한 겹씩 쌓는다. 겹마다 따로 되풀이되어 이음매가 없다.
    const roll = new Image();
    roll.onload = () => {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = roll.height;
      const ink = canvas.getContext('2d', { willReadFrequently: true }); ink.drawImage(roll, 0, 0);
      const map = new THREE.DataArrayTexture(new Uint8Array(ink.getImageData(0, 0, 512, roll.height).data.buffer), 512, 512, roll.height / 512);
      Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
      upload(map); shared.skins.value = map;
    };
    roll.onerror = () => console.warn('하늘섬 소재 무늬를 불러오지 못했습니다.');
    roll.src = new URL('../assets/sky-surfaces.webp', import.meta.url).href;
    new THREE.TextureLoader().load(new URL('../assets/sky-rooms.webp', import.meta.url).href, map => {
      Object.assign(map, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping }); map.needsUpdate = true;
      upload(map); shared.rooms.value = map;
    }, undefined, () => console.warn('하늘섬 둘레 그림을 불러오지 못했습니다.'));
    loadModel('sky-suite.glb').then(scene => inTurn(async () => {
      const joints = await settle(scene, wardrobe(true), false), built = createSkySuites(joints);
      for (const joint of Object.values(joints)) if (joint.parent === root) root.remove(joint);
      await warm(built.group);
      rooms = built;
      root.add(rooms.group);
    })).catch(error => console.warn('하늘섬 편집실 모형을 불러오지 못했습니다.', error));
    loadModel('sky-fine.glb').then(scene => inTurn(async () => { const parts = await settle(scene, outside, false); fine = parts.fine; fine.add(parts.topfine);
      parts.garden.traverse(mesh => { if (mesh.isMesh) mesh.castShadow = mesh.material !== outside.glow; }); fine.add(parts.garden); })).catch(error => console.warn('하늘섬 잔손질 모형을 불러오지 못했습니다.', error));
    loadModel('sky-studio.glb').then(scene => inTurn(async () => {
      const paint = material({ roughness: .7, lit: 'studio', side: THREE.DoubleSide }), metal = material({ roughness: .42, metalness: .2, lit: 'studio' });
      const parts = await settle(scene, { paint, metal, stage: material({ roughness: .3, lit: 'studio' }, 'stage'), glow: material({ lit: false }, 'glow'), lamp: newsroom.lamp }, false, newsroom.group);
      newsroom.control.settle(parts.robot, parts.robothead);             // 로봇 카메라 세 대
      set = parts.studio;
    })).catch(error => console.warn('하늘섬 스튜디오 모형을 불러오지 못했습니다.', error));
    loadModel('sky-lobby.glb').then(scene => inTurn(async () => {
      const parts = await settle(scene, wardrobe(true), false);
      lobby = parts;
      board = createNewsWall();
      lobby.hall.add(createDeskScreens(), board.wall);
      const other = lobby.door.clone();
      root.add(other);
      lobby.doors = [lobby.door, other];
      // 승강기 문 네 짝은 승강기에 붙어 다니고, 네 짝은 사람이 있는 층의 문이다
      lobby.panels = Array.from({ length: 8 }, (_, i) => { const panel = i ? lobby.panel.clone() : lobby.panel; root.add(panel); return panel; });
      emblem = plate(inlay, 1.9, 1.9, -2.7, .036, 2.9, 0, true); emblem.rotation.x = -Math.PI / 2; emblem.renderOrder = 1;
      for (const [side, yaw] of [[-5.532, Math.PI / 2], [-5.628, -Math.PI / 2]]) plate(guide, .5, 1.083, side, .655, 1.8, yaw);
      plate(menu, 3.6, .9, -14.17, 1.75, 3.1, Math.PI / 2);
      plate(wallScreen, 5.3, 2.82, .66, 4.0, 2.4, -Math.PI / 2);
      faces.forEach(paint => signs.complete && paint());
    })).catch(error => { asked = false; console.warn('하늘섬 로비 모형을 불러오지 못했습니다.', error); });
  };
  let detailed = false, fetched = false;
  const change = async (scene, shade) => {
    const next = await settle(scene, outside, shade);
    if (detailed) { for (const joint of Object.values(next)) { joint.removeFromParent(); joint.traverse(mesh => mesh.geometry?.dispose()); } return; }
    detailed = shade;
    for (const joint of Object.values(joints)) { joint.removeFromParent(); joint.traverse(mesh => mesh.geometry?.dispose()); }
    joints = next; ready = true;
  };
  const detail = () => {
    if (fetched) return;
    fetched = true;
    loadModel('sky-island.glb').then(scene => inTurn(() => change(scene, true)))
      .catch(error => { console.warn('하늘섬 모형을 불러오지 못했습니다.', error); });
  };
  setTimeout(() => {
    if (!fetched) loadModel('sky-far.glb').then(scene => inTurn(() => change(scene, false)))
      .catch(error => { console.warn('먼 하늘섬 모형을 불러오지 못했습니다.', error); detail(); });
  }, 2500);

  // ---- 승강기: 부르면 오고, 타면 다음 층으로 간다
  const body = { y: skyAt.y, cabin: 0, gate: 0, doors: suites.map(() => 0) };
  let ride = null;
  const here = person => { const [u, w] = toPlan(person.x, person.z); return { u, v: person.y - skyAt.y, w }; };
  const levelOf = v => levels.findIndex(level => Math.abs(level.v - v) < .6);
  const elevator = {
    get riding() { return Boolean(ride); },
    // 승강기 안에 서 있으면 갈 수 있는 위층과 아래층
    ways(person) {
      if (!nearSky(person.x, person.z) || ride) return null;
      const { u, v, w } = here(person), at = levelOf(v);
      return at >= 0 && Math.abs(u - lift.u) < .5 && Math.abs(w - lift.w) < .5 && Math.abs(body.cabin - levels[at].v) < .1 ? liftWays(v) : null;
    },
    // way는 'up'이나 'down'. 정하지 않으면 위로, 맨 위에서는 아래로 간다.
    go(person, way) {
      const ways = elevator.ways(person), target = ways && (way ? ways[way] : ways.up ?? ways.down);
      if (!target) return false;
      ride = { from: body.cabin, to: target.v, at: 0, long: 1.6 + Math.abs(target.v - body.cabin) * .11 };
      return true;
    },
    move(person, dt) {
      body.y = person.y;
      swingDoors(body.doors, nearSky(person.x, person.z) ? here(person) : null, dt);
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
    relay: null,                                            // 드론 중계망(drone-relay.js). 스튜디오와 편집실이 이 화면을 받는다.
    get ready() { return ready; },
    near: at => nearSky(at.x, at.z),
    // 지붕 아래에 있으면 1. 실내등이 사람도 비춘다.
    roofed(person) {
      if (!nearSky(person.x, person.z)) return 0;
      const { u, v, w } = here(person);
      return v > -1 && v < 11 && u > -14.4 && u < 11.4 && w > -4 && w < (u < -9.6 && u > -11.1 ? 11.3 : 6.5) ? 1 : 0;
    },
    wallAt,
    prepare() { detail(); inner(); },
    // 다가가거나 망원으로 당겨 크게 보이면 자세한 모습을 받는다
    look(camera) {
      if (fetched) return;
      root.worldToLocal(camera.getWorldPosition(looking));
      if (looking.length() * Math.tan(camera.fov * Math.PI / 360) < 90) detail();
    },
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
      const away = Math.hypot(looking.x, looking.z), close = away < 75;
      if (away < 120) inner();                              // 보이기 전에 미리 받는다
      if (fine) fine.visible = close;
      // 스튜디오는 1층 가까이에 있을 때만 그린다
      newsroom.group.visible = Boolean(set) && close && looking.y < 6 && Math.hypot(looking.x - 3, looking.z - 3) < 24;
      if (set) set.visible = newsroom.group.visible;
      if (newsroom.group.visible) newsroom.update(time, dt, reducedMotion.matches, { eye: { u: looking.x, v: looking.y, w: looking.z }, guest: person && nearSky(person.x, person.z) ? here(person) : null, narrow: camera.aspect < .75, span: 2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect / camera.zoom, relay: this.relay });
      else { guests.host = null; guests.robots = []; }
      rooms?.update(time, body.doors, { u: looking.x, v: looking.y, w: looking.z }, reducedMotion.matches, this.relay);
      if (!lobby) return;
      if (close) board.tick();
      emblem.material.color.setScalar(1 - .45 * night);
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
