import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const distance = `
  uniform sampler2D depth; uniform vec2 range;
  float far(vec2 at) { return range.x * range.y / (range.y - texture2D(depth, at).x * (range.y - range.x)); }`;

/** 아웃포커스. 화면에 그리는 색 그대로 한 장 그린 뒤, 초점에서 먼 곳을 렌즈처럼 번지게 한다. */
export function createFilmFocus(renderer, small) {
  const range = { value: new THREE.Vector2() }, depth = { value: null };
  // 초점 거리를 한 점에 담아 두고 새 거리로 조금씩 옮긴다. 그래서 초점이 툭 튀지 않는다.
  const kept = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const measure = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { depth, range, aim: { value: new THREE.Vector2(.5, .5) }, reach: { value: new THREE.Vector2() }, ease: { value: 1 } },
    vertexShader, fragmentShader: distance + `
      uniform vec2 aim, reach; uniform float ease;
      void main() {
        float d = far(aim);
        d = min(d, min(far(aim + vec2(reach.x, 0.)), far(aim - vec2(reach.x, 0.))));
        d = min(d, min(far(aim + vec2(0., reach.y)), far(aim - vec2(0., reach.y))));
        gl_FragColor = vec4(d, 0., 0., ease);
      }`,
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    depthTest: false, depthWrite: false, toneMapped: false
  }));
  const blur = samples => new FullScreenQuad(new THREE.ShaderMaterial({
    defines: { SAMPLES: samples },
    uniforms: { depth, range, picture: { value: null }, kept: { value: kept.texture }, power: { value: 0 }, mm: { value: 28 },
      high: { value: 1 }, pixel: { value: new THREE.Vector2() } },
    vertexShader, fragmentShader: distance + `
      varying vec2 spot;
      uniform sampler2D picture, kept; uniform float power, mm, high; uniform vec2 pixel;
      // 밝은 불빛이 흐려져도 회색이 되지 않고 동그랗게 남도록 밝기를 폈다가 되돌린다.
      vec3 open(vec2 at) { vec3 c = pow(texture2D(picture, at).rgb, vec3(2.2)); return c / (1.3 - max(c.r, max(c.g, c.b))); }
      vec3 shut(vec3 c) { return pow(c * 1.3 / (1. + max(c.r, max(c.g, c.b))), vec3(1. / 2.2)); }
      void main() {
        float focus = max(texture2D(kept, vec2(.5)).r, .12), widest = .026 * high;
        float spread = power * high / max(focus * 1000. - mm, mm * .5);
        float here = far(spot), own = min(spread * abs(here - focus) / here, widest);
        // 점마다 돌려 찍어 번진 빛에 소용돌이 무늬가 남지 않게 한다.
        float twist = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
        // 또렷한 점은 가까이만 살핀다. 앞에 흐린 것이 있을 때만 멀리까지 찾는다.
        float reach = min(own * 2. + 1.5, widest);
        for (int i = 0; i < 12; i++) {
          float ring = (float(i) + 1.) / 12. * widest, turn = float(i) * 2.39996323 + twist, there = far(spot + vec2(cos(turn), sin(turn)) * ring * pixel);
          if (there < here) reach = max(reach, min(spread * abs(there - focus) / there, widest));
        }
        vec3 sum = open(spot); float count = 1.;
        for (int i = 0; i < SAMPLES; i++) {
          float ring = sqrt((float(i) + .5) / float(SAMPLES)) * reach, turn = float(i) * 2.39996323 + twist;
          vec2 at = spot + vec2(cos(turn), sin(turn)) * ring * pixel;
          float there = far(at), size = min(spread * abs(there - focus) / there, widest);
          if (there > here) size = min(size, own * 2.);   // 뒤의 흐린 배경이 앞의 또렷한 것을 덮지 않는다
          float soft = min(reach * .08 + .5, ring);   // 초점이 맞은 점에는 이웃이 섞이지 않는다
          sum += mix(sum / count, open(at), smoothstep(ring - soft, ring + soft, size));
          count += 1.;
        }
        gl_FragColor = vec4(shut(sum / count), 1.);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false
  }));
  const live = blur(small ? 40 : 64);
  let fine = null, picture = null, settled = false;

  function fit(width, height) {
    if (picture?.width === width && picture.height === height) return;
    free();
    picture = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8',
      depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType) });
    picture.isXRRenderTarget = true;   // 화면에 바로 그릴 때와 같은 톤·색으로 그리게 한다
  }
  function free() {
    picture?.depthTexture.dispose();
    picture?.dispose();
    picture = null;
  }
  return {
    /** aim: 화면에서 초점을 맞출 자리(0~1, 왼쪽 아래부터). high: 렌즈에 담기는 틀의 높이(픽셀). still: 저장할 사진 한 장 */
    render(scene, camera, { aim, power, mm, high, dt, still = false }) {
      const { x: width, y: height } = renderer.getDrawingBufferSize(new THREE.Vector2());
      const working = picture;
      if (still) picture = null;
      fit(width, height);
      renderer.setRenderTarget(picture);
      renderer.clear();
      renderer.render(scene, camera);
      depth.value = picture.depthTexture;
      range.value.set(camera.near, camera.far);
      const { autoClear } = renderer;
      renderer.autoClear = false;
      if (!still) {
        const { uniforms } = measure.material;
        uniforms.aim.value.copy(aim);
        uniforms.reach.value.set(.008 * height / width, .008);
        uniforms.ease.value = settled ? 1 - Math.exp(-9 * dt) : 1;
        settled = true;
        renderer.setRenderTarget(kept);
        measure.render(renderer);
      }
      const lens = still ? fine ??= blur(180) : live, { uniforms } = lens.material;
      uniforms.picture.value = picture.texture;
      uniforms.power.value = power;
      uniforms.mm.value = mm;
      uniforms.high.value = high;
      uniforms.pixel.value.set(1 / width, 1 / height);
      renderer.setRenderTarget(null);
      lens.render(renderer);
      renderer.autoClear = autoClear;
      if (still) { free(); picture = working; }
    },
    rest() { free(); settled = false; }
  };
}
