import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;

export function createRiverCruise(voyage, riverCenter, riverHeight, seaLevel) {
  const boat = new THREE.Group();
  boat.name = 'hangang-cruise-boat';
  const hullPaint = new THREE.MeshStandardMaterial({ color: 0x246a79, roughness: .55 });
  const deckPaint = new THREE.MeshStandardMaterial({ color: 0xfff1d5, roughness: .7 });
  const trimPaint = new THREE.MeshStandardMaterial({ color: 0xbd563c, roughness: .7 });
  const cabinPaint = new THREE.MeshStandardMaterial({
    color: 0x31556b, emissive: 0xffc17a, emissiveIntensity: 0, roughness: .45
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
  voyage.add(boat);

  const routePoints = [new THREE.Vector3(-37, seaLevel, -1.5)];
  for (let x = -28; x <= 28; x += 2) {
    // Keep clear of the edge piers to the west and the Olympic Bridge's central tower.
    const lane = .33 + .17 * smoothstep(x, 1.2, 4.6) + .10 * smoothstep(x, 8, 10.3);
    routePoints.push(new THREE.Vector3(x, 0, riverCenter(x) + lane));
  }
  for (const [x, z] of [[37, 3.8], [36, 19], [26, 30.5], [10, 37], [-12, 37], [-26, 28], [-38, 14]])
    routePoints.push(new THREE.Vector3(x, seaLevel, z));
  const route = new THREE.CatmullRomCurve3(routePoints, true);
  route.arcLengthDivisions = 300;
  const length = route.getLength();

  const pixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < pixels.length / 4; i++) {
    const radius = Math.hypot((i % 32 + .5) / 16 - 1, (Math.floor(i / 32) + .5) / 16 - 1);
    pixels.set([255, 207, 142, Math.round(255 * (1 - smoothstep(radius, .02, 1)) ** 1.65)], i * 4);
  }
  const glow = new THREE.DataTexture(pixels, 32, 32);
  glow.colorSpace = THREE.SRGBColorSpace;
  glow.minFilter = glow.magFilter = THREE.LinearFilter;
  glow.needsUpdate = true;
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 2.85), new THREE.MeshBasicMaterial({
    map: glow, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending
  }));
  reflection.name = 'cruise-cabin-reflection';
  reflection.rotation.x = -Math.PI / 2;
  reflection.renderOrder = 2;
  voyage.add(reflection);

  const wakeMaterial = new THREE.LineBasicMaterial({
    color: 0xb7e4e7, vertexColors: true, transparent: true, opacity: .74, depthWrite: false
  });
  const wakePositions = new Float32Array(36), wakeColors = new Float32Array(48);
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
  const at = distance => THREE.MathUtils.euclideanModulo(distance, length) / length;

  function waterHeight(x, z, lift) {
    if (Math.abs(x) >= 29) return seaLevel;
    const center = riverCenter(x);
    const channel = 1 - smoothstep(Math.abs(z - center), 1.7, 2.45);
    const mouth = 1 - smoothstep(Math.abs(x), 25.7, 28.7);
    return lerp(seaLevel, Math.max(seaLevel, riverHeight(x)) + lift * mouth, channel);
  }

  return function updateCruise(time, nightPower, steady, islandLift) {
    const distance = 34.5 + (steady ? 0 : time * 2.18);
    const t = at(distance);
    route.getPointAt(t, position);
    route.getTangentAt(t, forward);
    const water = waterHeight(position.x, position.z, islandLift);
    boat.position.set(position.x, water + (steady ? 0 : Math.sin(time * 2.4) * .008), position.z);
    boat.rotation.y = Math.atan2(forward.x, forward.z);
    boat.rotation.z = steady ? 0 : Math.sin(time * 2.0) * .022;

    cabinPaint.emissiveIntensity = nightPower * 1.12;
    reflection.visible = nightPower > .01;
    if (reflection.visible) {
      reflection.position.set(position.x, water + .019, position.z);
      reflection.rotation.z = boat.rotation.y;
      reflection.material.opacity = nightPower * (steady ? .37 : .36 + Math.sin(time * 6) * .035);
    }

    let vertex = 0;
    for (const side of [-1, 1]) {
      for (let lane = 0; lane < 3; lane++) {
        for (let edge = 0; edge < 2; edge++) {
          const trail = .80 + lane * .68 + edge * .56;
          const s = at(distance - trail);
          route.getPointAt(s, wakePoint);
          route.getTangentAt(s, wakeTangent);
          wakePoint.x += wakeTangent.z * side * trail * .29;
          wakePoint.z -= wakeTangent.x * side * trail * .29;
          wakePoint.y = waterHeight(wakePoint.x, wakePoint.z, islandLift) + .021;
          wakePositions.set([wakePoint.x, wakePoint.y, wakePoint.z], 3 * vertex);
          const shimmer = steady ? 1 : .83 + Math.sin(time * 4.4 + side * .6 + lane * .85) * .16;
          wakeColors.set([1, 1, 1, (.61 - trail * .17) * shimmer], 4 * vertex);
          vertex++;
        }
      }
    }
    wakeGeometry.attributes.position.needsUpdate = wakeGeometry.attributes.color.needsUpdate = true;
  };
}
