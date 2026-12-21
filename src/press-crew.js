import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
const paint = color => new THREE.MeshStandardMaterial({ color, roughness: .83 });
const dark = paint(0x263743), gear = paint(0x22323b), shoes = paint(0x313737);
const paper = paint(0xd4d4c4), lens = paint(0x7c9da4);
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

const rounded = new THREE.SphereGeometry(1, 12, 8);
const sleeve = new THREE.CapsuleGeometry(1, 1, 4, 10);
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .83 });
const browColor = paint(0x342822);
const microphoneFlag = paint(0x337e93);
const microphoneHousing = paint(0x344956);
const highlight = paint(0xf0efe5);
const recordingLight = paint(0xea5047);
const warmSkinLight = new THREE.Color(0xffecd9);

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

function bakeParts(parent) {
  const parts = parent.children.filter(child => child.isMesh && !child.material.map);
  if (parts.length < 2) return;
  const shapes = parts.map(part => {
    part.updateMatrix();
    const geometry = part.geometry.clone();
    geometry.applyMatrix4(part.matrix);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) part.material.color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  });
  const geometry = mergeGeometries(shapes);
  for (const shape of shapes) shape.dispose();
  parent.remove(...parts);
  parent.add(new THREE.Mesh(geometry, cloth));
}

// Height, half-width, front depth and rear depth of the head at each landmark.
const headSections = [
  [-.113, .018, .037, .039],
  [-.104, .040, .058, .053],
  [-.082, .055, .067, .066],
  [-.056, .068, .071, .077],
  [-.026, .078, .070, .086],
  [ .003, .086, .072, .091],
  [ .032, .085, .069, .094],
  [ .057, .084, .070, .092],
  [ .083, .077, .066, .085],
  [ .106, .059, .049, .068],
  [ .121, .036, .028, .043],
  [ .130, .002, .001, .003]
];

const gaussian = (value, center, radius) => Math.exp(-(((value - center) / radius) ** 2));

function headSize(y, jaw) {
  const upper = headSections.findIndex(section => section[0] > y);
  const b = upper < 0 ? headSections.at(-1) : headSections[Math.max(1, upper)];
  const a = upper < 0 ? headSections.at(-2) : headSections[Math.max(0, upper - 1)];
  const fraction = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const w = lerp(a[1], b[1], fraction) * lerp(jaw, 1, smoothstep(y, -.085, .024));
  return [w, lerp(a[2], b[2], fraction), lerp(a[3], b[3], fraction)];
}

function facialRelief(x, y) {
  const side = Math.abs(x);
  const bridge = .020 * gaussian(x, 0, .014) * gaussian(y, -.006, .040);
  const nose = .026 * gaussian(x, 0, .017) * gaussian(y, -.029, .015);
  const wings = .010 * gaussian(side, .019, .008) * gaussian(y, -.038, .008);
  const eyeSocket = .011 * gaussian(side, .038, .024) * gaussian(y, .018, .014);
  const cheekbone = .008 * gaussian(side, .058, .026) * gaussian(y, -.010, .020);
  const mouth = .011 * gaussian(x, 0, .036) * gaussian(y, -.064, .013);
  return bridge + nose + wings - eyeSocket + cheekbone + mouth;
}

function frontDepth(x, y, jaw) {
  const [width, depth] = headSize(y, jaw);
  const plane = Math.sqrt(Math.max(0, 1 - (x / width) ** 2));
  return depth * plane ** .63 + facialRelief(x, y) * plane;
}

function surfaceGrid(columns, rows, point) {
  const vertices = [], uvs = [], triangles = [];
  const stride = columns + 1;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns, v = row / rows;
      vertices.push(...point(u, v));
      uvs.push(u, v);
      if (row === rows || column === columns) continue;
      const index = row * stride + column;
      triangles.push(index, index + 1, index + stride, index + 1, index + stride + 1, index + stride);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function makeFace(head, skinTone, hairColor, style) {
  const bob = style === 'bob';
  const cropped = style === 'cropped';
  const jaw = bob ? .90 : cropped ? 1.06 : 1;
  const lipTone = paint(skinTone.color.clone().lerp(new THREE.Color(0x874b45), .52));
  const socketTone = paint(skinTone.color.clone().lerp(browColor.color, .45));
  const sclera = paint(0xccbfb4);

  const skull = surfaceGrid(48, 44, (u, v) => {
    const theta = (u - .5) * Math.PI * 2;
    const y = lerp(headSections[0][0], headSections.at(-1)[0], v);
    const [width, , rear] = headSize(y, jaw);
    const x = Math.sin(theta) * width;
    const cosine = Math.cos(theta);
    return [x, y, cosine >= 0 ? frontDepth(x, y, jaw) : cosine * rear];
  });
  head.add(new THREE.Mesh(skull, skinTone));

  // Lids and lips share the face contour so the features read as surfaces in profile.
  const ribbon = (material, center, width, baseline, thickness, offset) => {
    const geometry = surfaceGrid(14, 2, (u, v) => {
      const t = 2 * u - 1;
      const x = center + t * width;
      const y = baseline(t) + (v * 2 - 1) * thickness * Math.sqrt(1 - t * t);
      return [x, y, frontDepth(x, y, jaw) + offset];
    });
    head.add(new THREE.Mesh(geometry, material));
  };
  for (const side of [-1, 1]) {
    const eyeX = side * .038;
    const eyeLine = t => .016 + side * t * .003;
    ribbon(socketTone, eyeX, .020, t => eyeLine(t) + .0018, .0064, .0011);
    ribbon(sclera, eyeX, .018, eyeLine, .0049, .0026);
    ribbon(browColor, eyeX + side * .001, .0065, eyeLine, .005, .0038);
    ribbon(hairColor, eyeX, .022, t => .034 + .004 * (1 - t * t) - side * t * .0015, .0026, .0014);
    if (!bob) {
      const ear = piece(head, rounded, skinTone, [side * .080, -.015, -.008], [.014, .026, .014]);
      ear.rotation.z = side * -.13;
      piece(head, rounded, socketTone, [side * .090, -.014, -.002], [.005, .013, .007]);
    }
  }
  ribbon(lipTone, 0, .028, t => -.063 - .003 * t * t, .0045, .0013);
  ribbon(socketTone, 0, .026, t => -.064 - .002 * t * t, .0011, .0024);

  const hairPart = style === 'part-left' ? -1 : 1;
  const cap = surfaceGrid(48, 24, (u, v) => {
    const theta = (u - .5) * Math.PI * 2;
    const cosine = Math.cos(theta), side = Math.sin(theta);
    const temple = smoothstep(cosine, -.12, .86);
    const hairline = lerp(bob ? -.169 : -.047, cropped ? .079 : .071, temple)
      + (cropped ? 0 : .012 * hairPart * side * temple);
    // Sample the crown at the same heights around the head and close it at one point.
    const y = v < .75 ? lerp(hairline, .105, v / .75) : lerp(.105, .140, (v - .75) / .25);
    const headY = clamp(y - .014, headSections[0][0], headSections.at(-1)[0]);
    const [width, front, rear] = headSize(headY, jaw);
    const fall = bob ? .076 * (1 - smoothstep(y, -.087, -.015)) * (1 - temple) : 0;
    const tip = 1 - smoothstep(y, .130, .140);
    const volume = cropped ? .005 : .011;
    return [side * (width + volume + fall) * tip, y,
      cosine * ((cosine >= 0 ? front : rear) + volume * .8 + fall * .62) * tip];
  });
  head.add(new THREE.Mesh(cap, hairColor));
}

function makeCamera(equipment, compact = false) {
  piece(equipment, box, gear, [0, 0, 0], [.143, .142, .242]);
  piece(equipment, box, dark, [.072, .005, -.045], [.028, .080, .107]);
  const barrel = piece(equipment, cylinder, dark, [0, .009, .148], [.060, .092, .060]);
  barrel.rotation.x = Math.PI / 2;
  const glass = piece(equipment, cylinder, lens, [0, .009, .198], [.042, .009, .042]);
  glass.rotation.x = Math.PI / 2;
  piece(equipment, box, gear, [0, .103, -.018], [.056, .044, .146]);
  piece(equipment, box, recordingLight, [.045, .052, .125], [.017, .014, .012]);
  if (!compact) piece(equipment, box, gear, [-.092, .028, -.045], [.041, .041, .065]);
  pressSignature(equipment, .137, .089, -.020, -.020, Math.PI / 2);
  pressSignature(equipment, .128, -.076, -.020, .027, -Math.PI / 2);
}

function makeReporter({ color, skin, hair, hairstyle = 'part-left', stature = 1, camera, notebook, speaker = false, woman = false }) {
  const person = new THREE.Group();
  if (woman) person.name = 'woman-field-reporter';
  person.scale.setScalar(stature);
  const jacket = paint(color), hairColor = paint(hair);
  const skinTone = paint(new THREE.Color(skin).lerp(warmSkinLight, .15));
  const lapel = paint(jacket.color.clone().multiplyScalar(.73));
  const body = new THREE.Group();
  person.add(body);
  piece(body, rounded, jacket, [0, .555, 0], [.129, .171, .089]);
  piece(body, rounded, jacket, [0, .462, -.006], [.119, .092, .085]);
  piece(body, cylinder, skinTone, [0, .739, .002], [.044, .100, .044]);
  piece(body, rounded, speaker ? highlight : paper, [0, .655, .071], [.055, .077, .026]);
  for (const side of [-1, 1]) {
    const collar = piece(body, box, lapel, [side * .041, .663, .083], [.030, .125, .022]);
    collar.rotation.z = side * -.30;
  }
  if (speaker) {
    piece(body, box, paint(0x754952), [0, .641, .100], [.024, .079, .012]);
  } else {
    piece(body, box, highlight, [-.067, .606, .083], [.046, .037, .012]);
    piece(body, box, microphoneFlag, [-.067, .614, .091], [.033, .009, .010]);
  }
  const head = new THREE.Group();
  head.position.set(0, .824, 0);
  person.add(head);
  makeFace(head, skinTone, hairColor, woman ? 'bob' : hairstyle);
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * .122, .658, 0);
    person.add(arm);
    piece(arm, sleeve, jacket, [0, -.087, 0], [.043, .082, .049]);
    piece(arm, cylinder, lapel, [0, -.180, 0], [.033, .034, .036]);
    piece(arm, rounded, skinTone, [0, -.218, .010], [.032, .043, .034]);
    piece(arm, rounded, skinTone, [side * -.023, -.210, .031], [.016, .025, .015]);
    arms.push(arm);
    const leg = new THREE.Group();
    leg.position.set(side * .060, .365, 0);
    person.add(leg);
    piece(leg, sleeve, dark, [0, -.142, .002], [.057, .112, .054]);
    piece(leg, rounded, shoes, [0, -.326, .028], [.057, .037, .084]);
    piece(leg, rounded, gear, [0, -.350, .036], [.057, .015, .085]);
    legs.push(leg);
  }
  const equipment = new THREE.Group();
  const microphone = !camera && !notebook && !speaker;
  if (camera) {
    equipment.position.set(-.128, .717, .10);
    person.add(equipment);
    makeCamera(equipment);
  } else {
    arms[1].add(equipment);
    equipment.position.set(0, -.217, .046);
    if (notebook) {
      piece(equipment, box, microphoneFlag, [0, 0, .048], [.105, .025, .138]);
      piece(equipment, box, paper, [0, .016, .051], [.091, .009, .119]);
      for (const z of [.024, .052, .079])
        piece(equipment, box, lens, [0, .021, z], [.066, .003, .005]);
    } else if (microphone) {
      equipment.name = 'reporter-microphone';
      piece(equipment, cylinder, gear, [0, .018, 0], [.015, .136, .015]);
      piece(equipment, box, microphoneHousing, [0, .058, 0], [.090, .055, .087]);
      piece(equipment, rounded, dark, [0, .118, 0], [.031, .038, .031]);
      for (const side of [-1, 1]) {
        pressSignature(equipment, .082, side * .046, .058, 0, side * Math.PI / 2);
        pressSignature(equipment, .082, 0, .058, side * .044, side < 0 ? Math.PI : 0);
      }
    }
    if (!speaker) {
      const strap = piece(body, box, gear, [-.048, .558, .097], [.024, .238, .013]);
      strap.rotation.z = -.29;
      piece(body, rounded, gear, [-.127, .406, -.034], [.058, .104, .089]);
    }
  }
  // Combine static details within each moving part to keep draw calls low.
  for (const part of [body, head, ...arms, ...legs, equipment]) bakeParts(part);
  return { person, head, arms, legs, equipment, camera, notebook, microphone };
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
  const camera = new THREE.Group();
  camera.position.y = .69;
  rig.add(camera);
  makeCamera(camera, true);
  bakeParts(camera);
  return rig;
}

function makePressVan(stage) {
  const van = new THREE.Group();
  van.name = 'satellite-press-van';
  stage.add(van);
  const white = paint(0xe7ece5), stripe = paint(0x005192), glass = paint(0x3b6776);
  const warm = new THREE.MeshBasicMaterial({ color: 0xffdfa1 });
  piece(van, box, white, [0, .365, -.24], [.70, .51, 1.10]);
  piece(van, box, white, [0, .255, .41], [.70, .32, .48]);
  const windshield = piece(van, box, glass, [0, .459, .405], [.62, .225, .052]);
  windshield.rotation.x = -.31;
  piece(van, box, stripe, [0, .248, -.19], [.711, .115, 1.06]);
  for (const side of [-1, 1])
    pressSignature(van, .56, side * .356, .453, -.25, side * Math.PI / 2, vehicleSignature);
  pressSignature(van, .34, 0, .441, -.795, Math.PI, vehicleSignature);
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

  return age => {
    const phase = age % shiftLength;
    const leaving = smoothstep(phase, 14.0, 20.7);
    const returning = smoothstep(phase, 28.0, 35.2);
    van.position.set(lerp(5.12, -5.1, leaving - returning), .045, 8.60);
    const turnWest = smoothstep(phase, 12.8, 14.1);
    const turnEast = smoothstep(phase, 26.6, 28.1);
    van.rotation.y = Math.PI / 2 + Math.PI * (turnWest - turnEast);
    const traveled = 10.22 * (Math.floor(age / shiftLength) * 2 + leaving + returning);
    for (const wheel of wheels) wheel.rotation.x = -traveled / .125;
    const raised = 1 - smoothstep(phase, 10.8, 13) + smoothstep(phase, 35.2, 37.9);
    antenna.scale.set(1, .16 + .84 * raised, 1);
    antenna.rotation.y = Math.sin(phase * Math.PI * 6 / shiftLength) * raised * .24;
  };
}

const crewProfiles = [
  { skins: [0xdca184, 0xbf866d, 0xc99270], heights: [1, 1.04, .98] },
  { skins: [0xc59272, 0xdca385, 0xb67d60], heights: [1.03, .98, 1.02] },
  { skins: [0xd9a07d, 0xae745b, 0xe0ae8f], heights: [1.01, 1.04, .97] }
];

function makeCrew(stage, index, colors) {
  const group = new THREE.Group();
  group.name = `rotating-press-team-${index + 1}`;
  stage.add(group);
  const { skins, heights } = crewProfiles[index];
  const members = [
    { hair: 0x302b29, woman: index === 0 },
    { hair: 0x48332b, hairstyle: 'cropped', camera: true },
    { hair: 0x242a30, hairstyle: 'part-right', notebook: true }
  ].map((role, i) => makeReporter({ ...role, color: colors[i], skin: skins[i], stature: heights[i] }));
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
    length, bridge, bridgeEntry: bridgeSpan[0], bridgeExit: bridgeSpan.at(-1),
    at(distance, target) {
      if (distance <= 0) return target.copy(points[0]);
      if (distance >= length) return target.copy(points.at(-1));
      const index = distances.findIndex(value => value >= distance);
      const fraction = (distance - distances[index - 1]) / (distances[index] - distances[index - 1]);
      return target.lerpVectors(points[index - 1], points[index], fraction);
    }
  };
}

function travelDistance(phase, depart, length) {
  const progress = clamp((phase - depart) / (shiftLength - depart), 0, 1);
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

function makeBriefing(stage, { doorway, speakerPoint }, plaza) {
  const speaker = makeReporter({ color: 0x363e54, skin: 0xcf9f82, hair: 0x332b29, speaker: true });
  const subject = speaker.person.position;
  speaker.person.name = 'fictional-briefing-speaker';
  speaker.equipment.visible = false;
  stage.add(speaker.person);
  const cameras = [-1, 1].map(side => {
    const rig = makeTripod(stage);
    rig.name = 'briefing-tripod';
    rig.position.set(plaza.x + side * .84, .055, plaza.y + .40);
    return rig;
  });
  return (phase, scheduled) => {
    const speaking = scheduled && phase > 4 && phase < 11.4;
    speaker.person.visible = speaking;
    const entry = smoothstep(phase, 4, 5.6) * (1 - smoothstep(phase, 9.85, 11.4));
    subject.set(lerp(doorway.x, speakerPoint.x, entry), lerp(.44, .15, entry),
      lerp(doorway.y, speakerPoint.y, entry));
    if (speaking) {
      aim(speaker.person, plaza.x, plaza.y);
      const step = Math.sin(phase * 11) * .34 * (1 - smoothstep(entry, .81, .99));
      speaker.legs[0].rotation.x = step;
      speaker.legs[1].rotation.x = -step;
      speaker.arms[1].rotation.x = Math.sin(phase * 4.9) * .22 * entry - .34 * entry;
      speaker.arms[1].rotation.z = .26 * entry;
      speaker.head.rotation.y = .18 * Math.sin(phase * 1.8) * entry;
    }
    for (const rig of cameras) {
      const raised = smoothstep(phase, 3.05, 4) * (1 - smoothstep(phase, 11.3, 12.15));
      rig.visible = scheduled && raised > 0;
      rig.scale.y = .36 + .64 * raised;
      aim(rig, subject.x, subject.z);
    }
    return speaking ? subject : null;
  };
}

export function createPressRotation(stage, { stops, paths, doorway, speakerPoint, speech }) {
  const routes = paths.map((path, index) =>
    makeRoute(path, stops[index].positions[0], stops[(index + 1) % stops.length].positions[0]));
  const departures = routes.map(route => Math.max(12.6, shiftLength - route.length / 1.48));
  const teamColors = [[0x9d464b, 0x507991, 0x386a58], [0x7d598c, 0x46627a, 0xb39158],
    [0x377e79, 0x4e8291, 0x776087]];
  const teams = teamColors.map((colors, index) => ({
    members: makeCrew(stage, index, colors),
    startStop: index,
    age: index * (shiftLength + .65)
  }));
  const court = stops[1];
  const tripod = makeTripod(stage);
  tripod.position.set(court.positions[1].x + .30, .055, court.positions[1].y - .32);
  aim(tripod, court.target.x, court.target.y);
  const updateVan = makePressVan(stage);
  const updateBriefing = makeBriefing(stage, { doorway, speakerPoint }, stops[2].positions[0]);

  const sample = new THREE.Vector3(), ahead = new THREE.Vector3(), behind = new THREE.Vector3();
  let last = null, vanAge = 0, initialized = false;
  return function updatePressRotation(time, running, steady) {
    const dt = Math.min(.05, Math.max(0, time - (last ?? time)));
    last = time;
    const elapsed = running && !steady ? dt : 0;
    if (!running || steady) speech.position = null;
    if (initialized && !elapsed) return;

    for (const team of teams) {
      const stint = Math.floor(team.age / shiftLength);
      const index = stint % stops.length;
      const route = routes[index];
      const phase = team.age % shiftLength;
      const nextDistance = travelDistance(phase + elapsed, departures[index], route.length);
      const blocked = route.bridge && route.bridge.hitAt !== null
        && nextDistance >= route.bridgeEntry
        && travelDistance(phase, departures[index], route.length) <= route.bridgeExit;
      if (!blocked) team.age += elapsed;
      team.stint = Math.floor(team.age / shiftLength);
      team.stop = team.stint % stops.length;
      team.phase = team.age % shiftLength;
    }

    const blue = teams.find(team => team.stop === 2 && team.phase < departures[2]);
    const briefingScheduled = blue && (blue.stint - blue.startStop) % 3 === 0;
    const subject = updateBriefing(blue?.phase ?? 0, !steady && briefingScheduled);
    const courtDuty = teams.find(team => team.stop === 1 && team.phase < departures[1]);
    const setup = courtDuty ? 1 - smoothstep(courtDuty.phase, departures[1] - 1.8, departures[1]) : 0;
    tripod.visible = setup > 0;
    tripod.scale.y = .36 + .64 * setup;
    vanAge += elapsed;
    updateVan(vanAge);
    const speechSlot = Math.floor(vanAge / 3.5);
    const speechStop = speechSlot % stops.length;
    const speechTime = vanAge % 3.5;
    const opacity = smoothstep(speechTime, .15, .40) * (1 - smoothstep(speechTime, 2.62, 2.90));
    const presenterSpeaking = subject && blue.phase >= 5.6 && blue.phase < 8.5;
    const [speakerIndex, words] = pressLines[speechStop][Math.floor(speechSlot / stops.length) % 2];
    let speechPosition = presenterSpeaking ? subject : null;

    for (const { members, stop, phase, stint, startStop } of teams) {
      const route = routes[stop], depart = departures[stop];
      const local = stops[stop], next = stops[(stop + 1) % stops.length];
      const distance = travelDistance(phase, depart, route.length);
      const walking = phase > depart;
      route.at(distance, sample);
      route.at(distance + .20, ahead);
      route.at(distance - .20, behind);
      ahead.sub(behind).normalize();
      const gather = smoothstep(distance, 0, 1.2);
      const spread = smoothstep(distance, route.length - 1.2, route.length);
      const onBridge = route.bridge && Math.abs(sample.x - route.bridge.x) < .36
        && sample.z > route.bridge.northLanding.y && sample.z < route.bridge.southLanding.y;
      const settled = stint === startStop ? 1 : smoothstep(phase, 0, 1.2);
      const record = settled * (1 - smoothstep(phase, depart - 1.25, depart));
      for (const [i, { person, head, legs, arms, equipment, camera, notebook, microphone }] of members.entries()) {
        const position = local.positions[i], destination = next.positions[i];
        const side = (i - 1) * (onBridge ? .21 : .39);
        const swing = walking ? Math.sin(distance * 8.2 + i * .8) * gather * (1 - spread) : 0;
        const x = sample.x + lerp((position.x - local.positions[0].x) * (1 - gather) + ahead.z * side * gather,
          destination.x - next.positions[0].x, spread);
        const z = sample.z + lerp((position.y - local.positions[0].y) * (1 - gather) - ahead.x * side * gather,
          destination.y - next.positions[0].y, spread);
        const working = !walking && !steady ? record : 0;
        const activeSpeaker = !presenterSpeaking && stop === speechStop && i === speakerIndex && opacity > 0
          && phase > .4 && phase < depart - 1.15;
        const beat = phase * 2.25 + i * 2.11;
        const glance = Math.sin(beat * .55) * working;
        const gesture = Math.max(0, Math.sin(beat * 1.35)) ** 2 * working;
        const emphasis = activeSpeaker ? opacity * (.55 + .45 * Math.sin(phase * 6.2)) : 0;
        person.position.set(x + .055 * glance, sample.y + Math.abs(swing) * .021, z);
        person.rotation.z = -.065 * glance;
        if (activeSpeaker) speechPosition = person.position;
        const interview = stop === 2 && subject;
        const target = stop === 0 ? local.positions[i === 0 ? 1 : 0] : local.target;
        const reportYaw = Math.atan2((interview ? subject.x : target.x) - x, (interview ? subject.z : target.y) - z);
        const direction = walking ? Math.atan2(ahead.x, ahead.z) : reportYaw + .10 * glance;
        const turn = direction - person.rotation.y;
        person.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (initialized ? 1 - Math.exp(-9 * dt) : 1);
        legs[0].rotation.x = swing * .46;
        legs[1].rotation.x = -swing * .46;
        arms[0].rotation.x = (camera ? -.76 * record : 0) - swing * .31
          - (notebook ? .92 : .30) * gesture - .34 * emphasis;
        arms[0].rotation.z = -(.21 * gesture + .27 * emphasis);
        arms[1].rotation.x = -(notebook ? 1.15 : camera ? .72 : 1.28) * record + swing * .36
          - (camera ? .09 : .31) * gesture;
        arms[1].rotation.z = .12 * gesture + .17 * emphasis;
        head.rotation.x = .16 * Math.sin(beat * 1.5) * working + (notebook ? .20 * gesture : 0);
        head.rotation.y = .33 * glance;
        if (camera) equipment.rotation.set(-.14 * gesture, interview ? 0 : .20 * glance, .055 * gesture);
        // Follow the hand position while cancelling the arm swing so the mic points up.
        if (microphone) equipment.quaternion.copy(arms[1].quaternion).invert();
      }
    }
    if (running && !steady) {
      const briefingFade = presenterSpeaking
        ? smoothstep(blue.phase, 5.6, 5.9) * (1 - smoothstep(blue.phase, 8.1, 8.5)) : 0;
      speech.position = speechPosition;
      speech.text = presenterSpeaking ? '브리핑을 시작합니다.' : words;
      speech.opacity = presenterSpeaking ? briefingFade : opacity;
    }
    initialized = true;
  };
}
