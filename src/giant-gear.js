import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

// 괴수의 등에서 돋는 박쥐 날개, 로봇의 날개깃과 광선총, 날아가는 광선. 뼈와 총은 scripts/blender/giants.py가 빚고, 얇은 막은 뼈를 따라 여기서 편다.
// 처음 조종할 때 받아 만든다.
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const upper = 1.25, lower = 1.35;
// 펼친 각도와 접은 각도(라디안, 바깥 0 · 위 +). 손가락은 [길이, 펼침, 접힘]
const bones = { arm: [.62, 1.30], fore: [.38, -1.15], fingers: [[3.05, .22, -1.36], [2.95, -.34, -1.43], [2.65, -.86, -1.50], [2.25, -1.42, -1.57]] };
const across = 9, along = 10, patches = bones.fingers.length;

function webMaterial() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide, emissive: 0x1b6f7c, emissiveIntensity: .16 });
}
function web(material) {
  const row = along + 1, column = across + 1, count = patches * column * row, geometry = new THREE.BufferGeometry(), order = [], tones = new Float32Array(count * 3), tone = new THREE.Color();
  const root = new THREE.Color('#173f45'), edge = new THREE.Color('#6fc9cc'), vein = new THREE.Color('#0f2b2f');
  for (let p = 0; p < patches; p++) for (let i = 0; i < column; i++) for (let j = 0; j < row; j++) {
    const at = (p * column + i) * row + j, u = j / along, v = i / across;
    tone.copy(root).lerp(edge, u ** 1.7 * .85).lerp(vein, .45 * (1 - Math.sin(Math.PI * v)) + (i % 3 === 1 ? .12 : 0)).toArray(tones, at * 3);
    if (i < across && j < along) order.push(at, at + row, at + 1, at + 1, at + row, at + row + 1);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  geometry.setIndex(order);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.castShadow = true;
  return mesh;
}

// 괴수의 두 날개. body는 괴수 그룹
export function createKaijuWings(body) {
  let sides = null, asked = false, beat = 0;
  const root = new THREE.Group();
  root.name = 'kaiju-wings'; root.visible = false;
  body.add(root);
  function build(joints) {
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), bone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 }), film = webMaterial();
    sides = [1, -1].map(side => {
      const wing = new THREE.Group(), flap = new THREE.Group();
      wing.position.set(side * .42, 3.42, -.62); wing.scale.x = side; wing.add(flap); root.add(wing);
      const hang = (parent, joint) => { const part = new THREE.Group(); parent.add(part); for (const mesh of wearFigure(part, joints.get(joint), { skin, bone })) mesh.castShadow = true; return part; };
      const arm = hang(flap, 'k-arm'), fore = hang(flap, 'k-fore'), fingers = bones.fingers.map(([long]) => { const finger = hang(flap, 'k-finger'); finger.scale.x = long / 3; return finger; });
      const film_ = web(film); flap.add(film_);
      return { wing, flap, arm, fore, fingers, film: film_, side };
    });
  }
  const line = [], elbow = new THREE.Vector2(), wrist = new THREE.Vector2(), hip = [-.05, -1.75];
  return {
    root,
    load() { if (!asked) { asked = true; loadFigure('giant-gear.glb').then(build).catch(error => { asked = false; console.warn('괴수 날개를 불러오지 못했습니다.', error); }); } },
    // open 0(등 속)..1(활짝), pace는 날갯짓 빠르기, glide는 활공하는 정도
    update(open, dt, { pace = 1, glide = 0, steady = false } = {}) {
      root.visible = Boolean(sides) && open > .015;
      if (!root.visible) return;
      beat += dt * pace * 5.2;
      const swing = steady ? 0 : Math.sin(beat), late = steady ? 0 : Math.sin(beat - .9), strength = 1 - .72 * glide, spread = smoothstep(open, .12, 1);
      for (const { wing, flap, arm, fore, fingers, film, side } of sides) {
        const grow = smoothstep(open, 0, .45);
        wing.scale.set(side * grow, grow, grow);
        flap.rotation.y = lerp(1.15, .16, spread) + swing * .62 * strength * spread;      // 뒤로 젖혀 접었다가 옆으로 편다
        const bend = (a, b) => lerp(b, a, spread), a = bend(...bones.arm) + late * .10 * strength * spread, f = bend(...bones.fore) + late * .16 * strength * spread;
        arm.rotation.z = a; elbow.set(Math.cos(a) * upper, Math.sin(a) * upper);
        fore.position.set(elbow.x, elbow.y, 0); fore.rotation.z = f; wrist.set(elbow.x + Math.cos(f) * lower, elbow.y + Math.sin(f) * lower);
        fingers.forEach((finger, i) => {
          const [long, out, shut] = bones.fingers[i], turn = bend(out, shut) + late * .05 * i * strength * spread;
          finger.position.set(wrist.x, wrist.y, 0); finger.rotation.z = turn;
          line[i] = [Math.cos(turn) * long, Math.sin(turn) * long];
        });
        const spots = film.geometry.attributes.position.array, puff = (.16 - swing * .34 * strength) * spread;
        let at = 0;
        for (let p = 0; p < patches; p++) for (let i = 0; i <= across; i++) {
          const v = i / across, inner = p === patches - 1;
          let tx = wrist.x, ty = wrist.y, ex, ey;
          if (inner) {                                     // 손목에서 팔을 따라 옆구리까지
            const w = v * 2;
            if (w < 1) { tx = lerp(wrist.x, elbow.x, w); ty = lerp(wrist.y, elbow.y, w); } else { tx = elbow.x * (2 - w); ty = elbow.y * (2 - w); }
            ex = lerp(wrist.x + line[p][0], hip[0], v); ey = lerp(wrist.y + line[p][1], hip[1] * lerp(.6, 1, spread), v);
          } else { ex = wrist.x + lerp(line[p][0], line[p + 1][0], v); ey = wrist.y + lerp(line[p][1], line[p + 1][1], v); }
          const round = Math.sin(Math.PI * v), scallop = 1 - .20 * round;
          for (let j = 0; j <= along; j++) {
            const u = j / along * (.94 + .06 * (1 - round));
            spots[at++] = tx + (ex - tx) * u * lerp(1, scallop, u); spots[at++] = ty + (ey - ty) * u * lerp(1, scallop, u); spots[at++] = -puff * round * Math.sin(Math.PI * Math.min(1, u * .8)) ;
          }
        }
        film.geometry.attributes.position.needsUpdate = true;
        film.geometry.computeVertexNormals();
      }
    }
  };
}

// 로봇의 날개와 광선총. arm은 총을 쥔 팔
export function createRobotGear(body, arm) {
  let wings = null, rifle = null, asked = false;
  const muzzle = new THREE.Vector3();
  function build(joints) {
    const looks = { armor: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .35 }), steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .7 }),
      gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .5 }), beam: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
    const hang = (parent, joint) => { const part = new THREE.Group(); parent.add(part); for (const mesh of wearFigure(part, joints.get(joint), looks)) mesh.castShadow = true; return part; };
    const root = new THREE.Group(); root.name = 'robot-wings'; root.visible = false; body.add(root);
    wings = { root, sides: [1, -1].map(side => {
      const wing = new THREE.Group(); wing.position.set(side * .42, 4.28, -.86); wing.scale.x = side; root.add(wing);
      hang(wing, 'r-hub');
      return { side, wing, blades: [0, 1, 2, 3].map(i => { const blade = hang(wing, 'r-blade'); blade.position.z = -.07 * i; blade.scale.set([1.12, 1, .84, .66][i], [1, .95, .86, .78][i], 1); return blade; }) };
    }) };
    rifle = hang(arm, 'r-rifle'); rifle.name = 'robot-rifle'; rifle.position.set(.02, -2.27, .14); rifle.visible = false;
  }
  return {
    load() { if (!asked) { asked = true; loadFigure('giant-gear.glb').then(build).catch(error => { asked = false; console.warn('로봇 날개와 광선총을 불러오지 못했습니다.', error); }); } },
    get ready() { return Boolean(rifle); },
    update(open, armed, time, steady = false) {
      if (!rifle) return;
      rifle.visible = armed;
      wings.root.visible = open > .015;
      if (!wings.root.visible) return;
      const spread = smoothstep(open, .15, 1), grow = smoothstep(open, 0, .4);
      for (const { side, wing, blades } of wings.sides) {
        wing.scale.set(side * grow, grow, grow);
        wing.rotation.y = side * lerp(.9, .28, spread);
        blades.forEach((blade, i) => { blade.rotation.z = lerp(1.25, [.86, .36, -.16, -.70][i], spread) + (steady ? 0 : Math.sin(time * 2.1 + i * .5) * .025 * spread); });
      }
    },
    // 총구의 자리(세계 좌표)
    muzzle(out = muzzle) { return rifle ? rifle.localToWorld(out.set(0, -2.1, .36)) : arm.localToWorld(out.set(0, -2.6, 0)); }
  };
}

// 쏘아 나간 광선과 맞은 자리의 섬광. 빛은 더하지 않고 밝은 조각으로만 그린다.
export function createBeams(scene, most = 6) {
  const root = new THREE.Group(); root.name = 'robot-beams'; scene.add(root);
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2), ball = new THREE.SphereGeometry(1, 18, 12), hoop = new THREE.RingGeometry(.82, 1, 40);
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const shots = Array.from({ length: most }, () => {
    const bolt = new THREE.Group(), core = new THREE.Mesh(shaft, glow(0xffffff, 1)), halo = new THREE.Mesh(shaft, glow(0xff4fa8, .55)), flash = new THREE.Mesh(ball, glow(0xff6db8, .75));
    core.scale.set(.075, .075, 1); halo.scale.set(.20, .20, 1.04);
    bolt.add(core, halo); bolt.visible = flash.visible = false;
    const burst = new THREE.Group(), heart = new THREE.Mesh(ball, glow(0xfff0c8, 1)), fire = new THREE.Mesh(ball, glow(0xff7a3c, .6)), wave = new THREE.Mesh(hoop, glow(0xffd0e6, .8));
    wave.rotation.x = -Math.PI / 2; burst.add(heart, fire, wave); burst.visible = false;
    root.add(bolt, flash, burst);
    return { bolt, flash, burst, heart, fire, wave, from: new THREE.Vector3(), to: new THREE.Vector3(), at: -1, far: 0, struck: true, land: null };
  });
  let next = 0;
  const speed = 46, long = 7;
  return {
    root, get flying() { return shots.some(({ at }) => at >= 0); },
    fire(from, to, hit, land) {
      const shot = shots[next]; next = (next + 1) % most;
      if (!shot.struck && shot.at >= 0) shot.land?.();
      shot.from.copy(from); shot.to.copy(to);
      Object.assign(shot, { at: 0, far: shot.from.distanceTo(shot.to), struck: !hit, hit, land });
      shot.bolt.lookAt(shot.to.clone().sub(shot.from).add(shot.bolt.position));
    },
    update(dt) {
      for (const shot of shots) {
        if (shot.at < 0) continue;
        shot.at += dt;
        const head = Math.min(shot.far, shot.at * speed), tail = Math.max(0, shot.at * speed - long), end = shot.far / speed;
        shot.bolt.visible = tail < shot.far;
        if (shot.bolt.visible) { shot.bolt.position.copy(shot.from).lerp(shot.to, (head + tail) / 2 / shot.far); shot.bolt.lookAt(shot.to); shot.bolt.scale.z = Math.max(.02, head - tail); }
        shot.flash.visible = shot.at < .11;
        if (shot.flash.visible) { shot.flash.position.copy(shot.from); shot.flash.scale.setScalar(.06 + .15 * Math.sin(shot.at / .11 * Math.PI)); }
        if (!shot.struck && shot.at >= end) { shot.struck = true; shot.land?.(); }
        const age = shot.hit ? (shot.at - end) / .5 : 2;
        shot.burst.visible = age >= 0 && age < 1;
        if (shot.burst.visible) {
          shot.burst.position.copy(shot.to);
          shot.heart.scale.setScalar(.75 * Math.sqrt(age) + .1); shot.heart.material.opacity = clamp(1 - age * 2.2, 0, 1);
          shot.fire.scale.setScalar(1.35 * Math.sqrt(age) + .1); shot.fire.material.opacity = .6 * (1 - age);
          shot.wave.scale.setScalar(.3 + 2.4 * Math.sqrt(age)); shot.wave.material.opacity = .8 * (1 - age) ** 2;
        }
        if (shot.at > end + .5 && tail >= shot.far) { shot.at = -1; shot.burst.visible = shot.bolt.visible = false; }
      }
    },
    clear() { for (const shot of shots) { shot.at = -1; shot.struck = true; shot.bolt.visible = shot.flash.visible = shot.burst.visible = false; } }
  };
}
