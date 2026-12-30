import { grips, hanging, makeArm, wheelHand } from './crew-pose.js?v=rides';
import { kinds } from './ride-plan.js';

// 탈것에 앉거나 선 자세. 손은 손잡이에, 발은 페달과 발판에 놓이도록 관절을 거꾸로 푼다. 화면과 떼어 두어 따로 시험한다.
// 다리 길이는 press-figure.js가 늘여 보여 주는 몸과 같다(엉덩이 .435, 무릎 .2316, 발목 .054). 팔 계산은 어깨가 .05 낮은 crew-pose.js의 몸을 쓴다.
export const body = { hip: .435, thigh: .2034, shin: .1776, ankle: .054, lift: .05 };
const lerp = (a, b, t) => a + (b - a) * t;
const mixArm = (a, b, t) => Object.fromEntries(['at', 'fingers', 'palm', 'pole'].map(key => [key, a[key].map((v, i) => lerp(v, b[key][i], t))]));

// 엉덩이에서 발목까지(위 y, 앞 z)를 두 마디로 잇는 각도. 무릎은 늘 앞으로 굽는다.
export function bendLeg(y, z) {
  const { thigh: a, shin: b } = body, far = Math.min(a + b - .0008, Math.max(.06, Math.hypot(y, z))), toward = Math.atan2(-z, -y);
  const up = Math.acos((a * a + far * far - b * b) / (2 * a * far)), low = Math.acos((b * b + far * far - a * a) / (2 * b * far));
  return { hip: toward - up, knee: up + low };
}
// 핸들을 꺾으면 손잡이도 기운 축을 따라 함께 돈다
export function turnGrip({ bar, grip: [x, y, z] }, side, steer) {
  const { at, tilt } = bar, axis = [0, Math.cos(tilt), -Math.sin(tilt)], p = [side * x - at[0], y - at[1], z - at[2]], c = Math.cos(steer), s = Math.sin(steer);
  const dot = p[1] * axis[1] + p[2] * axis[2], cross = [axis[1] * p[2] - axis[2] * p[1], axis[2] * p[0], -axis[1] * p[0]];
  return p.map((v, i) => v * c + cross[i] * s + axis[i] * dot * (1 - c) + at[i]);
}
export const pedalAt = ({ crank: { at, arm } }, side, turned) => [at[1] + side * arm * Math.cos(turned), at[2] + side * arm * Math.sin(turned)];

// seated 0은 옆에 선 자세, 1은 다 앉은 자세. root는 사람의 발밑이 놓일 자리(탈것 기준), lean은 몸이 앞으로 숙은 각도다.
export function riderPose(kind, { steer = 0, turned = 0, seated = 1, still = 0, rush = 0, scale = .957, time = 0 } = {}) {
  const spec = kinds[kind], lean = spec.lean + (spec.wheel ? 0 : .10 * rush), cos = Math.cos(lean), sin = Math.sin(lean), [hipX, hipY, hipZ] = spec.hip;
  const sway = spec.feet && !spec.wheel && kind === 'kick' ? .004 * Math.sin(time * 2) : 0;
  const root = [hipX, hipY + sway - (spec.crank ? .035 * still : 0) - body.hip * scale * cos, hipZ - body.hip * scale * sin];
  const own = ([x, y, z]) => { const dy = y - root[1], dz = z - root[2]; return [(x - root[0]) / scale, (dy * cos + dz * sin) / scale, (dz * cos - dy * sin) / scale]; };
  const arms = [-1, 1].map(side => {
    const free = hanging(side, 0, .22);
    if (spec.wheel) {
      const hold = wheelHand(side, steer, { ...spec.wheel, at: own(spec.wheel.at), radius: spec.wheel.radius / scale });
      hold.at = [hold.at[0], hold.at[1] - body.lift, hold.at[2]];
      return makeArm(side, mixArm(free, hold, seated), grips.grip);
    }
    const [x, y, z] = own(turnGrip(spec, side, -steer));
    return makeArm(side, mixArm(free, { at: [x, y - body.lift, z], fingers: [-side * .05, -.30, 1], palm: [0, -1, -.25], pole: [side * .75, -.75, -.35] }, seated), grips.grip);
  });
  const legs = [-1, 1].map((side, i) => {
    let foot;
    if (spec.crank) { const [y, z] = pedalAt(spec, side, turned); foot = [y + .006, z - .028]; } else foot = spec.feet[i];
    // 멈춰 서면 두 바퀴는 왼발로 땅을 딛는다
    if (spec.tips && kind !== 'kick' && side > 0 && still > 0) foot = [lerp(foot[0], .012, still), lerp(foot[1], hipZ + .055, still)];
    const [, y, z] = own([0, foot[0] + body.ankle * scale, foot[1]]), to = bendLeg(y - body.hip, z);
    return { hip: lerp(0, to.hip, seated), knee: lerp(.05, to.knee, seated) };
  });
  return { root, lean, shape: { arms, legs, gear: null } };
}
