import * as THREE from 'three';
import { loadModel } from './figures.js?v=year';
import { seaRoads } from './bridge-plan.js?v=wide';
import { dressSurface } from './christmas.js?v=new-year';

// 섬을 잇는 다리 넷의 모습(scripts/blender/sea_bridges.py). 색과 구석 그늘은 꼭짓점에 구워져 있고, 결과 밤 불빛은 재질에서 셈한다.
// 첫 접속에는 넷을 합친 가벼운 모형만 받고, 자세한 모형은 다리마다 처음 다가갈 때 받는다. 조명은 늘리지 않는다.
const noise = `
  float dot1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float drift1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dot1(i), dot1(i + vec2(1, 0)), f.x), mix(dot1(i + vec2(0, 1)), dot1(i + vec2(1, 1)), f.x), f.y); }`;
// 벽을 따라 잰 자리: 어느 쪽을 보는 벽이든 가로가 벽을 따라간다
const wall = 'vec3 out1 = normalize(facing), run1 = abs(out1.y) > .92 ? vec3(1, 0, 0) : normalize(vec3(out1.z, 0.0, -out1.x)); vec2 lay = vec2(dot(spot, run1), abs(out1.y) > .92 ? spot.z : spot.y); float near = 1.0 - smoothstep(9.0, 42.0, length(vViewPosition));';
const paints = {
  // 칠한 강철: 리벳 줄과 물 흐른 자국
  steel: `${wall} vec2 cell = fract(lay * vec2(9.0, 9.0)) - .5; float rivet = smoothstep(.16, .08, length(cell)) * step(.93, max(abs(fract(lay.x * 1.5) - .5), abs(fract(lay.y * 1.5) - .5)) * 2.0);
    diffuseColor.rgb *= (.94 + .10 * drift1(lay * vec2(7.0, 1.2))) * (1.0 + .16 * rivet * near) * (1.0 - .10 * smoothstep(.62, .9, drift1(lay * vec2(16.0, .9))) * near);`,
  concrete: `${wall} float seam = smoothstep(.985, 1.0, max(abs(fract(lay.y / .62) - .5), abs(fract(lay.x / 1.24) - .5)) * 2.0);
    diffuseColor.rgb *= (.90 + .16 * drift1(lay * 2.3)) * (.95 + .10 * drift1(lay * 23.0)) * (1.0 - .18 * seam * near) * (1.0 - .16 * smoothstep(.55, .95, drift1(vec2(lay.x * 5.0, lay.y * .5))));`,
  // 쌓은 돌: 줄마다 어긋난 이음매와 돌마다 다른 빛깔
  ashlar: `${wall} float course = floor(lay.y / .17); vec2 at1 = vec2(lay.x / .36 + .5 * mod(course, 2.0), lay.y / .17), brick = floor(at1), gap1 = min(fract(at1), 1.0 - fract(at1)) * vec2(.36, .17); float seam = smoothstep(.013, .004, min(gap1.x, gap1.y)) * near;
    diffuseColor.rgb *= mix(1.0, .86 + .26 * dot1(brick), .35 + .65 * near) * (.93 + .14 * drift1(lay * 19.0)) * (1.0 - .34 * seam) * (.88 + .20 * drift1(lay * .8));`,
  // 본섬의 짙은 아스팔트와 만나는 끝은 차차 짙어진다
  road: 'diffuseColor.rgb *= mix(vec3(.24, .23, .205), vec3(1.0), smoothstep(25.5, 46.0, length(spot.xz))); float near = 1.0 - smoothstep(6.0, 30.0, length(vViewPosition)); diffuseColor.rgb *= (.90 + .16 * drift1(spot.xz * 1.6)) * (1.0 + .34 * near * (dot1(floor(spot.xz * 46.0)) - .5));'
};
const bounce = 'vec3 face = normalize(vViewPosition), ray = inverseTransformDirection(reflect(-face, normal), viewMatrix); float rim = pow(1.0 - clamp(dot(face, normal), 0.0, 1.0), 3.0); vec3 seen = mix(horizon, zenith, smoothstep(-.02, .55, ray.y));';
const lit = 'outgoingLight += diffuseColor.rgb * vec3(1.0, .78, .50) * night * (.05 + .24 * smoothstep(14.0, 2.0, abs(spot.y - 3.5)));';
const looks = {
  steel: `{ ${bounce} outgoingLight += seen * diffuseColor.rgb * (.10 + .5 * rim); } ${lit}`, concrete: lit, ashlar: lit,
  // 가로등 밑이 밝은 밤길
  road: 'outgoingLight += diffuseColor.rgb * vec3(1.0, .80, .52) * night * .42;',
  glow: 'outgoingLight = mix(outgoingLight, vec3(1.0, .86, .58) * 1.6, night);',
  window: `{ ${bounce} outgoingLight = mix(diffuseColor.rgb * .5, seen, .22 + .5 * rim); vec3 room = floor(spot * 1.6); outgoingLight = mix(outgoingLight, vec3(1.0, .76, .42) * (.7 + .4 * dot1(room.xy + room.z)), night * step(.25, dot1(room.xz + room.y * 3.0))); }`,
  // 광안대교의 밤 불빛: 줄을 따라 빛깔이 흐른다
  led: 'vec3 hue = .5 + .5 * cos(6.2832 * (length(spot.xz) * .014 - clock * .045 + vec3(.0, .33, .67))); outgoingLight = mix(outgoingLight, mix(hue, vec3(1.0), .06) * 1.15, night);'
};
const stones = { gwangan: 'concrete', golden: 'concrete', tower: 'ashlar', harbour: 'ashlar' };

export function createSeaBridges({ parent, camera, renderer, sky, reducedMotion }) {
  const shared = { haze: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, night: { value: 0 }, clock: { value: 0 }, hazy: { value: .4 } };
  const make = (kind, settings, snow = 0) => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, ...settings });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = 'varying vec3 spot, facing;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = mat3(modelMatrix) * position; spot.y = (modelMatrix * vec4(position, 1.0)).y; facing = mat3(modelMatrix) * objectNormal;');
      shader.fragmentShader = `uniform vec3 haze, horizon, zenith; uniform float night, clock, hazy; varying vec3 spot, facing;${noise}\n` + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n${paints[kind] ?? ''}`)
        .replace('#include <opaque_fragment>', `${looks[kind] ?? ''}\n#include <opaque_fragment>`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, haze, hazy * smoothstep(70.0, 300.0, length(vViewPosition)));');
    };
    material.customProgramCacheKey = () => `sea-bridge-${kind}`;
    return dressSurface(material, snow);
  };
  const wear = { steel: make('steel', { roughness: .5 }, .2), concrete: make('concrete', { roughness: .92 }, .35), ashlar: make('ashlar', { roughness: .95 }, .35), road: make('road', { roughness: .95 }),
    glow: make('glow', { roughness: .5 }), window: make('window', { roughness: .2 }), led: make('led', { roughness: .4 }) };

  const spans = seaRoads.map(road => {
    const root = new THREE.Group();
    root.name = `sea-bridge-${road.id}`; root.position.set(road.middle[0], 0, road.middle[1]); parent.add(root);
    const step = Math.ceil(road.points.length / 14);
    return { road, root, far: null, fine: null, asked: false, sunk: 0, moors: road.ends.some(end => end.isle === 'main'), marks: road.points.filter((_, i) => i % step === 0) };
  });
  const dress = (mesh, kind, id, fine) => {
    mesh.material = wear[kind === 'stone' ? stones[id] : kind];
    mesh.castShadow = fine && (kind === 'steel' || kind === 'stone'); mesh.receiveShadow = fine && kind !== 'glow' && kind !== 'led';
  };
  loadModel('sea-bridges-far.glb').then(scene => {
    const meshes = []; scene.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
    for (const span of spans) {
      span.far = new THREE.Group();
      for (const mesh of meshes) { const [id, kind] = mesh.name.split('-'); if (id === span.road.id) { dress(mesh, kind, id, false); span.far.add(mesh); } }
      span.far.visible = !span.fine; span.root.add(span.far);
    }
  }).catch(error => console.warn('다리의 먼 모형을 불러오지 못했습니다.', error));
  const detail = span => {
    span.asked = true;
    loadModel(`bridge-${span.road.id}.glb`).then(async scene => {
      scene.traverse(mesh => { if (mesh.isMesh) dress(mesh, mesh.name, span.road.id, true); });
      scene.position.copy(span.root.position);
      await renderer.compileAsync(scene, camera, parent);
      scene.position.set(0, 0, 0); scene.visible = false;
      span.fine = scene; span.root.add(scene);
    }).catch(error => { span.asked = false; console.warn(span.road.name, '모형을 불러오지 못했습니다.', error); });
  };

  const eye = new THREE.Vector3(), tint = new THREE.Color();
  return {
    spans,
    // 다리 위에서도 차와 사람의 그림자가 따라온다(shadeIsles가 섬처럼 다룬다)
    shade: { isle: { id: 'bridges', at: { x: 0, z: 0 }, whole: 20 }, centre: out => out.set(0, 0, 0) },
    update(time, dt, night, under, adrift) {
      const { top, bottom } = sky.material.uniforms;
      shared.hazy.value = under ? 0 : .4; shared.night.value = night; shared.clock.value = reducedMotion.matches ? 0 : time;
      shared.zenith.value.copy(top.value); shared.horizon.value.copy(bottom.value); shared.haze.value.copy(tint.copy(bottom.value).convertLinearToSRGB());
      camera.getWorldPosition(eye);
      for (const span of spans) {
        const { road, root, marks, far, fine } = span;
        const goal = adrift && span.moors ? 1 : 0;
        if (span.sunk !== goal) {                      // 본섬이 돌아오면 다시 떠오른다
          span.sunk = reducedMotion.matches ? goal : Math.min(1, Math.max(0, span.sunk + Math.sign(goal - span.sunk) * dt / 2.4));
          if (Math.abs(span.sunk - goal) < .001) span.sunk = goal;
          root.position.y = -15 * span.sunk * span.sunk * (3 - 2 * span.sunk); root.visible = span.sunk < 1;
        }
        let away = Infinity;
        for (const { x, y, z } of marks) away = Math.min(away, Math.hypot(eye.x - x, eye.y - y, eye.z - z));
        if (away < 46 && !span.asked) detail(span);
        const close = Boolean(fine) && away < (fine.visible ? 74 : 66);
        if (fine) fine.visible = close;
        if (far) far.visible = !close;
      }
    }
  };
}
