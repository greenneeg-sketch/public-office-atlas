import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const signature = new URL('../assets/sbs-signature.svg', import.meta.url).href;
const up = new THREE.Vector3(0, 1, 0);
const middle = 2.4;                                     // 우주선이 도는 가운데 높이
// 합체에서 조각이 붙는 때(초). 이름, 붙는 때, 날아오는 쪽
const quarter = Math.PI / 2;
const places = [
  { name: 'engine', at: 3.5, from: [0, -1.2, 0] },
  { name: 'ring', at: 4.0, from: [0, -1.6, 0] },
  { name: 'hullR', at: 4.8, from: [2.4, 0, 0] }, { name: 'hullL', at: 4.8, from: [-2.4, 0, 0] },
  { name: 'booster', at: 5.5, turn: quarter, from: [2.2, .4, 0] }, { name: 'booster', at: 5.75, turn: -quarter, from: [2.2, .4, 0] },
  ...[0, 1, 2, 3].map(i => ({ name: 'fin', at: 6.2 + i * .2, turn: quarter * (i + .5), from: [2.4, -.3, 0] })),
  { name: 'nose', at: 7.4, from: [0, 2.6, 0] },
  { name: 'dish', at: 7.9, from: [0, .8, -1.8] }
];
export const whole = 9;                                 // 합체 순서의 길이(초)

// 하얀 연기와 달의 먼지. 크기를 줄여 사라지게 해 겹쳐 그리는 부담이 없다.
export function createPuffs(parent, count, color, gravity = 0, name = '') {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: .12 }), count);
  mesh.frustumCulled = false; mesh.visible = false; mesh.name = name;
  parent.add(mesh);
  const puffs = Array.from({ length: count }, () => ({ age: 1, life: 0 })), matrix = new THREE.Matrix4(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), at = new THREE.Vector3();
  let next = 0;
  return {
    mesh,
    add(x, y, z, vx, vy, vz, big, life) { Object.assign(puffs[next++ % count], { x, y, z, vx, vy, vz, big, life, age: 0 }); mesh.visible = true; },
    update(dt, floor = -Infinity) {
      if (!mesh.visible) return;
      let live = 0;
      puffs.forEach((puff, i) => {
        puff.age += dt;
        const k = puff.life ? Math.min(1, puff.age / puff.life) : 1;
        if (k < 1) {
          live++;
          const drag = Math.exp(-(gravity ? .1 : 1.5) * dt);
          puff.vx *= drag; puff.vz *= drag; puff.vy = puff.vy * drag - gravity * dt;
          puff.x += puff.vx * dt; puff.y = Math.max(floor, puff.y + puff.vy * dt); puff.z += puff.vz * dt;
        }
        size.setScalar(k < 1 ? puff.big * smoothstep(k, 0, .25) * (1 - k) ** .6 : 0);
        mesh.setMatrixAt(i, matrix.compose(at.set(puff.x ?? 0, puff.y ?? 0, puff.z ?? 0), turn, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (!live) mesh.visible = false;
    },
    clear() { for (const puff of puffs) puff.life = 0; mesh.visible = false; }
  };
}

// 조각이 맞물릴 때 튀는 불꽃
function createSparks(parent, count = 220) {
  const place = new Float32Array(count * 3), tint = new Float32Array(count * 3), speed = new Float32Array(count * 3), life = new Float32Array(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: .085, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  points.frustumCulled = false; points.visible = false;
  parent.add(points);
  const warm = new THREE.Color(0xffc24a), cool = new THREE.Color(0x7fd4ff);
  let next = 0;
  return {
    burst(at, many, wide = .3) {
      points.visible = true;
      for (let i = 0; i < many; i++) {
        const k = next++ % count, a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), fast = 1.2 + Math.random() * 2.6;
        const way = [Math.cos(a) * r, b, Math.sin(a) * r];
        way.forEach((v, j) => { place[k * 3 + j] = at.getComponent(j) + v * wide; speed[k * 3 + j] = v * fast; });
        (Math.random() < .7 ? warm : cool).toArray(tint, k * 3);
        life[k] = .35 + Math.random() * .5;
      }
      geometry.attributes.color.needsUpdate = true;
    },
    update(dt) {
      if (!points.visible) return;
      let live = 0;
      for (let k = 0; k < count; k++) {
        if (life[k] <= 0) { place[k * 3 + 1] = -999; continue; }
        live++; life[k] -= dt;
        speed[k * 3 + 1] -= 4.5 * dt;
        for (let j = 0; j < 3; j++) { place[k * 3 + j] += speed[k * 3 + j] * dt; tint[k * 3 + j] *= Math.exp(-1.6 * dt); }
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
      if (!live) points.visible = false;
    },
    clear() { life.fill(0); points.visible = false; }
  };
}

// 헬기를 여러 덩어리로 가른다. 꼭짓점은 나눠 쓰고, 어느 삼각형을 그릴지만 덩어리마다 따로 적는다.
export function shatter(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), chunks = new Map(), middlePoint = new THREE.Vector3(), corner = new THREE.Vector3();
  const cellOf = (part, { x, y, z }) => {
    if (part === 'rotor') return `rotor${Math.floor((Math.atan2(x, z - .1) / Math.PI + 1) * 2.5) % 5}`;
    if (z < -1.75) return 'tail';
    if (z < -1.0) return 'boom';
    const row = z < -.25 ? 0 : z < .45 ? 1 : 2, high = y > .78 ? 'top' : y > .26 ? 'side' : 'skid';
    return `${high}${row}${x > 0 ? 'R' : 'L'}`;
  };
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.material.isMeshBasicMaterial) return;
    const geometry = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    const { position } = geometry.attributes, index = geometry.index, cells = new Map(), part = mesh.parent.position.y > 1.3 ? 'rotor' : 'body';
    for (let i = 0; i < index.count; i += 3) {
      middlePoint.set(0, 0, 0);
      for (let j = 0; j < 3; j++) middlePoint.add(corner.fromBufferAttribute(position, index.getX(i + j)));
      const cell = cellOf(part, middlePoint.divideScalar(3));
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
    for (const [cell, list] of cells) {
      const piece = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) piece.setAttribute(name, attribute);
      piece.setIndex(list);
      if (!chunks.has(cell)) chunks.set(cell, { cell, parts: [], sum: new THREE.Vector3(), count: 0 });
      const chunk = chunks.get(cell);
      chunk.parts.push([piece, mesh.material]);
      for (const k of list) chunk.sum.add(corner.fromBufferAttribute(position, k));
      chunk.count += list.length;
    }
  });
  return [...chunks.values()].map(({ cell, parts, sum, count }) => {
    const center = sum.divideScalar(count), group = new THREE.Group(), inner = new THREE.Group();
    inner.position.copy(center).negate();
    group.add(inner);
    for (const [geometry, material] of parts) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false; mesh.castShadow = !material.transparent;
      inner.add(mesh);
    }
    return { cell, center, group, dispose() { for (const [geometry] of parts) geometry.dispose(); } };
  });
}
// 덩어리가 어느 조각이 되는지: 날개는 꼬리날개, 조종석은 앞머리, 꼬리는 부스터, 나머지는 몸통과 엔진
function goalOf({ cell }, i) {
  if (cell.startsWith('rotor')) return 6 + Number(cell[5]) % 4;
  if (cell === 'tail' || cell === 'boom') return cell === 'tail' ? 4 : 5;
  if (cell.startsWith('top') || cell.includes('2')) return 10;
  return i % 4;
}

export function createMoonShip(stage) {
  const site = new THREE.Group();                        // 합체하고 떠나는 자리
  site.name = 'moon-ship-site';
  site.visible = false;
  stage.add(site);
  const root = new THREE.Group(), body = new THREE.Group(), pad = new THREE.Group();
  root.add(body); body.position.y = -middle;
  pad.rotation.y = Math.PI / 8;
  const pieces = [], legs = [], flames = [], glows = [];
  let ready = false, asked = false, lit = 0;

  // 노즐에서 뿜는 불. 겉은 주황, 속은 흰빛
  const cone = new THREE.ConeGeometry(1, 1, 18, 1, true).rotateX(Math.PI).translate(0, -.5, 0);
  const outer = new THREE.MeshBasicMaterial({ color: 0xff7a2c, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false });
  const inner = new THREE.MeshBasicMaterial({ color: 0xfff2cf, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false });
  const hot = new THREE.Color(0xff7a2c), blue = new THREE.Color(0x3f9dff);
  function flame(parent, x, y, z, wide) {
    const jet = new THREE.Group();
    jet.position.set(x, y, z);
    for (const [material, k] of [[outer, 1], [inner, .5]]) { const fire = new THREE.Mesh(cone, material); fire.scale.set(wide * k, k === 1 ? 1 : .62, wide * k); jet.add(fire); }
    jet.visible = false;
    parent.add(jet); flames.push(jet);
  }
  const badge = new THREE.MeshStandardMaterial({ roughness: .35, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  function paintBadge() {
    const image = new Image();
    image.addEventListener('load', () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 216;
      canvas.getContext('2d').drawImage(image, 0, 0, 512, 216);
      badge.map = new THREE.CanvasTexture(canvas);
      badge.map.colorSpace = THREE.SRGBColorSpace; badge.map.anisotropy = 8;
      badge.opacity = 1; badge.needsUpdate = true;
    }, { once: true });
    image.src = signature;
  }
  function build(joints) {
    const wear = (group, name) => { for (const mesh of wearFigure(group, joints.get(name))) { mesh.castShadow = mesh.receiveShadow = true; if (mesh.material.name === 'glow') glows.push(mesh.material); } };
    const origins = { nose: [0, 3.75, 0], hullR: [0, 2.2, 0], hullL: [0, 2.2, 0], ring: [0, 1.28, 0], engine: [0, 1.05, 0], fin: [0, 1.35, 0], booster: [.86, 1.9, 0], dish: [0, 3.02, -.6] };
    for (const place of places) {
      const arm = new THREE.Group(), group = new THREE.Group(), origin = new THREE.Vector3(...origins[place.name]);
      arm.rotation.y = place.turn ?? 0;
      arm.add(group); body.add(arm);
      wear(group, place.name);
      const from = new THREE.Vector3(...place.from), centre = origin.clone().add(place.name === 'fin' ? new THREE.Vector3(.9, 0, 0) : new THREE.Vector3()).applyAxisAngle(up, place.turn ?? 0);
      pieces.push({ ...place, group, origin, from, centre });
      if (place.name === 'booster') flame(group, 0, .82 - 1.9, 0, .12);
      if (place.name === 'engine') for (let i = 0; i < 5; i++) { const a = i * quarter + quarter / 2, far = i === 4 ? 0 : .33; flame(group, Math.sin(a) * far, (i === 4 ? .45 : .60) - 1.05, Math.cos(a) * far, i === 4 ? .20 : .14); }
      if (place.name === 'hullR' || place.name === 'hullL') {       // 옆구리의 SBS 로고
        const wide = 1.15, sign = new THREE.Mesh(new THREE.CylinderGeometry(.6245, .6245, wide * .625 * 216 / 512, 24, 1, true, (place.name === 'hullR' ? 1 : -1) * quarter - wide / 2, wide), badge);
        sign.position.y = 2.27 - 2.2;
        group.add(sign);
      }
    }
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(), leg = new THREE.Group();
      arm.rotation.y = i * quarter; leg.position.set(.5, 1.12, 0);
      arm.add(leg); body.add(arm); wear(leg, 'leg'); legs.push(leg);
    }
    wear(pad, 'pad');
    site.add(pad);
    paintBadge();
    ready = true;
  }
  const smoke = createPuffs(stage, 90, 0xe9ecee, 0, 'moon-ship-smoke'), sparks = createSparks(site);

  // ---- 합체
  let chunks = [], car = null, crewman = null, seat = null, saved = null, was = 0;
  const carAt = new THREE.Vector3(), carTurn = new THREE.Quaternion(), carSize = new THREE.Vector3(1, 1, 1), nose = new THREE.Quaternion(), lift = new THREE.Vector3(), matrix = new THREE.Matrix4(), spot = new THREE.Vector3(), turned = new THREE.Quaternion();
  const helper = new THREE.Matrix4();
  // van은 취재차량 모형, heli는 헬기 모형, person은 차 안에 앉은 사람
  function begin(van, heli, person) {
    car = van; crewman = person;
    van.updateMatrix(); person?.updateMatrix();
    saved = { position: van.position.clone(), quaternion: van.quaternion.clone(), seen: person?.visible, personAt: person?.position.clone(), personTurn: person?.quaternion.clone() };
    seat = person?.visible ? van.matrix.clone().invert().multiply(person.matrix) : null;
    site.position.copy(van.position);
    site.rotation.y = new THREE.Euler().setFromQuaternion(van.quaternion, 'YXZ').y;
    site.updateMatrixWorld(true);
    chunks = shatter(heli).map((chunk, i) => {
      const goal = pieces[goalOf(chunk, i)], start = heli.localToWorld(chunk.center.clone());
      site.worldToLocal(start);
      const facing = site.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(heli.getWorldQuaternion(new THREE.Quaternion()));
      site.add(chunk.group);
      return { ...chunk, start, facing, goal, leave: .35 + (i * .37 % 1) * 1.5, high: 1.4 + (i * .618 % 1) * 3.2, wide: 2.3 + (i * .43 % 1) * .8, axis: new THREE.Vector3(Math.sin(i * 2.3), Math.cos(i * 1.7), Math.sin(i * 4.1)).normalize(), away: 1 };
    });
    root.position.set(0, middle + .06, 0); root.quaternion.identity();
    site.add(root); site.visible = true;
    was = 0;
  }
  // s는 합체 순서의 시각(0~9초). 거꾸로 돌리면 나뉜다. 붙거나 떨어진 조각을 돌려준다.
  function assemble(s, dt) {
    const locked = [];
    pad.position.y = lerp(-.75, 0, smoothstep(s, 0, 1.2));
    pad.visible = s > .02;
    // 차: 떠올라 코를 하늘로 세우고, 몸통이 닫히면 그 안에 들어간다
    const rise = smoothstep(s, .5, 1.9), stand = smoothstep(s, 1.4, 3.0), closed = s > 4.75;
    carSize.setScalar(lerp(1, .86, smoothstep(s, 3, 4.5)));
    nose.setFromAxisAngle(spot.set(1, 0, 0), -quarter * stand);
    carTurn.copy(saved.quaternion).multiply(nose);
    lift.set(0, .5, -.08).multiply(carSize).applyQuaternion(nose);
    carAt.set(0, lerp(.5, 2.1, rise), -.08 * (1 - stand)).sub(lift).applyQuaternion(site.quaternion).add(saved.position);
    if (s <= .5) carAt.copy(saved.position);
    car.position.copy(carAt); car.quaternion.copy(carTurn); car.scale.copy(carSize);
    car.visible = !closed;
    if (crewman && seat) {
      car.updateMatrix(); matrix.multiplyMatrices(car.matrix, seat).decompose(crewman.position, crewman.quaternion, spot);
      crewman.visible = !closed;
    }
    // 조각이 날아와 맞물린다
    for (const piece of pieces) {
      const k = clamp((s - piece.at + 1.15) / 1.15, 0, 1), e = 1 - (1 - k) ** 3, snap = k < 1 ? 0 : Math.max(0, 1 - (s - piece.at) / .18);
      piece.group.visible = k > 0;
      piece.group.position.copy(piece.origin).addScaledVector(piece.from, 1 - e);
      piece.group.scale.setScalar(Math.max(.001, smoothstep(k, 0, .55)) * (1 + snap * .06));
      piece.group.rotation.set((1 - e) * 1.4, (1 - e) * 2.2, 0);
      if (was < piece.at !== s < piece.at) {
        spot.copy(piece.centre).y += .06;
        sparks.burst(spot, piece.name === 'nose' ? 40 : 18, piece.name.startsWith('hull') || piece.name === 'nose' ? .6 : .2);
        locked.push(piece.name);
      }
    }
    for (const leg of legs) leg.scale.setScalar(Math.max(.001, smoothstep(s, 3.9, 4.6)));
    // 헬기 덩어리: 떠올라 차 둘레를 돌다가 제 조각으로 빨려 들어간다
    for (const chunk of chunks) {
      const u = clamp((s - chunk.leave) / (chunk.goal.at - .15 - chunk.leave), 0, 1), { start, group, goal } = chunk;
      group.visible = u < 1;
      if (u >= 1) continue;
      const out = smoothstep(u, 0, .4), home = smoothstep(u, .68, 1), far = Math.hypot(start.x, start.z);
      const angle = Math.atan2(start.x, start.z) + (u * u * 1.35 * Math.PI * 2), goalFar = Math.hypot(goal.centre.x, goal.centre.z);
      const r = lerp(lerp(far, chunk.wide, out), goalFar, home), y = lerp(lerp(start.y, chunk.high, out), goal.centre.y, home);
      const own = lerp(angle, Math.round((angle - Math.atan2(goal.centre.x, goal.centre.z)) / (Math.PI * 2)) * Math.PI * 2 + Math.atan2(goal.centre.x, goal.centre.z), home);
      group.position.set(Math.sin(own) * r, y, Math.cos(own) * r);
      group.quaternion.copy(chunk.facing).premultiply(turned.setFromAxisAngle(chunk.axis, u * 7.5));
      group.scale.setScalar(lerp(1, .82, out) * (1 - home * .9));
    }
    was = s;
    return locked;
  }
  // 차와 사람을 합체하기 전 그대로 돌려놓는다
  function finish() {
    if (!car) return;
    car.position.copy(saved.position); car.quaternion.copy(saved.quaternion); car.scale.setScalar(1); car.visible = true;
    if (crewman) { crewman.position.copy(saved.personAt); crewman.quaternion.copy(saved.personTurn); crewman.visible = saved.seen; }
    for (const chunk of chunks) { chunk.group.removeFromParent(); chunk.dispose(); }
    chunks = []; car = crewman = saved = null;
    root.removeFromParent(); site.visible = false;
    smoke.clear(); sparks.clear();
  }
  return {
    root, site, smoke, sparks, pad, begin, assemble, finish,
    get ready() { return ready; },
    load() {
      if (asked) return;
      asked = true;
      loadFigure('moon-rocket.glb').then(build).catch(error => { asked = false; console.warn('우주선 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
    },
    // power는 분사 세기(0~1), space는 진공에서의 푸른 불꽃 정도, legs는 다리를 편 정도
    burn(power, space, time, out, steady) {
      lit = power;
      const flick = steady ? 1 : 1 + Math.sin(time * 61) * .07 + Math.sin(time * 37) * .06;
      outer.color.copy(hot).lerp(blue, space);
      for (const jet of flames) { jet.visible = power > .02; jet.scale.set(.6 + .4 * power, (.25 + 2.3 * power) * flick, .6 + .4 * power); }
      for (const leg of legs) { leg.scale.setScalar(lerp(.42, 1, out)); leg.rotation.z = lerp(.42, 0, out); }
      for (const glow of glows) glow.emissiveIntensity = 1;
    },
    get lit() { return lit; },
    // 우주에서 코가 가는 쪽을 보고, 창은 위를 본다
    head(target, { x, y, z }, roll = 0) {
      const ahead = lift.set(x, y, z).normalize(), side = spot.crossVectors(ahead, up).normalize(), top = carAt.crossVectors(side, ahead);
      helper.makeBasis(side.negate(), ahead, top);
      target.setFromRotationMatrix(helper).premultiply(turned.setFromAxisAngle(ahead, roll));
    }
  };
}
