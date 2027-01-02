import * as THREE from 'three';
import { dry } from './seasons.js?v=1';
import { snowOrigin } from './christmas.js?v=new-year';

// 지도 전체의 빛과 겉면. 광원이나 그림 파일을 늘리지 않고 재질 안에서 셈한다.
//  하늘빛   모든 재질이 하늘과 땅을 은은하게 비추고, 해를 등진 면에도 하늘의 빛이 닿는다
//  벽       돌 이음매, 돌마다 다른 빛깔, 빗물 자국, 밤에 아래에서 비추는 조명
//  땅과 바위 얼룩진 잔디와 거친 돌결
//  불빛 번짐과 바닥 그늘

// 하늘빛: 수평선의 색은 안개색(언제나 켜져 있다)에서, 세기는 반구 조명에서 읽으므로 날씨와 시각을 저절로 따라간다.
// 안개색은 화면에 쓰는 값이라 계산하기 전에 선형으로 바꾼다.
export const skyLight = /* glsl */`
#if defined( RE_IndirectSpecular ) && defined( USE_FOG ) && NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0
{
  vec3 skyRim = pow(fogColor, vec3(2.2)), skyTop = skyRim * vec3(.36, .62, .86);
  float skyDay = smoothstep(.50, .76, fogColor.g);
  vec3 skyOut = inverseTransformDirection(geometryNormal, viewMatrix), sunAt = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
  vec3 skyAcross = normalize(vec3(-sunAt.x, .30, -sunAt.z) + vec3(0.0, .0, .001));
  float skyOpen = .5 + .5 * dot(skyOut, skyAcross);
  irradiance += hemisphereLights[0].skyColor * vec3(1.06, 1.0, .92) * skyOpen * skyOpen * mix(.30, 2.05, skyDay);
  vec3 skyRay = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  float skySoft = .05 + .75 * material.roughness;
  vec3 skySeen = mix(skyRim * .88, skyTop, smoothstep(.05, .75, skyRay.y));
  float skyShare = mix(.28, 1.0, smoothstep(.05, .30, material.specularColor.g));   // 물과 칠한 면은 비스듬히 볼 때 하얗게 뜨지 않게 덜 비춘다
  radiance += skyShare * mix(skyRim * vec3(.34, .36, .32), skySeen, smoothstep(-skySoft, skySoft, skyRay.y + .03));
}
#endif
`;
const marked = '// sky-light';
if (!THREE.ShaderChunk.lights_fragment_end.includes(marked))
  THREE.ShaderChunk.lights_fragment_end = `${marked}\n${skyLight}\n${THREE.ShaderChunk.lights_fragment_end}`;

// 얼룩무늬 한 장. 점마다 셈하면 잔디가 화면을 채울 때 느려져, 처음에 64칸이 되풀이되는 256×256 그림으로 구워 두고 읽는다.
export function bakeNoise(cells = 64, each = 4) {
  const size = cells * each, out = new Uint8Array(size * size), at = (x, y) => Math.abs(Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + 1.3) * 43758.5453) % 1, ease = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = Math.floor(x / each), j = Math.floor(y / each), u = ease((x % each) / each), v = ease((y % each) / each);
    out[y * size + x] = 255 * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
  }
  return out;
}
const speckle = Object.assign(new THREE.DataTexture(bakeNoise(), 256, 256, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
const noise = /* glsl */`
  uniform sampler2D speckle;
  float skinHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float skinNoise(vec2 p) { return texture2D(speckle, p / 64.0).r; }`;
// 밤의 세기(0~1). src/map-environment.js가 가로등과 함께 바꾼다.
export const nightPower = { value: 0 };

// 앞서 덧씌운 눈·숲 무늬는 그대로 두고 그 밑에 겉면을 더한다. 좌표는 섬을 기준으로 해 섬이 떠나도 무늬가 흐르지 않는다.
function addSkin(material, key, { color = '', glow = '', bend = '' }, uniforms = {}) {
  if (material.userData.skin || !material.isMeshStandardMaterial) return material;
  material.userData.skin = key;
  material.userData.dressed = true;                            // 복제할 때 keepDressing이 함께 옮긴다
  const before = material.onBeforeCompile, was = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { skinOrigin: snowOrigin, nightPower, speckle: { value: speckle } }, uniforms);
    // 꼭짓점마다 넘기는 값이 늘면 그래픽 칩의 한도를 넘어 갑자기 느려진다. 그래서 자리도 방향도 화면의 좌표에서 거꾸로 셈한다.
    const declared = Object.entries(uniforms).map(([name, { value }]) => `uniform ${value.isColor || value.isVector3 ? 'vec3' : value.isVector2 ? 'vec2' : 'float'} ${name};`).join(' ');
    shader.fragmentShader = `uniform float nightPower; uniform vec3 skinOrigin; ${declared}\n${noise}\n` + shader.fragmentShader
      .replace('void main() {', 'void main() {\nvec3 skinAt = (-vViewPosition - viewMatrix[3].xyz) * mat3(viewMatrix) - skinOrigin, skinOut = cross(dFdx(skinAt), dFdy(skinAt)) + vec3(0.0, 0.0, 1e-12);')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bend}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`);
  };
  material.customProgramCacheKey = () => `${was}|skin-${key}`;
  return material;
}

// 건물마다 조금씩 다른 돌: 빛깔, 돌 한 장의 크기, 이음매의 짙기, 빗물 자국. 백악관은 칠한 벽이라 이음매가 거의 없다.
export const wallLooks = {
  assembly: { tint: [1.0, .99, .965], block: [.40, .20], seam: .26, stain: .9 },
  supreme: { tint: [1.01, .975, .93], block: [.34, .17], seam: .30, stain: 1 },
  constitutional: { tint: [.99, .965, .95], block: [.36, .18], seam: .30, stain: .9 },
  prosecution: { tint: [1.01, .985, .94], block: [.36, .18], seam: .26, stain: .8 },
  police: { tint: [.95, .98, 1.02], block: [.46, .31], seam: .20, stain: .5 },
  nkcabinet: { tint: [.97, .95, .90], block: [.50, .25], seam: .24, stain: 1.3 },
  bluehouse: { tint: [1.0, .985, .95], block: [.32, .16], seam: .24, stain: .7 },
  whitehouse: { tint: [1.0, 1.0, .985], block: [.30, .15], seam: .07, stain: .5 }
};
const walls = new Set(['pier', 'stone', 'trim', 'wall', 'body', 'annex', 'end', 'seam', 'band', 'cap', 'bracket', 'gable']);
const roofs = new Set(['dome', 'rib', 'tile', 'ridge', 'roof', 'eave', 'mullion']);
const along = `vec3 skinN = normalize(skinOut); float flat1 = smoothstep(.55, .85, abs(skinN.y)); vec3 run1 = abs(skinN.y) > .7 ? vec3(1, 0, 0) : normalize(vec3(skinN.z, 0.0, -skinN.x));
  vec2 lay = vec2(dot(skinAt, run1), abs(skinN.y) > .7 ? skinAt.z : skinAt.y);`;
const stonework = `{ ${along}
  float px = max(fwidth(lay.x), fwidth(lay.y)), near = 1.0 - smoothstep(.10, .42, px / block.y);
  vec2 cell = lay / block; cell.x += .5 * mod(floor(cell.y), 2.0);
  vec2 gap = min(fract(cell), 1.0 - fract(cell)) * block, brick = floor(cell);
  float joint = (1.0 - smoothstep(.0030, .0030 + px * 1.2, min(gap.x, gap.y))) * min(1.0, .0062 / px) * near;
  float cloud = skinNoise(lay * 1.3 + 7.0), fine = near > 0.0 ? skinNoise(lay * 26.0) : .5;
  float run2 = flat1 > .99 ? 0.0 : skinNoise(vec2(lay.x * 11.0, lay.y * .6));
  diffuseColor.rgb *= 1.07 * wallTint * (1.0 + (skinHash(brick) - .5) * .17 * near * step(.1, seam)) * (.93 + .13 * cloud) * (1.0 + (fine - .5) * .08 * near) * (1.0 - seam * 1.25 * joint);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.70, .70, .68), stain * .62 * smoothstep(.56, .88, run2) * (1.0 - flat1));
  diffuseColor.rgb *= 1.0 - .30 * smoothstep(.55, .02, skinAt.y) * (.5 + .5 * cloud) * (1.0 - flat1);
}`;
// 벽 밑의 등이 간격을 두고 위로 비춘다. 위로 갈수록 옅어지고 고르게 섞인다.
const uplight = `if (nightPower > 0.0) { ${along}
  float up1 = max(0.0, skinAt.y), cone = mix(.45 + .55 * pow(.5 + .5 * cos(lay.x * 6.2832 / 1.05), 1.6), .72, smoothstep(.2, 2.6, up1));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .70, .40) * nightPower * flood * (.16 + .84 * exp(-up1 / 2.1)) * cone * (1.0 - flat1);
}`;
const crown = 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .80, .55) * nightPower * flood;';

export function dressWall(material, building) {
  const look = wallLooks[building], { name } = material;
  if (!look) return material;
  if (walls.has(name)) return addSkin(material, 'wall', { color: stonework, glow: uplight }, {
    wallTint: { value: new THREE.Color(...look.tint) }, block: { value: new THREE.Vector2(...look.block) }, seam: { value: look.seam }, stain: { value: look.stain }, flood: { value: .58 } });
  if (roofs.has(name)) return addSkin(material, 'roof', { glow: crown }, { flood: { value: .22 } });
  return material;
}

// 한강 다리: 교각과 아치를 아래에서 비춘다.
export const dressSpan = material => addSkin(material, 'span', { glow: `if (nightPower > 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .76, .48) * nightPower * flood * (.35 + .65 * exp(-abs(skinAt.y - .3) / 1.1));` }, { flood: { value: .62 } });

// 잔디: 마른 정도와 밟힌 자리가 얼룩지고, 가까이서는 풀결이 보인다.
export const dressLawn = material => addSkin(material, 'lawn', { color: `{
  vec2 p = skinAt.xz; float far1 = length(vViewPosition), near = 1.0 - smoothstep(7.0, 30.0, far1);
  float broad = skinNoise(p * .31 + 3.0), patchy = skinNoise(p * 1.7 + 9.0), tuft = patchy;
  if (far1 < 46.0) tuft = mix(skinNoise(p * 9.0), .5, smoothstep(30.0, 46.0, far1));
  vec3 lush = ${dry ? 'vec3(.70, .84, .66)' : 'vec3(.80, .93, .74)'}, pale = ${dry ? 'vec3(1.10, 1.03, 1.02)' : 'vec3(1.13, 1.08, .96)'};
  diffuseColor.rgb *= mix(lush, pale, smoothstep(.28, .70, broad * .6 + patchy * .4)) * (.86 + .26 * tuft);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.74, .66, .60), smoothstep(.60, .80, (1.0 - broad) * .55 + patchy * .45) * .75);
  if (near > 0.0) diffuseColor.rgb *= 1.0 + near * (skinNoise(vec2(p.x * 62.0 + 3.0 * tuft, p.y * 24.0)) - .5) * .62;
}` });

// 바위: 얼룩과 실금, 이끼. 겉면의 높낮이로 빛을 흩트려 모난 면이 매끈하지 않게 한다. bare는 모래나 풀이 섞인 모형에서 돌만 고른다.
const rocky = bare => `float stoneMask = ${bare};
  vec3 stoneP = skinAt * stoneSize; float stoneNear = 1.0 - smoothstep(10.0, 46.0, length(vViewPosition));
  vec2 stoneU = vec2(stoneP.x + stoneP.z * .83, stoneP.y * 1.18 + stoneP.z * .61 - stoneP.x * .37);      // 비스듬히 펴면 어느 면에서도 늘어지지 않는다
  float stoneBig = skinNoise(stoneU * 2.1), stoneFine = skinNoise(stoneU * 9.0 + 5.0), stoneGrit = stoneNear > 0.0 ? skinNoise(stoneU * 31.0) : .5;
  float stoneCrack = smoothstep(.055, .0, abs(stoneBig - .5)) * smoothstep(.35, .6, stoneFine);
  diffuseColor.rgb *= mix(vec3(1.0), vec3((.74 + .48 * stoneBig) * (.84 + .32 * stoneFine) * (1.0 + (stoneGrit - .5) * .34 * stoneNear)) * (1.0 - .42 * stoneCrack), stoneMask);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.84, .92, .70), stoneMask * mossy * smoothstep(.52, .74, stoneBig * .6 + stoneFine * .4) * smoothstep(.1, .7, normalize(skinOut).y));
  float stoneHigh = (stoneBig * .9 + stoneFine * .42 + stoneGrit * .10 * stoneNear - .30 * stoneCrack) * .085 / stoneSize;`;
const rough = `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  vec3 lean = sign(det) * (dFdx(stoneHigh) * r1 + dFdy(stoneHigh) * r2);
  normal = normalize(mix(normal, normalize(abs(det) * normal - lean), stoneMask * stoneNear)); }`;
export const dressRock = (material, { size = 1, moss = 1, shore = false } = {}) => addSkin(material, shore ? 'shore' : 'rock',
  { color: rocky(shore ? '1.0 - smoothstep(.10, .20, diffuseColor.r - diffuseColor.b)' : '1.0'), bend: rough }, { stoneSize: { value: size }, mossy: { value: moss } });

// 겨울 느티나무는 푸른 잎 대신 바랜 갈잎을 달고 있다. 색은 0~1의 선형 값이다.
export function russetColor([r, g, b]) {
  if (!(g > r * 1.08 && g > b * 1.2)) return null;
  const light = .3 * r + .6 * g + .1 * b;
  return [light * 1.95, light * 1.36, light * .72];
}
export function russet(geometry, always = dry) {
  const color = geometry.attributes.color;
  if (!always || !color) return geometry;
  for (let i = 0; i < color.count; i++) {
    const next = russetColor([color.getX(i), color.getY(i), color.getZ(i)]);
    if (next) color.setXYZ(i, ...next.map(value => Math.min(1, value)));
  }
  color.needsUpdate = true;
  return geometry;
}

// ==== 등불 둘레에 번지는 빛. 등 모형의 면을 가까운 것끼리 묶어 자리를 찾고, 등의 자식으로 붙여 함께 움직인다.
export function lampSpots(points, reach = .3) {
  const found = [];
  for (const [x, y, z] of points) {
    const near = found.find(spot => Math.hypot(spot.x / spot.n - x, spot.y / spot.n - y, spot.z / spot.n - z) < reach);
    if (near) { near.x += x; near.y += y; near.z += z; near.n++; } else found.push({ x, y, z, n: 1 });
  }
  return found.map(({ x, y, z, n }) => [x / n, y / n, z / n]);
}
const halo = { uniforms: { nightPower, haze: { value: 0 }, tall: { value: 900 } } };
const haloMaterial = size => new THREE.ShaderMaterial({
  uniforms: { ...halo.uniforms, size: { value: size } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float size, tall, haze; varying float fade; void main() { vec4 view = modelViewMatrix * vec4(position, 1.0); float far1 = -view.z;
    gl_PointSize = clamp(size * (1.0 + haze) * tall * projectionMatrix[1][1] * .5 / far1, 0.0, 200.0); fade = smoothstep(1.5, 4.0, gl_PointSize) * smoothstep(.5, 2.0, far1);
    view.z += .12; gl_Position = projectionMatrix * view; }`,
  fragmentShader: `uniform float nightPower, haze; varying float fade; void main() { float r = length(gl_PointCoord - .5) * 2.0; if (r > 1.0) discard; float k = 1.0 - r;
    gl_FragColor = vec4(vec3(1.0, .74, .42) * (k * k * k * .62 + .22 * exp(-r * r * 60.0)) * nightPower * (1.0 + .5 * haze) * fade, 1.0); }`
});
const haloKinds = new Map(), halos = [];
export function addHalos(parent, spots, size = 1) {
  if (!spots.length) return null;
  if (!haloKinds.has(size)) haloKinds.set(size, haloMaterial(size));
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
  const points = new THREE.Points(geometry, haloKinds.get(size));
  points.name = 'lamp-halo'; points.renderOrder = 3; points.raycast = () => {}; points.visible = nightPower.value > .02;
  parent.add(points); halos.push(points);
  return points;
}
export function spotsOf(geometry) {
  const { position } = geometry.attributes, points = [];
  for (let i = 0; i < position.count; i++) points.push([position.getX(i), position.getY(i), position.getZ(i)]);
  return lampSpots(points);
}
export function updateNight(power, fog, height) {
  nightPower.value = power; halo.uniforms.haze.value = fog; halo.uniforms.tall.value = height;
  for (const points of halos) points.visible = power > .02;
}

// ==== 물건이 땅에 닿는 자리의 옅은 그늘. 건물은 네모나게, 나무와 벤치는 둥글게, 모두 한 번에 그린다.
// spots는 { x, y, z, turn, half: [가로, 세로], soft 번지는 폭, dark 짙기 }
export function createGroundShade(spots) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), many = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { nightPower },
    vertexShader: `attribute vec4 shade; varying vec2 at; varying vec4 look; void main() { vec2 wide = shade.xy + shade.z; at = position.xz * wide; look = shade;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x * wide.x, 0.0, position.z * wide.y, 1.0); }`,
    fragmentShader: `uniform float nightPower; varying vec2 at; varying vec4 look; void main() { vec2 q = abs(at) - look.xy; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      float k = 1.0 - clamp(d / look.z, 0.0, 1.0); gl_FragColor = vec4(.035, .045, .06, look.w * k * k * (1.0 - .45 * nightPower)); }`
  }), spots.length);
  const place = new THREE.Object3D(), look = new Float32Array(spots.length * 4);
  spots.forEach(({ x, y = 0, z, turn = 0, half, soft, dark }, i) => {
    place.position.set(x, y, z); place.rotation.y = turn; place.updateMatrix(); many.setMatrixAt(i, place.matrix); look.set([...half, soft, dark], i * 4);
  });
  geometry.setAttribute('shade', new THREE.InstancedBufferAttribute(look, 4));
  many.name = 'ground-shade'; many.frustumCulled = false; many.raycast = () => {}; many.renderOrder = -1;
  return many;
}

// ==== 풀포기. 잔디 모형(ground.py의 meadow)이 놓인 자리에 더 크고 성긴 포기를 심는다. 길과 마당을 피한 자리를 그대로 쓴다.
export function tuftSpots(position, index, cell = .16) {
  const seen = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), x = position.getX(a), z = position.getZ(a), key = `${Math.round(x / cell)},${Math.round(z / cell)}`;
    if (!seen.has(key)) seen.set(key, [x, position.getY(a), z]);
  }
  return [...seen.values()];
}
export function plantTufts(meadow, few = false) {
  const spots = tuftSpots(meadow.attributes.position, meadow.index), chance = n => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
  const points = [], tones = [], ups = [];
  const blades = few ? 6 : 9;
  for (let b = 0; b < blades; b++) {
    const a = b * 2.4, r = .012 + .05 * chance(b + 3), tall = .075 + .075 * chance(b + 9), lean = .25 + .55 * chance(b + 17), wide = .0075, [c, s] = [Math.cos(a), Math.sin(a)];
    const foot = [c * r, 0, s * r], tip = [c * (r + lean * tall), tall, s * (r + lean * tall)], t = .62 + .5 * chance(b + 29);
    points.push(foot[0] - s * wide, 0, foot[2] + c * wide, foot[0] + s * wide, 0, foot[2] - c * wide, ...tip);
    tones.push(t * .55, t * .55, t * .55, t * .55, t * .55, t * .55, t * 1.25, t * 1.25, t * 1.25); for (let k = 0; k < 3; k++) ups.push(0, 1, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(ups, 3));
  geometry.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // 얇은 풀잎은 어느 쪽에서 보아도 땅과 같은 밝기로 빛을 받는다
  material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  material.customProgramCacheKey = () => 'tuft';
  const many = new THREE.InstancedMesh(geometry, material, spots.length), place = new THREE.Object3D(), hue = new THREE.Color();
  spots.forEach(([x, y, z], i) => {
    place.position.set(x, y, z); place.rotation.y = chance(i + 1) * 6.28; place.scale.setScalar(.65 + .75 * chance(i + 2)); place.updateMatrix(); many.setMatrixAt(i, place.matrix);
    const k = chance(i + 5); many.setColorAt(i, dry ? hue.setRGB(.46 + .16 * k, .37 + .13 * k, .19 + .07 * k) : hue.setRGB(.13 + .10 * k, .24 + .10 * k, .07 + .03 * k));
  });
  many.name = 'ground-tufts'; many.receiveShadow = true;
  return many;
}
