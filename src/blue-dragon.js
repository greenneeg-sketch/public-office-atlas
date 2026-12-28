import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

const SECTION_COUNT = 34;
const SIDES = 9;
const MODEL_LENGTH = 5.6; // scripts/blender/dragon.py의 LENGTH
const DURATION = 13.6;
const BODY_LAG = .092;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

const jade = new THREE.MeshStandardMaterial({ color: 0x247f88, metalness: .42, roughness: .34 });
const blue = new THREE.MeshStandardMaterial({ color: 0x174c7c, metalness: .32, roughness: .34 });
const ivory = new THREE.MeshStandardMaterial({ color: 0xb8dddd, roughness: .46 });
const gold = new THREE.MeshStandardMaterial({ color: 0xe4ba68, metalness: .5, roughness: .36 });

function ellipsoid(parent, material, position, scale) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function curvedDetail(parent, material, points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, radius, 5, false), material));
}

function dragonHead() {
  const head = new THREE.Group();
  ellipsoid(head, jade, [0, 0, .03], [.28, .25, .35]);
  ellipsoid(head, jade, [0, -.04, .32], [.245, .14, .29]);
  ellipsoid(head, ivory, [0, -.14, .29], [.21, .08, .27]);
  ellipsoid(head, blue, [0, .16, -.18], [.26, .18, .26]);
  const eye = new THREE.MeshStandardMaterial({ color: 0xffdc88, emissive: 0xffab36, emissiveIntensity: .75 });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x142631 });
  for (const side of [-1, 1]) {
    ellipsoid(head, eye, [side * .215, .071, .18], [.082, .066, .104]);
    ellipsoid(head, pupil, [side * .269, .071, .218], [.027, .043, .041]);
    ellipsoid(head, blue, [side * .215, .13, .13], [.082, .066, .15]);
    ellipsoid(head, blue, [side * .29, .085, -.12], [.1, .16, .085]).rotation.z = -side * .35;
    curvedDetail(head, gold, [[side * .14, .15, -.13], [side * .21, .34, -.21],
      [side * .27, .45, -.37], [side * .31, .46, -.49]], .028);
    curvedDetail(head, gold, [[side * .21, .32, -.24], [side * .15, .43, -.27], [side * .16, .49, -.34]], .019);
    curvedDetail(head, ivory, [[side * .19, -.02, .46], [side * .33, -.065, .53],
      [side * .52, -.005, .59], [side * .65, .13, .48]], .013);
    ellipsoid(head, blue, [side * .13, .038, .5], [.04, .032, .04]);
  }
  return head;
}

function dragonPaw(side) {
  const paw = new THREE.Group();
  curvedDetail(paw, jade, [[side * .095, -.03, 0], [side * .28, -.19, -.05],
    [side * .3, -.29, .14]], .055);
  ellipsoid(paw, jade, [side * .31, -.3, .16], [.084, .046, .1]);
  for (const toe of [-1, 0, 1]) {
    curvedDetail(paw, gold, [[side * .31 + toe * .038, -.3, .18],
      [side * .31 + toe * .049, -.31, .25]], .012);
  }
  return paw;
}

function dragonBody() {
  const positions = new Float32Array(SECTION_COUNT * SIDES * 3);
  const normals = new Float32Array(positions.length);
  const colors = new Float32Array(positions.length);
  const upper = new THREE.Color(0x277c92);
  const belly = new THREE.Color(0x91cdd1);
  const dark = new THREE.Color(0x205184);
  const tint = new THREE.Color();
  const indices = [];
  for (let i = 0; i < SECTION_COUNT; i++) {
    for (let j = 0; j < SIDES; j++) {
      const at = i * SIDES + j;
      const next = i * SIDES + (j + 1) % SIDES;
      const vertical = Math.sin(j * Math.PI * 2 / SIDES);
      tint.copy(vertical > 0 ? dark : upper).lerp(belly, Math.max(0, -vertical) * .8);
      tint.multiplyScalar(.89 + .11 * Math.sin(i * 2.4 + j * 1.3) ** 2);
      tint.toArray(colors, at * 3);
      if (i + 1 < SECTION_COUNT) indices.push(at, next, at + SIDES, next, next + SIDES, at + SIDES);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const body = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .36, metalness: .24, side: THREE.DoubleSide
  }));
  body.frustumCulled = false;
  return body;
}

// 곧게 만든 몸통을 마디마다 하나씩 둔 뼈에 묶는다. 앞뒤 두 뼈가 거리만큼 나눠 끈다.
function skinBody({ geometry, material }) {
  const { position } = geometry.attributes;
  const step = MODEL_LENGTH / (SECTION_COUNT - 1);
  const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const along = THREE.MathUtils.clamp(-position.getZ(i) / step, 0, SECTION_COUNT - 1);
    const section = Math.min(SECTION_COUNT - 2, Math.floor(along));
    indices.set([section, section + 1], i * 4);
    weights.set([1 - along + section, along - section], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const bones = Array.from({ length: SECTION_COUNT }, () => new THREE.Bone());
  const inverses = bones.map((_, i) => new THREE.Matrix4().makeTranslation(0, 0, i * step));
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(...bones);
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  mesh.frustumCulled = false;
  return { mesh, bones, step };
}

export function createBlueDragon(island, building, summit, flightFloor) {
  const root = new THREE.Group();
  root.name = 'blue-dragon';
  root.position.set(summit.x, 0, summit.z);
  root.visible = false;
  island.add(root);
  const body = dragonBody();
  const head = dragonHead();
  head.name = 'blue-dragon-head';
  root.add(body, head);
  const pickGeometry = new THREE.SphereGeometry(.57, 10, 8);
  const pickMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const picks = [0, 5, 10, 16, 23, 29].map(section => {
    const mesh = new THREE.Mesh(pickGeometry, pickMaterial);
    root.add(mesh);
    return { section, mesh };
  });
  const pickables = picks.map(({ mesh }) => mesh);
  const spines = Array.from({ length: 14 }, (_, i) => {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(.07, .21, 4), i % 3 === 0 ? jade : blue);
    root.add(fin);
    return fin;
  });
  const feet = [5, 17].flatMap(section => [-1, 1].map(side => {
    const mesh = dragonPaw(side);
    root.add(mesh);
    return { mesh, section };
  }));
  let scaled = null;
  // 날아오르기 9초 전에 받는다. 오기 전에 부르면 기본 모양으로 먼저 난다.
  let fetching;
  const fetchModel = () => fetching ??= loadFigure('dragon.glb').then(joints => {
    scaled = joints.get('body').map(skinBody);
    root.remove(body, ...spines);
    root.add(...scaled.map(({ mesh }) => mesh));
    for (const [i, name] of ['head', 'pawL', 'pawR', 'pawL', 'pawR'].entries()) {
      const group = i ? feet[i - 1].mesh : head;
      group.clear();
      wearFigure(group, joints.get(name));
    }
    // 밤하늘에서도 윤곽이 보이도록 스스로 은은하게 빛난다.
    const glow = { eye: [0xffab36, .55], skin: [0x1f7f96, .2], horn: [0x9c6f28, .22] };
    for (const { material } of [...joints.values()].flat()) {
      const light = glow[material.name];
      if (light) { material.emissive.set(light[0]); material.emissiveIntensity = light[1]; }
    }
    shapeDragon(0, true);
  }).catch(error => console.warn('청룡 모델을 불러오지 못해 기본 모델을 보여줍니다.', error));
  const peak = summit.y;
  const houseX = building.x - summit.x, houseZ = building.z - summit.z;
  // Both ends of the flight pass inside the peak on its far slope. The
  // final descent leaves enough distance for the entire trailing body to enter.
  const trail = [
    [-.30, .74, -.96], [-.36, 3.9, -.74], [-.34, peak - .52, -.43],
    [-.12, peak + .66, -.22], [1.32, peak + .94, 1.75],
    [houseX + 4.6, 6.85, houseZ - .4], [houseX + 2.55, 6.35, houseZ + 3.65],
    [houseX - 1.3, 6.8, houseZ + 4], [houseX - 4.55, 6.25, houseZ + 1.8],
    [houseX - 4.9, 6.6, houseZ - 2.4], [houseX - 2.45, peak + .46, houseZ - 5.9],
    [-.23, peak + .83, -.31], [.16, peak - .57, -.52], [.29, 4.75, -.68],
    [.31, 1.65, -.72], [.31, .25, -.74]
  ].map(point => new THREE.Vector3(...point));
  const orbit = new THREE.CatmullRomCurve3(trail);
  orbit.arcLengthDivisions = 220;
  const bodyLength = orbit.getLength() * BODY_LAG;
  // 청룡 등장 천둥 번개: 지그재그 번개 줄기 + 부드러운 섬광 (과도한 깜빡임 금지)
  const boltMaterial = new THREE.MeshBasicMaterial({
    color: 0xeaf4ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const boltGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0x9fc8ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  let bolt = null, boltGlow = null;
  const flashLight = new THREE.PointLight(0xcfe6ff, 0, 60, 1.4);
  flashLight.position.set(.3, peak + 4, -.45);
  root.add(flashLight);
  const strikes = [2.24, 2.78, 4.85]; // Two strikes near the summit, then one on the way out.
  let strikeIndex = 0, strikeAt = -10;
  function makeBolt() {
    for (const old of [bolt, boltGlow]) {
      if (old) { old.removeFromParent(); old.geometry.dispose(); }
    }
    const topX = (Math.random() - .5) * 4;
    const topZ = -.7 + (Math.random() - .5) * 2.4;
    const pts = [];
    let x = topX, z = topZ;
    for (let i = 0; i <= 7; i++) {
      pts.push(new THREE.Vector3(x, peak + 8.7 - i * 1.35, z));
      x += (Math.random() - .5) * 1.15;
      z += (Math.random() - .5) * .8;
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    bolt = new THREE.Mesh(new THREE.TubeGeometry(curve, 42, .045, 5, false), boltMaterial);
    boltGlow = new THREE.Mesh(new THREE.TubeGeometry(curve, 42, .16, 5, false), boltGlowMaterial);
    bolt.frustumCulled = boltGlow.frustumCulled = false;
    root.add(boltGlow, bolt);
  }
  function updateLightning(elapsed) {
    if (strikeIndex < strikes.length && elapsed >= strikes[strikeIndex]) {
      strikeAt = elapsed;
      strikeIndex++;
      makeBolt();
    }
    const age = elapsed - strikeAt;
    // 짧고 부드럽게: 빠르게 켜졌다 서서히 잦아든다 (스트로브 금지)
    const flash = age < 0 || age > .55 ? 0
      : Math.min(1, age / .05) * Math.pow(1 - age / .55, 1.6);
    boltMaterial.opacity = flash * .9;
    boltGlowMaterial.opacity = flash * .32;
    flashLight.intensity = flash * 260;
    if (bolt) bolt.visible = boltGlow.visible = flash > .01;
  }
  const points = Array.from({ length: SECTION_COUNT }, () => new THREE.Vector3());
  const backwards = new THREE.Vector3();
  const right = new THREE.Vector3();
  const upper = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const across = new THREE.Vector3(), ahead = new THREE.Vector3(), frame = new THREE.Matrix4();
  const history = [];
  let startedAt = null, controlled = null, returning = null;
  let nextAt = 24, flightElapsed = 0;
  const approach = new THREE.Vector3();

  function pose(elapsed) {
    const progress = THREE.MathUtils.clamp(elapsed / DURATION, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const travel = progress * .35 + eased * .65;
    const swell = Math.sin(Math.PI * progress);
    for (const [i, point] of points.entries()) {
      const s = i / (SECTION_COUNT - 1);
      orbit.getPointAt(Math.max(0, travel - s * BODY_LAG), point);
      point.y += Math.sin(s * 9.2 - elapsed * 5.2) * .28 * Math.sin(Math.PI * s) * (.45 + .55 * swell);
      point.z += Math.cos(s * 10 - elapsed * 4.2) * .14 * Math.sin(Math.PI * s) * (.45 + .55 * swell);
    }
    shapeDragon(elapsed);
  }

  function shapeDragon(elapsed, steady = false) {
    const { position, normal } = body.geometry.attributes;
    for (const { section, mesh } of picks) mesh.position.copy(points[section]);
    for (const [i, point] of points.entries()) {
      backwards.subVectors(points[Math.min(i + 1, SECTION_COUNT - 1)], points[Math.max(i - 1, 0)]);
      if (backwards.lengthSq() < .00001) backwards.set(-1, 0, 0);
      const reach = backwards.length() / (i > 0 && i < SECTION_COUNT - 1 ? 2 : 1);
      backwards.normalize();
      right.crossVectors(UP, backwards).normalize();
      if (right.lengthSq() < .001) right.set(1, 0, 0);
      upper.crossVectors(backwards, right).normalize();
      const s = i / (SECTION_COUNT - 1);
      const radius = .029 + .17 * Math.pow(1 - s, .55) + .023 * Math.sin(s * Math.PI);
      for (const { bones, step } of scaled ?? []) {
        const bone = bones[i];
        bone.position.copy(point);
        bone.quaternion.setFromRotationMatrix(frame.makeBasis(across.copy(right).negate(), upper, ahead.copy(backwards).negate()));
        bone.scale.z = THREE.MathUtils.clamp(reach / step, .4, 1.8);
      }
      for (let j = 0; !scaled && j < SIDES; j++) {
        const angle = j * Math.PI * 2 / SIDES;
        radial.copy(right).multiplyScalar(Math.cos(angle)).addScaledVector(upper, Math.sin(angle));
        const vertex = i * SIDES + j;
        position.setXYZ(vertex, point.x + radius * radial.x, point.y + radius * radial.y, point.z + radius * radial.z);
        normal.setXYZ(vertex, radial.x, radial.y, radial.z);
      }
      if (i % 2 === 0 && i / 2 < spines.length) {
        const fin = spines[i / 2];
        fin.position.copy(point).addScaledVector(upper, radius + .045);
        fin.quaternion.setFromUnitVectors(UP, upper);
        fin.scale.setScalar(1 - .55 * s);
      }
      for (const { mesh, section } of feet) {
        if (i !== section) continue;
        mesh.position.copy(point);
        mesh.quaternion.setFromUnitVectors(FORWARD, backwards.clone().negate());
        mesh.rotateX(steady ? 0 : Math.sin(elapsed * 4.6 + section) * .28);   // 발로 노 젓듯
      }
      if (i === 0) {
        head.position.copy(point);
        head.quaternion.setFromUnitVectors(FORWARD, backwards.negate());
        head.rotateZ(steady ? 0 : Math.sin(elapsed * 1.15) * .16);   // 방향을 틀 때 몸을 기울인다
        head.rotateX(steady ? 0 : Math.sin(elapsed * 2.3) * .05);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  function remember(point) {
    const last = history.at(-1);
    const distance = last ? point.distanceTo(last.point) : 0;
    if (last && distance < .008) return;
    const length = (last?.length ?? 0) + distance;
    history.push({ point: point.clone(), length });
    while (history.length > 2 && history[1].length < length - bodyLength - .32) history.shift();
  }

  // Sample the turns by distance so the body follows the head around bends.
  function trailBehind(point, elapsed, steady) {
    remember(point);
    const length = history.at(-1).length;
    let index = history.length - 1;
    for (const [section, bodyPoint] of points.entries()) {
      const distance = length - bodyLength * section / (SECTION_COUNT - 1);
      while (index > 0 && history[index - 1].length > distance) index--;
      const upper = history[index], lower = history[Math.max(0, index - 1)];
      const interval = upper.length - lower.length;
      const t = interval ? THREE.MathUtils.clamp((distance - lower.length) / interval, 0, 1) : 0;
      bodyPoint.lerpVectors(lower.point, upper.point, t);
      if (!steady && section) bodyPoint.y += Math.sin(section * .26 - elapsed * 4.5) * .095 * Math.sin(section / SECTION_COUNT * Math.PI);
    }
    shapeDragon(elapsed, steady);
  }

  function guide(time, dx, dz, steady) {
    const dt = THREE.MathUtils.clamp(time - controlled.time, 0, .05);
    controlled.time = time;
    controlled.vx = THREE.MathUtils.damp(controlled.vx, dx * 8.3, 5.4, dt);
    controlled.vz = THREE.MathUtils.damp(controlled.vz, dz * 8.3, 5.4, dt);
    const point = controlled.point;
    const x = point.x + root.position.x + controlled.vx * dt;
    const z = point.z + root.position.z + controlled.vz * dt;
    const limit = Math.max(1, Math.hypot(x, z) / 25.8);
    point.x = x / limit - root.position.x;
    point.z = z / limit - root.position.z;
    const floor = flightFloor(point.x + root.position.x, point.z + root.position.z);
    const y = Math.max(controlled.altitude, floor);
    point.y = Math.max(floor, THREE.MathUtils.damp(point.y, y, 4.4, dt));
    trailBehind(point, time - startedAt, steady);
  }

  function beginControl(time) {
    if (!canControl()) return false;
    const velocity = points[0].clone().sub(points[2]);
    velocity.y = 0;
    velocity.normalize().multiplyScalar(3.5);
    controlled = { time, point: points[0].clone(), altitude: points[0].y, vx: velocity.x, vz: velocity.z };
    history.length = 0;
    for (let i = points.length - 1; i >= 0; i--) remember(points[i]);
    clearLightning();
    return true;
  }

  function returnToPeak(time) {
    if (!controlled) return;
    const from = controlled.point.clone();
    let height = Math.max(from.y, peak + 2.6);
    const edge = trail[11];
    const halfway = from.clone().lerp(edge, .50);
    for (const point of [from, halfway, edge]) height = Math.max(height, flightFloor(point.x + root.position.x, point.z + root.position.z) + .9);
    const climb = from.clone().add(new THREE.Vector3(controlled.vx * .12, 0, controlled.vz * .12));
    climb.y = height;
    halfway.y = height;
    const path = new THREE.CatmullRomCurve3([from, climb, halfway, ...trail.slice(11)]);
    returning = { time, path, duration: Math.max(2.55, path.getLength() / 9.6) };
    controlled = null;
  }

  function canControl() {
    return root.visible && !controlled && !returning && flightElapsed >= 2.96 && flightElapsed < 10.55;
  }

  function clearLightning() {
    boltMaterial.opacity = boltGlowMaterial.opacity = 0;
    flashLight.intensity = 0;
    if (bolt) bolt.visible = boltGlow.visible = false;
  }

  function finish(time) {
    clearLightning();
    root.visible = false;
    pose(0);
    controlled = returning = null;
    startedAt = null;
    flightElapsed = 0;
    nextAt = time + 32;
  }

  function play(time) {
    if (startedAt !== null) return;
    fetchModel();
    startedAt = time;
    strikeIndex = 0;
    strikeAt = -10;
    pose(0);
    root.visible = true;
  }

  pose(0);
  return {
    get active() { return startedAt !== null; },
    get strikes() { return strikeIndex; },
    head, pickables, canControl, beginControl, guide, returnToPeak, play,
    changeAltitude(amount) {
      if (!controlled) return;
      const current = amount > 0 ? Math.max(controlled.altitude, controlled.point.y) : controlled.altitude;
      controlled.altitude = THREE.MathUtils.clamp(current + amount, 5.35, 17.5);
    },
    update(time, allowAuto, steady = false) {
      if (time >= nextAt - 9 && !steady) fetchModel();
      if (startedAt === null && allowAuto && time >= nextAt) play(time);
      if (startedAt === null || controlled) return;
      if (returning) {
        const progress = Math.min(1, (time - returning.time) / returning.duration);
        trailBehind(returning.path.getPointAt(progress, approach), time - startedAt, steady);
        if (progress >= 1) finish(time);
        return;
      }
      flightElapsed = time - startedAt;
      pose(Math.min(DURATION, flightElapsed));
      updateLightning(flightElapsed);
      if (flightElapsed >= DURATION) finish(time);
    }
  };
}
