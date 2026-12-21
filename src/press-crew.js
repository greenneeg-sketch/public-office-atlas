import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const box = new THREE.BoxGeometry(1, 1, 1);
const face = new THREE.IcosahedronGeometry(1, 1);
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

function makeReporter({ color, skin, hair, camera, notebook, speaker = false, woman = false }) {
  const person = new THREE.Group();
  if (woman) person.name = 'woman-field-reporter';
  const jacket = paint(color), skinTone = paint(skin), hairColor = paint(hair);
  piece(person, box, jacket, [0, .56, 0], [.244, .328, .163]);
  piece(person, box, paper, [0, .655, .088], [.067, .123, .021]);
  const head = new THREE.Group();
  head.position.set(0, .824, 0);
  person.add(head);
  piece(head, face, skinTone, [0, 0, 0], [.098, .105, .092]);
  piece(head, face, hairColor, [0, .048, -.014], [.103, .070, .094]);
  if (woman) {
    // Keep the face clear and shape the longer cut around the sides and back.
    piece(head, face, hairColor, [0, -.057, -.065], [.115, .136, .059]);
    for (const side of [-1, 1]) {
      const lock = piece(head, face, hairColor, [side * .087, -.041, -.014], [.043, .121, .075]);
      lock.rotation.z = side * -.12;
    }
    const fringe = piece(head, face, hairColor, [.025, .070, .050], [.080, .031, .060]);
    fringe.rotation.z = -.28;
  }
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

function makeCrew(stage, name, colors, womanLead) {
  const group = new THREE.Group();
  group.name = name;
  stage.add(group);
  const members = [
    { color: colors[0], skin: 0xdca184, hair: 0x302b29, woman: womanLead },
    { color: colors[1], skin: 0xbf866d, hair: 0x48332b, camera: true },
    { color: colors[2], skin: 0xc99270, hair: 0x242a30, notebook: true }
  ].map(makeReporter);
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
    members: makeCrew(stage, `rotating-press-team-${index + 1}`, colors, index === 0),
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
      for (const [i, { person, head, legs, arms, equipment, camera, notebook }] of members.entries()) {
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
