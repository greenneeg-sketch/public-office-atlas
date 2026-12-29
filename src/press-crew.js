import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { crewPose, ridePose } from './crew-pose.js?v=shots';
import { vanSeat } from './street-motion.js?v=door';
import { cameraLamp, roomLamp, createFigure, wearGear } from './press-figure.js?v=shots';
import { bay, createFieldEditor, spots, strip } from './field-editor.js?v=shots';
import { createStairEditor } from './stair-editor.js?v=shots';
import { handAt, talks, vanDay, vanStays, vanWaits, visitShape, visitTimes } from './field-edit-plan.js?v=shots';
import { extend } from './extend.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
const paint = color => new THREE.MeshStandardMaterial({ color, roughness: .83 });
const dark = paint(0x263743), gear = paint(0x22323b);
const shiftLength = 38;
const footHeight = .057;
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);

function piece(parent, geometry, material, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

const tallyGlow = new THREE.MeshBasicMaterial({ color: 0xff3324, toneMapped: false });
const cameraLight = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
const tallyGlass = paint(0x752820);

const signatureWidth = 384, signatureHeight = 162;
function signatureMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = signatureWidth;
  canvas.height = signatureHeight;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({
    map, transparent: true, alphaTest: .03, depthWrite: false, toneMapped: false
  });
}
const vehicleSignature = signatureMaterial();
const equipmentSignature = signatureMaterial();
const signatureImage = new Image();
signatureImage.addEventListener('load', () => {
  const width = signatureWidth * .88;
  const height = width * signatureImage.naturalHeight / signatureImage.naturalWidth;
  const x = (signatureWidth - width) / 2, y = (signatureHeight - height) / 2;
  for (const material of [vehicleSignature, equipmentSignature]) {
    const ctx = material.map.image.getContext('2d');
    ctx.drawImage(signatureImage, x, y, width, height);
    if (material === equipmentSignature) {
      // The wordmark starts right of the circular symbol, which keeps its original colors.
      const wordmarkX = x + width * .45;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wordmarkX, 0, signatureWidth - wordmarkX, signatureHeight);
    }
    material.map.needsUpdate = true;
  }
}, { once: true });
signatureImage.src = new URL('../assets/sbs-signature.svg', import.meta.url).href;

function pressSignature(parent, width, x, y, z, yaw = 0, material = equipmentSignature) {
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(width, width * signatureHeight / signatureWidth), material);
  badge.name = 'sbs-signature';
  badge.position.set(x, y, z);
  badge.rotation.y = yaw;
  parent.add(badge);
}

// 차는 코드로 만든 모양을 먼저 세우고, 블렌더 모델을 불러오면 바꿔 입힌다.
const vanFigure = loadFigure('press-van.glb');
const keepBasic = error => console.warn('기자단 모델을 불러오지 못해 기본 모델을 보여줍니다.', error);

// 표지판은 블렌더 모델에 비워 둔 자리에 붙인다. 켜진 촬영 표시등만 따로 껐다 켠다.
function finishCamera(equipment) {
  pressSignature(equipment, .080, .0458, -.002, -.022, Math.PI / 2);
  pressSignature(equipment, .080, -.0458, -.002, -.010, -Math.PI / 2);
  const tally = new THREE.Group();
  tally.name = 'camera-tally';
  tally.visible = false;
  for (const [at, size] of [[[.030, .040, .087], [.012, .008, .006]], [[.100, .081, .070], [.010, .005, .012]]]) {
    piece(equipment, box, tallyGlass, at, size);
    piece(tally, box, tallyGlow, at, size.map(value => value * 1.12));
  }
  piece(tally, box, cameraLight, [0, .125, .0965], [.034, .020, .003]);   // 촬영 중에 켜지는 위 조명
  equipment.add(tally);
  return tally;
}

const crewSize = .92;      // 차와 건물에 견주어 사람이 너무 커 보이지 않게 줄인다
function makeReporter({ role, stature = 1, ...look }) {
  const member = createFigure({ role, ...look });
  const { person, equipment } = member;
  person.scale.setScalar(crewSize * stature);
  if (role === 'microphone') {
    equipment.name = 'reporter-microphone';
    for (const side of [-1, 1]) {
      pressSignature(equipment, .060, side * .0316, .058, 0, side * Math.PI / 2);
      pressSignature(equipment, .060, 0, .058, side * .0316, side < 0 ? Math.PI : 0);
    }
  }
  member.tally = role === 'camera' ? finishCamera(equipment) : null;
  member.pose = (state, shape) => member.apply(shape ?? crewPose(role, state));
  member.pose({});
  return member;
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
    const leg = new THREE.Group();
    leg.position.y = .605;
    wearGear(leg, 'tripod-leg');
    mount.add(leg);
    rig.add(mount);
  }
  const camera = new THREE.Group();
  camera.name = 'tripod-camera';
  camera.position.y = .745;
  rig.add(camera);
  wearGear(camera, 'camera');
  const head = new THREE.Group();
  head.position.set(0, -.066, .010);
  camera.add(head);
  wearGear(head, 'tripod-head');
  finishCamera(camera);
  return rig;
}

function deployTripod(rig, amount, recording) {
  rig.visible = amount > .001;
  rig.scale.y = lerp(.62, 1, amount);
  for (let i = 0; i < 3; i++) rig.children[i].children[0].rotation.x = lerp(-.04, -.36, amount);
  rig.children[3].getObjectByName('camera-tally').visible = recording;
}

const roofY = .968, hinge = [.335, 0, .47], wheelAt = [.15, .565, .375];   // scripts/blender/vehicles.py와 같다
const mastRest = .11, mastLift = .36, dishTilt = 1.02;
function makePressVan(stage, { approach, departure, turnaround }) {
  const van = new THREE.Group();
  van.name = 'satellite-press-van';
  stage.add(van);
  const white = paint(0xe7ece5), stripe = paint(0x005192), glass = paint(0x3b6776);
  const warm = new THREE.MeshBasicMaterial({ color: 0xffdfa1 });
  const brake = [new THREE.MeshBasicMaterial({ color: 0xff3b29, toneMapped: false }), paint(0x7c2823)];
  const rearLights = [], lamps = [];
  piece(van, box, white, [0, .555, -.37], [.70, .85, .83]);
  piece(van, box, white, [0, .315, .35], [.70, .37, .60]);
  const windshield = piece(van, box, glass, [0, .735, .28], [.62, .47, .46]);
  piece(van, box, stripe, [0, .248, -.19], [.711, .115, 1.06]);
  const signs = [-1, 1].map(side => {
    pressSignature(van, .64, side * .356, .655, -.37, side * Math.PI / 2, vehicleSignature);
    return van.children.at(-1);
  });
  pressSignature(van, .42, 0, .68, -.795, Math.PI, vehicleSignature);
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
    lamps.push(piece(van, box, warm, [x * .82, .27, .661], [.095, .042, .016]));
    rearLights.push(piece(van, box, brake[1], [x * .84, .30, -.797], [.078, .059, .016]));
  }
  const antenna = new THREE.Group();
  antenna.name = 'van-antenna';
  antenna.position.set(0, roofY, -.18);
  van.add(antenna);
  // 받침 위로 기둥이 솟고, 기둥 끝에서 접시가 일어선다.
  const mast = new THREE.Group(), dish = new THREE.Group();
  mast.position.y = mastRest;
  dish.position.y = .055;
  mast.add(dish);
  antenna.add(mast);
  piece(antenna, box, gear, [0, .055, 0], [.10, .11, .10]);
  piece(mast, box, gear, [0, -.18, 0], [.055, .43, .055]);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, .012), new THREE.Vector2(.13, .041),
    new THREE.Vector2(.23, .092), new THREE.Vector2(.29, .160)
  ], 18), new THREE.MeshStandardMaterial({ color: 0xe3ece5, roughness: .6, side: THREE.DoubleSide }));
  dish.add(bowl);
  piece(dish, box, gear, [0, .13, 0], [.02, .22, .02]);

  // 앞자리: 왼쪽 문은 여닫고, 핸들은 바퀴를 따라 돈다. 유리 너머로 운전하는 사람이 보인다.
  const door = new THREE.Group(), steering = new THREE.Group();
  door.position.set(...hinge); steering.position.set(...wheelAt);
  van.add(door, steering);
  const clear = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .2, transparent: true, opacity: .26, depthWrite: false });
  const rimAxis = new THREE.Vector3(0, -.5, .87);
  const driver = makeReporter({ role: 'speaker', wear: ['body-vest', 'head-b', 'hair-crop', 'sneaker'], jacket: 0x2f4d66, lapel: 0x263f54, sleeve: 0x8d9aa3, pants: 0x30363c, skin: 0xcf9a7b, hair: 0x2b2624, stature: .97 });
  driver.person.name = 'van-driver';
  van.add(driver.person);
  let beside = 0, turned = 0, lastYaw = null;
  // 직접 몰면 원래 운전하던 사람은 옆자리로 옮겨 앉는다.
  function seatDriver(steer, time) {
    driver.person.position.set(vanSeat.x * (1 - 2 * beside), vanSeat.y, vanSeat.z);
    driver.pose(null, ridePose({ steer, driver: beside < .5, time }));
    driver.head.rotation.y = beside > .5 ? Math.sin(time * .5) * .25 : -steer * .3;
    steering.quaternion.setFromAxisAngle(rimAxis, steer);
  }
  seatDriver(0, 0);

  vanFigure.then(joints => {
    if (!joints.has('door')) throw new Error('앞문이 나뉘지 않은 예전 모델');
    van.remove(...van.children.filter(part => part.isMesh && !part.material.map && !rearLights.includes(part) && !lamps.includes(part)));
    // 오른쪽 옆문은 위로 열리고, 상표가 문과 함께 움직인다
    const awning = van.getObjectByName('van-awning');
    if (joints.has('awning')) {
      const liner = joints.get('awning').find(({ look }) => look === 'steel').material.clone();
      wearFigure(awning, joints.get('awning'), { lamp: strip, steel: bay(liner) });
      awning.attach(signs[0]);
    }
    for (const [group, name] of [[van, 'van'], [door, 'door'], [steering, 'steer']])
      for (const mesh of wearFigure(group, joints.get(name), { glass: clear })) if (mesh.material === clear) mesh.renderOrder = 2;
    for (const [group, name] of [[antenna, 'antenna'], [mast, 'mast'], [dish, 'dish']]) {
      group.remove(...group.children.filter(part => part.isMesh));
      wearFigure(group, joints.get(name));
    }
    for (const axle of wheels) {
      axle.clear();
      for (const wheel of wearFigure(axle, joints.get('wheel'))) if (axle.position.x < 0) wheel.rotation.y = Math.PI;
    }
  }).catch(keepBasic);

  const point = new THREE.Vector2();
  const approachLength = approach.getLength();
  const departureLength = departure.getLength();
  const turnaroundLength = turnaround.getLength();
  // 사람이 운전하는 동안에는 정해진 길 대신 받은 자리에 세운다.
  let held = false, desk = 0;
  const update = (age, steady) => {
    if (held) return { setup: 0, rolling: false, open: 0 };
    // 차는 취재팀의 자리바꿈 두 번에 한 번 떠난다. 그 사이에는 서서 편집석을 연다(field-edit-plan.js).
    const { now, trips, phase, first, since, raised, open } = vanDay(age, steady);
    const arriving = first && !steady ? smoothstep(phase, .25, 5.2) : 1;
    const leaving = smoothstep(phase, 18.7, 29.2);
    const turning = smoothstep(phase, 29.65, 32.65);
    const nextArrival = smoothstep(phase, 32.65, 37.2);
    const road = phase < 18.7 || phase >= 32.65 ? approach : phase < 29.65 ? departure : turnaround;
    const progress = road === approach ? (phase >= 32.65 ? nextArrival : arriving)
      : road === departure ? leaving : turning;
    road.getPointAt(progress, point);
    van.position.set(point.x, .045, point.y);
    road.getTangentAt(progress, point);
    van.rotation.set(0, Math.atan2(point.x, point.y), 0);
    const traveled = trips * (approachLength + departureLength + turnaroundLength)
      + approachLength * (arriving + nextArrival) + departureLength * leaving + turnaroundLength * turning;
    for (const wheel of wheels) wheel.rotation.set(-traveled / .125, 0, 0);
    const braking = (first && phase > 3.9 && phase < 5.6)
      || (phase > 27.3 && phase < 29.3) || (phase > 36.1 && phase < 37.6);
    for (const light of rearLights) light.material = brake[braking ? 0 : 1];
    const bend = lastYaw === null ? 0 : Math.atan2(Math.sin(lastYaw - van.rotation.y), Math.cos(lastYaw - van.rotation.y));
    lastYaw = van.rotation.y;
    turned = lerp(turned, clamp(bend * 26, -.75, .75), .12);
    seatDriver(steady ? 0 : turned, steady ? 0 : age);
    mast.position.y = mastRest + mastLift * smoothstep(raised, 0, .62);
    dish.rotation.x = dishTilt * smoothstep(raised, .40, 1);
    antenna.rotation.y = steady ? 0 : lerp(antenna.rotation.y, Math.sin(since * .62) * .75, .1) * smoothstep(raised, .7, 1);
    const beat = steady ? 10 : now % shiftLength;
    return { setup: smoothstep(beat, 7.55, 9.2), rolling: beat >= 9.2 && beat < 15.1, open };
  };
  return extend(update, {
    model: van,
    get held() { return held; },
    hold() { held = true; },
    // 몰고 온 차를 세워 두고 편집석을 연 정도
    set desk(value) { desk = value; },
    release() {
      held = false; desk = 0;
      for (const wheel of wheels) wheel.position.set(Math.sign(wheel.position.x) * .32, .128, wheel.position.z);
      antenna.position.y = roofY;
      beside = turned = 0; lastYaw = null; door.rotation.y = 0;
      seatDriver(0, 0);
    },
    // 문을 연 정도와, 직접 모는 사람이 운전석에 앉은 정도
    open(amount, taken) { door.rotation.y = -1.3 * amount; beside = Math.max(beside, taken); },
    pose({ x, y, z, yaw, pitch, roll = 0, travel, steer, braking, wings = 0, rise = 0, nod = 0, lean = 0, sub = 0 }, dt, time = 0) {
      van.position.set(x, y + rise, z);
      van.rotation.set(pitch + nod, yaw, roll + lean, 'YXZ');
      // 물과 하늘에서는 바퀴가 바깥쪽 위로 반 바퀴 접혀 옆구리에 눕는다.
      const tuck = smoothstep(wings, 0, .6);
      for (const wheel of wheels) {
        const side = Math.sign(wheel.position.x);
        wheel.position.x = side * lerp(.32, .405, tuck);
        wheel.position.y = lerp(.128, .215, tuck);
        wheel.rotation.set(travel / .125 * (1 - tuck), wheel.position.z > 0 ? -steer * (1 - tuck) : 0, side * tuck * Math.PI / 2, 'ZYX');
      }
      for (const light of rearLights) light.material = brake[braking ? 0 : 1];
      seatDriver(steer * 1.1, time);
      antenna.position.y = roofY - .5 * smoothstep(sub, 0, .45);        // 잠수하면 접시를 차 안으로 들인다
      const fold = 1 - Math.exp(-6 * dt);
      mast.position.y = lerp(mast.position.y, mastRest + mastLift * smoothstep(desk, 0, .62), fold);
      dish.rotation.x = lerp(dish.rotation.x, dishTilt * smoothstep(desk, .4, 1), fold);
      antenna.rotation.y = lerp(antenna.rotation.y, 0, fold);
    }
  });
}

// 팀마다 방송 기자, 촬영 기자, 취재 기자. 얼굴은 모두 지어낸 것이다.
const crews = [
  [
    { name: 'woman-field-reporter', wear: ['body-slim', 'scarf', 'badge-slim', 'head-w', 'hair-bob', 'shoe'], jacket: 0x9d464b, lapel: 0x7c3a3e, pants: 0x252b31, skin: 0xe2ad90, hair: 0x302b29 },
    { wear: ['body-vest', 'badge-vest', 'pack', 'head-b', 'hair-crop', 'headset', 'sneaker'], jacket: 0x777253, lapel: 0x625e44, sleeve: 0x507991, pants: 0x35414b, skin: 0xc48c72, hair: 0x48332b, stature: 1.04 },
    { wear: ['body-puffer', 'badge-puffer', 'bag', 'head-a', 'hair-comma', 'glasses', 'sneaker'], jacket: 0x386a58, shirt: 0xd9d2c2, pants: 0x2c333b, skin: 0xcf9a7b, hair: 0x242a30, stature: .98 }
  ],
  [
    { wear: ['body-suit', 'tie', 'badge-suit', 'head-a', 'hair-part', 'shoe'], jacket: 0x6d5a7c, lapel: 0x57476a, pants: 0x2b2d38, skin: 0xcb9a7c, hair: 0x302b29, stature: 1.03 },
    { wear: ['body-puffer', 'badge-puffer', 'pack', 'head-b', 'hair-part', 'headset', 'sneaker'], jacket: 0x46627a, shirt: 0xc8c4b8, pants: 0x30363c, skin: 0xdba588, hair: 0x48332b, stature: .98 },
    { wear: ['body-slim', 'badge-slim', 'bag', 'head-w', 'hair-tail', 'glasses', 'shoe'], jacket: 0xb39158, lapel: 0x94763f, pants: 0x3a3f49, skin: 0xdfab8d, hair: 0x3a2a22, stature: .97 }
  ],
  [
    { wear: ['body-slim', 'badge-slim', 'head-w', 'hair-tail', 'shoe'], jacket: 0x377e79, lapel: 0x2b6561, pants: 0x262d31, skin: 0xe0a98a, hair: 0x33251f, stature: .99 },
    { wear: ['body-vest', 'badge-vest', 'pack', 'head-a', 'hair-comma', 'headset', 'sneaker'], jacket: 0x3f5a63, lapel: 0x324a52, sleeve: 0xb9b6a8, pants: 0x4a4a45, skin: 0xb98068, hair: 0x2b2624, stature: 1.04 },
    { wear: ['body-suit', 'badge-suit', 'bag', 'head-b', 'hair-crop', 'glasses', 'shoe'], jacket: 0x776087, lapel: 0x5f4b6f, pants: 0x2f3138, skin: 0xe0ae8f, hair: 0x242a30, stature: 1.01 }
  ]
];

function makeCrew(stage, index) {
  const group = new THREE.Group();
  group.name = `rotating-press-team-${index + 1}`;
  stage.add(group);
  const members = crews[index].map((look, i) => makeReporter({ ...look, role: ['microphone', 'camera', 'notebook'][i] }));
  for (const { person } of members) group.add(person);
  return members;
}

function makeRoute({ sections, bridge }, from, to) {
  const points = [new THREE.Vector3(from.x, footHeight, from.y)];
  for (const curve of sections) {
    for (const point of curve.getSpacedPoints(Math.max(12, Math.ceil(curve.getLength() * 5)))) {
      const y = bridge && Math.abs(point.x - bridge.x) < .36
        ? Math.max(footHeight, bridge.walkHeightAt(point.y)) : footHeight;
      const next = new THREE.Vector3(point.x, y, point.y);
      if (next.distanceToSquared(points.at(-1)) > .000001) points.push(next);
    }
  }
  const end = new THREE.Vector3(to.x, footHeight, to.y);
  if (end.distanceToSquared(points.at(-1)) > .000001) points.push(end);
  let length = 0;
  const distances = points.map((point, index) => {
    if (index) length += point.distanceTo(points[index - 1]);
    return length;
  });
  const bridgeSpan = bridge ? distances.filter((_, index) => {
    const point = points[index];
    return Math.abs(point.x - bridge.x) < .35
      && point.z >= bridge.northLanding.y - .55 && point.z <= bridge.southLanding.y + .55;
  }) : [];

  return {
    length, bridge,
    // 어떤 자리에 가장 가까이 지나는 거리
    nearest(x, z) {
      const far = points.map(point => Math.hypot(point.x - x, point.z - z));
      return distances[far.indexOf(Math.min(...far))];
    },
    bridgeEntry: bridgeSpan[0], bridgeExit: bridgeSpan.at(-1),
    at(distance, target) {
      if (distance <= 0) return target.copy(points[0]);
      if (distance >= length) return target.copy(points.at(-1));
      const index = distances.findIndex(value => value >= distance);
      const fraction = (distance - distances[index - 1]) / (distances[index] - distances[index - 1]);
      return target.lerpVectors(points[index - 1], points[index], fraction);
    }
  };
}

function travelDistance(phase, depart, length, arrive = shiftLength) {
  const progress = clamp((phase - depart) / (arrive - depart), 0, 1);
  // A short acceleration and braking interval avoids a jump off the plaza or a hard stop.
  const ramp = .12;
  if (progress < ramp) return length * progress ** 2 / (2 * ramp * (1 - ramp));
  if (progress > 1 - ramp) return length * (1 - (1 - progress) ** 2 / (2 * ramp * (1 - ramp)));
  return length * (progress - ramp / 2) / (1 - ramp);
}

const pressLines = [
  [[0, '국회 앞입니다.'], [1, '촬영 준비됐어요.']],
  [[0, '현장 연결합니다.'], [2, '내용 확인했어요.']],
  [[0, '질문 있습니다.'], [1, '카메라 돌릴게요.']]
];

function makeBriefing(stage, doors, walk, plaza) {
  const speaker = makeReporter({ role: 'speaker', wear: ['body-suit', 'tie', 'head-a', 'hair-part', 'shoe'], jacket: 0x363e54, lapel: 0x5d3540, pants: 0x363e54, skin: 0xd3a386, hair: 0x332b29 });
  const subject = speaker.person.position;
  speaker.person.name = 'fictional-briefing-speaker';
  stage.add(speaker.person);
  const cameras = [-1, 1].map(side => {
    const rig = makeTripod(stage);
    rig.name = 'briefing-tripod';
    rig.position.set(plaza.x + side * .84, .055, plaza.y + .40);
    return rig;
  });
  const from = walk[0], end = walk.at(-1);
  const distances = walk.map(point => Math.hypot(point.x - from.x, point.z - from.z));
  const pathLength = distances.at(-1);
  const yawOut = Math.atan2(end.x - from.x, end.z - from.z);
  const beat = (phase, from, to) => smoothstep(phase, from, from + .28) * (1 - smoothstep(phase, to - .32, to));

  return Object.assign((phase, scheduled, crew) => {
    const doorOpen = scheduled ? smoothstep(phase, 1.8, 3.1) * (1 - smoothstep(phase, 17.0, 18.2)) : 0;
    for (const [i, leaf] of doors.entries()) leaf.rotation.y = (1 - 2 * i) * 1.18 * doorOpen;
    if (speaker.held) {
      for (const rig of cameras) deployTripod(rig, 0, false);
      return { subject: null, asking: 0, answering: 0, exchanging: false };
    }
    const visible = scheduled && phase > 1.8 && phase < 18.2;
    speaker.person.visible = visible;
    const inbound = smoothstep(phase, 13, 16.85);
    const progress = smoothstep(phase, 3.05, 6.8) * (1 - inbound);
    const distance = progress * pathLength;
    const segment = Math.max(1, distances.findIndex(length => length >= distance));
    subject.lerpVectors(walk[segment - 1], walk[segment],
      (distance - distances[segment - 1]) / (distances[segment] - distances[segment - 1]));
    const asking = visible ? beat(phase, 7.05, 9.2) : 0;
    const answering = visible ? beat(phase, 9.35, 12.2) : 0;
    const turning = smoothstep(phase, 12.25, 13.2);
    const walking = beat(phase, 3.05, 6.8) + beat(phase, 13, 16.85);
    const swing = Math.sin(distance * 9.5) * walking;
    const asker = crew?.[0].person.position;
    const faceAsk = asker ? Math.atan2(asker.x - subject.x, asker.z - subject.z) : yawOut;
    const faceShift = smoothstep(phase, 6.6, 7.65);
    const nearestAsk = yawOut + Math.atan2(Math.sin(faceAsk - yawOut), Math.cos(faceAsk - yawOut));
    speaker.person.rotation.y = lerp(lerp(yawOut, nearestAsk, faceShift), yawOut + Math.PI, turning);
    speaker.person.position.y += Math.abs(swing) * .014;
    speaker.pose({ swing, emphasis: answering, time: phase });
    speaker.head.rotation.x = asking * .10 + answering * .075 * Math.sin(phase * 4.2);

    for (const [i, rig] of cameras.entries()) {
      const raised = visible ? beat(phase, 2.15, 17.3) : 0;
      deployTripod(rig, raised, visible && raised > .95 && (i === 0 ? phase >= 6.8 && phase < 9.35 : phase >= 9.35 && phase < 12.25));
      const coverAsker = i === 0 ? asking * .90 : 0;
      aim(rig, lerp(subject.x, asker?.x ?? subject.x, coverAsker), lerp(subject.z, asker?.z ?? subject.z, coverAsker));
      rig.children[3].rotation.x = lerp(-.05, .12, progress);
    }
    const exchanging = visible && phase >= 7.05 && phase < 12.2;
    return { subject: visible ? subject : null, asking, answering, exchanging };
  }, { speaker });
}

const touchShape = new THREE.CapsuleGeometry(.30, .55, 4, 10);
const touchMaterial = new THREE.MeshBasicMaterial({ visible: false });
export function createPressRotation(stage, { stops, paths, vanRoad, stairs, briefingDoors, briefingWalk, speech }) {
  const routes = paths.map((path, index) =>
    makeRoute(path, stops[index].positions[0], stops[(index + 1) % stops.length].positions[0]));
  const departures = routes.map(route => Math.max(12.6, shiftLength - route.length / 1.48));
  const teams = crews.map((_, index) => ({
    members: makeCrew(stage, index),
    startStop: index,
    age: index * (shiftLength + .65)
  }));
  const court = stops[1];
  const tripod = makeTripod(stage);
  tripod.name = 'court-press-tripod';
  tripod.position.set(court.positions[1].x + .30, .055, court.positions[1].y - .32);
  aim(tripod, court.target.x, court.target.y);
  const updateVan = makePressVan(stage, vanRoad), van = updateVan.model;
  const field = createFieldEditor(stage, van, makeReporter), stair = createStairEditor(stage, stairs, makeReporter);
  // 국회에서 대법원으로 가는 팀은 서 있는 취재차량에 들러 촬영본을 건넨다.
  const parked = (() => {
    const at = vanRoad.approach.getPointAt(1), way = vanRoad.approach.getTangentAt(1), yaw = Math.atan2(way.x, way.y), cos = Math.cos(yaw), sin = Math.sin(yaw);
    return { yaw, place: ({ x, z }) => ({ x: at.x + x * cos + z * sin, z: at.y - x * sin + z * cos }) };
  })();
  const stopover = (() => { const { x, z } = parked.place({ x: -.8, z: -.2 }), far = routes[0].nearest(x, z); return { far, ...visitTimes(far, routes[0].length - far) }; })();
  const posts = spots.map(spot => ({ ...parked.place(spot), yaw: parked.yaw + spot.yaw }));
  const journey = (team, stop, phase) => stop === 0 && team.meets
    ? phase < stopover.leave ? travelDistance(phase, stopover.depart, stopover.far, stopover.arrive)
      : stopover.far + travelDistance(phase, stopover.leave, routes[0].length - stopover.far)
    : travelDistance(phase, departures[stop], routes[stop].length);
  const updateBriefing = makeBriefing(stage, briefingDoors, briefingWalk, stops[2].positions[0]);

  const sample = new THREE.Vector3(), ahead = new THREE.Vector3(), behind = new THREE.Vector3();
  // crewAge는 기자단의 시계, vanAge는 차의 시계다. 영상편집기자로 걷는 동안 차만 멈춰 기다린다
  let last = null, crewAge = 0, vanAge = 0, waiting = false, desk = 0, stairAge = 0, initialized = false, night = 0;
  function updatePressRotation(time, running, steady) {
    const dt = Math.min(.05, Math.max(0, time - (last ?? time)));
    last = time;
    const elapsed = running && !steady ? dt : 0;
    if (!running || steady) speech.position = null;
    if (initialized && !elapsed && !(running && (field.held || stair.held))) return;

    for (const team of teams) {
      const stint = Math.floor(team.age / shiftLength);
      const index = stint % stops.length;
      const route = routes[index];
      const phase = team.age % shiftLength;
      const nextDistance = journey(team, index, phase + elapsed);
      const blocked = route.bridge && route.bridge.hitAt !== null
        && nextDistance >= route.bridgeEntry
        && journey(team, index, phase) <= route.bridgeExit;
      if (!blocked) team.age += elapsed;
      team.stint = Math.floor(team.age / shiftLength);
      team.stop = team.stint % stops.length;
      team.phase = team.age % shiftLength;
      // 자리에 닿을 때, 차가 기다릴지 보고 들를지 정한다
      if (team.decided !== team.stint) {
        team.decided = team.stint;
        team.meets = !steady && team.stop === 0 && !updateVan.held && !field.held && vanWaits(crewAge, stopover.arrive - team.phase);
      }
    }

    // 영상편집기자로 움직이는 동안에는 아직 떠나지 않은 팀이 차에 들르지 않는다
    if (field.held) for (const team of teams) if (team.meets && team.phase < stopover.depart) team.meets = false;
    const blue = teams.find(team => team.stop === 2 && team.phase < departures[2]);
    const briefingScheduled = blue && (blue.stint - blue.startStop) % 3 === 0;
    const { subject, asking, answering, exchanging } = updateBriefing(blue?.phase ?? 0, !steady && briefingScheduled, blue?.members);
    const courtDuty = teams.find(team => team.stop === 1 && team.phase < departures[1]);
    crewAge += elapsed;
    if (updateVan.held) waiting = false;
    else if (field.held) waiting = true;
    else if (waiting && vanDay(crewAge).open === 1) waiting = false;      // 원래 차례에서도 서 있을 때 합친다
    vanAge = waiting ? vanStays(vanAge, elapsed) : crewAge;
    desk = !updateVan.held ? 0 : steady ? Number(field.seated) : clamp(desk + (field.seated ? 1 : -1) * dt / 1.5, 0, 1);
    updateVan.desk = desk;
    const vanStatus = updateVan(vanAge, steady);
    const guests = steady ? null : teams.find(team => team.meets && team.stop === 0 && team.phase > stopover.arrive - 1 && team.phase < stopover.leave + 1);
    const talkAt = guests ? guests.phase - stopover.arrive : 0, visit = guests && !updateVan.held ? visitShape(talkAt) : null;
    if (visit && talkAt >= handAt && guests.gave !== guests.stint) { guests.gave = guests.stint; field.receive(); }
    field.update({ open: updateVan.held ? smoothstep(desk, 0, 1) : vanStatus.open, shape: field.held ? null : visit, dt: elapsed, passed: running ? dt : 0, time, steady, driven: updateVan.held && !desk, night, trips: vanDay(vanAge).trips });
    field.hold(!visit?.card || field.held ? null : visit.card === 'editor' ? field.hands[1] : guests.members[1].held ? null : guests.members[1].hands[1]);
    // 계단의 마감은 차의 시계를 따른다. 차를 직접 쓰는 동안에는 제 시계로 간다
    stairAge = updateVan.held || field.held ? stairAge + elapsed : vanAge;
    stair.update({ now: vanDay(stairAge).now, trips: vanDay(stairAge).trips, dt: elapsed, passed: running ? dt : 0, time, steady, night });
    const courtWrap = courtDuty ? 1 - smoothstep(courtDuty.phase, departures[1] - 1.8, departures[1]) : 0;
    const setup = vanStatus.setup * courtWrap;
    deployTripod(tripod, setup, setup > .95 && vanStatus.rolling);
    const speechSlot = Math.floor(crewAge / 3.5);
    const speechStop = speechSlot % stops.length;
    const speechTime = crewAge % 3.5;
    const opacity = smoothstep(speechTime, .15, .40) * (1 - smoothstep(speechTime, 2.62, 2.90));
    const briefingDialogue = asking > 0 || answering > 0;
    const [speakerIndex, words] = pressLines[speechStop][Math.floor(speechSlot / stops.length) % 2];
    let speechPosition = answering > 0 ? subject : null;

    for (const team of teams) {
      const { members, stop, phase, stint, startStop } = team;
      const stopping = team.meets && stop === 0, near = visit && guests === team ? visit.near : 0;
      const route = routes[stop], depart = stopping ? stopover.depart : departures[stop];
      const local = stops[stop], next = stops[(stop + 1) % stops.length];
      const distance = journey(team, stop, phase);
      const walking = phase > depart;
      const singleFile = route.bridge
        ? smoothstep(distance, route.bridgeEntry - 1.75, route.bridgeEntry - .58)
          * (1 - smoothstep(distance, route.bridgeExit + .58, route.bridgeExit + 1.75))
        : 0;
      const settled = stint === startStop ? 1 : smoothstep(phase, 0, 1.2);
      const record = settled * (1 - smoothstep(phase, depart - 1.25, depart));
      members.working = !walking && record > .6;              // 드론은 이때만 뜬다
      for (const [i, member] of members.entries()) {
        if (member.held) continue;
        const { person, head, camera, notebook, tally } = member;
        const position = local.positions[i], destination = next.positions[i];
        const gather = smoothstep(distance, i * .10, 1.26 + i * .14);
        const spread = smoothstep(distance, route.length - 1.55 + i * .16, route.length);
        const formation = gather * (1 - spread);
        const following = (1 - i) * lerp(.23, .61, singleFile) * formation;
        const individualDistance = clamp(distance + following, 0, route.length);
        route.at(individualDistance, sample);
        route.at(individualDistance + .20, ahead);
        route.at(individualDistance - .20, behind);
        ahead.sub(behind).normalize();
        const side = (i - 1) * .34 * (1 - singleFile);
        const swing = walking ? Math.sin(individualDistance * (8.0 + i * .28) + i * 1.3) * formation * (1 - near) + Math.sin(phase * 9 + i) * near * (1 - near) * 1.4 : 0;
        let x = sample.x + lerp((position.x - local.positions[0].x) * (1 - gather) + ahead.z * side * gather,
          destination.x - next.positions[0].x, spread);
        let z = sample.z + lerp((position.y - local.positions[0].y) * (1 - gather) - ahead.x * side * gather,
          destination.y - next.positions[0].y, spread);
        if (near) { x = lerp(x, posts[i].x, near); z = lerp(z, posts[i].z, near); }
        const working = !walking && !steady ? record : 0;
        const onBriefing = stop === 2 && Boolean(subject);
        const activeSpeaker = (onBriefing && i === 0 && asking > 0)
          || (!exchanging && stop === speechStop && i === speakerIndex && opacity > 0
            && phase > .4 && phase < depart - 1.15);
        const speakWeight = onBriefing && asking > 0 ? asking : opacity;
        const beat = phase * 2.25 + i * 2.11;
        const glance = Math.sin(beat * .55) * working;
        const gesture = Math.max(0, Math.sin(beat * 1.35)) ** 2 * working;
        const emphasis = activeSpeaker ? speakWeight * (.55 + .45 * Math.sin(phase * 6.2)) : 0;
        const jot = notebook && onBriefing ? Math.max(asking, answering) : 0;
        const assemble = camera && stop === 1 && setup > 0 && !vanStatus.rolling
          ? Math.sin(setup * Math.PI) : 0;
        person.position.set(x + .055 * glance, sample.y + Math.abs(swing) * (.019 + i * .004), z);
        person.rotation.z = -.065 * glance + .035 * swing;
        if (activeSpeaker) speechPosition = person.position;
        const interview = onBriefing;
        const target = stop === 0 ? local.positions[i === 0 ? 1 : 0] : local.target;
        const reportYaw = Math.atan2((interview ? subject.x : target.x) - x, (interview ? subject.z : target.y) - z);
        const direction = near > .5 ? posts[i].yaw : walking ? Math.atan2(ahead.x, ahead.z) : reportYaw + .10 * glance;
        const turn = direction - person.rotation.y;
        person.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (initialized ? 1 - Math.exp(-9 * dt) : 1);
        // 손에 든 물건은 crew-pose.js가 걸음과 손짓에 맞춰 함께 움직인다.
        member.pose({
          swing, record, gesture: Math.max(gesture, assemble, i === 0 && near ? visit.confer * .8 * Math.max(0, Math.sin(phase * 2.1)) : 0), emphasis, jot: notebook ? Math.max(jot, gesture) : 0,
          reach: camera && near ? visit.give : onBriefing && i === 0 ? answering : 0, time: phase,
          tilt: camera ? [-.10 * gesture, interview ? -.18 * asking + .19 * answering : .20 * glance] : undefined
        });
        // 촬영 기자는 뷰파인더에서 눈을 떼지 않는다.
        head.rotation.x = (camera ? .03 : .10) * Math.sin(beat * 1.5) * working + (notebook ? .24 * Math.max(jot, gesture) * record : 0) + .24 * assemble;
        head.rotation.y = camera ? .08 * glance + (near ? .5 * visit.give : 0) : .33 * glance;
        if (near && !camera) head.rotation.x += .10 * visit.confer * Math.sin(phase * 3.1 + i);
        if (camera) {
          tally.visible = !steady && (interview ? briefingDialogue : stop === 1 ? Boolean(courtDuty && vanStatus.rolling && setup > .95) : !walking && record > .85);
        }
      }
    }
    if (running && !steady) {
      speech.position = speechPosition;
      speech.text = asking > 0 ? '발표는 언제인가요?' : answering > 0 ? '곧 안내하겠습니다.' : words;
      speech.opacity = exchanging ? Math.max(asking, answering) : opacity;
      const line = visit && !exchanging && talks.find(([from, to]) => talkAt > from && talkAt < to);
      if (line) {
        const [from, to, who, said] = line, member = who === 'editor' ? field : guests.members[who === 'camera' ? 1 : 0];
        if (!member.held && member.person.visible) Object.assign(speech, { position: member.person.position, text: said, opacity: Math.min(1, (talkAt - from) / .25, (to - talkAt) / .25) });
      } else if (stair.talk && !exchanging && speech.opacity < .05) Object.assign(speech, { position: stair.person.position, ...stair.talk });
    }
    initialized = !steady || field.settled && stair.settled;                 // 움직임을 줄인 화면은 편집석을 받을 때까지만 다시 놓는다
  }
  // 직접 움직일 수 있는 사람과 차. 놓아주면 하던 일로 돌아간다.
  const people = [...teams.flatMap(team => team.members), updateBriefing.speaker, field, stair];
  for (const member of people) {
    member.touchArea = new THREE.Mesh(touchShape, touchMaterial);
    member.touchArea.position.y = .52;
    member.person.add(member.touchArea);
  }
  field.touchArea.position.set(0, .62, .02); field.touchArea.scale.set(1.12, .62, .62);          // 차를 누르는 자리보다 바깥으로 나오게 한다
  stair.touchArea.position.set(0, .62, .06); stair.touchArea.scale.set(1.1, .72, .9);
  const vanTouch = new THREE.Mesh(box, touchMaterial);
  vanTouch.position.set(0, .58, -.06);
  vanTouch.scale.set(.95, 1.25, 1.7);
  updateVan.model.add(vanTouch);
  return extend(updatePressRotation, {
    field, stair,
    set relay(value) { field.relay = stair.relay = value; },
    // 전광판에 낼 편집석과 빛줄기를 쏘는 편집석. 직접 편집해 보낸 것이 먼저다
    get onAir() { return [field, stair].sort((a, b) => b.sending - a.sending).find(({ air }) => air !== null) ?? null; },
    get sender() { return [field, stair].sort((a, b) => b.sending - a.sending).find(({ beam }) => beam > 0) ?? null; },
    get clock() { return vanAge; }, set night(value) { night = value; },
    people, squads: teams.map(team => team.members), van: updateVan, vanTouch,
    light(amount) { cameraLamp.value = amount; },
    indoor(amount) { roomLamp.value = amount; },
    release() {
      field.rise(); stair.rise();
      for (const member of people) { member.person.rotation.x = 0; member.equipment.visible = true; member.held = false; member.person.visible = true; member.dodge = null; }
      updateVan.release();
      initialized = false;   // 움직임을 줄인 화면에서도 제자리로 한 번 돌려놓는다
    }
  });
}
