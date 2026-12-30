import * as THREE from 'three';
import { christmas } from './christmas.js?v=new-year';
import { wither } from './seasons.js?v=1';

// 남쪽 잔디밭의 광장·분수·연못·정자(scripts/blender/park.py). 크리스마스 철에는 분수를 끄고 그 자리에 트리를 세운다.
export function createPark(parent, loadScenery, reducedMotion) {
  const flow = { value: 0 };
  loadScenery('park.glb', pieces => {
    for (const [name, { geometry, material }] of Object.entries(pieces)) {
      if (christmas && (name.startsWith('jet') || name.startsWith('fountain'))) continue;
      const jet = name.startsWith('jet');
      if (name === 'pond-leaf') wither(geometry);                 // 연잎과 갈대도 겨울에는 마른다
      const mesh = new THREE.Mesh(geometry, jet ? jetMaterial(flow) : material);
      if (name.endsWith('water')) material.roughness = .16;
      mesh.name = `park-${name}`;
      mesh.castShadow = !jet && !name.startsWith('ground') && !name.endsWith('water');
      mesh.receiveShadow = !jet;
      parent.add(mesh);
    }
  }, () => []);
  return time => { flow.value = reducedMotion.matches ? 0 : time; };
}

function jetMaterial(flow) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { flow },
    vertexShader: `varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float flow; varying vec3 at;
      void main() {
        float a = atan(at.z - 16.2, at.x - 1.5);
        float beads = .5 + .5 * sin(at.y * 46.0 + flow * 13.0 + sin(a * 23.0) * 4.0);
        gl_FragColor = vec4(.86, .95, .98, .26 + .42 * beads);
        #include <colorspace_fragment>
      }`
  });
}
