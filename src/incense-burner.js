import * as THREE from 'three';

const wisps = 10, puffs = 11;          // 산 사이 구멍 열 곳에서 피어오르는 향 연기
const holes = [4.98, 4.67];            // scripts/blender/incense_burner.py의 연기 구멍 높이(돌 받침 포함)

// 앞마당의 백제 금동대향로. 낮에는 향 연기가 오르고, 밤에는 받침의 등이 아래에서 비춘다.
export function createIncenseBurner({ parent, loadScenery, lampMaterial, lampGlow, x, z, yaw, size }) {
  const burner = new THREE.Group();
  burner.name = 'incense-burner';
  burner.position.set(x, 0, z);
  burner.rotation.y = yaw;
  burner.scale.setScalar(size);
  parent.add(burner);
  const night = { value: 0 };

  loadScenery('incense-burner.glb', pieces => {
    for (const [name, { geometry, material }] of Object.entries(pieces)) {
      const glow = name.includes('-glow');
      const mesh = new THREE.Mesh(geometry, glow ? lampMaterial : material);
      if (name.includes('-gold')) uplight(material, night);
      mesh.castShadow = mesh.receiveShadow = !glow;
      burner.add(mesh);
    }
    burner.add(smoke.points);
  }, () => {
    const gold = new THREE.MeshStandardMaterial({ color: 0xb98433, roughness: .4, metalness: .3 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xa9a69d, roughness: .9 });
    return [[1.5, 1.9, .62, .31, stone], [.12, .3, 1.6, 1.5, gold], [.93, .3, 1.1, 3.2, gold], [.12, .93, 1.6, 4.6, gold]].map(([top, bottom, h, y, look]) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 24), look);
      mesh.position.y = y;
      burner.add(mesh);
      return mesh;
    });
  });

  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), lampGlow);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = .07;
  burner.add(pool);
  const smoke = createSmoke(size);

  return {
    burner,
    update(t, dark, pixels, still) {
      night.value = dark;
      const u = smoke.points.material.uniforms;
      u.time.value = still ? 40 : t;
      u.night.value = dark;
      u.pixels.value = pixels;
    }
  };
}

// 밤에는 받침의 등이 아래에서 비추는 빛, 낮에는 땅에서 되비쳐 처마 밑 연꽃잎을 밝히는 빛. 광원을 더하지 않고 금빛 면에만 얹는다.
function uplight(material, night) {
  material.onBeforeCompile = shader => {
    shader.uniforms.burnerNight = night;
    shader.vertexShader = 'varying vec3 burnerAt;\nvarying vec3 burnerNormal;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  burnerAt = position;\n  burnerNormal = normal;');
    shader.fragmentShader = 'uniform float burnerNight;\nvarying vec3 burnerAt;\nvarying vec3 burnerNormal;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 burnerOut = normalize(vec3(burnerAt.x, .001, burnerAt.z));
      vec3 burnerFace = normalize(burnerNormal) * (gl_FrontFacing ? 1.0 : -1.0);
      float burnerLit = .30 + .70 * max(0.0, dot(burnerFace, normalize(burnerOut - vec3(0.0, .75, 0.0))));
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .80, .50) * burnerNight * burnerLit * mix(.80, .36, smoothstep(.6, 6.4, burnerAt.y));
      totalEmissiveRadiance += diffuseColor.rgb * (1.0 - burnerNight) * (.34 - .22 * burnerFace.y);`);
  };
  material.customProgramCacheKey = () => 'incense-burner';
}

function createSmoke(size) {
  const start = [], look = [];
  for (let i = 0; i < wisps; i++) {
    const a = (i + .25) / wisps * Math.PI * 2, y = holes[i % 2];
    for (let k = 0; k < puffs; k++) {
      start.push(Math.sin(a), y, Math.cos(a));
      look.push(k / puffs, (i * 2.399 + k * .7) % 6.283);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(look, 2));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, night: { value: 0 }, pixels: { value: 900 } },
    vertexShader: `
      attribute vec2 look; uniform float time, pixels; varying float shade;
      void main() {
        float age = fract(time * .075 + look.x);
        float ring = mix(position.y > 4.8 ? .46 : .70, .10, smoothstep(0.0, .55, age)) + .34 * smoothstep(.45, 1.0, age);
        float turn = time * .10 + look.y + age * 3.2;
        vec3 at = vec3(position.x * ring, position.y + age * 3.3, position.z * ring);
        at.x += (.05 + .30 * age) * sin(turn) + .55 * age * age;
        at.z += (.05 + .26 * age) * cos(turn * 1.3);
        vec4 eye = modelViewMatrix * vec4(at, 1.0);
        shade = smoothstep(0.0, .10, age) * pow(1.0 - age, 1.5);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = pixels * ${size.toFixed(3)} * (.16 + .80 * age) * projectionMatrix[1][1] * .5 / -eye.z;
      }`,
    fragmentShader: `
      uniform float night; varying float shade;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.0;
        float soft = pow(max(0.0, 1.0 - d), 1.6);
        gl_FragColor = vec4(mix(vec3(.93, .94, .95), vec3(.86, .74, .56), night), soft * shade * mix(.62, .40, night));
      }`
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'incense-smoke';
  points.frustumCulled = false;
  points.raycast = () => {};
  return { points };
}
