import * as THREE from 'three';

// 뛰어내리는 사람의 낙하산과 등짐, 잠수 장비, 물보라. 움직임은 leap.js가 계산한다. 처음 쓸 때 만든다.
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const cells = 9, rows = 10, span = 1.62, radius = 2.35, harness = .72, chord = 1.20;
// 위에서 본 날개 단면: 앞(z+)이 두툼하고 뒤로 갈수록 얇다
const foil = t => .30 * (1.48 * Math.sqrt(t) - .63 * t - 1.76 * t ** 2 + 1.42 * t ** 3 - .51 * t ** 4) * .62;
const fabric = [0xd8392f, 0xf4f1e8, 0x1d56b8, 0xf4f1e8, 0xd8392f, 0xf4f1e8, 0x1d56b8, 0xf4f1e8, 0xd8392f];

function canopyShape() {
  const spots = [], tones = [], order = [], tone = new THREE.Color(), across = 4;
  const at = (angle, t, up) => {
    const taper = 1 - .22 * Math.abs(angle / (span / 2)) ** 2.2, r = radius + up;
    return [Math.sin(angle) * r, harness + Math.cos(angle) * r, (.42 - t) * chord * taper];
  };
  for (let cell = 0; cell < cells; cell++) for (const face of [1, -1]) {
    const first = spots.length / 3;
    for (let i = 0; i <= across; i++) for (let j = 0; j <= rows; j++) {
      const t = (j / rows) ** 1.5, angle = -span / 2 + (cell + i / across) * span / cells, puff = Math.sin(i / across * Math.PI);      // 칸마다 볼록하게 부푼다
      const high = foil(Math.max(t, .004)), up = face > 0 ? high * (.72 + .42 * puff) + .02 * puff : -high * .10 - .012 * puff;
      spots.push(...at(angle, t, up));
      tone.set(fabric[cell]).multiplyScalar(face > 0 ? .88 + .12 * puff : .60 + .10 * puff);
      tones.push(tone.r, tone.g, tone.b);
    }
    for (let i = 0; i < across; i++) for (let j = 0; j < rows; j++) {
      const a = first + i * (rows + 1) + j, b = a + 1, c = a + rows + 1, d = c + 1;
      order.push(...(face > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)); shape.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  shape.setIndex(order); shape.computeVertexNormals();
  const lines = [], ring = side => [side * .10, harness + .16, -.01];
  for (let i = 0; i <= cells; i++) for (const t of [.10, .45, .82]) lines.push(...at(-span / 2 + i * span / cells, t, -.02), ...ring(i < cells / 2 ? -1 : 1));
  return { shape, lines: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)) };
}

export function createLeapGear(stage) {
  let parts = null, wearer = null, drops = [], ring = 0;
  const place = new THREE.Object3D();
  function build() {
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide }), { shape, lines } = canopyShape();
    const chute = new THREE.Group(), canopy = new THREE.Mesh(shape, cloth), cord = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x59636b, transparent: true, opacity: .75 }));
    canopy.castShadow = true; chute.name = 'leap-chute'; chute.add(canopy, cord); chute.visible = false;
    const dark = new THREE.MeshStandardMaterial({ color: 0x20272c, roughness: .75 }), steel = new THREE.MeshStandardMaterial({ color: 0xf0b429, roughness: .32, metalness: .25 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x8fd4e8, roughness: .08, metalness: .1, transparent: true, opacity: .55 }), rubber = new THREE.MeshStandardMaterial({ color: 0x1b6fb8, roughness: .5, side: THREE.DoubleSide });
    const part = (shape, material, [x, y, z], turn = [0, 0, 0]) => { const mesh = new THREE.Mesh(shape, material); mesh.position.set(x, y, z); mesh.rotation.set(...turn); return mesh; };
    const pack = new THREE.Group();
    pack.add(part(new THREE.CapsuleGeometry(.062, .10, 5, 14).scale(1.35, 1, .72), dark, [0, .60, -.112]));
    for (const side of [-1, 1]) pack.add(part(new THREE.TorusGeometry(.085, .0085, 6, 18, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2 * 0), dark, [side * .062, .60, .0], [0, -Math.PI / 2, 0]));
    const tank = new THREE.Group();
    tank.add(part(new THREE.CapsuleGeometry(.047, .17, 6, 18), steel, [0, .575, -.135]), part(new THREE.CylinderGeometry(.014, .018, .035, 10), dark, [0, .722, -.135]), part(new THREE.TorusGeometry(.0485, .006, 6, 20), dark, [0, .62, -.135], [Math.PI / 2, 0, 0]), part(new THREE.TorusGeometry(.0485, .006, 6, 20), dark, [0, .53, -.135], [Math.PI / 2, 0, 0]));
    // 물안경은 머리에, 오리발은 정강이뼈에 달린다
    const mask = new THREE.Group();
    mask.add(part(new THREE.SphereGeometry(.060, 18, 10, 0, Math.PI * 2, 0, 1.1).rotateX(Math.PI / 2).scale(1.05, .62, .60), glass, [0, .012, .072]), part(new THREE.TorusGeometry(.052, .0085, 7, 24).scale(1.06, .66, 1), dark, [0, .012, .090]), part(new THREE.TorusGeometry(.105, .006, 5, 26).rotateX(Math.PI / 2), dark, [0, .015, -.004]));
    const blade = new THREE.Shape(); blade.moveTo(-.032, 0); blade.lineTo(-.062, .19); blade.quadraticCurveTo(0, .225, .062, .19); blade.lineTo(.032, 0);
    const fins = [0, 1].map(() => part(new THREE.ExtrudeGeometry(blade, { depth: .008, bevelEnabled: false }), rubber, [0, -.205, .035], [Math.PI / 2 + .25, 0, 0]));
    const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 7, 5), new THREE.MeshStandardMaterial({ color: 0xeaf8fb, roughness: .2, transparent: true, opacity: .8 }), 34);
    spray.frustumCulled = false; spray.visible = false; spray.name = 'leap-spray';
    const foam = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    foam.visible = false; foam.name = 'leap-foam';
    stage.add(chute, spray, foam);
    return { chute, canopy, cord, pack, tank, mask, fins, spray, foam };
  }
  function strip() {
    if (!parts) return;
    for (const item of [parts.pack, parts.tank, parts.mask, ...parts.fins]) item.removeFromParent();
    wearer = null;
  }
  return {
    // 새로 뛰어내리기 전에 미리 만들어 첫 화면이 멈칫하지 않게 한다
    prepare() { parts ??= build(); },
    splash(x, y, z, power) {
      parts ??= build();
      ring = 1; parts.foam.position.set(x, y + .02, z); parts.foam.userData.power = power;
      drops = Array.from({ length: 34 }, (_, i) => { const turn = i * 2.4, out = (.5 + (i * 7 % 10) / 10) * (.5 + power); return { x, y, z, vx: Math.sin(turn) * out, vy: (1.4 + (i * 3 % 7) / 4) * (.45 + power), vz: Math.cos(turn) * out, size: .5 + (i * 5 % 8) / 9 }; });
    },
    update(leap, walker, member, dt, time, steady) {
      if (!leap && !parts) return;
      parts ??= build();
      const { chute, canopy, cord, pack, tank, mask, fins, spray, foam } = parts;
      if (leap && wearer !== member) { strip(); wearer = member; member.person.add(pack, tank); member.head.add(mask); member.bones[9].add(fins[0]); member.bones[11].add(fins[1]); }
      const air = leap?.mode === 'fall' && leap.chute || leap?.mode === 'chute', wet = leap?.sub > .02;
      pack.visible = Boolean(air); tank.visible = mask.visible = Boolean(wet);
      for (const fin of fins) fin.visible = Boolean(wet);
      if (wet) for (const item of [tank, mask, ...fins]) item.scale.setScalar(smoothstep(leap.sub, 0, .7));
      // 펴진 낙하산은 착지한 뒤 스르르 접혀 내려앉는다
      if (leap?.mode === 'chute') {
        const k = leap.open, grow = steady ? 1 : smoothstep(k, 0, .75) * (1 + .10 * Math.sin(Math.min(1, k) * Math.PI));
        chute.visible = true; chute.userData.fold = 0;
        chute.position.set(walker.x, walker.y, walker.z);
        chute.rotation.set(steady ? 0 : .05 * Math.sin(time * 1.1), walker.yaw, -leap.bank * .8 + (steady ? 0 : .035 * Math.sin(time * .9)), 'YXZ');
        canopy.scale.set(lerp(.10, 1, grow), lerp(.55, 1, smoothstep(k, 0, .5)), lerp(.18, 1, grow)); cord.scale.copy(canopy.scale); cord.visible = true;
      } else if (chute.visible) {
        const fold = chute.userData.fold = Math.min(1, (chute.userData.fold ?? 0) + dt / 1.1);
        cord.visible = false;
        canopy.scale.set(1 - .25 * fold, 1 - .97 * smoothstep(fold, 0, .9), 1 + .1 * fold);
        chute.rotation.z = 0; chute.translateZ(-dt * .8 * (1 - fold));
        if (fold >= 1 || steady) chute.visible = false;
      }
      if (ring > 0) {
        ring = Math.max(0, ring - dt / 1.1);
        const { power = .5 } = foam.userData;
        foam.visible = spray.visible = ring > 0 && !steady;
        foam.scale.setScalar(lerp(.35 + 1.5 * power, .2, ring)); foam.material.opacity = .55 * ring;
        drops.forEach((drop, i) => {
          drop.vy -= 7 * dt; drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt;
          place.position.set(drop.x, drop.y, drop.z); place.scale.setScalar(drop.y < foam.position.y - .05 ? 0 : drop.size * clamp(ring * 2, 0, 1)); place.updateMatrix(); spray.setMatrixAt(i, place.matrix);
        });
        spray.instanceMatrix.needsUpdate = true;
      }
    },
    clear() { strip(); if (parts) parts.chute.visible = parts.spray.visible = parts.foam.visible = false; ring = 0; }
  };
}
