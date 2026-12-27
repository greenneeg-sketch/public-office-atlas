import * as THREE from 'three';

const vertexShader = `varying vec3 direction;
  void main() {
    direction = position;
    gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;   // 가장 먼 곳: 땅과 바다가 가리지 않은 하늘에만 그려진다
  }`;
const fragmentShader = `uniform sampler2D sheet;
  uniform vec3 top, bottom, light, glow;
  uniform vec3 toward;
  uniform float cover, drift, shown, haze;
  varying vec3 direction;
  vec3 layer(float k, vec2 at) { return texture2D(sheet, vec2(at.x, (2.0 - k + clamp(at.y, .002, .998)) / 3.0)).rgb; }
  void main() {
    vec3 ray = normalize(direction);
    float up = degrees(asin(clamp(ray.y, -1.0, 1.0)));
    if (up <= .1 || up > 60.0) discard;
    // 그림은 방위 180도, 높이 60도를 담는다(scripts/blender/sky_clouds.py). 나머지 반 바퀴는 180도 돌려 쓴다.
    float c = cos(drift), s = sin(drift);
    vec2 flat2 = vec2(ray.x * c + ray.z * s, ray.x * s - ray.z * c), sun = vec2(toward.x * c + toward.z * s, toward.x * s - toward.z * c);
    float side = flat2.y < 0.0 ? -1.0 : 1.0;
    flat2 *= side; sun *= side;
    vec2 at = vec2(clamp(1.0 - atan(flat2.y, flat2.x) / 3.14159265, .0002, .9998), (-.35 + sqrt(.1225 + 2.6 * up / 60.0)) / 1.3);
    vec3 a = layer(0.0, at), b = layer(1.0, at), d = layer(2.0, at);
    // 구름양이 늘면 차례대로 피어난다.
    float born = smoothstep(d.b * .78, d.b * .78 + .2, cover * 1.06);
    float puff = clamp((b.g - (1.0 - born)) / max(born, .01), 0.0, 1.0);
    float deck = smoothstep(.70, 1.0, cover) * (.80 + .20 * d.g);
    float wisp = d.g * (.22 + .42 * cover) * (1.0 - deck);
    // 해가 있는 쪽에서 비춘 그림들을 섞는다.
    float lit = a.r * a.r * pow(max(sun.x, 0.0), 2.0) + b.r * b.r * pow(max(-sun.x, 0.0), 2.0)
      + a.g * a.g * pow(max(sun.y, 0.0), 2.0) + b.b * b.b * pow(max(-sun.y, 0.0), 2.0) + a.b * a.b * pow(max(toward.y, 0.0), 2.0);
    float near = max(dot(ray, toward), 0.0);
    lit *= 1.0 + 1.6 * pow(near, 10.0) * (1.0 - b.g * .7);          // 해 곁의 얇은 가장자리는 환하게 비친다
    vec3 air = mix(top, bottom, .62);
    float grey = dot(air, vec3(.3, .59, .11));
    vec3 body = light * lit + (mix(air, vec3(grey), .45) + glow) * d.r * d.r;
    vec3 veil = mix(bottom, light * .30 + air, .55);
    float under = 1.0 - (1.0 - wisp) * (1.0 - deck);
    vec3 color = mix(veil, body, puff / max(1.0 - (1.0 - puff) * (1.0 - under), .001));
    float far = smoothstep(0.0, 11.0, up);
    color = mix(bottom, color, mix(.50, 1.0, far) * (1.0 - haze * .45));
    float alpha = (1.0 - (1.0 - puff) * (1.0 - under)) * smoothstep(.15, 1.3, up) * (1.0 - smoothstep(46.0, 59.0, up) * (1.0 - deck));
    gl_FragColor = vec4(color, alpha * shown);
    #include <colorspace_fragment>
  }`;

const noon = new THREE.Color(1, .955, .88), dusk = new THREE.Color(1, .50, .24), moonlit = new THREE.Color(.30, .40, .62), ember = new THREE.Color(.42, .13, .05);

// 블렌더에서 부피로 빚은 구름을 하늘에 두른다. 해·달·별보다 앞, 땅보다 뒤다. 첫 화면이 뜬 뒤에 받는다.
export function createSkyClouds(scene, sky) {
  const { top, bottom } = sky.material.uniforms;
  const uniforms = {
    sheet: { value: null }, top, bottom, light: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
    toward: { value: new THREE.Vector3(0, 1, 0) }, cover: { value: 0 }, drift: { value: 0 }, shown: { value: 0 }, haze: { value: 0 }
  };
  const dome = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms, vertexShader, fragmentShader }));
  dome.name = 'sky-clouds';
  dome.frustumCulled = false; dome.renderOrder = -80; dome.visible = false;
  scene.add(dome);
  setTimeout(() => new THREE.TextureLoader().load('./assets/sky-clouds.webp', map => {
    map.colorSpace = THREE.NoColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    uniforms.sheet.value = map;
  }, undefined, error => console.warn('구름 그림을 불러오지 못했습니다.', error)), 1200);
  return {
    hide() { dome.visible = false; },
    update(delta, { cover, haze, night, twilight, drift, flash, sun, moon, moonUp }) {
      dome.visible = Boolean(uniforms.sheet.value);
      if (!dome.visible) return;
      uniforms.shown.value = Math.min(1, uniforms.shown.value + delta / 1.6);
      uniforms.cover.value = cover; uniforms.haze.value = haze; uniforms.drift.value = drift;
      uniforms.toward.value.copy(night > .5 ? moon : sun).normalize();
      const swap = Math.abs(night * 2 - 1);                         // 해에서 달로 넘어가는 동안은 하늘빛만 남긴다
      uniforms.light.value.lerpColors(noon, dusk, twilight).multiplyScalar(2.5 * (1 - haze * .55));
      if (night > .5) uniforms.light.value.copy(moonlit).multiplyScalar(.55 * moonUp);
      uniforms.light.value.multiplyScalar(swap * (1 - .55 * THREE.MathUtils.smoothstep(cover, .7, 1)));
      uniforms.glow.value.copy(ember).multiplyScalar(twilight * (1 - night * .6) * (1 - haze)).addScalar(flash * .8);   // 노을은 구름 아래까지 물들인다
    }
  };
}
