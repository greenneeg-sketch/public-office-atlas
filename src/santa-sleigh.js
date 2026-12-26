import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=new-year';
import { createRoute, dropPoints, pace } from './santa-route.js';

// 루돌프가 끄는 산타 썰매. 모형은 scripts/blender/santa.py, 길은 santa-route.js에 있다.
const route = createRoute(), drops = dropPoints(route);
const ROW = 1.12, SIZE = 1.45;                         // 사슴 줄 사이 거리와 섬 위에서의 크기
const herd = [[0, 0], [ROW, -.24], [ROW, .24], [ROW * 2, -.24], [ROW * 2, .24]];     // 앞에서부터 [뒤로, 옆으로]
const SLEIGH = ROW * 2 + 1.75;
const clamp = THREE.MathUtils.clamp, smoothstep = THREE.MathUtils.smoothstep;
const GIFTS = 16, SPARKS = 260, GLIDE = 1.35, GIFT = 1.9;
const shadeTone = new THREE.Color(0x05070f);

function sparkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, color] of [[0, 'rgba(255,255,255,1)'], [.22, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]) glow.addColorStop(at, color);
  g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// parent는 장면 전체, island는 섬(거북이가 옮기면 함께 움직인다). moon()은 달의 자리, landing(x, z)은 선물이 내려앉을 높이.
export function createSantaSleigh({ parent, island, moon, landing, first = 52 }) {
  const team = new THREE.Group();
  team.name = 'santa-sleigh';
  team.visible = false;
  parent.add(team);
  const sleigh = new THREE.Group(), santa = new THREE.Group(), head = new THREE.Group(), arm = new THREE.Group();
  sleigh.add(santa);
  santa.position.set(0, .40, -.10); head.position.set(0, .53, .04); arm.position.set(-.19, .42, .02);
  santa.add(head, arm);
  team.add(sleigh);
  const deer = herd.map(([back, side], n) => {
    const body = new THREE.Group(), neck = new THREE.Group();
    neck.position.set(0, .90, .47);
    body.add(neck);
    const legs = [['fore', -1, .22], ['fore', 1, .22], ['hind', -1, -.27], ['hind', 1, -.27]].map(([kind, sign, z]) => {
      const thigh = new THREE.Group(), shin = new THREE.Group();
      thigh.position.set(sign * .075, kind === 'fore' ? .60 : .62, z);
      shin.position.set(0, kind === 'fore' ? -.27 : -.28, kind === 'fore' ? 0 : -.05);
      thigh.add(shin); body.add(thigh);
      return { kind, sign, thigh, shin };
    });
    team.add(body);
    return { back, side, body, neck, legs, n };
  });
  const glowMap = sparkTexture();
  const glow = (color, size, opacity) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    sprite.scale.setScalar(size);
    return sprite;
  };
  const noseGlow = glow(0xff3018, .62, .9);
  noseGlow.position.set(0, .02, .25);
  deer[0].neck.add(noseGlow);
  for (const side of [-1, 1]) { const lamp = glow(0xffc46a, .5, .7); lamp.position.set(side * .29, .99, .665); sleigh.add(lamp); }
  const reins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: .7 }), 10);
  reins.frustumCulled = false;
  team.add(reins);

  // 선물: 낙하산을 타고 흔들리며 내려와 한동안 놓여 있다가 반짝이며 사라진다
  const gifts = Array.from({ length: GIFTS }, () => {
    const group = new THREE.Group(), box = new THREE.Group(), chute = new THREE.Group();
    group.add(box, chute); group.visible = false;
    island.add(group);
    return { group, box, chute, state: 'idle' };
  });
  let giftLooks = null, tints = [];
  const sparkPlace = new Float32Array(SPARKS * 3), sparkColor = new Float32Array(SPARKS * 3);
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPlace, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColor, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkCloud = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ map: glowMap, size: .34, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sparkCloud.frustumCulled = false; sparkCloud.visible = false;
  parent.add(sparkCloud);
  const sparks = Array.from({ length: SPARKS }, () => ({ life: 0, span: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color() }));
  let nextSpark = 0;
  const sparkTones = [new THREE.Color(1, .82, .42), new THREE.Color(1, .95, .8), new THREE.Color(.65, .82, 1)];
  function spark(p, spread, span, size = 1) {
    const s = sparks[nextSpark = (nextSpark + 1) % SPARKS];
    s.p.copy(p).add(s.v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(spread * .5));
    s.v.multiplyScalar(1.6); s.life = s.span = span * (.6 + Math.random() * .7);
    s.c.copy(sparkTones[Math.floor(Math.random() * 3)]).multiplyScalar(size);
  }

  // 밤에는 달빛을 등지고 날아 새까매지므로, 제 색으로 은은하게 빛나게 한다.
  const warmth = { value: 0 }, giftWarmth = { value: 0 };
  function warm(material, power = warmth) {
    material.onBeforeCompile = shader => {
      shader.uniforms.warmth = power;
      shader.fragmentShader = 'uniform float warmth;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * warmth;');
    };
    material.customProgramCacheKey = () => 'santa-warm';
  }
  let loading = null, ready = false;
  function prepare() {
    loading ??= loadFigure('santa.glb').then(joints => {
      const wear = (group, name) => { for (const mesh of wearFigure(group, joints.get(name))) { mesh.castShadow = true; mesh.frustumCulled = false; } };
      wear(sleigh, 'sleigh'); wear(santa, 'santa'); wear(head, 'head'); wear(arm, 'arm');
      for (const { body, neck, legs, n } of deer) {
        wear(body, 'deer'); wear(neck, 'deerHead');
        if (n === 0) wear(neck, 'nose');
        for (const { kind, thigh, shin } of legs) { wear(thigh, kind + 'A'); wear(shin, kind + 'B'); }
      }
      const own = new Map();                          // 선물은 썰매가 그림자로 변해도 제 색이다
      for (const name of ['giftA', 'giftB', 'giftC', 'chute']) for (const part of joints.get(name)) {
        if (!own.has(part.material)) { const copy = part.material.clone(); copy.side = THREE.DoubleSide; warm(copy, giftWarmth); own.set(part.material, copy); }
        part.material = own.get(part.material);
      }
      giftLooks = ['giftA', 'giftB', 'giftC'].map(name => joints.get(name));
      for (const { chute } of gifts) wear(chute, 'chute');
      const materials = new Set([reins.material]);
      team.traverse(mesh => { if (mesh.isMesh) materials.add(mesh.material); });
      for (const material of materials) {
        if (material.name === 'nose') { material.emissive.set(0xff1a08); material.emissiveIntensity = 1.6; }
        else if (material.name === 'lamp') { material.emissive.set(0xffb648); material.emissiveIntensity = 1.2; }
        else { material.side = THREE.DoubleSide; warm(material); tints.push({ material, base: material.color.clone() }); }
      }
      ready = true;
    }).catch(error => { loading = null; console.warn('산타 썰매 모형을 불러오지 못했습니다.', error); throw error; });
    return loading;
  }

  let flying = false, asked = false, waiting = false, s = 0, dropped = 0, nextAt = first, last = null, throwAt = -9, dim = -1, dark = 0, retryAt = 0;
  const events = [];
  const here = new THREE.Vector3(), fore = new THREE.Vector3(), aft = new THREE.Vector3(), look = new THREE.Matrix4();
  const across = new THREE.Vector3(), upward = new THREE.Vector3(), ahead = new THREE.Vector3(), eye = new THREE.Vector3();
  const from = new THREE.Vector3(), to = new THREE.Vector3(), piece = new THREE.Object3D(), spot = new THREE.Vector3();
  const position = new THREE.Vector3(), moonSpot = new THREE.Vector3(), stagePlace = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  function pointAt(distance, target) {
    const p = route.at(distance, eye, moonSpot), k = 1 - smoothstep(distance, route.island, route.island + 60);
    return target.set(p.x, p.y, p.z).addScaledVector(stagePlace, k);
  }
  // 한 물체를 길 위에 놓는다. 굽은 곳에서는 안쪽으로 기운다.
  function place(object, distance, side, size, lift) {
    pointAt(distance, here); pointAt(distance + .7 * size, fore); pointAt(distance - .7 * size, aft);
    ahead.subVectors(fore, aft).normalize();
    from.subVectors(fore, here).normalize(); to.subVectors(here, aft).normalize();
    const bend = from.cross(to).y;
    across.crossVectors(UP, ahead).normalize();
    upward.crossVectors(ahead, across);
    const roll = clamp(bend * 2.6, -.5, .5);
    const c = Math.cos(roll), n = Math.sin(roll);
    to.copy(across).multiplyScalar(c).addScaledVector(upward, n);
    upward.multiplyScalar(c).addScaledVector(across, -n);
    object.quaternion.setFromRotationMatrix(look.makeBasis(to, upward, ahead));
    object.position.copy(here).addScaledVector(to, side * size).addScaledVector(upward, lift * size);
    object.scale.setScalar(size);
  }

  function dropGift(time) {
    const gift = gifts.find(({ state }) => state === 'idle') ?? gifts.reduce((a, b) => a.since < b.since ? a : b);
    gift.box.clear();
    const kind = Math.floor(Math.random() * 3);
    for (const mesh of wearFigure(gift.box, giftLooks[kind])) mesh.castShadow = true;
    gift.chute.position.y = [.26, .32, .20][kind];
    sleigh.localToWorld(spot.set(.1, .95, -.7));
    island.worldToLocal(spot);
    gift.group.position.copy(spot);
    gift.group.visible = true; gift.group.scale.setScalar(GIFT);
    ahead.set(0, 0, 1).applyQuaternion(sleigh.quaternion);
    Object.assign(gift, { state: 'fall', since: time, vx: ahead.x * 3.4, vz: ahead.z * 3.4, vy: 1.2, turn: Math.random() * 6, sway: Math.random() * 6, floor: null, checked: -9 });
    gift.chute.visible = true; gift.chute.scale.setScalar(.05);
    throwAt = time;
    events.push({ type: 'drop', at: gift.group.getWorldPosition(new THREE.Vector3()) });
  }
  function updateGift(gift, time, dt) {
    if (gift.state === 'idle') return;
    const { group, chute } = gift, age = time - gift.since;
    if (gift.state === 'fall') {
      const drag = Math.exp(-1.5 * dt);
      gift.vx *= drag; gift.vz *= drag;
      gift.vy = THREE.MathUtils.damp(gift.vy, age < .35 ? -2.4 : -GLIDE, 3, dt);
      group.position.x += gift.vx * dt; group.position.z += gift.vz * dt; group.position.y += gift.vy * dt;
      const open = smoothstep(age, .25, .8);
      chute.scale.set(.15 + .85 * open, .3 + .7 * open, .15 + .85 * open);
      group.rotation.set(Math.sin(time * 1.9 + gift.sway) * .16, gift.turn + age * .35, Math.cos(time * 1.6 + gift.sway) * .16);
      if (gift.floor === null || time - gift.checked > .5) { gift.floor = landing(group.position.x, group.position.z); gift.checked = time; }
      if (group.position.y <= gift.floor) {
        group.position.y = gift.floor; gift.state = 'rest'; gift.since = time;
        group.rotation.set(0, group.rotation.y, 0);
        events.push({ type: 'land', at: group.getWorldPosition(new THREE.Vector3()) });
      }
    } else if (gift.state === 'rest') {
      const fall = smoothstep(age, 0, 1.1);
      chute.scale.set(1 + fall * .25, 1 - fall * .97, 1 + fall * .25);
      chute.visible = age < 1.6;
      group.scale.setScalar(GIFT * (1 + .12 * Math.exp(-age * 5) * Math.sin(age * 24)));
      if (age > 14) {
        gift.state = 'gone'; gift.since = time;
        group.getWorldPosition(spot).y += .2;
        for (let i = 0; i < 12; i++) spark(spot, 1.1, 1);
        events.push({ type: 'open', at: spot.clone() });
      }
    } else {
      group.scale.setScalar(GIFT * Math.max(.001, 1 - age / .3));
      if (age > .3) { group.visible = false; gift.state = 'idle'; }
    }
  }

  function trot(time, size) {
    const beat = time * 8.4;
    for (const { back, side, body, neck, legs, n } of deer) {
      const phase = beat + n * 1.05, hop = Math.sin(phase);
      place(body, s - back * size, side, size, .05 + hop * .055);
      body.rotateX(-Math.cos(phase) * .09);
      neck.rotation.x = Math.cos(phase - .5) * .09 - .05;
      for (const { kind, sign, thigh, shin } of legs) {
        const q = phase + (kind === 'fore' ? 0 : 2.5) + sign * .28, swing = Math.sin(q);
        thigh.rotation.x = kind === 'fore' ? -.35 - swing * .72 : .22 - swing * .70;
        shin.rotation.x = kind === 'fore' ? .55 + Math.cos(q) * .55 : .35 + Math.cos(q + .4) * .45;
      }
    }
    place(sleigh, s - SLEIGH * size, 0, size, .10 + Math.sin(time * 3.1) * .03);
    sleigh.rotateX(Math.sin(time * 3.1 + .8) * .025);
    head.rotation.set(Math.sin(time * 2.2) * .05, Math.sin(time * .9) * .35, 0);
    const wave = Math.sin(time * 7), toss = Math.max(0, 1 - Math.abs(time - throwAt - .1) / .35);
    arm.rotation.set(toss * -1.1, 0, .12 + wave * .28 * (1 - toss));
    santa.rotation.x = Math.sin(time * 3.1) * .03;
  }
  function tieReins(size) {
    team.updateMatrixWorld(true);
    let i = 0;
    const tie = () => {
      piece.position.lerpVectors(from, to, .5); piece.lookAt(to);
      piece.scale.set(.014 * size, .014 * size, from.distanceTo(to)); piece.updateMatrix();
      reins.setMatrixAt(i++, piece.matrix);
    };
    const chest = (d, sign, target) => d.body.localToWorld(target.set(sign * .135, .70, .10));
    for (const sign of [-1, 1]) {
      const [lead, ...rest] = deer, near = rest[sign < 0 ? 0 : 1], rear = rest[sign < 0 ? 2 : 3];
      sleigh.localToWorld(from.set(sign * .10 + .04, .66, .20)); chest(rear, sign, to); tie();
      chest(rear, sign, from); chest(near, sign, to); tie();
      chest(near, sign, from); chest(lead, sign, to); tie();
      sleigh.localToWorld(from.set(sign * .28, .30, .60)); chest(rear, -sign, to); tie();
      chest(rear, -sign, from); chest(near, -sign, to); tie();
    }
    reins.instanceMatrix.needsUpdate = true;
  }
  // 달 앞에서는 역광을 받아 까만 그림자가 된다. 루돌프의 코와 등불만 빛난다.
  function shade(amount) {
    const k = Math.round(amount * 40) / 40;
    if (k === dim) return;
    dim = k;
    dark = k;
    for (const { material, base } of tints) material.color.lerpColors(base, shadeTone, k);
  }
  function stop(time, wait) {
    flying = asked = false; team.visible = false; nextAt = time + wait;
  }
  function start() {
    flying = true; asked = false; s = 0; dropped = 0; throwAt = -9;
    team.visible = true;
    shade(0);
    events.push({ type: 'start' });
  }

  return {
    // 차례가 되면 다른 사건이 새로 시작하지 못하게 자리를 맡아 둔다
    get active() { return flying || asked || waiting; },
    // 0 섬 위, 1 달 앞. 화면은 이 값만큼 밤이 된다.
    get nightfall() { return flying ? smoothstep(s, route.island - 34, route.island + 20) * (1 - smoothstep(s, route.length - 14, route.length)) : 0; },
    get onMoon() { return flying && Math.abs(s - route.moon) < 14; },
    get position() { return flying ? position : null; },
    events, prepare,
    // 달을 눌러 부른다. 이미 날고 있으면 그대로 둔다.
    call(time) {
      if (flying || asked) return false;
      asked = true;
      prepare().then(() => { if (asked && !flying) start(); }).catch(() => stop(time, 60));
      return true;
    },
    cancel(time) { stop(time, 90); },
    // may는 저절로 나와도 되는 때인지, free는 지금 다른 사건이 없는지
    update(time, { may, free }, camera, steady, night = 0) {
      const dt = clamp(time - (last ?? time), 0, .05);
      last = time;
      if (!flying && !asked && may && !loading && time > nextAt - 14 && time > retryAt) { retryAt = time + 60; prepare().catch(() => {}); }
      waiting = !flying && !asked && may && ready && time > nextAt;
      if (waiting && free) { waiting = false; start(); }
      giftWarmth.value = .06 + .42 * night;
      warmth.value = giftWarmth.value * (1 - dark);
      for (const gift of gifts) updateGift(gift, time, dt);
      if (flying) {
        moonSpot.copy(moon());
        eye.copy(camera.position);
        stagePlace.copy(island.parent.position);
        s += pace(route, s) * dt;
        const size = SIZE * (1 + .6 * smoothstep(s, route.island, route.moon - 40)) * (1 - smoothstep(s, route.length - 22, route.length) * .97);
        trot(steady ? 0 : time, size);
        tieReins(size);
        shade(smoothstep(s, route.moon - 62, route.moon - 26));
        sleigh.getWorldPosition(position);
        while (dropped < drops.length && s - SLEIGH * SIZE >= drops[dropped]) { dropped++; dropGift(time); }
        if (!steady && Math.random() < dt * 60) {
          const wide = size / SIZE;
          for (const side of [-1, 1]) spark(sleigh.localToWorld(spot.set(side * .29, .04, -.85)), .35 * wide, 1.5, .8);
        }
        if (s >= route.length) stop(time, 95 + Math.random() * 50);
      }
      let lit = 0;
      for (const [i, q] of sparks.entries()) {
        if (q.life > 0) {
          q.life -= dt; lit++;
          q.p.addScaledVector(q.v, dt); q.v.y -= .5 * dt;
        }
        const k = Math.max(0, q.life / q.span), shine = k * (.7 + .3 * Math.sin(time * 22 + i));
        sparkPlace[i * 3] = q.p.x; sparkPlace[i * 3 + 1] = q.p.y; sparkPlace[i * 3 + 2] = q.p.z;
        sparkColor[i * 3] = q.c.r * shine; sparkColor[i * 3 + 1] = q.c.g * shine; sparkColor[i * 3 + 2] = q.c.b * shine;
      }
      if (sparkCloud.visible = lit > 0) sparkGeometry.attributes.position.needsUpdate = sparkGeometry.attributes.color.needsUpdate = true;
    }
  };
}
