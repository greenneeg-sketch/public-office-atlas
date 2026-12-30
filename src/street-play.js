import * as THREE from 'three';
import { besideCar, boardRoute, createWalker, doorstep, fromVan, inVan, personHits, rideShape, rideTime, turnBetween, vanDoor, vanSeat, vanStep, walk } from './street-motion.js?v=door';
import { ridePose } from './crew-pose.js?v=shots';
import { parking, plaza, skyAt, toStage } from './sky-plan.js?v=relay';
import { createVan, driveVan } from './van-motion.js?v=sejong';
import { besideHeli, flyHeli, heliBlocks } from './heli-motion.js?v=relay';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const crossing = 1.15;   // 현관 계단을 오르내리는 시간(초)

// 기자단 한 사람이 되어 걷고, 취재차량을 몰고, 건물에 들어간다.
// doors: [{ building, x, z, yaw, inner, height }] 건물 정면 가운데. yaw는 바깥쪽을 본다.
// world·wreck·jet은 취재차량이 달리는 세계, 치면 날아가는 물건, 물과 하늘에서 나오는 부품이다.
// sub는 잠수함 부품, sea는 바닷속(undersea.js), sky는 하늘섬(sky-island.js), copter는 옥상의 취재헬기(sky-heli.js)다.
export function createStreetPlay({ crew, ground, doors, world, wreck, jet, sub, sea, sky, copter, spell }) {
  let events = [];
  let member = null, walker = null, car = null, driving = false, flying = false, passage = null, inside = null, leftDoor = null;
  // 취재차량에 타고 내리는 중: { out, at, route(문까지 걸을 길), from(내려설 자리, 차 기준) }
  let ride = null;
  let desk = false;        // 영상편집기자가 취재차량 편집석에 앉아 있는가
  const seat = new THREE.Vector3(), facing = new THREE.Quaternion(), upright = new THREE.Vector3(0, 1, 0);
  // 세워 둔 헬기는 걷는 사람과 차를 막고, 세워 둔 차는 헬기를 막는다.
  const { blocked } = ground, { hits } = world;
  const parked = (x, z, low, high) => Boolean(member) && !flying && heliBlocks(copter.state, x, z, low, high);
  const vanThere = (x, z, low, high) => {
    if (!flying || !car || high < car.y || low > car.y + .9) return false;
    const dx = x - car.x, dz = z - car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
    return Math.abs(dx * cos - dz * sin) < .4 && Math.abs(dx * sin + dz * cos) < .85;
  };
  ground.blocked = (x, z) => blocked(x, z) || !driving && Boolean(walker) && parked(x, z, walker.y + .3, walker.y + .8);
  world.hits = (x, z, low, high) => hits(x, z, low, high) || parked(x, z, low, high) || vanThere(x, z, low, high);

  function findDoors() {
    for (const door of doors) door.step = door.fixed ?? doorstep(ground, door);       // fixed는 문 앞 자리를 미리 아는 세종섬의 현관
  }
  function takeVan(later = false) {
    if (car) return;
    const { position, rotation } = crew.van.model;
    if (!later) world.rebuild();
    wreck.gather();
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
    return copter.ready && Math.abs(walker.y - y) < .6 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 1.5 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw) - .2) < 1.7;
  };
  const freeToBoard = () => Boolean(member) && !desk && !driving && !ride && !passage && !inside && !spell.moving && !sky.elevator.riding;
  // 편집석 옆문은 운전석 반대쪽이다. 몰고 다니던 차도 땅에 세워 두면 열린다.
  const besideDesk = () => {
    const { position, rotation } = crew.van.model;
    if (!member?.sit || !member.usable) return false;
    if (member.beside) return member.beside(walker);         // 국회 계단에는 차가 없어도 된다
    if (Math.abs(position.y - walker.y) > .5 || car && (car.mode !== 'land' || Math.abs(car.speed) > .2)) return false;
    const { x, z } = fromVan(car ?? { x: position.x, z: position.z, yaw: rotation.y }, walker);
    return x < -.2 && x > -1.7 && Math.abs(z + .2) < 1.2;
  };
  // 문 앞에 있는지, 안쪽으로 가고 있는지 본다.
  function doorNear(reach) {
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
  // 다가오는 차에서 옆으로 비켜선다. 기자단 자리는 매 프레임 새로 정해지므로 그 위에 더한다.
  function clearTheWay(dt) {
    for (const other of crew.people) {
      if (other === member || !other.person.visible) continue;
      other.dodge ??= { x: 0, z: 0 };
      let x = 0, z = 0;
      if (driving && !flying && car.y < 1) {
        const dx = other.person.position.x - car.x, dz = other.person.position.z - car.z;
        const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
        const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
        const near = smoothstep(1.9 + Math.abs(car.speed) * .25 - Math.abs(along), 0, .8);
        const push = Math.max(0, .72 - Math.abs(across)) * near * (across < 0 ? -1 : 1);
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
    get vehicle() { return driving ? flying ? copter.state : car : null; },
    // 취재차량에 오르는 중이면 'in', 내리는 중이면 'out'
    get boarding() { return ride ? ride.out ? 'out' : 'in' : null; },
    // 이번 화면에서 차가 치거나 물에 떨어진 일
    get events() { return events; },
    get inside() { return inside; },
    get member() { return member; },
    get busy() { return Boolean(ride || passage || inside || spell.moving); },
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
    get floors() { return member && !desk && !driving && !ride && !passage && !inside ? sky.elevator.ways(walker) : null; },
    ride: way => sky.elevator.go(walker, way),
    // 드나드는 동안과 안에 있는 동안 카메라가 바라볼 현관
    get doorway() { return passage?.door ?? inside; },
    get body() { return driving ? flying ? copter.state : car : walker; },
    // inSky가 참이면 하늘섬 광장에서, { x, z, y, yaw, car }이면 그 자리에서 차와 함께 시작한다.
    begin(chosen, byVan = false, inSky = false) {
      // 하늘섬에서는 섬의 땅이 바로 필요하지 않다. 덜 쟀으면 걷는 동안 마저 잰다.
      if (inSky) { ground.survey.check(); world.survey.check(); } else ground.rebuild();
      findDoors();
      jet.load();
      member = chosen ?? [...crew.people].filter(({ person }) => person.visible)
        .sort((a, b) => a.person.position.distanceToSquared(crew.van.model.position) - b.person.position.distanceToSquared(crew.van.model.position))[0];
      member.stepOut?.();                                // 차 안의 영상편집기자는 먼저 차에서 내린다
      const { position, rotation } = member.person;
      member.held = true;
      walker = createWalker(position.x, position.z, rotation.y);
      walker.y = position.y;
      if (member.tally) member.tally.visible = false;
      if (inSky) {                                       // 하늘섬 광장에 취재차량과 함께 선다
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
      sky.body.y = walker.y; sky.body.cabin = 0;
      if (byVan) this.board();
    },
    findDoors,
    // 모형이 뒤늦게 더해지면 걷는 동안 조금씩 다시 잰다
    refresh() { ground.survey.check(); if (car) world.survey.check(); },
    end() {
      ride = null;
      member = walker = car = passage = inside = leftDoor = null;
      driving = flying = desk = false;
      copter.reset(); spell.reset();
      events = [];
      wreck.restore();
      jet.clear(); sub.clear(); sea.end();
      crew.release();
    },
    canBoard() { return freeToBoard() && vanGap() < 1.35; },
    canFly() { return freeToBoard() && heliNear(); },
    fly() {
      driving = flying = true;
      member.person.visible = false;
    },
    board() {
      takeVan();
      driving = true;
      const at = fromVan(car, walker), door = inVan(car, vanDoor);
      ride = { out: false, at: 0, route: boardRoute(at), from: null };
      // 멀리서 차를 눌렀거나 문 앞이 막혀 있으면 바로 문 앞에서 탄다
      if (Math.hypot(at.x, at.z) > 2.2 || personHits(ground, door.x, door.z)) {
        ride.route = []; ride.from = { ...vanDoor, y: ground.heightAt(door.x, door.z) - car.y };
      }
    },
    leave() {
      if (ride) return true;
      if (flying) {
        const heli = copter.state;
        if (heli.mode !== 'land') return false;
        if (wreck.dirty) ground.rebuild();
        sky.body.y = walker.y = heli.y;
        flying = driving = false;                        // 헬기 몸통도 막힌 곳으로 보고 자리를 찾는다
        const spot = besideHeli(heli, ground);
        if (!spot) { flying = driving = true; return false; }
        Object.assign(walker, { ...spot, yaw: heli.yaw, y: ground.heightAt(spot.x, spot.z), vx: 0, vz: 0, lift: 0, rising: 0 });
        member.person.visible = true;
        return true;
      }
      if (car.mode !== 'land' || Math.abs(car.speed) > 1.5) return false;
      if (wreck.dirty) ground.rebuild();                 // 넘어진 나무가 누운 자리로 땅을 다시 만든다
      sky.body.y = car.y;
      const spot = besideCar(car, ground);
      if (!spot) return false;
      car.speed = 0; car.braking = false;
      Object.assign(walker, { ...spot, yaw: car.yaw, y: ground.heightAt(spot.x, spot.z), vx: 0, vz: 0, lift: 0, rising: 0 });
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
      if (passage) {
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
          passage = null;
          if (out) { leftDoor = door; walker.vx = walker.vz = walker.speed = 0; }
          else { inside = door; member.person.visible = false; entered = door.building; }
        }
      } else if (spell.step(walker, dt, { afoot: !desk && !driving && !inside && !input.outside && !sky.elevator.riding, heightAt: ground.heightAt })) {
        sky.body.y = walker.y;
        member.person.visible = !spell.hides(walker);
      } else if (!inside && (driving || ride || desk)) {
        // 차는 아래에서 움직인다
      } else if (!inside && sky.elevator.move(walker, dt)) {
        walker.speed = 0; walker.vx = walker.vz = 0; walker.lift = 0;
      } else if (!inside) {
        walk(walker, ground, input, dt);
        const door = doorNear(.8);
        if (leftDoor && door !== leftDoor) leftDoor = null;
        const inward = door ? -(input.x * Math.sin(door.yaw) + input.z * Math.cos(door.yaw)) : 0;
        // 막 나온 문은 다시 안쪽으로 향할 때만 연다.
        if (door && !input.outside && inward > .35 && walker.lift === 0) { passage = { door, out: false, at: 0 }; leftDoor = null; }
      }
      if (!driving && !ride && !desk) pose(dt, time);
      flyHeli(copter.state, world, flying ? input : { manned: false }, dt);
      if (flying) { const { x, y, z } = copter.state; Object.assign(walker, { x, y, z }); }
      if (car) {
        const order = driving && !flying && !ride ? input : { throttle: 0, turn: 0, lift: 0, boost: false };
        driveVan(car, world, order, dt);
        sea.swim(car, time, dt, input.steady);
        events = wreck.update(car, world, dt, driving && !flying);
        if (driving && !flying && !ride) { walker.x = car.x; walker.z = car.z; }
        crew.van.pose(car, dt, input.steady ? 0 : time);
        if (ride) stepRide(dt, time, input.steady);
        else if (driving && !flying) sit(rideShape(1), vanDoor, input.steady ? 0 : time);
        const near = world.surface(car.x, car.z, car.y), wet = car.mode !== 'dive' && near.water > near.ground && car.y - near.water < .7;
        jet.update(car, order, wet ? (x, z) => { const here = world.surface(x, z, -1); return Math.max(here.ground, here.water); } : null, dt, time, input.steady, input.night);
        sub.update(car, order, world.deep.seaLevel, dt, time, input.steady, Math.min(1, input.night * .8 + car.depth / 26));
      }
      if (dt > 0 && !inside && input.crewMoving) clearTheWay(dt);
      return entered;
    }
  };
}
