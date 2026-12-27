import * as THREE from 'three';
import { loadFigure } from './figures.js?v=new-year';
import { createDrone, escort, flyDrone, makeRoom, sortie, wingSize } from './wing-motion.js?v=relay';

// 기자단이 취재하는 동안 초소형 촬영 드론 세 대가 떠서 함께 찍는다. 모형은 scripts/blender/press_drone.py, 움직임은 wing-motion.js.
const scale = .165, props = [-1, 1].flatMap(x => [-1, 1].map(z => [x * .335, .018, z * .315, x * z]));
const { clamp } = THREE.MathUtils;

// relay: 드론 중계망(drone-relay.js). 조금 더 큰 드론 세 대가 속보 훈련 때만 전광판 위에서 떠난다.
export function createPressDrones(stage, crew, relay) {
  const wings = crew.squads.map(members => ({ members, drones: Array.from({ length: wingSize }, createDrone) }));
  const relays = Array.from({ length: wingSize }, createDrone), count = (wings.length + 1) * wingSize, root = new THREE.Group(), bodies = [], spinning = [];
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
  const place = (drone, index, scale, time, steady) => {
    lean.set(drone.pitch, drone.yaw, drone.roll);
    body.compose(at.set(drone.x, drone.y + (steady ? 0 : Math.sin(time * 2.3 + index * 1.7) * .012), drone.z), turn.setFromEuler(lean), size.setScalar(Math.max(1e-4, drone.size * scale)));
    for (const mesh of bodies) mesh.setMatrixAt(index, body);
    props.forEach(([x, y, z, way], p) => {
      part.compose(at.set(x, y, z), turn.setFromAxisAngle(up, steady ? p : time * 31 * way + p), one).premultiply(body);
      for (const mesh of spinning) mesh.setMatrixAt(index * 4 + p, part);
    });
  };
  return {
    root, wings, relays,
    // clear(x, y, z): 그 자리가 비어 있는가
    update(time, { running, steady, clear }) {
      const dt = clamp(time - (last ?? time), 0, .05);
      last = time;
      if (!bodies.length || !running) return;
      const beat = steady ? 0 : time;
      wings.forEach((wing, k) => {
        // 직접 조종하느라 자리를 뜬 사람은 빼고, 남아서 취재하는 사람들을 따라다닌다
        const { members, drones } = wing, crew = members.filter(({ held, person }) => !held && person.visible), on = Boolean(members.working && crew.length);
        const team = crew.length ? crew : members, middle = { x: 0, y: 0, z: 0 };
        for (const { person: { position } } of team) { middle.x += position.x / team.length; middle.y += position.y / team.length; middle.z += position.z / team.length; }
        const { position, rotation } = team[0].person, lead = { x: position.x, y: position.y, z: position.z, yaw: rotation.y };
        drones.forEach((drone, i) => {
          const from = team[i % team.length].person.position, home = { x: from.x, y: from.y + 1.02, z: from.z };
          const goal = sortie(drone, on ? makeRoom(escort(i, { lead, middle }, beat + k * 9), clear) : null, home, on);
          if (steady && !on) Object.assign(drone, { size: 0, placed: false });      // 움직임 줄이기에서는 제자리에 떠 있기만 한다
          else if (steady && goal) drone.placed = false;
          flyDrone(drone, steady && !on ? null : goal, dt);
          place(drone, k * wingSize + i, scale, time, steady);
        });
      });
      relays.forEach((drone, i) => {
        const goal = relay?.goal(i, time, steady) ?? null;
        if (steady) drone.placed = false;                    // 움직임 줄이기에서는 바로 현장에 떠 있다
        flyDrone(drone, goal, dt);
        if (steady) drone.size = goal ? 1 : 0;
        place(drone, wings.length * wingSize + i, scale * 2.1, time, steady);
      });
      tally.color.set(steady || time % 1.6 < 1.1 ? 0xff3a28 : 0x5a1a14);
      for (const mesh of [...bodies, ...spinning]) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
