import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=new-year';
import { boatSpeed } from './boat-motion.js';
import { createBoatSpray } from './boat-spray.js?v=van';

const { euclideanModulo, lerp, smoothstep } = THREE.MathUtils;

export function createRiverCruise(voyage, riverCenter, riverHeight, seaLevel, pier) {
  const craft = new THREE.Group(), boat = new THREE.Group();
  craft.name = 'turtle-ship';
  craft.add(boat);
  // 작은 배라 누르는 영역은 넉넉하게 잡는다.
  const touch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 2.6), new THREE.MeshBasicMaterial({ visible: false }));
  touch.position.y = .3;
  craft.add(touch);
  const hullPaint = new THREE.MeshStandardMaterial({ color: 0x7a4d2c, roughness: .75 });
  const deckPaint = new THREE.MeshStandardMaterial({ color: 0x3f5a55, roughness: .5 });
  const trimPaint = new THREE.MeshStandardMaterial({ color: 0xbd563c, roughness: .7 });
  const cabinPaint = new THREE.MeshStandardMaterial({
    color: 0x241812, emissive: 0xff9d4a, emissiveIntensity: 0, roughness: .6
  });
  const hullShape = new THREE.Shape([
    [-.30, .83], [.30, .83], [.33, -.52], [.25, -.75], [0, -1.01], [-.25, -.75], [-.33, -.52]
  ].map(([x, z]) => new THREE.Vector2(x, z)));
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: .103, bevelEnabled: false }), hullPaint);
  hull.rotation.x = -Math.PI / 2;
  hull.position.y = -.025;
  hull.receiveShadow = true;
  boat.add(hull);

  function part(width, height, length, material, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    boat.add(mesh);
  }
  part(.61, .022, 1.52, deckPaint, 0, .081, -.009);
  part(.53, .109, 1.01, cabinPaint, 0, .149, -.16);
  part(.60, .020, 1.13, deckPaint, 0, .218, -.16);
  part(.51, .018, .105, trimPaint, 0, .212, .37);
  for (const z of [-.55, -.33, -.11, .11, .33]) {
    part(.542, .114, .018, deckPaint, 0, .15, z);
  }
  part(.137, .046, .20, trimPaint, 0, .110, -.67);
  voyage.add(craft);
  const spray = createBoatSpray(voyage, craft);
  // 돛대와 장군은 바다에서 서고 한강 다리 밑에서는 눕거나 안으로 들어간다. 노는 한 자루를 양옆에 나눠 놓는다.
  const joints = {}, oars = [], oarCount = 16, oarPose = new THREE.Object3D();
  oarPose.rotation.order = 'YZX';
  loadFigure('turtleship.glb').then(parts => {
    boat.clear();
    for (const [name, x, y, z] of [['boat', 0, 0, 0], ['mastA', 0, .222, .44], ['mastB', 0, .222, -.10],
      ['sailA', 0, .222, .44], ['sailB', 0, .222, -.10], ['admiral', 0, .20, -.50]]) {
      const joint = joints[name] = new THREE.Group();
      joint.position.set(x, y, z);
      // 밤에 켜지는 불빛은 포구멍 재질이 이어받는다.
      for (const mesh of wearFigure(joint, parts.get(name), { glass: cabinPaint })) mesh.castShadow = mesh.receiveShadow = true;
      boat.add(joint);
    }
    for (const { geometry, material } of parts.get('oar')) {
      const row = new THREE.InstancedMesh(geometry, material, oarCount);
      row.frustumCulled = false;
      oars.push(row);
      boat.add(row);
    }
    touch.position.y = .5;
    touch.scale.y = 1.4;
  }).catch(error => console.warn('거북선 모델을 불러오지 못해 기본 모델을 보여줍니다.', error));
  let stroke = 0, rowing = 0, ready = 0;
  function trim(raise, stand, dt, speed, wading, steady) {   // wading이면 노를 젓는다
    if (!joints.boat) return;
    const upright = smoothstep(raise, .15, .85), spread = smoothstep(raise, .55, 1);
    for (const name of ['A', 'B']) {
      joints['mast' + name].rotation.x = (1 - upright) * -Math.PI / 2;
      const sail = joints['sail' + name];
      sail.visible = spread > .02;
      sail.scale.set(1, Math.max(.02, spread), 1);
      sail.rotation.x = joints['mast' + name].rotation.x;
    }
    joints.admiral.position.y = .20 - .27 * (1 - stand);
    joints.admiral.visible = stand > .05;
    rowing = THREE.MathUtils.damp(rowing, wading ? 1 : 0, 3, dt);
    if (steady) rowing = wading ? 1 : 0;
    stroke += dt * (2.2 + Math.min(9, Math.abs(speed)) * .75) * Math.sign(speed || 1);
    for (let i = 0; i < oarCount; i++) {
      const side = i % 2 ? 1 : -1, beat = steady ? 0 : stroke - Math.floor(i / 2) * .16;
      oarPose.position.set(side * .285, .052, -.60 + Math.floor(i / 2) * .158);
      // 저을 때는 옆으로 벌리고, 쉴 때는 뱃전에 붙인다.
      const swing = (1.34 - rowing * 1.34) + rowing * Math.cos(beat) * .42;
      oarPose.rotation.set(0, side > 0 ? swing : Math.PI - swing, rowing * Math.sin(beat) * .16 + (1 - rowing) * .30);
      oarPose.updateMatrix();
      for (const row of oars) row.setMatrixAt(i, oarPose.matrix);
    }
    for (const row of oars) row.instanceMatrix.needsUpdate = true;
  }

  const faceX = Math.cos(pier.angle), faceZ = Math.sin(pier.angle);
  const pierPoint = (x, z) => new THREE.Vector3(
    pier.anchor.x + x * faceX + z * faceZ, 0, pier.anchor.y - x * faceZ + z * faceX
  );
  const routePoints = [new THREE.Vector3(-37, 0, -1.5)];
  for (let x = -28; x <= 28; x += 2) {
    // Keep clear of the edge piers to the west and the Olympic Bridge's central tower.
    const lane = .33 + .17 * smoothstep(x, 1.2, 4.6) + .10 * smoothstep(x, 8, 10.3)
      - .32 * Math.exp(-(((x + 6.7) / 2.2) ** 2));                 // 국회 앞은 호안이 강 쪽으로 나와 있다
    routePoints.push(new THREE.Vector3(x, 0, riverCenter(x) + lane));
  }
  for (const [x, z] of [[37, 3.8], [36, 19], [26, 30.5]])
    routePoints.push(new THREE.Vector3(x, 0, z));
  const berthZ = pier.edgeZ + .72;
  routePoints.push(pierPoint(11.4, berthZ + 3.65), pierPoint(5.8, berthZ + 1.30), pierPoint(2.8, berthZ + .15));
  const berthIndex = routePoints.length;
  routePoints.push(pierPoint(0, berthZ), pierPoint(-2.85, berthZ + .16),
    pierPoint(-7.6, berthZ + 1.75), pierPoint(-13.8, berthZ + 3.50));
  for (const [x, z] of [[-26, 28], [-38, 14]])
    routePoints.push(new THREE.Vector3(x, 0, z));
  const route = new THREE.CatmullRomCurve3(routePoints, true);
  const samplesPerLeg = 24;
  route.arcLengthDivisions = routePoints.length * samplesPerLeg;
  const distances = route.getLengths();
  const length = distances.at(-1);
  const berthDistance = distances[berthIndex * samplesPerLeg];
  const cruiseSpeed = 2.18, approachLength = 6.7, departureLength = 5.8, dwell = 6.8;
  const approachTime = 2 * approachLength / cruiseSpeed;
  const departureTime = 2 * departureLength / cruiseSpeed;
  const launchAt = approachTime + dwell;
  const cruisingAt = launchAt + departureTime;
  const lapTime = cruisingAt + (length - approachLength - departureLength) / cruiseSpeed;
  const approachStart = berthDistance - approachLength;
  let delay = 1.9;
  function flightSample(time) {
    const phase = euclideanModulo(time - delay, lapTime);
    if (phase < approachTime) {
      const fraction = phase / approachTime;
      return { distance: approachStart + approachLength * (2 * fraction - fraction ** 2),
        speed: cruiseSpeed * (1 - fraction), docked: false };
    }
    if (phase < launchAt) return { distance: berthDistance, speed: 0, docked: true };
    if (phase < cruisingAt) {
      const fraction = (phase - launchAt) / departureTime;
      return { distance: berthDistance + departureLength * fraction ** 2,
        speed: cruiseSpeed * fraction, docked: false };
    }
    return { distance: berthDistance + departureLength + cruiseSpeed * (phase - cruisingAt),
      speed: cruiseSpeed, docked: false };
  }

  const pixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < pixels.length / 4; i++) {
    const radius = Math.hypot((i % 32 + .5) / 16 - 1, (Math.floor(i / 32) + .5) / 16 - 1);
    pixels.set([255, 207, 142, Math.round(255 * (1 - smoothstep(radius, .02, 1)) ** 1.65)], i * 4);
  }
  const glow = new THREE.DataTexture(pixels, 32, 32);
  glow.colorSpace = THREE.SRGBColorSpace;
  glow.minFilter = glow.magFilter = THREE.LinearFilter;
  glow.needsUpdate = true;
  function waterReflection(name, width, depth) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({
      map: glow, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending
    }));
    mesh.name = name;
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    voyage.add(mesh);
    return mesh;
  }
  const reflection = waterReflection('cruise-cabin-reflection', 1.36, 2.94);
  const lampReflections = pier.lamps.map(({ x, y }, i) => {
    const glow = waterReflection('cruise-pier-reflection', .92, 2.85);
    const water = pierPoint(x, y + 1.67);
    glow.position.set(water.x, seaLevel + .018, water.z);
    glow.rotation.z = pier.angle;
    return { glow, phase: i * 1.8 };
  });

  const wakeMaterial = new THREE.LineBasicMaterial({
    color: 0xb7e4e7, vertexColors: true, transparent: true, opacity: .76, depthWrite: false
  });
  const wakeSegments = 8;
  const wakePositions = new Float32Array(wakeSegments * 4 * 3);
  const wakeColors = new Float32Array(wakeSegments * 4 * 4);
  const wakeGeometry = new THREE.BufferGeometry();
  wakeGeometry.setAttribute('position', new THREE.BufferAttribute(wakePositions, 3).setUsage(THREE.DynamicDrawUsage));
  wakeGeometry.setAttribute('color', new THREE.BufferAttribute(wakeColors, 4).setUsage(THREE.DynamicDrawUsage));
  const wake = new THREE.LineSegments(wakeGeometry, wakeMaterial);
  wake.name = 'cruise-wake';
  wake.frustumCulled = false;
  wake.renderOrder = 3;
  voyage.add(wake);

  const position = new THREE.Vector3(), forward = new THREE.Vector3(), wakePoint = new THREE.Vector3();
  const wakeTangent = new THREE.Vector3();
  const at = distance => euclideanModulo(distance, length) / length;

  function waterHeight(x, z, lift) {
    if (Math.abs(x) >= 29) return seaLevel;
    const center = riverCenter(x);
    const channel = 1 - smoothstep(Math.abs(z - center), 1.7, 2.45);
    const mouth = 1 - smoothstep(Math.abs(x), 25.7, 28.7);
    return lerp(seaLevel, Math.max(seaLevel, riverHeight(x)) + lift * mouth, channel);
  }

  // 1이면 돛대를 세우고 0이면 눕힌다. 다리가 있는 한강 안쪽에서만 눕힌다.
  function mastRoom(x, z) {
    if (Math.abs(x) >= 21 || Math.abs(z - riverCenter(x)) > 3.5) return 1;
    return smoothstep(Math.abs(x), 14.5, 20.5);
  }

  // 직접 모는 동안의 배와 지나온 자리, 조종을 마치고 항로로 돌아가는 움직임
  let helm = null, rejoin = null, lastTime = null;
  const track = [];
  const turnBetween = (from, to) => euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
  function trackAt(time) {
    for (let i = track.length - 1; i > 0; i--) {
      const before = track[i - 1], after = track[i];
      if (before.time > time) continue;
      const part = Math.min(1, (time - before.time) / (after.time - before.time || 1));
      return { x: lerp(before.x, after.x, part), z: lerp(before.z, after.z, part),
        yaw: before.yaw + turnBetween(before.yaw, after.yaw) * part, speed: lerp(before.speed, after.speed, part) };
    }
    return track[0];
  }
  // 항로에서 지금 배와 가장 가까운 곳에 닿는 시각을 찾는다.
  function nearestPhase(x, z) {
    let best = 0, gap = Infinity;
    for (let phase = 0; phase < lapTime; phase += .1) {
      route.getPointAt(at(flightSample(phase + delay).distance), position);
      const distance = Math.hypot(position.x - x, position.z - z);
      if (distance < gap) { gap = distance; best = phase; }
    }
    return { phase: best, gap };
  }

  function updateCruise(time, nightPower, steady, islandLift) {
    const dt = THREE.MathUtils.clamp(time - (lastTime ?? time), 0, .05);
    lastTime = time;
    const { distance, speed, docked } = helm ? { distance: 0, speed: helm.speed, docked: false }
      : steady ? { distance: berthDistance, speed: 0, docked: true } : flightSample(time);
    let yaw;
    if (helm) {
      position.set(helm.x, 0, helm.z);
      yaw = helm.yaw;
    } else {
      const t = at(distance);
      route.getPointAt(t, position);
      route.getTangentAt(t, forward);
      yaw = Math.atan2(forward.x, forward.z);
      if (rejoin) {
        const left = 1 - smoothstep(time - rejoin.time, 0, 3);
        position.x += (rejoin.x - rejoin.toX) * left;
        position.z += (rejoin.z - rejoin.toZ) * left;
        yaw += turnBetween(rejoin.toYaw, rejoin.yaw) * left;
        if (left <= 0) rejoin = null;
      }
    }
    const water = waterHeight(position.x, position.z, islandLift);
    const moving = Math.min(1, Math.abs(speed) / cruiseSpeed);
    const bob = docked ? .005 : helm ? .008 + .010 * helm.boosting : .008;
    craft.position.set(position.x, water + (steady ? 0 : Math.sin(time * 2.4) * bob), position.z);
    craft.rotation.y = yaw;
    boat.rotation.z = steady ? 0 : Math.sin(time * 2) * (.008 + .014 * moving);
    boat.rotation.x = 0;
    boat.position.y = 0;
    // 싸울 때도 돛대를 눕혀 앞을 틔운다.
    ready = THREE.MathUtils.damp(ready, helm?.fighting ? 1 : 0, 2.6, dt);
    const room = mastRoom(position.x, position.z), raise = room * (1 - ready);
    trim(raise, smoothstep(room, .15, .85), dt, speed, room > .9 && Math.abs(speed) > .15 && !docked, steady);
    if (helm) {
      // 돌 때 안쪽으로 기울고, 부스터를 켜면 뱃머리가 들린다.
      const pace = helm.speed / boatSpeed.top;
      boat.rotation.z += helm.rudder * Math.min(1.2, Math.abs(pace)) * .15;
      // 다리 밑에서는 머리가 닿지 않게 덜 들린다.
      const freely = .04 + .96 * room;
      boat.rotation.x = (-.012 * pace - .085 * helm.boosting * Math.min(1, pace) + .05 * helm.bumped) * freely;
      if (!steady) boat.rotation.x += Math.sin(time * 9) * .012 * helm.boosting * freely;
      boat.position.y = .035 * helm.boosting * freely;
      if (dt > 0) track.push({ x: helm.x, z: helm.z, yaw, speed: helm.speed, time });
      while (track.length > 2 && track[1].time < time - 2.4) track.shift();
    }
    spray.update(dt, time, helm, helm ? age => trackAt(time - age) : null,
      (x, z) => waterHeight(x, z, islandLift), steady, nightPower);

    cabinPaint.emissiveIntensity = nightPower * 1.12;
    reflection.visible = nightPower > .01;
    if (reflection.visible) {
      const waterOffset = docked ? .32 : 0;
      reflection.position.set(position.x + faceZ * waterOffset, water + .019, position.z + faceX * waterOffset);
      reflection.rotation.z = -yaw;
      reflection.material.opacity = nightPower * (steady ? .43 : .40 + Math.sin(time * 6) * .046);
    }
    for (const { glow, phase } of lampReflections) {
      glow.visible = nightPower > .01;
      glow.material.opacity = nightPower * (steady ? .37 : .37 + Math.sin(time * 4.1 + phase) * .062);
      glow.scale.x = steady ? 1 : 1 + Math.sin(time * 3.2 + phase) * .12;
    }

    wake.visible = !steady && !helm && !rejoin;
    if (!wake.visible) return;
    let vertex = 0;
    for (const side of [-1, 1]) {
      for (let line = 0; line < wakeSegments; line++) {
        for (let edge = 0; edge < 2; edge++) {
          const age = .31 + (line + edge) * .21;
          const previous = flightSample(time - age);
          const priorMotion = previous.speed / cruiseSpeed;
          const s = at(previous.distance - .34);
          route.getPointAt(s, wakePoint);
          route.getTangentAt(s, wakeTangent);
          const flare = .16 + age * .45 * priorMotion;
          wakePoint.x += wakeTangent.z * side * flare;
          wakePoint.z -= wakeTangent.x * side * flare;
          wakePoint.y = waterHeight(wakePoint.x, wakePoint.z, islandLift) + .021;
          wakePositions[3 * vertex] = wakePoint.x;
          wakePositions[3 * vertex + 1] = wakePoint.y;
          wakePositions[3 * vertex + 2] = wakePoint.z;
          const shimmer = .83 + Math.sin(time * 4.4 + side * .6 + age * 4) * .16;
          const fade = (1 - smoothstep(age, .35, 1.99)) * priorMotion * (.37 + .63 * moving) * shimmer;
          wakeColors[4 * vertex] = wakeColors[4 * vertex + 1] = wakeColors[4 * vertex + 2] = 1;
          wakeColors[4 * vertex + 3] = fade;
          vertex++;
        }
      }
    }
    wakeGeometry.attributes.position.needsUpdate = wakeGeometry.attributes.color.needsUpdate = true;
  }
  return Object.assign(updateCruise, {
    craft, touch, waterHeight, muzzle: new THREE.Vector3(0, .17, 1.16),
    place: steady => ({ x: craft.position.x, z: craft.position.z, yaw: craft.rotation.y,
      speed: steady ? 0 : flightSample(lastTime).speed }),
    // 이 배를 직접 몬다. body는 boat-motion.js의 배이고 바뀐 자리를 매 프레임 따라간다.
    hold(body) {
      helm = body;
      rejoin = null;
      track.length = 0;
    },
    // 항로에서 가장 가까운 곳으로 돌려보낸다. 멀리 나갔으면 바로 옮긴다.
    release(time) {
      const { x, z, yaw } = helm;
      helm = null;
      const { phase, gap } = nearestPhase(x, z);
      delay = time - phase;
      if (gap > 4) return;
      const t = at(flightSample(time).distance);
      route.getPointAt(t, position);
      route.getTangentAt(t, forward);
      rejoin = { x, z, yaw, time, toX: position.x, toZ: position.z, toYaw: Math.atan2(forward.x, forward.z) };
    }
  });
}
