// 화면 왼쪽 위의 '지금 서울 하늘' 줄. 날씨와 기온, 달의 모양과 있는 쪽을 적고, 달 그림을 누르면 산타를 부른다.
const sides = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽'];
const sideOf = azimuth => sides[Math.round(azimuth / (Math.PI / 4)) % 8];

export function moonName(elongation) {
  const age = elongation * 180 / Math.PI;
  if (age < 12 || age > 348) return '삭';
  if (age < 80) return '초승달';
  if (age <= 100) return '상현달';
  if (age < 168) return '차오르는 달';
  if (age <= 192) return '보름달';
  if (age < 260) return '기우는 달';
  return age <= 280 ? '하현달' : '그믐달';
}

export function weatherLine(info) {
  if (!info) return '서울 하늘';
  const degrees = Math.round(info.temperature);
  return `서울 ${info.text}${Number.isFinite(degrees) ? ` ${String(degrees || 0).replace('-', '−')}°` : ''}`;
}

export function moonLine(moon, rise) {
  if (moon.altitude > 0) return `${moonName(moon.elongation)} · ${sideOf(moon.azimuth)} 하늘`;
  return `${moonName(moon.elongation)} · ${rise == null ? '지금은 진 뒤' : `${rise}시쯤 떠요`}`;
}

function drawMoon(canvas, { lit, limb }) {
  const g = canvas.getContext('2d'), c = canvas.width / 2, r = c - 2;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#74868e'; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
  g.save(); g.translate(c, c); g.rotate(limb - Math.PI / 2);     // 밝은 쪽이 오른쪽(+x)인 그림을 돌린다
  g.fillStyle = '#fdf4d6'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  g.ellipse(0, 0, r * Math.abs(2 * lit - 1), r, 0, Math.PI / 2, Math.PI * 1.5, lit < .5);
  g.fill(); g.restore();
}

export function createSkyNow({ box, read, moonrise, callSanta, santaComes }) {
  const weather = box.querySelector('[data-weather]'), button = box.querySelector('button');
  const words = button.querySelector('span'), canvas = button.querySelector('canvas');
  let next = 0;
  button.addEventListener('click', callSanta);
  return now => {
    if (now < next) return;
    const { moon, info } = read();
    next = now + (info ? 30_000 : 1000);
    weather.textContent = weatherLine(info);
    words.textContent = moonLine(moon, moon.altitude > 0 ? null : moonrise(now));
    button.disabled = !santaComes();
    button.setAttribute('aria-label', button.disabled ? words.textContent : `${words.textContent}. 누르면 산타가 와요`);
    drawMoon(canvas, moon);
    box.hidden = false;
  };
}
