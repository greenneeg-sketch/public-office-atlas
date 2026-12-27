import test from 'node:test';
import assert from 'node:assert/strict';
import { byRing, createSpell, gate, spellTimes } from '../src/portal-motion.js';
import { addSky, deckAt, floorAt, landingAt, plaza, pond, redRing, shut, skyAt, toPlan, toStage } from '../src/sky-plan.js';
import { createWalker, personHits, walk } from '../src/street-motion.js';

const world = () => {
  const ground = { heightAt: () => .33, blocked: () => false }, van = { surface: () => ({ ground: 0, water: -1 }), hits: () => false }, body = { y: skyAt.y, cabin: 0, gate: 0, doors: [] };
  addSky(ground, van, body);
  return { ground, body };
};
const exit = { x: -9, z: 8, yaw: .35 };
// 하늘섬 안쪽 좌표의 점들을 차례로 걸어간다
function stroll(person, { ground, body }, points, spell) {
  for (const [u, w] of points) for (let i = 0; i < 900; i++) {
    const [x, z] = toStage(u, w), dx = x - person.x, dz = z - person.z, far = Math.hypot(dx, dz);
    if (spell?.step(person, 1 / 60, { heightAt: ground.heightAt })) return true;
    if (far < .06) break;
    body.y = person.y;
    walk(person, ground, { x: dx / far, z: dz / far }, 1 / 60);
  }
}
const visitor = () => { const [x, z] = toStage(plaza.u, plaza.w), person = createWalker(x, z); person.y = skyAt.y; return person; };
const toRing = [[-6.5, 19], [-10, 19.4], [-10, 17]];

test('광장에서 디딤돌을 밟고 붉은 고리까지 걸어가고, 연못에는 들어가지 못한다', () => {
  const here = world(), person = visitor();
  assert.ok(!byRing(person));
  stroll(person, here, toRing);
  const [u, w] = toPlan(person.x, person.z);
  assert.ok(Math.hypot(u + 10, w - 17) < .1, `${u} ${w}`);
  assert.ok(byRing(person));
  stroll(person, here, [[-10, 14.95]]);                         // 고리 안을 지나 뒤쪽 돌단까지
  assert.ok(Math.abs(toPlan(person.x, person.z)[1] - 14.95) < .1);
  assert.ok(shut(pond.u + 2.2, 0, pond.w + 1) && shut(pond.u, 0, pond.w - 2));
  assert.ok(floorAt(redRing.u, 0, 17.5) > 0 && deckAt(-6, 15.8) === 0 && landingAt(-10, .3, 16.4) === .3);
});

test('주문을 외우면 포탈이 열리고, 들어가면 국회 앞으로 나온 뒤 닫힌다', () => {
  const here = world(), person = visitor(), spell = createSpell(exit), dt = 1 / 60;
  assert.equal(spell.cast(person), false);
  stroll(person, here, toRing);
  assert.ok(spell.cast(person) && !spell.cast(person));
  const step = () => { here.body.y = person.y; return spell.step(person, dt, { heightAt: here.ground.heightAt }); };
  for (let t = 0; t < spellTimes.open + .1; t += dt) assert.equal(step(), false);
  assert.equal(spell.near, 1);
  assert.ok(stroll(person, here, [[-10, 14.95]], spell));
  let jumps = 0, hidden = 0;
  for (let i = 0; i < 400 && step(); i++) { jumps += spell.jumped; hidden += spell.hides(person); }
  assert.equal(jumps, 1);
  assert.ok(hidden * dt > spellTimes.arrive * .9);
  const ahead = (person.x - exit.x) * Math.sin(exit.yaw) + (person.z - exit.z) * Math.cos(exit.yaw);
  assert.ok(ahead > 1 && ahead < 1.3 && Math.abs(person.yaw - exit.yaw) < .01 && Math.abs(person.y - .33) < .01);
  assert.ok(!spell.hides(person) && spell.far === 1);
  for (let i = 0; i < 200; i++) step();
  assert.ok(spell.phase === 'idle' && spell.far === 0 && spell.near === 0);
});

test('열어 두고 들어가지 않으면 저절로 닫히고, 다시 외울 수 있다', () => {
  const here = world(), person = visitor(), spell = createSpell(exit);
  stroll(person, here, toRing);
  spell.cast(person);
  for (let t = 0; t < spellTimes.wait + spellTimes.close + .2; t += .05) spell.step(person, .05, { heightAt: here.ground.heightAt });
  assert.ok(spell.phase === 'idle' && spell.ready(person));
  spell.cast(person); spell.reset();
  assert.equal(spell.near, 0);
});

test('고리의 앞뒤는 포탈 면과 나란하고 가운데가 비어 있다', () => {
  assert.equal(gate.yaw, skyAt.yaw);
  const { ground, body } = world(); body.y = skyAt.y + .46;
  assert.equal(personHits(ground, gate.x, gate.z), 0);
});
