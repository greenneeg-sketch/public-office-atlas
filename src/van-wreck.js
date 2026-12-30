import * as THREE from 'three';
import { burst, createLoose, resetLoose, rideOver, strike, touches, tumble } from './knock-about.js?v=giants';

// 차에 치인 물건을 실제 섬 모형에서 그대로 날리고, 조종을 마치면 제자리에 돌려놓는다.
// 치일 수 있는 것은 자리를 놓는 곳에서 userData.loose에 종류를 적는다. 여럿을 한 번에 그리는 모형은 지오메트리에, 하나씩 놓은 것은 그룹에 적는다.
export const looseOf = mesh => mesh.name === 'clipped-hedge' ? 'hedge' : mesh.geometry?.userData.loose ?? mesh.parent?.userData.loose;

const chips = 140;
const colors = { hedge: [0x3f6f45, 0x5c8f55, 0x86ad6c], tree: [0x4f7f4a, 0x6b9a57, 0x7a5a3c], snowman: [0xffffff, 0xeaf2f6, 0xd8573c], planter: [0x9a6b48, 0x5d8f55, 0xe58aa0],
  bench: [0xa87b4f, 0x59656b], car: [0xcfe3ea, 0x2b333a, 0xc0c8cc], lamp: [0x45595a, 0xffe2a6], signal: [0x39464d, 0xf0b13a], post: [0x6b4a34, 0xffd98a], shelter: [0xbfdbe4, 0x59656b], bollard: [0x45595a, 0xffe2a6] };

export function createVanWreck(stage, parent) {
  let items = [], bulbs = null, dirty = false;
  const place = new THREE.Matrix4(), toStage = new THREE.Matrix4(), move = new THREE.Matrix4(), copy = new THREE.Matrix4();
  const spot = new THREE.Vector3(), turn = new THREE.Quaternion(), home = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);

  const shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), chips);
  shards.name = 'van-shards';
  shards.frustumCulled = false; shards.visible = false;
  shards.userData.chips = Array.from({ length: chips }, () => ({ left: 0 }));
  const tint = new THREE.Color(), chipSpin = new THREE.Euler(), chipSize = new THREE.Vector3();
  for (let i = 0; i < chips; i++) shards.setColorAt(i, tint);
  parent.add(shards);
  let nextChip = 0;
  // 긴 울타리는 받은 자리에서만 조각이 튄다.
  function scatter({ item: { kind, y, half: whole, line, vx, vz }, x, z, power }, count) {
    const half = line ? [.45, .3, .45] : whole;
    for (let i = 0; i < count; i++) {
      const chip = shards.userData.chips[nextChip], r = () => Math.random() * 2 - 1;
      Object.assign(chip, { left: 1.1 + Math.random() * .8, size: kind === 'snowman' ? .05 + Math.random() * .09 : .022 + Math.random() * .045,
        x: x + r() * half[0], y: y + r() * half[1], z: z + r() * half[2],
        vx: vx * .7 + r() * (.8 + power * 2), vy: 1 + Math.random() * (1.5 + power * 2.5), vz: vz * .7 + r() * (.8 + power * 2), turn: Math.random() * 6, spin: r() * 12 });
      const list = colors[kind] ?? colors.bench;
      shards.setColorAt(nextChip, tint.setHex(list[Math.floor(Math.random() * list.length)]));
      nextChip = (nextChip + 1) % chips;
    }
    shards.instanceColor.needsUpdate = true;
  }
  function flyChips(world, dt) {
    let any = false;
    shards.userData.chips.forEach((chip, i) => {
      if (chip.left > 0) {
        any = true;
        chip.left -= dt; chip.vy -= 8 * dt; chip.turn += chip.spin * dt;
        chip.x += chip.vx * dt; chip.z += chip.vz * dt; chip.y += chip.vy * dt;
        const { ground, water } = world.surface(chip.x, chip.z, chip.y), floor = Math.max(ground, water) + chip.size * .4;
        if (chip.y < floor) { chip.y = floor; chip.vy *= -.35; chip.vx *= .6; chip.vz *= .6; chip.spin *= .6; }
      }
      const size = chip.left > 0 ? chip.size * Math.min(1, chip.left * 3) : 0;
      shards.setMatrixAt(i, place.compose(spot.set(chip.x ?? 0, chip.y ?? -9, chip.z ?? 0), turn.setFromEuler(chipSpin.set(chip.turn ?? 0, chip.turn ?? 0, 0)), chipSize.setScalar(size)));
    });
    shards.visible = any;
    if (any) shards.instanceMatrix.needsUpdate = true;
  }

  // 같은 자리에 놓인 조각(의자 다리와 앉는 판, 가로등과 화환)은 한 물건으로 묶는다.
  function gather() {
    stage.updateWorldMatrix(true, true);
    toStage.copy(stage.matrixWorld).invert();
    const found = [], box = new THREE.Box3();
    const at = (x, z, kind) => {
      let item = found.find(one => Math.hypot(one.at[0] - x, one.at[1] - z) < .09);
      if (!item) found.push(item = { at: [x, z], kind: 'wreath', box: new THREE.Box3(), parts: [] });
      if (kind !== 'wreath') item.kind = kind;
      return item;
    };
    const hedges = [];
    stage.traverseVisible(object => {
      if (object.isMesh && looseOf(object) === 'hedge') {
        if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
        const base = new THREE.Matrix4().multiplyMatrices(toStage, object.matrixWorld), size = box.copy(object.geometry.boundingBox).getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3()).applyMatrix4(base), along = new THREE.Vector3(size.x / 2, 0, 0).transformDirection(base);
        size.multiply(spot.setFromMatrixScale(base)).multiplyScalar(.5);
        const long = size.x - size.z;
        hedges.push(Object.assign(createLoose({ kind: 'hedge', x: center.x, y: center.y, z: center.z, half: [size.z, size.y, size.z], line: [along.x * long, along.z * long] }),
          { parts: [{ hedge: object }], bulbs: [] }));
      } else if (object.isInstancedMesh && object.geometry.userData.loose) {
        const frame = new THREE.Matrix4().multiplyMatrices(toStage, object.matrixWorld), back = frame.clone().invert();
        if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
        for (let i = 0; i < object.count; i++) {
          object.getMatrixAt(i, copy);
          const base = new THREE.Matrix4().multiplyMatrices(frame, copy);
          const item = at(base.elements[12], base.elements[14], object.geometry.userData.loose);
          item.box.union(box.copy(object.geometry.boundingBox).applyMatrix4(base));
          item.parts.push({ mesh: object, i, base, back, own: copy.clone() });
        }
        if (!object.boundingSphere) object.computeBoundingSphere();
        object.boundingSphere.radius = 90;                    // 멀리 날아간 것도 그린다
      } else if (object.isGroup && object.userData.loose) {
        const meshes = object.children.filter(child => child.isMesh && !child.material.isMeshBasicMaterial);
        if (!meshes.length) return;
        const item = at(object.position.x, object.position.z, object.userData.loose);
        for (const mesh of meshes) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          item.box.union(box.copy(mesh.geometry.boundingBox).applyMatrix4(place.multiplyMatrices(toStage, mesh.matrixWorld)));
        }
        item.parts.push({ group: object, base: object.matrix.clone(), glows: object.children.filter(child => child.material?.isMeshBasicMaterial) });
      }
    });
    items = found.filter(({ kind }) => kind !== 'wreath').map((one, id) => {
      const center = one.box.getCenter(new THREE.Vector3()), size = one.box.getSize(new THREE.Vector3());
      const item = createLoose({ kind: one.kind, id, x: center.x, y: center.y, z: center.z, half: size.toArray().map(value => Math.max(.03, value / 2)) });
      return Object.assign(item, { parts: one.parts, bulbs: [] });
    });
    items.push(...hedges);
    tieBulbs();
  }
  // 나무에 감긴 꼬마전구와 전구 기둥의 줄도 함께 날아간다.
  function tieBulbs() {
    const points = stage.getObjectByName('christmas-bulbs');
    if (!points) return;
    const attribute = points.geometry.attributes.position;
    bulbs = { attribute, home: Float32Array.from(attribute.array) };
    points.frustumCulled = false;
    for (let i = 0; i < attribute.count; i++) {
      const [x, y, z] = bulbs.home.subarray(i * 3, i * 3 + 3);
      let best = null, near = Infinity;
      for (const item of items) {
        if (item.kind !== 'tree' && item.kind !== 'post' || y > item.y + item.half[1] + .2 || item.kind === 'post' && y < 1.2) continue;
        const gap = Math.hypot(item.x - x, item.z - z), reach = item.kind === 'post' ? 1 : item.half[0] + .12;
        if (gap < reach && gap / reach < near) { near = gap / reach; best = item; }
      }
      best?.bulbs.push(i);
    }
  }
  function draw(item) {
    const [x, y, z] = item.home;
    home.makeTranslation(-x, -y, -z);
    move.compose(spot.set(item.x, item.y, item.z), turn.set(...item.q), one).multiply(home);
    if (item.broken) move.makeScale(0, 0, 0);
    for (const part of item.parts) {
      if (part.hedge) part.hedge.visible = !item.broken;
      else if (part.group) {
        copy.multiplyMatrices(move, part.base).decompose(part.group.position, part.group.quaternion, part.group.scale);
        for (const glow of part.glows) glow.visible = !item.moved;
      } else {
        part.mesh.setMatrixAt(part.i, item.moved ? place.multiplyMatrices(part.back, copy.multiplyMatrices(move, part.base)) : part.own);
        part.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const i of item.bulbs) {
      spot.fromArray(bulbs.home, i * 3).applyMatrix4(move);
      if (item.kind === 'post' && item.moved) spot.y = Math.min(spot.y, item.y + .04);   // 끊어진 전구 줄은 기둥과 함께 바닥에 떨어진다
      bulbs.attribute.setXYZ(i, spot.x, spot.y, spot.z);
      bulbs.attribute.needsUpdate = true;
    }
    dirty = true;
  }
  return {
    get items() { return items; },
    get dirty() { return dirty; },
    gather,
    // 벌어진 일 [{ type, item, power }]을 돌려준다.
    update(van, world, dt, driving) {
      if (dt <= 0) return [];
      const events = driving ? strike(van, items) : [];
      if (driving) rideOver(van, items, dt);
      for (const event of events) scatter(event, event.item.line ? 34 : event.type === 'smash' ? 22 : event.item.kind === 'tree' ? 12 : 5);
      const falls = tumble(items, world, dt);
      for (const item of items) if (item.awake || item.broken && !item.hidden) { draw(item); item.hidden = item.broken; }
      flyChips(world, dt);
      return [...events, ...falls];
    },
    touches: (x, y, z) => touches(items, x, y, z),
    // 광선이 터진 자리. 그림은 이어지는 update가 고친다.
    blast(spot, reach, power) {
      const events = burst(spot, items, reach, power);
      for (const event of events) scatter(event, event.type === 'smash' ? 22 : event.item.kind === 'tree' ? 12 : 5);
      return events;
    },
    restore() {
      for (const item of items) if (item.moved) { resetLoose(item); item.hidden = false; draw(item); }
      for (const chip of shards.userData.chips) chip.left = 0;
      shards.visible = dirty = false;
      items = [];
    }
  };
}
