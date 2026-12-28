import assert from 'node:assert/strict';
import test from 'node:test';
import { canMerge, createTrip, earth, gapTo, headFor, inSpace, kilometres, moon, onMoon, phaseTime, pound, poundBeat, poundsBy, stepTrip, veil } from '../src/moon-flight.js';

const dt = 1 / 60;
function run(trip, until, input = {}, limit = 200) {
  const seen = [];
  for (let t = 0; t < limit && trip.phase !== until; t += dt) {
    const phase = stepTrip(trip, typeof input === 'function' ? input(trip) : input, dt);
    if (phase) seen.push(phase);
  }
  assert.equal(trip.phase, until);
  return seen;
}

test('손대지 않아도 합체에서 달까지 차례대로 가고, 우주로 나간 뒤 1분 안에 닿는다', () => {
  const trip = createTrip();
  assert.deepEqual(run(trip, 'space'), ['count', 'launch', 'space']);
  const left = trip.time;
  assert.deepEqual(run(trip, 'moon'), ['approach', 'landing', 'moon']);
  assert.ok(trip.time - left < 60, `${trip.time - left}초`);
  assert.ok(trip.visited);
});

test('달에서는 지구로를 눌러야 떠나고, 돌아와 차와 헬기로 나뉜다', () => {
  const trip = createTrip();
  run(trip, 'moon');
  for (let i = 0; i < 600; i++) stepTrip(trip, {}, dt);
  assert.equal(trip.phase, 'moon');
  assert.ok(headFor(trip, 'earth'));
  assert.deepEqual(run(trip, 'done'), ['space', 'reentry', 'touchdown', 'split', 'done']);
});

test('우주에서 마음대로 돌고, 손을 떼면 다시 달을 향한다', () => {
  const trip = createTrip();
  run(trip, 'space');
  for (let i = 0; i < 150; i++) stepTrip(trip, { turn: 1, climb: .5 }, dt);
  assert.ok(Math.abs(trip.ship.yaw) > 1.5, '스틱을 오른쪽으로 밀면 크게 돈다');
  assert.ok(trip.ship.yaw < 0, '오른쪽으로 돈다');
  assert.ok(trip.ship.pitch > .3, '위를 본다');
  run(trip, 'moon');
});

test('계속 한쪽으로만 몰아도 우주 밖으로 사라지지 않는다', () => {
  for (const input of [{ turn: .12 }, { climb: 1 }, { climb: -1, boost: true }, { turn: -.3, climb: .2, boost: true }]) {
    const trip = createTrip();
    run(trip, 'space');
    for (let i = 0; i < 60 * 90 && trip.phase === 'space'; i++) {
      stepTrip(trip, input, dt);
      if (trip.ship) assert.ok(Math.hypot(trip.ship.x, trip.ship.y, trip.ship.z - 180) < 430);
    }
  }
});

test('우주 도중에 지구로 돌아설 수 있고, 지구와 달 속으로 들어가지 않는다', () => {
  const trip = createTrip();
  run(trip, 'space');
  for (let i = 0; i < 60 * 9; i++) stepTrip(trip, { boost: true }, dt);
  assert.ok(headFor(trip, 'earth'));
  let near = Infinity;
  run(trip, 'touchdown', state => { if (state.ship) near = Math.min(near, gapTo(state.ship, earth), gapTo(state.ship, moon)); return {}; });
  assert.ok(near > 2, `${near}`);
  assert.equal(trip.visited, false);
});

test('부스터를 켜면 더 빨리 닿고, 남은 거리는 38만 km에서 줄어든다', () => {
  const time = boost => { const trip = createTrip(); run(trip, 'space'); const from = trip.time; run(trip, 'moon', { boost }); return trip.time - from; };
  assert.ok(time(true) < time(false) * .75);
  const trip = createTrip();
  run(trip, 'space');
  assert.ok(Math.abs(kilometres(trip) - 384000) < 4000, `${kilometres(trip)}`);
  run(trip, 'approach');
  assert.ok(kilometres(trip) < 3000);
});

test('장면을 갈아타는 순간은 화면이 완전히 덮인다', () => {
  for (const steady of [false, true]) {
    const trip = createTrip(steady);
    let last = 0;
    for (let i = 0; i < 60 * 200 && trip.phase !== 'done'; i++) {
      const outside = inSpace(trip.phase), ground = onMoon(trip.phase);
      const phase = stepTrip(trip, {}, dt);
      if (phase && (inSpace(phase) !== outside || onMoon(phase) !== ground) && phase !== 'done') assert.ok(last > .95 && veil(trip) > .9, `${phase} ${last}`);
      last = phase ? 1 : veil(trip);
      if (trip.phase === 'moon') headFor(trip, 'earth');
    }
    assert.equal(trip.phase, 'done');
  }
});

test('움직임을 줄인 기기에서는 합체와 발사가 짧다', () => {
  assert.ok(phaseTime(createTrip(true)) < 2);
  assert.ok(phaseTime(createTrip()) > 7);
});

test('옥토끼 둘이 번갈아 찧는다', () => {
  let both = 0;
  for (let t = 0; t < poundBeat; t += .01) {
    const [a, b] = [pound(t, 0), pound(t, 1)];
    assert.ok(a >= 0 && a <= 1 && b >= 0 && b <= 1);
    if (a < .15 && b < .15) both++;
  }
  assert.ok(both < 20, '공이 둘이 한꺼번에 절구에 들어 있는 때는 잠깐이다');
  assert.equal(poundsBy(poundBeat * 10) - poundsBy(0), 20);
  // 세는 순간은 공이가 절구 바닥에 닿은 때다
  for (let t = .01, was = poundsBy(0); t < poundBeat * 3; t += .01) {
    const now = poundsBy(t);
    if (now !== was) assert.ok(Math.min(pound(t, 0), pound(t, 1)) < .1, `${t}`);
    was = now;
  }
});

test('차와 헬기가 나란히 서 있을 때만 합체한다', () => {
  const car = { x: 0, y: 5, z: 0, mode: 'land', speed: 0 }, heli = { x: 5, y: 5, z: 0, mode: 'land' };
  assert.ok(canMerge(car, heli));
  assert.ok(!canMerge(null, heli));
  assert.ok(!canMerge({ ...car, mode: 'air' }, heli));
  assert.ok(!canMerge(car, { ...heli, mode: 'air' }));
  assert.ok(!canMerge({ ...car, speed: 5 }, heli));
  assert.ok(!canMerge(car, { ...heli, x: 20 }));
  assert.ok(!canMerge(car, { ...heli, y: 9 }), '층이 다르면 안 된다');
});
