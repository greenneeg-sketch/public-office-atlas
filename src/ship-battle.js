import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=new-year';

const { clamp, smoothstep } = THREE.MathUtils;

// 해전에서 보이는 것: 적선, 포탄, 포연, 물기둥, 불길. 계산은 sea-battle.js가 한다.
const count = 700;
function createPuffs(voyage) {
  const at = new Float32Array(count * 3), tint = new Float32Array(count * 4), look = new Float32Array(count * 3);
  const puffs = Array.from({ length: count }, () => ({ left: 0, life: 1 }));
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of [['position', at, 3], ['tint', tint, 4], ['look', look, 3]])
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
  // look은 크기, 더해지는 빛의 정도, 모양 번호
  const material = new THREE.ShaderMaterial({
    uniforms: { halfHeight: { value: 400 } },
    vertexShader: `attribute vec4 tint; attribute vec3 look; uniform float halfHeight; varying vec4 color; varying vec2 more;
      void main() { color = tint; more = look.yz; vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(420.0, look.x * projectionMatrix[1][1] * halfHeight / max(.1, -view.z)); gl_Position = projectionMatrix * view; }`,
    fragmentShader: `varying vec4 color; varying vec2 more;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0;
        float lump = grain(p * 2.3 + more.y * 37.0) * .65 + grain(p * 5.1 + more.y * 91.0) * .35;
        float cover = color.a * smoothstep(.0, .75, 1.0 - length(p) + (lump - .5) * .7) * smoothstep(1.0, .62, length(p));
        if (cover < .005) discard;
        gl_FragColor = vec4(color.rgb * (.82 + .36 * lump), 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * cover, cover * (1.0 - more.x)); }`,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
  const cloud = new THREE.Points(geometry, material), screen = new THREE.Vector2();
  cloud.name = 'battle-puffs';
  cloud.frustumCulled = false;
  cloud.visible = false;
  cloud.renderOrder = 6;
  cloud.onBeforeRender = renderer => { material.uniforms.halfHeight.value = renderer.getDrawingBufferSize(screen).y / 2; };
  voyage.add(cloud);
  let next = 0, alive = 0;
  return {
    // color는 [처음, 나중] 색, size는 [처음, 나중] 크기
    add(x, y, z, vx, vy, vz, { life, size, color, alpha = .8, glow = 0, fall = 0, drag = 1 }) {
      Object.assign(puffs[next], { x, y, z, vx, vy, vz, life, left: life, size, color, alpha, glow, fall, drag, shape: Math.random() });
      next = (next + 1) % count;
    },
    update(dt, dim) {
      alive = 0;
      for (const [i, puff] of puffs.entries()) {
        if (puff.left <= 0) { look[i * 3] = 0; tint[i * 4 + 3] = 0; at[i * 3 + 1] = -99; continue; }
        alive++;
        puff.left -= dt;
        const slow = Math.exp(-puff.drag * dt), age = 1 - Math.max(0, puff.left / puff.life);
        puff.vx *= slow; puff.vz *= slow; puff.vy = puff.vy * slow - puff.fall * dt;
        puff.x += puff.vx * dt; puff.y += puff.vy * dt; puff.z += puff.vz * dt;
        at.set([puff.x, puff.y, puff.z], i * 3);
        const [a, b] = puff.color, light = puff.glow ? 1 : dim;
        for (let k = 0; k < 3; k++) tint[i * 4 + k] = (a[k] + (b[k] - a[k]) * age) * light;
        tint[i * 4 + 3] = puff.alpha * Math.min(1, (1 - age) * 1.8) * Math.min(1, age * 12 + .3);
        look.set([puff.size[0] + (puff.size[1] - puff.size[0]) * Math.sqrt(age), puff.glow * (1 - age), puff.shape], i * 3);
      }
      cloud.visible = alive > 0;
      for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    },
    clear() { for (const puff of puffs) puff.left = 0; cloud.visible = false; }
  };
}

const smokeTone = [[.52, .54, .56], [.36, .39, .42]], darkSmoke = [[.10, .09, .08], [.16, .16, .16]];
const flameTone = [[1, .62, .16], [.55, .05, .01]], waterTone = [[.80, .92, .95], [.62, .80, .86]], woodTone = [[.30, .17, .08], [.22, .13, .07]];
const wild = (size = 1) => (Math.random() - .5) * size;

export function createShipBattle(voyage, waterHeight) {
  const puffs = createPuffs(voyage);
  const shot = new THREE.InstancedMesh(new THREE.SphereGeometry(.052, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1b1f21, roughness: .5, metalness: .4 }), 48);
  shot.name = 'battle-shot';
  shot.frustumCulled = false;
  shot.count = 0;
  voyage.add(shot);
  // 적선은 처음 조종할 때 받는다. 받는 동안에는 간단한 모양이 대신한다.
  const hulls = Array.from({ length: 5 }, () => {
    const hull = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(.6, .3, 1.8), new THREE.MeshStandardMaterial({ color: 0x5a4435 }));
    stand.position.y = .06;
    hull.add(stand);
    hull.name = 'battle-foe';
    hull.visible = false;
    voyage.add(hull);
    return hull;
  });
  let asked = false;
  function prepare() {
    if (asked) return;
    asked = true;
    loadFigure('raider.glb').then(joints => {
      for (const hull of hulls) {
        hull.clear();
        for (const mesh of wearFigure(hull, joints.get('foe'))) mesh.castShadow = mesh.receiveShadow = true;
      }
    }).catch(error => console.warn('적선 모델을 불러오지 못해 기본 모양을 보여줍니다.', error));
  }

  const berth = new Map();   // 적선 → 화면의 배
  const matrix = new THREE.Matrix4(), mouth = new THREE.Vector3();
  let owed = 0;

  function show(event) {
    const { x, z } = event, base = waterHeight(x, z), y = base + (event.y ?? 0);
    if (event.type === 'cannon') {
      puffs.add(x, y, z, event.dx * 1.2, .1, event.dz * 1.2, { life: .16, size: [.22, .5], color: [[1, .85, .5], [1, .4, .1]], glow: 1, alpha: 1 });
      for (let i = 0; i < 7; i++) puffs.add(x, y, z, event.dx * (.6 + i * .42) + wild(.5), .12 + wild(.3), event.dz * (.6 + i * .42) + wild(.5),
        { life: .8 + Math.random() * .8, size: [.16, .95], color: smokeTone, alpha: .5, drag: 2.4 });
    } else if (event.type === 'splash') {
      for (let i = 0; i < 12; i++) puffs.add(x + wild(.12), base, z + wild(.12), wild(1), 1.4 + Math.random() * 2.1, wild(1),
        { life: .55 + Math.random() * .4, size: [.10, .28], color: waterTone, alpha: .75, fall: 6 });
    } else if (event.type === 'hit' || event.type === 'struck' || event.type === 'ram') {
      const wood = event.type !== 'struck', power = event.type === 'ram' ? 2 : 1;
      puffs.add(x, y + .1, z, 0, .2, 0, { life: .2, size: [.3, .9 * power], color: [[1, .85, .5], [1, .35, .08]], glow: 1, alpha: .9 });
      for (let i = 0; i < 12 * power; i++) {
        if (wood) puffs.add(x + wild(.2), y + .1, z + wild(.2), wild(3.4), 1 + Math.random() * 2, wild(3.4), { life: .7 + Math.random() * .4, size: [.09, .06], color: woodTone, alpha: 1, fall: 5.5 });
        else puffs.add(x, y, z, wild(3), .6 + Math.random() * 1.5, wild(3), { life: .3 + Math.random() * .2, size: [.06, .03], color: flameTone, glow: 1, alpha: 1, fall: 5 });
      }
      for (let i = 0; i < 5; i++) puffs.add(x + wild(.3), y + .1, z + wild(.3), wild(.6), .5 + Math.random() * .5, wild(.6), { life: 1.2, size: [.2, .7], color: smokeTone, alpha: .5, drag: 1.6 });
    } else if (event.type === 'sink') {
      for (let i = 0; i < 16; i++) puffs.add(x + wild(.9), base + .2, z + wild(.9), wild(1.6), .8 + Math.random() * 1.4, wild(1.6), { life: .5 + Math.random() * .5, size: [.35, .8], color: flameTone, glow: .8, alpha: .95 });
      for (let i = 0; i < 14; i++) puffs.add(x + wild(.9), base + .3, z + wild(.9), wild(.6), .8 + Math.random() * .8, wild(.6), { life: 2 + Math.random(), size: [.35, 1.3], color: darkSmoke, alpha: .6, drag: .8 });
    }
  }

  return {
    prepare,
    // craft는 거북선 그룹, muzzle은 그 안에서 용의 입 자리
    update(dt, time, battle, events, craft, muzzle, ship, nightPower, steady) {
      for (const event of events) if (event.type !== 'wave' && event.type !== 'won' && event.type !== 'escaped') show(event);
      for (const [foe, hull] of berth) if (!battle.foes.includes(foe)) { hull.visible = false; berth.delete(foe); }
      for (const foe of battle.foes) {
        let hull = berth.get(foe);
        if (!hull) {
          hull = hulls.find(free => ![...berth.values()].includes(free));
          if (!hull) continue;
          berth.set(foe, hull);
        }
        hull.visible = true;
        const down = clamp(foe.sinking / 4.5, 0, 1), sway = steady ? 0 : Math.sin(time * 1.7 + foe.side * 2 + foe.x * .2) * .035;
        hull.position.set(foe.x, waterHeight(foe.x, foe.z) - 1.75 * down ** 1.7, foe.z);
        hull.rotation.set(-.55 * smoothstep(down, 0, .8), foe.yaw, sway + foe.side * .65 * smoothstep(down, .05, 1), 'YXZ');
      }
      for (const [i, ball] of battle.balls.slice(0, 48).entries())
        shot.setMatrixAt(i, matrix.makeTranslation(ball.x, waterHeight(ball.x, ball.z) + ball.y, ball.z));
      shot.count = Math.min(48, battle.balls.length);
      shot.instanceMatrix.needsUpdate = true;

      owed = Math.min(6, owed + dt * 60);
      while (owed >= 1) {
        owed--;
        if (battle.breathing) {
          craft.updateWorldMatrix(true, false);
          voyage.worldToLocal(craft.localToWorld(mouth.copy(muzzle)));
          const sin = Math.sin(ship.yaw), cos = Math.cos(ship.yaw);
          for (let i = 0; i < 4; i++) {
            const side = wild(1.5), pace = 6.4 + Math.random() * 1.8 + Math.max(0, ship.speed);
            puffs.add(mouth.x + sin * i * .05, mouth.y, mouth.z + cos * i * .05, sin * pace + cos * side, wild(.5) + .1, cos * pace - sin * side,
              { life: .5 + Math.random() * .22, size: [.10, 1.05], color: [[1, .50, .10], [.60, .06, .01]], glow: .45, alpha: .7, drag: .6, fall: -.7 });
          }
          if (Math.random() < .3) puffs.add(mouth.x + sin * 3, mouth.y + .2, mouth.z + cos * 3, sin * 2 + wild(1), .7, cos * 2 + wild(1), { life: 1.2, size: [.4, 1.1], color: darkSmoke, alpha: .35 });
        }
        for (const foe of battle.foes) {
          if (foe.burning <= 0 && foe.strength > 1.2 && !foe.sinking || foe.sinking > 3) continue;
          const along = wild(1.5), across = wild(.45), sin = Math.sin(foe.yaw), cos = Math.cos(foe.yaw);
          const x = foe.x + sin * along + cos * across, z = foe.z + cos * along - sin * across, y = waterHeight(x, z) + .25;
          if (Math.random() < .45 && (foe.burning > 0 || foe.sinking)) puffs.add(x, y, z, wild(.3), .8 + Math.random() * .7, wild(.3), { life: .45 + Math.random() * .35, size: [.42, .16], color: flameTone, glow: .7, alpha: .9 });
          if (Math.random() < .16) puffs.add(x, y + .3, z, .3 + wild(.3), .8, wild(.3), { life: 2.2, size: [.25, 1.0], color: darkSmoke, alpha: .45, drag: .3 });
        }
      }
      puffs.update(dt, 1 - .55 * clamp(nightPower, 0, 1));
    },
    clear() {
      for (const hull of hulls) hull.visible = false;
      berth.clear();
      shot.count = 0;
      puffs.clear();
    }
  };
}
