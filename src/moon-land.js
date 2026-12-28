import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';
import { earth, moon, pound, poundBeat } from './moon-flight.js?v=moon';
import { createPuffs } from './moon-ship.js?v=moon';

const { lerp, smoothstep } = THREE.MathUtils;
const sunward = new THREE.Vector3(-.72, .38, -.30).normalize();       // 우주에서 해가 있는 쪽
// 떠나는 섬이 낮이 되도록 지구만 앞쪽에서 비춘다
const dayward = new THREE.Vector3(-.62, .40, .68).normalize();
export const mortar = new THREE.Vector3(3.4, 0, 2.2);

// 손으로 줄인 대륙 윤곽(경도, 위도). 우주에서 지구라고 알아볼 만큼만 담았다.
const lands = [
  [[-10, 36], [-9, 43], [-2, 43], [-1, 47], [-5, 48], [2, 51], [8, 54], [9, 57], [12, 54], [21, 55], [24, 59], [30, 60], [22, 63], [22, 66], [16, 61], [12, 56], [6, 58], [6, 62], [14, 68], [26, 71], [41, 67], [44, 68], [60, 69], [69, 73], [82, 73], [104, 78], [113, 74], [130, 71], [141, 73], [160, 70], [180, 69], [178, 63], [163, 60], [163, 56], [156, 51], [156, 58], [143, 59], [135, 54], [141, 52], [140, 47], [131, 43], [129.5, 41], [127.6, 39.5], [129.4, 37], [129, 35.2], [126.4, 34.4], [126.6, 37], [124.8, 39.7], [121.5, 39], [121, 41], [118, 39], [122, 37], [119, 35], [122, 31], [121, 28], [117, 23.5], [110, 21], [106, 19], [109, 13], [105, 9], [100, 13], [99, 9], [103, 2], [98, 8], [98, 16], [94, 17], [91, 22], [87, 21], [80, 15], [80, 11], [77, 8], [73, 17], [72, 21], [67, 25], [57, 26], [51, 28], [48, 30], [56, 25], [60, 22], [55, 17], [43, 13], [39, 21], [35, 28], [34, 31], [36, 36], [27, 37], [26, 40], [29, 41], [41, 41], [38, 46], [31, 46], [28, 42], [23, 38], [19, 42], [13, 45], [18, 40], [16, 38], [8, 44], [3, 43], [0, 39], [-5, 36]],
  [[-6, 35], [10, 37], [11, 33], [20, 31], [32, 31], [36, 23], [43, 12], [51, 12], [40, -3], [40, -15], [35, -24], [27, -34], [18, -34], [12, -17], [13, -6], [9, 4], [-8, 4], [-17, 14], [-16, 24]],
  [[114, -22], [122, -17], [130, -12], [136, -12], [140, -17], [142, -11], [146, -19], [153, -26], [150, -37], [140, -38], [135, -34], [129, -32], [116, -35]],
  [[131, 33], [133, 35.5], [137, 37], [140, 41], [142, 40], [140.5, 35.5], [136, 34]], [[140, 42], [142, 45], [145, 43.5]], [[121, 25], [122, 25], [120.6, 22.4]],
  [[120, 18], [122, 18], [126, 8], [122, 10]], [[95, 5], [104, -2], [106, -6], [102, -4]], [[106, -6], [114, -8], [113, -7]], [[109, 1], [117, 7], [118, 1], [115, -4], [110, -3]], [[120, 1], [125, 1], [121, -5]], [[131, -1], [141, -3], [150, -10], [138, -8]],
  [[173, -35], [178, -38], [175, -41], [170, -46], [167, -45], [173, -41]], [[44, -13], [50, -15], [47, -25], [44, -22]], [[-5, 50], [1, 52], [-3, 58], [-6, 57]],
  [[-168, 66], [-156, 71], [-125, 70], [-95, 72], [-82, 68], [-94, 59], [-80, 52], [-78, 62], [-65, 60], [-56, 52], [-66, 45], [-74, 40], [-76, 35], [-81, 31], [-80, 25], [-83, 29], [-97, 28], [-97, 20], [-88, 21], [-83, 10], [-78, 8], [-92, 14], [-105, 20], [-112, 30], [-117, 33], [-124, 40], [-124, 48], [-135, 58], [-152, 59], [-164, 55]],
  [[-77, 8], [-62, 11], [-50, 1], [-35, -7], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -54], [-74, -50], [-71, -20], [-81, -5]],
  [[-55, 60], [-22, 70], [-20, 81], [-60, 82], [-70, 77], [-54, 70]]
];
let pictured = null;
function earthPicture() {
  if (pictured) return pictured;
  const canvas = document.createElement('canvas'), w = canvas.width = 1024, h = canvas.height = 512, g = canvas.getContext('2d');
  const at = (lon, lat) => [(lon + 180) / 360 * w, (90 - lat) / 180 * h];
  // 붉은 자리는 땅, 초록 자리는 마른 정도와 얼음, 파란 자리는 구름
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f00'; g.strokeStyle = '#f00'; g.lineWidth = 2; g.lineJoin = 'round';
  for (const land of lands) { g.beginPath(); land.forEach((point, i) => g[i ? 'lineTo' : 'moveTo'](...at(...point))); g.closePath(); g.fill(); g.stroke(); }
  g.fillRect(0, at(0, -71)[1], w, h);
  const picture = g.getImageData(0, 0, w, h), { data } = picture;
  // 이음매 없이 이어지는 구름. 성기게 셈해 사이를 메운다
  const waves = Array.from({ length: 34 }, (_, i) => { const n = 2 + Math.floor(i / 2.4); return [n, 2 + (i * 7 % 13), i * 2.4, i * 1.7, 1 / (1 + n * .16)]; });
  const cols = 192, rows = 96, sparse = new Float32Array(cols * (rows + 1));
  for (let y = 0; y <= rows; y++) for (let x = 0; x < cols; x++) {
    const a = x / cols * Math.PI * 2, b = y / rows * Math.PI;
    for (const [n, m, p, q, strong] of waves) sparse[y * cols + x] += strong * Math.sin(n * a + p + 1.4 * Math.sin(b * 5 + q)) * Math.sin(m * b * 1.3 + q + .8 * Math.sin(a * 3 + p));
  }
  for (let y = 0; y < h; y++) {
    const lat = 90 - y / h * 180, dry = Math.exp(-(((Math.abs(lat) - 25) / 11) ** 2)), ice = smoothstep(Math.abs(lat), 60, 74), band = .25 * Math.cos(lat / 90 * Math.PI * 3);
    const v = y / h * rows, y0 = Math.floor(v), dy = v - y0;
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, u = x / w * cols, x0 = Math.floor(u), x1 = (x0 + 1) % cols, dx = u - x0;
      const cloud = lerp(lerp(sparse[y0 * cols + x0], sparse[y0 * cols + x1], dx), lerp(sparse[(y0 + 1) * cols + x0], sparse[(y0 + 1) * cols + x1], dx), dy);
      data[k + 1] = 255 * Math.max(ice, dry * .55);
      data[k + 2] = 255 * smoothstep(cloud * .14 + band, .12, .95);
    }
  }
  g.putImageData(picture, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
  return pictured = texture;
}
const shade = { tail: '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>' };
function createEarth(radius, sunward = dayward) {
  const group = new THREE.Group(), lon = 128 * Math.PI / 180, lat = 34 * Math.PI / 180;
  const picture = earthPicture(), uniforms = { picture: { value: picture }, sunward: { value: sunward }, spin: { value: 0 } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 48), new THREE.ShaderMaterial({ uniforms,
    vertexShader: 'varying vec2 place; varying vec3 out_, look; void main() { place = uv; vec4 world = modelMatrix * vec4(position, 1.0); out_ = normalize(mat3(modelMatrix) * normal); look = cameraPosition - world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: `uniform sampler2D picture; uniform vec3 sunward; uniform float spin; varying vec2 place; varying vec3 out_, look;
      void main() {
        vec3 n = normalize(out_), v = normalize(look);
        vec2 coast = place + .0008 * vec2(sin(place.y * 610.0 + sin(place.x * 930.0) * 2.0), sin(place.x * 1240.0 + sin(place.y * 520.0) * 2.0));      // 해안선을 들쭉날쭉하게
        vec3 here = texture2D(picture, coast).rgb; float cloud = texture2D(picture, place + vec2(spin, 0.0)).b;
        float land = smoothstep(.22, .78, here.r), ice = smoothstep(.62, .95, here.g), dry = smoothstep(.1, .5, here.g) * (1.0 - ice);
        vec3 sea = mix(vec3(.010, .060, .17), vec3(.02, .17, .30), smoothstep(.05, .5, here.r));
        vec3 soil = mix(vec3(.055, .15, .05), vec3(.42, .30, .15), dry);
        vec3 tint = mix(mix(sea, soil, land), vec3(.85, .90, .94), ice);
        float day = smoothstep(-.14, .45, dot(n, sunward));
        float glint = pow(max(0.0, dot(reflect(-sunward, n), v)), 40.0) * (1.0 - land) * .55;
        tint = mix(tint + glint, vec3(.93), cloud * .88);
        float rim = pow(1.0 - max(0.0, dot(n, v)), 2.6);
        vec3 lit = tint * (.012 + 1.7 * day) + vec3(.16, .42, .95) * rim * (.04 + 1.15 * day);
        gl_FragColor = vec4(lit, 1.0);
        ${shade.tail}
      }` }));
  // 한반도 앞바다가 +z를 보게 돌린다
  ball.rotation.set(lat, -Math.atan2(Math.cos(lon), -Math.sin(lon)), 0, 'XYZ');
  const air = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.045, 64, 40), new THREE.ShaderMaterial({ uniforms: { sunward: { value: sunward } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 out_, look; void main() { vec4 world = modelMatrix * vec4(position, 1.0); out_ = normalize(mat3(modelMatrix) * normal); look = cameraPosition - world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: `uniform vec3 sunward; varying vec3 out_, look; void main() { vec3 n = normalize(out_); float edge = max(0.0, dot(-n, normalize(look)));
      gl_FragColor = vec4(vec3(.20, .50, 1.0) * pow(smoothstep(0.0, .42, edge), 1.6) * smoothstep(-.35, .4, dot(n, sunward)) * .9, 1.0); ${shade.tail} }` }));
  group.add(ball, air);
  return { group, spin: uniforms.spin };
}

// 지구를 등에 진 바다 위의 거북이 섬. 떠난 자리를 돌아볼 때 보인다.
function createLittleIsland() {
  const group = new THREE.Group(), paint = (color, rough = .9) => new THREE.MeshStandardMaterial({ color, roughness: rough, emissive: color, emissiveIntensity: .45 });
  const add = (geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); group.add(mesh); return mesh; };
  const ball = new THREE.SphereGeometry(1, 20, 12), box = new THREE.BoxGeometry(1, 1, 1), peak = new THREE.ConeGeometry(1, 1, 7);
  const skin = paint(0x4f7f5b), sand = paint(0xd9c9a0), grass = paint(0x5f9a52), wall = paint(0xf2f0e8), rock = paint(0x8d9489), tile = paint(0x3d6f8c);
  add(ball, sand, 0, 0, 0, 2.1, .32, 1.9); add(ball, grass, 0, .08, 0, 1.92, .36, 1.72);
  add(ball, skin, 0, -.02, 2.45, .48, .34, .62);
  for (const [x, z] of [[-1.95, 1.2], [1.95, 1.2], [-1.75, -1.35], [1.75, -1.35]]) add(ball, skin, x, -.05, z, .72, .10, .38).rotation.y = x * z > 0 ? -.6 : .6;
  for (const [x, z, h] of [[-.5, -1.0, .85], [.05, -1.15, 1.1], [.6, -1.0, .8]]) add(peak, rock, x, .3 + h / 2, z, .42, h, .42);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = Math.sin(a) * 1.05, z = Math.cos(a) * .85 + .12; add(box, wall, x, .50, z, .30, .20, .22); add(box, i % 3 ? tile : rock, x, .62, z, .34, .06, .26); }
  return group;
}

function starField(count) {
  const place = new Float32Array(count * 3), tint = new Float32Array(count * 3), v = new THREE.Vector3(), tilt = new THREE.Euler(.9, .3, .5), color = new THREE.Color();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const milky = i % 5 < 3, y = milky ? (random() + random() + random() - 1.5) * .30 : random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    v.set(Math.cos(a) * r, y, Math.sin(a) * r).applyEuler(tilt).multiplyScalar(900).toArray(place, i * 3);
    const bright = milky ? .16 + random() ** 4 * .6 : .25 + random() ** 5 * 1.1;
    color.setHSL(random() < .3 ? .08 : .6, .35, .8).multiplyScalar(bright).toArray(tint, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true, depthWrite: false, toneMapped: false }));
}

// 우주와 달 표면. 지도와 따로 그리므로, 여기 있는 동안 지도는 그리지 않는다.
export function createSpace({ coarse }) {
  const space = new THREE.Scene(), land = new THREE.Scene();
  space.background = land.background = new THREE.Color(0x020308);
  const stars = starField(coarse ? 1500 : 2600), sky = stars.clone();
  space.add(stars); land.add(sky);
  const sunlight = new THREE.DirectionalLight(0xfff4e2, 3.4);
  sunlight.position.copy(sunward).multiplyScalar(50);
  space.add(sunlight, new THREE.AmbientLight(0x6f86b0, .55));
  const globe = createEarth(earth.r);
  globe.group.position.set(earth.x, earth.y, earth.z);
  const island = createLittleIsland();
  island.rotation.x = Math.PI / 2; island.position.z = earth.r - .05; island.scale.setScalar(.8);
  globe.group.add(island);
  space.add(globe.group);
  // 해: 눈부신 둥근 빛
  const glow = document.createElement('canvas'); glow.width = glow.height = 128;
  { const g = glow.getContext('2d'), fade = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, c] of [[0, '#fff'], [.12, '#fffaf0'], [.2, 'rgba(255,232,190,.45)'], [.5, 'rgba(255,210,150,.10)'], [1, 'rgba(255,200,140,0)']]) fade.addColorStop(k, c); g.fillStyle = fade; g.fillRect(0, 0, 128, 128); }
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glow), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sun.scale.setScalar(230);
  space.add(sun);
  // 달: 지도의 달과 같은 NASA 관측 자료의 앞면을 둥근 공에 입힌다
  const plain = new THREE.DataTexture(new Uint8Array([128, 150, 128, 255]), 1, 1); plain.needsUpdate = true;
  const face = { value: plain };
  new THREE.TextureLoader().load('./assets/moon.webp', texture => { texture.anisotropy = 4; face.value = texture; });
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(moon.r, 72, 48), new THREE.ShaderMaterial({ uniforms: { face, sunward: { value: sunward } },
    vertexShader: 'varying vec3 own, look; void main() { own = normalize(position); vec4 world = modelMatrix * vec4(position, 1.0); look = cameraPosition - world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: `uniform sampler2D face; uniform vec3 sunward; varying vec3 own, look;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.7, 78.2, 37.7))) * 43758.5); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {
        // 지구를 보는 쪽(-z)이 앞면이다. 뒷면은 앞면을 옅게 비춰 쓴다
        vec2 spot = vec2(-own.x, own.y);
        vec3 rock = texture2D(face, .5 + .47 * spot).rgb;
        vec2 lean = (rock.rb * 2.0 - 1.0) - spot;
        float front = smoothstep(.25, -.1, own.z);
        vec3 n = normalize(own + (vec3(-lean.x, lean.y, 0.0) * .9 * front));
        float grain = noise(own * 38.0) * .5 + noise(own * 90.0) * .3 + noise(own * 210.0) * .2;
        float pale = mix(.62, smoothstep(.22, .92, rock.g), front) + (grain - .5) * .22;
        float light = smoothstep(-.03, .42, dot(n, sunward));
        vec3 dust = mix(vec3(.13, .135, .145), vec3(.62, .60, .56), clamp(pale, 0.0, 1.0));
        gl_FragColor = vec4(dust * (.035 + 1.75 * light), 1.0); ${shade.tail}
      }` }));
  moonBall.position.set(moon.x, moon.y, moon.z);
  space.add(moonBall);
  // 스쳐 가는 먼지: 빠르기를 느끼게 한다
  const dustCount = coarse ? 160 : 260, dustPlace = new Float32Array(dustCount * 6), dustSeed = Array.from({ length: dustCount }, (_, i) => new THREE.Vector3(Math.sin(i * 12.9) * 43758 % 1, Math.sin(i * 78.2) * 24634 % 1, Math.sin(i * 37.7) * 53871 % 1).multiplyScalar(40));
  const dustLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xa9c6e6, transparent: true, opacity: .5, depthWrite: false }));
  dustLines.geometry.setAttribute('position', new THREE.BufferAttribute(dustPlace, 3));
  dustLines.frustumCulled = false;
  space.add(dustLines);
  const wrapped = (value, from) => ((value - from + 40) % 80 + 80) % 80 - 40;

  // ---- 달 표면
  const day = new THREE.DirectionalLight(0xfff6e8, 3.6);
  day.position.set(-8, 12.5, 18); day.target.position.set(1.6, 0, 1);
  day.castShadow = true; day.shadow.mapSize.setScalar(coarse ? 1024 : 2048); day.shadow.bias = -.0006; day.shadow.normalBias = .03;
  Object.assign(day.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  land.add(day, day.target, new THREE.HemisphereLight(0x7f97bd, 0x8a857b, .95));
  const farEarth = createEarth(15, new THREE.Vector3(-.35, .5, .8).normalize());
  farEarth.group.position.set(-150, 40, -118);
  farEarth.group.rotation.set(-.2, .85, .3);
  land.add(farEarth.group);
  const dust = createPuffs(land, 80, 0xb5b1aa, 1.62);     // 공기가 없어 포물선을 그리며 떨어진다
  const rabbits = [], tree = new THREE.Group(), table = new THREE.Group();
  let ready = false, asked = false, leafy = null;
  function build(joints) {
    const wear = (group, name) => wearFigure(group, joints.get(name)).map(mesh => { mesh.castShadow = name !== 'ground'; mesh.receiveShadow = true; return mesh; });
    const ground = new THREE.Group();
    for (const mesh of wear(ground, 'ground')) mesh.material.onBeforeCompile = shader => {      // 가까이서 보이는 고운 돌가루
      shader.vertexShader = 'varying vec3 dustAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndustAt = position;');
      shader.fragmentShader = `varying vec3 dustAt;
        float dustHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
        float dustNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dustHash(i), dustHash(i + vec2(1, 0)), f.x), mix(dustHash(i + vec2(0, 1)), dustHash(i + vec2(1, 1)), f.x), f.y); }\n` + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float dustFar = 1.0 - smoothstep(6.0, 26.0, length(vViewPosition));
          diffuseColor.rgb *= .86 + .16 * dustNoise(dustAt.xz * 3.1) + .20 * dustFar * (dustNoise(dustAt.xz * 24.0) * .6 + dustNoise(dustAt.xz * 61.0) * .4 - .28);`);
    };
    land.add(ground);
    ground.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), heightAt = (x, z) => { ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(ground, true)[0]?.point.y ?? 0; };
    const away = mortar.clone().normalize(), side = new THREE.Vector3(away.z, 0, -away.x);
    table.position.copy(mortar); table.rotation.y = Math.atan2(away.x, away.z); wear(table, 'mortar'); land.add(table);
    for (const [i, s] of [-1, 1].entries()) {
      const rabbit = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), ears = [new THREE.Group(), new THREE.Group()], arms = new THREE.Group(), pestle = new THREE.Group();
      rabbit.position.copy(mortar).addScaledVector(side, s * .76); rabbit.rotation.y = Math.atan2(-side.x * s, -side.z * s);
      head.position.set(0, 1.02, .04); ears[0].position.set(.075, .34, -.04); ears[1].position.set(-.075, .34, -.04); arms.position.set(0, .84, .10); pestle.position.set(0, .72, .585);
      wear(body, 'rabbit'); wear(body, i ? 'vestRed' : 'vestJade'); wear(head, 'head'); wear(ears[0], 'earR'); wear(ears[1], 'earL'); wear(arms, 'arms'); wear(pestle, 'pestle');
      head.add(...ears); rabbit.add(body, head, arms, pestle); land.add(rabbit);
      rabbits.push({ body, head, ears, arms, pestle });
    }
    tree.position.copy(mortar).addScaledVector(side, 3.5).addScaledVector(away, -1.2);
    tree.position.y = heightAt(tree.position.x, tree.position.z) - .03; tree.scale.setScalar(1.22); tree.rotation.y = 1.1;
    leafy = new THREE.Group(); wear(tree, 'tree'); wear(leafy, 'leaves'); tree.add(leafy); land.add(tree);
    ready = true;
  }
  return {
    space, land, dust,
    get ready() { return ready; },
    load() {
      if (asked) return;
      asked = true;
      loadFigure('moon-base.glb').then(build).catch(error => { asked = false; console.warn('달 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
    },
    // eye는 카메라. 별과 해는 늘 같은 만큼 멀리 있다
    drift(eye, ahead, speed, time, steady) {
      stars.position.copy(eye.position);
      sun.position.copy(eye.position).addScaledVector(sunward, 800);
      globe.spin.value = time * .0012;
      dustLines.visible = !steady;
      if (steady) return;
      const { x, y, z } = eye.position, long = speed * .045;
      dustSeed.forEach((seed, i) => {
        const px = x + wrapped(seed.x, x), py = y + wrapped(seed.y, y), pz = z + wrapped(seed.z, z), near = Math.hypot(px - x, py - y, pz - z) < 5 ? 0 : 1;
        dustPlace.set([px, py, pz, px - ahead.x * long * near, py - ahead.y * long * near, pz - ahead.z * long * near], i * 6);
      });
      dustLines.geometry.attributes.position.needsUpdate = true;
    },
    // 토끼들이 떡을 찧는다. cheer는 우주선이 내릴 때 놀라 돌아보는 정도
    live(eye, time, cheer, steady) {
      sky.position.copy(eye.position);
      farEarth.spin.value = time * .002;
      const t = steady ? 0 : time;
      if (leafy) leafy.rotation.set(Math.sin(t * .5) * .006, Math.sin(t * .37) * .012, 0);
      rabbits.forEach(({ body, head, ears, arms, pestle }, who) => {
        const lift = lerp(steady ? (who ? .9 : 0) : pound(t, who), .25, cheer), soon = steady ? lift : pound(t - .07, who), angle = lift * 1.02;
        arms.rotation.x = -angle;
        // 공이는 쥔 손을 따라가되 곧게 선다
        pestle.position.set(0, .84 - .12 * Math.cos(angle) + .485 * Math.sin(angle), .10 + .485 * Math.cos(angle) + .12 * Math.sin(angle));
        pestle.rotation.x = -.10 * lift;
        const squash = 1 + .035 * (lift - .4);
        body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)); body.rotation.x = .10 - .15 * lift;
        head.position.y = .965 * squash; head.position.z = .04 + .05 - .11 * lift;
        head.rotation.set(lerp(.16 - .20 * lift, -.35, cheer), lerp(Math.sin(t * .6 + who * 2) * .10, who ? -.9 : .9, cheer), 0);
        for (const [i, ear] of ears.entries()) ear.rotation.set((lift - soon) * 1.5 + .05 * Math.sin(t * 1.3 + i), 0, (i ? -1 : 1) * (-.05 + .10 * lift) + (cheer * (i ? .12 : -.12)));
      });
    },
    beat: poundBeat
  };
}
