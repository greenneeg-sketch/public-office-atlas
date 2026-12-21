import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Front and Sculptor's Studio views from the US National Park Service.
const portraits = [
  { x: -1.56, y: 6.89, width: .62, height: .91, depth: 1.26, turn: -.30,
    jaw: .91, brow: .19, nose: [.18, .15], mouth: .31, hair: 'queue' },
  { x: -.49, y: 6.58, width: .59, height: .83, depth: 1.02, turn: .08,
    jaw: .84, brow: .14, nose: [.12, .11], mouth: .29, hair: 'waves' },
  { x: .46, y: 6.05, width: .54, height: .75, depth: .79, turn: .01,
    jaw: 1, brow: .09, nose: [.16, .17], mouth: .32, hair: 'short', mustache: true },
  { x: 1.49, y: 6.31, width: .57, height: .88, depth: 1.12, turn: -.38,
    jaw: .76, brow: .20, nose: [.22, .11], mouth: .29, hair: 'part', beard: true }
];

const bell = (distance, width) => Math.exp(-((distance / width) ** 2));
const mound = (x, y, cx, cy, width, height) => bell(x - cx, width) * bell(y - cy, height);

function faceAt(x, y, face) {
  const u = (x - face.x) / face.width;
  const v = (y - face.y) / face.height;
  if (Math.abs(u) > 1.48 || Math.abs(v) > 1.25) return null;

  // Shift the brows, nose and lips together across the broad cheek plane for each gaze.
  const f = u - face.turn * (1 - .18 * v);
  const jaw = lerp(1, face.jaw, smoothstep(-v, .09, .76));
  const oval = Math.abs(u / jaw) ** 2.9 + Math.abs((v - .05) / 1.04) ** 2.6;
  const edge = (1 - smoothstep(oval, .75, 1.18));
  const near = (1 - Math.abs(face.turn) * .65);
  let relief = .25 * Math.sqrt(Math.max(0, 1 - oval * .72));
  let shade = 0;

  relief += .12 * mound(f, v, 0, .50, .65, .37);
  for (const side of [-1, 1]) {
    const eye = side * (.37 + side * face.turn * .12);
    const browY = face.brow + .15 - f * side * .10;
    relief += .13 * mound(f, v, eye, browY, .29, .099);
    const socket = mound(f, v, eye, browY - .13, .23, .14);
    relief -= .171 * socket;
    const lidY = browY - .124 + .043 * bell(f - eye, .18);
    const upperLid = mound(f, v, eye, lidY, .18, .036);
    const lowerLid = mound(f, v, eye, lidY - .083, .15, .026);
    relief += .08 * upperLid + .038 * lowerLid;
    relief += .125 * mound(f, v, side * .55, -.055, .31, .245);
    relief -= .05 * mound(f, v, side * .54, -.353, .24, .22);
    shade += .48 * socket - .10 * upperLid;
  }

  const [noseLength, noseWidth] = face.nose;
  relief += (.13 + noseLength * .39) * mound(f, v, face.turn * .13, .055, noseWidth, .30);
  relief += .27 * mound(f, v, face.turn * .26, -noseLength, noseWidth * 1.28, .105);
  for (const side of [-1, 1]) {
    relief += .085 * mound(f, v, side * noseWidth, -noseLength - .04, noseWidth, .075);
    const nostril = mound(f, v, side * noseWidth * .82, -noseLength - .088, .065, .033);
    relief -= .05 * nostril;
    shade += .14 * nostril;
  }

  const lipY = -.435 - f * face.turn * .16 + .038 * bell(f, .16);
  const lipLine = mound(f, v, 0, lipY, face.mouth, .024);
  relief += .063 * mound(f, v, 0, lipY + .051, face.mouth, .046);
  relief += .077 * mound(f, v, 0, lipY - .073, face.mouth * .91, .061);
  relief -= .069 * lipLine;
  shade += .33 * lipLine;
  relief += .14 * mound(f, v, 0, -.68, face.jaw * .40, .18);

  // Hair, pince-nez and facial hair are ridges in the same stone surface.
  const locks = Math.sin(u * 18 + v * 13) * .5 + Math.sin(u * 30 - v * 5) * .3;
  const hairline = .66 - .32 * u * u + (face.hair === 'short' ? .06 : -.045) * locks;
  const hair = smoothstep(v, hairline, hairline + .16) * edge;
  relief += hair * (.076 + .037 * locks);
  shade += hair * .08;
  if (face.hair === 'queue' || face.hair === 'waves') {
    const roll = mound(u, v, near * .81, -.065, .19, .36);
    relief += roll * (.15 + .049 * Math.sin(v * 24 + u * 6));
    shade += .065 * roll;
  }
  if (face.mustache) {
    const whiskers = mound(f, v, 0, -.33 - Math.abs(f) * .20, .37, .069);
    relief += whiskers * (.15 + .025 * Math.sin(f * 41));
    shade += .21 * whiskers;
    const rim = bell(v - (face.brow + .105 + f * .043), .037) * bell(f, .62);
    relief += .045 * rim;
    shade += .20 * rim;
  }
  if (face.beard) {
    const beard = (mound(f, v, 0, -.79, .39, .18)
      + mound(f, v, .45, -.46, .18, .30)) * edge;
    relief += beard * (.15 + .034 * Math.sin(29 * f + 13 * v));
    shade += .146 * beard;
  }

  return { edge, depth: relief * edge * face.depth, shade: shade * edge };
}

export function createRushmore() {
  const sectors = 360, levels = 156, stride = sectors + 1;
  const positions = [], colors = [], indices = [];
  const dirt = new THREE.Color(0x77846a), granite = new THREE.Color(0x8d867a);
  const highRock = new THREE.Color(0xaaa194), cutStone = new THREE.Color(0xe1d9cb);
  const color = new THREE.Color();
  for (let row = 0; row <= levels; row++) {
    const ring = row / levels;
    const rise = clamp(ring / .88, 0, 1);
    const summit = clamp((ring - .88) / .12, 0, 1);
    const cap = Math.cos(summit * Math.PI / 2);
    const capHeight = 7.75 + .26 * Math.sin(summit * Math.PI / 2);
    const foot = (1 - smoothstep(rise, 0, .38));
    for (let col = 0; col <= sectors; col++) {
      const angle = (col % sectors) / sectors * Math.PI * 2;
      const s = Math.sin(angle), front = Math.cos(angle);
      const ribs = Math.sin(angle * 7 + rise * 3.2) * .48 + Math.sin(angle * 13 - rise * 2.9) * .28
        + Math.sin(angle * 27 + rise * 13) * .17;
      const outline = 1 + (.071 + .035 * (1 - front)) * ribs;
      const width = (4.66 + foot * 1.44 - rise * (.84 - .36 * front)) * cap * outline;
      const x = s * width - Math.sin(rise * 2.2) * .21;
      const ridge = 7.67 + .62 * bell(s + .38, .24) + .74 * bell(s - .56, .22)
        - .37 * bell(s - .18, .23) + .17 * Math.sin(angle * 8 + .9)
        - .45 * Math.max(0, -front);
      const y = -.28 + rise * (ridge + .28) * cap * cap + (1 - cap * cap) * capHeight;
      const depth = front >= 0 ? 2.14 + foot * 2.35 : 3.56 + foot * .71 - rise * .64;
      const wall = front * (front > 0 ? 1.85 - .85 * front : 1.53 + .53 * front);
      let z = -15.83 + .36 * summit + (wall * depth + ribs * (.17 + .12 * (1 - front))) * cap;
      const veins = Math.sin(8.1 * x + y * 1.8) * .42 + Math.sin(x * 15.5 - y * 7.8) * .24
        + Math.sin(y * 8.7 + Math.sin(x * 2.9) * 2.1) * .22;
      let carving = 0, shade = 0, relief = 0;
      if (front > .42 && y > 4.7) {
        for (const portrait of portraits) {
          const face = faceAt(x, y, portrait);
          if (!face || face.depth <= relief) continue;
          ({ edge: carving, shade, depth: relief } = face);
        }
        const blend = smoothstep(cap, .70, .99);
        relief *= blend;
        shade *= blend;
        carving *= blend;
      }
      const coat = front > .55 && cap > .96
        ? mound(x, y, -1.56, 5.79 - .50 * Math.abs(x + 1.56), .85, .53) : 0;
      z += cap * (veins * .159 * (1 - .88 * Math.max(carving, coat)) + relief + coat * .23);
      positions.push(x, y, z);
      color.copy(dirt).lerp(granite, smoothstep(y, .03, 2.72));
      color.lerp(highRock, smoothstep(y + ribs, 2.7, 7.67) * .68);
      color.lerp(cutStone, Math.max(.91 * carving, .59 * coat));
      color.multiplyScalar(1 + veins * (.13 - carving * .104) - shade * .79);
      colors.push(color.r, color.g, color.b);
      if (col === sectors || row === levels) continue;
      const a = row * stride + col, b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const normal = new THREE.Vector3(), end = new THREE.Vector3();
  for (let row = 0; row < levels; row++) {
    const left = row * stride, right = left + sectors;
    normal.fromBufferAttribute(normals, left).add(end.fromBufferAttribute(normals, right)).normalize();
    normals.setXYZ(left, normal.x, normal.y, normal.z);
    normals.setXYZ(right, normal.x, normal.y, normal.z);
  }
  for (let col = 0; col <= sectors; col++) normals.setXYZ(levels * stride + col, 0, 1, 0);
  const mountain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .94, emissive: 0x474137, emissiveIntensity: .15
  }));
  mountain.name = 'mount-rushmore';
  mountain.receiveShadow = true;
  return mountain;
}
