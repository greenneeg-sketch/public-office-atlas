import { footage } from './seasons.js?v=1';
import * as THREE from 'three';
import { relayGoal, relayState } from './relay-plan.js';

// 드론 중계망: 드론이 찍은 화면이 빛줄기를 타고 전광판과 하늘섬으로 간다. 차례는 relay-plan.js, 드론은 press-drones.js가 그린다.
// 화면은 그 자리에서 미리 찍어 둔 그림(relay-footage.webp: 가로 드론 셋, 세로 현장 셋)이다. 지금 비치는 영상이 아니다.
export function createDroneRelay({ parent, sites, station, island }) {
  const clock = { value: 0 }, relayBeam = { value: 0 }, wireBeam = { value: 0 }, root = new THREE.Group();
  root.name = 'drone-relay';
  parent.add(root);
  // 멀어질수록 굵어져, 하늘섬까지 가도 끊겨 보이지 않는 띠
  const ray = (from, to, high, thick, grow, beam = relayBeam) => {
    const middle = new THREE.Vector3().lerpVectors(from, to, .5); middle.y += high;
    const path = new THREE.QuadraticBezierCurve3(from, middle, to), long = path.getLength(), shape = new THREE.TubeGeometry(path, 72, 1, 6), { position, normal, uv } = shape.attributes;
    const at = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const k = uv.getX(i), wide = thick * (1 + grow * k);
      path.getPointAt(k, at);
      position.setXYZ(i, at.x + normal.getX(i) * wide, at.y + normal.getY(i) * wide, at.z + normal.getZ(i) * wide);
    }
    const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { clock, beam, span: { value: long } },
      vertexShader: 'varying float at; void main() { at = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float clock, beam, span; varying float at;
        void main() { if (at > beam * 1.02) discard;
          float dash = fract(at * span / (2.2 + at * span * .05) - clock * 1.5), pulse = smoothstep(.0, .15, dash) * smoothstep(.62, .35, dash);
          gl_FragColor = vec4(mix(vec3(.05, .50, .95), vec3(.75, .97, 1.0), pulse), (.30 + .65 * pulse) * beam);
          #include <colorspace_fragment>
        }` }));
    mesh.frustumCulled = false; mesh.renderOrder = 8;
    return mesh;
  };
  const rays = sites.map(({ x, z }) => {
    const group = new THREE.Group(), from = new THREE.Vector3(x, 2.4, z);
    group.add(ray(from, new THREE.Vector3(station.x, station.y - .3, station.z), 4, .035, 0), ray(from, new THREE.Vector3(...island), 34, .035, 14));
    group.visible = false; root.add(group);
    return group;
  });
  let sheet = null, stills = null, missing = false, asked = false, askedStills = false, wire = null;
  const wireFrom = new THREE.Vector3();
  const relay = {
    root, sites, state: relayState(0, sites.length),
    // 드론 i의 화면. 아직 들어온 화면이 없으면 그리지 않고 false를 준다.
    paint(ink, i, x, y, w, h) {
      const { live, site } = relay.state;
      if (live === null || !sheet) return false;
      const cw = sheet.width / 3, ch = sheet.height / 3, zoom = .94, slide = Math.min(1, live / 30);
      ink.drawImage(sheet, (i + (1 - zoom) * slide) * cw, (site + (1 - zoom) * .5) * ch, cw * zoom, ch * zoom, x, y, w, h);
      return true;
    },
    // 현장 편집(edit-desk.js)의 컷 한 칸. 건물 컷은 building-footage.webp(가로 기관 여섯, 세로 네 갈래)에서 고르고 천천히 다가간다
    tile(ink, { view, site, building }, x, y, w, h, slide = .5) {
      if (building) {
        if (!stills) return false;
        const cw = stills.width / 6, ch = stills.height / 4, zoom = .98 - .10 * slide, tall = Math.min(1, cw / ch * h / w);
        ink.drawImage(stills, (view + (1 - zoom) / 2) * cw, (site + (1 - zoom * tall) / 2) * ch, cw * zoom, ch * zoom * tall, x, y, w, h);
        return true;
      }
      if (!sheet) return false;
      const cw = sheet.width / 3, ch = sheet.height / 3, zoom = .92, tall = Math.min(1, cw / ch * h / w), high = ch * zoom * tall;
      ink.drawImage(sheet, (view + (1 - zoom) * slide) * cw, site * ch + (ch - high) * .55, cw * zoom, high, x, y, w, h);
      return true;
    },
    get ready() { return Boolean(sheet && (stills || missing)); },
    load() {
      if (asked) return;
      asked = true;
      const file = new Image();
      file.onload = () => { sheet = file; };
      file.onerror = () => console.warn('드론 중계 화면을 불러오지 못했습니다.');
      file.src = new URL(footage('relay'), import.meta.url).href;
    },
    loadStills() {
      if (askedStills) return;
      askedStills = true;
      const file = new Image();
      file.onload = () => { stills = file; };
      file.onerror = () => { missing = true; console.warn('건물 촬영본을 불러오지 못했습니다.'); };
      file.src = new URL(footage('building'), import.meta.url).href;
    },
    // 현장 편집석에서 전광판으로 가는 빛줄기. 보내는 자리가 바뀌면 다시 만든다
    send(from, amount) {
      if (amount > 0 && wire && wireFrom.distanceTo(from) > .3) { wire.removeFromParent(); wire.geometry.dispose(); wire.material.dispose(); wire = null; }
      if (amount > 0 && !wire) { wireFrom.copy(from); wire = ray(from.clone(), new THREE.Vector3(station.x, station.y - .3, station.z), 5, .035, 0, wireBeam); root.add(wire); }
      wireBeam.value = amount; if (wire) wire.visible = amount > 0;
    },
    get name() { return sites[relay.state.site].name; },
    goal: (i, time, still) => relayGoal(i, relay.state, sites[relay.state.site], station, time, still),
    // hold면 새해 행사에 하늘을 내주고 쉰다
    update(time, still, hold) {
      const state = relay.state = relayState(hold ? 0 : time, sites.length);
      if (state.phase !== 'rest') relay.load();
      clock.value = still ? 0 : time; relayBeam.value = still ? Number(state.beam > 0) : state.beam;
      rays.forEach((group, i) => { group.visible = state.beam > 0 && state.site === i; });
    }
  };
  return relay;
}
