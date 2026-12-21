import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
const face = new THREE.IcosahedronGeometry(1, 1);
const paint = color => new THREE.MeshStandardMaterial({ color, roughness: .83 });
const dark = paint(0x263743), gear = paint(0x22323b), shoes = paint(0x313737);
const paper = paint(0xd4d4c4), lens = paint(0x7c9da4);
const cycle = 35;
const roundLength = 75;
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);

function piece(parent, geometry, material, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function makeReporter({ color, skin, hair, camera, notebook, speaker = false }) {
  const person = new THREE.Group();
  const jacket = paint(color), skinTone = paint(skin);
  piece(person, box, jacket, [0, .56, 0], [.244, .328, .163]);
  piece(person, box, paper, [0, .655, .088], [.067, .123, .021]);
  const head = new THREE.Group();
  head.position.set(0, .824, 0);
  person.add(head);
  piece(head, face, skinTone, [0, 0, 0], [.098, .105, .092]);
  piece(head, face, paint(hair), [0, .048, -.014], [.103, .070, .094]);
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * .133, .65, 0);
    person.add(arm);
    piece(arm, box, jacket, [0, -.101, 0], [.068, .218, .076]);
    piece(arm, face, skinTone, [0, -.224, .008], [.039, .047, .037]);
    arms.push(arm);
    const leg = new THREE.Group();
    leg.position.set(side * .064, .365, 0);
    person.add(leg);
    piece(leg, box, dark, [0, -.167, 0], [.100, .331, .094]);
    piece(leg, box, shoes, [0, -.333, .033], [.110, .064, .161]);
    legs.push(leg);
  }
  const equipment = new THREE.Group();
  if (camera) {
    equipment.position.set(-.127, .717, .10);
    person.add(equipment);
    piece(equipment, box, gear, [0, 0, 0], [.143, .144, .258]);
    piece(equipment, box, lens, [0, .014, .157], [.091, .090, .082]);
    piece(equipment, box, gear, [0, .096, -.023], [.057, .065, .114]);
  } else {
    arms[1].add(equipment);
    equipment.position.set(0, -.217, .046);
    if (notebook) {
      piece(equipment, box, paper, [.008, 0, .055], [.088, .025, .112]);
    } else {
      piece(equipment, box, gear, [0, -.028, .013], [.030, .097, .033]);
      piece(equipment, face, gear, [0, -.081, .013], [.047, .043, .048]);
    }
    if (!speaker) piece(person, box, gear, [-.168, .411, -.039], [.103, .168, .204]);
  }
  return { person, head, arms, legs, equipment, camera, notebook };
}

function aim(object, x, z) {
  object.rotation.y = Math.atan2(x - object.position.x, z - object.position.z);
}

function makeTripod(parent) {
  const rig = new THREE.Group();
  parent.add(rig);
  for (let side = 0; side < 3; side++) {
    const mount = new THREE.Group();
    mount.rotation.y = side * Math.PI * 2 / 3;
    const leg = piece(mount, cylinder, gear, [0, .32, .105], [.018, .66, .018]);
    leg.rotation.x = -.31;
    rig.add(mount);
  }
  piece(rig, box, gear, [0, .69, 0], [.14, .135, .215]);
  piece(rig, box, lens, [0, .704, .129], [.084, .085, .061]);
  return rig;
}

function makePressVan(stage) {
  const van = new THREE.Group();
  van.name = 'satellite-press-van';
  stage.add(van);
  const white = paint(0xe7ece5), stripe = paint(0x2b7587), glass = paint(0x3b6776);
  const warm = new THREE.MeshBasicMaterial({ color: 0xffdfa1 });
  piece(van, box, white, [0, .365, -.24], [.70, .51, 1.10]);
  piece(van, box, white, [0, .255, .41], [.70, .32, .48]);
  const windshield = piece(van, box, glass, [0, .459, .405], [.62, .225, .052]);
  windshield.rotation.x = -.31;
  piece(van, box, stripe, [0, .248, -.19], [.711, .115, 1.06]);
  const wheels = [];
  for (const x of [-.32, .32]) {
    for (const z of [-.52, .38]) {
      const axle = new THREE.Group();
      axle.position.set(x, .128, z);
      const wheel = piece(axle, cylinder, dark, [0, 0, 0], [.125, .10, .125]);
      wheel.rotation.z = Math.PI / 2;
      piece(axle, box, white, [Math.sign(x) * .054, 0, 0], [.012, .07, .07]);
      van.add(axle);
      wheels.push(axle);
    }
    piece(van, box, warm, [x * .82, .27, .661], [.095, .042, .016]);
  }
  const antenna = new THREE.Group();
  antenna.position.set(0, .62, -.18);
  van.add(antenna);
  piece(antenna, box, gear, [0, .12, 0], [.055, .26, .055]);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(.13, .029),
    new THREE.Vector2(.23, .080), new THREE.Vector2(.29, .148)
  ], 18), new THREE.MeshStandardMaterial({ color: 0xe3ece5, roughness: .6, side: THREE.DoubleSide }));
  bowl.rotation.x = .58;
  bowl.position.y = .285;
  antenna.add(bowl);
  piece(antenna, box, gear, [0, .43, .095], [.049, .080, .045]);

  return (phase, visible, steady) => {
    van.visible = visible;
    if (!visible) return;
    const arriving = smoothstep(phase, 0, 5.0), leaving = smoothstep(phase, 15.5, 20.2);
    van.position.set(lerp(lerp(-5.1, 5.12, arriving), 9.0, leaving), .045, 8.60);
    van.rotation.y = Math.PI / 2;
    for (const wheel of wheels) wheel.rotation.x = -van.position.x / .125;
    const raised = smoothstep(phase, 5.4, 8.0) * (1 - smoothstep(phase, 14.3, 16.0));
    antenna.scale.set(1, .16 + .84 * raised, 1);
    antenna.rotation.y = steady ? 0 : Math.sin(phase * .67) * raised * .36;
  };
}

function observerTeam(stage, name, points, court) {
  const group = new THREE.Group();
  group.name = name;
  stage.add(group);
  const team = [
    { color: court ? 0x746582 : 0xa85b43, skin: 0xdca184, hair: 0x302b29 },
    { color: 0x4d728b, skin: 0xbf866d, hair: 0x48332b, camera: true },
    { color: 0x526f5a, skin: 0xc99270, hair: 0x242a30, notebook: true }
  ].map(makeReporter);
  for (const member of team) group.add(member.person);
  const rig = court ? makeTripod(group) : null;
  if (rig) rig.position.set(points[1].x + .22, .055, points[1].y - .32);

  return (phase, visible, steady) => {
    group.visible = visible;
    if (!visible) return;
    const ready = court ? 7 : 3.7;
    const wrap = court ? 15.2 : 13.5;
    const target = points[0];
    for (const [i, { person, legs, arms, head, equipment, camera }] of team.entries()) {
      const preparation = smoothstep(phase - i * .19, -2, .12) * .27;
      const travel = steady ? 1 : lerp(preparation, 1, smoothstep(phase - i * .25, .35, ready))
        * (1 - smoothstep(phase + i * .22, wrap, wrap + 3.6));
      const walk = !steady && travel > .01 && travel < .99;
      const talking = steady ? 1 : smoothstep(phase, ready, ready + .85) * (1 - smoothstep(phase, wrap - .75, wrap));
      const swing = walk ? Math.sin(phase * 9.8 + i * .65) * .42 : 0;
      const local = points[i];
      person.position.set(local.x + (court ? -1.08 : 1.05) * (1 - travel),
        .057 + Math.abs(swing) * .045, local.y + (1 - travel) * (court ? .58 : .43));
      const cameraPoint = points[1];
      if (walk) {
        const motion = phase >= wrap ? -1 : 1;
        aim(person, person.position.x + (court ? 1.08 : -1.05) * motion,
          person.position.z - (court ? .58 : .43) * motion);
      } else {
        aim(person, court ? target.x + .45 : i === 0 ? cameraPoint.x : target.x,
          court ? target.y - 1.50 : i === 0 ? cameraPoint.y : target.y);
      }
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = camera ? -.75 * talking - swing : -swing;
      arms[1].rotation.x = -.38 * swing - talking * (camera ? .74 : 1.34)
        + (!steady && i === 0 ? Math.sin(phase * 5.2) * talking * .14 : 0);
      head.rotation.z = !steady ? Math.sin(phase * 3.4 + i) * .075 * talking : 0;
      if (camera) equipment.visible = !court || travel < .95;
    }
    if (rig) {
      rig.visible = phase > 6.4 && phase < 16.0;
      aim(rig, target.x + .38, target.y - 1.95);
      rig.scale.y = .42 + .58 * smoothstep(phase, 6.4, 7.75);
    }
  };
}

function routePoints(southPath, northPath, bridge, southPlaza, northPlaza) {
  const points = [new THREE.Vector3(southPlaza.x, .057, southPlaza.y)];
  for (const p of southPath.getSpacedPoints(32).reverse())
    points.push(new THREE.Vector3(p.x, Math.max(.057, bridge.walkHeightAt(p.y)), p.y));
  for (let i = 1; i < 38; i++) {
    const z = lerp(bridge.southLanding.y - .14, bridge.northLanding.y + .14, i / 38);
    points.push(new THREE.Vector3(bridge.x, bridge.walkHeightAt(z), z));
  }
  for (const p of northPath.getSpacedPoints(32))
    points.push(new THREE.Vector3(p.x, Math.max(.057, bridge.walkHeightAt(p.y)), p.y));
  points.push(new THREE.Vector3(northPlaza.x, .057, northPlaza.y));
  let length = 0;
  return points.map((point, i) => {
    if (i) length += point.distanceTo(points[i - 1]);
    return { point, length };
  });
}

function makeBlueHouseCrew(stage, { southPath, northPath, bridge, southPlaza, northPlaza, house, doorway, speakerPoint }) {
  const group = new THREE.Group();
  group.name = 'hangang-press-crew';
  stage.add(group);
  const crew = [
    { color: 0xa4483d, skin: 0xc39374, hair: 0x322a24 },
    { color: 0x4e8291, skin: 0xb58162, hair: 0x3a2a26, camera: true },
    { color: 0x776087, skin: 0xe0ab87, hair: 0x442d27, notebook: true }
  ].map(makeReporter);
  for (const { person } of crew) group.add(person);
  const speaker = makeReporter({ color: 0x363e54, skin: 0xcf9f82, hair: 0x332b29, notebook: true, speaker: true });
  speaker.person.name = 'fictional-briefing-speaker';
  speaker.equipment.visible = false;
  group.add(speaker.person);
  const cameras = [-1, 1].map(side => {
    const rig = makeTripod(group);
    rig.name = 'briefing-tripod';
    rig.position.set(northPlaza.x + side * .84, .055, northPlaza.y + .29);
    return rig;
  });

  const route = routePoints(southPath, northPath, bridge, southPlaza, northPlaza);
  const length = route.at(-1).length;
  const sample = new THREE.Vector3(), ahead = new THREE.Vector3(), tangent = new THREE.Vector3();
  function at(distance, target) {
    const index = route.findIndex(({ length }) => length >= distance);
    if (index <= 0) return target.copy(route[index === 0 ? 0 : route.length - 1].point);
    const a = route[index - 1], b = route[index];
    return target.lerpVectors(a.point, b.point, (distance - a.length) / (b.length - a.length));
  }

  return function updateBlueHouse(time, dt, show, briefing) {
    group.visible = show && bridge.hitAt === null;
    if (!group.visible) return;
    const speaking = briefing && time > 13.25 && time < 19.4;
    speaker.person.visible = speaking;
    const entry = smoothstep(time, 13.25, 14.8) * (1 - smoothstep(time, 17.9, 19.4));
    const subject = speaker.person.position;
    subject.set(lerp(doorway.x, speakerPoint.x, entry), lerp(.44, .15, entry),
      lerp(doorway.y, speakerPoint.y, entry));
    if (speaking) {
      aim(speaker.person, northPlaza.x, northPlaza.y);
      const step = Math.sin(time * 11) * .34 * (1 - smoothstep(entry, .81, .99));
      speaker.legs[0].rotation.x = step;
      speaker.legs[1].rotation.x = -step;
      speaker.arms[1].rotation.x = Math.sin(time * 4.9) * .22 * entry - .34 * entry;
    }
    for (const rig of cameras) {
      rig.visible = briefing && time > 12.4 && time < 19.9;
      rig.scale.y = .40 + .6 * smoothstep(time, 12.4, 13.35);
      aim(rig, subject.x, subject.z);
    }

    for (const [index, member] of crew.entries()) {
      const { person, head, arms, legs, equipment, camera, notebook } = member;
      const phase = THREE.MathUtils.euclideanModulo(time - index * .69 + cycle, cycle);
      const outbound = phase >= 2.4 && phase < 12.5;
      const homebound = phase >= 18.3 && phase < 29.7;
      const reporting = phase >= 12.5 && phase < 18.3;
      const progress = outbound ? (phase - 2.4) / 10.1
        : homebound ? 1 - (phase - 18.3) / 11.4 : reporting ? 1 : 0;
      const distance = progress * length;
      at(distance, sample);
      at(Math.min(length, distance + .17), ahead);
      at(Math.max(0, distance - .17), tangent);
      tangent.subVectors(ahead, tangent).normalize();
      const onBridge = Math.abs(sample.x - bridge.x) < .30 && sample.z > bridge.northLanding.y
        && sample.z < bridge.southLanding.y;
      const side = (index - 1) * (onBridge ? .115 : .265);
      sample.x += tangent.z * side;
      sample.z -= tangent.x * side;
      const spread = smoothstep(progress, .90, 1);
      sample.x = lerp(sample.x, northPlaza.x + (index - 1) * .47, spread);
      sample.z = lerp(sample.z, northPlaza.y + (camera ? .16 : 0), spread);
      const walk = outbound || homebound;
      const stride = distance * (homebound ? -7.6 : 7.6) + index * .7;
      const swing = walk ? Math.sin(stride) : 0;
      person.position.copy(sample);
      person.position.y += Math.abs(swing) * .023;
      const faceTo = reporting
        ? Math.atan2((speaking ? subject.x : house.x) - sample.x, (speaking ? subject.z : house.z) - sample.z)
        : Math.atan2(tangent.x, tangent.z) + (homebound ? Math.PI : 0);
      const angle = THREE.MathUtils.euclideanModulo(faceTo - person.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
      person.rotation.y += angle * (1 - Math.exp(-12 * dt));
      head.rotation.x = reporting ? Math.sin(phase * 4.7 + index) * .11 : 0;
      const record = reporting ? smoothstep(phase, 12.5, 13.15) * (1 - smoothstep(phase, 17.74, 18.3)) : 0;
      legs[0].rotation.x = swing * .47;
      legs[1].rotation.x = -swing * .47;
      arms[0].rotation.x = camera ? -.93 * record - swing * .18 : -swing * .42;
      arms[1].rotation.x = (notebook ? -1.20 : camera ? -.83 : -1.38) * record + swing * .38;
      if (camera) equipment.rotation.y = speaking ? 0 : (Math.sin(phase * 2.1) * .14) * record;
    }
  };
}

export function createPressRotation(stage, options) {
  const assembly = observerTeam(stage, 'assembly-press-team', options.assemblyPositions, false);
  const court = observerTeam(stage, 'court-press-team', options.courtPositions, true);
  const van = makePressVan(stage);
  const blueHouse = makeBlueHouseCrew(stage, options);
  let age = 0, last = null;
  return function updatePressRotation(time, show, steady) {
    const dt = Math.min(.05, Math.max(0, time - (last ?? time)));
    last = time;
    if (show && !steady) age += dt;
    const phase = steady ? 8 : age % roundLength;
    const briefing = !steady && Math.floor(age / roundLength) % 3 === 0;
    // Each desk gets a turn. The incoming team can prepare while the other wraps.
    assembly(phase < 18 ? phase : phase - roundLength, show && (phase < 18 || phase > 72.2), steady);
    court(phase - 18, show && phase >= 16.1 && phase < 40, steady);
    van(phase - 18, show && phase >= 18 && phase < 38.5, steady);
    blueHouse(phase - 40, dt, show && phase >= 40, briefing);
  };
}
