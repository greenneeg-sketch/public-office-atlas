import * as THREE from 'three';
import { isSantaSeason } from './santa-season.js?v=2027';
import { monthOf, snowLevel, snowShine, snowy } from './seasons.js?v=1';

// 산타가 오는 동안(서울 시간 12월 1~28일)만 장식이 걸린다. 2026년은 사용자 요청으로 30일에 끝냈다.
// 눈은 장식과 상관없이 서울 예보대로 쌓이고 녹는다(src/seasons.js).
export const seoulMonth = monthOf;
export const isChristmasSeason = isSantaSeason;
export const christmas = isChristmasSeason(Date.now());

// 눈이 쌓이는 정도(0~1). 표에 없는 모형에는 쌓이지 않는다.
const snowCover = {
  'mountains.glb': .95, 'trees.glb': .62, 'riverside.glb': .8, 'street.glb': .72, 'winter.glb': .72, 'shore.glb': .55, 'bridges.glb': .3,
  'props.glb': .8, 'park.glb': .45, 'ground.glb': .10, 'ground-extras.glb': .5, 'entrances.glb': .6, 'christmas.glb': .34, 'bosingak.glb': .6, 'rushmore.glb': .85, building: .7
};
const noSnow = /water|jet|glow|pane|^lake|^fall|snowman|^star|^hall$|^bell$|^log$|^ringer$|^lantern$/;
export const snowOrigin = { value: new THREE.Vector3() };

const noise = `
  float snowHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float snowNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(snowHash(i), snowHash(i + vec2(1, 0)), f.x), mix(snowHash(i + vec2(0, 1)), snowHash(i + vec2(1, 1)), f.x), f.y);
  }`;
// 가까이서도 번져 보이지 않게 숲에는 우듬지 무늬를, 바위에는 결을 더한다.
const canopy = `
  {
    vec3 p = surfacePoint;
    float woods = smoothstep(.004, .035, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * smoothstep(.15, .8, p.y);
    float crown = 1.0;
    vec2 q = vec2(p.x, p.y * .95 - p.z * .55) * 7.0 + 1.6 * vec2(snowNoise(p.xy * 2.1), snowNoise(p.zy * 2.3 + 7.0)), cell = floor(q);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      vec2 c = cell + vec2(x, y);
      vec2 at = c + .5 + .42 * (vec2(snowHash(c), snowHash(c + 17.3)) * 2.0 - 1.0);
      crown = min(crown, length(q - at) * (.85 + .4 * snowHash(c + 5.1)));
    }
    float tree = (1.20 - .62 * smoothstep(.10, .85, crown)) * (.82 + .36 * snowNoise(q * .37));
    float grain = .80 + .40 * snowNoise(vec2(p.x + p.z, p.y * 2.6) * 5.0) * (.6 + .8 * snowNoise(vec2(p.x - p.z, p.y) * 13.0));
    float near = 1.0 - smoothstep(26.0, 62.0, length(vViewPosition));
    diffuseColor.rgb *= mix(1.0, mix(grain, tree, woods), .35 + .65 * near);
  }`;

export function dressSurface(material, amount, woodland = false, scale = 1) {
  const catches = snowy && amount > 0;
  if (!catches && !woodland || material.userData.dressed || !material.isMeshStandardMaterial) return material;
  material.userData.dressed = true;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.snowOrigin = snowOrigin;
    shader.uniforms.snowShine = snowShine;
    shader.uniforms.snowLevel = snowLevel;
    shader.uniforms.snowAmount = { value: amount };
    shader.uniforms.snowScale = { value: scale };
    shader.vertexShader = 'uniform vec3 snowOrigin;\nvarying vec3 surfacePoint;\nvarying float surfaceUp;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec4 surfaceAt = vec4(transformed, 1.0);
      vec3 surfaceNormal = objectNormal;
      #ifdef USE_INSTANCING
        surfaceAt = instanceMatrix * surfaceAt;
        surfaceNormal = mat3(instanceMatrix) * surfaceNormal;
      #endif
      surfacePoint = (modelMatrix * surfaceAt).xyz - snowOrigin;
      surfaceUp = normalize(mat3(modelMatrix) * surfaceNormal).y;`);
    shader.fragmentShader = `varying vec3 surfacePoint;\nvarying float surfaceUp;\nuniform float snowAmount, snowScale, snowShine, snowLevel;\n${noise}\n` + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      ${woodland ? canopy : ''}
      ${catches ? `if (snowLevel > 0.0) {
        vec2 lay = vec2(surfacePoint.x, surfacePoint.z - surfacePoint.y * .7) * snowScale;
        float patches = .46 * snowNoise(lay * 1.15) + .32 * snowNoise(lay * 4.7) + .22 * snowNoise(lay * 13.0);
        float laid = snowAmount * (.35 + .65 * snowLevel);           // 적게 오면 군데군데만 덮인다
        float settled = smoothstep(.40, .78, surfaceUp + (patches - .5) * .62);
        float thin = smoothstep(1.02 - laid * 1.05, 1.24 - laid * .85, patches + .28);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .97, 1.04) * snowShine, settled * thin * min(1.0, .35 + snowAmount * .62) * smoothstep(0.0, .22, snowLevel));
      }` : ''}`);
  };
  material.customProgramCacheKey = () => `${key}|dress${+catches}${+woodland}`;
  return material;
}

// 복제한 재질에는 onBeforeCompile이 따라오지 않으므로 함께 옮긴다.
export function keepDressing(copy, source) {
  if (source.userData.dressed) {
    copy.onBeforeCompile = source.onBeforeCompile;
    copy.customProgramCacheKey = source.customProgramCacheKey;
  }
  return copy;
}

export function dressModel(file, name, material) {
  // 청기와의 푸른빛은 눈 사이로 남긴다.
  const tiled = /^(tile|ridge)$/.test(name);
  const amount = noSnow.test(name) ? 0 : tiled ? .37 : /^mound-.*leaf/.test(name) ? .55 : snowCover[file] ?? 0;   // 길은 눈을 치워 두고 둔덕에는 쌓는다
  return dressSurface(material, amount, file === 'mountains.glb' && /bugak|halla/.test(name), tiled ? 2.6 : 1);
}

const plaza = { x: 1.5, y: .05, z: 16.2 };
const bulbColors = ['#ff5a48', '#ffc23d', '#4fd07a', '#59a8ff', '#ffe9b8'].map(hex => new THREE.Color(hex));
const warm = new THREE.Color('#ffd98a');
// scripts/blender/christmas.py의 cone()과 같다.
const treeRadius = y => 1.18 * Math.max(0, 1 - (y - .42) / 3.53) ** .92;

// 꼬마전구 전체를 한 번에 그린다. 낮에는 색 구슬, 밤에는 빛으로 보인다.
function createBulbs(parent) {
  const at = [], colors = [], looks = [];
  const add = (x, y, z, color, size) => { at.push(x, y, z); color.toArray(colors, colors.length); looks.push(size, (looks.length * 1.618) % 6.283); };
  const uniforms = { time: { value: 0 }, night: { value: 0 }, scale: { value: 500 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 tint; attribute vec2 look;
      uniform float time, night, scale; varying vec3 vTint; varying float shine;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        shine = .72 + .28 * sin(time * 2.1 + look.y * 3.0);
        vTint = tint;
        gl_PointSize = max(1.6, look.x * (2.2 + 3.6 * night) * scale / -view.z);
        view.z += .05;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `uniform float night; varying vec3 vTint; varying float shine;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.0;
        if (r > 1.0) discard;
        float day = 1.0 - smoothstep(.72, 1.0, r);
        float core = 1.0 - smoothstep(.10, .34, r), halo = pow(1.0 - r, 2.6);
        vec3 lit = mix(vTint, vec3(1.0, .96, .86), core * .7) * (core + halo * .85) * shine;
        float a = mix(day, core * .9, night);
        gl_FragColor = vec4(mix(vTint * day * (.86 + .3 * (1.0 - r)), lit, night), a);
        #include <colorspace_fragment>
      }`
  });
  return {
    add,
    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      geometry.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('look', new THREE.Float32BufferAttribute(looks, 2));
      const points = new THREE.Points(geometry, material);
      points.name = 'christmas-bulbs';
      points.renderOrder = 2;
      const size = new THREE.Vector2();
      points.onBeforeRender = (renderer, _, camera) => {
        uniforms.scale.value = renderer.getDrawingBufferSize(size).y * .5 * camera.projectionMatrix.elements[5];
      };
      parent.add(points);
    },
    update(time, night) { uniforms.time.value = time; uniforms.night.value = night; }
  };
}

// 나무 종류별로 전구가 놓일 고리: [가운데 x, 높이, 가운데 z, 반지름]
const treeRings = {
  fir: Array.from({ length: 7 }, (_, i) => [0, .30 + i * .165, 0, .44 * (1 - i * .165 / 1.3) ** .9]),
  zelkova: [[0, .84, 0, .39], [0, .98, 0, .41], [0, 1.12, 0, .36], [0, 1.26, 0, .27], [0, 1.36, 0, .15]],
  pine: [[-.23, .81, .08, .175], [.22, .99, -.08, .18], [.10, .88, .21, .15], [0, 1.15, 0, .24], [.05, 1.39, 0, .16]]
};

// 광장 트리와 장식을 세운다. trees는 [{ x, z, scale, kind }], lamps는 화환을 걸 가로등 그룹.
export function createChristmas({ parent, loadScenery, trees, lamps, reducedMotion, glow }) {
  if (!christmas) return () => {};
  const bulbs = createBulbs(parent);
  for (let i = 0; i < 230; i++) {                             // 큰 트리: 나선으로 감는다
    const t = (i + .5) / 230, y = .50 + 3.3 * (1 - Math.sqrt(1 - t * .985)), a = i * .41;
    const r = treeRadius(y) * 1.0 + .02;
    bulbs.add(plaza.x + r * Math.cos(a), plaza.y + .235 + y - .08, plaza.z + r * Math.sin(a), i % 3 ? warm : bulbColors[i % 5], .026);
  }
  trees.forEach(({ x, z, scale, kind }, n) => {
    for (const [cx, y, cz, r] of treeRings[kind]) {
      const count = Math.max(4, Math.round(r * 19));
      for (let i = 0; i < count; i++) {
        const a = (i + y * 3 + n * .3) / count * Math.PI * 2;
        bulbs.add(x + (cx + r * Math.cos(a)) * scale, (y + .03 * Math.sin(a * 3)) * scale, z + (cz + r * Math.sin(a)) * scale,
          n % 2 ? warm : bulbColors[(i + n) % 5], .017 * scale);
      }
    }
  });
  // 광장 둘레의 전구 기둥. 네 길목은 비켜 선다.
  const posts = Array.from({ length: 8 }, (_, i) => {
    const a = (i + .5) / 8 * Math.PI * 2;
    return [plaza.x + 2.42 * Math.cos(a), plaza.z + 2.42 * Math.sin(a)];
  });
  posts.forEach(([x, z], i) => {
    const [nx, nz] = posts[(i + 1) % posts.length];
    for (let k = 0; k <= 11; k++) {
      const t = k / 11;
      bulbs.add(x + (nx - x) * t, plaza.y + 1.90 - .34 * 4 * t * (1 - t), z + (nz - z) * t, k % 2 ? warm : bulbColors[(k / 2 + i) % 5 | 0], .021);
    }
  });
  bulbs.finish();
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glow);     // 트리 둘레 바닥을 물들이는 불빛
  pool.rotation.x = -Math.PI / 2; pool.position.set(plaza.x, plaza.y + .012, plaza.z); pool.scale.set(5.6, 5.6, 1);
  parent.add(pool);

  let star;
  let needles;
  loadScenery('christmas.glb', pieces => {
    const put = (name, spots, { shadow = true } = {}) => {
      const { geometry, material } = pieces[name];
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length), spot = new THREE.Object3D();
      spots.forEach(([x, y, z, turn = 0, scale = 1], i) => {
        spot.position.set(x, y, z); spot.rotation.y = turn; spot.scale.setScalar(scale); spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const { x, y, z } = plaza;
    for (const name of ['tree-leaf', 'tree-solid', 'tree-shine']) put(name, [[x, y + .235, z]]);
    star = put('star-glow', [[x, y + .235, z]], { shadow: false }).material;
    star.emissive.set(0xffc94d);
    put('gifts-solid', [[x, y, z, 0, 1.12]]);
    needles = pieces['tree-leaf'].material;                   // 밤에 전구 불빛을 받는 잎
    needles.emissive.set(0x2f5a26);
    put('snowman-solid', [[-.55, 0, 18.75, -.35, 1.15], [3.75, 0, 13.55, .3, 1], [6.05, 0, 14.55, .5, .8]]);
    put('post-solid', posts.map(([px, pz]) => [px, y, pz]));
    const wreaths = lamps.map(({ position: p }) => [p.x, p.y + .98, p.z + .05, 0, .92]);
    for (const name of ['wreath-leaf', 'wreath-solid']) put(name, wreaths);
  }, () => []);

  return (time, night) => {
    bulbs.update(reducedMotion.matches ? 0 : time, night);
    if (star) star.emissiveIntensity = .25 + night * 1.5;
    if (needles) needles.emissiveIntensity = night * .42;
  };
}
