// 드론 사진이 담을 화면 영역. shape이 없거나 화면 방향과 같으면 화면 전체, 다르면 화면 가운데의 16:9(9:16)다.
export function photoFrame(width, height, shape) {
  const wide = width >= height;
  if (!shape || (shape === 'landscape') === wide) return { width, height };
  const ratio = shape === 'landscape' ? 16 / 9 : 9 / 16;
  const across = Math.min(width, height * ratio);
  return { width: across, height: across / ratio };
}

// 저장할 픽셀 크기. 긴 변을 적어도 1920으로 맞춘다.
export function photoPixels({ width, height }, pixelRatio, longest = 1920) {
  const scale = Math.max(pixelRatio, longest / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
