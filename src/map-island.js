import * as THREE from 'three';
import { dressSurface } from './christmas.js?v=new-year';
import { dressRock } from './surface-light.js?v=sky-light';

export const seaLevel = -.38;

export const shoreline = Array.from({ length: 112 }, (_, index) => {
  const angle = index / 112 * Math.PI * 2;
  const outline = 1 + .045 * Math.sin(angle * 3 + .5) + .025 * Math.sin(angle * 7 - .8);
  return new THREE.Vector2(25.7 * outline * Math.cos(angle), 25.5 * outline * Math.sin(angle));
});

// Open both shoreline bands where the widening river reaches the sea.
const estuaryCut = `float estuaryGap(vec2 p) {
  float center = mix(1.13, .73, step(0.0, p.x));
  return smoothstep(22.0, 25.0, abs(p.x)) * (1.0 - smoothstep(2.36, 3.0, abs(p.y - center)));
}`;

// 가까이서 보이는 모래 물결과 알갱이. 바위와 풀에는 넣지 않는다.
const sandRipples = `#include <color_fragment>
{
  float sandy = smoothstep(.10, .22, diffuseColor.r - diffuseColor.b) * smoothstep(.0, .06, diffuseColor.r - diffuseColor.g);
  float away = length(shorePoint), around = atan(shorePoint.y, shorePoint.x) * 25.0;
  float ripple = sin(away * 34.0 + 1.7 * sin(around * 1.3) + 1.1 * sin(around * 3.1 + away * 2.0));
  float grain = fract(sin(dot(floor(shorePoint * 70.0), vec2(12.9898, 78.233))) * 43758.5453) - .5;
  float near = 1.0 - smoothstep(9.0, 30.0, length(vViewPosition));
  diffuseColor.rgb *= 1.0 + sandy * near * (.055 * ripple + .09 * grain);
}`;

function shoreMaterial(options) {
  const material = new THREE.MeshStandardMaterial({ roughness: .95, ...options });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 shorePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nshorePoint = position.xz;');
    shader.fragmentShader = 'varying vec2 shorePoint;\n' + estuaryCut + '\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif (estuaryGap(shorePoint) > .5) discard;').replace('#include <color_fragment>', sandRipples);
  };
  return material;
}

export function createIsland(scene, groundMaterial, waterline = scene) {
  const outline = new THREE.Shape(shoreline.map(point => new THREE.Vector2(point.x, -point.y)));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(outline), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.02;
  ground.receiveShadow = true;
  scene.add(ground);

  function band(inner, outer, innerY, outerY, material, parent = scene) {
    const positions = [], uv = [], indices = [];
    for (let i = 0; i <= shoreline.length; i++) {
      const point = shoreline[i % shoreline.length];
      positions.push(point.x * inner, innerY, point.y * inner, point.x * outer, outerY, point.y * outer);
      uv.push(i / shoreline.length, 0, i / shoreline.length, 1);
      if (i === shoreline.length) continue;
      const a = 2 * i;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // 해안 모델이 오지 않을 때만 쓰는 옛 모래띠
  const buildShoreShell = () => [
    band(1, 1.036, -.02, -.16, dressSurface(shoreMaterial({ color: 0xcbb994 }), .55)),
    band(1.036, 1.055, -.16, seaLevel - .04, dressSurface(shoreMaterial({ color: 0x8c816a }), .55))
  ];
  function dressShore({ geometry }) {
    const mesh = new THREE.Mesh(geometry, dressRock(dressSurface(shoreMaterial({ vertexColors: true }), .55), { size: 1.3, shore: true }));
    mesh.name = 'island-shore';
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const clock = { value: 0 };
  const foam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock, waves, tint: { value: new THREE.Color(0xc9e7e8) } },
    vertexShader: `varying vec2 bandUv, shorePoint;
      void main() {
        bandUv = uv;
        shorePoint = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec2 bandUv, shorePoint;
      ${estuaryCut}
      uniform float clock;
      uniform vec3 tint;
      uniform sampler2D waves;
      void main() {
        float ripple = sin(bandUv.x * 138.23 + clock * .9) * .11
                     + sin(bandUv.x * 50.265 - clock * .7) * .09;
        // 물결 무늬로 띠를 흩트려 매끈한 줄이 아니라 부서지는 거품으로 보이게 한다
        vec3 broad = texture2D(waves, shorePoint / 13.0 + clock * vec2(.012, -.009)).xyz;
        vec3 fine = texture2D(waves, shorePoint.yx / 4.1 + clock * vec2(-.021, .017)).xyz;
        float crest = 1.0 - smoothstep(.02, .26, abs(bandUv.y - .43 - ripple - (broad.x - .5) * .5));
        float lace = smoothstep(.30, .75, fine.x * .6 + fine.z * .7 + broad.z * .4);
        float edge = sin(bandUv.y * 3.14159);
        gl_FragColor = vec4(tint, edge * (.05 + .85 * crest * (.18 + .82 * lace)) * (1.0 - estuaryGap(shorePoint)));
        #include <colorspace_fragment>
      }`
  });
  band(1.047, 1.126, seaLevel + .014, seaLevel + .014, foam, waterline);
  return { clock, foamTint: foam.uniforms.tint.value, buildShoreShell, dressShore };
}

// 물결 무늬가 오기 전에는 잔잔한 물로 보인다. scripts/blender/sea.py가 만든 한 장을 크기와 방향을 달리해 겹쳐 쓴다.
const calm = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1);
calm.needsUpdate = true;
const waves = { value: calm };
let wavesAsked = false;
function loadWaves() {
  if (wavesAsked) return;
  wavesAsked = true;
  new THREE.TextureLoader().load('./assets/sea-waves.webp', texture => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    waves.value = texture;
  }, undefined, () => console.warn('물결 무늬를 불러오지 못해 잔잔한 바다를 보여줍니다.'));
}

// 물속에서 보이는 쪽마다의 물빛. 위는 밝고 아래는 깊다(src/undersea.js와 함께 쓴다).
export const waterTint = `uniform vec3 deepTint, shallowTint;
  vec3 waterTintAt(vec3 ray) {
    float up = smoothstep(-.9, .95, ray.y);
    return mix(deepTint, shallowTint, up * up) + shallowTint * .35 * pow(max(0.0, dot(ray, normalize(vec3(sunward.x * .5, 1.0, sunward.z * .5)))), 6.0);
  }`;

export function createOcean(scene, horizon, clock, zenith) {
  loadWaves();
  const light = {
    zenith, waves,
    sunward: { value: new THREE.Vector3(0, 1, 0) }, sunGlow: { value: new THREE.Color(0) },      // 해가 보이는 쪽과 물에 비치는 빛
    moonward: { value: new THREE.Vector3(0, 1, 0) }, moonGlow: { value: new THREE.Color(0) },
    fine: { value: 1 },                                    // 0이면 느린 기기용으로 물결을 한 겹만 그린다
    rough: { value: .5 },                                  // 0 잔잔함 ~ 1 거센 바람
    shoreAt: { value: new THREE.Vector2() },               // 거북이가 섬을 옮기면 얕은 바다도 따라간다
    deepTint: { value: new THREE.Color(0x07415f) }, shallowTint: { value: new THREE.Color(0x3fb4c2) }, murk: { value: 0 }   // 물속의 색과 흐림
  };
  const uniforms = {
    clock, horizon, mist: { value: 0 }, ...light,
    seaColor: { value: new THREE.Color(0x328ba6) },
    glint: { value: new THREE.Color(0x96d0d5) }
  };
  const vertexShader = `varying vec3 worldPosition;
    varying vec2 waterUv;
    void main() {
      waterUv = uv;
      worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
    }`;
  // Both waterways use the same world-space wave field at their junction.
  const waterShading = `varying vec3 worldPosition;
    uniform sampler2D waves;
    uniform float clock, mist, rough, fine;
    uniform vec2 shoreAt;
    uniform vec3 horizon, zenith, seaColor, glint, sunward, sunGlow, moonward, moonGlow;
    ${estuaryCut}
    // 물에 비친 해와 달. 멀수록 잔물결이 뭉개지므로 위아래로 길게 늘여 빛길을 만든다.
    float glitter(vec3 mirrored, vec3 toward, float far) {
      vec3 off = mirrored - toward;
      off.y *= mix(.75, .22, far);
      return exp(-dot(off, off) * mix(75.0, 150.0, far));
    }
    // calmness 0은 바다, 1은 강
    vec3 waterColor(float calmness) {
      vec2 p = worldPosition.xz;
      vec3 toCamera = cameraPosition - worldPosition;
      float away = length(toCamera);
      vec3 view = toCamera / away;
      float far = smoothstep(30.0, 230.0, away);
      // 큰 너울, 파도, 잔물결. 방향을 조금씩 틀어 같은 무늬가 되풀이되어 보이지 않게 한다.
      vec3 wave = texture2D(waves, mat2(.92, -.39, .39, .92) * p / 27.0 + clock * vec2(-.0105, .0135)).xyz;
      vec3 swell = vec3(.5, .5, .2), ripple = swell;
      if (fine > .5) {
        swell = texture2D(waves, p / 83.0 + clock * vec2(.0050, .0032)).xyz;
        ripple = texture2D(waves, mat2(.54, .84, -.84, .54) * p / 8.3 + clock * vec2(.031, -.019)).xyz;
      }
      vec2 slope = (swell.xy - .5) * .7 + mat2(.92, .39, -.39, .92) * (wave.xy - .5)
        + mat2(.54, -.84, .84, .54) * (ripple.xy - .5) * mix(.8, .25, far);
      slope *= mix(.30 + .42 * rough, .16, calmness) * mix(1.0, .55, far);
      vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

      // 섬에서 멀어질수록 깊어진다
      vec2 q = (p - shoreAt) / vec2(25.7, 25.5);
      float angle = atan(q.y, q.x);
      float reach = length(q) / (1.0 + .045 * sin(angle * 3.0 + .5) + .025 * sin(angle * 7.0 - .8));
      float shallow = (1.0 - smoothstep(1.04, 1.34, reach + (swell.z - .3) * .05)) * (1.0 - calmness);
      vec3 body = mix(seaColor * vec3(.46, .60, .72), seaColor * vec3(.92, 1.24, 1.12) + glint * .10, shallow);
      float lift = clamp(dot(slope, -normalize(view.xz + 1e-4)) * 1.7, -.5, 1.0);
      body *= 1.0 + .55 * lift;
      body += seaColor * vec3(.10, .34, .26) * wave.z * (1.0 - far);

      float facing = max(dot(normal, view), 0.0);
      float fresnel = .03 + .72 * pow(1.0 - facing, 4.0);
      vec3 mirrored = reflect(-view, normal);
      mirrored.y = abs(mirrored.y);
      vec3 skyLight = mix(horizon, zenith, smoothstep(.0, .55, mirrored.y));
      vec3 water = mix(body, skyLight * .94, fresnel);

      float spark = .30 + 1.5 * smoothstep(.12, .75, ripple.z + wave.z * .6);
      water += sunGlow * glitter(mirrored, sunward, far) * spark;
      water += moonGlow * glitter(mirrored, moonward, far) * spark;

      // 바람이 세면 물마루가 하얗게 부서지고, 바닷가에는 밀려드는 거품이 인다
      float caps = smoothstep(1.28 - .62 * rough, 1.62 - .5 * rough, wave.z + ripple.z * .55 + swell.z * .35) * (1.0 - smoothstep(60.0, 170.0, away));
      float surge = sin((reach - 1.04) * 105.0 + clock * .75 + wave.z * 3.0 + sin(angle * 9.0) * 1.2);
      float wash = smoothstep(.45, 1.0, surge) * smoothstep(1.17, 1.05, reach) * smoothstep(.08, .62, ripple.z + wave.z * .5);
      float foam = max(caps * .55, wash * .62) * (1.0 - calmness) * (1.0 - estuaryGap(p - shoreAt));
      water = mix(water, mix(glint, vec3(1.0), .45) * (.35 + .65 * max(horizon.g, .25)), foam);
      return mix(water, horizon * .97, smoothstep(170.0, 440.0, away) * .8);
    }
    ${waterTint}
    // 물 밑에서 올려다본 수면: 머리 위로만 하늘이 둥글게 비치고, 비스듬한 곳은 물속을 되비춘다.
    uniform float murk;
    vec3 fromBelow() {
      vec2 p = worldPosition.xz;
      vec3 look = worldPosition - cameraPosition; float away = length(look); look /= away;
      vec3 wave = texture2D(waves, p / 21.0 + clock * vec2(-.0105, .0135)).xyz, ripple = texture2D(waves, p.yx / 6.7 + clock * vec2(.031, -.019)).xyz;
      vec2 slope = ((wave.xy - .5) * .8 + (ripple.xy - .5) * .6) * (.35 + .4 * rough);
      vec3 normal = normalize(vec3(slope.x, -1.0, slope.y));
      float facing = -dot(look, normal);
      float window = smoothstep(.60, .74, facing);
      vec3 out_ = normalize(vec3(look.x + slope.x, max(.05, facing - .5), look.z + slope.y));
      vec3 daylight = mix(horizon, zenith, smoothstep(0.0, .5, out_.y)) * 1.08 + sunGlow * pow(max(0.0, dot(out_, sunward)), 24.0) * 1.4;
      vec3 mirrored = waterTintAt(vec3(look.x, -abs(look.y), look.z)) * (1.15 + 1.1 * (wave.z + ripple.z * .5)) + shallowTint * .22;
      vec3 water = mix(mirrored, mix(daylight, shallowTint * 1.6, .28), window);
      float thick = away * murk;
      return mix(waterTintAt(look), water, exp(-thick * thick));
    }
    vec3 misty(vec3 water) {
      float thick = length(cameraPosition - worldPosition) * mist;
      return mix(horizon, water, exp(-thick * thick));
    }`;
  const surface = new THREE.ShaderMaterial({
    uniforms, vertexShader, side: THREE.DoubleSide,
    fragmentShader: `${waterShading}
      void main() {
        gl_FragColor = vec4(gl_FrontFacing ? misty(waterColor(0.0)) : fromBelow(), 1.0);
        #include <colorspace_fragment>
      }`
  });
  const riverMaterial = new THREE.ShaderMaterial({
    uniforms, vertexShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragmentShader: `${waterShading}
      varying vec2 waterUv;
      void main() {
        if (!gl_FrontFacing) { gl_FragColor = vec4(fromBelow(), 1.0);
          #include <colorspace_fragment>
          return; }
        float reach = abs(waterUv.x * 58.0 - 29.0);
        float mixIntoSea = smoothstep(19.0, 26.4, reach);
        float edge = smoothstep(0.0, .17, waterUv.y) * (1.0 - smoothstep(.83, 1.0, waterUv.y));
        vec3 color = waterColor(1.0 - mixIntoSea);
        color = mix(color, glint, .22 * (1.0 - edge) * (1.0 - mixIntoSea));
        float downstream = 1.0 - smoothstep(26.65, 28.85, reach);
        float softBanks = mix(1.0, smoothstep(0.0, .18, edge), smoothstep(25.85, 27.2, reach));
        gl_FragColor = vec4(misty(color), downstream * softBanks);
        #include <colorspace_fragment>
      }`
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(920, 920), surface);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = seaLevel;
  scene.add(ocean);
  return {
    fog: uniforms.mist, seaColor: uniforms.seaColor.value, glint: uniforms.glint.value, light, riverMaterial,
    followCamera(camera) {
      // Center only the mesh. The shader still uses world coordinates for a continuous wave field.
      ocean.position.x = camera.position.x;
      ocean.position.z = camera.position.z;
      const scale = Math.max(1, camera.far / 450);
      ocean.scale.set(scale, scale, 1);
    }
  };
}
