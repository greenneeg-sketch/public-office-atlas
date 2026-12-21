import * as THREE from 'three';

const { clamp, damp, euclideanModulo, smoothstep } = THREE.MathUtils;
const patrolX = 21, patrolZ = 12.5, patrolCenterZ = 1.4;
const maxAltitude = 23;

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
  const viewTarget = new THREE.Vector3();
  let elapsed = 0, angle = -.16, yaw = 0, resumeYaw = 0, resumeTime = 2.6;
  let last = null, piloted = false, speed = 0, altitude = 8.4;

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
    speed = 0;
    altitude = model.position.y;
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
    altitude = clamp(altitude + direction * 1.4,
      flightFloor(model.position.x, model.position.z), maxAltitude);
  }
  function update(time, directions, steady, aspect) {
    const dt = clamp(time - (last ?? time), 0, .07);
    last = time;
    if (!steady) elapsed += dt;
    if (piloted) {
      const turn = Number(directions.has('right')) - Number(directions.has('left'));
      const throttle = Number(directions.has('up')) - Number(directions.has('down'));
      yaw = euclideanModulo(yaw + turn * dt * 1.55, Math.PI * 2);
      speed = damp(speed, throttle * 5.9, 5.6, dt);
      model.position.x = clamp(model.position.x + Math.sin(yaw) * speed * dt, -27, 27);
      model.position.z = clamp(model.position.z + Math.cos(yaw) * speed * dt, -20, 23);
      const floor = flightFloor(model.position.x, model.position.z);
      model.position.y = Math.max(floor, damp(model.position.y, Math.max(altitude, floor), 3.3, dt));
      model.rotation.set(0, yaw, 0);
      const world = model.getWorldPosition(camera.position);
      const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
      world.x += forwardX * .41;
      world.y -= .12;
      world.z += forwardZ * .41;
      viewTarget.set(world.x + forwardX * 9, world.y - 2.8, world.z + forwardZ * 9);
      camera.lookAt(viewTarget);
      if (aspect !== camera.aspect) {
        camera.aspect = aspect;
        camera.fov = aspect < .75 ? 82 : 67;
        camera.updateProjectionMatrix();
      }
    } else {
      if (!steady) angle = euclideanModulo(angle + dt * .16, Math.PI * 2);
      const patrolYaw = patrolPoint();
      resumeTime += dt;
      const blend = smoothstep(resumeTime, 0, 2.6);
      yaw = turnTowards(resumeYaw, patrolYaw, blend);
      model.position.lerpVectors(resumeFrom, route, blend);
      model.position.y = Math.max(flightFloor(model.position.x, model.position.z), model.position.y);
      model.rotation.set(0, yaw, steady ? 0 : -.11 * blend + .042 * Math.sin(elapsed * 2.2));
      for (const [i, rotor] of rotors.entries())
        rotor.rotation.y = elapsed * (i % 2 ? -39 : 39) + i * .79;
    }
  }
  return { model, hitArea, camera, begin, release, changeAltitude, update };
}
