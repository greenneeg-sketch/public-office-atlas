import * as THREE from 'three';
import { loadFigure, wearFigure } from './figures.js?v=year';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const lift = .348;                       // 사령탑과 잠망경은 지붕 높이 .632에 맞춰 만들었다. 지금 지붕은 .98이다

function bubbleDot() {
  const size = 32, pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1, r = Math.hypot(x, y);
    const rim = smoothstep(r, .55, .86) * (1 - smoothstep(r, .88, 1)), glint = 1 - smoothstep(Math.hypot(x + .34, y - .36), .08, .24);
    pixels.set([255, 255, 255, 255 * Math.min(1, rim * .85 + glint + (r < .88 ? .12 : 0))], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 바닷속으로 들어가면 취재차량에서 나오는 잠수함 부품과 물방울, 앞을 비추는 빛줄기. 모형은 처음 물에 들어갈 때 받는다.
export function createVanSub(van, sea) {
  const root = new THREE.Group();
  root.name = 'van-sub';
  root.visible = false;
  van.add(root);
  const group = (parent, x = 0, y = 0, z = 0) => { const made = new THREE.Group(); made.position.set(x, y, z); parent.add(made); return made; };
  const head = group(root, 0, .555, .5), collar = group(head, 0, -.555, -.5), dome = group(head, 0, -.555, .19);
  const domeShape = group(dome, 0, 0, -.69), sail = group(root), scope = group(root), lamp = group(root, 0, 1.12, .5);
  lamp.scale.y = -1;
  const mirrored = [1, -1].map(side => { const half = group(root); half.scale.x = side; return half; });
  const tanks = mirrored.map(half => group(half, .27, .2, -.02)), arms = mirrored.map(half => group(half, .15, .12, .5));
  const planes = mirrored.flatMap(half => [group(half, .38, .40, .5), group(half, .16, .285, -.9)]);
  const rudders = [1, -1].map(way => { const fin = group(root, 0, .285 + way * .16, -.9); fin.scale.y = way; return fin; });
  // 물속에 퍼지는 전조등 빛
  const cone = new THREE.CylinderGeometry(.05, 1.25, 6, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 3);
  const glow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { power: { value: 0 } },
    vertexShader: `varying float far; varying float facing;
      void main() {
        far = position.z / 6.0;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        facing = abs(dot(normalize(normalMatrix * vec3(normalize(position.xy), .2)), normalize(-seen.xyz)));
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `uniform float power; varying float far; varying float facing;
      void main() { gl_FragColor = vec4(vec3(.80, .95, 1.0), power * pow(1.0 - far, 2.0) * pow(facing, 1.6)); }`
  });
  const beams = [-.15, .15].map(x => { const beam = new THREE.Mesh(cone, glow); beam.position.set(x, 1.12, .55); beam.rotation.x = .10; beam.renderOrder = 5; root.add(beam); return beam; });

  const count = 170, points = new Float32Array(count * 3), alphas = new Float32Array(count * 4);
  const bubbles = Array.from({ length: count }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, left: 0, life: 1, at: 0 }));
  const foam = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: bubbleDot(), size: .11, vertexColors: true, transparent: true, depthWrite: false }));
  foam.geometry.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  foam.geometry.setAttribute('color', new THREE.BufferAttribute(alphas, 4).setUsage(THREE.DynamicDrawUsage));
  foam.name = 'van-bubbles';
  foam.frustumCulled = false; foam.visible = false; foam.renderOrder = 4;
  sea.add(foam);
  let next = 0, owed = 0, loaded = false, alive = false;

  function blow(car, all) {
    const bubble = bubbles[next];
    next = (next + 1) % count;
    const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), side = (Math.random() - .5) * (all ? .9 : .28), back = all ? Math.random() * 1.6 - .9 : -1.02;
    bubble.x = car.x + side * cos + back * sin; bubble.z = car.z - side * sin + back * cos;
    bubble.y = car.y + (all ? .1 + Math.random() * .8 : .2 + Math.random() * .2 + car.pitch * 1);
    const push = -(1 + Math.abs(car.speed) * .22) * (all ? .2 : 1);
    bubble.vx = push * sin + (Math.random() - .5) * .5; bubble.vz = push * cos + (Math.random() - .5) * .5; bubble.vy = Math.random() * .3;
    bubble.life = bubble.left = 1.4 + Math.random() * 1.8; bubble.at = Math.random() * 9;
  }

  return {
    load() {
      if (loaded) return;
      loaded = true;
      loadFigure('press-van-sub.glb').then(joints => {
        const clear = new THREE.MeshStandardMaterial({ color: 0xc8f0fa, roughness: .05, metalness: .1, transparent: true, opacity: .26, depthWrite: false, side: THREE.DoubleSide });
        wearFigure(collar, joints.get('collar'));
        for (const glass of wearFigure(domeShape, joints.get('dome'), { glass: clear })) glass.renderOrder = 3;
        wearFigure(sail, joints.get('sail')); wearFigure(scope, joints.get('scope')); wearFigure(lamp, joints.get('lamp'));
        for (const [parts, name] of [[tanks, 'tank'], [arms, 'beam'], [planes, 'plane'], [rudders, 'rudder']]) for (const part of parts) wearFigure(part, joints.get(name));
      }).catch(error => { loaded = false; console.warn('잠수함 모형을 불러오지 못했습니다. 다음에 다시 받습니다.', error); });
    },
    // dark(0~1)는 전조등이 도드라지는 정도
    update(car, input, seaLevel, dt, time, steady, dark) {
      const { sub } = car, diving = car.mode === 'dive';
      if (diving || car.mode === 'water') this.load();
      root.visible = sub > .001;
      const front = smoothstep(sub, 0, .5), glass = smoothstep(sub, .35, .85), top = smoothstep(sub, .1, .7), late = smoothstep(sub, .6, 1);
      head.scale.set(lerp(.88, 1, front), lerp(.88, 1, front), lerp(.7, 1, front));
      dome.scale.z = Math.max(.02, glass); dome.visible = glass > .02;
      sail.position.y = lift - .36 * (1 - top);
      scope.position.y = lift - .66 * (1 - late);
      scope.rotation.y = 0;
      lamp.position.y = lerp(.90, 1.12, top); lamp.visible = top > .05;
      tanks.forEach(tank => { tank.position.y = lerp(.22, .055, front); tank.scale.setScalar(lerp(.7, 1, front)); });
      arms.forEach((arm, i) => { arm.position.z = lerp(.2, .56, late); arm.rotation.x = steady ? 0 : Math.sin(time * 1.3 + i * 2) * .10; });
      planes.forEach((plane, i) => { plane.scale.x = Math.max(.02, top); plane.rotation.x = clamp(input.lift, -1, 1) * .45 * (i % 2 ? 1 : -1); });
      rudders.forEach(rudder => { rudder.scale.y = Math.sign(rudder.scale.y) * Math.max(.02, top); rudder.rotation.y = car.steer * .9; });
      glow.uniforms.power.value = late * lerp(.10, .34, dark);
      beams.forEach(beam => { beam.visible = late > .02; });

      if (diving) alive = true;
      foam.visible = alive;
      if (!alive) return;
      if (!steady && dt > 0) {
        if (diving) owed = Math.min(26, owed + dt * (4 + Math.abs(car.speed) * 5 + car.boosting * 60) + (car.splashed ?? 0) * 60 + (sub < 1 ? dt * 55 : 0));
        while (owed >= 1) { blow(car, sub < 1); owed--; }
      }
      let left = 0;
      bubbles.forEach((bubble, i) => {
        if (bubble.left > 0) {
          bubble.left -= dt; left++;
          bubble.vy = damp(bubble.vy, 1.5, 1.6, dt);
          const drag = Math.exp(-1.8 * dt);
          bubble.vx *= drag; bubble.vz *= drag;
          bubble.x += (bubble.vx + Math.sin(time * 5 + bubble.at) * .12) * dt; bubble.y += bubble.vy * dt; bubble.z += bubble.vz * dt;
          if (bubble.y > seaLevel - .04) bubble.left = 0;
        }
        points[i * 3] = bubble.x; points[i * 3 + 1] = bubble.y; points[i * 3 + 2] = bubble.z;
        alphas[i * 4] = .85; alphas[i * 4 + 1] = .97; alphas[i * 4 + 2] = 1;
        alphas[i * 4 + 3] = bubble.left > 0 ? .8 * Math.min(1, bubble.left * 2.5) : 0;
      });
      foam.geometry.attributes.position.needsUpdate = foam.geometry.attributes.color.needsUpdate = true;
      if (!left && !diving) alive = false;
    },
    clear() {
      root.visible = foam.visible = alive = false; owed = 0;
      for (const bubble of bubbles) bubble.left = 0;
    }
  };
}
