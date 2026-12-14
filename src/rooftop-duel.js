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

// Oval cross-sections shape the heads and bodies while preserving the duel's joint rig.
function loft(parent, surface, rows) {
  const sides = 20;
  const positions = [], indices = [];
  for (const [row, [y, width, depth, z = 0]] of rows.entries()) {
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      positions.push(width * Math.cos(angle), y, z + depth * Math.sin(angle));
      if (row + 1 === rows.length) continue;
      const i = row * sides + side;
      const next = row * sides + (side + 1) % sides;
      indices.push(i, i + sides, next, next, i + sides, next + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, surface, 0, 0, 0);
}

function detail(parent, surface, points, z) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return mesh(parent, new THREE.ShapeGeometry(shape), surface, 0, 0, z);
}

function suitCharacter(root, skin, suit) {
  const shirt = material(0xe8e9e8);
  const lapel = material(0x263345);
  const hair = material(0xc3a570);
  const hairLight = material(0xd1b787);
  const brows = material(0xa8825b);
  const dark = material(0x30333b);
  const mouth = material(0x935e4f);
  const redTie = material(0xc72034);
  root.scale.y = 1.11;

  loft(root, suit, [
    [.47, .01, .01], [.51, .288, .209], [.64, .303, .235], [.81, .317, .259],
    [.96, .32, .238], [1.06, .296, .202], [1.11, .161, .14], [1.13, .01, .01]
  ]);
  detail(root, shirt, [[-.137, 1.085], [.137, 1.085], [.073, .565], [-.076, .565]], .249);
  for (const side of [-1, 1]) {
    detail(root, lapel, [[side * .12, 1.097], [side * .237, 1.018],
      [side * .183, .947], [side * .209, .906], [side * .069, .662]], .269);
    detail(root, shirt, [[side * .067, 1.09], [side * .128, 1.066],
      [side * .083, .998], [0, 1.053]], .277);
    box(root, lapel, side * .202, .663, .217, .133, .036, .039);
    oval(root, skin, side * .206, 1.303, -.018, .039, .075, .041);
  }
  detail(root, redTie, [[-.027, 1.052], [0, 1.083], [.034, 1.052], [.022, 1.014],
    [.044, .624], [0, .578], [-.046, .623], [-.018, 1.014]], .292);
  oval(root, skin, 0, 1.119, 0, .119, .095, .108);
  loft(root, skin, [
    [1.119, .03, .055, .041], [1.154, .116, .137, .028], [1.208, .18, .168, .019],
    [1.314, .213, .184, .009], [1.43, .211, .171, -.009],
    [1.535, .143, .137, -.02], [1.565, .02, .022, -.02]
  ]);
  oval(root, skin, 0, 1.315, .191, .037, .073, .054).rotation.x = -.18;
  oval(root, mouth, 0, 1.221, .181, .066, .011, .015).rotation.z = .065;
  for (const side of [-1, 1]) {
    oval(root, dark, side * .086, 1.362, .185, .045, .013, .017).rotation.z = side * .08;
    oval(root, brows, side * .084, 1.392, .178, .056, .02, .023).rotation.z = side * .16;
    oval(root, hair, side * .186, 1.433, -.036, .057, .123, .137).rotation.z = -side * .25;
  }
  oval(root, hair, .022, 1.509, -.022, .212, .107, .182);
  oval(root, hairLight, -.052, 1.552, .099, .207, .077, .118).rotation.z = -.16;
  oval(root, hairLight, -.071, 1.529, .167, .179, .053, .067).rotation.z = -.12;
  oval(root, hair, .149, 1.452, .068, .068, .071, .097).rotation.z = .29;
}

function greyVisitor(root, skin) {
  const eye = material(0x10181d, { roughness: .19 });
  const eyelid = material(0x4b6875);
  loft(root, skin, [
    [.34, .012, .016], [.395, .151, .094], [.52, .125, .087],
    [.65, .134, .092], [.76, .194, .119], [.84, .167, .101], [.89, .066, .059], [.91, .014, .015]
  ]);
  loft(root, skin, [
    [.82, .064, .061], [.91, .056, .057, -.009], [1.04, .062, .058, -.018],
    [1.12, .085, .076, -.019]
  ]);
  loft(root, skin, [
    [1.03, .022, .037, .055], [1.071, .083, .091, .054], [1.141, .141, .132, .023],
    [1.252, .199, .167, -.007], [1.373, .209, .171, -.024],
    [1.477, .151, .126, -.046], [1.505, .019, .022, -.05]
  ]);
  oval(root, eyelid, 0, 1.113, .15, .042, .008, .015);
  oval(root, skin, 0, 1.174, .146, .026, .043, .028);
  for (const side of [-1, 1]) {
    const socket = oval(root, eyelid, side * .086, 1.252, .141, .09, .061, .035);
    socket.rotation.set(0, side * .34, side * .28);
    const blackEye = oval(root, eye, side * .085, 1.254, .162, .076, .048, .032);
    blackEye.rotation.copy(socket.rotation);
    oval(root, skin, side * .077, .757, .08, .092, .1, .049);
  }
}

function fighter(stage, visitor) {
  const root = new THREE.Group();
  stage.add(root);
  const skin = material(visitor ? 0x78929e : 0xe3ac89, { roughness: visitor ? .51 : .69 });
  const clothes = visitor ? skin : material(0x1d2b40);
  const shoes = visitor ? skin : material(0x222932);
  if (visitor) greyVisitor(root, skin);
  else suitCharacter(root, skin, clothes);

  const hip = visitor ? .4 : .53;
  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group();
    leg.position.set(side * (visitor ? .105 : .145), hip, 0);
    root.add(leg);
    loft(leg, clothes, [
      [-hip + .055, visitor ? .034 : .077, visitor ? .037 : .078],
      [-hip * .66, visitor ? .048 : .083, visitor ? .047 : .088],
      [-hip * .39, visitor ? .057 : .089, visitor ? .055 : .096],
      [.015, visitor ? .075 : .105, visitor ? .069 : .11]
    ]);
    oval(leg, shoes, 0, -hip + .048, visitor ? .045 : .061,
      visitor ? .066 : .102, .049, visitor ? .126 : .149);
    if (visitor) for (const toe of [-1, 0, 1]) {
      oval(leg, skin, toe * .036, -hip + .028, .128, .019, .021, .058 - Math.abs(toe) * .01);
    }
    return leg;
  });
  const shoulderY = visitor ? .787 : 1.03;
  const shoulderWidth = visitor ? .193 : .32;
  const arms = [-1, 1].map(side => ({
    side,
    shoulder: new THREE.Vector3(side * shoulderWidth, shoulderY, 0),
    upper: mesh(root, new THREE.CylinderGeometry(visitor ? .041 : .079, visitor ? .061 : .103, 1, 10), clothes, 0, 0, 0),
    lower: mesh(root, new THREE.CylinderGeometry(visitor ? .026 : .061, visitor ? .042 : .079, 1, 10), clothes, 0, 0, 0),
    hand: oval(root, skin, 0, 0, 0, visitor ? .048 : .071, visitor ? .064 : .081, visitor ? .042 : .069)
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
      actor.root.rotation.y = -side * 1.15 * ease(1.38 + offset, 2.25) + side * .4 * ease(8.1, 8.9);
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
