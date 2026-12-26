"""바다 물결 무늬: 블렌더 오션 모디파이어(바람이 일으키는 실제 바다의 파도 분포)로 이어 붙는 물결 한 장을 만든다.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/blender/sea.py -- assets/sea-waves.webp

빨강·초록 = 물결의 기울기(x, z), 파랑 = 물마루(거품이 일 자리). 이웃과 빈틈없이 이어진다.
"""
import sys

import bpy
import numpy as np

out = sys.argv[sys.argv.index('--') + 1]
SIZE = 512
SPAN = 40.0      # 한 장이 덮는 넓이(m)

bpy.ops.wm.read_factory_settings(use_empty=True)
mesh = bpy.data.meshes.new('sea')
sea = bpy.data.objects.new('sea', mesh)
bpy.context.scene.collection.objects.link(sea)
mod = sea.modifiers.new('sea', 'OCEAN')
mod.geometry_mode = 'GENERATE'
mod.resolution = mod.viewport_resolution = 32          # 32 x 32 = 1024칸
mod.spatial_size = int(SPAN)
mod.size = 1.0
mod.wind_velocity = 7.0
mod.wave_scale = 1.0
mod.wave_scale_min = .02
mod.wave_alignment = .35
mod.wave_direction = .6
mod.damping = .3
mod.choppiness = 1.0
mod.random_seed = 27
mod.time = 3.0
bpy.context.view_layer.update()
grid = sea.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
points = np.empty(len(grid.vertices) * 3, dtype=np.float32)
grid.vertices.foreach_get('co', points)
side = int(round(len(grid.vertices) ** .5))
points = points.reshape(side, side, 3)[:-1, :-1]        # 마지막 줄은 첫 줄과 같은 자리다
n = side - 1
span = SPAN
# 어느 축이 먼저 도는지 확인해 [줄=y, 칸=x]로 맞춘다
if abs(points[0, n // 2, 0] - points[0, 0, 0]) < abs(points[n // 2, 0, 0] - points[0, 0, 0]):
    points = points.transpose(1, 0, 2)
step = span / n
base = np.arange(n) * step
origin = points[..., :2].reshape(-1, 2).mean(0) - base.mean()
shift_x = points[..., 0] - origin[0] - base[None, :]
shift_y = points[..., 1] - origin[1] - base[:, None]
height = points[..., 2]
print('grid', n, 'shift', shift_x.std(), shift_y.std(), 'height', height.std(), height.min(), height.max())


def at(field, x, y):
    """이어 붙는 격자에서 두 방향으로 고르게 섞어 읽는다."""
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    a, b, c, d = (field[(y0 + j) % n, (x0 + i) % n] for j, i in ((0, 0), (0, 1), (1, 0), (1, 1)))
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


# 물마루가 뾰족해지도록 옆으로 밀린 점들을 고른 격자로 되돌린다
gx, gy = np.meshgrid(np.arange(n, dtype=np.float64), np.arange(n, dtype=np.float64))
qx, qy = gx.copy(), gy.copy()
for _ in range(24):
    qx, qy = .5 * qx + .5 * (gx - at(shift_x, qx, qy) / step), .5 * qy + .5 * (gy - at(shift_y, qx, qy) / step)
surface = at(height, qx, qy)
slope_x = (np.roll(surface, -1, 1) - np.roll(surface, 1, 1)) / (2 * step)
slope_y = (np.roll(surface, -1, 0) - np.roll(surface, 1, 0)) / (2 * step)
spread_x = (np.roll(shift_x, -1, 1) - np.roll(shift_x, 1, 1)) / (2 * step)
spread_y = (np.roll(shift_y, -1, 0) - np.roll(shift_y, 1, 0)) / (2 * step)
crest = at(-(spread_x + spread_y), qx, qy)


def shrink(field):
    k = n // SIZE
    return field.reshape(SIZE, k, SIZE, k).mean((1, 3))


slope_x, slope_y, crest = (shrink(f) for f in (slope_x, slope_y, crest))
reach = 2.6 * max(slope_x.std(), slope_y.std())
crest = np.clip((crest - np.percentile(crest, 55)) / (np.percentile(crest, 99.3) - np.percentile(crest, 55)), 0, 1)
pixels = np.ones((SIZE, SIZE, 4), dtype=np.float32)
pixels[..., 0] = np.clip(.5 + .5 * slope_x / reach, 0, 1)
pixels[..., 1] = np.clip(.5 + .5 * slope_y / reach, 0, 1)
pixels[..., 2] = crest
print('slope reach', reach, 'seam', abs(pixels[:, 0] - pixels[:, -1]).mean(), 'inside', abs(pixels[:, 1] - pixels[:, 0]).mean())
image = bpy.data.images.new('sea', SIZE, SIZE, alpha=False, float_buffer=False)
image.colorspace_settings.name = 'Non-Color'
image.pixels.foreach_set(pixels.ravel())
settings = bpy.context.scene.render.image_settings
settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGB', 88
bpy.context.scene.view_settings.view_transform = 'Raw'
image.file_format = 'WEBP'
image.save(filepath=out, quality=88)
