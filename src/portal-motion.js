// 붉은 고리의 마법 포탈: 주문을 외우면 열리고, 걸어 들어가면 국회 앞에 열린 포탈에서 걸어 나온다.
// 화면과 떼어 두어 따로 시험한다. 자리는 { x, z, yaw }이고 yaw는 앞면이 보는 쪽이다.
import { deckAt, redRing, skyAt, toPlan, toStage } from './sky-plan.js?v=sortie';

export const spellTimes = { open: 1.8, wait: 25, enter: .6, arrive: 1.25, out: 1.15, linger: 1.3, close: .8 };
const clamp = value => Math.min(1, Math.max(0, value));
const [gateX, gateZ] = toStage(redRing.u, redRing.w);
export const gate = { x: gateX, z: gateZ, yaw: skyAt.yaw };
// 고리 앞 돌단이나 디딤돌 끝에 서 있는가
export function byRing({ x, y, z }) {
  const [u, w] = toPlan(x, z);
  return Math.abs(y - skyAt.y) < 1 && deckAt(u, w) > 0 && Math.hypot(u - redRing.u, w - redRing.w) < 2.7;
}
// 포탈 면에서 앞으로 along, 옆으로 across
const measure = (at, { x, z }) => {
  const dx = x - at.x, dz = z - at.z, cos = Math.cos(at.yaw), sin = Math.sin(at.yaw);
  return { along: dx * sin + dz * cos, across: dx * cos - dz * sin };
};
const place = (person, at, along, across) => {
  const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw);
  person.x = at.x + along * sin + across * cos; person.z = at.z + along * cos - across * sin;
};

// phase: idle · open(열리는 중이거나 열려 있음) · enter · arrive(국회 앞에 열리는 중) · out · close
// near와 far는 고리와 국회 앞 포탈이 열린 정도(0~1)다.
export function createSpell(exit) {
  const spell = {
    exit, phase: 'idle', at: 0, near: 0, far: 0, jumped: false, from: null,
    ready: person => spell.phase === 'idle' && spell.far === 0 && byRing(person),
    get moving() { return ['enter', 'arrive', 'out'].includes(spell.phase); },
    // 국회 앞 포탈이 열리는 동안에는 사람이 아직 그 너머에 있다
    hides: person => spell.phase === 'arrive' || spell.phase === 'out' && measure(exit, person).along < -.12,
    cast(person) {
      if (!spell.ready(person)) return false;
      spell.phase = 'open'; spell.at = 0;
      return true;
    },
    reset() { Object.assign(spell, { phase: 'idle', at: 0, near: 0, far: 0, jumped: false, from: null }); },
    // 사람을 포탈이 데려가는 동안 true. jumped는 국회로 막 옮겨 간 그 한 번만 true다.
    step(person, dt, { afoot = true, heightAt }) {
      spell.jumped = false;
      spell.at += dt;
      const { phase } = spell, go = next => { spell.phase = next; spell.at = 0; };
      const stride = (at, from, to, across, share) => {
        const { x, z } = person;
        place(person, at, from + (to - from) * share, across);
        person.speed = dt > 0 ? Math.hypot(person.x - x, person.z - z) / dt : 0;
        person.step += person.speed * dt;
        person.vx = person.vz = 0; person.lift = person.rising = 0;
        person.y += (heightAt(person.x, person.z) - person.y) * (1 - Math.exp(-18 * dt));
      };
      if (phase === 'open') {
        spell.near = clamp(spell.near + dt / spellTimes.open);
        const { along, across } = measure(gate, person);
        if (afoot && spell.near >= 1 && Math.abs(along) < .34 && Math.abs(across) < .8 && Math.abs(person.y - skyAt.y - .4) < .5) {
          const way = along > 0 ? -1 : 1;
          spell.from = { along, across, way };
          person.yaw = gate.yaw + (way < 0 ? Math.PI : 0);
          go('enter');
        } else if (spell.at > spellTimes.wait) go('close');
      } else if (phase === 'enter') {
        const { along, across, way } = spell.from, share = clamp(spell.at / spellTimes.enter);
        stride(gate, along, way * .5, across * (1 - share), share);
        if (share >= 1) {
          place(person, exit, -.5, 0);
          Object.assign(person, { yaw: exit.yaw, speed: 0 });
          spell.near = 0; spell.jumped = true;
          go('arrive');
        }
      } else if (phase === 'arrive') {
        person.y = heightAt(person.x, person.z);
        spell.far = clamp(spell.at / spellTimes.arrive);
        if (spell.far >= 1) go('out');
      } else if (phase === 'out') {
        const share = clamp(spell.at / spellTimes.out);
        stride(exit, -.5, 1.15, 0, share);
        if (share >= 1) go('close');
      } else if (phase === 'close') {
        spell.near = clamp(spell.near - dt / spellTimes.close);
        if (spell.at > spellTimes.linger) spell.far = clamp(spell.far - dt / spellTimes.close);
        if (spell.near === 0 && spell.far === 0) go('idle');
      }
      return spell.moving || phase === 'out';
    }
  };
  return spell;
}
