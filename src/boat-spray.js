import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

function softDot() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < pixels.length / 4; i++) {
    const radius = Math.hypot((i % 32 + .5) / 16 - 1, (Math.floor(i / 32) + .5) / 16 - 1);
    pixels.set([255, 255, 255, Math.round(255 * (1 - smoothstep(radius, .15, 1)))], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, 32, 32);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 직접 몰 때만 보이는 효과: 지나온 자리에 남는 물거품 띠, 튀는 물방울, 부스터 불꽃
// nozzles는 부스터 불꽃이 나오는 [x, y, z]
export function createBoatSpray(voyage, craft, nozzles = [[-.19, .10, -.84], [.19, .10, -.84]]) {
  const rows = 40, across = 5, tail = 2.1;
  const points = new Float32Array(rows * across * 3), colors = new Float32Array(rows * across * 4), order = [];
  for (let row = 0; row < rows - 1; row++) for (let lane = 0; lane < across - 1; lane++) {
    const at = row * across + lane;
    order.push(at, at + across, at + 1, at + 1, at + across, at + across + 1);
  }
  const foam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide
  }));
  foam.geometry.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  foam.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4).setUsage(THREE.DynamicDrawUsage));
  foam.geometry.setIndex(order);
  foam.name = 'cruise-foam';
  foam.renderOrder = 3;

  const count = 150, dropPoints = new Float32Array(count * 3), dropColors = new Float32Array(count * 4);
  const drops = Array.from({ length: count }, () => ({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, left: 0, life: 1 }));
  const mist = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    map: softDot(), size: .17, vertexColors: true, transparent: true, depthWrite: false
  }));
  mist.geometry.setAttribute('position', new THREE.BufferAttribute(dropPoints, 3).setUsage(THREE.DynamicDrawUsage));
  mist.geometry.setAttribute('color', new THREE.BufferAttribute(dropColors, 4).setUsage(THREE.DynamicDrawUsage));
  mist.name = 'cruise-spray';
  mist.renderOrder = 4;
  for (const effect of [foam, mist]) { effect.frustumCulled = false; effect.visible = false; voyage.add(effect); }

  const cone = new THREE.ConeGeometry(1, 1, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.5);
  const jets = nozzles.map(spot => {
    const jet = new THREE.Group();
    jet.position.set(...spot);
    for (const [color, opacity, width] of [[0x4fc3ff, .55, 1], [0xf4fdff, .9, .5]]) {
      const flame = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      }));
      flame.scale.set(width, width, 1);
      jet.add(flame);
    }
    jet.visible = false;
    craft.add(jet);
    return jet;
  });

  let next = 0, owed = 0;
  function splash(body, height, side) {
    const drop = drops[next];
    next = (next + 1) % count;
    const sin = Math.sin(body.yaw), cos = Math.cos(body.yaw), power = body.speed / 14;
    // 뱃머리 양옆과 뒤쪽에서 번갈아 튄다.
    const stern = Math.random() < .35 + .3 * body.boosting;
    const px = side * (stern ? .22 : .26), pz = stern ? -.9 : lerp(.35, .85, Math.random());
    drop.x = body.x + px * cos + pz * sin;
    drop.z = body.z - px * sin + pz * cos;
    drop.y = height + .05;
    const out = side * (stern ? .3 : 1.0) * (.5 + Math.random()) * (.5 + power * 1.6), back = body.speed * (stern ? .1 : .5);
    drop.vx = out * cos + back * sin;
    drop.vz = -out * sin + back * cos;
    drop.vy = (.7 + Math.random() * 1.3) * (.55 + power * 1.25);
    drop.life = drop.left = .45 + Math.random() * .45;
  }

  return {
    update(dt, time, body, trail, waterHeight, steady, nightPower) {
      const shown = Boolean(body) && !steady;
      foam.visible = mist.visible = shown;
      const thrust = body?.boosting ?? 0;
      for (const [i, jet] of jets.entries()) {
        jet.visible = thrust > .03;
        const flicker = steady ? 1 : .86 + .14 * Math.sin(time * 47 + i * 2.1) * Math.sin(time * 31);
        jet.scale.set(.085, .085, .1 + 1.15 * thrust * flicker);
      }
      if (!shown) {
        for (const drop of drops) drop.left = 0;
        return;
      }
      const dim = 1 - .45 * clamp(nightPower, 0, 1);
      let lastX = body.x, lastZ = body.z;
      for (let row = 0; row < rows; row++) {
        const age = .03 + (row / (rows - 1)) ** 1.35 * tail;
        const past = trail(age) ?? body;
        const pace = clamp(Math.abs(past.speed) / 7, 0, 2), sin = Math.sin(past.yaw), cos = Math.cos(past.yaw);
        const width = .24 + age * (.22 + .26 * pace);
        const stern = -.72;
        // 멈칫거린 자리에서는 띠가 겹쳐 하얗게 뭉치므로, 나아간 만큼만 보인다.
        const step = Math.hypot(past.x - lastX, past.z - lastZ);
        lastX = past.x; lastZ = past.z;
        const fade = Math.max(0, 1 - age / tail) ** 1.4 * smoothstep(past.speed, .4, 3.2) * Math.min(1, step / (.05 + age * .06));
        for (let lane = 0; lane < across; lane++) {
          const side = lane / (across - 1) * 2 - 1, at = row * across + lane;
          const x = past.x + side * width * cos + stern * sin, z = past.z - side * width * sin + stern * cos;
          points[at * 3] = x;
          points[at * 3 + 1] = waterHeight(x, z) + .024;
          points[at * 3 + 2] = z;
          const churn = .72 + .28 * Math.sin(row * 2.3 + lane * 1.9 - time * 5);
          const edge = [0, .85, .42 + .4 * thrust, .85, 0][lane];
          colors[at * 4] = .84 * dim; colors[at * 4 + 1] = .95 * dim; colors[at * 4 + 2] = .97 * dim;
          colors[at * 4 + 3] = edge * fade * churn * .85;
        }
      }
      foam.geometry.attributes.position.needsUpdate = foam.geometry.attributes.color.needsUpdate = true;

      const height = waterHeight(body.x, body.z);
      owed = Math.min(12, owed + dt * smoothstep(body.speed, 1.5, 14) * 190) + (body.splashed ?? 0) * 70;
      while (owed >= 1) { splash(body, height, Math.random() < .5 ? -1 : 1); owed--; }
      for (const [i, drop] of drops.entries()) {
        if (drop.left > 0) {
          drop.left -= dt;
          drop.vy -= 5.2 * dt;
          drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt;
        }
        dropPoints[i * 3] = drop.x; dropPoints[i * 3 + 1] = drop.y; dropPoints[i * 3 + 2] = drop.z;
        dropColors[i * 4] = dropColors[i * 4 + 1] = dropColors[i * 4 + 2] = dim;
        dropColors[i * 4 + 3] = drop.left > 0 ? .75 * Math.min(1, drop.left / drop.life * 1.6) : 0;
      }
      mist.geometry.attributes.position.needsUpdate = mist.geometry.attributes.color.needsUpdate = true;
    }
  };
}
