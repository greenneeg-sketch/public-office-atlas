// 전광판 위에 유튜브 영상을 겹치는 계산. three를 쓰지 않아 node에서 시험한다.
export const screenSize = { width: 5.76, height: 3.24 };
export const nearestView = 3;

// width×height 상자의 네 모서리(왼쪽 위부터 시계 방향)를 화면의 corners에 맞추는 CSS matrix3d 값 16개.
export function quadTransform(width, height, [a, b, c, d]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0];
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [
    (b[0] - a[0] + g * b[0]) / width, (b[1] - a[1] + g * b[1]) / width, 0, g / width,
    (d[0] - a[0] + h * d[0]) / height, (d[1] - a[1] + h * d[1]) / height, 0, h / height,
    0, 0, 1, 0,
    a[0], a[1], 0, 1
  ];
}

// 위 도구 막대와 아래 단추 자리를 남기고 전광판이 꽉 차는 카메라 거리.
export function viewDistance({ fov, width, height, screenWidth, screenHeight }) {
  const reach = 2 * Math.tan(fov * Math.PI / 360);
  const tall = screenHeight * height / (reach * (height - Math.min(240, height * .38)));
  const wide = screenWidth * height / (reach * width * .95);
  return Math.max(nearestView, tall, wide);
}

export function liveAddress(id, origin) {
  if (!/^[\w-]{11}$/.test(id ?? '')) return null;
  return `https://www.youtube.com/embed/${id}?${new URLSearchParams({ autoplay: 1, mute: 1, playsinline: 1, enablejsapi: 1, origin })}`;
}
