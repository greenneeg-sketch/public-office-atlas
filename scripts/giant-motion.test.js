import assert from 'node:assert/strict';
import test from 'node:test';
import { createGiant, giants, jump, moveGiant, onGround, takeOff, trace } from '../src/giant-motion.js';

// z < 20은 뭍, 그 너머는 바다. 물 위에서는 -1.85에 떠 있다
const coast = (wall = () => false, roof = () => -Infinity) => ({ wall, sea: (x, z) => z > 20, ground: (x, z, y) => Math.max(z > 20 ? -1.85 : 0, y > roof(x, z) - .5 ? roof(x, z) : -Infinity) });
const go = (giant, world, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { moveGiant(giant, world, input, 1 / 60); each?.(giant); } return giant; };

test('걸어서 바다로 들어가 헤엄쳐 멀리 간다', () => {
  for (const kind of ['kaiju', 'robot']) {
    const giant = go(createGiant(kind, 0, 0), coast(), 14, { z: 1 });
    assert.ok(giant.z > 40 && giant.afloat && Math.abs(giant.y + 1.85) < .02 && !giant.flying, kind);
  }
});

test('날아오르면 날개를 펴고 저절로 떠올라 머물고, 하강을 누르고 있으면 내려앉아 접는다', () => {
  const giant = createGiant('kaiju', 0, 0);
  takeOff(giant); go(giant, coast(), 3, {});
  assert.ok(giant.flying && giant.wings > .95 && giant.y > 3 && giant.y < 5);
  const high = giant.y;
  go(giant, coast(), 1, { lift: 1 });
  assert.ok(giant.y > high + 4);
  let landed = 0;
  go(giant, coast(), 6, { lift: -1 }, ({ landed: now }) => { landed += Number(now); });
  assert.ok(!giant.flying && giant.y === 0 && landed === 1 && giant.wings < .05 && onGround(giant));
});

test('날면 걷는 것보다 빠르고 부스터는 더 빠르며, 하늘에도 끝이 있다', () => {
  const calm = createGiant('robot', 0, 0), fast = createGiant('robot', 0, 0);
  takeOff(calm); takeOff(fast);
  go(calm, coast(), 4, { z: 1 }); go(fast, coast(), 4, { z: 1, boost: true, lift: 1 });
  assert.ok(calm.speed > giants.robot.walk * 2 && fast.speed > calm.speed * 1.8);
  go(fast, coast(), 6, { lift: 1 });
  assert.equal(fast.y, giants.robot.ceiling);
});

test('걸을 때는 벽에 막히고, 날 때는 저절로 떠올라 건물을 넘는다', () => {
  const block = (x, z, low) => z > 8 && z < 12 && low < 6, world = coast(block, (x, z) => z > 8 && z < 12 ? 6 : -Infinity);
  assert.ok(go(createGiant('kaiju', 0, 0), world, 5, { z: 1 }).z < 8);
  const flyer = createGiant('kaiju', 0, 0);
  takeOff(flyer); go(flyer, world, 6, { z: 1 });
  assert.ok(flyer.z > 14 && flyer.y > 4);
});

test('괴수는 땅에서만 뛰어오른다', () => {
  const giant = createGiant('kaiju', 0, 0);
  assert.ok(jump(giant)); go(giant, coast(), .2, {});
  assert.ok(giant.y > .8 && !jump(giant));
  go(giant, coast(), 2, {});
  assert.equal(giant.y, 0);
});

test('바다 끝을 넘어가지 않는다', () => {
  const giant = createGiant('robot', 0, 0);
  takeOff(giant); go(giant, coast(), 30, { z: 1, boost: true });
  assert.ok(Math.hypot(giant.x, giant.z + 110) < 235.1);
});

test('광선은 처음 닿는 데서 멈춘다', () => {
  const spot = trace({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: 1 }, (x, y, z) => z > 9);
  assert.ok(spot.hit && spot.z > 9 && spot.z < 9.2);
  assert.equal(trace({ x: 0, y: 2, z: 0 }, { x: 0, y: 1, z: 0 }, () => false).hit, false);
});

test('광선이 터지면 둘레 물건이 바깥으로 날아가고 먼 것은 그대로다', async () => {
  const { burst, touches } = await import('../src/knock-about.js');
  const thing = (x, more) => ({ x, y: .3, z: 0, q: [0, 0, 0, 1], half: [.1, .3, .1], reach: .1, mass: 1, ...more });
  const near = thing(.6), other = thing(-.6), far = thing(4), post = thing(.3, { rooted: true });
  const events = burst({ x: 0, y: .1, z: 0 }, [near, other, far, post], 1.1, 7, () => .5);
  assert.equal(events.length, 3);
  assert.ok(near.vx > 0 && other.vx < 0 && near.vy > 0 && !far.moved && post.broken);
  assert.ok(touches([near], .6, .3, 0) && !touches([near], .6, 2, 0) && !touches([post], .3, .3, 0));
});
