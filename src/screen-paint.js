import * as THREE from 'three';

// 화면에 그림을 그리는 도구. 편집실, 보도국 화면이 함께 쓴다.
export const font = '"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
export const paint = (w, h, draw) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
};
export const box = (ink, tone, x, y, w, h) => { ink.fillStyle = tone; ink.fillRect(x, y, w, h); };
export const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 편집 중인 화면: 해 질 녘 구름 위의 하늘섬. 실제 방송 화면이 아니다.
export function shot(ink, x, y, w, h, warm = 1) {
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
export function scope(ink, x, y, w, h, seed) {
  box(ink, '#0c0f11', x, y, w, h);
  ink.strokeStyle = 'rgba(210,190,120,.28)'; ink.lineWidth = 1;
  for (let i = 1; i < 5; i++) { ink.beginPath(); ink.moveTo(x, y + h * i / 5); ink.lineTo(x + w, y + h * i / 5); ink.stroke(); }
  const roll = dice(seed);
  for (const [k, tone] of ['rgba(255,90,80,.5)', 'rgba(90,230,120,.5)', 'rgba(90,150,255,.5)'].entries()) {
    ink.fillStyle = tone;
    for (let i = 0; i < w * 3; i++) { const u = roll(); ink.fillRect(x + (k + u) * w / 3, y + h * (.88 - (.25 + .45 * Math.abs(Math.sin(u * 5 + k))) * roll()), 1.3, 1.3); }
  }
}
