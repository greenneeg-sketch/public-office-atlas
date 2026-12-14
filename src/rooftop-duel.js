import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const ROOF_Y = 2.38;
const BLADE_LENGTH = .91;
const CLASH_TIMES = [3.1, 4.3, 5.52, 6.7, 7.72];
const DURATION = 10.35;

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .65, ...options });
}

function mesh(parent, geometry, surface, x, y, z) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function box(parent, surface, x, y, z, w, h, d) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), surface, x, y, z);
}

function oval(parent, surface, x, y, z, w, h, d) {
  const object = mesh(parent, new THREE.SphereGeometry(1, 13, 10), surface, x, y, z);
  object.scale.set(w, h, d);
  return object;
}

function link(object, from, to) {
  const offset = new THREE.Vector3().subVectors(to, from);
  object.position.copy(from).addScaledVector(offset, .5);
  object.scale.y = offset.length();
  object.quaternion.setFromUnitVectors(UP, offset.normalize());
}

function makeBlade(root, color) {
  const grip = material(0x424b61, { metalness: .65 });
  const emitter = material(0xb7bec8, { metalness: .6 });
  const group = new THREE.Group();
  root.add(group);
  mesh(group, new THREE.CylinderGeometry(.041, .041, .24, 9), grip, 0, -.08, 0);
  mesh(group, new THREE.CylinderGeometry(.06, .052, .055, 10), emitter, 0, .028, 0);
  const blade = new THREE.Group();
  group.add(blade);
  const halos = [[.063, .25], [.045, .43], [.031, .9]];
  for (const [radius, opacity] of halos) {
    mesh(blade, new THREE.CapsuleGeometry(radius, BLADE_LENGTH - radius * 2, 4, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false }), 0, BLADE_LENGTH / 2, 0);
  }
  mesh(blade, new THREE.CapsuleGeometry(.015, BLADE_LENGTH - .03, 4, 8),
    new THREE.MeshBasicMaterial({ color: 0xfffefe }), 0, BLADE_LENGTH / 2, 0);
  return { group, blade };
}

function fighter(stage, visitor) {
  const root = new THREE.Group();
  stage.add(root);
  const clothes = material(visitor ? 0x394961 : 0x162d51);
  const shoes = material(0x171e29);
  const skin = material(visitor ? 0x68ad79 : 0xe5a57d);
  const trim = material(visitor ? 0x82d1d1 : 0xffffff);
  const onyx = material(0x162631);

  if (visitor) {
    mesh(root, new THREE.CylinderGeometry(.19, .22, .53, 8), clothes, 0, .59, 0);
    oval(root, skin, 0, 1.05, .015, .24, .27, .19);
    for (const side of [-1, 1]) {
      const antenna = mesh(root, new THREE.CylinderGeometry(.016, .024, .19, 6), skin, side * .1, 1.34, 0);
      antenna.rotation.z = -side * .25;
      oval(root, trim, side * .125, 1.43, 0, .045, .043, .042);
      oval(root, onyx, side * .092, 1.07, .168, .059, .081, .041).rotation.z = side * .27;
    }
    box(root, trim, 0, .78, .18, .22, .065, .018);
    box(root, trim, 0, .43, .217, .36, .061, .026);
  } else {
    root.scale.y = 1.11;
    oval(root, clothes, 0, .79, 0, .36, .43, .29);
    box(root, trim, 0, .96, .251, .224, .42, .036);
    const tie = material(0xd72438);
    mesh(root, new THREE.CylinderGeometry(.038, .068, .35, 4), tie, 0, .85, .287);
    box(root, tie, 0, 1.032, .283, .088, .07, .055);
    for (const side of [-1, 1]) {
      box(root, clothes, side * .109, .99, .265, .099, .335, .038).rotation.z = -side * .32;
      oval(root, skin, side * .193, 1.322, 0, .044, .068, .034);
      oval(root, onyx, side * .075, 1.355, .173, .028, .02, .021);
    }
    oval(root, skin, 0, 1.34, .012, .194, .216, .176);
    oval(root, skin, 0, 1.318, .174, .035, .042, .041);
    const hair = material(0xedc451);
    oval(root, hair, 0, 1.475, -.008, .2, .098, .179);
    oval(root, hair, -.031, 1.48, .125, .169, .054, .088).rotation.z = -.27;
    oval(root, hair, -.082, 1.535, .075, .133, .062, .089).rotation.z = .2;
  }

  const hip = visitor ? .4 : .53;
  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group();
    leg.position.set(side * (visitor ? .105 : .145), hip, 0);
    root.add(leg);
    box(leg, clothes, 0, -hip * .44, 0, .177, hip * .9, .188);
    box(leg, shoes, 0, -hip + .059, .065, .211, .118, .29);
    return leg;
  });
  const shoulderY = visitor ? .79 : 1.03;
  const shoulderWidth = visitor ? .193 : .32;
  const arms = [-1, 1].map(side => ({
    side,
    shoulder: new THREE.Vector3(side * shoulderWidth, shoulderY, 0),
    upper: mesh(root, new THREE.CylinderGeometry(.083, .093, 1, 8), clothes, 0, 0, 0),
    lower: mesh(root, new THREE.CylinderGeometry(.066, .079, 1, 8), clothes, 0, 0, 0),
    hand: oval(root, skin, 0, 0, 0, .071, .081, .075)
  }));
  return { root, legs, arms, sword: makeBlade(root, visitor ? 0x9af83f : 0x34aafa) };
}

export function createRooftopDuel(building) {
  const stage = new THREE.Group();
  stage.visible = false;
  building.add(stage);
  const actors = [fighter(stage, false), fighter(stage, true)];
  const burst = new THREE.Group();
  stage.add(burst);
  const sparkArray = new Float32Array(18 * 6);
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkArray, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkMaterial = new THREE.LineBasicMaterial({ color: 0xffc76c, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.LineSegments(sparkGeometry, sparkMaterial);
  sparks.frustumCulled = false;
  burst.add(sparks);
  const flash = mesh(burst, new THREE.SphereGeometry(.105, 9, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff6ce, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending }), 0, 0, 0);

  const localTarget = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const worldContact = new THREE.Vector3();
  let startedAt = null;
  let nextAt = 37;

  function pose(elapsed) {
    const ease = (from, to) => THREE.MathUtils.smoothstep(elapsed, from, to);
    const nearest = CLASH_TIMES.reduce((closest, beat) =>
      Math.abs(beat - elapsed) < Math.abs(closest - elapsed) ? beat : closest);
    const accent = CLASH_TIMES.indexOf(nearest);
    const pulse = 1 - THREE.MathUtils.smoothstep(Math.abs(elapsed - nearest), .075, .3);
    const combat = ease(2.03, 2.55) * (1 - ease(7.85, 8.38));
    worldContact.set(.11 * Math.sin(accent * 2.1), ROOF_Y + .96 + (accent % 3) * .19,
      -.62 + (accent % 2) * .26);

    for (const [i, actor] of actors.entries()) {
      const side = i === 0 ? -1 : 1;
      const offset = .22 * i;
      const age = Math.max(0, elapsed - offset);
      const jump = THREE.MathUtils.clamp(age / 1.62, 0, 1);
      const landingZ = THREE.MathUtils.smoothstep(jump, .26, 1);
      const retreat = THREE.MathUtils.clamp((elapsed - 8.5 - offset) / 1.48, 0, 1);
      const spread = 1.37 - .59 * combat - .2 * pulse * combat;
      const lift = ROOF_Y * (1 - (1 - jump) ** 2) + .8 * Math.sin(jump * Math.PI);
      const down = .72 * Math.sin(retreat * Math.PI) - ROOF_Y * retreat ** 2;
      actor.root.position.set(side * spread, lift + down, -2.33 + 1.54 * landingZ - 1.6 * retreat);
      actor.root.rotation.y = -side * Math.PI / 2 * ease(1.38 + offset, 2.25) + side * .4 * ease(8.1, 8.9);
      const stride = Math.sin(elapsed * 13 + i) * .24 * combat * (1 - pulse);
      actor.legs[0].rotation.x = stride + .52 * Math.sin(jump * Math.PI);
      actor.legs[1].rotation.x = -stride - .4 * Math.sin(jump * Math.PI);
      actor.root.updateMatrixWorld(true);
      localTarget.copy(worldContact);
      stage.localToWorld(localTarget);
      actor.root.worldToLocal(localTarget);

      for (const arm of actor.arms) {
        const armed = arm.side === 1;
        const guard = Math.sin(elapsed * 4.5 + i * 2) * combat;
        hand.set(arm.shoulder.x + arm.side * .06, arm.shoulder.y - .22 + (armed ? .17 : 0) * combat,
          armed ? .34 : .13);
        if (armed) {
          hand.y += guard * .095;
          direction.subVectors(localTarget, hand).normalize();
          direction.lerp(UP, (1 - pulse * combat) * .63).normalize();
          // Both blades meet at the same stage point on each beat.
          const contact = localTarget.clone().addScaledVector(direction, -BLADE_LENGTH);
          hand.lerp(contact, pulse * combat);
          actor.sword.group.position.copy(hand);
          actor.sword.group.quaternion.setFromUnitVectors(UP, direction);
        }
        elbow.copy(arm.shoulder).lerp(hand, .51);
        elbow.x += arm.side * .09;
        elbow.y -= .09;
        link(arm.upper, arm.shoulder, elbow);
        link(arm.lower, elbow, hand);
        arm.hand.position.copy(hand);
      }
      actor.sword.blade.scale.y = THREE.MathUtils.smoothstep(age, 1.35, 1.92) * (1 - ease(8.05, 8.47));
    }

    const flashAge = elapsed - nearest;
    burst.visible = flashAge >= 0 && flashAge < .24;
    if (!burst.visible) return;
    burst.position.copy(worldContact);
    const fade = 1 - flashAge / .24;
    flash.material.opacity = .83 * fade;
    flash.scale.setScalar(1 + flashAge * 7);
    sparkMaterial.opacity = fade;
    for (let i = 0; i < 18; i++) {
      const a = i * 2.39996, y = 1 - i / 8.5;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const v = [Math.cos(a) * r, y, Math.sin(a) * r];
      const reach = flashAge * (2.9 + (i % 4) * .55);
      sparkArray.set(v.map(value => value * reach).concat(v.map(value => value * (reach + .12 * fade))), i * 6);
    }
    sparkGeometry.attributes.position.needsUpdate = true;
  }

  function play(time) {
    if (startedAt !== null) return;
    startedAt = time;
    stage.visible = true;
    pose(0);
  }

  return {
    get active() { return startedAt !== null; },
    play,
    update(time, allowAuto) {
      if (startedAt === null && allowAuto && time >= nextAt) play(time);
      if (startedAt === null) return;
      const elapsed = time - startedAt;
      if (elapsed < DURATION) pose(elapsed);
      else {
        stage.visible = false;
        startedAt = null;
        nextAt = time + 45;
      }
    }
  };
}
