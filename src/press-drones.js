import * as THREE from 'three';
import { loadFigure } from './figures.js?v=new-year';
import { createDrone, escort, escortOne, flyDrone, makeRoom, wingSize } from './wing-motion.js';

// 기자단마다 초소형 촬영 드론 세 대가 따라다닌다. 모형은 scripts/blender/press_drone.py, 움직임은 wing-motion.js.
const scale = .165, props = [-1, 1].flatMap(x => [-1, 1].map(z => [x * .335, .018, z * .315, x * z]));
const { clamp, smoothstep } = THREE.MathUtils;

export function createPressDrones(stage, crew) {
  const wings = crew.squads.map(members => ({ members, drones: Array.from({ length: wingSize }, createDrone), middle: null, moving: 0, yaw: 0 }));
  const count = wings.length * wingSize, root = new THREE.Group(), bodies = [], spinning = [];
  root.name = 'press-drones';
  stage.add(root);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false }), tally = new THREE.MeshBasicMaterial({ color: 0xff3a28, toneMapped: false });
  const fan = (geometry, material, many, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, many);
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh); list.push(mesh);
    return mesh;
  };
  loadFigure('press-drone.glb').then(joints => {
    for (const { look, geometry, material } of joints.get('mini')) fan(geometry, { 'front-light': lamp, 'rear-light': tally }[look] ?? material, count, bodies).castShadow = look === 'matte';
    for (const { geometry, material } of joints.get('prop')) fan(geometry, material, count * 4, spinning);
    // 빠르게 도는 날개의 흐린 자국
    const blur = new THREE.CircleGeometry(.25, 20).rotateX(-Math.PI / 2);
    fan(blur, new THREE.MeshBasicMaterial({ color: 0x5d7480, transparent: true, opacity: .20, depthWrite: false, side: THREE.DoubleSide }), count * 4, spinning).renderOrder = 3;
  }).catch(error => console.warn('촬영 드론 모형을 불러오지 못했습니다.', error));

  const body = new THREE.Matrix4(), part = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), size = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  let last = null;
  return {
    root, wings,
    // guest: 직접 조종하는 사람 { member, x, y, z, yaw }. shown이 false면(차 안, 눈높이 시점 등) 드론은 접힌다.
    // clear(x, y, z): 그 자리가 비어 있는가
    update(time, { running, steady, guest, clear }) {
      const dt = clamp(time - (last ?? time), 0, .05);
      last = time;
      if (!bodies.length || !running) return;
      const beat = steady ? 0 : time;
      wings.forEach((wing, k) => {
        const { members, drones } = wing, mine = guest && members.includes(guest.member);
        let goals;
        if (mine) goals = drones.map((_, i) => guest.shown ? escortOne(i, guest, beat + k) : null);
        else {
          const seen = members.filter(({ person }) => person.visible), n = members.length;
          const middle = { x: 0, y: 0, z: 0 };
          for (const { person: { position } } of members) { middle.x += position.x / n; middle.y += position.y / n; middle.z += position.z / n; }
          if (wing.middle && dt > 0) {
            const dx = middle.x - wing.middle.x, dz = middle.z - wing.middle.z, pace = Math.hypot(dx, dz) / dt;
            wing.moving += (smoothstep(pace, .15, .7) - wing.moving) * (1 - Math.exp(-2.5 * dt));
            if (pace > .15) { const go = Math.atan2(dx, dz) - wing.yaw; wing.yaw += Math.atan2(Math.sin(go), Math.cos(go)) * (1 - Math.exp(-3 * dt)); }
          }
          wing.middle = middle;
          const { position, rotation } = members[0].person, lead = { x: position.x, y: position.y, z: position.z, yaw: rotation.y };
          goals = drones.map((_, i) => seen.length ? escort(i, { lead, middle: { ...middle, yaw: wing.yaw }, moving: wing.moving }, beat + k * 9) : null);
        }
        drones.forEach((drone, i) => {
          const goal = goals[i] && makeRoom(goals[i], clear);
          if (steady && goal) drone.placed = false;            // 움직임 줄이기에서는 제자리에 떠 있기만 한다
          flyDrone(drone, goal, dt);
          const index = k * wingSize + i, grown = Math.max(1e-4, drone.size * scale);
          lean.set(drone.pitch, drone.yaw, drone.roll);
          body.compose(at.set(drone.x, drone.y + (steady ? 0 : Math.sin(time * 2.3 + index * 1.7) * .012), drone.z), turn.setFromEuler(lean), size.setScalar(grown));
          for (const mesh of bodies) mesh.setMatrixAt(index, body);
          props.forEach(([x, y, z, way], p) => {
            part.compose(at.set(x, y, z), turn.setFromAxisAngle(up, steady ? p : time * 31 * way + p), one).premultiply(body);
            for (const mesh of spinning) mesh.setMatrixAt(index * 4 + p, part);
          });
        });
      });
      tally.color.set(steady || time % 1.6 < 1.1 ? 0xff3a28 : 0x5a1a14);
      for (const mesh of [...bodies, ...spinning]) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
