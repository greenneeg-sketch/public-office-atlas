import * as THREE from 'three';
import { loadFigure } from './figures.js?v=year';
import { waterTint } from './map-island.js?v=sky-light';
import { besideWhale, companionCenter, companions, createShark, hash, schoolCenter, schools, seabedAt, seabedShape, shoreRatio, swimFish, swimShark, whaleAt } from './deep-sea.js?v=sejong';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const tile = 2.9;                                       // 해초와 산호를 심는 칸의 크기
const shoals = [...schools, ...companions];
const color = value => new THREE.Color(value);

// 바닷속: 해저, 해초 숲, 물고기 떼, 상어, 고래, 섬을 등에 진 거북이. 취재차량이 잠수할 때만 만들고 그린다.
export function createUndersea({ scene, stage, voyage, sky, ocean, ambient, sun, environment, turtle, deep, renderer, keep }) {
  const { seaLevel } = deep, { light } = ocean;
  const root = new THREE.Group();
  root.name = 'undersea';
  root.visible = false;
  voyage.add(root);
  const wet = {
    clock: { value: 0 }, waves: light.waves, deepTint: light.deepTint, shallowTint: light.shallowTint, murk: light.murk, sunward: light.sunward,
    caustic: { value: 0 }, lampAt: { value: new THREE.Vector3() }, lampWay: { value: new THREE.Vector3(0, 0, 1) }, lampPower: { value: 0 }, reach: { value: 42 }
  };
  // 물속 빛무늬와 전조등 빛, 물빛에 묻히는 거리감을 넣는다. move는 헤엄이나 물살에 흔들리는 모양이다.
  const moves = {
    fish: 'float along = .5 - position.z; transformed.x += (.012 + .11 * along * along) * sin(beat - along * 3.4);',
    shark: 'float along = clamp((1.7 - position.z) / 3.5, 0.0, 1.0); transformed.x += (.015 + .34 * along * along) * sin(beat - along * 2.7);',
    whale: 'float along = clamp((5.0 - position.z) / 11.5, 0.0, 1.0); transformed.y += 1.55 * along * along * sin(beat - along * 1.7); transformed.y += .55 * smoothstep(1.7, 4.5, abs(position.x)) * step(-2.0, position.z) * sin(beat * .5 + 1.0);',
    weed: `vec3 rootAt = instanceMatrix[3].xyz; float tall = position.y;
      transformed.x += .055 * tall * sin(clock * .8 + rootAt.x * .35 + tall * .55) * min(tall, 3.0); transformed.z += .045 * tall * cos(clock * .63 + rootAt.z * .4 + tall * .5) * min(tall, 3.0);
      transformed *= (1.0 - smoothstep(reach - 9.0, reach, distance(rootAt.xz, cameraPosition.xz))) * smoothstep(.9, 2.6, distance(rootAt.xz, cameraPosition.xz));`,
    still: 'transformed *= 1.0 - smoothstep(reach - 9.0, reach, distance(instanceMatrix[3].xz, cameraPosition.xz));'
  };
  function soak(material, move = '') {
    const swims = ['fish', 'shark', 'whale'].includes(move);
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, wet);
      shader.vertexShader = `varying vec3 wetPlace; uniform float clock, reach; ${swims ? 'attribute float beat;' : ''}\n` + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${moves[move] ?? ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wetSpot = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wetSpot = instanceMatrix * wetSpot;
          #endif
          wetPlace = (modelMatrix * wetSpot).xyz;`);
      shader.fragmentShader = `varying vec3 wetPlace; uniform sampler2D waves; uniform float clock, caustic, murk, lampPower; uniform vec3 lampAt, lampWay, sunward;
        ${waterTint}\n` + shader.fragmentShader.replace('#include <opaque_fragment>', `
          float depth = clamp(${seaLevel.toFixed(2)} - wetPlace.y, 0.0, 30.0);
          vec3 upward = inverseTransformDirection(normal, viewMatrix);
          if (caustic > 0.0) {
            vec2 spot = wetPlace.xz + wetPlace.y * .35;
            float net = texture2D(waves, spot / 10.5 + clock * vec2(.021, .013)).x + texture2D(waves, spot.yx / 8.3 - clock * vec2(.017, .024)).y - 1.0;
            float line = pow(max(0.0, 1.0 - abs(net) * 4.2), 2.6);
            outgoingLight += diffuseColor.rgb * vec3(.75, 1.0, .95) * line * caustic * ${{ weed: '.16', fish: '.45' }[move] ?? '.62'} * smoothstep(.05, .85, upward.y) * exp(-depth * .055);
          }
          if (lampPower > 0.0) {
            vec3 ray = wetPlace - lampAt; float far = length(ray);
            float inside = smoothstep(.86, .985, dot(ray / far, lampWay));
            outgoingLight += diffuseColor.rgb * vec3(1.0, .96, .86) * lampPower * inside * (.35 + .65 * max(0.0, dot(upward, -ray / far))) / (1.0 + far * far * .022);
          }
          #include <opaque_fragment>`).replace('#include <fog_fragment>', `if (murk > 0.0) {
            vec3 look = wetPlace - cameraPosition; float thick = length(look) * murk;
            gl_FragColor.rgb = mix(linearToOutputTexel(vec4(waterTintAt(normalize(look)), 1.0)).rgb, gl_FragColor.rgb, exp(-thick * thick));
          } else {
            #include <fog_fragment>
          }`);
    };
    material.customProgramCacheKey = () => 'soaked-' + move;
    material.needsUpdate = true;
    return material;
  }

  // ---- 물빛 배경과 해저
  const backdrop = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: wet,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }',
    fragmentShader: `varying vec3 way; uniform vec3 sunward; ${waterTint}
      void main() { gl_FragColor = vec4(waterTintAt(normalize(way)), 1.0);\n#include <colorspace_fragment>\n}`
  }));
  backdrop.frustumCulled = false; backdrop.renderOrder = -99;
  root.add(backdrop);
  const sand = soak(new THREE.MeshStandardMaterial({ color: 0xc9bd94, roughness: 1 }));
  const soakSand = sand.onBeforeCompile;
  sand.onBeforeCompile = shader => {
    soakSand(shader);
    shader.vertexShader = seabedShape + shader.vertexShader.replace('#include <beginnormal_vertex>', `vec2 at = (modelMatrix * vec4(position, 1.0)).xz;
      vec3 objectNormal = normalize(vec3(seabedAt(at - vec2(.4, 0.0)) - seabedAt(at + vec2(.4, 0.0)), .8, seabedAt(at - vec2(0.0, .4)) - seabedAt(at + vec2(0.0, .4))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, seabedAt(at), position.z);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      vec2 q = wetPlace.xz / vec2(25.7, 25.5); float around = atan(q.y, q.x);
      float shoreRatio = length(q) / (1.0 + .045 * sin(around * 3.0 + .5) + .025 * sin(around * 7.0 - .8));
      vec3 broad = texture2D(waves, wetPlace.xz / 31.0).xyz, fineGrain = texture2D(waves, wetPlace.zx / 4.7).xyz;
      float ripple = sin(wetPlace.x * 3.1 + wetPlace.z * 1.2 + (broad.x - .5) * 16.0 + (fineGrain.y - .5) * 4.0);
      diffuseColor.rgb *= (.84 + .30 * broad.y) * (1.0 + .10 * ripple + .22 * (fineGrain.x - .5)) * mix(.42, 1.0, smoothstep(.55, 1.45, shoreRatio));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .27, .16), smoothstep(.56, .80, broad.x) * .55);`);
  };
  sand.customProgramCacheKey = () => 'soaked-sand';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(210, 210, 150, 150).rotateX(-Math.PI / 2), sand);
  floor.frustumCulled = false;
  root.add(floor);

  // ---- 물속으로 비쳐 드는 빛줄기와 떠다니는 알갱이. 자리는 셰이더가 카메라 둘레로 되풀이한다.
  const rays = new THREE.InstancedBufferGeometry();
  rays.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  rays.setIndex([0, 1, 2, 0, 2, 3]);
  rays.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: 34 }, (_, i) => [hash(i, 4), hash(i, 5), hash(i, 6)]).flat()), 3));
  const shafts = new THREE.Mesh(rays, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...wet, bright: { value: 0 } },
    vertexShader: `attribute vec3 seed; uniform float clock; uniform vec3 sunward; varying vec2 spot; varying float glow;
      void main() {
        float span = 62.0;
        vec2 at = mod(seed.xy * span - cameraPosition.xz + span * .5, span) - span * .5;
        vec3 lean = normalize(vec3(sunward.x * .45, -1.0, sunward.z * .45)); lean.xz *= -sign(lean.y);
        vec3 top = vec3(cameraPosition.x + at.x, ${seaLevel.toFixed(2)}, cameraPosition.z + at.y);
        vec3 place = top - vec3(sunward.x * .5, 1.0, sunward.z * .5) * position.y * (11.0 + 6.0 * seed.z);
        vec3 across = normalize(cross(vec3(sunward.x * .5, 1.0, sunward.z * .5), cameraPosition - place));
        place += across * position.x * (.35 + 1.1 * seed.z) * (.55 + .9 * position.y);
        spot = position.xy;
        glow = (.45 + .55 * sin(clock * (.35 + seed.z * .5) + seed.x * 40.0)) * smoothstep(span * .5, span * .28, length(at)) * smoothstep(2.0, 7.0, length(at));
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `uniform float bright; varying vec2 spot; varying float glow;
      void main() { float side = 1.0 - abs(spot.x); gl_FragColor = vec4(vec3(.62, .95, .92), bright * max(0.0, glow) * side * side * pow(1.0 - spot.y, 1.5)); }`
  }));
  shafts.frustumCulled = false; shafts.renderOrder = 6;
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 420 * 3 }, (_, i) => hash(i, 8)), 3));
  const motes = new THREE.Points(dust, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...wet, size: { value: 2 }, bright: shafts.material.uniforms.bright },
    vertexShader: `uniform float clock, size; varying float seen;
      void main() {
        vec3 span = vec3(18.0, 12.0, 18.0), drift = clock * vec3(.10, -.05, .07) + .3 * sin(clock * .4 + position.zxy * 20.0);
        vec3 place = cameraPosition + mod(position * span + drift - cameraPosition + span * .5, span) - span * .5;
        vec4 view = viewMatrix * vec4(place, 1.0);
        seen = smoothstep(9.0, 4.0, length(view.xyz)) * smoothstep(.4, 1.4, length(view.xyz)) * step(place.y, ${seaLevel.toFixed(2)});
        gl_PointSize = size * clamp(5.0 / -view.z, .8, 3.0); gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: 'uniform float bright; varying float seen; void main() { float r = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(.80, .95, .93, seen * (.22 + bright) * (1.0 - r * r) * step(r, 1.0)); }'
  }));
  motes.frustumCulled = false; motes.renderOrder = 7;
  root.add(shafts, motes);

  // ---- 생물과 해초
  const place = new THREE.Object3D(), crowds = [], beds = {};
  place.rotation.order = 'YXZ';
  const merged = parts => {                              // 한 관절의 조각들을 하나로 이어 한 번에 그린다
    const pieces = parts.map(({ geometry }) => geometry.index ? geometry.toNonIndexed() : geometry), whole = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const all = new Float32Array(pieces.reduce((n, g) => n + g.attributes[name].array.length, 0));
      pieces.reduce((at, g) => { all.set(g.attributes[name].array, at); return at + g.attributes[name].array.length; }, 0);
      whole.setAttribute(name, new THREE.BufferAttribute(all, 3));
    }
    return whole;
  };
  function crowd(geometry, count, material, swims) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.count = 0;
    if (swims) geometry.setAttribute('beat', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    root.add(mesh);
    return mesh;
  }
  const paint = (options = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, ...options });
  let loaded = false, ready = false, soaked = false, under = false, dark = 0, hidden = [], topside = null, plantedAt = null;
  const anchor = { x: 0, y: 0, z: 0, set: false };       // 차를 천천히 뒤따르는 점
  const sharks = [0, 1, 2].map(createShark), whales = [{ size: 1 }, { size: .46, calf: true }];
  function load() {
    if (loaded) return;
    loaded = true;
    // 거북이의 겉면에도 물속 빛을 입히므로 함께 기다린다
    Promise.all([loadFigure('undersea.glb'), turtle.fetchModel()]).then(([joints]) => {
      const fishSkin = soak(paint({ side: THREE.DoubleSide, roughness: .38 }), 'fish');
      for (const kind of [0, 1, 2]) {
        const groups = shoals.map((school, index) => ({ school, index })).filter(({ school }) => school.kind === kind);
        const count = groups.reduce((sum, { school }) => sum + school.count, 0);
        const mesh = crowd(merged(joints.get('fish' + kind)), count, fishSkin, true);
        crowds.push({ mesh, fish: groups.flatMap(({ school, index }) => Array.from({ length: school.count }, (_, i) => ({ school, index, n: index * 200 + i, x: 0, y: 0, z: 0, yaw: 0, dodge: [0, 0, 0], beat: hash(i, index) * 6 }))) });
        mesh.count = count;
      }
      beds.shark = crowd(merged(joints.get('shark')), sharks.length, soak(paint({ roughness: .45 }), 'shark'), true); beds.shark.count = sharks.length;
      beds.whale = crowd(merged(joints.get('whale')), whales.length, soak(paint({ roughness: .5 }), 'whale'), true); beds.whale.count = whales.length;
      const weed = soak(paint({ side: THREE.DoubleSide, roughness: .7 }), 'weed'), still = soak(paint({ side: THREE.DoubleSide, roughness: .95 }), 'still');
      for (const [name, count, material] of [['kelp', 230, weed], ['grass', 420, weed], ['coral2', 120, weed], ['coral0', 120, still], ['coral1', 120, still], ['rock', 170, still], ['star', 60, still]])
        beds[name] = crowd(merged(joints.get(name)), count, material);
      turtle.wearBelly(joints.get('belly'));
      ready = true; soaked = false;
    }).catch(error => { loaded = false; console.warn('바닷속 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
  }
  // 칸마다 무엇이 자랄지는 자리로 정해져 있어, 돌아와도 같은 바다다.
  function plant(x, z) {
    const column = Math.round(x / tile), row = Math.round(z / tile);
    if (plantedAt === column + ',' + row) return;
    plantedAt = column + ',' + row;
    const spread = Math.ceil(wet.reach.value / tile), used = {};
    const put = (name, px, pz, size, seed, sink = 0, lean = 0) => {
      const mesh = beds[name], at = used[name] ?? 0;
      if (at >= mesh.instanceMatrix.count) return;
      place.position.set(px, seabedAt(px, pz) - sink, pz);
      place.rotation.set(lean, seed * 6.28, lean * .6);
      place.scale.setScalar(size); place.updateMatrix();
      mesh.setMatrixAt(at, place.matrix); used[name] = at + 1;
    };
    const cells = [];
    for (let i = -spread; i <= spread; i++) for (let j = -spread; j <= spread; j++) if (Math.hypot(i, j) <= spread) cells.push([i, j]);
    cells.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));      // 모자라면 먼 것부터 뺀다
    for (const [i, j] of cells) {
      const c = column + i, r = row + j, seed = hash(c, r), other = hash(r + 31, c - 17), size = hash(c + 7, r + 3);
      const px = (c + (hash(c, r + 9) - .5) * .9) * tile, pz = (r + (hash(c + 5, r) - .5) * .9) * tile, shade = shoreRatio(px, pz);
      const forest = Math.sin(px * .085 + 1.1) * Math.sin(pz * .075 - .4) + .4 * Math.sin(px * .19 + pz * .13), reef = Math.sin(px * .11 - 1.7) * Math.cos(pz * .10 + .9);
      if (shade < .95) { if (seed < .16) put('rock', px, pz, .5 + size * 1.1, other, .2, .2); else if (seed < .22) put('star', px, pz, 1 + size, other); continue; }
      if (forest > .30 && seed < .55) { put('kelp', px, pz, .55 + size * .75, other); if (other < .4) put('grass', px + .8, pz + .5, 1 + size, seed); }
      else if (reef > .25 && seed < .72) {
        put(['coral0', 'coral1', 'coral2'][Math.floor(other * 3)], px, pz, .8 + size * 1.3, seed, .05);
        if (size > .4) put(['coral0', 'coral1', 'coral2'][Math.floor(size * 9) % 3], px + 1.1, pz + .7, .6 + other, size, .05);
        if (seed < .22) put('rock', px - 1, pz + .8, .7 + size, other, .15, .15);
      } else if (seed < .34) put('grass', px, pz, .9 + size * 1.2, other);
      else if (seed < .43) put('rock', px, pz, .5 + size * 1.8, other, .2, .2);
      else if (seed < .47) put('star', px, pz, 1.1 + size, other);
    }
    for (const name of ['kelp', 'grass', 'coral0', 'coral1', 'coral2', 'rock', 'star']) { beds[name].count = used[name] ?? 0; beds[name].instanceMatrix.needsUpdate = true; }
  }
  const stand = (mesh, i, { x, y, z, yaw, pitch = 0, bank = 0, size = 1, beat }) => {
    place.position.set(x, y, z); place.rotation.set(pitch, yaw, bank); place.scale.setScalar(size); place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
    if (beat !== undefined) mesh.geometry.attributes.beat.array[i] = beat;
  };
  const show = mesh => { mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.beat.needsUpdate = true; };

  const tints = { shallow: [color(0x3fb2d2), color(0x0f3f62)], deep: [color(0x064a7a), color(0x020e20)], ground: [color(0x3f8f98), color(0x14384a)], sun: color(0xc4f3ee), air: color(0x9fdde0) };
  // 물 밑에서는 보이지 않는 섬 위의 것들을 잠시 그리지 않는다.
  function findTopside() {
    const box = new THREE.Box3();
    topside = stage.children.filter(part => !keep(part) && !box.setFromObject(part).isEmpty() && box.min.y > seaLevel - .05);
  }
  return {
    get under() { return under; },
    get whale() { return ready ? whales[0] : null; },
    get sharks() { return ready ? sharks : []; },
    root, load,
    // 차가 물속에 있는 동안 생물을 움직인다. 고래에 닿은 차는 옆으로 밀어낸다.
    swim(car, time, dt, steady) {
      if (car.mode === 'water') load();
      if (car.mode !== 'dive' && !under) { if (root.visible) root.visible = false; return; }
      load();
      const pace = steady ? 0 : dt, now = steady ? 0 : time;
      if (!ready) return;
      const fresh = !anchor.set || Math.hypot(car.x - anchor.x, car.z - anchor.z) > 26;
      for (const axis of ['x', 'y', 'z']) anchor[axis] = fresh ? car[axis] : damp(anchor[axis], car[axis], .7, dt);
      anchor.set = true;
      const centers = shoals.map((school, i) => i < schools.length ? schoolCenter(school, i, now) : companionCenter(school, i, now, anchor, deep));
      for (const { mesh, fish } of crowds) {
        fish.forEach((one, i) => {
          swimFish(one, one.school, centers[one.index], one.n, now, car, dt);
          one.beat += pace * (7 + 5 * hash(one.n, 7) + 9 * Math.min(1, Math.hypot(...one.dodge)));
          stand(mesh, i, { ...one, size: one.school.size * 1.3 * (.75 + .5 * hash(one.n, 9)) });
        });
        show(mesh);
      }
      sharks.forEach((shark, i) => { if (pace) swimShark(shark, deep, car, time, Math.min(dt, .05)); stand(beds.shark, i, shark); });
      whales.forEach((whale, i) => {
        Object.assign(whale, whaleAt(now, whale.calf), { beat: now * (whale.calf ? 1.5 : 1.0) });
        if (car.mode === 'dive' && besideWhale(car, whale, whale.size)) car.speed *= Math.exp(-2 * dt);
        stand(beds.whale, i, whale);
      });
      show(beds.shark); show(beds.whale);
      plant(car.x, car.z);
    },
    // 그리기 직전에 부른다. 카메라가 물 밑이면 하늘과 빛을 물속의 것으로 바꾼다. 환경은 매 화면 새로 정해지므로 되돌릴 것이 없다.
    look(camera, car, time, dt, steady, weak) {
      const now = Boolean(car) && camera.position.y < seaLevel;
      if (now !== under) {
        under = now; root.visible = now; light.murk.value = 0;
        if (now && !topside) findTopside();
        turtle.attend(null);
      }
      if (!now) { wet.caustic.value = wet.lampPower.value = 0; return; }
      const night = environment.sky.night, depth = seaLevel - camera.position.y;
      dark = clamp(night * .8 + depth / 22 * .5, 0, 1);
      turtle.attend(car, time, dt, steady);
      if (!soaked && ready) { soaked = true; for (const material of turtle.skins()) soak(material); }
      wet.clock.value = steady ? 0 : time;
      wet.reach.value = weak ? 30 : 42;
      light.shallowTint.value.lerpColors(...tints.shallow, night).multiplyScalar(lerp(1, .62, smoothstep(depth, 0, 18)));
      light.deepTint.value.lerpColors(...tints.deep, night).multiplyScalar(lerp(1.25, .8, smoothstep(depth, 0, 18)));
      light.murk.value = .0205;
      const middle = scene.fog.color.copy(light.deepTint.value).lerp(light.shallowTint.value, .45);
      scene.fog.density = light.murk.value;
      sky.material.uniforms.top.value.copy(middle); sky.material.uniforms.bottom.value.copy(middle);
      environment.hideSky();
      ambient.color.copy(tints.air).lerp(light.shallowTint.value, .35); ambient.groundColor.lerpColors(...tints.ground, night);
      ambient.intensity = lerp(1.75, .95, night) * lerp(1, .78, smoothstep(depth, 0, 18));
      sun.color.lerp(tints.sun, .75); sun.intensity *= lerp(.85, .5, smoothstep(depth, 0, 18));
      const day = 1 - night * .82;
      wet.caustic.value = 1.1 * day;
      shafts.material.uniforms.bright.value = .20 * day;
      motes.material.uniforms.size.value = 2.2 * renderer.getPixelRatio();
      // 차 앞의 전조등
      const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), nose = Math.cos(car.pitch);
      wet.lampAt.value.set(car.x + sin * .5, car.y + .75, car.z + cos * .5);
      wet.lampWay.value.set(sin * nose, -Math.sin(car.pitch + .10), cos * nose).normalize();
      wet.lampPower.value = smoothstep(car.sub, .6, 1) * lerp(.35, 2.2, dark);
      floor.position.set(Math.round(camera.position.x / 1.4) * 1.4, 0, Math.round(camera.position.z / 1.4) * 1.4);
      hidden = topside.filter(part => part.visible);
      for (const part of hidden) part.visible = false;
    },
    // 그린 뒤에 부른다.
    after() { for (const part of hidden) part.visible = true; hidden = []; },
    end() { under = false; root.visible = false; light.murk.value = wet.caustic.value = wet.lampPower.value = 0; topside = null; turtle.attend(null); }
  };
}
