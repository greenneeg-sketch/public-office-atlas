import * as THREE from 'three';

export const breathDuration = .85;
const puffLife = .42;          // 입에서 나온 불덩이 하나가 끝까지 날아가는 시간
const burnTime = 6.5;

// 불·연기·불티·빛무리를 카메라를 보는 조각으로 그린다. 움직임은 모두 셰이더에서 계산한다.
// kind 0 뿜는 불덩이, 1 타오르는 불길, 2 연기, 3 불티, 4 빛무리
const vertexShader = `
  attribute vec4 seed;
  attribute float kind;
  uniform float time, age, steady, size, height, radius, facing, spread, ground;
  uniform vec3 mouth, heading;
  varying vec2 at;
  varying float life, look, chance, above;
  void main() {
    at = position.xy;
    look = kind; chance = seed.x; life = 0.0;
    vec3 center = vec3(0.0);
    vec2 scale = vec2(0.0), axis = vec2(0.0, 1.0);
    #ifdef BREATH
      float flight = steady > .5 ? seed.y : (age - seed.y * ${(breathDuration - .05).toFixed(2)}) / ${puffLife.toFixed(2)};
      if (kind > 3.5) {
        float power = smoothstep(0.0, .08, age) * (1.0 - smoothstep(${(breathDuration - .1).toFixed(2)}, ${(breathDuration + .1).toFixed(2)}, age));
        center = mouth + heading * .25;
        scale = vec2(1.5 * power * (1.0 + .10 * sin(time * 47.0)));
      } else if (flight > 0.0 && flight < 1.0) {
        life = flight;
        float way = 1.0 - pow(1.0 - flight, 1.55), turn = seed.x * 6.2832;
        vec3 side = vec3(heading.z, 0.0, -heading.x);
        float wide = way * (.12 + seed.z * .88) * 1.20;
        center = mouth + heading * way * 8.6 + side * cos(turn) * wide;
        center.y += -way * 1.72 + sin(turn) * wide * .62 + flight * flight * (.25 + .5 * seed.w);
        vec3 flow = (viewMatrix * vec4(heading, 0.0)).xyz;
        axis = length(flow.xy) > .15 ? normalize(flow.xy) : axis;
        float body = (.17 + way * .95) * (.75 + .5 * seed.w);
        if (kind > 2.5) { scale = vec2(.045); center += side * (seed.w - .5) * way * 2.4; center.y += seed.z * way * 1.3; }
        else scale = vec2(body, body * mix(2.3, 1.05, smoothstep(0.0, .55, way)));
      }
    #else
      float turn = facing + (seed.x - .5) * spread;
      vec3 out_ = vec3(sin(turn), 0.0, cos(turn));
      vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      vec2 rise = up.xy * max(1.0, .5 / max(length(up.xy), .01));
      float clock = steady > .5 ? 0.0 : age;
      if (kind < 1.5) {
        float tall = size * (.42 + .62 * seed.y) * (1.0 + (steady > .5 ? 0.0 : .13 * sin(time * (9.0 + 5.0 * seed.z) + seed.x * 40.0)));
        axis = rise;
        scale = vec2(tall * (.30 + .12 * seed.w), tall * .5);
        center = out_ * radius * (.55 + .5 * seed.z);
        center.y = tall * .44 + seed.w * size * .22;
      } else if (kind < 3.5) {
        float speed = kind < 2.5 ? .30 : .75;
        life = fract(seed.y + clock * speed * (.8 + .4 * seed.z));
        center = out_ * radius * (.3 + .6 * seed.z);
        if (kind < 2.5) {
          center += vec3(life * .85, size * .62 + life * height * 1.75, life * .35);
          scale = vec2(size * (.17 + life * .40));
        } else {
          center += vec3(sin(life * 9.0 + seed.w * 20.0) * .16 + life * .3, size * .3 + life * height * 1.7, cos(life * 7.0 + seed.x * 20.0) * .16);
          scale = vec2(.030 * smoothstep(0.0, .1, life) * min(1.0, size * 2.0));
        }
      } else {
        center = vec3(sin(facing), 0.0, cos(facing)) * radius * step(spread, 5.0) + vec3(0.0, size * .42, 0.0);
        scale = vec2(size * 1.25 + radius * .7) * (1.0 + (steady > .5 ? 0.0 : .06 * sin(time * 13.0)));
      }
    #endif
    vec4 view = modelViewMatrix * vec4(center, 1.0);
    view.xy += vec2(axis.y, -axis.x) * position.x * scale.x + axis * position.y * scale.y;
    #ifndef BREATH
      if (kind > .5 && kind < 1.5 && spread > 5.0) view.z += radius * 1.7 * seed.z;      // 나무는 잎 앞으로도 불길이 번진다
    #endif
    above = (inverse(viewMatrix) * view).y - ground;      // 땅에 닿는 자리를 흐려 잘린 선이 보이지 않게 한다
    gl_Position = projectionMatrix * view;
  }`;
const fragmentShader = `
  uniform float time, steady, strength;
  varying vec2 at;
  varying float life, look, chance, above;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float grain(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float billow(vec2 p) { return grain(p) * .55 + grain(p * 2.1 + 7.3) * .30 + grain(p * 4.3 + 3.1) * .15; }
  vec3 burn(float heat) {
    vec3 c = mix(vec3(.42, .022, .004), vec3(1.0, .11, .008), smoothstep(.05, .36, heat));
    c = mix(c, vec3(1.0, .40, .03), smoothstep(.32, .62, heat));
    return mix(c, vec3(1.0, .86, .42), smoothstep(.60, 1.0, heat));
  }
  void main() {
    float clock = steady > .5 ? 0.0 : time;
    vec2 from = vec2(chance * 37.0, chance * 91.0);
    vec3 color; float cover, glow = 0.0;               // cover는 뒤를 가리는 정도, glow는 더해지는 빛
    if (look < .5) {
      float n = billow(at * 1.7 + from + vec2(0.0, -clock * 3.2));
      float body = 1.0 - length(at) + (n - .5) * 1.05;
      float shape = smoothstep(.10, .52, body);
      float heat = body * 1.15 * (1.0 - life * .80) + .16 * (1.0 - life);
      float soot = smoothstep(.62, 1.0, life);
      color = mix(burn(heat), vec3(.055, .040, .036), soot * .85);
      cover = shape * mix(.80, .34, soot) * (1.0 - smoothstep(.84, 1.0, life));
      glow = (1.0 - soot) * .25;
    } else if (look < 1.5) {
      float y = at.y * .5 + .5;
      float sway = (billow(vec2(y * 1.7 + from.x, from.y - clock * 1.5)) - .5) * y * 1.35;
      float n = billow(vec2(at.x * 1.9, y * 2.5 - clock * 2.5) + from);
      float wide = (.70 * pow(max(1.0 - y, 0.0), .70) + .03) * smoothstep(-.06, .22, y);
      float body = 1.0 - abs(at.x + sway) / max(wide, .001) + (n - .52) * (1.0 + 1.5 * y);
      float shape = smoothstep(.02, .42, body) * smoothstep(1.0, .80, y) * smoothstep(0.0, .10, y);
      color = burn(clamp(body, 0.0, 1.0) * (1.12 - y * .66) + .10);
      cover = shape * .86;
      glow = .22;
    } else if (look < 2.5) {
      float n = billow(at * 1.5 + from + vec2(clock * .12, -clock * .35));
      float shape = smoothstep(.12, .85, 1.0 - length(at) + (n - .5) * .95);
      color = mix(vec3(.16, .045, .014), vec3(.036, .032, .031), smoothstep(0.0, .28, life));
      cover = shape * .66 * smoothstep(0.0, .16, life) * (1.0 - smoothstep(.45, 1.0, life));
    } else if (look < 3.5) {
      cover = smoothstep(1.0, .25, length(at)) * (1.0 - life);
      color = vec3(1.0, .50, .10); glow = 1.0;
    } else {
      float halo = max(0.0, 1.0 - length(at));
      gl_FragColor = vec4(vec3(1.0, .26, .035) * halo * halo * .27 * strength * smoothstep(0.0, .9, above), 0.0);
      #include <colorspace_fragment>
      return;
    }
    cover *= strength * smoothstep(0.0, look < .5 ? .45 : .10, above);
    if (cover < .004) discard;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * cover, cover * (1.0 - glow));
  }`;

function fireMaterial(breath) {
  return new THREE.ShaderMaterial({
    defines: breath ? { BREATH: 1 } : {}, vertexShader, fragmentShader,
    uniforms: Object.fromEntries(Object.entries({
      time: 0, age: 0, steady: 0, strength: 1, size: 0, height: 1, radius: 1, facing: 0, spread: 1, ground: 0,
      mouth: new THREE.Vector3(), heading: new THREE.Vector3(0, 0, 1)
    }).map(([name, value]) => [name, { value }])),
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
}

// counts는 kind마다의 조각 수. 앞에 적은 것이 뒤에 깔린다.
function firePieces(counts) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = [], kinds = [];
  for (const [kind, count] of counts) for (let i = 0; i < count; i++) {
    const roll = n => (i * n + .37 * (kind + 1)) % 1;
    seeds.push(roll(.6180), (i + .5) / count, roll(.7549), roll(.5698));
    kinds.push(kind);
  }
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(kinds), 1));
  geometry.instanceCount = kinds.length;
  return geometry;
}

export function createKaijuFire(scene, island, head, targets) {
  const breathPieces = firePieces([[4, 1], [0, 72], [3, 26]]);
  const burnPieces = firePieces([[4, 1], [2, 9], [1, 15], [3, 14]]);
  const stream = new THREE.Mesh(breathPieces, fireMaterial(true));
  stream.name = 'kaiju-fire-breath';
  stream.frustumCulled = false;
  stream.renderOrder = 6;
  scene.add(stream);
  // 처음 뿜을 때 멈칫하지 않게, 보이지 않는 크기로 한 번 그려 셰이더를 미리 준비한다.
  const warm = new THREE.Mesh(burnPieces, fireMaterial(false));
  warm.frustumCulled = false;
  warm.material.uniforms.strength.value = stream.material.uniforms.strength.value = 0;
  warm.onAfterRender = () => { warm.visible = false; };
  stream.onAfterRender = () => { if (!stream.material.uniforms.strength.value) stream.visible = false; };
  scene.add(warm);

  const activeFires = new Map();
  const mouth = new THREE.Vector3();

  function ignite(target, time, angle) {
    const fire = new THREE.Mesh(burnPieces, fireMaterial(false));
    fire.name = 'kaiju-impact-fire';
    fire.position.set(target.x, target.base ?? 0, target.z);
    fire.frustumCulled = false;
    fire.renderOrder = 5;
    const height = target.radius ? target.height : 2.15;
    const { uniforms } = fire.material;
    uniforms.height.value = height;
    uniforms.radius.value = target.radius ? target.radius * .62 : 2.05;
    uniforms.facing.value = angle;
    uniforms.spread.value = target.radius ? Math.PI * 2 : 2.1;      // 나무는 둘레 전체, 건물은 불을 맞은 쪽
    island.add(fire);
    activeFires.set(target, { fire, height, time });
  }

  return {
    // 다른 데서 맞은 자리에 불을 붙인다. target은 { x, z, radius?, height?, base? }
    burn(target, time, angle) { if (!activeFires.has(target) && activeFires.size < 7) ignite(target, time, angle); },
    // dive는 아래로 숙여 뿜는 기울기(0은 땅에서처럼 앞으로)
    update(time, age, heading, steady, dive = 0) {
      stream.visible = age >= 0 && age < breathDuration + (steady ? 0 : puffLife);
      if (stream.visible) {
        head.localToWorld(mouth.set(0, -.54, 1.07));
        const { uniforms } = stream.material;
        uniforms.time.value = time; uniforms.age.value = age; uniforms.steady.value = Number(steady);
        uniforms.strength.value = steady ? Math.min(1, (breathDuration - age) * 7) : 1;
        uniforms.mouth.value.copy(mouth);
        uniforms.ground.value = island.position.y;
        uniforms.heading.value.set(Math.sin(heading), -dive, Math.cos(heading));
      }
      if (age >= 0 && age < breathDuration) {
        const x = Math.sin(heading), z = Math.cos(heading);
        const reach = 8.8 * Math.min(1, .14 + age * 3.8);
        for (const target of targets()) {
          if (activeFires.has(target) || !target.group?.visible) continue;
          const dx = target.x - mouth.x, dz = target.z - mouth.z;
          const forward = dx * x + dz * z, radius = target.radius ?? 2.10;
          if (forward <= 0 || forward > reach + radius || Math.abs(dx * z - dz * x) > radius + .36 + forward * .16) continue;
          const strikeHeight = mouth.y - island.position.y - forward * (.20 + dive);
          if (strikeHeight >= (target.height ?? target.labelHeight ?? 4.0) + .54 || strikeHeight < -.5) continue;
          ignite(target, time, Math.atan2(-dx, -dz));
        }
      }

      for (const [target, { fire, height, time: litAt }] of activeFires) {
        const elapsed = time - litAt;
        if (elapsed >= burnTime) {
          fire.removeFromParent(); fire.material.dispose();
          activeFires.delete(target);
          continue;
        }
        const { uniforms } = fire.material;
        uniforms.time.value = time; uniforms.age.value = elapsed; uniforms.steady.value = Number(steady);
        uniforms.size.value = height * Math.min(1, .4 + elapsed * 2, (burnTime - elapsed) * .85);
        uniforms.ground.value = island.position.y + (target.base ?? 0);
        uniforms.strength.value = Math.min(1, (burnTime - elapsed) * 1.2);
      }
    },
    reset() {
      stream.visible = false;
      for (const { fire } of activeFires.values()) { fire.removeFromParent(); fire.material.dispose(); }
      activeFires.clear();
    }
  };
}
