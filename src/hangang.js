import * as THREE from 'three';

export const hangangBridges = [
  { id: 'seongsan', name: '성산대교', type: 'truss', description: '붉은 반달형 트러스', x: -11.8, color: 0xbf5b43, width: 1.1 },
  { id: 'dangsan', name: '당산철교', type: 'rail', description: '지하철 2호선 복선 철교', x: -9.0, color: 0x49806d, width: .78 },
  { id: 'seogang', name: '서강대교', type: 'arch', description: '붉은 닐센 아치', x: -4.8, color: 0xc44132, width: 1.0 },
  { id: 'mapo', name: '마포대교', type: 'girder', description: '낮고 넓은 거더교', x: -.3, color: 0x59848d, width: 1.52 },
  { id: 'banpo', name: '반포대교·잠수교', type: 'double', description: '상층 반포대교와 하층 잠수교', x: 5.6, color: 0x648582, width: 1.3 },
  { id: 'olympic', name: '올림픽대교', type: 'cable', description: '중앙 주탑과 부채꼴 케이블', x: 11.4, color: 0xe0ded0, width: 1.06 }
];

const steel = new THREE.MeshStandardMaterial({ color: 0x52636a });
const stone = new THREE.MeshStandardMaterial({ color: 0xc1c7be });
const stripe = new THREE.MeshStandardMaterial({ color: 0xf1ede2 });
const pillar = new THREE.CylinderGeometry(1, 1, 1, 6);
const block = new THREE.BoxGeometry(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);

function part(group, material, x, y, z, width, height, length) {
  const piece = new THREE.Mesh(block, material);
  piece.position.set(x, y, z);
  piece.scale.set(width, height, length);
  group.add(piece);
  return piece;
}

function beam(group, material, from, to, radius) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const axis = b.clone().sub(a);
  const piece = new THREE.Mesh(pillar, material);
  piece.position.copy(a).lerp(b, .5);
  piece.scale.set(radius, axis.length(), radius);
  piece.quaternion.setFromUnitVectors(up, axis.normalize());
  group.add(piece);
}

function crossingDeck(group, width, start, end, y, railway = false) {
  const length = end - start;
  const z = (start + end) / 2;
  part(group, stone, 0, y - .045, z, width, .09, length);
  part(group, steel, 0, y + .006, z, width - .14, .024, length);
  for (const side of [-1, 1]) {
    part(group, stone, side * (width / 2 - .025), y + .076, z, .045, .12, length);
  }
  if (railway) {
    for (const c of [-width / 4, width / 4]) {
      part(group, stripe, c - .066, y + .036, z, .021, .045, length);
      part(group, stripe, c + .066, y + .036, z, .021, .045, length);
    }
    return;
  }
  const marks = Math.ceil(length / .39);
  for (let i = 0; i < marks; i++) {
    part(group, stripe, 0, y + .022, start + (i + .5) * length / marks, .023, .012, .17);
  }
}

function arch(group, material, x, deck, length, rise, web) {
  const count = 10;
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const u = i / count;
    return [x, deck + rise * 4 * u * (1 - u), (u - .5) * length];
  });
  for (let i = 0; i < count; i++) {
    beam(group, material, points[i], points[i + 1], web ? .055 : .071);
    if (i === 0 || i % 2 !== 0) continue;
    const z = web ? points[i - 1][2] : points[i + 1][2];
    beam(group, material, points[i], [x, deck, z], web ? .026 : .018);
  }
}

export function createHangangBridge(bridge, nearBank, farBank) {
  const { type, width, color, x } = bridge;
  const group = new THREE.Group();
  group.name = bridge.name;
  group.position.set(x, 0, (nearBank + farBank) / 2);
  const mainSpan = new THREE.Group();
  group.add(mainSpan);
  const water = farBank - nearBank;
  const span = water * .73;
  const approach = water / 2 + 1.05;
  const deck = type === 'double' ? .83 : .51;
  const rampOffset = .62, rampLength = 1.45;
  const rampSlope = Math.atan2(deck, 2 * rampOffset);

  // Blender 모델(scripts/blender/bridges.py)을 받지 못했을 때만 세우는 단순한 다리.
  function buildShell() {
    const paint = new THREE.MeshStandardMaterial({ color });
    const railway = type === 'rail';
    crossingDeck(mainSpan, width, -span / 2, span / 2, deck, railway);
    crossingDeck(group, width, -approach, -span / 2, deck, railway);
    crossingDeck(group, width, span / 2, approach, deck, railway);
    for (const sign of [-1, 1]) {
      const end = sign * approach;
      const ramp = part(group, steel, 0, deck / 2, end + sign * rampOffset, width - .11, .08, rampLength);
      ramp.rotation.x = sign * rampSlope;
      if (railway) {
        for (const x of [-.261, -.129, .129, .261]) {
          const rail = part(group, stripe, x, ramp.position.y + .052, ramp.position.z, .021, .04, rampLength);
          rail.rotation.x = ramp.rotation.x;
        }
      }
      part(group, stone, 0, deck * .43, sign * span / 2, width * .82, deck * .88, .23);
    }

    if (type === 'truss' || type === 'arch') {
      for (const side of [-1, 1]) {
        const edge = side * (width / 2 - .08);
        if (type === 'truss') {
          for (const z of [-span / 4, span / 4]) {
            const truss = new THREE.Group();
            truss.position.z = z;
            arch(truss, paint, edge, deck + .05, span / 2, .56, true);
            mainSpan.add(truss);
          }
        } else {
          arch(mainSpan, paint, edge, deck + .06, span, 1.02, false);
        }
      }
    } else if (type === 'rail') {
      for (const side of [-1, 1]) {
        const edge = side * (width / 2 - .025);
        part(mainSpan, paint, edge, deck + .27, 0, .045, .06, span);
        for (let i = 0; i < 10; i++) {
          const start = (i / 10 - .5) * span;
          beam(mainSpan, paint, [edge, deck + .055, start], [edge, deck + .27, start + span / 10], .021);
        }
      }
    } else if (type === 'cable') {
      const crown = deck + 1.75;
      part(mainSpan, stone, 0, crown / 2, 0, .19, crown, .21);
      part(mainSpan, paint, 0, crown + .07, 0, .17, .15, .17);
      for (const side of [-1, 1]) {
        for (let i = 1; i <= 4; i++) {
          const tip = side * span * i / 8;
          for (const edge of [-width * .42, width * .42]) {
            beam(mainSpan, steel, [0, crown - (4 - i) * .17, 0], [edge, deck + .09, tip], .014);
          }
        }
      }
    } else if (type === 'double') {
      for (const section of [[mainSpan, -span / 2, span / 2], [group, -approach, -span / 2], [group, span / 2, approach]]) {
        const [structure, start, end] = section;
        crossingDeck(structure, width * .77, start, end, .36);
      }
      for (const z of [-span / 3, 0, span / 3]) {
        part(mainSpan, paint, 0, .50, z, width * .75, .12, .08);
        for (const x of [-width * .30, width * .30]) part(mainSpan, stone, x, .35, z, .12, .7, .12);
      }
    } else {
      for (const side of [-1, 1]) {
        part(mainSpan, paint, side * width * .27, deck - .12, 0, .14, .17, span);
      }
    }

    const parts = [...mainSpan.children, ...group.children.filter(child => child !== mainSpan && child !== spray)];
    for (const shape of parts) shape.traverse(mesh => {
      if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
    });
    return parts;
  }

  const spray = new THREE.Group();
  const droplet = new THREE.MeshBasicMaterial({ color: 0xbcebf2 });
  for (let i = 0; i < 10; i++) {
    const size = .055 + i % 3 * .016;
    part(spray, droplet, 0, 0, 0, size, size * 1.7, size);
  }
  spray.visible = false;
  group.add(spray);
  const rampReach = approach + rampOffset + rampLength / 2 * Math.cos(rampSlope);
  const northLanding = new THREE.Vector2(x, group.position.z - rampReach);
  const southLanding = new THREE.Vector2(x, group.position.z + rampReach);
  function walkHeightAt(z) {
    const inward = rampReach - Math.abs(z - group.position.z);
    const ramp = THREE.MathUtils.clamp(inward / (rampReach - approach), 0, 1);
    return THREE.MathUtils.lerp(.045, deck + .02, ramp);
  }
  return { ...bridge, group, mainSpan, spray, northLanding, southLanding, walkHeightAt, buildShell, hitAt: null };
}

// 다리마다 무너지는 가운데 구간과 남는 구간을 따로 붙인다. 가로등은 야간 재질을 쓴다.
export function dressHangangBridges(bridges, pieces, lampMaterial) {
  for (const bridge of bridges) {
    for (const [section, parent] of [['main', bridge.mainSpan], ['rest', bridge.group]]) {
      const { geometry, material } = pieces[`${bridge.id}-${section}`];
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      const lamps = pieces[`${bridge.id}-${section}-lamp`];
      if (lamps) parent.add(new THREE.Mesh(lamps.geometry, lampMaterial));
    }
  }
}

export function animateHangangBridges(bridges, previousX, x, time) {
  for (const bridge of bridges) {
    if (bridge.hitAt === null && previousX < bridge.x && x >= bridge.x) bridge.hitAt = time;
    if (bridge.hitAt === null) continue;
    const elapsed = time - bridge.hitAt;
    const fall = Math.min(1, elapsed / 1.17);
    bridge.mainSpan.position.y = -.18 * Math.sin(fall * Math.PI) - fall * fall * 3;
    bridge.mainSpan.rotation.z = -.62 * fall;
    bridge.mainSpan.rotation.x = .23 * fall * Math.sin(fall * 4);
    bridge.mainSpan.visible = fall < 1;
    bridge.spray.visible = elapsed < 1.1;
    if (bridge.spray.visible) {
      bridge.spray.children.forEach((drop, i) => {
        const spread = elapsed * (1.1 + i % 3 * .45);
        const angle = i * Math.PI * .8;
        drop.position.set(Math.sin(angle) * spread, .05 + Math.sin(elapsed / 1.1 * Math.PI) * (.48 + i % 4 * .17),
          Math.cos(angle) * spread + (i % 2 - .5));
      });
    }
  }
}

export function resetHangangBridges(bridges) {
  for (const bridge of bridges) {
    bridge.hitAt = null;
    bridge.mainSpan.visible = true;
    bridge.mainSpan.position.y = 0;
    bridge.mainSpan.rotation.set(0, 0, 0);
    bridge.spray.visible = false;
  }
}
