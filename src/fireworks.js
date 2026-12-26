import * as THREE from 'three';

// 불꽃놀이. 점마다 태어난 때와 처음 속도만 적어 두고, 움직임과 밝기는 모두 셰이더가 계산한다.
// kind 0 올라가는 불씨, 1 터지는 별, 2 늘어지는 버들, 3 타닥이는 별, 4 글자
const vertexShader = `
  attribute vec3 go, tint; attribute vec4 look;
  uniform float time, scale;
  varying vec3 color;
  void main() {
    float late = fract(look.w) * 2.0, kind = floor(look.w), age = time - look.x - late, u = age / look.y;
    color = vec3(0.0);
    gl_PointSize = 0.0;
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    if (age > 0.0 && u < 1.0) {
      vec3 at = position;
      float bright = 1.0, white = 0.0, chance = fract(look.z * 791.3 + look.x * 3.7);
      if (kind < .5) {
        at += go * (1.0 - (1.0 - u) * (1.0 - u));
        at.x += sin(age * 13.0 + chance * 6.0) * .05;
        bright = .8 * (1.0 - u * .5);
      } else if (kind > 3.5) {
        at += go * (1.0 - exp(-6.0 * age));
        at.y -= .9 * pow(max(0.0, u - .55), 2.0) * look.y;
        bright = min(1.0, (1.0 - u) * 3.0) * (.72 + .28 * sin(time * 19.0 + chance * 40.0));
        white = .8 * exp(-3.0 * age);
      } else {
        float drag = kind > 1.5 && kind < 2.5 ? 1.35 : 2.1, fall = kind > 1.5 && kind < 2.5 ? 1.25 : .85;
        float way = (1.0 - exp(-drag * age)) / drag;
        at += go * way * drag;
        at.y -= fall * (age - way);
        bright = pow(1.0 - u, 1.25);
        white = exp(-7.0 * age);
        if (kind > 2.5) bright *= u < .45 ? 1.0 : 2.1 * step(.55, fract(sin(floor(time * 22.0) * 12.9 + chance * 78.2) * 43758.5));
      }
      bright *= exp(-late * 5.5);
      color = mix(tint, vec3(1.0, .97, .88), white) * bright;
      vec4 eye = modelViewMatrix * vec4(at, 1.0);
      gl_Position = projectionMatrix * eye;
      gl_PointSize = clamp(look.z * (1.0 - late * .9) * (.6 + .4 * bright) * scale / -eye.z, 1.5, 60.0);
    }
  }`;
const fragmentShader = `
  varying vec3 color;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.0;
    if (r > 1.0) discard;
    float core = 1.0 - smoothstep(.08, .42, r), halo = pow(1.0 - r, 2.4);
    gl_FragColor = vec4(mix(color, vec3(1.0), core * .22 * max(color.r, max(color.g, color.b))) * (core + halo * .8), 1.0);
    #include <colorspace_fragment>
  }`;

export function createFireworks(parent, { small = false } = {}) {
  const room = small ? 9000 : 20000, trail = small ? 3 : 5;
  const geometry = new THREE.BufferGeometry(), data = {};
  for (const [name, size] of [['position', 3], ['go', 3], ['tint', 3], ['look', 4]]) {
    data[name] = new THREE.BufferAttribute(new Float32Array(room * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, data[name]);
  }
  data.look.array.fill(.001);
  const uniforms = { time: { value: 0 }, scale: { value: 500 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
  }));
  points.name = 'fireworks';
  points.frustumCulled = points.visible = false;
  points.raycast = () => {};
  points.renderOrder = 5;
  const view = new THREE.Vector2();
  points.onBeforeRender = (renderer, _, camera) => { uniforms.scale.value = renderer.getDrawingBufferSize(view).y * .5 * camera.projectionMatrix.elements[5]; };
  parent.add(points);

  let next = 0, last = -99, stamp = 0;
  const tone = new THREE.Color();
  function put(x, y, z, gx, gy, gz, color, born, life, size, kind, late = 0) {
    const i = next;
    next = (next + 1) % room;
    data.position.array.set([x, y, z], i * 3);
    data.go.array.set([gx, gy, gz], i * 3);
    color.toArray(data.tint.array, i * 3);
    data.look.array.set([born, life, size, kind + late / 2], i * 4);
    for (const name in data) data[name].needsUpdate = true;
    last = Math.max(last, born + life + 1);
  }
  const star = (from, go, color, born, life, size, kind, tail = trail) => {
    for (let k = 0; k < tail; k++) put(from.x, from.y, from.z, go.x, go.y, go.z, color, born, life, size, kind, k * (kind === 2 ? .085 : .05) * 5 / tail);
  };
  const go = new THREE.Vector3(), from = new THREE.Vector3();
  // 둥글게 고루 퍼지는 방향
  const sphere = (i, count, target) => {
    const y = 1 - 2 * (i + .5) / count, ring = Math.sqrt(1 - y * y), a = i * 2.39996;
    return target.set(ring * Math.cos(a), y, ring * Math.sin(a));
  };

  const words = new Map();
  // 글자를 캔버스에 그려 점의 자리로 바꾼다. 세로 1이 글자 한 줄의 높이다.
  function spell(text) {
    if (words.has(text)) return words.get(text);
    const canvas = document.createElement('canvas'), tall = 64;
    let g = canvas.getContext('2d');
    const font = `800 ${tall * .84}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
    g.font = font;
    canvas.width = Math.ceil(g.measureText(text).width) + 8; canvas.height = tall;
    g = canvas.getContext('2d', { willReadFrequently: true });
    g.font = font; g.textBaseline = 'middle'; g.fillText(text, 4, tall / 2 + 3);
    const { data: pixels } = g.getImageData(0, 0, canvas.width, tall), spots = [], step = small ? 3.4 : 2.7;
    for (let y = 0; y < tall; y += step) for (let x = 0; x < canvas.width; x += step)
      if (pixels[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] > 130) spots.push([(x - canvas.width / 2) / tall, .5 - y / tall]);
    words.set(text, spots);
    return spots;
  }

  return {
    get busy() { return points.visible; },
    rocket(time, x, z, target, rise) {
      tone.set(0xffd9a0);
      star(from.set(x, .2, z), go.set(target.x - x, target.y - .2, target.z - z), tone, time, rise, .26, 0, trail + 4);
    },
    burst(time, { x, y, z, kind, tone: first, second, reach }, side) {
      from.set(x, y, z);
      const one = new THREE.Color(first), two = new THREE.Color(second), k = small ? .6 : 1;
      put(x, y, z, 0, 0, 0, one, time, .32, reach * .8, 1);                       // 터지는 순간의 빛
      if (kind === 'ring') {
        const tilt = new THREE.Euler(Math.random() * 1.2 - .6, 0, Math.random() * 1.2 - .6), count = Math.round(64 * k);
        for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2; star(from, go.set(Math.cos(a), Math.sin(a), 0).applyEuler(tilt).multiplyScalar(reach), one, time, 1.9, .27, 1); }
        for (let i = 0; i < 40 * k; i++) star(from, sphere(i, 40 * k, go).multiplyScalar(reach * .48), two, time, 1.6, .24, 1);
      } else if (kind === 'taeguk') {                                              // 태극: 보는 쪽을 향해 빨강과 파랑이 맞물린다
        const count = Math.round(420 * k);
        for (let i = 0; i < count; i++) {
          const r = Math.sqrt((i + .5) / count), a = i * 2.39996, u = r * Math.cos(a), v = r * Math.sin(a);
          const red = Math.hypot(u + .5, v) < .5 ? true : Math.hypot(u - .5, v) < .5 ? false : v > 0;
          star(from, go.copy(side).multiplyScalar(u * reach).setY(v * reach), red ? one : two, time, 2.9, .30, 1, 2);
        }
      } else if (kind === 'palm') {
        for (let i = 0; i < 15; i++) {
          const a = i / 15 * Math.PI * 2, rise = .25 + (i % 3) * .3;
          for (let n = 0; n < 9 * k; n++) star(from, go.set(Math.cos(a), rise, Math.sin(a)).multiplyScalar(reach * (1.05 - n * .06)), n < 2 ? two : one, time, 2.3, .26, 2, 3);
        }
      } else {
        const count = Math.round((kind === 'willow' ? 105 : 130) * k), code = { willow: 2, crackle: 3 }[kind] ?? 1;
        for (let i = 0; i < count; i++) star(from, sphere(i, count, go).multiplyScalar(reach * (.93 + Math.random() * .12)), i % 9 ? one : two, time, (code === 2 ? 3.1 : 1.9) * (.85 + Math.random() * .3), .26, code);
        if (kind === 'peony') for (let i = 0; i < 46 * k; i++) star(from, sphere(i, 46 * k, go).multiplyScalar(reach * .45), two, time, 1.7, .24, 1, 2);
      }
    },
    // side는 보는 사람의 오른쪽. 글자가 뒤집혀 보이지 않는다.
    word(time, text, center, tall, life, side, color = 0xffcf6b) {
      tone.set(color);
      const hot = new THREE.Color(0xfff0c8);
      for (const [u, v] of spell(text)) {
        go.copy(side).multiplyScalar(u * tall).setY(v * tall);
        put(center.x + go.x * .12, center.y + go.y * .12, center.z + go.z * .12, go.x * .88, go.y * .88, go.z * .88, Math.random() < .3 ? hot : tone, time + Math.random() * .12, life * (.85 + Math.random() * .15), tall * .078, 4);
      }
    },
    update(time) {
      uniforms.time.value = stamp = time;
      points.visible = stamp < last;
    },
    clear() { data.look.array.fill(.001); data.look.needsUpdate = true; last = -99; }
  };
}
