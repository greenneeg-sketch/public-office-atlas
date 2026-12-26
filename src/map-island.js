import * as THREE from 'three';
import { dressSurface } from './christmas.js?v=new-year';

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
    const mesh = new THREE.Mesh(geometry, dressSurface(shoreMaterial({ vertexColors: true }), .55));
    mesh.name = 'island-shore';
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const clock = { value: 0 };
  const foam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock, tint: { value: new THREE.Color(0xc9e7e8) } },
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
      void main() {
        float ripple = sin(bandUv.x * 138.23 + clock * .9) * .11
                     + sin(bandUv.x * 50.265 - clock * .7) * .09;
        float crest = 1.0 - smoothstep(.025, .13, abs(bandUv.y - .43 - ripple));
        float edge = sin(bandUv.y * 3.14159);
        gl_FragColor = vec4(tint, edge * (.10 + .58 * crest) * (1.0 - estuaryGap(shorePoint)));
        #include <colorspace_fragment>
      }`
  });
  band(1.047, 1.126, seaLevel + .014, seaLevel + .014, foam, waterline);
  return { clock, foamTint: foam.uniforms.tint.value, buildShoreShell, dressShore };
}

export function createOcean(scene, horizon, clock) {
  const uniforms = {
    clock, horizon, mist: { value: 0 },
    seaColor: { value: new THREE.Color(0x328ba6) },
    glint: { value: new THREE.Color(0x96d0d5) },
    sunPath: { value: new THREE.Vector3(0, 1, 0) }      // 해가 있는 쪽 x, z와 물결에 부서지는 햇빛의 세기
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
    uniform float clock, mist;
    uniform vec3 horizon, seaColor, glint, sunPath;
    vec3 waterColor() {
      vec2 p = worldPosition.xz;
      float distanceToCamera = length(cameraPosition - worldPosition);
      float wave = sin(dot(p, vec2(.19, .83)) - clock * 1.3 + sin(p.x * .21 + clock * .3));
      float crossWave = sin(dot(p, vec2(-.32, .39)) + clock * .76);
      float bands = wave * .5 + crossWave * .5;
      float crests = smoothstep(.70, .98, bands) * (1.0 - smoothstep(40.0, 140.0, distanceToCamera));
      vec3 water = mix(seaColor * .78, seaColor * 1.14, .5 + .5 * bands);
      water = mix(water, glint, .40 * crests);
      water = mix(water, horizon * .91, smoothstep(65.0, 340.0, distanceToCamera));
      if (sunPath.z > .01) {
        vec2 away = normalize(p - cameraPosition.xz);
        float toward = dot(away, normalize(sunPath.xy)), ripple = sin(p.y * 1.9 + clock * 2.1 + sin(p.x * .8 + clock) * 1.6) * .5 + sin(p.y * .47 - clock * 1.2 + p.x * .13) * .5;
        float path = smoothstep(.978 - .016 * ripple, .9995, toward), sparkle = smoothstep(.05, .75, ripple + .35 * smoothstep(120.0, 300.0, distanceToCamera));
        water += vec3(1.0, .60, .30) * path * (.25 + .75 * sparkle) * sunPath.z * .9 * smoothstep(50.0, 110.0, distanceToCamera);
      }
      return water;
    }
    vec3 misty(vec3 water) {
      float thick = length(cameraPosition - worldPosition) * mist;
      return mix(horizon, water, exp(-thick * thick));
    }`;
  const surface = new THREE.ShaderMaterial({
    uniforms, vertexShader, side: THREE.DoubleSide,
    fragmentShader: `${waterShading}
      void main() {
        gl_FragColor = vec4(misty(waterColor()), 1.0);
        #include <colorspace_fragment>
      }`
  });
  const riverMaterial = new THREE.ShaderMaterial({
    uniforms, vertexShader, transparent: true, depthWrite: false,
    fragmentShader: `${waterShading}
      varying vec2 waterUv;
      void main() {
        float reach = abs(waterUv.x * 58.0 - 29.0);
        float mixIntoSea = smoothstep(19.0, 26.4, reach);
        float edge = smoothstep(0.0, .17, waterUv.y) * (1.0 - smoothstep(.83, 1.0, waterUv.y));
        vec3 sea = waterColor();
        vec3 channel = mix(seaColor * vec3(.68, .76, .9), seaColor * vec3(.82, .98, 1.20), edge);
        float shallows = (1.0 - edge) * smoothstep(18.0, 23.0, reach) * (1.0 - mixIntoSea);
        vec3 color = mix(channel, sea, mixIntoSea);
        color = mix(color, glint, .22 * shallows);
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
    fog: uniforms.mist, seaColor: uniforms.seaColor.value, glint: uniforms.glint.value, sunPath: uniforms.sunPath.value, riverMaterial,
    followCamera(camera) {
      // Center only the mesh. The shader still uses world coordinates for a continuous wave field.
      ocean.position.x = camera.position.x;
      ocean.position.z = camera.position.z;
      const scale = Math.max(1, camera.far / 450);
      ocean.scale.set(scale, scale, 1);
    }
  };
}
