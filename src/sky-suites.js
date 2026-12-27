import * as THREE from 'three';
import { seven, suites } from './sky-plan.js?v=portal';

const font = '"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const paint = (w, h, draw) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
};
const box = (ink, tone, x, y, w, h) => { ink.fillStyle = tone; ink.fillRect(x, y, w, h); };
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 편집 중인 화면: 해 질 녘 구름 위의 하늘섬. 실제 방송 화면이 아니다.
function shot(ink, x, y, w, h, warm = 1) {
  ink.save(); ink.beginPath(); ink.rect(x, y, w, h); ink.clip(); ink.translate(x, y);
  const sky = ink.createLinearGradient(0, 0, 0, h);
  for (const [at, tone] of warm ? [[0, '#27406e'], [.45, '#b0728a'], [.72, '#f0a868'], [1, '#6b5570']] : [[0, '#5f7282'], [.5, '#93a0a3'], [.75, '#b4b3a8'], [1, '#7c8488']]) sky.addColorStop(at, tone);
  ink.fillStyle = sky; ink.fillRect(0, 0, w, h);
  ink.fillStyle = warm ? '#ffe9bd' : '#dcdcd2'; ink.beginPath(); ink.arc(w * .74, h * .60, h * .07, 0, 7); ink.fill();
  const roll = dice(5);
  for (let i = 0; i < 26; i++) {
    ink.fillStyle = `rgba(${warm ? '255,214,190' : '214,220,222'},${.10 + roll() * .14})`;
    ink.beginPath(); ink.ellipse(roll() * w, h * (.62 + roll() * .4), w * (.08 + roll() * .16), h * (.02 + roll() * .05), 0, 0, 7); ink.fill();
  }
  const dark = warm ? '#2a2438' : '#4c565c', lit = warm ? '#ffcf87' : '#a9b0ac';
  ink.fillStyle = dark; ink.beginPath(); ink.moveTo(w * .10, h * .615);                  // 떠 있는 섬: 너른 윗면과 들쭉날쭉한 바위
  for (const [x, y] of [[.66, .615], [.68, .635], [.60, .68], [.56, .74], [.52, .71], [.47, .83], [.43, .76], [.38, .90], [.33, .77], [.28, .80], [.23, .70], [.15, .67], [.09, .635]]) ink.lineTo(w * x, h * y);
  ink.fill();
  for (const [x, r] of [[.14, .035], [.18, .05], [.225, .035], [.60, .05], [.635, .032]]) { ink.beginPath(); ink.arc(w * x, h * .60, h * r, 0, 7); ink.fill(); }
  ink.fillRect(w * .28, h * .20, w * .085, h * .43); ink.fillRect(w * .42, h * .44, w * .13, h * .19); ink.fillRect(w * .365, h * .38, w * .055, h * .012); ink.fillRect(w * .315, h * .10, w * .006, h * .11);
  ink.fillStyle = lit;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if (roll() > .45) ink.fillRect(w * (.288 + j * .019), h * (.225 + i * .032), w * .011, h * .012);
  ink.restore();
}
function wave(ink, x, y, w, h, tone, seed) {
  const roll = dice(seed); ink.fillStyle = tone;
  for (let i = 0; i < w; i += 2) { const tall = h * (.12 + .8 * Math.abs(Math.sin(i * .05 + seed)) * roll()); ink.fillRect(x + i, y + (h - tall) / 2, 1.4, tall); }
}
function scope(ink, x, y, w, h, seed) {
  box(ink, '#0c0f11', x, y, w, h);
  ink.strokeStyle = 'rgba(210,190,120,.28)'; ink.lineWidth = 1;
  for (let i = 1; i < 5; i++) { ink.beginPath(); ink.moveTo(x, y + h * i / 5); ink.lineTo(x + w, y + h * i / 5); ink.stroke(); }
  const roll = dice(seed);
  for (const [k, tone] of ['rgba(255,90,80,.5)', 'rgba(90,230,120,.5)', 'rgba(90,150,255,.5)'].entries()) {
    ink.fillStyle = tone;
    for (let i = 0; i < w * 3; i++) { const u = roll(); ink.fillRect(x + (k + u) * w / 3, y + h * (.88 - (.25 + .45 * Math.abs(Math.sin(u * 5 + k))) * roll()), 1.3, 1.3); }
  }
}
// 49인치 와이드: 편집 프로그램. 왼쪽 자료, 가운데 원본과 결과, 아래 시간줄
function timeline(ink, w, h) {
  box(ink, '#1b1e22', 0, 0, w, h); box(ink, '#262a30', 0, 0, w, 16);
  ink.font = `500 11px ${font}`; ink.fillStyle = '#aeb6bd'; ['파일', '편집', '클립', '시퀀스', '창'].forEach((name, i) => ink.fillText(name, 12 + i * 48, 12));
  box(ink, '#22262b', 6, 22, 250, 160);
  for (let i = 0; i < 12; i++) { const x = 14 + (i % 4) * 60, y = 30 + Math.floor(i / 4) * 50; shot(ink, x, y, 52, 30, i % 3 !== 1); box(ink, '#59636c', x, y + 34, 38, 4); }
  shot(ink, 268, 22, 270, 152, 0); shot(ink, 548, 22, 270, 152, 1);
  ink.fillStyle = '#7fc4ff'; ink.font = `600 11px ${font}`; ink.fillText('00:01:12:08', 274, 182); ink.fillText('00:03:27:15', 554, 182);
  box(ink, '#22262b', 830, 22, w - 836, 160);
  ink.fillStyle = '#aeb6bd'; ['위치', '크기', '회전', '불투명도', '음량'].forEach((name, i) => { ink.fillText(name, 842, 44 + i * 27); box(ink, '#3a4148', 910, 38 + i * 27, 180, 4); box(ink, '#57a0ff', 910, 38 + i * 27, 60 + (i * 47) % 110, 4); });
  scope(ink, 1106, 30, w - 1118, 144, 9);
  box(ink, '#15181b', 6, 190, w - 12, h - 196);
  const roll = dice(77), top = 206;
  for (let i = 0; i < 40; i++) box(ink, i % 5 ? '#3a4148' : '#76808a', 70 + i * 30, 194, 1, i % 5 ? 4 : 9);
  ['V3', 'V2', 'V1', 'A1', 'A2', 'A3'].forEach((name, k) => {
    const y = top + k * 24;
    box(ink, '#23282d', 8, y, 54, 22); ink.fillStyle = '#cdd4da'; ink.font = `600 11px ${font}`; ink.fillText(name, 14, y + 15);
    for (let x = 70 + (k === 0 ? 260 : 0); x < w - 60;) {
      const wide = 26 + roll() * (k < 1 ? 60 : k < 3 ? 110 : 190);
      if (roll() > (k === 0 ? .6 : k === 1 ? .42 : .06)) {
        box(ink, k === 0 ? '#c98f3d' : k === 1 ? '#7a62b8' : k === 2 ? '#3f74b0' : '#2f7a5c', x, y, wide - 2, 22);
        if (k > 2) wave(ink, x + 2, y + 1, wide - 6, 20, 'rgba(180,240,205,.75)', 3 + k + Math.floor(x));
        else { box(ink, 'rgba(255,255,255,.25)', x, y, wide - 2, 2); if (k === 2 && wide > 60) shot(ink, x + 2, y + 3, 30, 17, 1); }
      }
      x += wide;
    }
  });
  box(ink, '#ff5a4a', 742, 190, 2, h - 196); box(ink, '#ff5a4a', 737, 190, 12, 7);
}
// 색보정 화면: 보정 전후, 노드, 세 색바퀴와 곡선
function grading(ink, w, h) {
  box(ink, '#1a1a1d', 0, 0, w, h);
  shot(ink, 210, 12, 356, 186, 1); for (let i = 0; i < 6; i++) shot(ink, 12 + (i % 2) * 94, 12 + Math.floor(i / 2) * 62, 86, 52, i % 2);
  box(ink, '#222226', 580, 12, w - 592, 186);
  const nodes = [[620, 80], [740, 54], [740, 118], [870, 80], [1000, 80], [1130, 80]];
  ink.strokeStyle = '#7fae6a'; ink.lineWidth = 2;
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]]) { ink.beginPath(); ink.moveTo(nodes[a][0] + 74, nodes[a][1] + 22); ink.lineTo(nodes[b][0], nodes[b][1] + 22); ink.stroke(); }
  nodes.forEach(([x, y], i) => { box(ink, i === 3 ? '#d9843a' : '#3a3a40', x - 2, y - 2, 78, 48); shot(ink, x, y, 74, 44, i > 1); });
  ['리프트', '감마', '게인', '오프셋'].forEach((name, i) => {
    const x = 92 + i * 160, y = 284, wheel = ink.createConicGradient(0, x, y);
    ['#d9534f', '#c9b04a', '#5fae5a', '#4aa8b0', '#4f6fd0', '#b05ab0', '#d9534f'].forEach((tone, k) => wheel.addColorStop(k / 6, tone));
    ink.strokeStyle = wheel; ink.lineWidth = 9; ink.beginPath(); ink.arc(x, y, 46, 0, 7); ink.stroke();
    ink.fillStyle = '#26262a'; ink.beginPath(); ink.arc(x, y, 40, 0, 7); ink.fill();
    ink.fillStyle = '#e8e8ea'; ink.beginPath(); ink.arc(x + [6, -5, 8, 0][i], y + [5, 3, -7, 0][i], 4, 0, 7); ink.fill();
    ink.font = `600 13px ${font}`; ink.textAlign = 'center'; ink.fillStyle = '#c9c9ce'; ink.fillText(name, x, 226); ink.textAlign = 'left';
  });
  box(ink, '#222226', 690, 212, 270, 138); ink.strokeStyle = '#e8e8ea'; ink.lineWidth = 2; ink.beginPath(); ink.moveTo(696, 344); ink.bezierCurveTo(780, 330, 850, 236, 954, 218); ink.stroke();
  scope(ink, 976, 212, w - 988, 138, 21);
}
// 27인치 방송용 모니터: 안전영역과 파형을 겹친 화면
function reference(ink, w, h) {
  shot(ink, 0, 0, w, h, 1);
  ink.strokeStyle = 'rgba(255,255,255,.55)'; ink.lineWidth = 1.5; ink.strokeRect(w * .05, h * .05, w * .9, h * .9); ink.strokeRect(w * .1, h * .1, w * .8, h * .8);
  scope(ink, w * .72, h * .70, w * .25, h * .24, 13);
  box(ink, 'rgba(0,0,0,.6)', 14, 12, 176, 26); ink.fillStyle = '#e8edf0'; ink.font = `600 15px ${font}`; ink.fillText('TVLogic · 1080i 59.94', 22, 30);
  for (let i = 0; i < 2; i++) for (let k = 0; k < 18; k++) box(ink, k > 15 ? '#d9534f' : k > 12 ? '#d9b04a' : '#4fae6a', 16 + i * 12, h - 22 - k * 8, 9, 6);
}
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
  const maps = { edit: paint(1280, 356, timeline), color: paint(1280, 356, grading), check: paint(640, 360, reference), air: paint(640, 360, (ink, w, h) => shot(ink, 0, 0, w, h, 1)), wall: paint(1024, 576, (ink, w, h) => shot(ink, 0, 0, w, h, 1)), warn: paint(512, 144, sign('편집중', '#d8261c', '#fff', .66)) };
  const title = pane(paint(512, 128, sign('편집실 1 — 6', '#20262a', '#f1ece0', .52)), .80, .2, [.698, seven + 1.46, 2.4], -Math.PI / 2);
  group.add(title);
  const bright = new THREE.Color(0xffffff), faint = new THREE.Color(0x3c100d);
  const rooms = suites.map((suite, i) => {
    const place = new THREE.Group(), inner = joints.room.clone(), door = joints.door.clone();
    place.position.set(suite.u, seven, suite.w); place.rotation.y = suite.turn;
    inner.add(pane(maps.wall, 1.04, .585, [0, 1.115, -1.5235]), pane(i % 2 ? maps.color : maps.edit, .62, .176, [0, .52, -.9985], 0, 1.7), pane(maps.check, .29, .163, [-.52, .52, -.958]), pane(maps.air, .30, .169, [.5295, .605, -.9275], -.22));
    const lamp = pane(maps.warn, .52, .145, [-.95, 1.29, 1.747]), plate = pane(paint(256, 204, sign(`${i + 1}`, '#eef0ec', '#2a3034', .7)), .19, .15, [-.46, .82, 1.6885]);
    place.add(inner, joints.front.clone(), door, lamp, plate);
    group.add(place);
    return { inner, door, lamp, suite };
  });
  return {
    group,
    // open은 문마다 열린 정도(0~1), guest는 사람, eye는 카메라의 건물 좌표
    update(time, open, eye, still) {
      group.visible = eye.v > 6 && eye.v < 14 && Math.abs(eye.u) < 22 && Math.abs(eye.w) < 20;
      if (!group.visible) return;
      rooms.forEach(({ inner, door, lamp, suite }, i) => {
        const swing = open[i] * open[i] * (3 - 2 * open[i]);
        door.rotation.y = 1.5 * swing;
        inner.visible = swing > .002 || Math.abs(eye.u - suite.u) < 1.7 && Math.abs(eye.w - suite.w) < 1.68;
        lamp.material.color.copy(faint).lerp(bright, still ? 1 : THREE.MathUtils.smoothstep(Math.sin(time * 4.2 + i * .7), -.25, .25));
      });
    }
  };
}
