import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { createRide, rideCovers } from './ride-motion.js';
import { kinds, places } from './ride-plan.js';

const { clamp } = THREE.MathUtils;
const shown = 74, loaded = 95;           // 카메라에서 이만큼 안에 있는 무리만 그리고, 이만큼 안에 들면 모형을 받는다
const looks = ['paint', 'trim', 'glass'];

// 세워 둔 탈것들. 같은 종류는 한꺼번에 그리고, 지금 타고 있는 한 대만 바퀴와 핸들과 문이 따로 움직이는 모형으로 바꿔 그린다.
export function createRides(stage, { shadows = true, list = places } = {}) {
  const root = new THREE.Group();
  root.name = 'ride-park';
  stage.add(root);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .12 }), trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .15 });
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .2, transparent: true, opacity: .34, depthWrite: false });
  const materials = { paint, trim, glass };
  const all = list.map(([kind, x, z, yaw, color = 0, y = 0], id) => ({ ...createRide(kind, x, z, yaw, y), id, color: kinds[kind].colors[color % kinds[kind].colors.length], home: { x, y, z, yaw }, state: 'parked', left: 0 }));
  // 가까이 모인 것끼리 한 무리로 묶어, 멀거나 화면 밖인 무리는 그리지 않는다
  const lots = [];
  for (const ride of all) {
    let lot = lots.find(({ x, z }) => Math.hypot(x - ride.x, z - ride.z) < 40);
    if (!lot) lots.push(lot = { x: ride.x, z: ride.z, rides: [], group: new THREE.Group(), meshes: [] });
    lot.rides.push(ride); ride.lot = lot;
  }
  for (const lot of lots) { lot.group.visible = false; root.add(lot.group); }

  let joints = null, asked = false, near = [], live = null;
  const models = {}, place = new THREE.Matrix4(), spot = new THREE.Vector3(), turn = new THREE.Quaternion(), lean = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3(1, 1, 1), tint = new THREE.Color();
  const none = new THREE.Vector3(0, 0, 0);

  // 종류마다 모든 관절을 제자리에 놓고 재질별로 합친 모양
  function whole(kind) {
    const { wheels, bar, crank, steer, door, sign, like = kind } = kinds[kind], pieces = [[like, [0, 0, 0]], ...[bar, crank, steer, door].filter(Boolean).map(({ joint, at }) => [joint, at]), ...wheels.map(([joint, ...at]) => [joint, at, at[0] < 0])];
    if (sign) pieces.push([sign, [0, 0, 0]]);
    return looks.map(look => {
      const parts = pieces.flatMap(([joint, at, flip]) => (joints.get(joint) ?? []).filter(part => part.look === look).map(({ geometry }) => {
        const copy = geometry.clone();
        if (flip) copy.rotateY(Math.PI);
        return copy.translate(at[0], at[1], at[2]);
      }));
      return [look, parts.length ? join(parts) : null];
    });
  }
  function join(parts) {
    const geometry = new THREE.BufferGeometry(), index = [];
    let start = 0;
    for (const name of ['position', 'normal', 'color']) {
      const data = new Float32Array(parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0));
      let at = 0;
      for (const part of parts) { data.set(part.attributes[name].array, at); at += part.attributes[name].array.length; }
      geometry.setAttribute(name, new THREE.BufferAttribute(data, 3));
    }
    for (const part of parts) { for (const i of part.index.array) index.push(i + start); start += part.attributes.position.count; }
    geometry.setIndex(index);
    return geometry;
  }
  function build() {
    const shapes = {};
    for (const lot of lots) for (const kind of new Set(lot.rides.map(ride => ride.kind))) {
      const mine = lot.rides.filter(ride => ride.kind === kind);
      for (const [look, geometry] of shapes[kind] ??= whole(kind)) {
        if (!geometry) continue;
        const mesh = new THREE.InstancedMesh(geometry, materials[look], mine.length);
        mesh.name = `ride-${kind}-${look}`;
        mesh.castShadow = shadows && look !== 'glass'; mesh.receiveShadow = look !== 'glass';
        if (look === 'glass') mesh.renderOrder = 1;
        if (look === 'paint') mine.forEach((ride, i) => mesh.setColorAt(i, tint.setHex(ride.color)));
        mesh.userData.rides = mine;
        lot.group.add(mesh); lot.meshes.push(mesh);
      }
    }
    for (const ride of all) lay(ride);
  }
  // 세워 둔 한 대를 제자리에 놓는다. 타고 있거나 가라앉아 없어진 것은 크기를 0으로 둔다
  function lay(ride) {
    const { rest = 0 } = kinds[ride.kind], gone = ride.state === 'ridden';
    place.compose(spot.set(ride.x, ride.y, ride.z), turn.setFromEuler(lean.set(ride.pitch, ride.yaw, ride.state === 'parked' ? -rest : ride.tip)), gone ? none : size);
    for (const mesh of ride.lot.meshes) {
      const i = mesh.userData.rides.indexOf(ride);
      if (i < 0) continue;
      mesh.setMatrixAt(i, place); mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere = null;
    }
  }
  // 타고 있는 한 대의 모형. 종류마다 한 번만 만든다.
  function model(kind) {
    if (models[kind]) return models[kind];
    const { wheels, bar, crank, steer, door, sign, like = kind } = kinds[kind], group = new THREE.Group(), tinted = paint.clone();
    group.name = 'ride-live';
    const hang = (parent, joint, at = [0, 0, 0], from = [0, 0, 0]) => {
      const part = new THREE.Group();
      part.position.set(...at.map((v, i) => v - from[i]));
      parent.add(part);
      for (const mesh of wearFigure(part, joints.get(joint) ?? [], { paint: tinted, trim, glass })) {
        mesh.castShadow = shadows && mesh.material !== glass; mesh.receiveShadow = mesh.material !== glass;
        if (mesh.material === glass) mesh.renderOrder = 2;
      }
      return part;
    };
    hang(group, like);
    if (sign) hang(group, sign);
    const fork = bar && hang(group, bar.joint, bar.at), rolling = [];
    for (const [joint, x, y, z, how] of wheels) {
      const wheel = hang(how === 'bar' ? fork : group, joint, [x, y, z], how === 'bar' ? bar.at : undefined);
      wheel.rotation.order = 'YXZ';
      rolling.push({ wheel, how });
      if (x < 0) for (const mesh of wheel.children) mesh.rotation.y = Math.PI;
    }
    return models[kind] = { group, tinted, fork, rolling, axis: bar && new THREE.Vector3(0, Math.cos(bar.tilt), -Math.sin(bar.tilt)), crank: crank && hang(group, crank.joint, crank.at), steer: steer && hang(group, steer.joint, steer.at), door: door && hang(group, door.joint, door.at) };
  }
  const rimAxis = new THREE.Vector3(0, -.5, .87);
  const home = ride => Object.assign(ride, createRide(ride.kind, ride.home.x, ride.home.z, ride.home.yaw, ride.home.y), { state: 'parked', left: 0 });

  return {
    root, all,
    get ready() { return Boolean(joints); },
    load() {
      if (asked) return;
      asked = true;
      loadFigure('rides.glb').then(found => { joints = found; build(); }).catch(error => { asked = false; console.warn('탈것 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
    },
    // 걷거나 달리는 사람 둘레의 것만 추려 둔다. 막히는지는 한 화면에 수천 번 묻는다
    gather(x, z) { near = all.filter(ride => ride.state === 'parked' && Math.hypot(ride.x - x, ride.z - z) < 14); },
    covers(x, z, low, high, except = null, grow = 0) { return near.some(ride => ride !== except && ride.state === 'parked' && rideCovers(ride, x, z, low, high, grow)); },
    // 손이 닿는 가장 가까운 탈것
    closest({ x, y, z }, reach = .62) {
      let found = null, least = reach;
      if (joints) for (const ride of near) {
        if (ride.state !== 'parked' || Math.abs(ride.y - y) > .5) continue;
        const { half, front, rear } = kinds[ride.kind], dx = x - ride.x, dz = z - ride.z, cos = Math.cos(ride.yaw), sin = Math.sin(ride.yaw), across = Math.abs(dx * cos - dz * sin) - half, along = dx * sin + dz * cos;
        const gap = Math.hypot(Math.max(0, across), Math.max(0, along - front, -rear - along));
        if (gap < least) { least = gap; found = ride; }
      }
      return found && { ride: found, gap: least };
    },
    // 지도에서 누른 탈것
    pick(ray) {
      const [hit] = ray.intersectObjects(lots.filter(({ group }) => group.visible).flatMap(({ meshes }) => meshes));
      return hit ? { ride: hit.object.userData.rides[hit.instanceId], distance: hit.distance } : null;
    },
    take(ride) {
      ride.state = 'ridden';
      lay(ride);
      live = model(ride.kind);
      live.tinted.color.setHex(ride.color);
      root.add(live.group);
      return live.group;
    },
    // 바퀴와 핸들과 문을 움직인다. door는 문이 열린 정도, still은 세워 둔 듯 기운 정도
    pose(ride, { door = 0, still = 0 } = {}) {
      const { radius, rest = 0 } = kinds[ride.kind], { group, fork, rolling, axis, crank, steer, door: gate } = live;
      group.position.set(ride.x, ride.y + ride.rise, ride.z);
      group.rotation.set(ride.pitch + ride.nod, ride.yaw, ride.tip + ride.roll + ride.lean - rest * still, 'YXZ');
      fork?.quaternion.setFromAxisAngle(axis, -ride.steer);
      for (const { wheel, how } of rolling) wheel.rotation.set(ride.travel / radius % (Math.PI * 2), how === 'turn' ? -ride.steer : 0, 0);
      if (crank) crank.rotation.x = ride.turned % (Math.PI * 2);
      steer?.quaternion.setFromAxisAngle(rimAxis, ride.steer * 1.4);
      if (gate) gate.rotation.y = -1.15 * door;
    },
    // 내린 자리에 세워 두거나, 바다와 낭떠러지로 떨어뜨린다. 떨어진 것은 잠시 뒤 원래 자리로 돌아간다
    leave(ride, fell = '') {
      live?.group.removeFromParent(); live = null;
      Object.assign(ride, { state: fell ? 'lost' : 'parked', left: fell ? 3.2 : 0, vy: fell === 'air' ? .4 : -.2, steer: 0, tip: fell ? ride.tip : 0, roll: 0, rise: 0, nod: 0, lean: 0, boosting: 0 });
      if (!fell) ride.speed = 0;
      lay(ride);
    },
    reset() {
      live?.group.removeFromParent(); live = null;
      for (const ride of all) if (ride.state !== 'parked' || ride.x !== ride.home.x || ride.z !== ride.home.z || ride.yaw !== ride.home.yaw) { home(ride); if (joints) lay(ride); }
    },
    // eye는 섬 기준으로 본 카메라 자리
    update(dt, eye, time) {
      for (const lot of lots) {
        const far = Math.hypot(eye.x - lot.x, eye.y, eye.z - lot.z);
        if (far < loaded && time > 5) this.load();
        lot.group.visible = Boolean(joints) && far < shown || Boolean(live) && lot.rides.some(ride => ride.state === 'ridden');
      }
      for (const ride of all) if (ride.state === 'lost') {
        ride.left -= dt;
        const sink = ride.fell === 'water';
        ride.vy = sink ? Math.max(ride.vy - 1.2 * dt, -.55) : ride.vy - 7 * dt;
        ride.speed *= Math.exp(-(sink ? 2.5 : .3) * dt);
        ride.x += Math.sin(ride.yaw) * ride.speed * dt; ride.z += Math.cos(ride.yaw) * ride.speed * dt; ride.y += ride.vy * dt;
        ride.pitch = clamp(ride.pitch + (sink ? -.25 : .7) * dt, -1.2, 1.4); ride.tip += (sink ? .25 : .5) * dt;
        if (ride.left <= 0) home(ride);
        lay(ride);
      }
    }
  };
}
