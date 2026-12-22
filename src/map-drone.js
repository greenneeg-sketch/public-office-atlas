import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=blender-props';

const { clamp, damp, euclideanModulo, smoothstep } = THREE.MathUtils;
const patrolX = 21, patrolZ = 12.5, patrolCenterZ = 1.4;
const lookSpeed = .004;
const pitchLimit = Math.PI * .497;

function makeDroneModel() {
  const model = new THREE.Group();
  model.name = 'atlas-press-drone';
  const shell = new THREE.MeshStandardMaterial({ color: 0xe7f0ef, roughness: .43 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x223642, roughness: .56 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xe88a31, roughness: .46 });
  const optical = new THREE.MeshStandardMaterial({ color: 0x397891, metalness: .24, roughness: .22 });
  const lights = [0x75ffb9, 0xff7d4a].map(color => new THREE.MeshBasicMaterial({ color }));
  const blades = new THREE.MeshBasicMaterial({ color: 0x253c48, transparent: true, opacity: .55, depthWrite: false });
  const block = new THREE.BoxGeometry(1, 1, 1);
  const bowl = new THREE.SphereGeometry(1, 14, 9);
  const axle = new THREE.CylinderGeometry(1, 1, 1, 12);
  const rotors = [];
  function part(parent, geometry, material, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    parent.add(mesh);
    return mesh;
  }
  part(model, bowl, shell, 0, .038, 0, .31, .136, .45);
  part(model, bowl, dark, 0, -.053, .02, .263, .095, .343);
  part(model, block, trim, 0, .148, -.11, .30, .035, .29);
  part(model, bowl, dark, 0, -.14, .31, .122, .103, .116);
  const lens = part(model, axle, optical, 0, -.14, .405, .068, .075, .068);
  lens.rotation.x = Math.PI / 2;
  for (const x of [-1, 1]) {
    part(model, block, dark, x * .20, -.136, -.12, .044, .17, .05);
    part(model, block, dark, x * .20, -.215, -.058, .055, .032, .30);
    for (const z of [-1, 1]) {
      const boom = part(model, block, shell, x * .40, .025, z * .255, .62, .080, .104);
      boom.rotation.y = -x * z * .57;
      part(model, axle, trim, x * .65, .070, z * .42, .101, .113, .101);
      part(model, bowl, z === 1 ? lights[0] : lights[1], x * .65, -.017, z * .43, .056, .031, .067);
      const rotor = new THREE.Group();
      rotor.position.set(x * .65, .143, z * .42);
      part(rotor, block, blades, 0, 0, 0, .56, .018, .062);
      part(rotor, block, blades, 0, 0, 0, .061, .018, .56);
      part(rotor, axle, dark, 0, 0, 0, .041, .039, .041);
      model.add(rotor);
      rotors.push(rotor);
    }
  }
  loadFigure('aircraft.glb').then(joints => {
    model.remove(...model.children.filter(child => child.isMesh && child.material.visible));
    wearFigure(model, joints.get('drone'), { 'front-light': lights[0], 'rear-light': lights[1] });
    const spin = new THREE.MeshBasicMaterial({ color: 0x5d7480, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
    const blade = new THREE.MeshStandardMaterial({ color: 0x20313b, roughness: .5 });
    for (const rotor of rotors) {
      rotor.clear();
      wearFigure(rotor, joints.get('rotor'), { blade, blur: spin });
    }
  }).catch(error => console.warn('드론 모델을 불러오지 못해 기본 모델을 보여줍니다.', error));
  return { model, rotors };
}

export function createMapDrone(stage, flightFloor) {
  const { model, rotors } = makeDroneModel();
  stage.add(model);
  const hitArea = new THREE.Mesh(new THREE.SphereGeometry(1.27, 12, 8),
    new THREE.MeshBasicMaterial({ visible: false }));
  model.add(hitArea);
  const camera = new THREE.PerspectiveCamera(67, 1, .08, 450);
  const route = new THREE.Vector3(), resumeFrom = new THREE.Vector3();
  const viewTarget = new THREE.Vector3(), forward = new THREE.Vector3();
  const cameraPosition = camera.position;
  const velocity = new THREE.Vector3();
  let elapsed = 0, angle = -.16, yaw = 0, resumeYaw = 0, resumeTime = 2.6;
  let last = null, piloted = false, pitch = 0, altitudeOffset = 0;

  function patrolPoint() {
    const x = patrolX * Math.sin(angle), z = patrolCenterZ + patrolZ * Math.cos(angle);
    const y = Math.max(flightFloor(x, z), 8.35 + .55 * Math.sin(2 * angle));
    route.set(x, y, z);
    // A quadcopter can move sideways while its nose camera keeps the island in view.
    return Math.atan2(-x, -z);
  }
  function turnTowards(from, target, weight) {
    return from + (euclideanModulo(target - from + Math.PI, 2 * Math.PI) - Math.PI) * weight;
  }
  yaw = patrolPoint();
  model.position.copy(route);
  model.rotation.y = yaw;

  function begin() {
    piloted = true;
    model.visible = false;
    pitch = -.30;
    velocity.set(0, 0, 0);
    altitudeOffset = 0;
  }
  function release() {
    piloted = false;
    model.visible = true;
    resumeFrom.copy(model.position);
    resumeYaw = yaw;
    angle = Math.atan2(resumeFrom.x / patrolX, (resumeFrom.z - patrolCenterZ) / patrolZ);
    resumeTime = 0;
  }
  function changeAltitude(direction) {
    altitudeOffset += direction * 1.4;
  }
  function look(dx, dy) {
    yaw = euclideanModulo(yaw - dx * lookSpeed, Math.PI * 2);
    pitch = clamp(pitch - dy * lookSpeed, -pitchLimit, pitchLimit);
  }
  function update(time, directions, steady, aspect) {
    const dt = clamp(time - (last ?? time), 0, .07);
    last = time;
    if (!steady) elapsed += dt;
    if (piloted) {
      const turn = Number(directions.has('right')) - Number(directions.has('left'));
      const throttle = Number(directions.has('up')) - Number(directions.has('down'));
      const strafe = Number(directions.has('strafe-right')) - Number(directions.has('strafe-left'));
      const lift = Number(directions.has('rise')) - Number(directions.has('descend'));
      yaw = euclideanModulo(yaw - turn * dt * 1.55, Math.PI * 2);
      const horizontal = Math.cos(pitch);
      forward.set(Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal);
      velocity.x = damp(velocity.x, throttle * 7.2, 8, dt);
      velocity.y = damp(velocity.y, lift * 4.8, 8, dt);
      velocity.z = damp(velocity.z, strafe * 5.8, 8, dt);
      model.position.addScaledVector(forward, velocity.x * dt);
      model.position.x -= Math.cos(yaw) * velocity.z * dt;
      model.position.z += Math.sin(yaw) * velocity.z * dt;
      const altitudeStep = damp(altitudeOffset, 0, 6, dt);
      model.position.y += velocity.y * dt + altitudeOffset - altitudeStep;
      altitudeOffset = altitudeStep;
      model.rotation.set(-pitch, yaw, 0, 'YXZ');
      model.getWorldPosition(cameraPosition).addScaledVector(forward, .41);
      cameraPosition.y -= .10;
      viewTarget.copy(cameraPosition).addScaledVector(forward, 9);
      camera.lookAt(viewTarget);
      const far = Math.max(450, Math.ceil((cameraPosition.length() + 160) / 150) * 150);
      if (aspect !== camera.aspect || far !== camera.far) {
        camera.aspect = aspect;
        camera.fov = aspect < .75 ? 82 : 67;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
    } else {
      if (!steady) angle = euclideanModulo(angle + dt * .16, Math.PI * 2);
      const patrolYaw = patrolPoint();
      resumeTime += dt;
      const blend = smoothstep(resumeTime, 0, 2.6);
      yaw = turnTowards(resumeYaw, patrolYaw, blend);
      model.position.lerpVectors(resumeFrom, route, blend);
      model.rotation.set(0, yaw, steady ? 0 : -.11 * blend + .042 * Math.sin(elapsed * 2.2));
      for (const [i, rotor] of rotors.entries())
        rotor.rotation.y = elapsed * (i % 2 ? -39 : 39) + i * .79;
    }
  }
  return { model, hitArea, camera, begin, release, look, changeAltitude, update };
}
