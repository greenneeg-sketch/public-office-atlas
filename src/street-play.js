import * as THREE from 'three';
import { besideCar, boardRoute, createWalker, doorstep, fromVan, inVan, personHits, rideShape, rideTime, turnBetween, vanDoor, vanSeat, vanStep, walk } from './street-motion.js?v=door';
import { cameraPose, chutePose, fallPose, ridePose, swimPose } from './crew-pose.js?v=rides';
import { besideRide, createLeap, createTerrain, depthAt, findEdge, footing, leapOff, middle, moveLeap, perchGround, roofSpot, shoreStand } from './leap.js';
import { parking, plaza, skyAt, toStage } from './sky-plan.js?v=relay';
import { createVan, driveVan } from './van-motion.js?v=sejong';
import { boardSpot, driveRide, rideRoute, stepOff } from './ride-motion.js';
import { riderPose } from './ride-pose.js';
import { kinds } from './ride-plan.js';
import { besideHeli, flyHeli, heliBlocks } from './heli-motion.js?v=relay';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const crossing = 1.15;   // 현관 계단을 오르내리는 시간(초)

// 기자단 한 사람이 되어 걷고, 취재차량을 몰고, 건물에 들어간다.
// doors: [{ building, x, z, yaw, inner, height }] 건물 정면 가운데. yaw는 바깥쪽을 본다.
// world·wreck·jet은 취재차량이 달리는 세계, 치면 날아가는 물건, 물과 하늘에서 나오는 부품이다.
// sub는 잠수함 부품, sea는 바닷속(undersea.js), sky는 하늘섬(sky-island.js), copter는 옥상의 취재헬기(sky-heli.js), rides는 곳곳에 세워 둔 탈것(rides.js)이다.
// trunkAt(x, z, y)은 청사 섬의 나무 밑동인지 알려 준다.
export function createStreetPlay({ crew, ground, doors, world, wreck, jet, sub, sea, sky, copter, spell, gear, rides, trunkAt = () => false }) {
  let events = [];
  let member = null, walker = null, car = null, driving = false, flying = false, passage = null, inside = null, leftDoor = null;
  // 취재차량에 타고 내리는 중: { out, at, route(문까지 걸을 길), from(내려설 자리, 차 기준) }
  let ride = null;
  // 자전거·승용차처럼 세워 둔 탈것에 탔으면 그 한 대. hop은 타고 내리는 중: { out, at, route, from }
  let mount = null, hop = null, stirred = false, stood = 1;
  let desk = false;        // 영상편집기자가 취재차량 편집석에 앉아 있는가
  // 뛰어내리거나 헤엄치는 중(leap.js), 지붕이나 모래톱을 딛고 있는가, 내리려고 차를 세우는 중인가
  let leap = null, perch = false, halting = false, pushed = 0, landed = 0, rig = null, adrift = 0;
  const terrain = createTerrain(ground, world), stand = shoreStand(ground, terrain, y => { sky.body.y = y; });
  const seat = new THREE.Vector3(), facing = new THREE.Quaternion(), upright = new THREE.Vector3(0, 1, 0);
  // 세워 둔 헬기는 걷는 사람과 차를 막고, 세워 둔 차는 헬기를 막는다.
  const { blocked } = ground, { hits } = world;
  const parked = (x, z, low, high) => Boolean(member) && !flying && copter.state.mode === 'land' && heliBlocks(copter.state, x, z, low, high);
  const vanThere = (x, z, low, high) => {
    if (!flying && !mount) return false;
    const { position, rotation } = crew.van.model;
    if (high < position.y || low > position.y + .9) return false;
    const dx = x - position.x, dz = z - position.z, cos = Math.cos(rotation.y), sin = Math.sin(rotation.y);
    return Math.abs(dx * cos - dz * sin) < .4 && Math.abs(dx * sin + dz * cos) < .85;
  };
  ground.blocked = (x, z) => blocked(x, z) || !driving && Boolean(walker) && (parked(x, z, walker.y + .3, walker.y + .8) || rides.covers(x, z, walker.y + .1, walker.y + .8));
  world.hits = (x, z, low, high) => hits(x, z, low, high) || parked(x, z, low, high) || vanThere(x, z, low, high) || Boolean(member) && rides.covers(x, z, low, high, mount);
  // 가벼운 탈것은 취재차량이 치고 지나가는 나무와 의자에도 막힌다
  const stops = (x, z, y) => trunkAt(x, z, y) || wreck.items.some(item => !item.broken && !item.moved && Math.abs(item.x - x) < 2 && Math.abs(item.z - z) < 2 && item.y - item.half[1] < y + .7 && item.y + item.half[1] > y + .12 && within(item, x, z));
  const within = ({ x, z, line, reach }, px, pz) => {
    let dx = px - x, dz = pz - z;
    if (line) { const [lx, lz] = line, t = clamp((dx * lx + dz * lz) / (lx * lx + lz * lz), -1, 1); dx -= lx * t; dz -= lz * t; }
    return Math.hypot(dx, dz) < reach;
  };
  // 치이는 물건은 한 번 놀이에 한 번만 모은다. 다시 모으면 넘어진 것이 제자리로 돌아오지 못한다
  function stir() { if (!stirred) { stirred = true; wreck.gather(); } }

  function findDoors() {
    for (const door of doors) door.step = door.fixed ?? doorstep(ground, door);       // fixed는 문 앞 자리를 미리 아는 세종섬의 현관
  }
  function takeVan(later = false) {
    if (car) return;
    const { position, rotation } = crew.van.model;
    if (!later) world.rebuild();
    stir();
    car = createVan(position.x, position.z, rotation.y);
    car.y = position.y;
    crew.van.hold();
  }
  const vanGap = () => {
    const { position } = crew.van.model;
    return Math.hypot(position.x - walker.x, position.z - walker.z) + Math.max(0, Math.abs(position.y - walker.y) - 1);
  };
  const heliNear = () => {
    const { x, y, z, yaw } = copter.state, dx = walker.x - x, dz = walker.z - z;
    return copter.ready && Math.abs(walker.y - y) < (copter.state.mode === 'air' ? 1.8 : .6) && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 1.5 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw) - .2) < 1.7;
  };
  const freeToBoard = () => Boolean(member) && !desk && !driving && !ride && !hop && !passage && !inside && !spell.moving && !sky.elevator.riding && !rig && (!leap || leap.mode === 'swim');
  // 편집석 옆문은 운전석 반대쪽이다. 몰고 다니던 차도 땅에 세워 두면 열린다.
  const besideDesk = () => {
    const { position, rotation } = crew.van.model;
    if (!member?.sit || !member.usable || leap) return false;
    if (member.beside) return member.beside(walker);         // 국회 계단에는 차가 없어도 된다
    if (Math.abs(position.y - walker.y) > .5 || car && (car.mode !== 'land' || Math.abs(car.speed) > .2)) return false;
    const { x, z } = fromVan(car ?? { x: position.x, z: position.z, yaw: rotation.y }, walker);
    return x < -.2 && x > -1.7 && Math.abs(z + .2) < 1.2;
  };
  // 문 앞에 있는지, 안쪽으로 가고 있는지 본다.
  function doorNear(reach) {
    if (perch || leap) return null;
    let found, least = reach;
    for (const door of doors) {
      const { step, building, fixed } = door;
      if (!step || fixed && walker.y >= .6 || !(building.group.visible || building.halves)) continue;   // 갈라져 열린 의사당에도 들어간다
      const far = Math.hypot(step.x - walker.x, step.z - walker.z);
      if (far < least) { least = far; found = door; }
    }
    return found;
  }

  function pose(dt, time) {
    const { person, head } = member;
    const running = smoothstep(walker.speed, 1.9, 3.2), moving = smoothstep(walker.speed, .08, .9);
    const swing = Math.sin(walker.step * lerp(8.4, 6.1, running)) * moving;
    const air = walker.lift > .02 ? 1 : 0;
    const bob = Math.abs(swing) * lerp(.02, .05, running);
    person.position.set(walker.x, walker.y + walker.lift + bob, walker.z);
    person.rotation.set(running * .13, walker.yaw, .03 * swing, 'YXZ');
    member.pose({ swing, run: running, air, time });
    head.rotation.set(-running * .1, moving ? 0 : Math.sin(time * .7) * .22, 0);
  }
  // 떨어지고 매달리고 헤엄치는 몸. 물에서는 몸의 가운데를 축으로 눕는다.
  const lean = new THREE.Vector3();
  function drift(time, steady) {
    const { person, head, equipment } = member, wet = leap.mode === 'swim', chute = leap.mode === 'chute', at = steady ? 0 : time;
    const flat = leap.mode === 'climb' ? 0 : wet ? leap.tilt : chute ? .10 + .12 * walker.speed / 4 : clamp(leap.at * 1.4, 0, 1) * (leap.altitude > 1.2 ? .95 : .35);
    person.rotation.set(flat, walker.yaw, chute ? -leap.bank * .8 : wet && !steady ? .10 * Math.sin(leap.stroke * 1.5) * Math.min(1, walker.speed) : 0, 'YXZ');
    if (wet) {
      const bob = leap.deep || steady ? 0 : Math.sin(time * 1.6) * .022;
      lean.set(0, middle, 0).applyEuler(person.rotation);
      person.position.set(walker.x - lean.x, walker.y + middle - lean.y + bob, walker.z - lean.z);
    } else person.position.set(walker.x, walker.y, walker.z);
    member.pose(null, wet ? swimPose({ stroke: steady ? 1 : leap.stroke, move: Math.min(1, walker.speed / 1.1), deep: leap.sub })
      : chute ? chutePose({ turn: clamp(leap.bank * 2.4, -1, 1), time: at, flare: leap.altitude < 1.4 ? 1 - leap.altitude / 1.4 : 0 }) : fallPose({ time: at, land: leap.mode === 'climb' ? .6 * Math.sin(Math.min(1, leap.at / .7) * Math.PI) : leap.altitude < .5 && leap.at > .3 ? .5 : 0 }));
    head.rotation.set(wet ? -.85 * Math.min(1, leap.tilt) : -flat * .55, 0, 0);
    equipment.visible = false;
  }
  function dropIn(next) { leap = next; perch = false; pushed = 0; halting = false; member.person.visible = true; gear.prepare(); }
  function touchDown() {
    const { hard = 0, mode } = leap, spot = (sky.body.y = walker.y, footing(ground, terrain, walker));
    Object.assign(walker, { x: spot.x, z: spot.z, y: spot.y, vx: 0, vz: 0, lift: 0, rising: 0, speed: 0 });
    sky.body.y = walker.y; perch = spot.perch;
    leap = null; landed = mode === 'climb' ? 0 : .35 + .35 * hard;
    member.equipment.visible = true;
    news.push({ type: 'land', power: hard });
  }
  // 하늘에서는 낙하산을 메고, 물에서는 헤엄치며 탈것을 떠난다. 옆이 모두 막혔으면 false
  function bail(ride, wet) {
    const spot = besideRide(terrain, ride, flying ? 1.0 : .85, wet ? -.35 : .2);
    if (!spot) return false;
    const sin = Math.sin(ride.yaw), cos = Math.cos(ride.yaw), dx = spot.x - ride.x, dz = spot.z - ride.z, far = Math.hypot(dx, dz) || 1, pace = ride.speed * .55;
    if (wet && !(terrain.water(spot.x, spot.z, spot.y) - terrain.support(spot.x, spot.z, spot.y) > .4)) return false;
    Object.assign(walker, { ...spot, yaw: ride.yaw, vx: 0, vz: 0, lift: 0, rising: 0, speed: 0, step: walker.step });
    if (wet) walker.y = ride.mode === 'dive' ? ride.y : Math.min(spot.y, terrain.water(spot.x, spot.z, spot.y) - .5);
    ride.boosting = 0;
    flying = driving = false; adrift = 0;
    dropIn(createLeap(walker, wet ? 'swim' : 'fall', { vx: wet ? 0 : sin * pace + dx / far * 1.3, vz: wet ? 0 : cos * pace + dz / far * 1.3, vy: wet ? 0 : .8 }));
    if (wet) news.push({ type: 'splash', power: .35 });
    return true;
  }
  let news = [];
  // 지붕이나 테라스처럼 걷는 땅이 아닌 데에 내려앉았을 때 옆에 설 자리
  function ledge(ride) {
    const spot = besideRide(terrain, ride, .85, .3);
    if (!spot) return null;
    const y = terrain.support(spot.x, spot.z, spot.y);
    return Math.abs(y - ride.y) < .5 ? { x: spot.x, z: spot.z, y, perch: true } : null;
  }
  // 걷다가 가장자리를 넘는다: 점프하면 난간을 넘어 뛰고, 물가로 계속 밀면 물로 들어간다.
  function overEdge(input, dt) {
    if (!world.survey.ready) return false;                                           // 바다 밑을 다 재기 전에는 물가에서 멈춘다
    const push = Math.hypot(input.x, input.z), dx = push > .2 ? input.x / push : Math.sin(walker.yaw), dz = push > .2 ? input.z / push : Math.cos(walker.yaw);
    if (input.jump && walker.lift === 0) { const edge = findEdge(terrain, walker, dx, dz); if (edge) { dropIn(leapOff(walker, dx, dz, edge)); return true; } }
    if (perch && walker.lift === 0 && depthAt(terrain, walker) > .42) {              // 모래톱을 걸어 깊은 데로
      walker.y = Math.min(walker.y, terrain.water(walker.x, walker.z, walker.y) - .42);
      dropIn(createLeap(walker, 'swim', { vx: walker.vx * .5, vz: walker.vz * .5 })); news.push({ type: 'splash', power: .25 });
      return true;
    }
    pushed = push > .4 && walker.speed < push * .55 && walker.lift === 0 ? pushed + dt : 0;
    if (pushed < .32) return false;
    pushed = 0;
    const edge = findEdge(terrain, walker, dx, dz, .8);
    if (edge?.wet && edge.drop < .9) { dropIn(leapOff(walker, dx, dz, edge)); return true; }
    if (!perch) for (let far = .15; far <= .75; far += .1) {                          // 낮은 해변은 그대로 걸어 내려간다
      const x = walker.x + dx * far, z = walker.z + dz * far, floor = terrain.support(x, z, walker.y);
      if (!Number.isFinite(terrain.water(x, z, walker.y)) || Math.abs(floor - walker.y) > .5 || !terrain.room(x, z, walker.y + .4, walker.y + .8)) continue;
      Object.assign(walker, { x: walker.x + dx * .12, z: walker.z + dz * .12 }); perch = true;
      return false;
    }
    return false;
  }
  function stepLeap(dt, time, input) {
    const result = moveLeap(leap, walker, terrain, input, dt, stand);
    sky.body.y = walker.y;
    if (result === 'splash') { gear.splash(walker.x, terrain.water(walker.x, walker.z, walker.y), walker.z, leap.splash); news.push({ type: 'splash', power: leap.splash }); }
    else if (result === 'open') news.push({ type: 'open' });
    else if (result === 'land' || result === 'ashore') touchDown();
    if (leap?.shallow) news.push({ type: 'shallow' });
    if (leap) drift(time, input.steady);
  }
  // 차 안의 자리와 문밖 사이. k는 rideShape가 준 값들이다.
  function sit({ near, move, seated, step }, from, time) {
    const { person, head, equipment } = member, { model } = crew.van;
    model.updateMatrix();
    const to = (axis, start) => lerp(lerp(start, axis === 'y' ? from.y : vanStep[axis], near), vanSeat[axis], move);
    seat.set(to('x', from.x), to('y', from.y) + step * .07, to('z', from.z)).applyMatrix4(model.matrix);
    person.position.copy(seat);
    // 문을 마주 보고 섰다가 오르면서 앞을 향해 돈다
    person.quaternion.copy(model.quaternion).multiply(facing.setFromAxisAngle(upright, lerp(-Math.PI / 2, 0, seated)));
    person.rotateX(step * .28);
    member.pose(null, ridePose({ seated, steer: car.steer * 1.1, time }));
    head.rotation.set(0, seated > .9 ? -car.steer * .3 : 0, 0);
    equipment.visible = false;
  }
  function stepRide(dt, time, steady) {
    if (steady) { ride.route = []; ride.from ??= vanDoor; ride.at = 1; }
    if (ride.route.length) {                              // 문 앞까지 걸어간다
      const goal = inVan(car, ride.route[0]), dx = goal.x - walker.x, dz = goal.z - walker.z, far = Math.hypot(dx, dz);
      const move = Math.min(far, 2.5 * dt);
      if (far > .001) { walker.x += dx / far * move; walker.z += dz / far * move; walker.yaw += turnBetween(walker.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt)); }
      walker.y = ground.heightAt(walker.x, walker.z);
      walker.step += move; walker.speed = 2.5; walker.lift = 0;
      if (far <= move + .02) ride.route.shift();
      if (!ride.route.length) ride.from = { ...fromVan(car, walker), y: walker.y - car.y };
      pose(dt, time);
      return;
    }
    ride.at = Math.min(1, ride.at + dt / rideTime);
    const shape = rideShape(ride.out ? 1 - ride.at : ride.at);
    crew.van.open(shape.door, driving ? shape.move : 0);
    sit(shape, ride.from, time);
    if (ride.at < 1) return;
    if (ride.out) { member.equipment.visible = true; walker.yaw = car.yaw - Math.PI / 2; walker.speed = 0; }
    ride = null;
  }
  // 세워 둔 탈것에 앉은 몸. k는 rideShape가 준 값들, from은 서 있던 자리(탈것 기준)다.
  const bodyTurn = new THREE.Quaternion(), pitchTurn = new THREE.Quaternion(), rightward = new THREE.Vector3(1, 0, 0);
  function sitOn({ door, near, move, seated, step }, from, time) {
    const { person, head, equipment } = member, spec = kinds[mount.kind], still = stood;
    rides.pose(mount, { door: hop ? door : 0, still });
    const { group } = mount, { step: beside } = boardSpot(mount.kind, from.x < 0 ? -1 : 1);
    const { root, lean, shape } = riderPose(mount.kind, { steer: mount.steer * (spec.wheel ? 1.4 : 1), turned: mount.turned, seated, still, rush: mount.boosting, scale: person.scale.x, time });
    group.updateMatrix();
    seat.set(lerp(lerp(from.x, beside.x, near), root[0], move), lerp(from.y, root[1], move) + step * (spec.wheel ? .05 : .13), lerp(lerp(from.z, beside.z, near), root[2], move)).applyMatrix4(group.matrix);
    person.position.copy(seat);
    const facing = from.x < 0 ? Math.PI / 2 : -Math.PI / 2;
    person.quaternion.copy(group.quaternion).multiply(bodyTurn.setFromAxisAngle(upright, lerp(facing, 0, seated))).multiply(pitchTurn.setFromAxisAngle(rightward, lean * seated + step * .22));
    member.pose(null, shape);
    head.rotation.set(-lean * .8 * seated, seated > .9 ? -mount.steer * .5 : 0, 0);
    equipment.visible = false;
  }
  function stepHop(dt, time, steady) {
    if (steady) { hop.route = []; hop.from ??= { ...boardSpot(mount.kind).stand, y: 0 }; hop.at = 1; }
    if (hop.route.length) {
      const goal = inVan(mount, hop.route[0]), dx = goal.x - walker.x, dz = goal.z - walker.z, far = Math.hypot(dx, dz), move = Math.min(far, 2.5 * dt);
      if (far > .001) { walker.x += dx / far * move; walker.z += dz / far * move; walker.yaw += turnBetween(walker.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt)); }
      walker.y = ground.heightAt(walker.x, walker.z); walker.step += move; walker.speed = 2.5; walker.lift = 0;
      if (far <= move + .02) hop.route.shift();
      if (!hop.route.length) hop.from = { ...fromVan(mount, walker), y: walker.y - mount.y };
      rides.pose(mount, { still: 1 });
      pose(dt, time);
      return;
    }
    hop.at = Math.min(1, hop.at + dt / (kinds[mount.kind].door ? rideTime : .95));
    sitOn(rideShape(hop.out ? 1 - hop.at : hop.at), hop.from, time);
    if (hop.at < 1) return;
    if (hop.out) {
      member.equipment.visible = true;
      Object.assign(walker, { yaw: mount.yaw + (hop.from.x < 0 ? Math.PI / 2 : -Math.PI / 2), speed: 0, vx: 0, vz: 0 });
      rides.leave(mount);
      mount = null;
    }
    hop = null;
  }
  function stepMount(dt, time, input, play) {
    let order = hop || halting ? { throttle: 0, turn: 0 } : input;
    if (halting) {
      if (Math.abs(mount.speed) > .3) order = { throttle: mount.speed > 0 ? -1 : .3, turn: input.turn };
      else if (!play.leave()) { halting = false; news.push({ type: 'stuck' }); }
    }
    if (!hop) {
      driveRide(mount, world, order, dt, stops);
      if (mount.fell) return thrown();
      Object.assign(walker, { x: mount.x, y: mount.y, z: mount.z });
    }
    stood += ((hop || Math.abs(mount.speed) < .25 && !order.throttle ? 1 : 0) - stood) * (1 - Math.exp(-7 * dt));
    if (hop) stepHop(dt, time, input.steady); else sitOn(rideShape(1), { x: 1, y: 0, z: 0 }, input.steady ? 0 : time);
  }
  // 바다로 들어가거나 낭떠러지로 떨어지면 탈것은 놓치고 사람만 헤엄치거나 낙하산을 편다
  function thrown() {
    const { fell, x, y, z, yaw, speed } = mount, wet = fell === 'water', sin = Math.sin(yaw), cos = Math.cos(yaw), lost = mount;
    const out = wet ? 0 : .7;             // 난간과 섬 테두리에 걸리지 않게 조금 앞에서 날아오른다
    Object.assign(walker, { x: x + sin * out, z: z + cos * out, yaw, y: wet ? terrain.water(x, z, y) - .5 : y + .35, vx: 0, vz: 0, lift: 0, rising: 0, speed: 0 });
    if (!Number.isFinite(walker.y)) walker.y = y;
    driving = false; mount = hop = null; halting = false;
    rides.leave(lost, fell);
    dropIn(createLeap(walker, wet ? 'swim' : 'fall', { vx: sin * speed * (wet ? .3 : .7), vz: cos * speed * (wet ? .3 : .7), vy: wet ? 0 : 1.1 }));
    member.equipment.visible = true;
    if (wet) { gear.splash(x, terrain.water(x, z, y), z, .5); news.push({ type: 'splash', power: .6 }); }
  }
  // 다가오는 차에서 옆으로 비켜선다. 기자단 자리는 매 프레임 새로 정해지므로 그 위에 더한다.
  function clearTheWay(dt) {
    for (const other of crew.people) {
      if (other === member || !other.person.visible) continue;
      other.dodge ??= { x: 0, z: 0 };
      let x = 0, z = 0;
      const near = mount ?? car;
      if (driving && !flying && near.y < 1) {
        const dx = other.person.position.x - near.x, dz = other.person.position.z - near.z;
        const cos = Math.cos(near.yaw), sin = Math.sin(near.yaw);
        const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
        const close = smoothstep(1.9 + Math.abs(near.speed) * .25 - Math.abs(along), 0, .8);
        const push = Math.max(0, (mount ? kinds[mount.kind].half + .36 : .72) - Math.abs(across)) * close * (across < 0 ? -1 : 1);
        x = push * cos; z = -push * sin;
      }
      const ease = 1 - Math.exp(-12 * dt);
      other.dodge.x += (x - other.dodge.x) * ease;
      other.dodge.z += (z - other.dodge.z) * ease;
      other.person.position.x += other.dodge.x;
      other.person.position.z += other.dodge.z;
    }
  }

  return {
    get active() { return Boolean(member); },
    get driving() { return driving; },
    get car() { return car; },
    get flying() { return flying; },
    // 지금 몰고 있는 차나 헬기
    get vehicle() { return driving ? flying ? copter.state : mount ?? car : null; },
    // 타고 있는 자전거·승용차 등과, 그 이름과 크기
    get mount() { return mount; },
    get mountKind() { return mount && kinds[mount.kind]; },
    // 손이 닿는 탈것. 취재차량이 더 가까우면 차가 먼저다
    get mountable() {
      const found = freeToBoard() && !leap && !heliNear() && rides.closest(walker);
      return found && !(vanGap() < 1.35 && vanGap() - .55 < found.gap) ? found.ride : null;
    },
    // 취재차량에 오르는 중이면 'in', 내리는 중이면 'out'
    get boarding() { const now = hop ?? ride; return now ? now.out ? 'out' : 'in' : null; },
    get boardYaw() { return (hop ? mount : car).yaw; },
    // 이번 화면에서 차가 치거나 물에 떨어진 일
    get events() { return events; },
    // 이번 화면에서 사람이 물에 빠지거나 내려서거나 낙하산을 편 일
    takeNews() { const all = news; news = []; return all; },
    get leap() { return leap; },
    get perch() { return perch; },
    get halting() { return halting; },
    get swimming() { return leap?.mode === 'swim'; },
    // 바닷속이 따라다닐 것: 헤엄치는 사람이나 잠수한 차
    get diver() { return leap?.mode === 'swim' ? { x: walker.x, y: walker.y, z: walker.z, yaw: walker.yaw, pitch: leap.deep ? clamp(-leap.vy * .3, -.6, .6) : 0, speed: walker.speed, mode: leap.deep || leap.sub > 0 ? 'dive' : 'water', sub: leap.sub * .78, depth: leap.depth, boosting: 0 } : null; },
    // 스튜디오 카메라를 잡는다. rig는 { x, z, yaw }로 사람이 설 자리를 알려 주는 함수, 놓을 때는 null
    hold(next) { rig = next; if (!next && walker) { walker.vx = walker.vz = 0; } },
    get rig() { return rig; },
    // 가까운 현관의 건물 옥상에 올라설 자리. 없으면 null
    roofNear() {
      const door = freeToBoard() && !leap ? doorNear(1.5) : null;
      if (!door) return null;
      if (door.roof === undefined) door.roof = roofSpot(terrain, door);
      return door.roof && door;
    },
    climbRoof() { const door = this.roofNear(); if (door) passage = { door, out: false, at: 0, roof: door.roof }; },
    get inside() { return inside; },
    get member() { return member; },
    get busy() { return Boolean(ride || hop || passage || inside || spell.moving || halting || leap?.mode === 'climb'); },
    // 붉은 고리 앞에 서서 포탈을 열 수 있는가
    get canCast() { return freeToBoard() && spell.ready(walker); },
    cast: () => spell.cast(walker),
    get atDesk() { return desk; },
    canEdit() { return freeToBoard() && besideDesk(); },
    edit() { desk = true; walker.vx = walker.vz = walker.speed = walker.lift = 0; member.sit(); },
    // 앉기 전에 서 있던 자리로 내린다
    leaveDesk() { desk = false; member.rise(); },
    get riding() { return sky.elevator.riding; },
    // 승강기 안에 서 있으면 갈 수 있는 층 { up, down }, 아니면 null
    get floors() { return member && !leap && !rig && !desk && !driving && !ride && !hop && !passage && !inside ? sky.elevator.ways(walker) : null; },
    ride: way => sky.elevator.go(walker, way),
    // 드나드는 동안과 안에 있는 동안 카메라가 바라볼 현관
    get doorway() { return passage?.door ?? inside; },
    get body() { return driving ? flying ? copter.state : mount ?? car : walker; },
    // inSky가 참이면 하늘섬 광장에서, { x, z, y, yaw, car }이면 그 자리에서 차와 함께 시작한다.
    // beside는 지도에서 누른 탈것으로, 그 옆에 서서 바로 올라탄다.
    begin(chosen, byVan = false, inSky = false, beside = null) {
      // 하늘섬에서는 섬의 땅이 바로 필요하지 않다. 덜 쟀으면 걷는 동안 마저 잰다.
      if (inSky) { ground.survey.check(); world.survey.check(); } else { ground.rebuild(); world.survey.check(); }
      findDoors();
      jet.load(); rides.load();
      member = chosen ?? [...crew.people].filter(({ person }) => person.visible)
        .sort((a, b) => a.person.position.distanceToSquared(crew.van.model.position) - b.person.position.distanceToSquared(crew.van.model.position))[0];
      member.stepOut?.();
      leap = rig = null; perch = halting = false; pushed = landed = 0; news = [];                                // 차 안의 영상편집기자는 먼저 차에서 내린다
      const { position, rotation } = member.person;
      member.held = true;
      walker = createWalker(position.x, position.z, rotation.y);
      walker.y = position.y;
      if (member.tally) member.tally.visible = false;
      if (inSky?.swim) {                                 // 배에서 바다로 뛰어들어 시작한다
        Object.assign(walker, { x: inSky.x, z: inSky.z, y: inSky.y, yaw: inSky.yaw });
        dropIn(createLeap(walker, 'swim'));
        gear.splash(inSky.x, inSky.y + .5, inSky.z, .5); news.push({ type: 'splash', power: .6 });
      } else if (inSky) {                                       // 하늘섬 광장에 취재차량과 함께 선다
        takeVan(true);
        if (inSky !== true) {
          Object.assign(walker, { x: inSky.x, z: inSky.z, y: inSky.y, yaw: inSky.yaw });
          Object.assign(car, inSky.car, { y: 0 });
        } else {
        const [x, z] = toStage(plaza.u, plaza.w), [carX, carZ] = toStage(parking.u, parking.w);
        Object.assign(walker, { x, z, y: skyAt.y, yaw: skyAt.yaw + plaza.yaw });
        Object.assign(car, { x: carX, z: carZ, y: skyAt.y, yaw: skyAt.yaw + parking.yaw });
        }
      }
      if (beside) {
        const { x, z } = inVan(beside, boardSpot(beside.kind).stand);
        Object.assign(walker, { x, z, y: beside.y });
        sky.body.y = walker.y;
      }
      sky.body.y = walker.y; sky.body.cabin = 0;
      rides.gather(walker.x, walker.z);
      if (byVan) this.board(); else if (beside) this.hopOn(beside);
    },
    findDoors,
    // 모형이 뒤늦게 더해지면 걷는 동안 조금씩 다시 잰다
    refresh() { ground.survey.check(); world.survey.check(); },
    end() {
      ride = hop = mount = leap = rig = null; perch = halting = stirred = false;
      rides.reset();
      if (member) member.person.rotation.set(0, member.person.rotation.y, 0);
      gear.clear();
      member = walker = car = passage = inside = leftDoor = null;
      driving = flying = desk = false;
      copter.reset(); spell.reset();
      events = [];
      wreck.restore();
      jet.clear(); sub.clear(); sea.end();
      crew.release();
    },
    canBoard() { return freeToBoard() && vanGap() < 1.35; },
    hopOn(chosen) {
      if (!chosen || !rides.ready) return;
      world.rebuild(); stir();
      mount = chosen; mount.group = rides.take(mount);
      driving = true; perch = false; stood = 1;
      const at = fromVan(mount, walker);
      hop = { out: false, at: 0, route: rideRoute(mount.kind, at), from: null };
      if (Math.hypot(at.x, at.z) > 2.2) { hop.route = []; hop.from = { ...boardSpot(mount.kind).stand, y: 0 }; }
    },
    canFly() { return freeToBoard() && heliNear(); },
    fly() {
      leap = null; perch = false;
      driving = flying = true;
      member.person.visible = false;
    },
    board() {
      takeVan();
      driving = true; perch = false;
      if (leap) { leap = null; car.latch = 1; sit(rideShape(1), vanDoor, 0); return; }        // 물에서는 바로 올라탄다
      const at = fromVan(car, walker), door = inVan(car, vanDoor);
      ride = { out: false, at: 0, route: boardRoute(at), from: null };
      // 멀리서 차를 눌렀거나 문 앞이 막혀 있으면 바로 문 앞에서 탄다
      if (Math.hypot(at.x, at.z) > 2.2 || personHits(ground, door.x, door.z)) {
        ride.route = []; ride.from = { ...vanDoor, y: ground.heightAt(door.x, door.z) - car.y };
      }
    },
    leave() {
      if (ride || hop) return true;
      if (mount) {
        if (Math.abs(mount.speed) > .3) { halting = true; return true; }
        halting = false;
        if (wreck.dirty) ground.rebuild();
        sky.body.y = walker.y = mount.y;
        const spot = stepOff(mount, (x, z) => !personHits(ground, x, z) && !rides.covers(x, z, mount.y + .1, mount.y + .8, mount, .14) && Math.abs(ground.heightAt(x, z) - mount.y) < .4) ?? ledge(mount);
        if (!spot) return false;
        perch = Boolean(spot.perch);
        Object.assign(walker, { x: spot.x, z: spot.z, y: spot.y ?? ground.heightAt(spot.x, spot.z), yaw: mount.yaw, vx: 0, vz: 0, lift: 0, rising: 0, speed: 0 });
        mount.speed = 0; driving = false;
        hop = { out: true, at: 0, route: [], from: { ...fromVan(mount, walker), y: walker.y - mount.y } };
        return true;
      }
      if (flying) {
        const heli = copter.state;
        if (heli.mode !== 'land') return bail(heli, false);
        if (wreck.dirty) ground.rebuild();
        sky.body.y = walker.y = heli.y;
        flying = driving = false;                        // 헬기 몸통도 막힌 곳으로 보고 자리를 찾는다
        const spot = besideHeli(heli, ground) ?? ledge(heli);
        if (!spot) { flying = driving = true; return false; }
        perch = Boolean(spot.perch);
        Object.assign(walker, { x: spot.x, z: spot.z, yaw: heli.yaw, y: spot.y ?? ground.heightAt(spot.x, spot.z), vx: 0, vz: 0, lift: 0, rising: 0 });
        member.person.visible = true;
        return true;
      }
      if (car.mode === 'air') return bail(car, false);
      if (Math.abs(car.speed) > .35) { halting = true; return true; }       // 먼저 멈춘 다음에 내린다
      halting = false;
      if (car.mode !== 'land') return bail(car, true);
      if (wreck.dirty) ground.rebuild();                 // 넘어진 나무가 누운 자리로 땅을 다시 만든다
      sky.body.y = car.y;
      const spot = besideCar(car, ground) ?? ledge(car);
      if (!spot) return false;
      car.speed = 0; car.braking = false;
      perch = Boolean(spot.perch);
      Object.assign(walker, { x: spot.x, z: spot.z, yaw: car.yaw, y: spot.y ?? ground.heightAt(spot.x, spot.z), vx: 0, vz: 0, lift: 0, rising: 0 });
      driving = false;
      member.person.visible = true;
      const at = fromVan(car, spot);
      if (at.x > .5 && at.z < .3 && at.z > -.5) ride = { out: true, at: 0, route: [], from: { ...at, y: walker.y - car.y } };
      else member.equipment.visible = true;
      return true;
    },
    nearDoor(reach) { return (driving ? doors.find(({ step, fixed }) => step && (!fixed || this.body.y < .8) && Math.hypot(step.x - this.body.x, step.z - this.body.z) < reach) : doorNear(reach)) ?? null; },
    // 조직도 창을 닫으면 들어간 문으로 다시 나온다.
    comeOut() {
      passage = { door: inside, out: true, at: 0 };
      inside = null;
      member.person.visible = true;
    },
    // 건물 안으로 막 들어섰으면 그 건물을 돌려준다.
    update(dt, time, input) {
      let entered = null;
      { const { x, z } = this.body; rides.gather(x, z); }
      if (rig) {
        const { x, z, yaw } = rig(dt);
        Object.assign(walker, { x, z, yaw, vx: 0, vz: 0, speed: 0, lift: 0 });
      } else if (passage) {
        const { door, out } = passage;
        passage.at = Math.min(1, passage.at + dt / crossing);
        const k = out ? 1 - passage.at : passage.at;
        const from = door.step, fromX = walker.x, fromZ = walker.z;
        walker.x = lerp(from.x, door.inner.x, k);
        walker.z = lerp(from.z, door.inner.z, k);
        walker.y = lerp(ground.heightAt(from.x, from.z), door.height, smoothstep(k, 0, .72));
        walker.yaw += turnBetween(walker.yaw, out ? door.yaw : door.yaw + Math.PI) * (1 - Math.exp(-14 * dt));
        const moved = Math.hypot(walker.x - fromX, walker.z - fromZ);
        walker.step += moved; walker.speed = dt ? moved / dt : 0; walker.lift = 0;
        if (passage.at >= 1) {
          const { roof } = passage;
          passage = null;
          if (roof) {                                     // 안쪽 계단으로 옥상에 올라선다
            Object.assign(walker, { ...roof, vx: 0, vz: 0, speed: 0, lift: 0 });
            sky.body.y = roof.y; perch = true; news.push({ type: 'roof' });
          } else if (out) { leftDoor = door; walker.vx = walker.vz = walker.speed = 0; }
          else { inside = door; member.person.visible = false; entered = door.building; }
        }
      } else if (spell.step(walker, dt, { afoot: !leap && !rig && !desk && !driving && !inside && !input.outside && !sky.elevator.riding, heightAt: ground.heightAt })) {
        sky.body.y = walker.y;
        member.person.visible = !spell.hides(walker);
      } else if (!inside && (driving || ride || hop || desk)) {
        // 차는 아래에서 움직인다
      } else if (leap) {
        stepLeap(dt, time, input);
      } else if (!inside && sky.elevator.move(walker, dt)) {
        walker.speed = 0; walker.vx = walker.vz = 0; walker.lift = 0;
      } else if (!inside) {
        if (landed > 0) { landed = Math.max(0, landed - dt); input = { ...input, x: input.x * .25, z: input.z * .25, jump: false }; }
        if (input.outside || !overEdge(input, dt)) {
        const footed = perch ? perchGround(terrain, walker) : ground;
        walk(walker, footed, input, dt);
        if (perch) { sky.body.y = walker.y; if (Math.abs(ground.heightAt(walker.x, walker.z) - walker.y) < .12 && personHits(ground, walker.x, walker.z) === 0) perch = false; }
        }
        const door = doorNear(.8);
        if (leftDoor && door !== leftDoor) leftDoor = null;
        const inward = door ? -(input.x * Math.sin(door.yaw) + input.z * Math.cos(door.yaw)) : 0;
        // 막 나온 문은 다시 안쪽으로 향할 때만 연다.
        if (door && !input.outside && inward > .35 && walker.lift === 0) { passage = { door, out: false, at: 0 }; leftDoor = null; }
      }
      if (!driving && !ride && !hop && !desk && !leap) {
        pose(dt, time);
        if (landed > 0) { const k = Math.min(1, landed / .3); member.pose(null, fallPose({ land: k })); member.person.position.y -= .13 * k; }
        if (rig) { member.pose(null, cameraPose()); member.equipment.visible = false; }
      }
      flyHeli(copter.state, world, flying ? input : { manned: false, lift: copter.state.mode === 'air' ? -1 : 0 }, dt);
      // 두고 온 헬기가 내려앉을 데 없이 멀리 떠 있으면 헬리포트로 돌아간다
      adrift = !flying && copter.state.mode === 'air' && Math.hypot(copter.state.x - walker.x, copter.state.z - walker.z) > 45 ? adrift + dt : 0;
      if (adrift > 25) { copter.reset(); adrift = 0; }
      if (flying) { const { x, y, z } = copter.state; Object.assign(walker, { x, y, z }); }
      if (car) {
        let order = driving && !flying && !mount && !ride && !halting ? input : { throttle: 0, turn: 0, lift: !driving && car.mode === 'air' ? -1 : 0, boost: false };      // 하늘에 두고 내린 차는 스스로 내려앉는다
        if (halting && !mount) {
          if (!driving || flying) halting = false;
          else if (Math.abs(car.speed) > .35 && car.mode !== 'air') order = { ...order, throttle: car.speed > 0 ? -1 : car.mode === 'land' ? .3 : 0 };
          else if (!this.leave()) { halting = false; news.push({ type: 'stuck' }); }
        }
        driveVan(car, world, order, dt);
        if (!leap) sea.swim(car, time, dt, input.steady);
        if (driving && !flying && !mount && !ride) { walker.x = car.x; walker.z = car.z; }
        crew.van.pose(car, dt, input.steady ? 0 : time);
        if (ride) stepRide(dt, time, input.steady);
        else if (driving && !flying && !mount) sit(rideShape(1), vanDoor, input.steady ? 0 : time);
        const near = world.surface(car.x, car.z, car.y), wet = car.mode !== 'dive' && near.water > near.ground && car.y - near.water < .7;
        jet.update(car, order, wet ? (x, z) => { const here = world.surface(x, z, -1); return Math.max(here.ground, here.water); } : null, dt, time, input.steady, input.night);
        sub.update(car, order, world.deep.seaLevel, dt, time, input.steady, Math.min(1, input.night * .8 + car.depth / 26));
      }
      if (mount) stepMount(dt, time, input, this);
      const hitter = mount ?? car;
      events = hitter || stirred ? wreck.update(hitter, world, dt, driving && !flying && !(mount && (hop || kinds[mount.kind].light))) : [];
      if (leap?.mode === 'swim') sea.swim(this.diver, time, dt, input.steady);
      else if (!car) sea.swim({ mode: 'land' }, time, dt, input.steady);
      gear.update(leap, walker, member, dt, time, input.steady);
      if (dt > 0 && !inside && input.crewMoving) clearTheWay(dt);
      return entered;
    }
  };
}
