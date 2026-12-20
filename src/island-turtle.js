import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;
const stoneColors = [0x5c633f, 0x49543a, 0x6e6b42, 0x4f5940];

export function createIslandTurtle(island, scene, shoreline, seaLevel) {
  const shell = new THREE.Group();
  shell.name = 'island-turtle-shell';
  const body = new THREE.Group();
  body.name = 'island-turtle';
  const water = new THREE.Group();
  island.add(shell);
  scene.add(body, water);

  // Split the shell edge into plates following the existing outline of the island.
  const shellPoints = [], shellColors = [];
  for (let i = 0; i < shoreline.length; i++) {
    const a = shoreline[i], b = shoreline[(i + 1) % shoreline.length];
    const point = (p, scale, y) => [p.x * scale, y, p.y * scale];
    const [topA, topB] = [a, b].map(p => point(p, 1.037, -.265));
    const [midA, midB] = [a, b].map(p => point(p, 1.102, -.64));
    const [bottomA, bottomB] = [a, b].map(p => point(p, 1.079, -1.16));
    const tone = new THREE.Color(stoneColors[Math.floor(i / 7) % stoneColors.length]);
    if (i % 7 === 0) tone.multiplyScalar(.71);
    for (const [points, brightness] of [[[topA, topB, midA, midA, topB, midB], 1],
      [[midA, midB, bottomA, bottomA, midB, bottomB], .72]]) {
      for (const vertex of points) {
        shellPoints.push(...vertex);
        shellColors.push(tone.r * brightness, tone.g * brightness, tone.b * brightness);
      }
    }
  }
  const shellGeometry = new THREE.BufferGeometry();
  shellGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shellPoints, 3));
  shellGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shellColors, 3));
  shellGeometry.computeVertexNormals();
  const plates = new THREE.Mesh(shellGeometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .82, side: THREE.DoubleSide
  }));
  shell.add(plates);

  const skin = new THREE.MeshStandardMaterial({ color: 0x66836a, roughness: .82, emissive: 0x294b3f, emissiveIntensity: .48 });
  const belly = new THREE.MeshStandardMaterial({ color: 0x8b8f66, roughness: .83, emissive: 0x454b31, emissiveIntensity: .22 });
  const marking = new THREE.MeshStandardMaterial({ color: 0x4a7059, roughness: .89 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x263e36, roughness: .74 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x172a26, roughness: .30 });
  const eyeGlint = new THREE.MeshBasicMaterial({ color: 0xdce6ce });
  const smoothShape = new THREE.SphereGeometry(1, 18, 12);
  function oval(parent, material, x, y, z, sx, sy, sz) {
    const shape = new THREE.Mesh(smoothShape, material);
    shape.position.set(x, y, z);
    shape.scale.set(sx, sy, sz);
    parent.add(shape);
    return shape;
  }

  const head = new THREE.Group();
  head.name = 'island-turtle-head';
  body.add(head);
  oval(head, skin, 0, -.26, -1.8, 1.58, 1.09, 2.71);
  oval(head, belly, 0, -.58, .42, 1.78, .79, 2.15);
  oval(head, dark, 0, -.18, .65, 1.81, .44, 1.87);
  oval(head, skin, 0, .20, .47, 1.88, 1.13, 2.09);
  oval(head, skin, 0, .06, 1.68, 1.36, .71, .96);
  const eyelids = [];
  for (const sign of [-1, 1]) {
    oval(head, skin, sign * 1.13, .77, 1.10, .54, .44, .54);
    const eye = new THREE.Group();
    eye.position.set(sign * 1.24, .83, 1.45);
    eye.rotation.y = sign * .55;
    oval(eye, belly, 0, 0, 0, .34, .29, .14);
    oval(eye, eyes, 0, 0, .094, .20, .23, .105);
    oval(eye, eyeGlint, -.05, .077, .176, .060, .060, .027);
    head.add(eye);
    eyelids.push(eye);
    oval(head, dark, sign * .36, .42, 2.49, .093, .073, .057);
    for (let i = 0; i < 3; i++) {
      const patch = oval(head, marking, sign * (.45 + i * .31), 1.215 - i * .090, -.50 + i * .42, .22, .032, .34);
      patch.rotation.y = sign * .25;
    }
  }

  const flippers = [];
  for (const [x, z, yaw, size] of [[-12.5, 21.6, -.31, 1], [12.5, 21.6, .31, 1],
    [-21.2, -15.6, -1.84, .76], [21.2, -15.6, 1.84, .76]]) {
    const pivot = new THREE.Group();
    pivot.rotation.y = yaw;
    const flipper = new THREE.Group();
    oval(flipper, skin, 0, 0, 1.40, 1.16, .48, 3.40);
    oval(flipper, skin, .47, -.02, 3.69, .94, .39, 2.00).rotation.y = .39;
    oval(flipper, belly, 0, -.25, 1.68, 1.01, .26, 3.12);
    for (let i = 0; i < 3; i++) oval(flipper, marking, -.40 + i * .34, .374, 1.9 + i * .53, .115, .10, .33);
    flipper.scale.setScalar(size);
    pivot.position.set(x, seaLevel - 1.05, z);
    pivot.add(flipper);
    body.add(pivot);
    flippers.push({ pivot, flipper });
  }

  const ripples = [[0, 29.4, 1], [-13.9, 26.0, .74], [13.9, 26.0, .74]].flatMap(([x, z, size]) =>
    Array.from({ length: 2 }, (_, index) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(.947, 1, 48), new THREE.MeshBasicMaterial({
        color: 0xc1e6df, transparent: true, opacity: 0, depthWrite: false
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, seaLevel + .023, z);
      water.add(mesh);
      return { mesh, index, size };
    }));

  let nextAt = 62, started = null, hiding = null, emergence = 0;
  function rest(time) {
    island.position.y = 0;
    body.visible = shell.visible = water.visible = false;
    started = hiding = null;
    emergence = 0;
    nextAt = time + 195 + Math.random() * 55;
  }
  body.visible = shell.visible = water.visible = false;

  return {
    get active() { return started !== null; },
    cancel(time) { if (started !== null) rest(time); },
    update(time, canStart, shouldHide) {
      if (started === null && canStart && time >= nextAt) started = time;
      if (started === null) return;
      const elapsed = time - started;
      if (shouldHide && hiding === null) hiding = { time, lift: emergence };
      if (elapsed >= 12 || (hiding && time - hiding.time >= .65)) { rest(time); return; }
      const surfaced = smooth(elapsed, 1.15, 4.25) * (1 - smooth(elapsed, 8.20, 11.50));
      emergence = hiding ? hiding.lift * (1 - smooth(time - hiding.time, 0, .65)) : surfaced;
      island.position.y = emergence * (.63 + .035 * Math.sin(elapsed * 2));
      body.visible = shell.visible = emergence > .01;
      head.position.set(0, seaLevel - 1.42 + emergence * 2.82, 26.35 + emergence * 1.74);
      head.rotation.x = .09 - emergence * .15;
      const blink = 1 - .91 * (smooth(elapsed, 6.85, 7.03) - smooth(elapsed, 7.08, 7.29));
      for (const eye of eyelids) eye.scale.y = blink;
      for (const [index, { pivot, flipper }] of flippers.entries()) {
        pivot.position.y = seaLevel - 1.05 + emergence * (index < 2 ? 1.48 : 1.21);
        flipper.rotation.x = -.04 - emergence * (.105 + .055 * Math.sin(elapsed * 1.8 + index));
      }
      water.visible = !hiding;
      for (const { mesh, index, size } of ripples) {
        const phase = (elapsed * .42 + index * .42) % 1;
        const spread = (.90 + phase * 4.65) * size;
        mesh.scale.set(spread, spread * .73, 1);
        mesh.material.opacity = .50 * Math.sin(Math.PI * phase) * smooth(elapsed, 0, .9) * (1 - smooth(elapsed, 9.2, 12));
      }
    }
  };
}
