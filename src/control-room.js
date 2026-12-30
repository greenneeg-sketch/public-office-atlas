import * as THREE from 'three';
import { createRobots, directorState, driveRobot, robotGoal, sources } from './control-plan.js?v=hand';
import { checkState } from './interpret-plan.js';
import { weatherLine } from './hologram-plan.js?v=relay';
import { box, font } from './screen-paint.js';
import { footage } from './seasons.js?v=1';

// 뉴스 스튜디오의 로봇 카메라 세 대와 뒤쪽의 무인 부조정실. 차례와 자리는 control-plan.js, 모형은 scripts/blender/sky_studio.py.
// 카메라 화면은 이 스튜디오를 미리 찍어 둔 그림(studio-footage.webp: 가로 카메라 셋, 세로 장면 셋)이다. 지금 비치는 영상이 아니다.
const W = 1600, H = 572, red = '#ff4136', green = '#35d07f', scenes = ['building', 'link', 'weather'];
export function createControlRoom({ lampOn, lampOff }) {
  const group = new THREE.Group();
  group.name = 'control-room';
  const board = (w, h) => {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return { ink: canvas.getContext('2d'), map };
  };
  const wall = board(W, H), desk = board(1120, 208);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(4.56, 4.56 * H / W), new THREE.MeshBasicMaterial({ map: wall.map, toneMapped: false }));
  view.position.set(5.8, 1.55, 6.052); view.rotation.y = Math.PI;
  // 조종대의 비스듬한 윗면. 사람은 스튜디오 쪽에서 벽을 보고 선다.
  const slope = Math.atan2(.17, .44), panel = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .455), new THREE.MeshBasicMaterial({ map: desk.map, toneMapped: false }));
  panel.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, Math.sin(slope), Math.cos(slope)), new THREE.Vector3(0, Math.cos(slope), -Math.sin(slope))));
  panel.position.set(5.8, .521, 5.52);
  group.add(view, panel);

  const robots = createRobots(), bodies = [];
  let studio = null, field = null, asked = false, beat = -1, last = null, wipe = 1;
  const badge = i => {
    const { ink, map } = board(96, 96);
    ink.fillStyle = '#f4f1e8'; ink.beginPath(); ink.roundRect(4, 4, 88, 88, 18); ink.fill(); ink.fillStyle = '#c0302a'; ink.font = `800 72px ${font}`; ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillText(i + 1, 48, 52);
    return new THREE.MeshBasicMaterial({ map, transparent: true });
  };
  const text = (ink, words, x, y, size, tone = '#e8edf0', weight = 600, align = 'left', room = 9999) => {
    do ink.font = `${weight} ${size}px ${font}`; while (ink.measureText(words).width > room && (size -= 1) > 12);
    ink.textAlign = align; ink.textBaseline = 'middle'; ink.fillStyle = tone; ink.fillText(words, x, y); ink.textAlign = 'left';
  };
  // 화면 하나. source는 sources의 차례
  function source(ink, index, x, y, w, h, now, scene) {
    ink.save(); ink.beginPath(); ink.rect(x, y, w, h); ink.clip();
    box(ink, '#101a26', x, y, w, h);
    const still = (sheet, cols, rows, col, row, zoom, slide) => { const cw = sheet.width / cols, ch = sheet.height / rows; ink.drawImage(sheet, (col + (1 - zoom) * slide) * cw, (row + (1 - zoom) * .5) * ch, cw * zoom, ch * zoom, x, y, w, h); };
    const slide = .5 + .5 * Math.sin(now.left * .24 + index);
    if (index < 3) { if (studio) still(studio, 3, 3, index, scenes.indexOf(now.name), .93, slide); else text(ink, sources[index], x + w / 2, y + h / 2, h * .12, '#5d7488', 600, 'center'); }
    else if (index === 3) { if (field) still(field, 4, 2, 0, 0, .92, slide); }
    else if (index === 4) { if (!scene.relay?.paint(ink, scene.relay.state.lead, x, y, w, h) && field) still(field, 4, 2, 3, 1, .92, slide); }
    else {
      const check = checkState(now, scene.weather), back = ink.createLinearGradient(x, y, x + w, y + h); back.addColorStop(0, '#0b2350'); back.addColorStop(1, '#0f5a9c'); ink.fillStyle = back; ink.fillRect(x, y, w, h);
      text(ink, '확인 자료', x + w * .07, y + h * .20, h * .10, '#9fd0ff', 700); text(ink, check && check.verdict !== 'seek' ? check.truth : '자료를 준비하고 있습니다', x + w * .07, y + h * .48, h * .15, '#fff', 800, 'left', w * .86);
      if (check && check.verdict !== 'seek') text(ink, check.source, x + w * .07, y + h * .72, h * .075, '#cfe4f5', 500, 'left', w * .86);
    }
    ink.restore();
  }
  function lower(ink, x, y, w, h, now, scene) {
    if (!now.say || now.say.level < .3) return;
    box(ink, 'rgba(8,20,44,.85)', x + w * .06, y + h * .80, w * .88, h * .13); box(ink, now.say.who ? '#d3382f' : '#1d72c4', x + w * .06, y + h * .80, w * .012, h * .13);
    text(ink, now.say.text === 'weather' ? weatherLine(scene.weather) : now.say.text, x + w * .09, y + h * .868, h * .070, '#fff', 700, 'left', w * .82);
  }
  function drawWall(now, pick, scene, time) {
    const { ink } = wall;
    box(ink, '#0a0d10', 0, 0, W, H);
    const big = (index, x, tone, name) => { box(ink, tone, x - 4, 38, 616, 350); source(ink, index, x, 42, 608, 342, now, scene); box(ink, tone, x - 4, 6, 616, 34); text(ink, `${name}  ${sources[index]}`, x + 12, 24, 22, '#fff', 800); };
    big(pick.next, 12, '#1f8f55', '다음'); big(pick.on, 636, '#c9281f', '송출');
    if (wipe < 1 && last !== null) { ink.globalAlpha = 1 - wipe; source(ink, last, 636, 42, 608, 342, now, scene); ink.globalAlpha = 1; }
    lower(ink, 636, 42, 608, 342, now, scene);
    // 고른 까닭
    box(ink, '#141b22', 1262, 6, 326, 382); text(ink, '자동 진행', 1280, 32, 24, '#8fd0ff', 800); ink.fillStyle = time % 1.4 < .9 ? red : '#5a1a14'; ink.beginPath(); ink.arc(1560, 32, 8, 0, 7); ink.fill();
    const lines = [`지금  ${sources[pick.on]}`, `다음  ${sources[pick.next]}`];
    text(ink, lines[0], 1280, 84, 27, '#fff', 700); text(ink, lines[1], 1280, 122, 23, '#9fdcb9', 600);
    box(ink, '#26323c', 1280, 148, 290, 2); text(ink, '고른 까닭', 1280, 176, 19, '#8ba0ae');
    pick.why.split(', ').forEach((part, i) => text(ink, part, 1280, 212 + i * 36, 25, i ? '#ffd58a' : '#e8edf0', 700, 'left', 292));
    text(ink, '사람 없이 진행하는 모습을 꾸민 연출', 1280, 364, 17, '#7f929f', 500, 'left', 296);
    // 소리 크기
    for (let i = 0; i < 2; i++) { const loud = (now.say?.level ?? 0) * (.55 + .35 * Math.abs(Math.sin(time * 7.3 + i)) * Math.abs(Math.sin(time * 3.1))); for (let k = 0; k < 24; k++) box(ink, k / 24 < loud ? k > 20 ? red : k > 16 ? '#ffc24a' : green : '#24303a', 1280 + k * 12, 300 + i * 20, 9, 13); }
    // 들어오는 여섯 화면
    for (let i = 0; i < 6; i++) {
      const x = 12 + i * 263.5, on = pick.on === i, ready = pick.next === i;
      box(ink, on ? red : ready ? green : '#2a333b', x, 398, 255, 168); source(ink, i, x + 4, 402, 247, 134, now, scene);
      text(ink, sources[i], x + 10, 552, 19, '#fff', 700); if (on || ready) text(ink, on ? '송출 중' : '다음', x + 245, 552, 17, '#fff', 700, 'right');
    }
    wall.map.needsUpdate = true;
  }
  function drawDesk(pick, time) {
    const { ink } = desk;
    box(ink, '#14181b', 0, 0, 1120, 208);
    const row = (y, name, lit, tone) => { text(ink, name, 16, y + 28, 19, '#9fb0bb', 700); for (let i = 0; i < 6; i++) { const on = lit === i; ink.fillStyle = on ? tone : '#39434b'; ink.beginPath(); ink.roundRect(80 + i * 104, y, 94, 56, 8); ink.fill(); text(ink, sources[i], 127 + i * 104, y + 29, 18, on ? '#fff' : '#a9b8c2', 700, 'center', 86); } };
    row(22, '송출', pick.on, '#e0322a'); row(92, '다음', pick.next, '#22a862');
    // 혼자 움직이는 전환 막대와 소리 조절기
    box(ink, '#0a0c0e', 742, 20, 26, 168); box(ink, '#d9dfe2', 728, 20 + 146 * (1 - Math.min(1, wipe)), 54, 22);
    for (let i = 0; i < 8; i++) { const x = 812 + i * 36, y = 60 + 44 * Math.sin(time * (.3 + i * .07) + i * 1.7) * .5; box(ink, '#0a0c0e', x + 8, 24, 5, 116); box(ink, i === 0 ? red : '#c4ccd1', x, y, 21, 12); }
    text(ink, '자동 진행 중', 812, 172, 24, '#7de0c8', 800); text(ink, '사람의 손이 닿지 않는 조종대', 80, 178, 18, '#73848f', 500);
    desk.map.needsUpdate = true;
  }

  return {
    group, robots,
    // 모형을 받으면 받침대와 머리를 세 벌로 나눈다
    settle(base, head) {
      robots.forEach((_, i) => {
        const place = new THREE.Group(), foot = i ? base.clone() : base, top = i ? head.clone() : head, lamp = lampOff.clone();
        foot.position.set(0, 0, 0); top.position.set(0, .55, 0); top.rotation.order = 'YXZ';
        top.traverse(mesh => { if (mesh.isMesh && mesh.name.includes('lamp')) mesh.material = lamp; });
        const mark = badge(i);
        for (const side of [-1, 1]) { const plate = new THREE.Mesh(new THREE.PlaneGeometry(.062, .062), mark); plate.position.set(side * .0695, .142, .125); plate.rotation.y = side * Math.PI / 2; top.add(plate); }
        const back = new THREE.Mesh(new THREE.PlaneGeometry(.06, .06), mark); back.position.set(0, .128, -.2485); back.rotation.y = Math.PI; top.add(back);
        place.add(foot, top); group.add(place); bodies.push({ place, top, lamp });
      });
    },
    // scene: {eye, guest, air, weather, relay}
    update(time, dt, now, scene) {
      const { still, guest, eye } = scene, live = scene.relay?.state.live ?? null, pick = directorState(now, { air: scene.air, relay: live });
      if (!asked) {
        asked = true;
        for (const [name, set] of [['../assets/studio-footage.webp', file => { studio = file; }], [footage('suite'), file => { field = file; }]]) {
          const file = new Image(); file.onload = () => { set(file); beat = -1; }; file.onerror = () => console.warn('부조정실 화면 그림을 불러오지 못했습니다.', name);
          file.src = new URL(name, import.meta.url).href;
        }
      }
      robots.forEach((robot, i) => {
        if (!robot.held) driveRobot(robot, robotGoal(i, now), dt, { guest, still });
        const part = bodies[i];
        if (!part) return;
        part.place.position.set(robot.u, .024, robot.w); part.place.rotation.y = robot.yaw;
        part.top.position.y = .55 + robot.lift; part.top.rotation.x = robot.pitch;
        part.lamp.color.copy(pick.on === i || robot.held ? lampOn : lampOff.color);
        // 보는 눈 바로 앞을 가로막는 카메라는 잠시 그리지 않는다
        part.place.visible = !robot.looking && (scene.air || robot.held || Math.hypot(eye.u - robot.u, eye.w - robot.w) > .95 || eye.v > 1.9);
      });
      if (drawDesk.on !== pick.on) { last = drawDesk.on ?? null; drawDesk.on = pick.on; wipe = still ? 1 : 0; }
      wipe = Math.min(1, wipe + dt / .5);
      // 뒷벽 쪽을 볼 수 있는 자리에서만, 1초에 열 번쯤 그린다
      const next = Math.floor(time * 20);
      if (eye.v > 3 || eye.u < .9 || eye.w > 6.1 || still && beat === `${pick.on}${now.name}` || next === beat) return;
      if (beat === -1 || still) { beat = still ? `${pick.on}${now.name}` : next; drawWall(now, pick, scene, time); drawDesk(pick, time); return; }
      beat = next;
      if (next % 2) drawWall(now, pick, scene, time); else if (next % 4 === 0) drawDesk(pick, time);
    }
  };
}
