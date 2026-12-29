import * as THREE from 'three';
import { dressSurface } from './christmas.js?v=new-year';
import { liveAddress, nearestView, quadTransform, screenSize, viewDistance } from './live-view.js';

const lookup = 'https://public-office-atlas-update-check.greenneeg.workers.dev/sbs-live';
const channel = 'https://www.youtube.com/@sbsnews8/live';
const middle = 2.93, front = .20;      // 모형(scripts/blender/billboard.py)에서 화면이 놓이는 자리
const size = .8;                       // 첫 화면에서 뒤의 건물을 가리지 않는 크기

// 잔디밭의 대형 전광판. 평소에는 그린 화면을 켜 두고, 다가가면 그 자리에 SBS 뉴스 유튜브 라이브를 겹친다.
// 유튜브는 전광판을 눌렀을 때만 불러온다.
export function createLiveBillboard({ parent, loadScenery, lampMaterial, x, z, yaw }) {
  const board = new THREE.Group();
  board.name = 'live-billboard';
  board.position.set(x, 0, z);
  board.rotation.y = yaw;
  board.scale.setScalar(size);
  parent.add(board);
  loadScenery('billboard.glb', pieces => {
    for (const [name, { geometry, material }] of Object.entries(pieces)) {
      const glow = name.endsWith('-glow');
      const mesh = new THREE.Mesh(geometry, glow ? lampMaterial : dressSurface(material, .7));
      mesh.castShadow = mesh.receiveShadow = !glow;
      board.add(mesh);
    }
  }, () => {
    const dark = new THREE.MeshStandardMaterial({ color: 0x28323a, roughness: .6 });
    return [[6.16, 3.64, .3, 0, middle, 0], [.3, 1.2, .3, -1.9, .6, 0], [.3, 1.2, .3, 1.9, .6, 0]].map(([w, h, d, px, py, pz]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark);
      mesh.position.set(px, py, pz);
      board.add(mesh);
      return mesh;
    });
  });

  const poster = createPoster();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenSize.width, screenSize.height),
    new THREE.MeshBasicMaterial({ map: poster.texture, toneMapped: false }));
  screen.position.set(0, middle, front);
  board.add(screen);
  const touch = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.7, .6), new THREE.MeshBasicMaterial({ visible: false }));
  touch.position.y = 2.4;
  board.add(touch);

  const layer = document.querySelector('#live-screen'), frameBox = layer.querySelector('.live-frame');
  const title = layer.querySelector('#live-title'), sound = layer.querySelector('#live-sound');
  layer.querySelector('#live-youtube').href = channel;
  let visit = null, frame = null;
  const center = new THREE.Vector3(), eye = new THREE.Vector3(), facing = new THREE.Vector3(), corner = new THREE.Vector3();
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];

  sound.addEventListener('click', () => {
    const on = sound.getAttribute('aria-pressed') !== 'true';
    for (const func of on ? ['unMute', 'playVideo'] : ['mute'])
      frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube.com');
    sound.setAttribute('aria-pressed', String(on));
    sound.textContent = on ? '소리 끄기' : '소리 켜기';
  });

  async function tune(current) {
    let live = null;
    try {
      const response = await fetch(lookup, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
      if (response.ok) live = await response.json();
    } catch { /* 아래에서 안내한다 */ }
    if (visit !== current) return;
    current.address = liveAddress(live?.id, location.origin);
    if (current.address) {
      title.textContent = live.title || 'SBS 뉴스 라이브';
      poster.show('방송을 연결하고 있습니다');
    } else {
      title.textContent = '지금은 라이브 주소를 찾지 못했습니다. 유튜브에서 확인해 주세요.';
      poster.show('지금은 방송을 연결할 수 없습니다', false);
    }
  }

  function showFrame(width, height) {
    frame = document.createElement('iframe');
    frame.title = 'SBS 뉴스 유튜브 라이브';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = visit.address;
    frame.width = visit.width = Math.round(width);
    frame.height = visit.height = Math.round(height);
    frameBox.append(frame);
    frameBox.hidden = false;
    sound.hidden = false;
  }

  return {
    touch, board, labelHeight: 5.05,
    start(camera, controls) {
      visit = { t: 0, controls, nearest: controls.minDistance, target: controls.target.clone(), position: camera.position.clone(), address: null };
      controls.minDistance = nearestView;
      title.textContent = 'SBS 뉴스 라이브 연결 중…';
      sound.hidden = true;
      sound.setAttribute('aria-pressed', 'false');
      sound.textContent = '소리 켜기';
      layer.hidden = false;
      poster.show('방송을 찾고 있습니다');
      void tune(visit);
    },
    stop() {
      if (visit) visit.controls.minDistance = visit.nearest;
      visit = null;
      frame?.remove();
      frame = null;
      frameBox.hidden = true;
      layer.hidden = true;
      poster.show();
    },
    // 드론 중계망(drone-relay.js)의 화면이 들어오면 라이브 안내 대신 보여준다
    relay: null,
    // 현장에서 편집한 영상(field-editor.js)이 들어오면 그것을 먼저 낸다
    field: null,
    update(night, still) {
      poster.update(still, visit ? null : this.relay, visit ? null : this.field);
      screen.material.color.setScalar(1 - .14 * night);
    },
    // 전광판을 마주 보는 자리와 볼 곳. 직접 편집한 영상이 나갈 때 화면을 여기로 넘긴다.
    seat(fov, width, height, spot, look) {
      screen.getWorldPosition(look); screen.getWorldDirection(facing);
      const distance = viewDistance({ fov, width, height, screenWidth: screenSize.width * size, screenHeight: screenSize.height * size }) * 1.35;
      spot.copy(look).addScaledVector(facing, distance); spot.y += distance * .04;
    },
    // 전광판 앞까지 다가간다. 전광판이 섬과 함께 움직여도 따라간다.
    approach(camera, controls, dt, width, height, still) {
      if (!visit) return;
      visit.t = still ? 1 : Math.min(1, visit.t + dt / 1.3);
      const e = 1 - (1 - visit.t) ** 3;
      screen.getWorldPosition(center);
      screen.getWorldDirection(facing);
      const distance = viewDistance({ fov: camera.fov, width, height, screenWidth: screenSize.width * size, screenHeight: screenSize.height * size });
      eye.copy(center).addScaledVector(facing, distance * .99);
      eye.y += distance * .135;         // 지도 카메라는 수평선 아래로 내려가지 않는다
      controls.target.lerpVectors(visit.target, center, e);
      camera.position.lerpVectors(visit.position, eye, e);
    },
    // 카메라가 정해진 뒤에 부른다. 영상의 네 모서리를 전광판 화면에 맞춘다.
    align(camera, width, height) {
      if (!visit || visit.t < 1 || !visit.address) return;
      camera.updateMatrixWorld();
      const at = corners.map(([sx, sy]) => {
        corner.set(sx * screenSize.width / 2, sy * screenSize.height / 2, 0).applyMatrix4(screen.matrixWorld).project(camera);
        return [(corner.x * .5 + .5) * width, (-corner.y * .5 + .5) * height];
      });
      if (!frame) showFrame(at[2][0] - at[3][0], at[3][1] - at[0][1]);
      const shape = `matrix3d(${quadTransform(visit.width, visit.height, at).map(value => +value.toFixed(7)).join(',')})`;
      if (shape !== visit.shape) frameBox.style.transform = visit.shape = shape;
    }
  };
}

const clockFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
function createPoster() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 576;
  const pen = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const font = size => `800 ${size}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
  const idle = '누르면 실시간 방송이 나옵니다';
  let message = idle, onAir = true, drawn = '';
  function draw(lit, clock) {
    const back = pen.createLinearGradient(0, 0, 1024, 576);
    back.addColorStop(0, '#0c2f63'); back.addColorStop(.55, '#0a4a8f'); back.addColorStop(1, '#0b2247');
    pen.fillStyle = back; pen.fillRect(0, 0, 1024, 576);
    pen.fillStyle = '#ffffff12';
    for (let i = -2; i < 9; i++) { pen.beginPath(); pen.moveTo(i * 150, 576); pen.lineTo(i * 150 + 330, 0); pen.lineTo(i * 150 + 390, 0); pen.lineTo(i * 150 + 60, 576); pen.fill(); }
    pen.textBaseline = 'middle'; pen.textAlign = 'left';
    if (onAir) {
      pen.fillStyle = '#e0222e'; pen.beginPath(); pen.roundRect(56, 48, 214, 78, 12); pen.fill();
      pen.fillStyle = lit ? '#ffffff' : '#ffffff55'; pen.beginPath(); pen.arc(96, 87, 14, 0, 7); pen.fill();
      pen.fillStyle = '#ffffff'; pen.font = font(50); pen.fillText('LIVE', 124, 90);
    }
    pen.fillStyle = '#ffffff'; pen.textAlign = 'right'; pen.font = font(58); pen.fillText(clock, 968, 90);
    pen.textAlign = 'center'; pen.font = font(176); pen.fillText('SBS 뉴스', 512, 292);
    pen.fillStyle = '#f4f8fc'; pen.fillRect(0, 456, 1024, 120);
    pen.fillStyle = '#0b2f63'; pen.font = font(56); pen.fillText(message, 512, 519);
    texture.needsUpdate = true;
  }
  // 속보 훈련: 큰 화면 하나와 작은 화면 둘이 5초마다 자리를 바꾼다. 진짜 속보로 오해하지 않게 늘 훈련이라고 적는다.
  function drawRelay(relay, lit, clock) {
    const { state, name } = relay, live = state.live !== null;
    pen.fillStyle = '#071a38'; pen.fillRect(0, 0, 1024, 576); pen.textBaseline = 'middle'; pen.textAlign = 'left';
    pen.fillStyle = '#d3202c'; pen.fillRect(0, 0, 1024, 92);
    pen.fillStyle = '#fff'; pen.font = font(54); pen.fillText('속보 훈련', 36, 49); pen.font = font(42); pen.fillText(`${name}, 드론 ${live ? '중계' : '출동'}`, 312, 50);
    pen.textAlign = 'right'; pen.font = font(44); pen.fillText(clock, 992, 50); pen.textAlign = 'left';
    const { lead } = state;
    [[lead, 16, 106, 688, 387], [(lead + 1) % 3, 720, 106, 288, 187], [(lead + 2) % 3, 720, 306, 288, 187]].forEach(([i, x, y, w, h], k) => {
      pen.fillStyle = '#12305a'; pen.fillRect(x, y, w, h);
      if (!relay.paint(pen, i, x, y, w, h)) { pen.fillStyle = '#7fb4e6'; pen.textAlign = 'center'; pen.font = font(k ? 26 : 44); pen.fillText(live ? '화면을 받는 중' : '날아가는 중', x + w / 2, y + h / 2); pen.textAlign = 'left'; }
      pen.fillStyle = '#04122acc'; pen.fillRect(x, y, k ? 98 : 150, k ? 36 : 54); pen.fillStyle = lit ? '#ff4136' : '#7a2420'; pen.beginPath(); pen.arc(x + (k ? 16 : 24), y + (k ? 18 : 27), k ? 6 : 9, 0, 7); pen.fill();
      pen.fillStyle = '#fff'; pen.font = font(k ? 22 : 32); pen.fillText(`드론 ${i + 1}`, x + (k ? 28 : 42), y + (k ? 19 : 28));
    });
    pen.fillStyle = '#f4f8fc'; pen.fillRect(0, 506, 1024, 70); pen.fillStyle = '#0b2f63'; pen.textAlign = 'center'; pen.font = font(34); pen.fillText('드론 중계 연출 · 누르면 실시간 방송이 나옵니다', 512, 542);
    texture.needsUpdate = true;
  }
  // 현장 편집: 취재차량에서 방금 붙인 영상. 실제 보도로 오해하지 않게 연출이라고 적는다.
  function drawField(field, lit, clock) {
    pen.fillStyle = '#12305a'; pen.fillRect(0, 0, 1024, 576); field.paint(pen, 0, 0, 1024, 506);
    pen.textBaseline = 'middle'; pen.textAlign = 'left';
    pen.fillStyle = '#d3202c'; pen.beginPath(); pen.roundRect(32, 28, 330, 74, 12); pen.fill();
    pen.fillStyle = lit ? '#fff' : '#ffffff55'; pen.beginPath(); pen.arc(66, 65, 12, 0, 7); pen.fill();
    pen.fillStyle = '#fff'; pen.font = font(42); pen.fillText('현장 편집본', 92, 67);
    pen.fillStyle = '#04122acc'; pen.beginPath(); pen.roundRect(836, 28, 156, 64, 12); pen.fill();
    pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.font = font(44); pen.fillText(clock, 914, 62); pen.textAlign = 'left';
    pen.fillStyle = '#071a38e6'; pen.fillRect(32, 378, 800, 106); pen.fillStyle = '#d3202c'; pen.fillRect(32, 378, 14, 106);
    pen.fillStyle = '#fff'; pen.font = font(52); pen.fillText(field.title, 70, 415); pen.fillStyle = '#ffd76a'; pen.font = font(32); pen.fillText(`영상편집기자가 ${field.place} 보냈습니다`, 70, 460);
    pen.fillStyle = '#f4f8fc'; pen.fillRect(0, 506, 1024, 70); pen.fillStyle = '#0b2f63'; pen.textAlign = 'center'; pen.font = font(34); pen.fillText('현장 편집 연출 · 누르면 실시간 방송이 나옵니다', 512, 542);
    texture.needsUpdate = true;
  }
  return {
    texture,
    show(text = idle, live = true) { message = text; onAir = live; },
    update(still, relay, field) {
      if (field && field.air !== null && message === idle) {
        const now = Date.now(), lit = still || now % 2000 < 1000, clock = clockFormat.format(now), key = `field${lit}${clock}${field.place}${field.cutIndex}${Boolean(field.relay?.ready)}`;
        if (key !== drawn) { drawn = key; drawField(field, lit, clock); }
        return;
      }
      if (relay && message === idle && !['rest', 'back'].includes(relay.state.phase)) {
        const now = Date.now(), lit = still || now % 2000 < 1000, clock = clockFormat.format(now), { state } = relay, key = `relay${lit}${clock}${state.turn}${state.phase}${state.lead}`;
        if (key !== drawn) { drawn = key; drawRelay(relay, lit, clock); }
        return;
      }
      const now = Date.now(), lit = still || now % 2000 < 1000, clock = clockFormat.format(now), key = `${lit}${clock}${message}${onAir}`;
      if (key !== drawn) { drawn = key; draw(lit, clock); }
    }
  };
}
