import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

const smooth = THREE.MathUtils.smoothstep;
const turn = Math.PI * 2;

function patternedMaterial({ columns, rows, palette, seam, shell = false }) {
  const canvas = document.createElement('canvas');
  canvas.width = shell ? 1024 : 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const width = canvas.width / columns, height = canvas.height / rows;
  const noise = (x, y) => {
    const value = Math.sin(x * 43.873 + y * 19.137) * 37721.49;
    return value - Math.floor(value);
  };
  const vertex = (column, row) => [
    (column + (noise(column % columns, row) - .5) * .28) * width,
    (row + (noise(row, column % columns) - .5) * .25) * height
  ];
  ctx.fillStyle = seam;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = seam;
  ctx.lineWidth = shell ? 2.3 : 1.1;
  for (let row = -1; row <= rows; row++) {
    for (let column = -2; column <= columns + 1; column++) {
      const shift = shell ? (row % 2) * .42 : (row % 2) * .5;
      const vertices = [vertex(column + shift, row), vertex(column + 1 + shift, row),
        vertex(column + 1 + shift, row + 1), vertex(column + shift, row + 1)];
      const shade = palette[Math.floor(noise((column + columns) % columns, row) * palette.length)];
      const [x, y] = vertices[0];
      const gradient = ctx.createLinearGradient(x, y, x + width * .7, y + height);
      gradient.addColorStop(0, shade);
      gradient.addColorStop(1, palette[palette.length - 1]);
      ctx.beginPath();
      for (const [index, [px, py]] of vertices.entries()) {
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: texture, bumpMap: texture, bumpScale: shell ? .2 : .08,
    roughness: .79, side: THREE.DoubleSide,
    emissive: shell ? 0x4b3d23 : 0x233f39, emissiveIntensity: .30
  });
}

// Smooth cross sections trace the volume from the hidden root to the tip.
function loft(parent, rows, material) {
  const points = [], uv = [], indices = [];
  const segments = 24;
  for (const [row, [x, y, z, width, depth]] of rows.entries()) {
    const before = rows[Math.max(0, row - 1)], after = rows[Math.min(rows.length - 1, row + 1)];
    const dx = after[0] - before[0], dz = after[2] - before[2];
    const length = Math.hypot(dx, dz);
    for (let i = 0; i <= segments; i++) {
      const angle = turn * i / segments;
      const across = width * Math.cos(angle);
      points.push(x + dz / length * across, y + depth * Math.sin(angle), z - dx / length * across);
      uv.push(i / segments, row / (rows.length - 1));
      if (row === rows.length - 1 || i === segments) continue;
      const a = row * (segments + 1) + i, b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return meshFromGrid(parent, points, uv, indices, material, segments + 1);
}

function meshFromGrid(parent, points, uv, indices, material, stride) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  const joined = new THREE.Vector3(), end = new THREE.Vector3();
  for (let first = 0; first < normal.count; first += stride) {
    const last = first + stride - 1;
    joined.fromBufferAttribute(normal, first).add(end.fromBufferAttribute(normal, last)).normalize();
    normal.setXYZ(first, joined.x, joined.y, joined.z);
    normal.setXYZ(last, joined.x, joined.y, joined.z);
  }
  const mesh = new THREE.Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

function shellBand(parent, shoreline, rings, material) {
  const points = [], uv = [], indices = [];
  const stride = shoreline.length + 1;
  for (const [ring, [radius, height]] of rings.entries()) {
    for (let index = 0; index < stride; index++) {
      const point = shoreline[index % shoreline.length];
      points.push(point.x * radius, height, point.y * radius);
      uv.push(index / shoreline.length, 1 - ring / (rings.length - 1));
      if (ring === rings.length - 1 || index === stride - 1) continue;
      const a = ring * stride + index, b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  meshFromGrid(parent, points, uv, indices, material, stride);
}

export function createIslandTurtle(island, voyage, shoreline, seaLevel) {
  const shellLength = Math.max(...shoreline.map(point => point.y)) - Math.min(...shoreline.map(point => point.y));
  const shellWidth = Math.max(...shoreline.map(point => point.x)) - Math.min(...shoreline.map(point => point.x));
  const headScale = shellLength * .19 / 3.6;
  const shellLift = shellLength * .085;
  const shell = new THREE.Group();
  shell.name = 'island-turtle-shell';
  const body = new THREE.Group();
  body.name = 'island-turtle';
  const water = new THREE.Group();
  island.add(shell);
  voyage.add(body, water);

  const plates = patternedMaterial({
    columns: 22, rows: 2, seam: '#b6a27b', shell: true,
    palette: ['#84724e', '#9a7448', '#666648', '#705834', '#625737']
  });
  const rim = new THREE.MeshStandardMaterial({
    color: 0xa49670, roughness: .85, side: THREE.DoubleSide, emissive: 0x53472c, emissiveIntensity: .35
  });
  shellBand(shell, shoreline, [[1.034, -.14], [1.067, -.47], [1.105, -1.12],
    [1.142, -2.06], [1.164, -3.04], [1.160, -3.87]], plates);
  shellBand(shell, shoreline, [[1.160, -3.87], [1.151, -4.07], [1.137, -4.26]], rim);
  shellBand(shell, shoreline, [[1.137, -4.26], [1.100, -4.61], [1.033, -5.04], [.92, -5.42]], plates);

  const skin = patternedMaterial({
    columns: 10, rows: 12, seam: '#90936b',
    palette: ['#667852', '#4d6250', '#748362', '#516744', '#3d5847']
  });
  const finSkin = patternedMaterial({
    columns: 12, rows: 12, seam: '#798b74',
    palette: ['#4a6c5b', '#3b514a', '#577563', '#426250', '#344e45']
  });
  const belly = new THREE.MeshStandardMaterial({
    color: 0xa2aa7e, roughness: .83, side: THREE.DoubleSide, emissive: 0x454b31, emissiveIntensity: .29
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x283b31, roughness: .74 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x9e7f45, roughness: .46 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x101d1c, roughness: .25 });
  const eyeGlint = new THREE.MeshBasicMaterial({ color: 0xe9eee0 });
  const sphere = new THREE.SphereGeometry(1, 24, 16);
  function oval(parent, material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }

  const head = new THREE.Group();
  head.name = 'island-turtle-head';
  head.scale.set(headScale, headScale * .86, headScale * .86);
  body.add(head);
  loft(head, [[0, -1.25, -6.1, .42, .33], [0, -.98, -4.9, 1.10, .70],
    [0, -.65, -3.80, 1.18, .79], [0, -.3, -2.67, 1.14, .88], [0, .02, -1.69, 1.29, .99],
    [0, .22, -.79, 1.61, 1.21], [0, .31, .12, 1.77, 1.22], [0, .25, .91, 1.67, 1.08],
    [0, .12, 1.62, 1.41, .83], [0, -.02, 2.23, 1.11, .61],
    [0, -.15, 2.65, .68, .39], [0, -.23, 2.85, .02, .03]], skin);
  loft(head, [[0, -.74, -2.29, .66, .43], [0, -.83, -.49, 1.35, .62],
    [0, -.86, .54, 1.50, .61], [0, -.79, 1.45, 1.29, .50],
    [0, -.63, 2.23, .94, .34], [0, -.51, 2.70, .46, .17], [0, -.45, 2.80, .02, .02]], belly);
  const eyes = [];
  for (const side of [-1, 1]) {
    const contour = [[1.62, -.33, .35], [1.57, -.43, .94], [1.34, -.49, 1.64],
      [1.02, -.47, 2.23], [.55, -.45, 2.67], [0, -.45, 2.81]]
      .map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
    head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(contour), 20, .037, 6), dark));
    const socket = new THREE.Group();
    socket.position.set(side * 1.38, .76, .81);
    socket.rotation.y = side * 1.09;
    head.add(socket);
    oval(socket, skin, 0, 0, 0, .58, .41, .23);
    oval(socket, belly, 0, .01, .195, .40, .30, .08);
    oval(socket, dark, 0, .01, .247, .34, .25, .07);
    const eye = new THREE.Group();
    eye.position.set(.018, .012, .304);
    socket.add(eye);
    oval(eye, iris, 0, 0, 0, .283, .24, .112);
    oval(eye, pupil, .025, .01, .084, .189, .209, .071);
    oval(eye, eyeGlint, -.056, .093, .139, .048, .041, .019);
    eyes.push(eye);
    oval(head, dark, side * .40, .24, 2.65, .104, .056, .056).rotation.y = side * .34;
  }

  // 꼬리: 등딱지 뒤에서 나와 두 마디로 휜다.
  const tail = new THREE.Group(), tailTip = new THREE.Group();
  tail.name = 'island-turtle-tail';
  tail.scale.setScalar(headScale * .66);                    // 조종 화면의 버튼을 가리지 않을 길이
  tailTip.position.set(0, -.10, -3);
  tail.add(tailTip);
  body.add(tail);
  loft(tail, [[0, .10, 1.4, 1.30, 1.06], [0, 0, -.6, 1.16, .95], [0, -.07, -1.9, .99, .81], [0, -.10, -3.2, .77, .63]], skin);
  loft(tailTip, [[0, 0, .2, .77, .63], [0, .08, -1.3, .56, .46], [0, .30, -2.6, .33, .27], [0, .62, -3.8, .15, .12], [0, .88, -4.5, .02, .02]], skin);
  // drive는 헤엄치는 빠르기, steer는 트는 방향. 끝 마디가 한 박자 늦게 따라온다.
  function swayTail(motion, drive = 0, steer = 0) {
    const reach = .13 + .10 * drive, beat = motion * (.8 + .5 * drive);
    tail.rotation.y = reach * Math.sin(beat) - .16 * steer;
    tailTip.rotation.y = 1.7 * reach * Math.sin(beat - .9) - .22 * steer;
    tailTip.rotation.x = .07 * Math.sin(motion * .6);
  }

  const flippers = [];
  for (const [side, front] of [[-1, true], [1, true], [-1, false], [1, false]]) {
    const pivot = new THREE.Group();
    pivot.name = front ? 'island-turtle-foreflipper' : 'island-turtle-hindflipper';
    pivot.position.set(side * shellWidth * (front ? .335 : .355), seaLevel - 2.65,
      shellLength * (front ? .155 : -.284));
    pivot.scale.x = side;
    body.add(pivot);
    const length = shellLength * (front ? .57 : .245);
    const outline = [[-.095, 0, -.065, .040, .030], [.025, .10, .020, .110, .049],
      [.177, .22, .158, .135, .042], [.370, .10, .246, .131, .035],
      [.538, -.14, .255, .101, .026], [.649, -.47, .211, .066, .016],
      [.708, -.90, .138, .028, .009], [.724, -1.18, .080, .002, .002]];
    loft(pivot, outline.map(([x, y, z, width, depth]) =>
      [x * length, y * (front ? 1 : .6), z * length * (front ? 1 : -1), width * length, depth * length]), finSkin);
    flippers.push({ pivot, side, front });
  }

  const ripples = [[shellWidth * .135, shellLength * .71, 1.42],
    [-shellWidth * .66, shellLength * .24, 1.38], [shellWidth * .66, shellLength * .24, 1.38]]
    .flatMap(([x, z, size]) => Array.from({ length: 3 }, (_, index) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(.947, 1, 48), new THREE.MeshBasicMaterial({
        color: 0xc1e6df, transparent: true, opacity: 0, depthWrite: false
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, seaLevel + .023, z);
      water.add(mesh);
      return { mesh, index, size };
    }));

  const headPickables = [];
  head.traverse(mesh => { if (mesh.isMesh) headPickables.push(mesh); });
  // 코드로 만든 거북이를 먼저 세우고, 블렌더 모델이 오면 같은 관절에서 바꿔 입힌다.
  // 나타나기 15초 전이나 바닷속에 들어갈 때 받는다.
  let fetching;
  const fetchModel = () => fetching ??= loadFigure('island_turtle.glb').then(joints => {
    const undress = group => group.remove(...group.children.filter(child => child !== headTouchArea && child !== tailTip));
    undress(shell);
    wearFigure(shell, joints.get('shell'));
    undress(head);
    wearFigure(head, joints.get('head'));
    for (const [index, eye] of eyes.entries()) {
      const side = index ? 1 : -1;
      eye.clear();
      eye.position.set(side * 1.61, .772, .905);
      eye.rotation.y = side * 1.09;
      head.add(eye);
      wearFigure(eye, joints.get('eye'));
    }
    for (const { pivot, front } of flippers) {
      undress(pivot);
      wearFigure(pivot, joints.get(front ? 'fore' : 'hind'));
    }
    undress(tail);
    wearFigure(tail, joints.get('tail'));
    undress(tailTip);
    wearFigure(tailTip, joints.get('tip'));
    headPickables.length = 0;
    head.traverse(mesh => { if (mesh.isMesh) headPickables.push(mesh); });
  }).catch(error => console.warn('거북이 모델을 불러오지 못해 기본 모델을 보여줍니다.', error));
  const headTouchArea = new THREE.Mesh(new THREE.SphereGeometry(1.65, 16, 10),
    new THREE.MeshBasicMaterial({ visible: false }));
  headTouchArea.position.set(0, .14, .67);
  headTouchArea.scale.set(1.04, .82, 1.34);
  head.add(headTouchArea);
  headPickables.push(headTouchArea);

  let nextAt = 30, started = null, hiding = null, emergence = 0, firstPending = true;
  let lastTime = null, swimming = null, returning = null;
  const turnToward = (from, to) => THREE.MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
  function rest(time, retryFirst = false) {
    voyage.position.set(0, 0, 0);
    voyage.rotation.y = 0;
    island.position.y = 0;
    island.rotation.set(0, 0, 0);
    body.visible = shell.visible = water.visible = false;
    started = hiding = swimming = returning = null;
    emergence = 0;
    if (retryFirst) {
      nextAt = time + 18;
    } else {
      firstPending = false;
      nextAt = time + 195 + Math.random() * 55;
    }
  }
  body.visible = shell.visible = water.visible = false;

  function canControl() {
    return body.visible && !hiding && !swimming && !returning
      && emergence > .57 && lastTime - started < 11.65;
  }

  function updateSwimming(dt) {
    const { dx, dz } = swimming;
    swimming.vx = THREE.MathUtils.damp(swimming.vx, dx * 4.9, 2.0, dt);
    swimming.vz = THREE.MathUtils.damp(swimming.vz, dz * 4.9, 2.0, dt);
    const position = voyage.position;
    position.x += swimming.vx * dt;
    position.z += swimming.vz * dt;
    const limit = Math.max(1, Math.hypot(position.x, position.z) / 23);
    position.x /= limit;
    position.z /= limit;
    swimming.turn = dx || dz ? turnToward(voyage.rotation.y, Math.atan2(dx, dz)) : 0;
    voyage.rotation.y += swimming.turn * (1 - Math.exp(-1.7 * dt));
    swimming.pace = Math.min(1, Math.hypot(swimming.vx, swimming.vz) / 4.9);
  }

  // 바닷속에서 볼 때의 자세: 섬을 등에 진 채 물 밑에 떠서 천천히 발을 젓고, 다가온 차를 바라본다. 사건이 아니라 섬은 움직이지 않는다.
  let attending = false, gaze = 0, plastron = null;
  function attend(visitor, time = 0, dt = 0, steady = false) {
    if (started !== null) return;
    if (!visitor) {
      if (attending) body.visible = shell.visible = false;
      if (plastron) plastron.visible = false;
      attending = false;
      return;
    }
    attending = body.visible = shell.visible = true;
    if (plastron) plastron.visible = true;
    const motion = steady ? 0 : time;
    head.position.set(1.4, -4.6 + .12 * Math.sin(motion * .5), 35.8);
    const toward = Math.atan2(visitor.x - 1.4, visitor.z - 30), near = 1 - smooth(Math.hypot(visitor.x - 1.4, visitor.z - 36), 22, 42);
    gaze = THREE.MathUtils.damp(gaze, near * THREE.MathUtils.clamp(toward, -.42, .42), 1.2, dt);
    head.rotation.set(.20 + .03 * Math.sin(motion * .4), gaze + .05 * Math.sin(motion * .31), .02 * Math.sin(motion * .37));
    tail.position.set(0, -4.4, -shellLength * .53);
    tail.rotation.x = -.04;
    swayTail(motion * .7);
    const blinkPhase = motion % 7.4, blink = 1 - .91 * (smooth(blinkPhase, 5.85, 6.03) - smooth(blinkPhase, 6.08, 6.29));
    for (const eye of eyes) eye.scale.y = blink;
    for (const { pivot, side, front } of flippers) {
      const stroke = Math.sin(motion * .55 + (front ? 0 : 1.4));
      pivot.position.y = -4.7;
      pivot.rotation.set((front ? .05 : .04) * Math.cos(motion * .55 + (front ? 0 : 1.4)), side * .03 * stroke, side * (front ? .05 : .06) * stroke);
    }
  }

  return {
    attend, fetchModel,
    wearBelly(parts) {
      plastron = new THREE.Group();
      plastron.name = 'island-turtle-belly'; plastron.visible = false;
      wearFigure(plastron, parts);
      body.add(plastron);
    },
    // 물속 빛을 입힐 겉면 재질
    skins() {
      const found = new Set();
      for (const part of [shell, body]) part.traverse(mesh => { if (mesh.isMesh && mesh.material.isMeshStandardMaterial) found.add(mesh.material); });
      return found;
    },
    get shell() { return shell; },
    get active() { return started !== null; },
    get operating() { return swimming !== null || returning !== null; },
    get framing() { return emergence; },
    get dueAt() { return nextAt; },
    get firstPending() { return firstPending && started === null; },
    headPickables, canControl,
    beginControl() {
      if (!canControl()) return false;
      swimming = { dx: 0, dz: 0, vx: 0, vz: 0, pace: 0, turn: 0 };
      return true;
    },
    steer(dx, dz) {
      if (swimming) { swimming.dx = dx; swimming.dz = dz; }
    },
    returnHome(time) {
      if (!swimming) return;
      const { x, z } = voyage.position;
      const yaw = voyage.rotation.y;
      const distance = Math.hypot(x, z);
      const homeHeading = distance > .85 ? Math.atan2(-x, -z) : 0;
      returning = { time, x, z, yaw, lift: emergence, homeHeading, duration: Math.max(4.4, distance / 4.5 + 2.2) };
      swimming = null;
    },
    cancel(time) {
      if (started !== null) rest(time, firstPending && !swimming && !returning);
    },
    update(time, canStart, urgentHide, steady = false) {
      if (time >= nextAt - 15 && !steady) fetchModel();
      const dt = THREE.MathUtils.clamp(time - (lastTime ?? time), 0, .05);
      if (lastTime !== null && time - lastTime > 1 && started !== null) {
        const gap = time - lastTime;
        started += gap;
        if (hiding) hiding.time += gap;
        if (returning) returning.time += gap;
      }
      lastTime = time;
      if (started === null && canStart && time >= nextAt) started = time;
      if (started === null) return;
      const elapsed = time - started;
      let pace = 0, steer = 0, rippleFade = 1;
      if (swimming) {
        updateSwimming(dt);
        emergence = THREE.MathUtils.damp(emergence, 1, 3.5, dt);
        pace = swimming.pace;
        steer = swimming.turn;
      } else if (returning) {
        const { x, z, yaw, lift, homeHeading, duration } = returning;
        const u = THREE.MathUtils.clamp((time - returning.time) / duration, 0, 1);
        const travel = smooth(u, .05, .85);
        voyage.position.set(x * (1 - travel), 0, z * (1 - travel));
        const bearing = yaw + turnToward(yaw, homeHeading) * smooth(u, 0, .46);
        voyage.rotation.y = bearing + turnToward(bearing, 0) * smooth(u, .55, .93);
        emergence = THREE.MathUtils.lerp(lift, 1, smooth(u, 0, .27)) * (1 - smooth(u, .87, 1));
        pace = smooth(u, 0, .25) * (1 - smooth(u, .68, .92));
        rippleFade = 1 - smooth(u, .83, 1);
        if (u >= 1) { rest(time); return; }
      } else {
        if (urgentHide && hiding === null) hiding = { time, lift: emergence, elapsed };
        if (elapsed >= 15 || (hiding && time - hiding.time >= .65)) {
          rest(time, Boolean(hiding) && firstPending && hiding.elapsed < 11.20);
          return;
        }
        const surfaced = smooth(elapsed, .30, 3.40) * (1 - smooth(elapsed, 11.20, 14.50));
        emergence = hiding ? hiding.lift * (1 - smooth(time - hiding.time, 0, .65)) : surfaced;
        rippleFade = 1 - smooth(elapsed, 12.2, 15);
      }
      const motion = steady ? 0 : elapsed;
      island.position.y = emergence * (shellLift + .06 * Math.sin(motion * 2));
      island.rotation.x = Math.sin(motion * 2.0) * emergence * pace * .008;
      island.rotation.z = Math.sin(motion * 1.6) * emergence * pace * .012;
      body.visible = shell.visible = emergence > .01;
      head.position.set(shellWidth * (.05 + emergence * .085), seaLevel - 2.95 + emergence * 6.90,
        shellLength * (.660 + emergence * .050));
      head.rotation.set(.06 - emergence * .14 + Math.sin(motion * 1.05) * .022 * emergence,
        .70 + .095 * Math.sin(motion * .82) + .17 * THREE.MathUtils.clamp(steer, -1.4, 1.4),
        -.06 + Math.sin(motion * .63) * .03 * emergence);
      tail.position.set(0, seaLevel - 2.95 + emergence * 3.9, -shellLength * .53);
      tail.rotation.x = -.05 * emergence;
      swayTail(motion, pace, THREE.MathUtils.clamp(steer, -1.4, 1.4));
      const blinkPhase = motion % 9.8;
      const blink = 1 - .91 * (smooth(blinkPhase, 6.85, 7.03) - smooth(blinkPhase, 7.08, 7.29));
      for (const eye of eyes) eye.scale.y = blink;
      for (const [index, { pivot, side, front }] of flippers.entries()) {
        pivot.position.y = seaLevel - 2.65 + emergence * (front ? 5.26 : 3.60);
        const stroke = Math.sin(motion * 1.65 + index * 1.7 + (front ? 0 : 1.1));
        const shaped = Math.sign(stroke) * Math.pow(Math.abs(stroke), .72);
        const paddle = 1 + .95 * pace;
        pivot.rotation.z = side * emergence * (-.04 + (front ? .062 : .04) * shaped * paddle);
        pivot.rotation.y = side * emergence * (.09 + .07 * paddle * Math.sin(motion * 1.16 + index * 1.7));
        pivot.rotation.x = emergence * (front ? .05 : .03) * paddle * Math.cos(motion * 1.45 + index * 1.7);
      }
      water.visible = !hiding;
      for (const { mesh, index, size } of ripples) {
        const phase = (motion * .42 + index * .33) % 1;
        const spread = (.90 + phase * 4.65) * size;
        mesh.scale.set(spread, spread * .73, 1);
        mesh.material.opacity = (.50 + .15 * pace) * Math.sin(Math.PI * phase) * smooth(elapsed, 0, .9) * rippleFade;
      }
    }
  };
}
