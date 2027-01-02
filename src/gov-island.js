import * as THREE from 'three';
import { loadModel } from './figures.js?v=year';
import { offBridge } from './bridge-plan.js?v=wide';
import { createIsleGround } from './gov-plan.js?v=wide';
import { dressSurface } from './christmas.js?v=new-year';
import { addHalos, russet, spotsOf } from './surface-light.js?v=sky-light';
import { dry, snowLevel, snowy } from './seasons.js?v=1';

// 바다 건너의 정부청사 섬들. 건물 윤곽과 길은 OpenStreetMap(ODbL)의 실제 자리를 1/20로 줄인 것이다(scripts/blender/gov.py).
// 안쪽 좌표는 배치표와 같다: 한 칸 20m, x는 동쪽, z는 남쪽.
// 세종 16·17동은 실제로 2km쯤 남쪽에 있어, 윤곽은 그대로 두고 섬의 빈터로 옮겼다.
// 어느 기관이 몇 동에 있는지. offices의 첫 자리가 기관장이고, 현관의 자리는 배치표의 doors에 같은 id로 있다.
// 과천·서울의 입주 기관은 정부청사관리본부의 입주기관 목록(2026-12-28)을 따랐다.
const sejong = [
  { id: 'center-finance', name: '재정경제부', wing: '중앙동', offices: ['finance-minister', 'finance-vice-minister-1', 'finance-vice-minister-2'] },
  { id: 'center-interior', name: '행정안전부', wing: '중앙동', offices: ['interior-minister', 'interior-vice-minister'] },
  { id: 'coordination', name: '국무조정실', wing: '1동', offices: ['gov-coordination-chief'] },
  { id: 'ftc', name: '공정거래위원회', wing: '2동', offices: ['ftc-chair'] },
  { id: 'science', name: '과학기술정보통신부', wing: '4동', offices: ['science-minister', 'science-vice-minister-1', 'science-vice-minister-2'] },
  { id: 'agriculture', name: '농림축산식품부', wing: '5동', offices: ['agriculture-minister', 'agriculture-vice-minister'] },
  { id: 'budget', name: '기획예산처', wing: '5동', offices: ['budget-minister', 'budget-vice-minister'] },
  { id: 'land', name: '국토교통부', wing: '6동', offices: ['land-minister', 'land-vice-minister-1', 'land-vice-minister-2'] },
  { id: 'naacc', name: '행정중심복합도시건설청', wing: '6동', offices: ['naacc-chief'] },
  { id: 'climate', name: '기후에너지환경부', wing: '6동', offices: ['climate-minister', 'climate-vice-minister-1', 'climate-vice-minister-2'] },
  { id: 'acrc', name: '국민권익위원회', wing: '7동', offices: ['acrc-chair'] },
  { id: 'legislation', name: '법제처', wing: '7동', offices: ['legislation-chief'] },
  { id: 'veterans', name: '국가보훈부', wing: '9동', offices: ['veterans-minister', 'veterans-vice-minister'] },
  { id: 'health', name: '보건복지부', wing: '10동', offices: ['health-minister', 'health-vice-minister-1', 'health-vice-minister-2'] },
  { id: 'labor', name: '고용노동부', wing: '11동', offices: ['labor-minister', 'labor-vice-minister'] },
  { id: 'industry', name: '산업통상부', wing: '12·13동', offices: ['industry-minister', 'industry-vice-minister'] },
  { id: 'education', name: '교육부', wing: '14동', offices: ['education-minister', 'education-minister-acting', 'education-vice-minister'] },
  { id: 'culture', name: '문화체육관광부', wing: '15동', offices: ['culture-minister', 'culture-vice-minister-1', 'culture-vice-minister-2'] },
  { id: 'nts', name: '국세청', wing: '16동', offices: ['nts-chief'] },
  { id: 'mpm', name: '인사혁신처', wing: '17동', offices: ['mpm-chief'] },
  { id: 'fire', name: '소방청', wing: '17동', offices: ['fire-chief'] },
  { id: 'smes', name: '중소벤처기업부', wing: '별도 청사', offices: ['smes-minister'] }
];
const gwacheon = [
  { id: 'justice', name: '법무부', wing: '1동', offices: ['justice-minister', 'justice-vice-minister'] },
  { id: 'bmcc', name: '방송미디어통신위원회', wing: '2동', offices: ['bmcc-chair'] },
  { id: 'dapa', name: '방위사업청', wing: '3·4동', offices: ['dapa-chief'] },
  { id: 'cio', name: '고위공직자범죄수사처', wing: '5동', offices: ['cio-chief'] },
  { id: 'nec', name: '중앙선거관리위원회', wing: '이웃 청사', offices: ['nec-chair', 'nec-acting-chair'] }
];
const seoul = [
  { id: 'pm', name: '국무총리비서실', wing: '본관', offices: ['prime-minister'] },
  { id: 'unification', name: '통일부', wing: '본관', offices: ['unification-minister', 'unification-vice-minister'] },
  { id: 'gender', name: '성평등가족부', wing: '본관', offices: ['gender-minister', 'gender-vice-minister'] },
  { id: 'fsc', name: '금융위원회', wing: '본관', offices: ['fsc-chair'] },
  { id: 'pipc', name: '개인정보보호위원회', wing: '본관', offices: ['pipc-chair'] },
  { id: 'edu-commission', name: '국가교육위원회', wing: '본관', offices: ['national-education-chair'] },
  { id: 'mofa', name: '외교부', wing: '별관', offices: ['foreign-affairs-minister', 'foreign-affairs-vice-minister-1', 'foreign-affairs-vice-minister-2'] }
];
export const govSites = { sejong, gwacheon, seoul };

const noise = `
  float bit(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bit(i), bit(i + vec2(1, 0)), f.x), mix(bit(i + vec2(0, 1)), bit(i + vec2(1, 1)), f.x), f.y); }`;
// 소재판(assets/gov-surfaces.webp)의 장 번호. scripts/blender/gov_surfaces.py의 차례와 같다
export const SKIN = { granite: 0, ashlar: 1, tile: 2, bronze: 3, mail: 4, lacquer: 5, panel: 6, rock: 7, grass: 8, paving: 9, plank: 10, leaf: 11, dancheong: 12 };
const layer = Object.fromEntries(Object.entries(SKIN).map(([name, n]) => [name, `${n}.0`]));
const tools = `
  vec3 bend = vec3(0.0), side = vec3(0.0), shade3 = vec3(1.0); float rough = 1.0;
  // 면이 바라보는 쪽에 맞춰 무늬 한 장을 붙인다. size는 무늬 한 장의 폭과 높이
  vec3 skin(float n, vec2 size, float bump) {
    vec3 lay = abs(side); bool flat1 = lay.y > .62, east = lay.x > lay.z;
    vec3 grain = texture(skins, vec3((flat1 ? spot.xz : east ? spot.zy : spot.xy) / size * vec2(1.0, -1.0), n)).rgb - .502;
    bend += ((flat1 || !east ? vec3(1, 0, 0) : vec3(0, 0, 1)) * grain.g - (flat1 ? vec3(0, 0, 1) : vec3(0, 1, 0)) * grain.b) * bump;
    return grain;
  }
  // 둥근 것에는 세 방향에서 부드럽게 섞어 붙인다
  vec3 wrap(float n, float size, float bump) {
    vec3 w = pow(abs(side), vec3(5.0)); w /= w.x + w.y + w.z;
    vec3 a = texture(skins, vec3(spot.zy / size * vec2(1.0, -1.0), n)).rgb - .502, b = texture(skins, vec3(spot.xz / size, n)).rgb - .502, c = texture(skins, vec3(spot.xy / size * vec2(1.0, -1.0), n)).rgb - .502;
    bend += (w.x * vec3(0.0, -a.b, a.g) + w.y * vec3(b.g, 0.0, b.b) + w.z * vec3(c.g, -c.b, 0.0)) * bump;
    return a * w.x + b * w.y + c * w.z;
  }
  // 펼친 자리(uv)가 있는 것에는 그 결을 따라 붙인다
  vec3 lined(float n, vec2 at, float bump) {
    vec3 grain = texture(skins, vec3(at, n)).rgb - .502, q1 = dFdx(spot), q2 = dFdy(spot), a = cross(q2, side), b = cross(side, q1); vec2 s1 = dFdx(at), s2 = dFdy(at);
    vec3 t = a * s1.x + b * s2.x, u = a * s1.y + b * s2.y; float turn = sign(dot(cross(q1, q2), side));
    bend += turn * (normalize(t + 1e-9) * grain.g + normalize(u + 1e-9) * grain.b) * bump;
    return grain;
  }
  vec3 mirrored(vec3 ray) {
    vec3 seen = mix(horizon, zenith, smoothstep(-.02, .55, ray.y)); vec2 p = ray.xz / max(.12, ray.y + .1) * .9 + clock * .012;
    float cloud = smoothstep(.45, .85, soft(p) * .65 + soft(p * 2.3) * .35) * smoothstep(.0, .2, ray.y);
    seen = mix(seen, horizon * 1.22 + .10 * (1.0 - night), cloud * .85);
    return mix(seen, horizon * vec3(.36, .42, .38), smoothstep(.02, -.30, ray.y));
  }`;
// 유리: 판마다 조금씩 기울어 하늘이 다르게 비친다
const glass = `vec3 face = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-face, normal), viewMatrix); float rim = pow(1.0 - clamp(dot(face, normal), 0.0, 1.0), 3.0);`;
const sheen = (deep, pane, base = .26, edge = .60) => `mix(${deep}, mirrored(normalize(bounce + .07 * (vec3(bit(${pane} + 1.3), bit(${pane} + 2.7), bit(${pane} + 5.1)) - .5) + .03 * (soft(spot.xz * 2.0 + spot.y * 2.6) - .5))), clamp(${base.toFixed(2)} + ${edge.toFixed(2)} * rim, 0.0, .92)) + reflectedLight.directSpecular * .6`;
// 금속: 난반사는 줄이고 둘레의 하늘을 제 색으로 비춘다
const metal = (amount, edge) => `{ ${glass} outgoingLight = outgoingLight * .72 + mirrored(bounce) * diffuseColor.rgb * shade3 * (${amount.toFixed(2)} + ${edge.toFixed(2)} * rim) * (1.0 - .55 * clamp(rough - 1.0, 0.0, 1.0)); }`;
// 밤의 경관 조명: 발치에서 위로 비추는 따뜻한 빛을 재질에서 셈한다. 처마 밑처럼 아래를 보는 면이 가장 밝다
const uplit = (low, tall, amount) => `outgoingLight += diffuseColor.rgb * vec3(1.0, .70, .38) * night * ${amount.toFixed(2)} * (.25 + .75 * shade3) * max(0.0, .30 + .34 * dot(normalize(normal), normalize(vec3(.55, -.35, .75))) - .55 * dot(normal, vec3(0.0, viewMatrix[1].yz))) * (.22 + .78 * smoothstep(${tall.toFixed(1)}, ${low.toFixed(1)}, spot.y));`;
const looks = {
  // 층마다 흰 띠와 유리가 번갈아 놓인 벽. 밤에는 방마다 불이 켜지고 꺼진다.
  wall: `float up = 1.0 - vUv.y, storey = up / .42, high = fract(storey), wide = fwidth(vUv.x), tall = fwidth(storey);      // 내보낼 때 세로가 뒤집힌다
    float glassy = mix(smoothstep(.16, .16 + tall, high) * smoothstep(.90, .90 - tall, high), .72, smoothstep(.35, .9, tall)) * step(.05, up);
    vec2 pane = vec2(floor(vUv.x / .24), floor(storey)); float seam = abs(fract(vUv.x / .24) - .5) * .24;
    float bar = smoothstep(.108 - wide, .112, seam) * smoothstep(.12, .03, wide);
    float lit = step(.45, bit(floor(vec2(vUv.x / .72, storey)) + 3.1)) * night;
    ${glass}
    vec3 pic = mix(vec3(.10, .17, .19), vec3(.20, .29, .31), bit(pane)) * (1.0 - .75 * night);
    pic = ${sheen('pic', 'pane', .34, .5)}; pic = mix(pic, vec3(1.0, .80, .48) * (.75 + .3 * bit(pane + 7.0)), lit * .92);
    outgoingLight = mix(outgoingLight, mix(pic, outgoingLight * .82, bar), glassy);`,
  // 현관 유리문: 가운데와 테두리에 살이 있고, 밤에는 안쪽 불빛이 비친다
  door: `vec2 leaf = vec2(abs(vUv.x), 1.0 - vUv.y); ${glass} float bar = max(step(leaf.x, .014), max(step(.50, leaf.x), max(step(.93, leaf.y), step(abs(leaf.y - .72), .012)))), grip = step(abs(leaf.x - .07), .010) * step(abs(leaf.y - .42), .13);
    vec3 pane = vec3(.07, .11, .12) + .10 * (1.0 - night) * smoothstep(.0, .5, leaf.y); pane = ${sheen('pane', 'vec2(step(0.0, vUv.x), 1.0)', .24, .6)}; pane = mix(pane, vec3(1.0, .83, .55) * (.55 + .45 * leaf.y), night * .85);
    outgoingLight = mix(pane, vec3(.62, .65, .65) * (1.0 - .6 * night), max(bar, grip));`,
  // 과천: 석재 판을 이어 붙인 벽에 둘씩 짝지은 작은 창, 맨 아래층은 어두운 유리
  panel: `float up = 1.0 - vUv.y, storey = up / .42, high = fract(storey), wide = fwidth(vUv.x), tall = fwidth(storey), soft1 = smoothstep(.35, .9, tall);
    float pair = fract(vUv.x / .30), side = abs(fract(pair * 2.0) - .5) * .15, windowed = smoothstep(.050, .050 - wide, side) * smoothstep(.34, .34 + tall, high) * smoothstep(.78, .78 - tall, high);
    windowed = mix(windowed, .29, soft1) * step(1.0, storey); vec2 room = vec2(floor(vUv.x / .15), floor(storey));
    float seam = max(smoothstep(.010 + wide, .004, abs(fract(vUv.x / .30 + .5) - .5) * .30), smoothstep(.03 + tall, .01, min(high, 1.0 - high))) * (1.0 - soft1);
    outgoingLight *= (1.0 - .16 * seam) * (.95 + .1 * bit(room + 5.0));
    ${glass} float lit = step(.52, bit(floor(vec2(vUv.x / .60, storey)) + 2.3)) * night;
    vec3 pic = mix(vec3(.05, .07, .08), vec3(.12, .16, .18), bit(room)) * (1.0 - .6 * night); pic = ${sheen('pic', 'room', .16, .5)}; pic = mix(pic, vec3(1.0, .80, .48) * (.75 + .3 * bit(room + 7.0)), lit * .92);
    outgoingLight = mix(outgoingLight, pic, max(windowed, (1.0 - step(1.0, storey)) * .94));`,
  // 서울 본관: 층마다 가는 띠가 비치는 검은 유리
  fins: `float up = 1.0 - vUv.y, storey = up / .34, high = fract(storey), tall = fwidth(storey), band = smoothstep(.16 + tall, .10, high) * (1.0 - smoothstep(.35, .9, tall)); vec2 pane = vec2(floor(vUv.x / .13), floor(storey));
    ${glass} float lit = step(.50, bit(floor(vec2(vUv.x / .52, storey)) + 4.1)) * night;
    vec3 pic = mix(vec3(.018, .022, .026), vec3(.055, .065, .075), bit(pane)); pic = ${sheen('pic', 'pane', .13, .5)}; pic = mix(pic, vec3(1.0, .80, .50) * (.45 + .3 * bit(pane) + .45 * smoothstep(.3, 1.0, high)), lit * .9);
    outgoingLight = mix(pic, vec3(.12, .13, .14) * (1.0 - .7 * night), band);`,
  // 서울 별관: 흰 격자벽에 네모난 창
  grid: `float up = 1.0 - vUv.y, storey = up / .31, high = fract(storey), tall = fwidth(storey), wide = fwidth(vUv.x) / .27, across = abs(fract(vUv.x / .27) - .5);
    float windowed = mix(smoothstep(.31, .31 - wide, across) * smoothstep(.20, .20 + tall, high) * smoothstep(.80, .80 - tall, high), .37, smoothstep(.35, .9, max(tall, wide))) * step(.05, up); vec2 room = vec2(floor(vUv.x / .27), floor(storey));
    ${glass} float lit = step(.48, bit(room + 6.1)) * night;
    vec3 pic = mix(vec3(.08, .13, .16), vec3(.16, .23, .27), bit(room)) * (1.0 - .7 * night); pic = ${sheen('pic', 'room', .24, .5)}; pic = mix(pic, vec3(1.0, .82, .52) * (.75 + .3 * bit(room)), lit * .92);
    outgoingLight = mix(outgoingLight, pic, windowed);`,
  // 실제로 파인 창의 유리. uv의 정수 부분이 방 번호라 방마다 불빛과 블라인드가 다르다
  pane: `vec2 room = floor(vec2(vUv.x, 1.0 - vUv.y) + vec2(.0005)), at = vec2(fract(vUv.x + .0005), fract(1.0 - vUv.y + .0005)); ${glass} float sharp = 1.0 - smoothstep(.10, .35, fwidth(vUv.x));
    float lit = step(.52, bit(floor(vec2(room.x / 3.0, room.y)) + 2.3)) * night, drawn = step(1.0 - .75 * bit(room + 9.0) * step(.45, bit(room + 4.0)), at.y);
    vec3 into = -inverseTransformDirection(face, viewMatrix), across = normalize(cross(vec3(0, 1, 0), side)); float way = sign(dot(dFdx(spot), across) * dFdx(vUv.x) + dot(dFdy(spot), across) * dFdy(vUv.x));
    vec3 run = vec3(dot(into, across) * way / .24, into.y / .22, max(.04, -dot(into, side)) / .42), cell = vec3(at, 0.0); run += vec3(1e-4); vec3 go = (step(vec3(0), run) - cell) / run; go.z = 1.0 / run.z;
    float far = min(go.x, min(go.y, go.z)); vec3 hit = cell + run * far; float tone = bit(room + 5.0);
    vec3 wall = mix(vec3(.46, .45, .42), vec3(.33, .39, .42), step(.6, tone)), seen = go.y < min(go.x, go.z) ? (run.y > 0.0 ? vec3(.56) + 1.1 * step(abs(fract(hit.z * 2.0) - .5), .10) * step(abs(hit.x - .5), .34) : vec3(.15, .15, .15)) : go.z < go.x ? wall : wall * .78;
    float desk = step(hit.y, .26 + .22 * step(.55, bit(vec2(floor(hit.x * 3.0), room.x + room.y * 7.0)))) * step(go.z, min(go.x, go.y)); seen = mix(seen, vec3(.10, .11, .12) + .10 * tone, desk) * (1.0 - .45 * hit.z);
    vec3 pic = mix(vec3(.11, .14, .15), seen, sharp) * mix(vec3(.40, .45, .47) * (1.0 - .86 * night), vec3(1.75, 1.38, .88), lit);
    float slat = .84 + .16 * smoothstep(.2, .5, abs(fract(at.y * 14.0) - .5)) * sharp; pic = mix(pic, mix(vec3(.50, .49, .45) * (1.0 - .86 * night), vec3(1.0, .82, .54) * .8, lit) * slat, drawn * .86);
    pic = ${sheen('pic', 'room', .20, .62)};
    float frame1 = sharp * max(max(step(at.x, .05), step(.95, at.x)), max(step(at.y, .04), step(.96, at.y)));
    outgoingLight = mix(pic, vec3(.27, .28, .28) * (1.0 - .8 * night) + reflectedLight.directSpecular, frame1);`,
  // 금속과 옻칠한 것에는 하늘이 비친다
  bronze: metal(.58, .8) + uplit(1.5, 5.5, 2.4), admiral: metal(.80, .9) + uplit(1.5, 5.5, 1.15), king: metal(.62, .9) + uplit(.5, 3.5, .85), gold: metal(.52, .9) + uplit(.5, 3.5, 1.4), ashlar: uplit(.0, 2.7, 1.25), dancheong: uplit(1.5, 5.0, 1.7), ridge: uplit(1.5, 5.0, .6), rail: `{ ${glass} outgoingLight = ${sheen('outgoingLight * .5', 'floor(spot.xz)', .30, .6)}; diffuseColor.a = clamp(diffuseColor.a + .5 * rim, 0.0, .9); }`,
  dome: `{ ${glass} outgoingLight += mirrored(bounce) * (.06 + .4 * rim); }`, pillar: `{ ${glass} outgoingLight += mirrored(bounce) * (.035 + .30 * rim); } ${uplit(1.5, 5.0, 1.8)}`,
  // 차의 도장면과 유리, 쇠붙이만 반들거린다(물감 번호로 가린다)
  paint: `{ float ink = floor(vUv.x * 16.0), glossy = ink > 4.5 && ink < 8.5 || ink > 10.5 && ink < 13.5 || ink == 2.0 ? 1.0 : ink == 11.0 ? 1.6 : 0.0; ${glass} outgoingLight += mirrored(bounce) * shade3 * glossy * (.07 + .45 * rim); }`,
  plaque: 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, .45);',
  lume: 'outgoingLight = mix(outgoingLight, vec3(1.0, .88, .62) * 1.6, night);',
  sign: 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, .30 + .55 * night);',
  glow: 'outgoingLight = mix(outgoingLight, vec3(1.0, .86, .58) * 1.5, night);',
  tower: `float up = 1.0 - vUv.y, storey = up / .36, high = fract(storey), tall = fwidth(storey);
    float glassy = mix(smoothstep(.10, .10 + tall, high), .85, smoothstep(.35, .9, tall)) * step(.05, up); vec2 pane = vec2(floor(vUv.x / .3), floor(storey));
    float lit = step(.40, bit(floor(vec2(vUv.x / .9, storey)) + 1.7)) * night;
    ${glass}
    vec3 pic = mix(vec3(.13, .22, .25), vec3(.22, .33, .36), bit(pane)) * (1.0 - .75 * night);
    pic = ${sheen('pic', 'pane', .40, .5)}; pic = mix(pic, vec3(1.0, .82, .52) * (.75 + .3 * bit(pane)), lit * .92);
    outgoingLight = mix(outgoingLight, pic, glassy);`
};

// 작은 것들의 색. scripts/blender/gov_parts.py의 PAINT와 같은 차례다
const colours = [0xa3271f, 0x27488c, 0x17181a, 0xd9a67c, 0x7a5230, 0xa9afb2, 0xf0f0ec, 0xb9bec1, 0x565b5e, 0xd9b23c, 0x3e7a52, 0x141b20, 0xb3211f, 0x24344f, 0xd9772b, 0x7fa8a4];
function paints() {
  const map = new THREE.DataTexture(Uint8Array.from(colours.flatMap(c => [c >> 16, c >> 8 & 255, c & 255, 255])), 16, 1);
  return Object.assign(map, { colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
}

// 소재판은 세 섬이 한 벌을 함께 쓴다. 처음 다가갈 때 받아, 화면이 멈칫하지 않게 한 장씩 푼다
const blank = () => Object.assign(new THREE.DataArrayTexture(new Uint8Array(4 * 13).fill(128), 1, 1, 13), { needsUpdate: true });
const bare = () => Object.assign(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { needsUpdate: true });
let sheet = null;
const surfaces = (renderer, coarse, breathe) => sheet ??= new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  .loadAsync(new URL('../assets/gov-surfaces.webp', import.meta.url).href).then(async roll => {
    const size = coarse ? 256 : 512, count = roll.height / roll.width, all = new Uint8Array(size * size * 4 * count), canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ink = canvas.getContext('2d', { willReadFrequently: true });
    for (let k = 0; k < count; k++) { ink.drawImage(roll, 0, k * roll.width, roll.width, roll.width, 0, 0, size, size); all.set(ink.getImageData(0, 0, size, size).data, k * size * size * 4); await breathe(); }
    roll.close();
    const map = Object.assign(new THREE.DataArrayTexture(all, size, size, count), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    renderer.initTexture(map); return map;
  }).catch(error => { sheet = null; console.warn('청사 섬의 소재판을 불러오지 못했습니다.', error); return null; });

// 나무는 본섬과 같은 세 종류다(scripts/blender/trees.py -- grove). 수백 그루라 잎 수를 줄인 것을 세 섬이 함께 쓴다.
let timber = null;
const groveTrees = () => timber ??= loadModel('gov-trees.glb').then(scene => {
  const kinds = {}; scene.updateMatrixWorld(true);
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { position, normal, color } = mesh.geometry.attributes, geometry = new THREE.BufferGeometry(), p = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), points = [], ups = [], tones = [];
    for (let i = 0; i < position.count; i++) { points.push(...p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(.82)); ups.push(...p.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()); tones.push(color.getX(i), color.getY(i), color.getZ(i)); }
    for (const [name, list] of [['position', points], ['normal', ups], ['color', tones]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    geometry.setIndex(mesh.geometry.index.clone()); kinds[mesh.name] = geometry;
  });
  russet(kinds.zelkova); return kinds;
}).catch(error => { timber = null; console.warn('나무 모형을 불러오지 못해 둥근 나무를 심습니다.', error); return null; });

// 동상의 그림은 모형과 짝이 맞아야 한다. 내용으로 만든 표를 붙여 브라우저에 남은 옛 그림을 쓰지 않는다(시험이 지킨다)
const carving = '3b63bb90';

export function createGovIsland({ isle, parent, scene: stageScene, camera, renderer, sky, reducedMotion, drawFlag, coarse = false, onPlan = () => {} }) {
  const { id, at: centreAt } = isle, sites = govSites[id];
  const root = new THREE.Group();
  root.name = `gov-island-${id}`; root.position.set(centreAt.x, 0, centreAt.z);
  parent.add(root);
  const shared = { haze: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, night: { value: 0 }, clock: { value: 0 }, hazy: { value: .4 }, skins: { value: blank() }, foot: { value: bare() }, broad: { value: 80 } }, tint = new THREE.Color(), eye = new THREE.Vector3();
  // nook이면 블렌더에서 구운 그늘(모서리 색)을 쓴다
  const make = (kind, settings, { snow = 0, uv = false, color = '', move = '', nook = true } = {}) => {
    const material = new THREE.MeshStandardMaterial({ roughness: .85, vertexColors: nook, ...settings });
    if (uv) material.defines = { ...material.defines, USE_UV: '' };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared, { fallen: snowLevel });
      shader.vertexShader = 'uniform float clock; varying vec3 spot, spotTurn;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 at = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        spot = (modelMatrix * at).xyz - vec3(modelMatrix[3].x, 0.0, modelMatrix[3].z);
        vec3 facing1 = objectNormal;
        #ifdef USE_INSTANCING
          facing1 = mat3(instanceMatrix) * facing1;
        #endif
        spotTurn = mat3(modelMatrix) * facing1; }${move}`);
      shader.fragmentShader = `uniform vec3 haze, horizon, zenith; uniform float night, clock, hazy, broad, fallen; uniform mediump sampler2DArray skins; uniform sampler2D foot; varying vec3 spot, spotTurn;${noise}\n` + shader.fragmentShader
        .replace('void main() {', `${tools}\nvoid main() {\nside = normalize(spotTurn);`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
            shade3 = mix(vec3(.30, .32, .36), vec3(1.0), vColor.r); diffuseColor.rgb /= max(vColor.rgb, vec3(.05));      // 구석은 푸르스름하게 어둡다. 바로 뒤에 곱해질 몫은 미리 지운다
          #endif\n${color}`)       // 눈보다 먼저 칠한다
        // 그늘은 눈 위에도 진다
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.rgb *= shade3;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * rough, .08, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * bend * (1.0 - smoothstep(18.0, 60.0, length(vViewPosition))));')
        .replace('#include <opaque_fragment>', `${looks[kind] ?? ''}\n#include <opaque_fragment>`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, haze, hazy * smoothstep(70.0, 300.0, length(vViewPosition)));');
    };
    material.customProgramCacheKey = () => `gov-${kind}`;
    return dressSurface(material, snow);
  };
  // 큰 그림은 따로 풀어 두고, 화면이 멈칫하지 않게 한 프레임에 하나씩 올린다
  const breathe = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  const picture = (file, tag = '', smaller = {}) => new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...smaller })
    .loadAsync(new URL(`../assets/${file}.webp${tag && `?v=${tag}`}`, import.meta.url).href).then(image => {
      const map = new THREE.Texture(image);
      return Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8, needsUpdate: true });
    });
  // 풀밭과 길은 그림 한 장이다. 가까이서는 색을 보고 풀잎, 돌 포장, 아스팔트의 결을 나눠 입힌다
  const near = 'float near = 1.0 - smoothstep(16.0, 62.0, length(vViewPosition));';
  const footing = 'shade3 *= mix(vec3(.34, .37, .42), vec3(1.0), texture2D(foot, spot.xz / broad + .5).r);';
  const grain = `${near} vec3 drawn = diffuseColor.rgb; float leafy = smoothstep(.0, .10, drawn.g - max(drawn.r, drawn.b)), light1 = dot(drawn, vec3(.3, .6, .1)), tarred = (1.0 - leafy) * smoothstep(.10, .045, light1);
    ${dry ? 'diffuseColor.rgb = mix(diffuseColor.rgb, light1 * vec3(1.62, 1.42, .80), leafy);' : ''}
    ${footing} float snowed = 0.0;
    ${snowy ? `{ float drift = soft(spot.xz * .8) * .5 + soft(spot.xz * 3.7) * .3 + soft(spot.xz * 12.0) * .2;      // 길은 눈을 치우고 풀밭에만 쌓는다
      snowed = smoothstep(.25, .75, leafy) * smoothstep(.62 - .38 * fallen, .88 - .38 * fallen, drift) * .92 * smoothstep(0.0, .22, fallen); }` : ''}
    if (side.y > .5) {
      vec3 kept = bend, blade = skin(${layer.grass}, vec2(.52), 1.1 * near), turf = bend; bend = kept; snowed *= smoothstep(.30, .62, snowed - blade.r * 1.6 * near + .12); turf *= 1.0 - .85 * snowed;
      vec3 slab = skin(${layer.paving}, vec2(1.32, 1.1), .9 * near), laid = bend; bend = kept;
      vec3 grit = skin(${layer.granite}, vec2(.34), 1.2 * near), tar = bend;
      bend = mix(mix(laid, tar, tarred), turf, leafy);
      diffuseColor.rgb *= 1.0 + near * (leafy * blade.r * 1.7 + (1.0 - leafy) * mix(slab.r * .95, grit.r * 1.5, tarred)) + .16 * leafy * (soft(spot.xz * .9) - .5) - .10 * tarred * soft(spot.xz * 1.7) * near;
      rough = mix(mix(.86, 1.0, tarred), 1.0, leafy) * (1.0 - .25 * slab.r);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .95) * (1.0 + .75 * (1.0 - night)) * (.96 + .08 * soft(spot.xz * 30.0)), snowed);`;
  // 벽 아랫단의 흙때와 빗물 자국
  const grime = 'diffuseColor.rgb *= 1.0 - .20 * smoothstep(.34, .0, spot.y) * (.45 + .55 * soft(vec2(spot.x + spot.z, spot.y) * vec2(5.0, 9.0)));';
  const stony = (size, tone, bump) => `{ vec3 g = skin(${layer.granite}, vec2(${size.toFixed(2)}), ${bump.toFixed(2)}); diffuseColor.rgb *= 1.0 + g.r * ${tone.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, .98, .93), soft(spot.xz * 3.0 + spot.y * 2.0)); rough = 1.0 - .5 * g.r; }`;
  const plaster = (size, tone, bump = .5) => `{ vec3 g = skin(${layer.panel}, vec2(${size.toFixed(2)}), ${bump.toFixed(2)}); diffuseColor.rgb *= 1.0 + g.r * ${tone.toFixed(2)}; rough = 1.0 - g.r; } ${grime}`;
  const relief = Object.assign(new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1), { needsUpdate: true });
  const wear = {
    plan: make('plan', { roughness: .95 }, { nook: false, color: grain }),
    wall: make('wall', { color: 0xe9e8e2, roughness: .6 }, { uv: true, color: plaster(1.1, 1.3) }), tower: make('tower', { color: 0xe4e8e8, roughness: .5 }, { uv: true, color: plaster(1.1, 1.0) }),
    trim: make('trim', { color: 0xf1f0ea, roughness: .62 }, { snow: .5, color: plaster(.8, 1.4, .7) }), deck: make('deck', { color: 0xd8d8d2, roughness: .72 }, { color: plaster(.8, 1.6, .9) }),
    rail: make('rail', { color: 0xbcd3d6, transparent: true, opacity: .30, depthWrite: false, side: THREE.DoubleSide, roughness: .12 }, { nook: false }),
    book: make('book', { color: 0xdfe5e6, roughness: .42, side: THREE.DoubleSide }, { snow: .35, color: plaster(1.2, 1.2) }),
    sand: make('sand', { color: 0xffffff, roughness: 1 }, { snow: .45, color: `{ vec3 g = wrap(${layer.granite}, .8, .9); float damp = smoothstep(-.18, -.42, spot.y); diffuseColor.rgb = mix(vec3(.62, .52, .36), vec3(.27, .24, .17), damp) * (.86 + .28 * soft(spot.xz * 5.0)) * (1.0 + g.r * 1.1); rough = mix(1.0, .55, damp); }` }),
    // 잎은 겹겹이 포갠 무늬를 입히고, 가장자리는 잎 모양대로 뜯어 낸다
    tree: make('tree', { color: 0xffffff, roughness: .95 }, { nook: false, snow: .5, color: `if (vUv.x > .01) { vec3 g = wrap(${layer.leaf}, .42, 1.5); float edge = dot(normalize(vViewPosition), normalize(vNormal)); if (edge < .30 + g.r * 1.1 && length(vViewPosition) < 34.0) discard;
      diffuseColor.rgb *= mix(vec3(.075, .15, .04), vec3(.31, .44, .13), smoothstep(.42, 1.12, vUv.x)) * (.80 + .4 * soft(spot.xz * 7.0 + spot.y * 5.0)) * (1.0 + g.r * 2.4); } else { vec3 g = wrap(${layer.lacquer}, .22, 1.6); diffuseColor.rgb = vec3(.20, .13, .08) * (1.0 + g.r * 3.0); }`, uv: true }),
    pine: make('pine', { color: 0xffffff, roughness: .95, side: THREE.DoubleSide }, { nook: false, snow: .42, color: `if (vUv.x > .01) { vec3 g = wrap(${layer.grass}, .30, 1.6); if (length(vViewPosition) < 34.0 && g.r < -.10 + .16 * soft(spot.xz * 16.0)) discard; diffuseColor.rgb *= mix(vec3(.035, .10, .045), vec3(.14, .27, .11), smoothstep(.4, 1.4, vUv.x)) * (1.0 + g.r * 2.2); } else diffuseColor.rgb = vec3(.17, .11, .07);`, uv: true })
  };
  wear.shrub = wear.hedge = wear.tree;
  // 잎마다 색이 구워져 있다. 앞에서 그늘로 읽고 나눠 둔 색을 되돌린다
  wear.grove = make('grove', { color: 0xffffff, roughness: .92, side: THREE.DoubleSide }, { snow: .6, color: 'shade3 = vec3(1.0); diffuseColor.rgb *= max(vColor.rgb, vec3(.05));' });
  Object.assign(wear, {
    rock: make('rock', { color: 0x6d6a5c, roughness: 1 }, { color: `{ vec3 g = wrap(${layer.rock}, 3.2, 1.3); diffuseColor.rgb *= (.62 + .6 * soft(spot.xz * .8 + spot.y * .5)) * (1.0 + g.r * 2.4); }` }),
    wood: make('wood', { color: 0x9a7650, roughness: .9 }, { snow: .4, color: `{ vec3 g = skin(${layer.plank}, vec2(1.1), 1.0); diffuseColor.rgb *= 1.0 + g.r * 1.7; }` }),
    pile: make('pile', { color: 0x6b5138, roughness: .95 }, { color: `{ vec3 g = skin(${layer.lacquer}, vec2(.3), 1.2); diffuseColor.rgb *= (1.0 + g.r * 2.4) * (.55 + .45 * smoothstep(-.5, .1, spot.y)); }` }), stone: make('stone', { color: 0xc9c4b6, roughness: .9 }, { snow: .35, color: stony(.42, 1.0, .9) + grime }),
    door: make('door', { color: 0x2c4a50, roughness: .25 }, { uv: true }), sign: make('sign', { color: 0xffffff, roughness: .6 }, { nook: false, uv: true }),
    panel: make('panel', { color: 0xf6dccd, roughness: .8 }, { uv: true }), fins: make('fins', { color: 0x20262a, roughness: .3 }, { uv: true }), grid: make('grid', { color: 0xeceae4, roughness: .7 }, { uv: true }),
    // 광화문과 동상, 관악산
    ashlar: make('ashlar', { color: 0xd8d2c5, roughness: .95 }, { snow: .4, color: `{ vec3 g = skin(${layer.ashlar}, vec2(.76, .60), 1.5); diffuseColor.rgb *= 1.0 + g.r * 1.45; ${coarse ? '' : `vec3 s = skin(${layer.granite}, vec2(.31), .5); diffuseColor.rgb *= 1.0 + s.r * .7;`}
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, .98, .84), smoothstep(.35, .8, soft(vec2(spot.x + spot.z, spot.y) * vec2(2.6, 6.6)))); } ${grime}` }),
    tile: make('tile', { color: 0x565e63, roughness: .62, side: THREE.DoubleSide }, { uv: true, color: `{ vec3 g = lined(${layer.tile}, vec2(vUv.x / .46, vUv.y * .62), 1.7); diffuseColor.rgb *= (1.0 + g.r * 2.3) * (.9 + .2 * soft(vUv * 7.0)); rough = 1.0 - g.r;
      ${snowy ? `float lying = soft(spot.xz * 1.1) * .55 + soft(spot.xz * 3.3) * .3 + soft(spot.xz * 11.0) * .15, sunk = smoothstep(.12, -.22, g.r);      // 눈은 기와 골부터 메운다
      float snow1 = smoothstep(.0, .22, lying - .46 + .30 * (sunk - .5)) * smoothstep(.30, .55, abs(side.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .95) * (1.0 + .6 * (1.0 - night)), snow1 * .93 * smoothstep(0.0, .22, fallen)); rough = mix(rough, 1.5, snow1 * fallen);` : ''} }` }),
    ridge: make('ridge', { color: 0xd9d6cc, roughness: .9 }, { snow: .42, color: plaster(.5, 2.2, 1.0) }), pillar: make('pillar', { color: 0x8c2f22, roughness: .55 }, { color: `{ vec3 g = skin(${layer.lacquer}, vec2(.34), .9); diffuseColor.rgb *= 1.0 + g.r * 1.9; rough = 1.0 - g.r * 2.0; }` }),
    dancheong: make('dancheong', { color: 0xffffff, roughness: .72 }, { uv: true, color: `{ vec3 ink = texture(skins, vec3(vUv.x, vUv.y, ${layer.dancheong})).rgb; diffuseColor.rgb = pow(ink, vec3(2.2)); }` }),
    plaque: make('plaque', { color: 0xffffff, roughness: .6, side: THREE.DoubleSide, alphaTest: .35 }, { nook: false, uv: true }),
    // 파인 창이 있는 벽, 창틀 안쪽, 유리
    pink: make('pink', { color: 0xf6dccd, roughness: .82 }, { snow: .3, uv: true, color: `{ vec2 lay = vec2(vUv.x / .30, (1.0 - vUv.y) / .21), gap = min(fract(lay), 1.0 - fract(lay)) * vec2(.30, .21), soft1 = fwidth(lay); float seam = max(smoothstep(.008, .003, gap.x), smoothstep(.008, .003, gap.y)) * (1.0 - smoothstep(.12, .4, max(soft1.x, soft1.y)));
      vec3 g = skin(${layer.granite}, vec2(.36), .7), w = ${coarse ? 'vec3(0.0)' : `skin(${layer.panel}, vec2(1.3), .3)`};      // 작은 화면에서는 겹무늬를 하나 줄인다
      diffuseColor.rgb *= (.92 + .14 * bit(floor(lay))) * (1.0 + g.r * .75 + w.r * 1.5) * (1.0 - .38 * seam); } ${grime}` }),
    white: make('white', { color: 0xe9e7e0, roughness: .75 }, { snow: .3, color: plaster(1.0, 1.7, .6) }),
    reveal: make('reveal', { color: 0x9d978d, roughness: .9 }, { color: plaster(.6, 1.2, .5) }), pane: make('pane', { color: 0x1a2226, roughness: .16 }, { uv: true }), lume: make('lume', { color: 0xf6f0e0, roughness: .5 }, { nook: false }),
    // 동상의 청동과 비늘갑옷, 화강암. 솟은 데는 닳아 반들거리고 우묵한 데는 푸른 녹이 앉는다
    bronze: make('bronze', { color: 0x6f6a55, roughness: .42, metalness: .25 }, { snow: .16, color: `{ vec3 g = wrap(${layer.bronze}, .62, .9); float open1 = shade3.r, green = clamp(smoothstep(.02, .20, g.r) * .75 + .55 * smoothstep(.85, .45, open1) + .25 * smoothstep(.3, .8, side.y), 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + .35 * smoothstep(.86, 1.0, open1)), vec3(.19, .33, .28), green * .78) * (1.0 + g.r * .9); rough = 1.0 + .9 * green; }` }),
    // 광화문광장의 두 동상. 겉면의 굴곡(위 2/3)과 그늘(아래 1/3)을 statues.webp 한 장에서 읽는다
    ...(id === 'seoul' ? Object.fromEntries([['admiral', 0x6e5a43, .40, 'vec3(.12, .13, .105)', .40], ['king', 0xc58f5a, .40, 'vec3(.25, .15, .08)', .55]].map(([kind, color, roughness, dust, much]) => [kind, make(kind, { color, roughness, metalness: .3, normalMap: relief, normalMapType: THREE.ObjectSpaceNormalMap }, { snow: .12, nook: false, uv: true,
      color: `{ float open1 = texture2D(normalMap, vec2(vNormalMapUv.x * .5, vNormalMapUv.y * .5 + .66667)).r, deep = smoothstep(.80, .25, open1), worn = smoothstep(.86, 1.0, open1); vec3 g = wrap(${layer.bronze}, .62, .25); shade3 = mix(vec3(.26, .27, .30), vec3(1.0), open1);
        diffuseColor.rgb = mix(diffuseColor.rgb * (.88 + .34 * worn), ${dust}, clamp(deep * ${much.toFixed(2)} + smoothstep(.04, .22, g.r) * .22, 0.0, .8)) * (1.0 + g.r * .6); rough = 1.0 + .7 * deep - .12 * worn; }` })])) : {}),
    granite: make('granite', { color: 0xa9a294, roughness: .95 }, { snow: .5, color: id === 'seoul' ? `{ vec3 g = wrap(${layer.granite}, .36, 1.0); diffuseColor.rgb *= (1.0 + g.r * 1.1) * (.82 + .3 * soft(spot.xz * 7.0 + spot.y * 5.0)); }`
      : `{ vec3 g = wrap(${layer.rock}, 1.5, 1.4), s = wrap(${layer.granite}, .42, .8); float moss = smoothstep(.55, .85, soft(spot.xz * 1.9 + spot.y) * .6 + soft(spot.xz * 6.0) * .3 + .25 * side.y); diffuseColor.rgb *= (.72 + .45 * soft(spot.xz * 2.6 + spot.y * 2.0)) * (1.0 + g.r * 2.2 + s.r * .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .21, .08) * (1.0 + g.r * 2.0), moss * .6); }` }),
    dome: make('dome', { color: 0xf0f2f2, roughness: .4 }, { snow: .3, color: '{ vec2 lay = fract(vec2(spot.x - spot.z, spot.y) * 6.0); diffuseColor.rgb *= .84 + .16 * smoothstep(.02, .09, min(lay.x, lay.y)); }' }),
    paint: make('paint', { color: 0xffffff, roughness: .6, map: paints() }, { snow: .25, uv: true, color: `{ float ink = floor(vUv.x * 16.0); if (ink == 0.0 || ink == 4.0 || ink == 10.0) { vec3 g = skin(${layer.lacquer}, vec2(.30), .9); diffuseColor.rgb *= 1.0 + g.r * 2.2; } else if (ink == 5.0 || ink == 7.0 || ink == 8.0) rough = .7; else if (ink == 1.0 || ink == 14.0) diffuseColor.rgb *= .92 + .16 * soft(spot.xy * 60.0); if (ink == 11.0) rough = .2; }` }),
    cloth: make('cloth', { color: 0xffffff, roughness: .9, side: THREE.DoubleSide }, { nook: false, uv: true, color: '{ vec2 weave = vUv * vec2(260.0, 90.0); diffuseColor.rgb *= 1.0 - .10 * (abs(sin(weave.x * 3.14159)) * abs(sin(weave.y * 3.14159))) * (1.0 - smoothstep(.2, .6, fwidth(weave.y))); }', move: '\n{ float far1 = clamp(position.x / .78, 0.0, 1.0), loose = far1 * far1; transformed.z += loose * (.10 * sin(far1 * 7.0 - clock * 4.2 + position.y * 3.0) + .05 * sin(far1 * 13.0 - clock * 6.7)); transformed.y -= .06 * loose; }' }),
    gold: make('gold', { color: 0x94692f, roughness: .40, metalness: .35 }, { snow: .12, color: `{ vec3 g = wrap(${layer.bronze}, .7, .7); float open1 = shade3.r, dull = clamp(smoothstep(.02, .20, g.r) * .5 + .7 * smoothstep(.85, .40, open1), 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + .30 * smoothstep(.86, 1.0, open1)), vec3(.26, .19, .09), dull * .75) * (1.0 + g.r * .5); rough = 1.0 + .8 * dull; }` }), mast: make('mast', { color: 0xc9ced0, roughness: .6 }),
    hill: make('hill', { color: 0xffffff, roughness: 1 }, { nook: false, color: `{ ${near} ${footing} float patchy = soft(spot.xz * .9) * .5 + soft(spot.xz * 3.1 + spot.y) * .3 + soft(spot.xz * 9.0) * .2, steep = 1.0 - side.y, bare1 = smoothstep(.60, .70, patchy + .030 * spot.y + .60 * (steep - .25));
      vec3 kept = bend, blade = wrap(${layer.grass}, .60, 1.2 * near), turf = bend; bend = kept; vec3 g = wrap(${layer.rock}, 2.6, 1.5), stone1 = bend; bend = mix(turf, stone1, bare1);
      vec3 wood = mix(vec3(.13, .19, .07), vec3(.28, .33, .12), patchy) * (1.0 + 1.8 * near * blade.r), crag = vec3(.40, .38, .34) * (.7 + .5 * soft(spot.xz * 1.6 + spot.y * vec2(.9, -.7))) * (1.0 + g.r * 1.9);
      diffuseColor.rgb = mix(wood, crag, bare1);
      ${snowy ? `float lying = soft(spot.xz * .8) * .5 + soft(spot.xz * 3.7) * .3 + soft(spot.xz * 12.0) * .2, snow1 = smoothstep(.0, .13, lying - .36 - (bare1 * g.r + (1.0 - bare1) * blade.r) * .9 * near - .55 * smoothstep(.22, .55, steep));      // 바위 틈과 풀 사이에 쌓이고 가파른 데는 드러난다
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .95) * (1.0 + .75 * (1.0 - night)), snow1 * .94 * smoothstep(0.0, .22, fallen)); bend *= 1.0 - .75 * snow1 * fallen;` : ''} }` }),
    lamp: make('lamp', { color: 0x4a5558, roughness: .6, side: THREE.DoubleSide }, { nook: false }), glow: make('glow', { color: 0xf4eee0, roughness: .5 }, { nook: false })
  });

  // 섬 둘레의 얕은 바다와 하얀 물결
  const surf = (shore, sea) => {
    const n = shore.length, rows = [1.03, 1.055, 1.09, 1.17], points = [], at = [], order = [];
    rows.forEach((k, row) => shore.forEach(([x, z], i) => { points.push(x * k, sea, z * k); at.push(row / 3, i / n); }));
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = r * n + i, b = r * n + j; order.push(a, b, a + n, b, b + n, a + n); }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); geometry.setIndex(order);
    const ring = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
      vertexShader: 'varying vec2 at; varying vec3 spot; varying float far; void main() { at = uv; spot = position; vec4 p = modelViewMatrix * vec4(position, 1.0); far = length(p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform vec3 haze, horizon; uniform float night, clock; varying vec2 at; varying vec3 spot; varying float far;${noise}
        void main() { float wave = at.x * 3.0 + .5 * soft(spot.xz * .7) + .3 * soft(spot.xz * 2.6 + clock * .2);
          float line = smoothstep(.16, .0, abs(fract(wave * .8 - clock * .07) - .5)) * smoothstep(1.0, .25, at.x), wash = smoothstep(.62, .20, wave);
          float foam = clamp(max(line * .55, wash) * (.55 + .7 * soft(spot.xz * 5.0)), 0.0, 1.0);
          vec3 water = mix(vec3(.10, .36, .38) * (1.0 - .8 * night), vec3(.86, .93, .94) * (1.0 - .72 * night), foam);
          gl_FragColor = vec4(mix(water, haze, .40 * smoothstep(70.0, 300.0, far)), max(foam * .85, .42 * smoothstep(1.0, .1, at.x)));
          #include <colorspace_fragment>
        }` }));
    ring.renderOrder = 2; ring.name = 'gov-surf';
    return ring;
  };

  const touch = new THREE.Mesh(new THREE.CylinderGeometry(isle.reach * .72, isle.reach * .72, 9, 20), new THREE.MeshBasicMaterial({ visible: false }));
  touch.position.y = 4; root.add(touch);

  let ready = false, asked = false, detailed = false, shown = null, groves = null, pools = null;
  const dress = (scene, fine) => {
    const group = new THREE.Group(), samples = {};
    scene.updateMatrixWorld(true);
    scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const kind = mesh.material.name; mesh.material.dispose(); mesh.material = wear[kind] ?? wear.trim;
      if (mesh.material.vertexColors && !mesh.geometry.attributes.color) mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(mesh.geometry.attributes.position.count * 3).fill(255), 3, true));      // 먼 모습에는 구운 그늘이 없다
      if (['tree', 'pine', 'shrub', 'lamp', 'glow'].includes(kind)) { samples[kind] = mesh; return; }
      mesh.castShadow = fine && !['sand', 'rail', 'rock', 'sign', 'door', 'pane', 'reveal', 'plaque', 'lume'].includes(kind); mesh.receiveShadow = kind !== 'rail';
    });
    for (const mesh of Object.values(samples)) mesh.removeFromParent();
    group.add(scene); return { group, samples };
  };
  const change = group => { if (shown) root.remove(shown); shown = group; root.add(group); ready = true; };
  // 정수로 압축된 좌표를 풀어 심을 수 있는 모양으로 바꾼다
  const plain = mesh => {
    const { position, normal, uv } = mesh.geometry.attributes, geometry = new THREE.BufferGeometry(), p = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const points = [], ups = [], at = [];
    for (let i = 0; i < position.count; i++) { points.push(...p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)); ups.push(...p.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()); at.push(uv.getX(i), uv.getY(i)); }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(ups, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); geometry.setIndex(mesh.geometry.index.clone());
    return geometry;
  };
  // 부처 이름을 한 장에 써 두고 현관마다 한 줄씩 쓴다
  const signs = doors => {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
    canvas.width = 640; canvas.height = 24 * 90;
    doors.forEach(({ id }, i) => {
      pen.fillStyle = '#17463a'; pen.fillRect(0, i * 90, 640, 90);
      pen.fillStyle = '#ffffff'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
      pen.font = "700 56px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif"; pen.fillText(sites.find(site => site.id === id)?.name ?? '', 320, i * 90 + 48, 600);
    });
    const map = new THREE.CanvasTexture(canvas);
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 });
    wear.sign.map = map; wear.sign.needsUpdate = true;
    // 새김글씨 한 장. 자리는 scripts/blender/gov.py의 letters와 같다. 광화문 현판은 검은 바탕에 금빛 글씨로 오른쪽에서 왼쪽으로 읽는다
    const board = document.createElement('canvas'), brush = board.getContext('2d'); board.width = board.height = 512;
    brush.fillStyle = '#12100e'; brush.fillRect(0, 0, 384, 154); brush.strokeStyle = '#7d2a1f'; brush.lineWidth = 10; brush.strokeRect(5, 5, 374, 144);
    brush.fillStyle = '#dcb45a'; brush.textAlign = 'center'; brush.textBaseline = 'middle'; brush.font = "900 104px 'Nanum Myeongjo', AppleMyungjo, Batang, 'Noto Serif KR', serif";
    [...'門化光'].forEach((letter, i) => brush.fillText(letter, 78 + i * 114, 82));
    brush.font = "800 84px 'Nanum Myeongjo', AppleMyungjo, Batang, 'Noto Serif KR', serif"; brush.fillStyle = '#4a463e'; brush.fillText('세종대왕', 192, 212, 370);
    brush.font = "800 66px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif"; brush.fillStyle = '#23302e'; brush.fillText(isle.name, 192, 320, 372);
    brush.font = "900 54px 'Nanum Myeongjo', AppleMyungjo, Batang, 'Noto Serif KR', serif"; brush.fillStyle = '#f0c665'; brush.strokeStyle = '#2c2112'; brush.lineWidth = 7; brush.lineJoin = 'round'; [...'忠武公李舜臣將軍像'].forEach((letter, i) => { brush.strokeText(letter, 452, 32 + i * 56); brush.fillText(letter, 452, 32 + i * 56); });
    wear.plaque.map = Object.assign(new THREE.CanvasTexture(board), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 }); wear.plaque.needsUpdate = true;
  };
  // 국기게양대의 천: 가운데는 태극기, 양옆은 정부 깃발
  const hoist = flags => {
    if (!flags?.length) return;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 341;
    drawFlag(pen, 512, 341);
    pen.save(); pen.translate(512, 0); pen.fillStyle = '#fff'; pen.fillRect(0, 0, 512, 341); pen.translate(256, 140); pen.rotate(-.5);
    for (const [ink, from] of [['#cd2e3a', Math.PI], ['#0047a0', 0]]) { pen.fillStyle = ink; pen.beginPath(); pen.arc(0, 0, 84, from, from + Math.PI); pen.fill(); }
    pen.fillStyle = '#cd2e3a'; pen.beginPath(); pen.arc(-42, 0, 42, 0, Math.PI * 2); pen.fill(); pen.fillStyle = '#0047a0'; pen.beginPath(); pen.arc(42, 0, 42, 0, Math.PI * 2); pen.fill(); pen.restore();
    pen.fillStyle = '#1b2a4a'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = "800 52px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif"; pen.fillText('대한민국정부', 768, 284);
    wear.cloth.map = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    for (const [x, z, yaw, tall, kind] of flags) {
      const sheet = new THREE.PlaneGeometry(.78, .52, 14, 5).translate(.40, 0, 0), { uv } = sheet.attributes, half = Float32Array.from(uv.array);
      for (let i = 0; i < half.length; i += 2) half[i] = (half[i] + kind) / 2;
      sheet.setAttribute('uv', new THREE.BufferAttribute(half, 2));
      const cloth = new THREE.Mesh(sheet, wear.cloth); cloth.position.set(x, tall - .30, z); cloth.rotation.y = yaw; cloth.castShadow = true; groves.add(cloth);
    }
  };
  // 차나 헬기가 지나간 나무는 그쪽으로 눕고, 조종을 마치면 다시 선다
  const woods = [], fallen = new Map(), lean = new THREE.Vector3(), place = new THREE.Matrix4(), turn = new THREE.Quaternion(), tip = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), scale = new THREE.Vector3();
  const chanceOf = (x, z) => Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1;
  function setTree(many, i, [x, z, size, , y = 0], down = 0, way = 0) {
    const chance = chanceOf(x, z);
    turn.setFromAxisAngle(up, chance * 6.28).premultiply(tip.setFromAxisAngle(lean.set(Math.cos(way), 0, -Math.sin(way)), down * 1.45));
    many.setMatrixAt(i, place.compose(at.set(x, y + .03 * down, z), turn, scale.set(size, size * (.9 + chance * .25), size)));
  }
  function knock(body, reach, dt) {
    let hit = 0;
    if (body && ground) {
      const u = body.x - centreAt.x, w = body.z - centreAt.z;
      woods.forEach(({ many, spots }) => spots.forEach((tree, i) => {
        const du = tree[0] - u, dw = tree[1] - w;
        if (Math.abs(body.y - (tree[4] ?? 0)) > .7 || Math.abs(du) > 1.2 || Math.abs(dw) > 1.2 || fallen.has(tree) || Math.hypot(du, dw) > reach) return;
        fallen.set(tree, { many, i, down: 0, speed: 1.4 + Math.min(3, Math.abs(body.speed) * .4), way: Math.atan2(du + Math.sin(body.yaw) * Math.sign(body.speed || 1) * .5, dw + Math.cos(body.yaw) * Math.sign(body.speed || 1) * .5) });
        ground.trunk(tree[0], tree[1], false); hit++;
      }));
    }
    for (const [tree, fall] of fallen) {
      if (fall.down >= 1 && fall.speed === 0) continue;
      fall.speed += (fall.down < 1 ? 5 : 0) * dt; fall.down += fall.speed * dt;
      if (fall.down >= 1) { fall.down = 1; fall.speed = fall.speed > 1 ? -fall.speed * .22 : 0; }
      setTree(fall.many, fall.i, tree, fall.down, fall.way); fall.many.instanceMatrix.needsUpdate = true;
    }
    return hit;
  }
  function raise() {
    for (const [tree, { many, i }] of fallen) { setTree(many, i, tree); many.instanceMatrix.needsUpdate = true; ground.trunk(tree[0], tree[1], true); }
    fallen.clear();
  }
  const light = (mesh, kind, lamps) => {
    const many = new THREE.InstancedMesh(plain(mesh), wear[kind], lamps.length);
    lamps.forEach(([x, z, yaw], i) => many.setMatrixAt(i, place.compose(at.set(x, 0, z), turn.setFromAxisAngle(up, yaw), scale.set(1, 1, 1))));
    many.castShadow = kind === 'lamp'; groves.add(many);
  };
  // 밤에 가로등 밑이 둥글게 밝아진다. 조명을 늘리지 않고 바닥에 빛을 덧그린다
  const glade = lamps => {
    const flat = new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2);
    pools = new THREE.InstancedMesh(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float night; varying vec2 at; void main() { float k = max(0.0, 1.0 - dot(at, at)); gl_FragColor = vec4(vec3(1.0, .74, .40) * k * k * .42 * night, 1.0); }' }), lamps.length);
    lamps.forEach(([x, z, yaw], i) => pools.setMatrixAt(i, place.compose(at.set(x + Math.sin(yaw) * .32, .03, z + Math.cos(yaw) * .32), turn.identity(), scale.set(1, 1, 1))));
    pools.renderOrder = 1; groves.add(pools);
  };
  const plant = (mesh, kind, spots) => {
    if (!spots.length) return;
    const many = new THREE.InstancedMesh(mesh.isBufferGeometry ? mesh : plain(mesh), wear[kind], spots.length), hue = new THREE.Color();
    spots.forEach((spot, i) => {
      const [x, z, size, y] = spot, chance = chanceOf(x, z);
      if (kind === 'shrub') many.setMatrixAt(i, place.compose(at.set(x, y, z), turn.setFromAxisAngle(up, chance * 6.28), scale.setScalar(size))); else setTree(many, i, spot);
      if (kind === 'grove') many.setColorAt(i, hue.setHSL(.10 + .08 * chance, .16, .82 + .14 * chanceOf(z, x))); else many.setColorAt(i, chance > .86 ? hue.setRGB(1.5, 1.05, .7) : hue.setRGB(.85 + chance * .35, .9 + chance * .25, .85));
    });
    if (kind !== 'shrub') woods.push({ many, spots });
    many.castShadow = true; many.receiveShadow = true; many.frustumCulled = false; groves.add(many);
  };
  // 땅과 현관 자리는 작은 배치표 하나에 있다. 섬으로 갈 수 있게 되는 순간 먼저 받는다
  let ground = null, plan = null, reading = null;
  const survey = () => reading ??= fetch(new URL(`../assets/${id}-plan.json`, import.meta.url)).then(reply => reply.ok ? reply.json() : Promise.reject(new Error(reply.status))).then(found => {
    for (const kind of ['trees', 'shrubs', 'lamps']) found[kind] = offBridge(isle, found[kind]);      // 다리가 닿는 자리는 비운다
    ground = createIsleGround(found); plan = found; onPlan(found); return found;
  }).catch(error => { reading = null; console.warn(isle.name, '섬 배치표를 불러오지 못했습니다.', error); throw error; });
  // 자세한 모습은 처음 다가갈 때 받는다
  const detail = () => {
    if (asked) return;
    asked = true;
    Promise.all([loadModel(`${id}-island.glb`), survey().then(async found => { await breathe(); return found; }), picture(id === 'sejong' && coarse ? 'sejong-mid' : `${id}-ground`), surfaces(renderer, coarse, breathe), picture(`${id}-shade`).catch(() => null), id === 'seoul' && Promise.all([loadModel('statues.glb'), picture('statues', carving, coarse ? { resizeWidth: 1024, resizeHeight: 768, resizeQuality: 'high' } : {})]).catch(error => { console.warn('동상을 불러오지 못했습니다.', error); return null; })]).then(async ([scene, layout, map, skins, foot, statues]) => {
      await breathe();
      if (foot) { foot.colorSpace = THREE.NoColorSpace; shared.foot.value = foot; shared.broad.value = layout.span ?? 80; }
      if (skins) shared.skins.value = skins;
      if (statues) {
        const [figures, carved] = statues; carved.colorSpace = THREE.NoColorSpace; renderer.initTexture(carved);
        for (const kind of ['admiral', 'king']) wear[kind].normalMap = carved;
        scene.add(figures); await breathe();
      }
      const { group, samples } = dress(scene, true);
      await breathe();
      groves = new THREE.Group();
      const timbers = await groveTrees(), broad = layout.trees.filter(tree => !tree[3]), needle = layout.trees.filter(tree => tree[3]);
      if (timbers) {
        plant(timbers.zelkova, 'grove', broad); await breathe();
        for (const [k, kind] of ['pine', 'fir'].entries()) plant(timbers[kind], 'grove', needle.filter(([x, z]) => +(chanceOf(z, x) > .6) === k));
      } else { plant(samples.tree, 'tree', broad); plant(samples.pine, 'pine', needle); }
      await breathe();
      plant(samples.shrub, 'shrub', layout.shrubs);
      await breathe();
      const heads = spotsOf(plain(samples.glow));
      light(samples.lamp, 'lamp', layout.lamps); light(samples.glow, 'glow', layout.lamps); glade(layout.lamps); addHalos(groves, layout.lamps.flatMap(([x, z, yaw]) => heads.map(([u, v, w]) => [x + u * Math.cos(yaw) + w * Math.sin(yaw), v, z - u * Math.sin(yaw) + w * Math.cos(yaw)])), 1.1);
      signs(layout.doors); hoist(layout.flags); renderer.initTexture(wear.sign.map);
      await breathe();
      renderer.initTexture(map);
      await breathe();
      group.add(groves, surf(layout.shore, -.365));
      group.position.copy(root.position);
      await renderer.compileAsync(group, camera, stageScene);
      group.position.set(0, 0, 0);
      wear.plan.map?.dispose(); wear.plan.map = map;
      change(group); detailed = true;
    }).catch(error => { asked = false; console.warn(isle.name, '섬 모형을 불러오지 못했습니다.', error); });
  };
  // 먼 모습. 과천·서울은 본섬의 모형들이 다 온 뒤에 온다
  loadModel(`${id}-far.glb`).then(scene => { if (!ready) change(dress(scene, false).group); }).catch(error => console.warn(isle.name, '섬 먼 모형을 불러오지 못했습니다.', error)).then(() => picture(`${id}-far`))
    .then(map => { if (!wear.plan.map) { wear.plan.map = map; wear.plan.needsUpdate = true; } }).catch(() => console.warn(isle.name, '섬 바닥 그림을 불러오지 못했습니다.'));

  const middle = new THREE.Vector3();
  return {
    isle, root, touch, sites, prepare: detail,
    get ready() { return ready; }, get detailed() { return detailed; },
    // 카메라가 바라보는 자리가 이 섬인가
    near(target) { root.getWorldPosition(middle); return Math.hypot(target.x - middle.x, target.z - middle.z) < isle.reach; },
    centre(out) { return root.getWorldPosition(out); },
    survey, knock, raise,
    get ground() { return ground; }, get plan() { return plan; },
    update(time, camera, night, under = false) {
      shared.hazy.value = under ? 0 : .4;
      const { top, bottom } = sky.material.uniforms;
      shared.zenith.value.copy(top.value); shared.horizon.value.copy(bottom.value); shared.haze.value.copy(tint.copy(bottom.value).convertLinearToSRGB());
      shared.night.value = night; shared.clock.value = reducedMotion.matches ? 0 : time;
      camera.getWorldPosition(eye); root.getWorldPosition(middle);
      const away = Math.hypot(eye.x - middle.x, eye.z - middle.z);
      if (away < isle.reach + 58) detail();
      if (groves) groves.visible = away < isle.reach + 78;
      if (pools) pools.visible = night > .02 && !under;
    }
  };
}

// 청사 섬을 보는 동안에는 그림자를 만드는 빛을 그쪽으로 옮긴다. 조명 수는 그대로다. 걸을 때는 둘레만 또렷하게 비춘다.
let shaded = '';
const lit = new THREE.Vector3();
export function shadeIsles(sun, island, focus = null) {
  const { camera } = sun.shadow, mode = island ? focus ? 'near' : island.isle.id : '';
  if (mode !== shaded) {
    shaded = mode;
    const wide = island?.isle.whole;
    Object.assign(camera, mode === 'near' ? { left: -17, right: 17, top: 14, bottom: -14, near: 4, far: 170 } : mode ? { left: -wide, right: wide, top: wide * .83, bottom: -wide * .83, near: 4, far: 190 }
      : { left: -28, right: 28, top: 18, bottom: -16, near: 4, far: 80 });
    camera.updateProjectionMatrix();
    if (!mode) { sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld(); }
  }
  if (!island) return;
  island.centre(lit);
  if (focus) { lit.x += Math.round((focus.x - island.isle.at.x) / 4) * 4; lit.z += Math.round((focus.z - island.isle.at.z) / 4) * 4; }
  sun.position.normalize().multiplyScalar(90).add(lit);
  sun.target.position.copy(lit); sun.target.updateMatrixWorld();
}
