const deadZone = .12;

// 스틱을 민 거리를 -1~1 두 축으로 바꾼다. 어느 방향이든 끝까지 밀면 길이가 1이다.
export function stickVector(dx, dy, radius) {
  const distance = Math.hypot(dx, dy);
  const reach = Math.min(1, distance / radius);
  if (reach <= deadZone) return { x: 0, y: 0 };
  const strength = (reach - deadZone) / (1 - deadZone);
  return { x: dx / distance * strength, y: dy / distance * strength };
}

// 화면 기준 입력(오른쪽 x, 아래쪽 y)을 카메라가 바라보는 방향 기준의 지도 이동으로 돌린다.
export function mapDirection(x, y, yaw) {
  const length = Math.max(1, Math.hypot(x, y));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { x: (x * cos + y * sin) / length, z: (y * cos - x * sin) / length };
}

export function createJoystick(base) {
  const knob = base.querySelector('.stick-knob');
  let pointerId = null, x = 0, y = 0;

  function reset() {
    const held = pointerId;
    pointerId = null;
    x = y = 0;
    base.classList.remove('held');
    knob.style.transform = '';
    if (held !== null && base.hasPointerCapture(held)) base.releasePointerCapture(held);
  }
  function follow(event) {
    const box = base.getBoundingClientRect();
    const radius = (box.width - knob.offsetWidth) / 2 + 4;
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    ({ x, y } = stickVector(dx, dy, radius));
    const shown = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
    knob.style.transform = `translate(${dx * shown}px, ${dy * shown}px)`;
  }
  base.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (pointerId !== null) reset();          // 손을 뗀 신호를 놓쳤어도 새로 짚으면 다시 잡는다
    pointerId = event.pointerId;
    base.setPointerCapture(pointerId);
    base.classList.add('held');
    follow(event);
  });
  base.addEventListener('pointermove', event => {
    if (event.pointerId === pointerId) follow(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    base.addEventListener(type, event => { if (event.pointerId === pointerId) reset(); });
  return { get x() { return x; }, get y() { return y; }, reset };
}
