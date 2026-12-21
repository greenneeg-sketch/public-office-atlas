import * as THREE from 'three';

const SECTION_COUNT = 34;
const SIDES = 9;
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

export function createBlueDragon(island, building, summit) {
  const root = new THREE.Group();
  root.name = 'blue-dragon';
  root.position.set(summit.x, 0, summit.z);
  root.visible = false;
  island.add(root);
  const body = dragonBody();
  const head = dragonHead();
  head.name = 'blue-dragon-head';
  root.add(body, head);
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
  const target = new THREE.Vector3();
  let startedAt = null;
  let nextAt = 24;

  function pose(elapsed) {
    const { position, normal } = body.geometry.attributes;
    const progress = THREE.MathUtils.clamp(elapsed / DURATION, 0, 1);
    // 나올 때와 사라질 때는 천천히, 한 바퀴 도는 동안은 빠르게
    const eased = progress * progress * (3 - 2 * progress);
    const travel = progress * .35 + eased * .65;
    const swell = Math.sin(Math.PI * progress);   // 몸통 물결은 중간에 가장 크게
    for (const [i, point] of points.entries()) {
      const s = i / (SECTION_COUNT - 1);
      orbit.getPointAt(Math.max(0, travel - s * BODY_LAG), target);
      target.y += Math.sin(s * 9.2 - elapsed * 5.2) * .28 * Math.sin(Math.PI * s) * (.45 + .55 * swell);
      target.z += Math.cos(s * 10 - elapsed * 4.2) * .14 * Math.sin(Math.PI * s) * (.45 + .55 * swell);
      point.copy(target);
    }
    for (const [i, point] of points.entries()) {
      backwards.subVectors(points[Math.min(i + 1, SECTION_COUNT - 1)], points[Math.max(i - 1, 0)]);
      if (backwards.lengthSq() < .00001) backwards.set(-1, 0, 0);
      backwards.normalize();
      right.crossVectors(UP, backwards).normalize();
      if (right.lengthSq() < .001) right.set(1, 0, 0);
      upper.crossVectors(backwards, right).normalize();
      const s = i / (SECTION_COUNT - 1);
      const radius = .029 + .17 * Math.pow(1 - s, .55) + .023 * Math.sin(s * Math.PI);
      for (let j = 0; j < SIDES; j++) {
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
        mesh.rotateX(Math.sin(elapsed * 4.6 + section) * .28);   // 발로 노 젓듯
      }
      if (i === 0) {
        head.position.copy(point);
        head.quaternion.setFromUnitVectors(FORWARD, backwards.negate());
        head.rotateZ(Math.sin(elapsed * 1.15) * .16);   // 방향을 틀 때 몸을 기울인다
        head.rotateX(Math.sin(elapsed * 2.3) * .05);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  function play(time) {
    if (startedAt !== null) return;
    startedAt = time;
    strikeIndex = 0;
    strikeAt = -10;
    pose(0);
    root.visible = true;
  }

  pose(0);
  return {
    get active() { return startedAt !== null; },
    play,
    update(time, allowAuto) {
      if (startedAt === null && allowAuto && time >= nextAt) play(time);
      if (startedAt === null) return;
      const elapsed = time - startedAt;
      pose(Math.min(DURATION, elapsed));
      updateLightning(elapsed);
      if (elapsed >= DURATION) {
        boltMaterial.opacity = boltGlowMaterial.opacity = 0;
        flashLight.intensity = 0;
        root.visible = false;
        pose(0);
        startedAt = null;
        nextAt = time + 32;
      }
    }
  };
}
