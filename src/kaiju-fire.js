import * as THREE from 'three';

export const breathDuration = .85;

export function createKaijuFire(scene, island, head, targets) {
  const ember = new THREE.IcosahedronGeometry(1, 0);
  const flameShape = new THREE.ConeGeometry(1, 1, 6);
  const paints = [0xffde76, 0xff961f, 0xff4d1d].map(color =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const smoke = new THREE.MeshBasicMaterial({
    color: 0x53413b, transparent: true, opacity: .28, depthWrite: false
  });
  const stream = new THREE.InstancedMesh(ember, new THREE.MeshBasicMaterial({ toneMapped: false }), 34);
  stream.name = 'kaiju-fire-breath';
  stream.frustumCulled = false;
  stream.visible = false;
  for (let i = 0; i < stream.count; i++) stream.setColorAt(i, paints[i % paints.length].color);
  scene.add(stream);

  const activeFires = new Map();
  const particle = new THREE.Object3D();
  const mouth = new THREE.Vector3();

  function ignite(target, time, angle) {
    const fire = new THREE.Group();
    fire.name = 'kaiju-impact-fire';
    fire.position.set(target.x, 0, target.z);
    const height = target.radius ? target.height : 2.15;
    const radius = target.radius ?? 1.52;
    for (let i = 0; i < 5; i++) {
      const flame = new THREE.Mesh(flameShape, paints[i % paints.length]);
      const direction = angle + (i - 2) * .53;
      flame.position.set(Math.sin(direction) * radius, 0, Math.cos(direction) * radius);
      fire.add(flame);
    }
    for (let i = 0; i < 3; i++) fire.add(new THREE.Mesh(ember, smoke));
    island.add(fire);
    activeFires.set(target, { fire, height, time });
  }

  return {
    update(time, age, heading, steady) {
      stream.visible = age >= 0 && age < breathDuration;
      if (stream.visible) {
        head.localToWorld(mouth.set(0, -.54, 1.07));
        const x = Math.sin(heading), z = Math.cos(heading);
        const reach = 8.8 * Math.min(1, .14 + age * 3.8);
        const envelope = Math.min(1, (breathDuration - age) * 7);
        for (let i = 0; i < stream.count; i++) {
          const part = (i / stream.count + (steady ? 0 : age * 2.35)) % 1;
          const distance = part * reach, angle = i * 2.4;
          const scatter = part * Math.sin(i * 4.2) * 1.28;
          particle.position.set(mouth.x + x * distance + z * Math.cos(angle) * scatter,
            mouth.y - distance * .20 + Math.sin(angle) * scatter * .62,
            mouth.z + z * distance - x * Math.cos(angle) * scatter);
          particle.rotation.set(angle, heading + angle, part * 3);
          particle.scale.setScalar((.14 + part * .60) * envelope);
          particle.updateMatrix();
          stream.setMatrixAt(i, particle.matrix);
        }
        stream.instanceMatrix.needsUpdate = true;
        for (const target of targets()) {
          if (activeFires.has(target) || !target.group?.visible) continue;
          const dx = target.x - mouth.x, dz = target.z - mouth.z;
          const forward = dx * x + dz * z, radius = target.radius ?? 2.10;
          if (forward <= 0 || forward > reach + radius || Math.abs(dx * z - dz * x) > radius + .36 + forward * .16) continue;
          const strikeHeight = mouth.y - island.position.y - forward * .20;
          if (strikeHeight >= (target.height ?? target.labelHeight ?? 4.0) + .54 || strikeHeight < -.5) continue;
          ignite(target, time, Math.atan2(-dx, -dz));
        }
      }

      for (const [target, { fire, height, time: litAt }] of activeFires) {
        const elapsed = time - litAt;
        if (elapsed >= 6.5) {
          fire.removeFromParent();
          activeFires.delete(target);
          continue;
        }
        const size = height * Math.min(1, .4 + elapsed * 2, (6.5 - elapsed) * .85);
        for (let i = 0; i < 5; i++) {
          const flame = fire.children[i];
          const flicker = steady ? 1 : 1 + Math.sin(time * 15 + i * 2.1) * .19;
          const length = size * flicker * (.58 + i % 3 * .21);
          flame.scale.set(length * .29, length, length * .29);
          flame.position.y = length * .43;
          flame.rotation.z = Math.sin(i * 2) * .18;
        }
        for (let i = 0; i < 3; i++) {
          const rise = (i / 3 + (steady ? 0 : elapsed * .64)) % 1;
          const puff = fire.children[i + 5];
          puff.position.set(rise * .78, size + rise * height * 1.5, rise * .31);
          puff.scale.setScalar(size * (.14 + rise * .23));
        }
      }
    },
    reset() {
      stream.visible = false;
      for (const { fire } of activeFires.values()) fire.removeFromParent();
      activeFires.clear();
    }
  };
}
