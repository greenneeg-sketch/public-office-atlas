import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=new-year';
import { createBoatSpray } from './boat-spray.js?v=van';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

// 물이나 하늘로 나가면 취재차량에서 나오는 날개·제트엔진·프로펠러·부스터. 모형은 처음 조종을 시작할 때 받는다.
export function createVanJet(van, stage) {
  const root = new THREE.Group();
  root.name = 'van-jet';
  root.visible = false;
  van.add(root);
  const cone = new THREE.ConeGeometry(1, 1, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.5);
  function flame(parent, z, [outer, inner]) {
    const jet = new THREE.Group();
    jet.position.z = z;
    for (const [color, opacity, width] of [[outer, .5, 1], [inner, .9, .52]]) {
      const fire = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      fire.scale.set(width, width, width < 1 ? .7 : 1);
      jet.add(fire);
    }
    parent.add(jet);
    return jet;
  }
  const group = (parent, x, y, z) => { const made = new THREE.Group(); made.position.set(x, y, z); parent.add(made); return made; };
  // 왼쪽은 오른쪽을 뒤집은 것이라 안쪽 좌표는 같다.
  const sides = [-1, 1].map(side => {
    const mirror = group(root, 0, 0, 0);
    mirror.scale.x = side;
    const wing = group(mirror, 0, .30, -.08), tip = group(wing, .36, .022, 0), engine = group(wing, .2, -.105, 0), fan = group(engine, 0, 0, .17);
    const booster = group(mirror, .262, .53, -.5);
    return { wing, tip, engine, fan, booster, jet: flame(engine, -.2, [0xff8a3c, 0xfff0c8]), rocket: flame(booster, -.13, [0x4fc3ff, 0xf4fdff]) };
  });
  const duct = group(root, 0, .285, -.55), propeller = group(duct, 0, 0, .03);
  const spray = createBoatSpray(stage, van, []);
  const track = [];
  let loaded = false, thrust = 0, tilt = 0, turning = 0;

  function trailAt(time) {
    for (let i = track.length - 1; i > 0; i--) {
      const before = track[i - 1], after = track[i];
      if (before.time <= time) {
        const k = clamp((time - before.time) / (after.time - before.time || 1), 0, 1);
        return { x: lerp(before.x, after.x, k), z: lerp(before.z, after.z, k), yaw: lerp(before.yaw, after.yaw, k), speed: lerp(before.speed, after.speed, k) };
      }
    }
    return track[0];
  }
  return {
    load() {
      if (loaded) return;
      loaded = true;
      loadFigure('press-van-jet.glb').then(joints => {
        for (const { wing, tip, engine, fan, booster } of sides)
          for (const [part, name] of [[wing, 'wing'], [tip, 'tip'], [engine, 'engine'], [fan, 'fan'], [booster, 'booster']]) wearFigure(part, joints.get(name));
        wearFigure(duct, joints.get('duct'));
        wearFigure(propeller, joints.get('prop'));
      }).catch(error => { loaded = false; console.warn('날개 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
    },
    // water는 차가 물에 떠 있거나 스치듯 날 때 물 높이를 돌려주는 함수, 아니면 null이다.
    update(car, input, water, dt, time, steady, night) {
      const { wings } = car;
      root.visible = wings > .001;
      const { sub = 0 } = car, dry = 1 - smoothstep(sub, 0, .3);
      // 물속에서는 바깥 날개를 접어 짧은 수평타로 쓰고 불꽃을 끈다.
      const slide = smoothstep(wings, 0, .5), open = smoothstep(wings, .45, 1) * (1 - smoothstep(sub, .1, .8)), back = smoothstep(wings, .2, .85);
      const flying = car.mode === 'air', pace = Math.min(1, Math.abs(car.speed) / 8);
      thrust = damp(thrust, wings < .8 ? 0 : Math.max(.22 + .55 * pace, flying ? .5 + .5 * Math.max(0, input.lift) : 0, car.boosting), 7, dt);
      // 제자리에 떠 있거나 오를 때는 엔진이 아래를 본다.
      tilt = damp(tilt, flying ? 1.25 * Math.max(1 - pace, Math.max(0, input.lift) * .55) : 0, 4, dt);
      turning += dt * (6 + 34 * Math.max(thrust, car.boosting));
      const flicker = i => steady ? 1 : .86 + .14 * Math.sin(time * 47 + i * 2.1) * Math.sin(time * 31 + i);
      sides.forEach(({ wing, tip, engine, fan, booster, jet, rocket }, i) => {
        wing.position.x = lerp(-.03, .335, slide);
        wing.rotation.z = steady ? 0 : Math.sin(time * 5 + i) * .012 * thrust;
        tip.rotation.z = Math.PI * (1 - open);
        engine.rotation.x = -tilt * open * dry;
        fan.rotation.z = turning * 1.7;
        booster.position.z = lerp(-.5, -.80, back);
        jet.visible = thrust * dry > .05;
        jet.scale.set(.05, .05, .06 + .5 * thrust * flicker(i));
        rocket.visible = car.boosting > .04;
        rocket.scale.set(.062, .062, .08 + (.45 + .7 * dry) * car.boosting * flicker(i + 2));
      });
      duct.position.z = lerp(-.55, -.90, back);
      propeller.rotation.z = turning;
      if (water && dt > 0) track.push({ x: car.x, z: car.z, yaw: car.yaw, speed: car.speed, time });
      while (track.length > 2 && track[1].time < time - 2.4) track.shift();
      if (!water) track.length = 0;
      spray.update(dt, time, water && track.length ? car : null, age => trailAt(time - age), water, steady, night);
    },
    clear() {
      root.visible = false; track.length = 0; thrust = tilt = 0;
      spray.update(0, 0, null, null, null, true, 0);
    }
  };
}
