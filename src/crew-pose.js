// 기자단의 자세. 물건을 쥔 손의 자리를 먼저 정하고 어깨와 팔꿈치를 거기에 맞춘다.
// 좌표는 그 사람 기준이다: x+가 왼쪽, y+가 위, z+가 앞. 관절 자리는 scripts/blender/press.py와 같다.
export const joints = { shoulder: [.122, .648], elbow: .518, wrist: .398, hip: [.048, .385], knee: .205, ankle: .048, head: .824 };
// 손목에서 본 자리: [손바닥이 향하는 쪽, 손가락 쪽, 엄지 쪽]
export const grips = { grip: [.016, .034, 0], cup: [.014, .036, 0], hold: [.0135, .045, 0], pen: [.037, .0686, .021], open: [0, 0, 0] };

const upperArm = joints.shoulder[1] - joints.elbow, foreArm = joints.elbow - joints.wrist;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lerp = (a, b, t) => a + (b - a) * t;
function unit(v) {
  const size = Math.hypot(...v) || 1;
  return v.map(value => value / size);
}

export function reachArm(side, target, pole) {
  const shoulder = [side * joints.shoulder[0], joints.shoulder[1], 0];
  const line = add(target, shoulder, -1), way = unit(line);
  const length = Math.min(upperArm + foreArm - .0005, Math.max(.03, Math.hypot(...line)));
  const along = (upperArm ** 2 - foreArm ** 2 + length ** 2) / (2 * length);
  const bend = unit(add(pole, way, -dot(pole, way)));
  return {
    shoulder,
    elbow: add(add(shoulder, way, along), bend, Math.sqrt(Math.max(0, upperArm ** 2 - along ** 2))),
    wrist: add(shoulder, way, length)
  };
}

// 손의 세 방향을 서로 직각으로 맞춘다. 엄지 쪽은 왼손과 오른손이 반대다.
function handAxes(side, fingers, palm) {
  const f = unit(fingers), p = unit(add(palm, f, -dot(palm, f)));
  return { fingers: f, palm: p, thumb: side < 0 ? cross(f, p) : cross(p, f) };
}
const offset = ({ palm, fingers, thumb }, [a, b, c]) => add(add(add([0, 0, 0], palm, a), fingers, b), thumb, c);
export const handPoint = (arm, place) => add(arm.wrist, offset(arm, place));

const gearRight = ({ up, front }) => cross(up, front);
export function gearPoint(gear, [x, y, z]) {
  return add(add(add(gear.at, gearRight(gear), x), gear.up, y), gear.front, z);
}

// 쥐는 점(at)과 손의 방향으로 팔 하나를 정한다.
export function makeArm(side, { at, fingers, palm, pole }, place) {
  const axes = handAxes(side, fingers, palm);
  return { side, ...reachArm(side, add(at, offset(axes, place), -1), pole), ...axes };
}
const blend = (a, b, t) => ({ at: mix(a.at, b.at, t), fingers: mix(a.fingers, b.fingers, t), palm: mix(a.palm, b.palm, t), pole: mix(a.pole, b.pole, t) });

// 아무것도 들지 않은 팔. angle이 양수면 뒤로 간다.
export function hanging(side, angle, bend, out = .07) {
  const fore = angle - bend, way = unit([side * -.05, -Math.cos(fore), -Math.sin(fore)]);
  const elbow = add([side * joints.shoulder[0], joints.shoulder[1], 0], unit([side * out, -Math.cos(angle), -Math.sin(angle)]), upperArm);
  const at = add(elbow, way, foreArm), middle = mix([side * joints.shoulder[0], joints.shoulder[1], 0], at, .5);
  return { at, fingers: way, palm: [-side, 0, 0], pole: unit(add(elbow, middle, -1)) };
}

const cameraRest = { at: [-.135, .756, .055], up: [0, 1, 0], front: [0, 0, 1] };

/**
 * role: camera(촬영) | microphone(방송) | notebook(취재) | speaker(발언자)
 * swing -1..1 걸음, run 뛰기, air 뜬 상태, record 일하는 자세, gesture·emphasis 말할 때의 손짓,
 * reach 마이크를 상대에게 내밀기, jot 적기, tilt [끄덕임, 좌우] 카메라가 향하는 쪽, time 초
 */
export function crewPose(role, { swing = 0, run = 0, air = 0, record = 0, gesture = 0, emphasis = 0, reach = 0, jot = 0, tilt = [0, 0], time = 0 } = {}) {
  const stride = lerp(.48, .95, run), sweep = lerp(.42, .85, run), fold = lerp(.22, 1.05, run);
  const legs = [swing, -swing].map((step, i) => air
    ? { hip: i ? .35 : -.60, knee: i ? .75 : .95 }
    : { hip: step * stride - .04 * run, knee: .05 + Math.max(0, step) * lerp(.5, 1.15, run) + .12 * run });
  const free = (side, busy = 0) => {
    const angle = side * swing * sweep * (1 - busy);
    return hanging(side, angle + (air ? -.5 : 0), fold + Math.max(0, -angle) * .35 + (air ? .5 : 0), .07 + .10 * run + (air ? .5 : 0));
  };
  // 말하면서 손바닥을 위로 펴 보인다.
  const talk = side => blend(free(side), { at: [side * .150, .545 + .02 * Math.sin(time * 5), .150], fingers: [side * .25, .25, .95], palm: [-side * .55, .85, 0], pole: [side * .4, -1, -.4] },
    Math.min(1, Math.max(gesture * .75, emphasis)));
  const arms = [];
  let gear = null;

  if (role === 'camera') {
    const [nod, turn] = tilt, up = unit([0, 1, -nod * .5]), front = unit([turn * .4, nod * .5, 1]);
    gear = { at: [cameraRest.at[0], cameraRest.at[1], cameraRest.at[2]], up: null, front };
    gear.up = unit(add(up, front, -dot(up, front)));
    const right = gearRight(gear);
    arms[0] = makeArm(-1, { at: gearPoint(gear, [-.057, 0, .139]), fingers: add(gear.front, right, .10), palm: right, pole: [-.12, -1, 0] }, grips.cup);
    // reach: 어깨의 카메라는 그대로 두고 왼손으로 메모리카드를 건넨다
    arms[1] = reach ? makeArm(1, blend(talk(1), { at: [.215, .600, .235], fingers: [.55, .10, .85], palm: [-.35, .90, .10], pole: [.5, -1, -.3] }, reach), grips.hold) : makeArm(1, talk(1), grips.open);
  } else if (role === 'microphone') {
    const carry = { at: [-.135, .468 + .012 * Math.abs(swing), .125 - swing * .020 + .03 * run], fingers: [.15, -.10, 1], palm: [1, 0, -.15], pole: [-.35, -.5, -1] };
    const say = { at: [-.034, .662 + .006 * Math.sin(time * 3), .152], fingers: [.62, .25, .75], palm: [.72, -.10, -.60], pole: [-.75, -1, .1] };
    const offer = { at: [-.075, .672, .196], fingers: [.25, .10, 1], palm: [1, .22, -.25], pole: [-.6, -1, 0] };
    arms[0] = makeArm(-1, blend(blend(carry, say, record), offer, reach * record), grips.grip);
    arms[1] = makeArm(1, talk(1), grips.open);
    gear = { at: handPoint(arms[0], grips.grip), up: arms[0].thumb, front: arms[0].fingers };
  } else if (role === 'notebook') {
    const side = { ...free(1, .4) }, read = { at: [.045, .555 + .012 * gesture, .148], fingers: [-.78, .30, .55], palm: [-.10, .86, -.50], pole: [.5, -1, -.4] };
    side.at = add(side.at, side.fingers, .045);
    arms[1] = makeArm(1, blend(side, read, record), grips.hold);
    const { palm, fingers, thumb } = arms[1];
    gear = { up: palm, front: unit(add(add([0, 0, 0], fingers, .55), thumb, .835)) };
    gear.at = add(handPoint(arms[1], grips.hold), gear.up, .006);
    const line = Math.floor(time / 1.5) % 3, across = (time % 1.5) / 1.5;
    const nib = gearPoint(gear, [lerp(.024, -.024, across), .006, .012 - line * .012]);
    const write = { at: nib, fingers: [.55, -.42, .72], palm: [.62, -.45, -.62], pole: [-.7, -1, -.2] };
    const ready = { at: gearPoint(gear, [-.030, .040, -.012]), fingers: write.fingers, palm: write.palm, pole: write.pole };
    const loose = free(-1), work = blend(ready, write, Math.min(1, jot * 1.6));
    arms[0] = makeArm(-1, blend({ ...loose, at: add(loose.at, offset(handAxes(-1, loose.fingers, loose.palm), grips.pen)) }, work, record), grips.pen);
  } else {
    arms[0] = makeArm(-1, free(-1), grips.open);
    arms[1] = makeArm(1, talk(1), grips.open);
    if (gesture || emphasis) arms[0] = makeArm(-1, talk(-1), grips.open);
  }
  return { arms, legs, gear };
}

// 핸들 테를 쥔 손. wheel은 { at, radius, up }
export function wheelHand(side, steer, { at, radius, up }) {
  const angle = (side > 0 ? .25 : Math.PI - .25) + clampTurn(steer);
  return { at: add(add(at, [1, 0, 0], radius * Math.cos(angle)), up, radius * Math.sin(angle)), fingers: [-side * .15, .55, .80], palm: [-side, .1, 0], pole: [side * .55, -1, -.15] };
}
/**
 * 차에 앉은 자세. seated 0(서 있음)..1(앉음), steer는 핸들을 돌린 각도, driver가 아니면 두 손을 무릎에 둔다.
 * 핸들의 자리는 scripts/blender/vehicles.py의 WHEEL을 앉은 사람 기준으로 옮긴 것이다.
 */
export const wheelAt = { at: [0, .575, .245], radius: .080, up: [0, .87, .5] };
export function ridePose({ seated = 1, steer = 0, driver = true, time = 0 } = {}) {
  const arms = [-1, 1].map(side => {
    const hold = wheelHand(side, steer, wheelAt);
    const lap = { at: [side * .055, .452 + .003 * Math.sin(time * 1.4), .125], fingers: [-side * .35, -.15, 1], palm: [0, -1, 0], pole: [side * .8, -.4, -.7] };
    return makeArm(side, blend(hanging(side, 0, .22), driver ? hold : lap, seated), driver ? grips.grip : grips.open);
  });
  const legs = [0, 1].map(i => ({ hip: -lerp(0, 1.44, seated), knee: lerp(.05, driver && i ? 1.02 : 1.14, seated) }));
  return { arms, legs, gear: null };
}
/** 취재차량 안의 편집석에 앉은 자세. take는 왼손으로 카드를 받기, point는 오른손으로 벽 화면을 가리키기, press는 송출 단추를 누르기 */
export function editPose({ take = 0, point = 0, press = 0, time = 0 } = {}) {
  const tap = side => .006 * Math.max(0, Math.sin(time * 9.5 + side * 1.9)) * (.4 + .6 * Math.max(0, Math.sin(time * .8 + side)));
  const type = side => ({ at: [side * (.046 + .010 * Math.sin(time * 1.7 + side)), .490 + tap(side), .172], fingers: [-side * .25, -.25, 1], palm: [0, -1, -.2], pole: [side * .8, -.7, -.5] });
  const receive = { at: [.325, .600, -.040], fingers: [1, .05, .05], palm: [-.05, 1, 0], pole: [.2, -1, -.3] };
  const show = { at: [-.265, .690, .165], fingers: [-.80, .22, .65], palm: [.25, -.95, 0], pole: [-.5, -1, -.2] };
  const send = { at: [-.075, .478, .215], fingers: [-.1, -.7, 1], palm: [0, -1, -.6], pole: [-.8, -.7, -.5] };
  return { arms: [makeArm(-1, blend(blend(type(-1), show, point), send, press), grips.open), makeArm(1, blend(type(1), receive, take), take > .5 ? grips.hold : grips.open)],
    legs: [0, 1].map(i => ({ hip: -1.36, knee: 1.30 + i * .12 })), gear: null };
}
/** 계단에 앉아 무릎 위 노트북으로 일하는 자세. breath는 두 손을 입가에 모아 녹이기, press는 보내기 */
export function stairPose({ breath = 0, press = 0, time = 0 } = {}) {
  const tap = side => .006 * Math.max(0, Math.sin(time * 9.1 + side * 1.7)) * (.4 + .6 * Math.max(0, Math.sin(time * .7 + side)));
  const type = side => ({ at: [side * (.044 + .010 * Math.sin(time * 1.5 + side)), .468 + tap(side), .182], fingers: [-side * .22, -.22, 1], palm: [0, -1, -.2], pole: [side * .9, -.6, -.4] });
  const warm = side => ({ at: [side * .020, .742 + .004 * Math.sin(time * 2.2), .142], fingers: [-side * .30, .95, .10], palm: [-side * .85, .05, -.50], pole: [side * .7, -1, .15] });
  const send = { at: [-.030, .462, .160], fingers: [.15, -.65, 1], palm: [0, -1, -.6], pole: [-.8, -.7, -.5] };
  return { arms: [-1, 1].map(side => makeArm(side, blend(side < 0 ? blend(type(side), send, press) : type(side), warm(side), breath), grips.open)),
    legs: [{ hip: -1.70, knee: 1.46 }, { hip: -1.64, knee: 1.22 }], gear: null };
}
/** 떨어지는 자세: 팔다리를 벌리고 엎드린다. land는 땅에 내려선 뒤 무릎을 굽힌 정도 */
export function fallPose({ time = 0, land = 0 } = {}) {
  const wave = side => .018 * Math.sin(time * 9 + side * 1.4);
  const arms = [-1, 1].map(side => makeArm(side, { at: mix([side * .300, .735 + wave(side), -.055], [side * .235, .470, .110], land), fingers: [side, lerp(.35, -.3, land), lerp(-.15, .4, land)], palm: [0, lerp(-.2, -1, land), lerp(1, -.2, land)], pole: [side * .3, -1, -.4] }, grips.open));
  return { arms, legs: [0, 1].map(i => ({ hip: lerp(.10, -.95, land) + .05 * Math.sin(time * 8 + i * 2), knee: lerp(.62 + i * .14, 1.65, land) })), gear: null };
}
/** 낙하산에 매달린 자세: 두 손으로 머리 위 조종 줄을 쥔다. turn -1..1은 당기는 쪽 */
export function chutePose({ turn = 0, time = 0, flare = 0 } = {}) {
  const arms = [-1, 1].map(side => {
    const pull = Math.max(flare, Math.max(0, turn * side));
    return makeArm(side, { at: [side * (.150 + .015 * pull), .885 - .19 * pull, .055], fingers: [-side * .1, 1, .15], palm: [-side * .3, .1, 1], pole: [side, -.35, -.25] }, grips.grip);
  });
  return { arms, legs: [0, 1].map(i => ({ hip: -.34 + .06 * Math.sin(time * 1.3 + i * 1.1) - .3 * flare, knee: .52 + .07 * Math.sin(time * 1.1 + i) })), gear: null };
}
/** 헤엄치는 자세. 사람은 엎드려 있어 머리 쪽(y+)이 앞이고 z+가 아래다. stroke는 팔을 저은 바퀴(라디안), move 0..1 나아가는 정도, deep이면 평영 */
export function swimPose({ stroke = 0, move = 0, deep = 0 } = {}) {
  const arms = [-1, 1].map(side => {
    const turn = stroke * 1.5 + (side > 0 ? Math.PI : 0), crawl = { at: [side * .115, .650 + .225 * Math.cos(turn), .02 + .20 * Math.sin(turn)], fingers: [0, Math.cos(turn) + .5, Math.sin(turn) * .7], palm: [0, -.35, 1], pole: [side, -.2, -.7] };
    const beat = stroke * 1.15, reach = .5 + .5 * Math.cos(beat), wide = Math.max(0, Math.sin(beat));
    const breast = { at: [side * (.045 + .19 * wide), .640 + .235 * reach - .04, .055 + .05 * wide], fingers: [side * .5 * wide, 1, .1], palm: [side * (.2 + .6 * wide), -.3 * wide, 1], pole: [side, -.4, -.3] };
    const tread = { at: [side * (.225 + .035 * Math.sin(stroke * 2.2)), .545 + .02 * Math.cos(stroke * 2.2), .125], fingers: [side, .1, .55], palm: [side * .2 * Math.sin(stroke * 2.2), -1, 0], pole: [side * .4, -1, -.5] };
    return makeArm(side, blend(tread, blend(crawl, breast, deep), move), grips.open);
  });
  const legs = [1, -1].map(side => {
    const kick = Math.sin(stroke * lerp(2.2, 5.2, move * (1 - deep)) + (side > 0 ? 0 : Math.PI));
    return { hip: lerp(-.45 + .30 * kick, .05 + .26 * kick, move), knee: lerp(.85 - .30 * kick, .16 + .14 * Math.max(0, kick), move) };
  });
  return { arms, legs, gear: null };
}
/** 스튜디오 카메라의 손잡이를 두 손으로 쥐고 선 자세 */
export function cameraPose() {
  return { arms: [-1, 1].map(side => makeArm(side, { at: [side * .115, .560, .185], fingers: [-side * .1, .1, 1], palm: [0, -1, .1], pole: [side * .6, -1, -.4] }, grips.grip)), legs: [{ hip: -.10, knee: .06 }, { hip: .08, knee: .05 }], gear: null };
}
const clampTurn = steer => Math.max(-.75, Math.min(.75, steer));

// 수어 통역 아바타의 손놀림. 두 손이 정해진 자리를 옮겨 다니는 시늉이며 실제 한국수어의 낱말이 아니다.
const signs = [
  [[.060, .600, .190], [-.35, .75, .55], [-.060, .560, .180], [.35, .45, .80]], [[.130, .690, .150], [-.10, .95, .25], [-.050, .580, .190], [.80, .20, .55]],
  [[.040, .640, .200], [-.85, .20, .45], [-.040, .620, .170], [.85, .25, .45]], [[.150, .580, .170], [.35, .35, .85], [-.150, .580, .170], [-.35, .35, .85]],
  [[.050, .720, .160], [-.45, .85, .25], [-.120, .600, .170], [-.10, .60, .75]], [[.090, .560, .200], [-.60, .10, .80], [-.090, .660, .180], [.55, .70, .45]]
];
export function signPose(time, level) {
  const at = time * 2.1, now = Math.floor(at), part = Math.min(1, (at - now) * 1.6), k = part * part * (3 - 2 * part);
  const from = signs[(now * 5) % signs.length], to = signs[((now + 1) * 5) % signs.length], rest = [[.030, .470, .150], [-.80, -.15, .55], [-.030, .455, .160], [.80, -.15, .55]];
  const arm = (side, i) => makeArm(side, { at: mix(rest[i], mix(from[i], to[i], k), level), fingers: mix(rest[i + 1], mix(from[i + 1], to[i + 1], k), level), palm: mix([0, .1, -1], [-side * .7, .1, -.6], level), pole: [side * .7, -1, -.3] }, grips.open);
  return { arms: [arm(-1, 2), arm(1, 0)], legs: [{ hip: 0, knee: .05 }, { hip: 0, knee: .05 }], gear: null };
}
