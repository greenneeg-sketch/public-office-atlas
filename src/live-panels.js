import * as THREE from 'three';
import { weatherLine } from './hologram-plan.js?v=relay';
import { checkState, interpret } from './interpret-plan.js';
import { font } from './screen-paint.js';

// 뉴스 스튜디오에 떠 있는 두 안내판: 왼쪽은 사실 확인, 오른쪽은 실시간 통역. 내용은 interpret-plan.js.
const wide = 900, high = 560, green = '#6fe0a4', amber = '#ffc06a', blue = '#8fd0ff';
export function createLivePanels() {
  const group = new THREE.Group();
  group.name = 'live-panels';
  const board = (u, w) => {
    const canvas = document.createElement('canvas'); canvas.width = wide; canvas.height = high;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * high / wide), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.position.set(u, 1.10, w); mesh.rotation.y = Math.atan2(5.8 - u, 4.9); mesh.renderOrder = 12;
    group.add(mesh);
    return { ink: canvas.getContext('2d'), map, mesh, key: '' };
  };
  const fact = board(3.05, -.55), talk = board(8.72, -.30);
  const words = (ink, text, x, y, size, tone = '#fff', weight = 600, room = wide - x - 40) => {
    do ink.font = `${weight} ${size}px ${font}`; while (ink.measureText(text).width > room && (size -= 2) > 18);
    ink.fillStyle = tone; ink.textAlign = 'left'; ink.fillText(text, x, y);
  };
  const plate = (ink, tone, title, note) => {
    ink.clearRect(0, 0, wide, high); ink.textBaseline = 'middle';
    ink.fillStyle = 'rgba(5,17,36,.82)'; ink.beginPath(); ink.roundRect(6, 6, wide - 12, high - 12, 26); ink.fill();
    ink.strokeStyle = tone; ink.lineWidth = 4; ink.stroke();
    words(ink, title, 40, 58, 40, tone, 800); ink.fillStyle = 'rgba(160,205,255,.35)'; ink.fillRect(40, 94, wide - 80, 2);
    words(ink, note, 40, high - 38, 24, '#9fb6c9', 500);
  };
  function drawFact({ ink }, check) {
    plate(ink, blue, '사실 확인', '연출입니다. 앵커와 대사는 지어낸 것입니다.');
    if (!check) { words(ink, '앵커의 말을 듣고 있습니다', 40, 290, 44, '#7f99ae', 600); return; }
    words(ink, '앵커의 말', 40, 136, 26, '#9fb6c9'); words(ink, check.claim, 40, 184, 50, '#fff', 700);
    const tone = { seek: blue, ok: green, fix: amber }[check.verdict];
    ink.fillStyle = tone; ink.beginPath(); ink.roundRect(40, 232, 236, 62, 16); ink.fill();
    words(ink, { seek: '자료 찾는 중', ok: '자료와 같음', fix: '자료와 다름' }[check.verdict], 62, 264, 34, '#071425', 800, 200);
    if (check.verdict === 'seek') return;
    words(ink, check.truth, 40, 354, 52, tone, 700); words(ink, `출처  ${check.source}`, 40, 430, 32, '#d3e2ee');
  }
  function drawTalk({ ink }, say, both) {
    plate(ink, '#7de0c8', '실시간 통역', '연출입니다. 아바타의 손놀림은 시늉이며 실제 수어가 아닙니다.');
    if (!say) { words(ink, '다음 말을 기다리고 있습니다', 40, 290, 44, '#7f99ae', 600); return; }
    [['한국어', say, '#fff'], ['English', both?.[0], '#bfe6ff'], ['日本語', both?.[1], '#ffe2a8']].forEach(([name, line, tone], i) => {
      const y = 144 + i * 124;
      words(ink, name, 40, y, 25, '#9fb6c9'); words(ink, line ?? '옮긴 말이 없습니다', 40, y + 48, 42, line ? tone : '#7f99ae', 700);
    });
  }
  return {
    group,
    update(now, { air, narrow, weather }) {
      group.visible = !air && !narrow;
      if (!group.visible) return;                          // 방송 중이거나 세로 화면이면 자막 아래에 함께 적힌다
      const check = checkState(now, weather), say = now.say && (now.say.text === 'weather' ? weatherLine(weather) : now.say.text);
      const seen = check ? check.verdict + check.claim + check.truth : 'none', told = say ?? 'none';
      if (fact.key !== seen) { fact.key = seen; drawFact(fact, check); fact.map.needsUpdate = true; }
      if (talk.key !== told) { talk.key = told; drawTalk(talk, say, say && interpret(say, weather)); talk.map.needsUpdate = true; }
    }
  };
}
