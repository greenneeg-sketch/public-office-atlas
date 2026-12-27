"""하늘의 구름(assets/sky-clouds.webp). 부피로 만든 뭉게구름을 하늘 반 바퀴에 늘어놓고, 빛의 방향마다 따로 굽는다.

실행: Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/sky_clouds.py   (FAST=1은 살펴볼 때만)
그림은 위에서부터 세 층이고 가로는 방위 180도다. 나머지 반 바퀴는 같은 그림을 180도 돌려 쓴다(구름 배치가 점대칭이라 이음매가 없다).
  1층 = 동·북·위에서 비춘 빛, 2층 = 서쪽 빛·짙기·남쪽 빛, 3층 = 하늘빛·새털구름·피어나는 차례
실제 해의 자리에 맞춘 명암과 구름양은 지도 코드(src/sky-clouds.js)가 섞는다.
"""
import math
import os
import tempfile
import bpy
import numpy as np
import openvdb

FAST = bool(os.environ.get('FAST'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/sky-clouds.webp')
WIDE, HIGH, TOP = 3072, 448, 60.0                                 # 한 층의 크기와 담는 높이(도)
W = 1024 if FAST else 2304
H = round(W * TOP / 180)
work = tempfile.mkdtemp()
rng = np.random.default_rng(12)
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def cloudy(shape, slope, seed, stretch=(1, 1, 1), low=0):
    """멱법칙 잡음: 큰 덩이부터 잔 결까지 한 번에"""
    r = np.random.default_rng(seed)
    f = np.meshgrid(*[np.fft.fftfreq(n) * n * s for n, s in zip(shape, stretch)], indexing='ij')
    k = np.sqrt(sum(q * q for q in f)); k[(0,) * len(shape)] = 1
    spectrum = np.fft.fftn(r.normal(size=shape)) * k ** -slope * (k >= low)
    out = np.real(np.fft.ifftn(spectrum))
    return (out - out.mean()) / out.std()


# ---- 구름 여섯 가지: 바닥은 평평하고 위로 뭉게뭉게 솟는다
N, M = (112, 72) if FAST else (176, 112)
volumes = []
for kind in range(6):
    long = (1.0, 1.35, .8, 1.6, 1.1, .7)[kind]; tall = (.62, .5, .85, .42, 1.0, .5)[kind]
    x, y, z = np.meshgrid(np.linspace(-1, 1, N), np.linspace(-1, 1, N), np.linspace(-.08, 1.1, M), indexing='ij')
    warp = [cloudy((N, N, M), 2.2, kind * 10 + i) * .035 for i in range(3)]
    x, y, z = x + warp[0], y + warp[1], z + warp[2]
    field = np.full(x.shape, -1.0)
    for i in range(46):
        a, q = rng.uniform(0, math.tau), rng.uniform(0, 1) ** .7
        px, py = .62 * q * math.cos(a), .62 * q * math.sin(a) / long
        peak = tall * (1 - q ** 1.6) * rng.uniform(.35, 1)
        r_ = rng.uniform(.13, .27) * (1.15 - .5 * q) * (1 - .35 * peak)
        field = np.maximum(field, 1 - np.sqrt((x - px) ** 2 + (y - py) ** 2 + ((z - .10 - peak * .72) * 1.05) ** 2) / r_)
    billow = 1 - np.abs(cloudy((N, N, M), 1.9, 100 + kind, low=5)) * 1.1
    fine = cloudy((N, N, M), 1.55, 200 + kind, low=12)
    field = field + billow * .17 + fine * .075 - .12
    dense = smooth(field, .02, .30) * smooth(z + .02 * fine, -.01, .09)
    edge = np.minimum.reduce([1 - np.abs(np.linspace(-1, 1, N))[:, None, None] + 0 * z, 1 - np.abs(np.linspace(-1, 1, N))[None, :, None] + 0 * z])
    dense = (dense * smooth(edge, 0, .06)).astype('f')
    grid = openvdb.FloatGrid(); grid.copyFromArray(dense, tolerance=.004); grid.name = 'density'
    grid.transform = openvdb.createLinearTransform([[2 / (N - 1), 0, 0, 0], [0, 2 / (N - 1), 0, 0], [0, 0, 1.18 / (M - 1), 0], [-1, -1, -.08, 1]])
    path = os.path.join(work, f'cloud{kind}.vdb'); openvdb.write(path, grids=[grid])
    v = bpy.data.volumes.new(f'cloud{kind}'); v.filepath = path; volumes.append(v)

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
mist = bpy.data.materials.new('mist'); mist.use_nodes = True
nodes, links = mist.node_tree.nodes, mist.node_tree.links; nodes.clear()
at, gain, puff, end = nodes.new('ShaderNodeAttribute'), nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeVolumeScatter'), nodes.new('ShaderNodeOutputMaterial')
at.attribute_name = 'density'; gain.operation = 'MULTIPLY'; gain.inputs[1].default_value = 13
puff.inputs['Color'].default_value = (.985, .985, .985, 1); puff.inputs['Anisotropy'].default_value = .35
links.new(at.outputs['Fac'], gain.inputs[0]); links.new(gain.outputs[0], puff.inputs['Density']); links.new(puff.outputs[0], end.inputs['Volume'])
for v in volumes: v.materials.append(mist)

# ---- 늘어놓기: 멀수록 많다. 반 바퀴를 채우고 180도 돌린 짝을 둔다. 1은 1km쯤이다.
placed, tries = [], 0
while len(placed) < 96 and tries < 9000:
    tries += 1
    far = 4.4 + 40 * rng.uniform(0, 1) ** .7; a = rng.uniform(0, math.pi); size = rng.uniform(.8, 1.75) * (1 + .012 * far)
    spot = np.array((far * math.cos(a), far * math.sin(a)))
    if all(min(np.hypot(*(spot - q)), np.hypot(*(spot + q))) > (size + s) * .92 for q, s, *_ in placed): placed.append((spot, size, a, far))
order = rng.permutation(len(placed)) / len(placed)
for i, (spot, size, a, far) in enumerate(placed):
    spin = rng.uniform(0, math.tau)
    for flip in (1, -1):
        o = bpy.data.objects.new(f'c{i}{flip}', volumes[i % 6]); bpy.context.collection.objects.link(o)
        o.location = (spot[0] * flip, spot[1] * flip, .86 + .14 * math.sin(i * 2.4)); o.scale = (size, size, size * .92); o.rotation_euler = (0, 0, spin + (math.pi if flip < 0 else 0))

scene = bpy.context.scene
cam = bpy.data.cameras.new('eye'); eye = bpy.data.objects.new('eye', cam); bpy.context.collection.objects.link(eye); scene.camera = eye
cam.type = 'PANO'; lens = cam if hasattr(cam, 'panorama_type') else cam.cycles
lens.panorama_type = 'EQUIRECTANGULAR'; lens.latitude_min, lens.latitude_max = 0, math.radians(TOP); lens.longitude_min, lens.longitude_max = -math.pi / 2, math.pi / 2
eye.rotation_euler = (math.pi / 2, 0, 0)                          # +Y를 본다: 그림의 왼쪽 끝이 서(-X), 오른쪽 끝이 동(+X)
cam.clip_end = 200
scene.render.engine = 'CYCLES'; c = scene.cycles
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    c.device = 'GPU'
except Exception as error: print('GPU 없이', error)
c.samples = 24 if FAST else 56; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .03
c.max_bounces = c.volume_bounces = 14
scene.render.resolution_x, scene.render.resolution_y, scene.render.film_transparent = W, H, True
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_depth = '32'
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
back = world.node_tree.nodes['Background'] if 'Background' in world.node_tree.nodes else world.node_tree.nodes.new('ShaderNodeBackground')
# 하늘빛은 위가 밝고 아래(땅)는 어두워 구름 바닥에 그늘이 진다
tree = world.node_tree; look, split, ramp = [tree.nodes.new(f'ShaderNode{k}') for k in ('TexCoord', 'SeparateXYZ', 'MapRange')]
tree.links.new(look.outputs['Generated'], split.inputs[0]); tree.links.new(split.outputs['Z'], ramp.inputs['Value'])
ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = -.5, .7; ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = .12, 1.15
tree.links.new(ramp.outputs[0], back.inputs[0])
lamp = bpy.data.lights.new('sun', 'SUN'); lamp.angle = .06; sun = bpy.data.objects.new('sun', lamp); bpy.context.collection.objects.link(sun)
from mathutils import Vector


def shine(name, toward, sky):
    kept = os.environ.get('KEEP') and os.path.join(os.environ['KEEP'], f'{name}-{W}.npy')   # 다시 꾸밀 때 렌더링을 건너뛴다
    if kept and os.path.exists(kept): a = np.load(kept); return np.where(a[..., 1] > .02, a[..., 0] / np.maximum(a[..., 1], .02), 0), a[..., 1]
    lamp.energy = 0 if toward is None else math.pi; back.inputs[1].default_value = sky
    if toward: sun.rotation_euler = Vector(toward).to_track_quat('Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(work, name + '.exr'); bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath); a = np.empty(W * H * 4, 'f'); image.pixels.foreach_get(a)
    a = a.reshape(H, W, 4)                                         # 아래 줄이 수평선
    if kept: np.save(kept, a[..., [1, 3]])
    level = np.where(a[..., 3] > .02, a[..., 1] / np.maximum(a[..., 3], .02), 0)
    print(name, 'mean', round(float(level[a[..., 3] > .5].mean()), 3), 'p98', round(float(np.quantile(level[a[..., 3] > .5], .98)), 3), flush=True)
    return level, a[..., 3]


tilt = .16
maps = {name: shine(name, way, 0) for name, way in dict(east=(1, 0, tilt), west=(-1, 0, tilt), north=(0, 1, tilt), south=(0, -1, tilt), top=(.12, -.1, 1)).items()}
maps['sky'] = shine('sky', None, 1.0)
alpha = maps['sky'][1]

# 높이는 수평선 쪽에 줄을 더 준다: 높이 = TOP * (.35v + .65v²). 지도 코드가 거꾸로 푼다.
v = (np.arange(HIGH) + .5) / HIGH
rows = TOP * (.35 * v + .65 * v * v) / TOP * H - .5
cols = (np.arange(WIDE) + .5) / WIDE * W - .5


def fit(a):
    r0 = np.clip(np.floor(rows).astype(int), 0, H - 1); r1 = np.minimum(r0 + 1, H - 1); t = np.clip(rows - r0, 0, 1)[:, None]
    a = a[r0] * (1 - t) + a[r1] * t
    c0 = np.clip(np.floor(cols).astype(int), 0, W - 1); c1 = np.minimum(c0 + 1, W - 1); t = np.clip(cols - c0, 0, 1)[None]
    return a[:, c0] * (1 - t) + a[:, c1] * t


def spread(level, weight):
    """구름 밖까지 빛의 값을 번지게 해, 옅은 가장자리가 검게 물들지 않게 한다"""
    fy, fx = np.meshgrid(np.fft.fftfreq(level.shape[0]), np.fft.fftfreq(level.shape[1]), indexing='ij')
    out, have = level * weight, weight.copy()
    near = np.where(weight > .15, level, 0)
    for blur in (3, 10, 40):
        g = np.exp(-2 * (np.pi * blur) ** 2 * (fx * fx + fy * fy)); f = lambda q: np.real(np.fft.ifft2(np.fft.fft2(q) * g))
        fill = f(out) / np.maximum(f(have), 1e-3); near = np.where(near > 0, near, np.where(f(have) > .01, fill, 0))
    return np.where(near > 0, near, level[weight > .5].mean())


GAIN = 1.0
fitted = {k: np.clip(fit(spread(level, alpha)) / GAIN, 0, 1) ** .5 for k, (level, _) in maps.items()}
az = (np.arange(WIDE) + .5) / WIDE * math.pi; el = np.radians(TOP * (.35 * v + .65 * v * v)); AZ, EL = np.meshgrid(az, el)
# 피어나는 차례: 가장 가까운 구름의 번호
best, turn = np.full(AZ.shape, 1e9), np.zeros(AZ.shape)
for (spot, size, a, far), rank in zip(placed, order):
    for shift in (-math.pi, 0, math.pi):
        across, up = (AZ - (math.pi - a + shift)) * far / (size * .8), (np.tan(EL) * far - 1.15) / (size * .6)
        d = across ** 2 + up ** 2; hit = d < best; best = np.where(hit, d, best); turn = np.where(hit, rank, turn)
f0, f1 = np.meshgrid(np.fft.fftfreq(HIGH), np.fft.fftfreq(WIDE), indexing='ij')
turn = np.real(np.fft.ifft2(np.fft.fft2(turn) * np.exp(-2 * (np.pi * 5) ** 2 * (f0 ** 2 + f1 ** 2))))
# 새털구름: 높은 평면에 놓인 결을 눈높이에서 본다. 점대칭으로 접어 이음매를 없앤다.
n = 1024
wisp = cloudy((n, n), 1.75, 7, stretch=(.32, 1.5)); wisp = np.where(True, wisp, 0); wisp = (wisp + wisp[::-1, ::-1]) * .71
patch = cloudy((n, n), 2.6, 8); patch = (patch + patch[::-1, ::-1]) * .71
wisp = smooth(wisp * .5 + patch * .75, .05, 1.9)
reach = 1 / np.tan(EL + .10); px, py = -np.cos(AZ) * reach, np.sin(AZ) * reach
ix, iy = [((q / 11 + .5) * (n - 1)).clip(0, n - 1.001) for q in (px, py)]
i0, j0 = ix.astype(int), iy.astype(int); s, t = ix - i0, iy - j0
cirrus = wisp[i0, j0] * (1 - s) * (1 - t) + wisp[i0 + 1, j0] * s * (1 - t) + wisp[i0, j0 + 1] * (1 - s) * t + wisp[i0 + 1, j0 + 1] * s * t
shape = np.clip(fit(alpha), 0, 1) * smooth(-np.degrees(EL), -58, -44)
cirrus = cirrus * smooth(-np.degrees(EL), -59, -40)
sheet = np.concatenate([np.stack([fitted['east'], fitted['north'], fitted['top']], -1)[::-1],
                        np.stack([fitted['west'], shape, fitted['south']], -1)[::-1],
                        np.stack([fitted['sky'], cirrus, turn], -1)[::-1]])
out = bpy.data.images.new('sky-clouds', WIDE, HIGH * 3, alpha=False); out.colorspace_settings.name = 'Non-Color'
flat = np.ones((HIGH * 3, WIDE, 4), 'f'); flat[..., :3] = np.clip(sheet, 0, 1)[::-1]; out.pixels.foreach_set(flat.ravel())
out.filepath_raw = OUT; out.file_format = 'WEBP'; out.save(quality=82)
print('sky-clouds.webp', os.path.getsize(OUT), 'clouds', len(placed))
