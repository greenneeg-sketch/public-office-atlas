import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
const face = new THREE.IcosahedronGeometry(1, 1);
const paint = color => new THREE.MeshStandardMaterial({ color, roughness: .83 });
const dark = paint(0x263743), gear = paint(0x22323b), shoes = paint(0x313737);
const paper = paint(0xd4d4c4), lens = paint(0x7c9da4);
const cycle = 35;

function piece(parent, geometry, material, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function makeReporter({ color, skin, hair, camera, notebook }) {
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
    piece(person, box, gear, [-.168, .411, -.039], [.103, .168, .204]);
  }
  return { person, head, arms, legs, equipment, camera, notebook };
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

export function createPressCrew(stage, { southPath, northPath, bridge, southPlaza, northPlaza, house }) {
  const group = new THREE.Group();
  group.name = 'hangang-press-crew';
  stage.add(group);
  const crew = [
    { color: 0xa4483d, skin: 0xc39374, hair: 0x322a24 },
    { color: 0x4e8291, skin: 0xb58162, hair: 0x3a2a26, camera: true },
    { color: 0x776087, skin: 0xe0ab87, hair: 0x442d27, notebook: true }
  ].map(makeReporter);
  for (const { person } of crew) group.add(person);

  const route = routePoints(southPath, northPath, bridge, southPlaza, northPlaza);
  const length = route.at(-1).length;
  const sample = new THREE.Vector3(), ahead = new THREE.Vector3(), tangent = new THREE.Vector3();
  function at(distance, target) {
    const index = route.findIndex(({ length }) => length >= distance);
    if (index <= 0) return target.copy(route[index === 0 ? 0 : route.length - 1].point);
    const a = route[index - 1], b = route[index];
    return target.lerpVectors(a.point, b.point, (distance - a.length) / (b.length - a.length));
  }

  let age = 0, last = null;
  return function updatePressCrew(time, show, steady) {
    const dt = Math.min(.05, Math.max(0, time - (last ?? time)));
    last = time;
    group.visible = show && bridge.hitAt === null;
    if (!group.visible) return;
    if (!steady) age += dt;

    for (const [index, member] of crew.entries()) {
      const { person, head, arms, legs, equipment, camera, notebook } = member;
      const phase = steady ? 15.5 : THREE.MathUtils.euclideanModulo(age - index * .69 + cycle, cycle);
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
      const swing = walk && !steady ? Math.sin(stride) : 0;
      person.position.copy(sample);
      person.position.y += Math.abs(swing) * .023;
      const faceTo = reporting ? Math.atan2(house.x - sample.x + side, house.z - sample.z)
        : Math.atan2(tangent.x, tangent.z) + (homebound ? Math.PI : 0);
      const angle = THREE.MathUtils.euclideanModulo(faceTo - person.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
      person.rotation.y += angle * (steady ? 1 : 1 - Math.exp(-12 * dt));
      head.rotation.x = reporting && !steady ? Math.sin(phase * 4.7 + index) * .11 : 0;
      const record = reporting ? smoothstep(phase, 12.5, 13.15) * (1 - smoothstep(phase, 17.74, 18.3)) : 0;
      legs[0].rotation.x = swing * .47;
      legs[1].rotation.x = -swing * .47;
      arms[0].rotation.x = camera ? -.93 * record - swing * .18 : -swing * .42;
      arms[1].rotation.x = (notebook ? -1.20 : camera ? -.83 : -1.38) * record + swing * .38;
      if (camera) equipment.rotation.y = steady ? 0 : (Math.sin(phase * 2.1) * .14) * record;
    }
  };
}
