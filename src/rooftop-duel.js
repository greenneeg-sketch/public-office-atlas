import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

const UP = new THREE.Vector3(0, 1, 0);
const ROOF_Y = 2.38;
const BLADE_LENGTH = .91;
const CLASH_TIMES = [3.1, 4.3, 5.52, 6.7, 7.72];
const DURATION = 10.35;
const ROUND_FORM = new THREE.SphereGeometry(1, 20, 14);

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .65, ...options });
}

function mesh(parent, geometry, surface, x, y, z) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function oval(parent, surface, x, y, z, w, h, d) {
  const object = mesh(parent, ROUND_FORM, surface, x, y, z);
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

// Each row is a cross section from left to right, ordered hem to neck.
function fabric(parent, surface, sections) {
  const vertices = [], triangles = [];
  const width = sections[0].length;
  sections.forEach((row, j) => row.forEach((point, i) => {
    const k = vertices.length / 3;
    vertices.push(...point);
    if (i && j) triangles.push(k-width-1, k-width, k, k-width-1, k, k-1);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return mesh(parent, g, surface, 0, 0, 0);
}

function tailor(root, suit, shirt, lapel, tie, button) {
  // Height, jacket radii, half-width of exposed shirt, lapel edge, tie width.
  const cut = [
    [.49,.28,.181,0,0,0], [.55,.283,.191,0,0,0],
    [.596,.281,.199,.072,.083,0], [.635,.279,.203,.078,.096,.045],
    [.69,.276,.207,.08,.105,.043], [.81,.277,.209,.091,.144,.035],
    [.93,.286,.196,.107,.201,.026], [.974,.294,.185,.114,.172,.022],
    [1.004,.298,.178,.12,.211,.019], [1.024,.296,.171,.122,.201,.023],
    [1.06,.268,.159,.122,.168,.041], [1.075,.216,.147,.119,.15,0],
    [1.097,.146,.125,.109,.121,0], [1.104,.115,.108,.103,.108,0]
  ];
  loft(root, suit, [[.486,.001,.001], ...cut.map(([y,w,d])=>[y,w,d]), [1.106,.001,.001]]);
  // Sample all layers on the same chest ellipse, including the folded edges.
  function panel(mat, rows, bounds, relief, side = 1) {
    fabric(root, mat, rows.map(row => {
      const [y,w,d] = row;
      const [a,b] = bounds(row);
      return Array.from({length:13}, (_,i) => {
        const u = side > 0 ? i/12 : 1-i/12;
        const x = side * (a+(b-a)*u);
        return [x, y, d*Math.sqrt(1-(x/w)**2)+relief(u,row)];
      });
    }));
  }
  loft(root, shirt, [
    [1.064,.117,.124], [1.096,.129,.131], [1.126,.117,.115], [1.13,.097,.098]
  ]);
  panel(shirt, cut.slice(2), r=>[-r[3],r[3]], ()=>.002);
  panel(tie, cut.slice(2,10), r=>[-r[5],r[5]], u=>.005+.005*Math.sin(Math.PI*u));
  panel(tie, cut.slice(9,11), r=>[-r[5],r[5]], u=>.008+.012*Math.sin(Math.PI*u));
  for (const side of [-1,1]) {
    panel(lapel, cut.slice(2), r=>[r[3]-.002,r[4]], u=>.003+.008*Math.sin(Math.PI*u), side);
    // Collar points fold down either side of the knot.
    const collar = [[.081,.082],[.06,.101],[.039,.113],[.036,.121],[.013,.119],[.066,.11],[.094,.104]];
    panel(shirt, cut.slice(7), r=>collar[cut.indexOf(r)-7], u=>.006+.017*Math.sin(Math.PI*u), side);
    panel(lapel, cut.slice(3,5), ()=>[.136,.246], u=>.003+.005*Math.sin(Math.PI*u), side);
  }
  for (const y of [.69,.761]) oval(root, button, -.111,y,.195,.012,.012,.009);
  oval(root, button, 0,.57,.198,.068,.022,.008);
}

function contour(parent, surface, points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return mesh(parent, new THREE.TubeGeometry(curve, 11, radius, 5, false), surface, 0, 0, 0);
}

function suitCharacter(root, skin, suit) {
  const shirt = material(0xe8e9e8);
  const lapel = material(0x36455b);
  const hair = material(0xc3a570);
  const hairLight = material(0xd1b787);
  const hairShadow = material(0xb79a65);
  const brows = material(0xa8825b);
  const dark = material(0x30333b);
  const mouth = material(0x935e4f);
  const lip = material(0xd99678);
  const eyeWhite = material(0xe1c8b5);
  const redTie = material(0xe21b29);
  root.scale.y = 1.11;

  tailor(root, suit, shirt, lapel, redTie, dark);
  oval(root, skin, 0, 1.117, 0, .102, .101, .098);
  const head = new THREE.Group();
  root.add(head);
  head.rotation.y = .34;
  for (const side of [-1, 1]) {
    oval(head, skin, side * .206, 1.303, -.018, .039, .075, .041);
    oval(head, lip, side * .232, 1.3, .003, .018, .045, .014);
  }
  loft(head, skin, [
    [1.119, .03, .055, .041], [1.154, .116, .137, .028], [1.208, .18, .168, .019],
    [1.314, .213, .184, .009], [1.43, .211, .171, -.009],
    [1.535, .143, .137, -.02], [1.565, .02, .022, -.02]
  ]);
  oval(head, skin, 0, 1.315, .191, .032, .064, .039).rotation.x = -.18;
  contour(head, mouth, [[-.068, 1.224, .181], [-.027, 1.217, .195],
    [.027, 1.22, .197], [.071, 1.233, .182]], .008);
  oval(head, lip, .003, 1.207, .186, .052, .01, .018);
  for (const side of [-1, 1]) {
    oval(head, eyeWhite, side * .086, 1.362, .182, .044, .019, .02).rotation.z = side * .08;
    oval(head, dark, side * .081, 1.361, .199, .014, .014, .008);
    contour(head, brows, [[side * .044, 1.363, .199], [side * .088, 1.377, .205],
      [side * .129, 1.365, .185]], .007);
    oval(head, brows, side * .084, 1.392, .178, .056, .02, .023).rotation.z = side * .16;
    oval(head, hair, side * .186, 1.433, -.036, .039, .106, .127).rotation.z = -side * .25;
    oval(head, mouth, side * .023, 1.268, .216, .013, .007, .01);
  }
  oval(head, hair, .022, 1.509, -.022, .212, .107, .182);
  oval(head, hairLight, -.052, 1.552, .099, .196, .069, .114).rotation.z = -.16;
  oval(head, hairLight, -.071, 1.529, .167, .165, .044, .062).rotation.z = -.12;
  oval(head, hair, .149, 1.452, .068, .068, .071, .097).rotation.z = .29;
  for (let strand = 0; strand < 5; strand++) {
    const rise = strand * .014;
    contour(head, strand % 2 === 0 ? hairLight : hairShadow, [
      [.138, 1.485 + rise, .139 - strand * .013], [.057, 1.55 + rise, .192 - strand * .021],
      [-.058, 1.55 + rise, .224 - strand * .024], [-.166, 1.521 + rise, .196 - strand * .022],
      [-.215, 1.507 + rise * .65, .148 - strand * .018]
    ], .009 + strand * .001);
  }
}

function greyVisitor(root, skin) {
  const eye = material(0x10181d, { roughness: .19 });
  const eyelid = material(0x4b6875);
  const ridge = material(0x708b98);
  const highlight = material(0xaac2ca, { roughness: .34 });
  const trunk = new THREE.Group();
  root.add(trunk);
  trunk.scale.set(.91,.9,.94);
  trunk.position.y = .254;
  const skull = new THREE.Group();
  root.add(skull);
  skull.rotation.y = -.34;
  skull.scale.set(.77,.79,.83);
  skull.position.y = .37;
  loft(trunk, skin, [
    [.34, .012, .016], [.395, .151, .094], [.52, .125, .087],
    [.65, .134, .092], [.76, .194, .119], [.84, .167, .101], [.89, .066, .059], [.91, .014, .015]
  ]);
  loft(trunk, skin, [
    [.82, .064, .061], [.91, .056, .057, -.009], [1.04, .062, .058, -.018],
    [1.12, .085, .076, -.019]
  ]);
  loft(skull, skin, [
    [1.03, .022, .037, .055], [1.071, .083, .091, .054], [1.141, .141, .132, .023],
    [1.252, .199, .167, -.007], [1.373, .209, .171, -.024],
    [1.477, .151, .126, -.046], [1.505, .019, .022, -.05]
  ]);
  contour(skull, eyelid, [[-.043, 1.104, .144], [-.016, 1.115, .158],
    [.018, 1.115, .158], [.043, 1.102, .144]], .006);
  oval(skull, skin, 0, 1.174, .146, .026, .043, .028);
  for (const side of [-1, 1]) {
    const socket = oval(skull, eyelid, side * .086, 1.252, .141, .09, .061, .035);
    socket.rotation.set(0, side * .34, side * .28);
    const blackEye = oval(skull, eye, side * .085, 1.254, .162, .076, .048, .032);
    blackEye.rotation.copy(socket.rotation);
    oval(skull, highlight, side * .073, 1.271, .19, .022, .008, .006).rotation.z = side * .24;
    contour(skull, ridge, [[side * .027, 1.271, .161], [side * .085, 1.311, .164],
      [side * .145, 1.285, .143]], .013);
    contour(skull, ridge, [[side * .044, 1.223, .159], [side * .099, 1.215, .157],
      [side * .159, 1.244, .1]], .008);
    oval(skull, ridge, side * .036, 1.334, .145, .059, .015, .013).rotation.z = side * .23;
    oval(skull, eyelid, side * .174, 1.178, .047, .01, .023, .017).rotation.z = side * .2;
    oval(skull, eyelid, side * .015, 1.151, .166, .013, .008, .01);
    oval(trunk, skin, side * .077, .757, .083, .092, .1, .05);
    contour(trunk, ridge, [[side * .041, .925, .05], [side * .034, .85, .07],
      [side * .081, .815, .095], [side * .149, .81, .079]], .013);
    contour(trunk, ridge, [[side * .105, .719, .079], [side * .083, .665, .092],
      [side * .047, .638, .094]], .009);
    oval(trunk, ridge, side * .046, .598, .073, .048, .052, .025);
  }
}

function fighterHand(root, skin, visitor, armed) {
  const hand = new THREE.Group();
  root.add(hand);
  oval(hand, skin, 0, 0, 0, visitor ? .043 : .064, visitor ? .06 : .076, visitor ? .039 : .065);
  if (visitor) {
    for (let i = -1; i <= 1; i++) {
      const length = armed ? .073 : .11;
      contour(hand, skin, [[i * .022, .02, .003], [i * .029, length * .78, .012],
        [i * .035, length, armed ? .033 : .005]], .009);
    }
    contour(hand, skin, [[-.022, -.011, .013], [-.047, .02, .025], [-.044, .052, .034]], .011);
  } else {
    oval(hand, skin, -.041, .027, .024, .029, .041, .027);
  }
  return hand;
}

function fighter(stage, visitor) {
  const root = new THREE.Group();
  stage.add(root);
  const skin = material(visitor ? 0x78929e : 0xe3ac89, { roughness: visitor ? .51 : .69 });
  const clothes = visitor ? skin : material(0x283449);
  const shoes = visitor ? skin : material(0x222932);
  if (visitor) greyVisitor(root, skin);
  else suitCharacter(root, skin, clothes);

  const hip = visitor ? .614 : .53;
  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group();
    leg.position.set(side * (visitor ? .079 : .123), hip, 0);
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
  const shoulderY = visitor ? .962 : 1.004;
  const shoulderWidth = visitor ? .163 : .272;
  const cuff = visitor ? null : material(0xe8e9e8);
  for (const side of [-1,1]) {
    const radius = visitor ? .059 : .098;
    oval(root, clothes, side * shoulderWidth, shoulderY, 0, radius, radius, radius);
  }
  const elbowRadius = visitor ? .042 : .079;
  const arms = [-1, 1].map(side => ({
    side,
    shoulder: new THREE.Vector3(side * shoulderWidth, shoulderY, 0),
    joint: oval(root, clothes, 0, 0, 0, elbowRadius, elbowRadius, elbowRadius),
    upper: mesh(root, new THREE.CylinderGeometry(visitor ? .041 : .079, visitor ? .061 : .103, 1, 10), clothes, 0, 0, 0),
    lower: mesh(root, new THREE.CylinderGeometry(visitor ? .026 : .061, visitor ? .042 : .079, 1, 10), clothes, 0, 0, 0),
    cuff: cuff ? mesh(root, new THREE.CylinderGeometry(.061, .063, .038, 12), cuff, 0, 0, 0) : null,
    hand: fighterHand(root, skin, visitor, side === 1)
  }));
  return { root, legs, arms, sword: makeBlade(root, visitor ? 0x9af83f : 0x34aafa) };
}

// 코드로 만든 인물의 관절은 그대로 두고 겉모습만 블렌더 모델로 바꾼다.
function dressFighter({ root, legs, arms, sword }, joints, visitor) {
  const parts = name => joints.get(`${visitor ? 'grey' : 'suit'}-${name}`);
  const joined = new Set([...legs, sword.group, ...arms.flatMap(arm => [arm.joint, arm.upper, arm.lower, arm.hand])]);
  root.remove(...root.children.filter(child => !joined.has(child)));
  wearFigure(root, parts('body'));
  const head = new THREE.Group();
  head.position.y = visitor ? 1.39 : 1.322;
  head.rotation.y = visitor ? -.34 : .34;
  head.scale.setScalar(visitor ? 1 : 1.85);
  root.add(head);
  wearFigure(head, parts('head'));
  for (const leg of legs) {
    leg.clear();
    wearFigure(leg, parts('leg'));
  }
  for (const arm of arms) {
    for (const [limb, name] of [[arm.joint, 'elbow'], [arm.upper, 'upper'], [arm.lower, 'lower']]) {
      const cover = new THREE.Group();
      cover.position.copy(limb.position);
      cover.quaternion.copy(limb.quaternion);
      if (name !== 'elbow') cover.scale.copy(limb.scale);
      wearFigure(cover, parts(name));
      root.remove(limb);
      root.add(cover);
      arm[{ elbow: 'joint' }[name] ?? name] = cover;
    }
    arm.cuff = null;
    arm.hand.clear();
    wearFigure(arm.hand, parts(arm.side === 1 ? 'fist' : 'palm'));
  }
}

export function createRooftopDuel(building) {
  const stage = new THREE.Group();
  stage.visible = false;
  building.add(stage);
  const actors = [fighter(stage, false), fighter(stage, true)];
  let fetching;
  const fetchModel = () => fetching ??= loadFigure('duel.glb')
    .then(joints => actors.forEach((actor, index) => dressFighter(actor, joints, index === 1)))
    .catch(error => console.warn('옥상 대결 모델을 불러오지 못해 기본 모델을 보여줍니다.', error));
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
      const recoil = pulse * combat;
      actor.root.position.set(side * (spread + recoil * .13), lift + down, -2.33 + 1.54 * landingZ - 1.6 * retreat);
      actor.root.rotation.y = -side * .76 * ease(1.38 + offset, 2.25) + side * .4 * ease(8.1, 8.9);
      actor.root.rotation.x = -recoil * .09;   // 맞부딪힐 때 뒤로 젖혀진다
      actor.root.rotation.z = side * recoil * .05;
      const landSquash = Math.exp(-Math.pow((jump - 1) * 6, 2)) * .07
        + Math.exp(-Math.pow((retreat - 1) * 6, 2)) * .07;
      actor.root.scale.set(1 + landSquash * .5, 1 - landSquash, 1 + landSquash * .5);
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
          direction.lerp(UP, .30 + (1 - pulse * combat) * .33).normalize();
          // Both blades cross at the same stage point on each beat, with the grip in front of the chest.
          const contact = localTarget.clone().addScaledVector(direction, -BLADE_LENGTH * .60);
          hand.lerp(contact, pulse * combat);
          actor.sword.group.position.copy(hand);
          actor.sword.group.quaternion.setFromUnitVectors(UP, direction);
        }
        elbow.copy(arm.shoulder).lerp(hand, .51);
        elbow.x += arm.side * .09;
        elbow.y -= .09;
        arm.joint.position.copy(elbow);
        link(arm.upper, arm.shoulder, elbow);
        link(arm.lower, elbow, hand);
        arm.hand.position.copy(hand);
        arm.hand.quaternion.copy(arm.lower.quaternion);
        if (arm.cuff) {
          arm.cuff.position.copy(hand).lerp(elbow, .11);
          arm.cuff.quaternion.copy(arm.lower.quaternion);
        }
      }
      actor.sword.blade.scale.y = THREE.MathUtils.smoothstep(age, 1.35, 1.92) * (1 - ease(8.05, 8.47));
      const flicker = .92 + .08 * Math.sin(elapsed * 47 + i * 9) + pulse * .25;
      actor.sword.blade.scale.x = actor.sword.blade.scale.z = flicker;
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
      const droop = flashAge * flashAge * 2.4;   // 불꽃이 중력으로 처진다
      const tail = v.map(value => value * reach), head2 = v.map(value => value * (reach + .12 * fade));
      tail[1] -= droop; head2[1] -= droop * 1.15;
      sparkArray.set(tail.concat(head2), i * 6);
    }
    sparkGeometry.attributes.position.needsUpdate = true;
  }

  function play(time) {
    if (startedAt !== null) return;
    fetchModel();
    startedAt = time;
    stage.visible = true;
    pose(0);
  }

  return {
    get active() { return startedAt !== null; },
    // 지금까지 맞부딪친 횟수(소리용)
    blows(time) { return startedAt === null ? 0 : CLASH_TIMES.filter(beat => beat <= time - startedAt).length; },
    play,
    update(time, allowAuto, steady = false) {
      if (time >= nextAt - 9 && !steady) fetchModel();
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
