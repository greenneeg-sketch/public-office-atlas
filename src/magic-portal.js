import * as THREE from 'three';

// 노란 불꽃이 튀는 마법 포탈. 불꽃 하나하나는 번호와 시각만으로 자리가 정해져, 화면을 그리는 동안 따로 계산하지 않는다.
const { clamp, smoothstep } = THREE.MathUtils;
const noise = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
// 빛을 더하면서 뒤도 조금 가려 밝은 낮에도 불꽃 색이 남는다
const burning = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const sparkVertex = `
  attribute vec4 seed;
  uniform float clock, radius, sweep, power, deep; uniform vec2 screen;
  varying vec2 at; varying float heat, fade;
  ${noise}
  void main() {
    float life = .35 + .75 * seed.x * seed.x, turn = clock / life + seed.y * 7.0, n = floor(turn), age = (turn - n) * life;
    float h1 = hash(seed.zw * 91.7 + n * .137), h2 = hash(seed.wx * 57.3 + n * .311), h3 = hash(seed.yz * 73.1 + n * .533);
    // 주문을 외우는 동안에는 테두리를 그려 나가는 끝에서 많이 튄다
    float head = sweep < 1.0 && h3 < .6 ? sweep - h1 * .05 : h1;
    float a = 1.5708 - 6.28319 * head;
    vec2 out2 = vec2(cos(a), sin(a)), along = vec2(out2.y, -out2.x);
    vec3 go = vec3(along * (1.0 + 2.3 * h2) + out2 * (h3 * 1.7 - .25), deep > 0.0 ? (seed.w < .5 ? 1.0 : -1.0) * hash(seed.xy * 31.0 + n) * 1.3 : (hash(seed.xy * 31.0 + n) - .5) * 1.5);
    float slow = exp(-2.1 * age);
    vec3 spot = vec3(out2 * radius, seed.w < .5 ? deep : -deep) + go * (1.0 - slow) / 2.1 - vec3(0.0, 1.25 * age * age, 0.0);
    vec3 speed = go * slow - vec3(0.0, 2.5 * age, 0.0);
    vec4 tip = projectionMatrix * modelViewMatrix * vec4(spot, 1.0), tail = projectionMatrix * modelViewMatrix * vec4(spot - speed * (.03 + .05 * h2), 1.0);
    vec2 way = (tip.xy / tip.w - tail.xy / tail.w) * screen;
    way = length(way) > .001 ? normalize(way) : vec2(0, 1);
    float u = age / life, wide = max(.011 * (1.3 - u) * projectionMatrix[1][1] * screen.y / max(tip.w, .1), 1.0);
    vec4 here = mix(tail, tip, position.y);
    here.xy += vec2(way.y, -way.x) * position.x * wide / screen * here.w;
    bool off = seed.x * .4 + seed.z * .6 > power || head > sweep || tip.w < .05 || tail.w < .05;
    gl_Position = off ? vec4(0.0, 0.0, 2.0, 1.0) : here;
    at = position.xy; heat = (1.0 - u) * (.75 + .5 * h2); fade = smoothstep(1.0, .55, u) * (.7 + .3 * hash(vec2(floor(clock * 24.0), seed.w * 99.0)));
  }`;
const sparkFragment = `
  varying vec2 at; varying float heat, fade;
  void main() {
    float body = (1.0 - at.x * at.x) * smoothstep(0.0, .85, at.y);
    vec3 ink = mix(vec3(1.0, .36, .03), mix(vec3(1.0, .72, .16), vec3(1.0, .97, .78), smoothstep(.65, 1.05, heat)), smoothstep(.15, .7, heat));
    float a = body * fade;
    gl_FragColor = vec4(ink * a * 1.15, a * .72);
  }`;
const flat = 'varying vec2 spot; varying vec3 eye; void main() { spot = position.xy; eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const rimFragment = `
  uniform float clock, radius, sweep, glow; varying vec2 spot; varying vec3 eye;
  ${noise}
  void main() {
    float r = length(spot) / radius, turn = fract(.25 - atan(spot.y, spot.x) / 6.28319);
    if (turn > sweep) discard;
    float spin = turn * 6.28319;
    vec2 round2 = vec2(cos(spin - clock * 5.0), sin(spin - clock * 5.0));
    float flame = drift(round2 * 9.0 + r * 21.0) * .6 + drift(round2 * 23.0 - r * 37.0 + clock * 3.0) * .4;
    float gap = abs(r - 1.0 - (flame - .5) * .09);
    float wire = exp(-gap * 62.0) * 1.35 + exp(-gap * 15.0) * .5 * flame;
    float a = clamp(wire * glow, 0.0, 1.0) * smoothstep(1.32, 1.12, r) * smoothstep(.72, .86, r);
    vec3 ink = mix(vec3(1.0, .38, .03), vec3(1.0, .93, .62), smoothstep(.35, 1.15, wire));
    gl_FragColor = vec4(ink * a, a * .8);
  }`;
const viewFragment = `
  uniform float clock, radius, iris; uniform sampler2D picture; uniform vec2 crop; varying vec2 spot; varying vec3 eye;
  ${noise}
  void main() {
    float r = length(spot) / radius, a = atan(spot.y, spot.x);
    float ragged = (drift(vec2(cos(a), sin(a)) * 5.0 + clock * 1.7) - .5) * .16 * (1.0 - .8 * iris);
    if (r + ragged > iris) discard;
    float edge = smoothstep(.55, 1.0, r / max(iris, .01));
    vec2 swirl = vec2(-spot.y, spot.x) * edge * edge * .22 * sin(clock * 2.2 + r * 9.0);
    // 보는 자리에 따라 너머의 풍경이 조금 밀려 보인다
    vec2 slide = clamp(eye.xy / max(abs(eye.z), .8), -1.0, 1.0) * -.09;
    vec2 at = (spot + swirl) / radius * .40 * vec2(gl_FrontFacing ? 1.0 : -1.0, 1.0) + slide;
    vec3 seen = texture2D(picture, clamp(.5 + at * crop, .002, .998)).rgb;
    float ember = drift(vec2(a * 3.0 - clock * 2.0, r * 9.0 - clock)) * edge;
    seen = mix(seen, vec3(1.0, .62, .16), ember * .55) + vec3(1.0, .5, .1) * pow(edge, 5.0) * .55;
    gl_FragColor = vec4(seen, 1.0);
  }`;

// deep: 두꺼운 고리에 끼운 포탈이면 불꽃이 고리의 앞면과 뒷면에서 튄다
export function createMagicPortal({ parent, radius, deep = 0, count = 1100 }) {
  const root = new THREE.Group();
  root.name = 'magic-portal'; root.visible = false;
  parent.add(root);
  const shared = { clock: { value: 0 }, radius: { value: radius }, sweep: { value: 0 }, iris: { value: 0 }, power: { value: 1 }, glow: { value: 1 }, deep: { value: deep }, screen: { value: new THREE.Vector2(1, 1) }, picture: { value: null }, crop: { value: new THREE.Vector2(1, 1) } };
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
  shape.instanceCount = count;
  const sparks = new THREE.Mesh(shape, new THREE.ShaderMaterial({ ...burning, uniforms: shared, vertexShader: sparkVertex, fragmentShader: sparkFragment }));
  const rim = new THREE.Mesh(new THREE.RingGeometry(radius * .7, radius * 1.34, 72, 1), new THREE.ShaderMaterial({ ...burning, uniforms: shared, vertexShader: flat, fragmentShader: rimFragment }));
  const view = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.02, 72), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: flat, fragmentShader: viewFragment }));
  sparks.frustumCulled = rim.frustumCulled = false;
  sparks.renderOrder = 9; rim.renderOrder = 8;
  root.add(view, rim, sparks);
  return {
    root,
    set({ x, y, z, yaw }) { root.position.set(x, y, z); root.rotation.y = yaw; },
    // 포탈 너머로 보일 그림(FramebufferTexture). 짧은 변에 맞춰 가운데를 쓴다.
    show(picture) {
      const { width, height } = picture.image, side = Math.min(width, height);
      shared.picture.value = picture; shared.crop.value.set(side / width, side / height);
    },
    // level: 0 닫힘 ~ 1 열림. grow가 참이면 작은 고리에서 커지며 열린다.
    update(time, level, { grow = false, closing = false, steady = false, width = 1, height = 1 } = {}) {
      root.visible = level > 0;
      if (!root.visible) return;
      const wide = closing ? smoothstep(level, 0, 1) : grow ? .12 + .88 * smoothstep(level, .1, .9) : 1;
      root.scale.setScalar(Math.max(.001, wide));
      shared.clock.value = steady ? time * .25 : time;
      shared.sweep.value = closing ? 1 : clamp(level / (grow ? .3 : .6), 0, 1);
      shared.iris.value = closing ? 1 : smoothstep(level, grow ? .3 : .55, 1) * 1.03;
      view.visible = Boolean(shared.picture.value) && shared.iris.value > .01;
      shared.power.value = steady ? .3 : level < 1 ? 1 : .8;
      shared.screen.value.set(width, height);
    }
  };
}
