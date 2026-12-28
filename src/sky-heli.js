import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { helipad, skyAt, toStage } from './sky-plan.js?v=relay';
import { createHeli } from './heli-motion.js?v=relay';

const { damp, lerp, smoothstep } = THREE.MathUtils;
const signature = new URL('../assets/sbs-signature.svg', import.meta.url).href;

// 하늘섬 옥상 헬리포트의 SBS 취재헬기. 움직임은 heli-motion.js, 모형은 scripts/blender/sky_heli.py가 만든다.
// 조종하지 않을 때도 세워 둔 자리에 서 있고, 놀이가 끝나면 헬리포트로 돌아온다.
export function createSkyHeli(stage) {
  const root = new THREE.Group();
  root.name = 'sky-island-heli';
  root.visible = false;
  stage.add(root);
  const body = new THREE.Group(), rotor = new THREE.Group(), tail = new THREE.Group(), gimbal = new THREE.Group(), pilot = new THREE.Group();
  root.add(body);
  body.add(rotor, tail, gimbal, pilot);
  rotor.position.set(0, 1.40, .10); tail.position.set(0, 1.0, -2.02); gimbal.position.set(0, .27, .86);
  pilot.visible = false;

  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .2, transparent: true, opacity: .5, depthWrite: false });
  const logo = new THREE.MeshStandardMaterial({ roughness: .35, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // 빠르게 도는 날개는 옅은 원판으로 번져 보인다.
  const blur = new THREE.MeshBasicMaterial({ color: 0x20292e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.RingGeometry(.12, 1.6, 48).rotateX(-Math.PI / 2), blur);
  const tailDisc = new THREE.Mesh(new THREE.RingGeometry(.04, .225, 28).rotateY(Math.PI / 2), blur);
  disc.position.y = .012;
  body.add(tailDisc); tailDisc.position.copy(tail.position);
  disc.position.add(rotor.position); body.add(disc);

  function paintLogo(geometry) {
    const { position } = geometry.attributes, uv = new Float32Array(position.count * 2);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    for (let i = 0; i < position.count; i++) {
      const along = (position.getZ(i) - min.z) / (max.z - min.z);
      uv.set([position.getX(i) > 0 ? 1 - along : along, (position.getY(i) - min.y) / (max.y - min.y)], i * 2);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const image = new Image();
    image.addEventListener('load', () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 216;
      canvas.getContext('2d').drawImage(image, 0, 0, 512, 216);
      logo.map = new THREE.CanvasTexture(canvas);
      logo.map.colorSpace = THREE.SRGBColorSpace; logo.map.anisotropy = 8;
      logo.needsUpdate = true;
    }, { once: true });
    image.src = signature;
  }

  const [padX, padZ] = toStage(helipad.u, helipad.w), home = [padX, skyAt.y + helipad.v, padZ, skyAt.yaw + helipad.yaw];
  let asked = false, ready = false, away = false, heli = createHeli(...home), glance = 0;
  const lamps = [];
  function load() {
    if (asked) return;
    asked = true;
    loadFigure('sky-heli.glb').then(joints => {
      for (const [group, name] of [[body, 'body'], [rotor, 'rotor'], [tail, 'tail'], [gimbal, 'gimbal'], [pilot, 'pilot'], [body, 'badge']]) {
        for (const mesh of wearFigure(group, joints.get(name), { glass, badge: logo })) {
          mesh.castShadow = mesh.material !== glass && mesh.material !== logo;
          mesh.receiveShadow = mesh.material !== glass;
          if (mesh.material === logo) paintLogo(mesh.geometry);
          if (mesh.material === glass) mesh.renderOrder = 1;
          if (mesh.material.name === 'glow') lamps.push(mesh.material);
        }
      }
      ready = true;
    }).catch(error => { asked = false; console.warn('헬기 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
  }
  return {
    root, load,
    // 합체해 우주선이 된 동안에는 그리지 않는다(moon-trip.js)
    set away(value) { away = value; root.visible = ready && !value; },
    get ready() { return ready; },
    get state() { return heli; },
    // 놀이를 끝내면 헬리포트로 돌려놓는다.
    reset() { heli = createHeli(...home); pilot.visible = false; },
    // near는 카메라가 헬기 가까이 있는지. 멀면 받지도 그리지도 않는다.
    update(dt, time, order, manned, steady, near) {
      if (near) load();
      root.visible = ready && near && !away;
      if (!root.visible) return;
      root.position.set(heli.x, heli.y, heli.z);
      root.rotation.set(0, heli.yaw, 0);
      const shake = steady || heli.mode === 'land' ? 0 : 1;
      body.position.y = shake * Math.sin(time * 1.7) * .018;
      body.rotation.set(heli.pitch + shake * Math.sin(time * 1.3) * .008, 0, heli.roll + shake * Math.sin(time * 1.1 + 1) * .010, 'YXZ');
      const fast = smoothstep(heli.rotor, .35, .95);
      rotor.rotation.y = steady ? 0 : heli.turned;
      tail.rotation.x = steady ? 0 : heli.turned * 1.9;
      blur.opacity = (steady ? .10 : .17) * fast;
      disc.visible = tailDisc.visible = fast > .01;
      // 양력을 받으면 처졌던 날개가 펴진다.
      rotor.scale.y = lerp(1, .15, smoothstep(heli.rotor, .5, 1) * (heli.mode === 'air' ? 1 : .5));
      pilot.visible = manned;
      glance = damp(glance, manned ? -order.turn * .7 : 0, 3, dt);
      gimbal.rotation.set(-.12 - heli.pitch * .6, glance, 0, 'YXZ');
    }
  };
}
