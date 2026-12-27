import * as THREE from 'three';
import { box, dice, font, paint, scope, shot } from './screen-paint.js';
import { seven, suites } from './sky-plan.js?v=relay';
import { createSuiteShow } from './suite-show.js?v=relay';

const sign = (text, back, tone = '#fff', size = .5) => (ink, w, h) => { box(ink, back, 0, 0, w, h); ink.fillStyle = tone; ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.font = `800 ${h * size}px ${font}`; ink.fillText(text, w / 2, h * .53); };

// 화면 판. bend가 있으면 양끝이 보는 사람 쪽으로 휜다.
const pane = (map, w, h, [x, y, z], yaw = 0, bend = 0) => {
  const shape = new THREE.PlaneGeometry(w, h, bend ? 16 : 1, 1), { position } = shape.attributes;
  if (bend) for (let i = 0; i < position.count; i++) position.setZ(i, position.getX(i) ** 2 / bend);
  const made = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  made.position.set(x, y, z); made.rotation.y = yaw;
  return made;
};

// 7층 사무 공간의 모니터 스무 대. 모형에 화면을 함께 넣으면 저장할 때 몸통과 같은 자리로 뭉쳐 깜박이므로 여기서 띄워 붙인다.
export function createDeskScreens() {
  const ways = 4, map = paint(1024, 144, (ink, w, h) => {
    const roll = dice(31), wide = w / ways;
    for (let k = 0; k < ways; k++) {
      const x = k * wide;
      box(ink, ['#dfe9ef', '#eef2f0', '#22303a', '#dfe9ef'][k], x, 0, wide, h); box(ink, ['#2f6ea8', '#3f8a72', '#111a20', '#8a5a3f'][k], x, 0, wide, 13);
      if (k === 2) { shot(ink, x + 10, 22, 150, 84, 1); for (let i = 0; i < 4; i++) box(ink, ['#3f74b0', '#2f7a5c', '#c98f3d', '#2f7a5c'][i], x + 10, 112 + i * 7, 90 + roll() * 140, 5); for (let i = 0; i < 5; i++) box(ink, '#4d606c', x + 170, 26 + i * 16, 40 + roll() * 34, 5); continue; }
      box(ink, '#c3d0d6', x, 13, 46, h); for (let i = 0; i < 6; i++) box(ink, '#8fa2ac', x + 7, 24 + i * 18, 30, 6);
      for (let i = 0; i < 7; i++) box(ink, i ? '#5d7280' : '#22323c', x + 58, 26 + i * 16, 60 + roll() * 125, i ? 5 : 9);
    }
  });
  const at = [], uv = [], index = [], v = seven + .456, high = .095, half = .172;
  for (let row = 0; row < 2; row++) for (let desk = 0; desk < 5; desk++) for (const side of [-.25, .25]) {
    const way = row ? -1 : 1, x = -13.35 + row * .72 + .16 * way - way * .0225, z = -.2 + desk * 1.25 + side, n = at.length / 3, k = (row * 3 + desk * 2 + (side > 0)) % ways;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { at.push(x, v + (t * 2 - 1) * high, z + (s * 2 - 1) * half * way); uv.push((k + .004 + s * .992) / ways, t); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setIndex(index);
  return new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide }));
}

// 7층 보도국의 영상 벽: 서울과 다른 도시의 시각, 들어오는 화면들. 실제 방송 화면이 아니다.
export function createNewsWall() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 304;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const ink = canvas.getContext('2d'), cities = [['서울', 'Asia/Seoul'], ['워싱턴', 'America/New_York'], ['런던', 'Europe/London'], ['베이징', 'Asia/Shanghai']];
  box(ink, '#0a1016', 0, 0, 1024, 304);
  shot(ink, 262, 50, 500, 248, 1); box(ink, 'rgba(8,20,44,.82)', 262, 246, 500, 38); box(ink, '#d3382f', 262, 246, 84, 38);
  ink.textBaseline = 'middle'; ink.fillStyle = '#fff'; ink.font = `700 21px ${font}`; ink.fillText('보도국', 273, 266); ink.font = `600 19px ${font}`; ink.fillText('하늘섬 상공 맑음, 구름은 섬 아래로', 360, 266);
  for (let i = 0; i < 8; i++) {
    const x = i < 4 ? 4 + (i % 2) * 128 : 768 + (i % 2) * 128, y = 50 + (Math.floor(i / 2) % 2) * 125;
    if (i === 3) scope(ink, x, y, 124, 104, 21);
    else if (i === 4) { box(ink, '#123a63', x, y, 124, 104); ink.strokeStyle = '#8fd0ff'; ink.lineWidth = 2; for (let k = 1; k < 5; k++) { ink.beginPath(); ink.ellipse(x + 70, y + 50, k * 18, k * 12, -.4, 0, 7); ink.stroke(); } }
    else if (i === 6) { box(ink, '#eef2f0', x, y, 124, 104); [38, 62, 50, 78, 58].forEach((tall, k) => box(ink, k === 3 ? '#d9603f' : '#2f6ea8', x + 14 + k * 20, y + 92 - tall, 13, tall)); }
    else shot(ink, x, y, 124, 104, i % 3 !== 1);
    box(ink, '#1d262d', x, y + 104, 124, 18); ink.fillStyle = '#b9c7cf'; ink.font = `600 13px ${font}`; ink.fillText(`수신 ${i + 1}`, x + 6, y + 114);
  }
  let shown = '';
  const tick = () => {
    const now = new Date(), minute = now.toISOString().slice(0, 16);
    if (minute === shown) return;
    shown = minute;
    box(ink, '#0a1016', 0, 0, 1024, 48);
    cities.forEach(([name, timeZone], i) => {
      const x = 16 + i * 256;
      ink.fillStyle = '#9fb2bd'; ink.font = `600 20px ${font}`; ink.fillText(name, x, 25);
      ink.fillStyle = i ? '#eaf3f7' : '#ffd27a'; ink.font = `700 29px ${font}`; ink.fillText(now.toLocaleTimeString('ko-KR', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }), x + 84, 25);
    });
    map.needsUpdate = true;
  };
  tick();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2.26, .67), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  wall.position.set(-7.77, seven + 1.01, -.936);
  return { wall, tick };
}

// 구름다리 건너편의 편집실 여섯 칸. 모형 하나를 여섯 번 놓고, 문이 닫힌 방은 그리지 않는다.
export function createSkySuites(joints) {
  const group = new THREE.Group();
  group.name = 'sky-suites';
  joints.ends.position.set(0, seven, 0);
  group.add(joints.ends);
  const show = createSuiteShow(), maps = { ...show.maps, warn: paint(512, 144, sign('편집중', '#d8261c', '#fff', .66)) };
  const title = pane(paint(512, 128, sign('편집실 1 — 6', '#20262a', '#f1ece0', .52)), .80, .2, [.698, seven + 1.46, 2.4], -Math.PI / 2);
  group.add(title);
  const bright = new THREE.Color(0xffffff), faint = new THREE.Color(0x3c100d);
  const rooms = suites.map((suite, i) => {
    const place = new THREE.Group(), inner = joints.room.clone(), door = joints.door.clone();
    place.position.set(suite.u, seven, suite.w); place.rotation.y = suite.turn;
    inner.add(pane(maps.wall, 1.04, .585, [0, 1.115, -1.5235]), pane(maps.work, .62, .176, [0, .52, -.9985], 0, 1.7), pane(maps.check, .29, .163, [-.52, .52, -.958]), pane(maps.air, .30, .169, [.5295, .605, -.9275], -.22));
    const lamp = pane(maps.warn, .52, .145, [-.95, 1.29, 1.747]), plate = pane(paint(256, 204, sign(`${i + 1}`, '#eef0ec', '#2a3034', .7)), .19, .15, [-.46, .82, 1.6885]);
    place.add(inner, joints.front.clone(), door, lamp, plate);
    group.add(place);
    return { inner, door, lamp, suite };
  });
  return {
    group,
    // open은 문마다 열린 정도(0~1), guest는 사람, eye는 카메라의 건물 좌표
    update(time, open, eye, still, relay) {
      group.visible = eye.v > 6 && eye.v < 14 && Math.abs(eye.u) < 22 && Math.abs(eye.w) < 20;
      if (!group.visible) return;
      let near = -1, close = Infinity;
      rooms.forEach(({ inner, door, lamp, suite }, i) => {
        const swing = open[i] * open[i] * (3 - 2 * open[i]);
        door.rotation.y = 1.5 * swing;
        inner.visible = swing > .002 || Math.abs(eye.u - suite.u) < 1.7 && Math.abs(eye.w - suite.w) < 1.68;
        const far = Math.hypot(eye.u - suite.u, eye.w - suite.w);
        if (inner.visible && far < close) { near = i; close = far; }
        lamp.material.color.copy(faint).lerp(bright, still ? 1 : THREE.MathUtils.smoothstep(Math.sin(time * 4.2 + i * .7), -.25, .25));
      });
      show.update(time, near, still, relay);
    }
  };
}
