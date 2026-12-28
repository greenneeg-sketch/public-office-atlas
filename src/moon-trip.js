import * as THREE from 'three';
import { bodyOf, climbAt, createTrip, headFor, heading, inSpace, kilometres, onMoon, phaseTime, poundsBy, progress, sinkAt, stepTrip, veil } from './moon-flight.js?v=moon';
import { createMoonShip, whole } from './moon-ship.js?v=moon';
import { createSpace, mortar } from './moon-land.js?v=moon';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const middle = 2.4, sway = mortar.clone().multiplyScalar(.70);
const homeYaw = Math.atan2(mortar.x, mortar.z) - .34;     // 달에서 토끼 너머로 우주선이 보이는 쪽
export const distanceText = km => km >= 10000 ? `${Math.round(km / 10000)}만 km` : `${km.toLocaleString('ko-KR')} km`;

// 취재차량과 헬기의 합체에서 달 착륙, 귀환까지. 순서와 비행 계산은 moon-flight.js, 우주선은 moon-ship.js, 우주와 달은 moon-land.js가 맡는다.
export function createMoonTrip({ renderer, stage, van, copter, coarse, view, controls, orbit, floorAt, page }) {
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 2000), events = [];
  let ship = null, space = null, trip = null, puffAt = 0, shakes = 0, looked = 0, wasYaw = 0, wasPitch = 0, camYaw = 0, camPitch = 0, zoom = 1, launchYaw = 0, frames = 0, warm = false;
  const target = new THREE.Vector3(), ahead = new THREE.Vector3(), spot = new THREE.Vector3(), way = new THREE.Spherical();
  const say = (name, power = 1) => events.push({ name, power });

  function load() {
    if (!ship) { ship = createMoonShip(stage); space = createSpace({ coarse }); }
    ship.load(); space.load();
    if (!warm && ship.ready && space.ready) {           // 우주로 넘어갈 때 멈칫하지 않게 미리 준비한다
      warm = true;
      renderer.compile(space.space, camera); renderer.compile(space.land, camera);
    }
  }
  // 우주선을 지금 단계에 맞는 장면으로 옮긴다
  function settle(phase) {
    const { root, site } = ship;
    if (phase === 'space') { space.space.add(root); camYaw = trip.ship.yaw; camPitch = trip.ship.pitch; }
    else if (phase === 'landing') { space.land.add(root); root.quaternion.identity(); root.rotation.y = homeYaw - Math.PI / 2 + .5; zoom = 1; }
    else if (phase === 'touchdown') { site.add(root); root.quaternion.identity(); orbit.yaw = launchYaw; }
    if (['space', 'landing'].includes(phase)) orbit.yaw = 0;
    if (['space', 'landing', 'touchdown'].includes(phase)) orbit.pitch = 0;
    wasYaw = orbit.yaw; wasPitch = orbit.pitch;
    if (phase === 'launch') { launchYaw = orbit.yaw; say('ignite', 1.2); say('burst', .8); }
    if (phase === 'landing') { space.dust.clear(); say('jet'); }
    if (phase === 'moon') say('land', .8);
    if (phase === 'takeoff') say('ignite');
    if (phase === 'split') say('land', .8);
    if (phase === 'reentry') say('warp', .7);
  }
  function smoke(dt, height, power, puffs, lunar) {
    puffAt -= dt;
    if (trip.steady || power < .1 || height > (lunar ? 9 : 16) || puffAt > 0) return;
    puffAt = coarse ? .055 : .032;
    const { x, y, z } = lunar ? { x: 0, y: 0, z: 0 } : ship.site.position, near = 1 - height / (lunar ? 9 : 16);
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2, fast = (lunar ? 4.5 : 3.2) * (.5 + Math.random()) * near;
      if (lunar) puffs.add(x + Math.sin(a) * .7, .1, z + Math.cos(a) * .7, Math.sin(a) * fast, .5 + Math.random() * 1.1, Math.cos(a) * fast, .05 + Math.random() * .10, 1.8 + Math.random());
      else puffs.add(x + Math.sin(a) * .9, y + .25, z + Math.cos(a) * .9, Math.sin(a) * fast, .25 + Math.random() * .7, Math.cos(a) * fast, .45 + Math.random() * .65, 2.2 + Math.random() * 1.6);
    }
  }
  function countdown() {
    const text = trip.phase === 'count' ? String(3 - Math.min(2, Math.floor(trip.at))) : trip.phase === 'launch' && trip.at < 1.2 ? '발사!' : '';
    if (page.count.textContent === text) return;
    page.count.textContent = text;
    page.count.classList.remove('pop'); void page.count.offsetWidth; page.count.classList.toggle('pop', Boolean(text));
    if (trip.phase === 'count') say('sonar', 1.6);
  }

  // ---- 카메라
  function lookBack(dt) {                                // 손을 떼면 시점이 뒤로 돌아온다
    if (Math.abs(orbit.yaw - wasYaw) + Math.abs(orbit.pitch - wasPitch) > 1e-5) looked = 0; else looked += dt;
    if (looked > 1.3) { orbit.yaw = Math.atan2(Math.sin(orbit.yaw), Math.cos(orbit.yaw)) * Math.exp(-2.2 * dt); orbit.pitch *= Math.exp(-2.2 * dt); }
    orbit.pitch = clamp(orbit.pitch, -1.2, 1.2);
    wasYaw = orbit.yaw; wasPitch = orbit.pitch;
  }
  function onStage(dt) {                                 // 지도 위: 합체, 발사, 귀환
    const k = progress(trip), { phase } = trip, high = ship.root.position.y - middle;
    let polar = 1.32, distance = 9, rise = 2.5;
    if (phase === 'merge' || phase === 'split') { distance = lerp(phase === 'merge' ? 6.8 : 9, 9, smoothstep(k, 0, .4)); if (!trip.steady) orbit.yaw += dt * .20 * Math.sin(Math.PI * k); rise = lerp(1.2, 2.5, phase === 'merge' ? smoothstep(k, 0, .4) : 1 - smoothstep(k, .6, 1)); }
    // 처음에는 밑에서 올려다보고, 떠오르면 작아지는 섬을 내려다본다
    if (phase === 'launch') { polar = lerp(lerp(1.30, 1.50, smoothstep(k, 0, .25)), .82, smoothstep(k, .35, .85)); distance = lerp(9, 13.5, smoothstep(k, .1, .7)); }
    if (phase === 'touchdown') { polar = lerp(.82, 1.30, smoothstep(k, .25, .85)); distance = lerp(13.5, 9, smoothstep(k, .3, 1)); }
    way.set(distance * (view.aspect < .75 ? 1.18 : 1), clamp(polar + orbit.pitch, .25, 1.56), orbit.yaw);
    target.copy(ship.site.position); target.y += high + rise;
    const shake = trip.steady ? 0 : shakes * .05;
    controls.target.copy(target).add(page.voyage());
    view.position.setFromSpherical(way).add(target);
    view.position.y = Math.max(view.position.y, floorAt(view.position.x, view.position.z) + .35);
    view.position.add(page.voyage());
    if (shake) view.position.add(spot.set(Math.sin(trip.time * 47), Math.sin(trip.time * 53 + 1), Math.sin(trip.time * 41 + 2)).multiplyScalar(shake));
  }
  function inVoid(dt) {
    const { ship: at } = trip, out = trip.goal === 'moon' && trip.flown < 6 && !trip.steady ? 1 - smoothstep(trip.flown, 3.4, 5.6) : 0;
    lookBack(dt);
    camYaw += Math.atan2(Math.sin(at.yaw - camYaw), Math.cos(at.yaw - camYaw)) * (1 - Math.exp(-3.2 * dt));
    camPitch = damp(camPitch, at.pitch, 3.2, dt);
    // 막 나왔을 때는 앞에서 돌아보며 멀어지는 지구와 섬을 보여 주고, 뒤로 돌아가 달을 향한다
    const yaw = camYaw + out * 2.62 + orbit.yaw, pitch = clamp(lerp(camPitch - .16, -.12, out) + orbit.pitch, -1.45, 1.45), distance = lerp(13 + 4 * at.boosting, 14, out) * (camera.aspect < .75 ? 1.12 : 1);
    const face = heading({ yaw, pitch });
    ahead.set(face.x, face.y, face.z);
    target.set(at.x, at.y, at.z);
    // 우주선을 왼쪽에 두어 달이 가려지지 않게 한다
    const aside = (camera.aspect < .75 ? 1.1 : 3.6) * (1 - out);
    camera.position.copy(target).addScaledVector(ahead, -distance);
    camera.position.x -= Math.cos(yaw) * aside; camera.position.z += Math.sin(yaw) * aside;
    camera.up.set(0, 1, 0);
    camera.lookAt(target.addScaledVector(ahead, 8).add(spot.set(-Math.cos(yaw) * aside, (camera.aspect < .75 ? 3.6 : 1.8) * (1 - out), Math.sin(yaw) * aside)));
    if (trip.phase === 'reentry' && !trip.steady) camera.position.add(spot.set(Math.sin(trip.time * 47), Math.sin(trip.time * 53), 0).multiplyScalar(.06 * progress(trip)));
  }
  function atMoon(climb, dt) {
    const k = progress(trip), high = ship.root.position.y - middle, { phase } = trip;
    zoom = clamp(zoom * Math.exp(-climb * dt * 1.1), .36, 1.6);
    orbit.pitch = clamp(orbit.pitch, -1.1, .09);
    const settled = phase === 'landing' ? smoothstep(k, .55, 1) : phase === 'takeoff' ? 1 - smoothstep(k, .1, .6) : 1;
    const close = clamp((1 - zoom) / .62, 0, 1);         // 다가가면 토끼들을 가운데 둔다
    target.set(lerp(0, lerp(sway.x, mortar.x, close), settled), lerp(high + 1.6, lerp(2.05, .92, close), settled), lerp(0, lerp(sway.z, mortar.z, close), settled));
    way.set(lerp(11, 8.6, settled) * zoom * (camera.aspect < .75 ? 1.15 : 1), clamp(1.46 + orbit.pitch, .3, 1.55), homeYaw + orbit.yaw);
    camera.position.setFromSpherical(way).add(target);
    if (phase !== 'moon') camera.position.y = lerp(camera.position.y, 1.5 + high * .35, 1 - settled);
    camera.position.y = Math.max(camera.position.y, .5);
    camera.lookAt(target);
  }
  function pointOut(width, height) {                     // 갈 곳을 가리키는 표시. 화면 밖이면 가장자리에 붙는다
    const shown = trip?.phase === 'space' && trip.flown > (trip.goal === 'moon' ? 4.6 : 1);
    if (page.mark.hidden === shown) page.mark.hidden = !shown;
    if (!shown) return;
    const body = bodyOf(trip.goal);
    spot.set(body.x, body.y + (trip.goal === 'moon' ? body.r + 1.5 : 0), body.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = spot.z > 0;
    spot.applyMatrix4(camera.projectionMatrix);
    if (behind) { spot.x *= -1; spot.y *= -1; }
    const over = Math.max(Math.abs(spot.x) / .86, Math.abs(spot.y) / .62);
    if (behind || over > 1) spot.multiplyScalar(1 / (over || 1));
    page.mark.style.transform = `translate(${((spot.x * .5 + .5) * width).toFixed(1)}px, ${((-spot.y * .5 + .5) * height).toFixed(1)}px) translate(-50%, -100%)`;
    const text = `${trip.goal === 'moon' ? '달' : '지구'} ${distanceText(kilometres(trip))}`;
    if (page.mark.textContent !== text) page.mark.textContent = text;
  }

  function finish() {
    if (!trip) return;
    trip = null;
    ship.finish(); space.dust.clear();
    copter.away = false;
    page.veil.style.opacity = 0; page.count.textContent = ''; page.mark.hidden = true;
  }
  return {
    camera, events, load, cancel: finish,
    get active() { return trip !== null; },
    get phase() { return trip?.phase ?? null; },
    get goal() { return trip?.goal ?? null; },
    get ready() { return Boolean(ship?.ready && space?.ready); },
    // 지도 대신 우주나 달을 그릴 때인가
    get away() { return trip !== null && inSpace(trip.phase); },
    get ship() { return trip?.ship ?? null; },
    get rumble() { return trip ? ship.lit * (this.away ? .45 : 1) : 0; },
    get model() { return ship; },
    get world() { return space; },
    begin(person, steady) {
      if (trip || !this.ready) return false;
      trip = createTrip(steady);
      ship.begin(van, copter.root, person);
      copter.away = true;
      shakes = 0;
      ship.assemble(0, 0);
      say('hangar', .8);
      return true;
    },
    head(goal) { const turned = trip !== null && headFor(trip, goal); if (turned) { if (trip.phase === 'takeoff') settle('takeoff'); else say('tap'); } return turned; },
    // input: { turn, climb, boost }. 끝나면 true를 돌려준다.
    update(dt, time, input) {
      const pounds = poundsBy(trip.time), changed = stepTrip(trip, input, dt), { phase } = trip;
      if (phase === 'done') { finish(); return true; }
      if (changed) settle(changed);
      const k = progress(trip), { root } = ship;
      let power = 0, vacuum = 0, legs = 1;
      if (phase === 'merge') for (const name of ship.assemble(k * whole, dt)) say(name === 'nose' ? 'clash' : 'clank', name === 'fin' ? .5 : .85);
      if (phase === 'split') for (const name of ship.assemble((1 - k) * whole, dt)) say('clank', name === 'fin' ? .35 : .6);
      if (phase === 'count') { ship.assemble(whole, dt); power = smoothstep(k, .7, 1) * .35; }
      if (phase === 'launch') { ship.assemble(whole, dt); const high = climbAt(k); root.position.set(0, middle + .06 + high, 0); root.rotation.y = high * .012; power = lerp(.6, 1, smoothstep(k, 0, .15)); legs = 1 - smoothstep(k, .25, .5); }
      if (phase === 'touchdown') { root.position.set(0, middle + .06 + sinkAt(k, 62), 0); power = k < .97 ? lerp(.9, .45, k) : 0; legs = smoothstep(k, .15, .5); }
      if (phase === 'space' || phase === 'approach' || phase === 'reentry') {
        const { ship: at } = trip, face = heading(at);
        root.position.set(at.x, at.y, at.z); ship.head(root.quaternion, face, at.roll);
        power = lerp(.30, 1, at.boosting); vacuum = 1; legs = 0;
        ahead.set(face.x, face.y, face.z);
      }
      if (phase === 'landing') { root.position.set(0, middle + sinkAt(k, 30), 0); power = k < .96 ? lerp(.8, .35, k) : 0; vacuum = .85; legs = smoothstep(k, .05, .4); }
      if (phase === 'moon') root.position.set(0, middle, 0);
      if (phase === 'takeoff') { root.position.set(0, middle + climbAt(k) * .55, 0); power = lerp(.6, 1, k); vacuum = .85; legs = 1 - smoothstep(k, .3, .6); }
      ship.burn(power, vacuum, trip.time, legs, trip.steady);
      ship.pad.visible = !this.away;
      shakes = damp(shakes, ['launch', 'touchdown'].includes(phase) ? power * (1 - smoothstep(root.position.y, 6, 40)) : 0, 6, dt);
      const height = root.position.y - middle;
      if (phase === 'count' || phase === 'launch' || phase === 'touchdown') smoke(dt, height, power, ship.smoke, false);
      if (onMoon(phase)) {
        smoke(dt, height, power, space.dust, true);
        space.dust.update(dt, 0);
        const cheer = phase === 'landing' ? 1 - smoothstep(k, .92, 1) : phase === 'takeoff' ? smoothstep(k, 0, .12) : 0;
        if (phase === 'moon' && !trip.steady && poundsBy(trip.time) !== pounds) say('pound', .9);
        atMoon(input.climb, dt);
        space.live(camera, trip.time, cheer, trip.steady);
      } else if (this.away) {
        inVoid(dt);
        const face = heading(trip.ship);
        space.drift(camera, face, trip.ship.speed, trip.time, trip.steady);
      } else onStage(dt);
      ship.smoke.update(dt); ship.sparks.update(dt);
      page.veil.style.opacity = veil(trip).toFixed(3);
      countdown();
      return false;
    },
    render(width, height) {
      if (camera.aspect !== view.aspect || camera.fov !== view.fov) { camera.aspect = view.aspect; camera.fov = view.fov; camera.updateProjectionMatrix(); }
      const lunar = onMoon(trip.phase);
      if (lunar && frames++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
      renderer.render(lunar ? space.land : space.space, camera);
      pointOut(width, height);
    }
  };
}
