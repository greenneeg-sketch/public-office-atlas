"""북악산과 한라산. 큰 산세를 잡은 뒤 빗물이 골짜기를 깎는 과정을 흉내 내 능선을 만든다.

좌표는 섬과 같다(x 오른쪽, y 위, z 정면). 북악산 주봉의 자리와 높이는 청룡의 비행길이 따르므로 바꾸지 않는다.
산 위에는 나무를 두지 않고, 밑동은 지면 잔디색으로 이어진다(bible.md).
"""
import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import ROOT, linear

STEP = .1
TRIS = 23000
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new('World')
C = lambda h: np.array(linear(h)[:3])
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]


def smooth(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fractal(X, Z, scale, octaves=4, seed=0.):
    return np.array([noise.fractal(Vector((x * scale + seed, z * scale - seed, seed)), 1, 2.1, octaves)
                     for x, z in zip(X.ravel(), Z.ravel())]).reshape(X.shape)


def ridged(X, Z, scale, octaves=4, seed=0.):
    """날 선 바위 능선 무늬 (0~1)."""
    total, gain = np.zeros(X.shape), 0
    for o in range(octaves):
        k = scale * 2.05 ** o
        n = np.array([noise.noise(Vector((x * k + seed, z * k - seed, seed + o * 9.1))) for x, z in zip(X.ravel(), Z.ravel())]).reshape(X.shape)
        total += (1 - np.abs(n) * 2).clip(0, 1) ** 1.6 * .5 ** o
        gain += .5 ** o
    return total / gain


def erode(h, rounds, power):
    """높은 곳에서 모인 물의 양만큼 골을 깎는다(하천 침식식의 음함수 풀이)."""
    rows, cols = h.shape
    h = h.ravel().copy()
    around = [(-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)]
    inner = np.zeros((rows, cols), bool); inner[1:-1, 1:-1] = True
    inner = inner.ravel()
    for _ in range(rounds):
        drop = np.zeros(h.size); to = np.arange(h.size); far = np.ones(h.size)
        for dj, di, d in around:
            k = np.arange(h.size) + dj * cols + di
            ok = inner
            s = np.zeros(h.size); s[ok] = (h[ok] - h[k[ok]]) / d
            better = s > drop
            drop[better], to[better], far[better] = s[better], k[better], d
        order = np.argsort(h)
        area = np.ones(h.size)
        for i in order[::-1]:
            if to[i] != i:
                area[to[i]] += area[i]
        for i in order:
            j = to[i]
            if j != i and h[i] > 0:
                f = power * math.sqrt(area[i]) / far[i]
                h[i] = (h[i] + f * h[j]) / (1 + f) if h[j] < h[i] else h[i]
        g = h.reshape(rows, cols)               # 비탈이 무너져 골 가장자리가 부드러워진다
        g[1:-1, 1:-1] += .06 * (g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:] - 4 * g[1:-1, 1:-1])
        h = g.ravel()
    return h.reshape(rows, cols)


def build(name, X, Z, H, paint, extra=None):
    rows, cols = H.shape
    index = np.arange(H.size).reshape(rows, cols)
    a, b, c, d = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
    quads = np.stack([a, d, c, b], -1).reshape(-1, 4)          # z가 커지는 쪽이 정면
    h = H.ravel()
    quads = quads[h[quads].max(1) > -.16]
    used = np.unique(quads); back = -np.ones(H.size, int); back[used] = np.arange(used.size)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([X.ravel(), -Z.ravel(), h], 1)[used].tolist(), [], back[quads].tolist())
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('light', 'DECIMATE')
    mod.ratio = TRIS / (len(quads) * 2)
    bpy.ops.object.modifier_apply(modifier='light')
    mesh = o.data
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mat = bpy.data.materials.new('mountain')
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .96
    mesh.materials.append(mat)
    for other in scene.objects:
        other.hide_render = other is not o
    layer = mesh.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = layer

    def shade(distance):
        scene.world.light_settings.distance = distance
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        q = np.empty(len(mesh.vertices) * 4, 'f'); layer.data.foreach_get('color', q)
        return q.reshape(-1, 4)[:, 0]

    ao, fine = shade(1.6), shade(.3)
    v = np.empty(len(mesh.vertices) * 3, 'f'); mesh.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    n = np.empty(len(v) * 3, 'f'); mesh.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
    color = paint(v[:, 0], v[:, 2], -v[:, 1], 1 - np.clip(n[:, 2], 0, 1), ao, fine)
    color = color * ((.5 + .5 * ao) * (.42 + .58 * fine))[:, None]
    mesh.color_attributes.remove(layer)
    layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([np.clip(color, 0, 1), np.ones((len(v), 1))], 1).astype('f').ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    print(name, 'tris', sum(len(p.vertices) - 2 for p in mesh.polygons), 'size', v.min(0).round(2), v.max(0).round(2))


def grid(x0, x1, z0, z1):
    return np.meshgrid(np.arange(x0, x1 + STEP / 2, STEP), np.arange(z0, z1 + STEP / 2, STEP))


def seat(H, edge):
    """산자락 끝을 지면 아래로 눕혀 묻는다. edge는 1에서 산이 끝난다."""
    return np.where(edge < 1, H * (1 - smooth(edge, .86, 1)) + .05 * (1 - smooth(edge, .9, 1)), 0) - .22 * smooth(edge, .93, 1.05)


def ground(color, y, wobble):
    return mix(color, C('#798967'), 1 - smooth(y + wobble * .18, .05, .85))


def noise_at(x, y, z, scale, octaves=3):
    return np.array([noise.fractal(Vector((a, b, c)) * scale, 1, 2, octaves) for a, b, c in zip(x, y, z)])


# ── 북악산: 뾰족한 삼각 주봉, 어깨 봉우리, 화강암이 드러난 가파른 윗부분 ─────────────
PEAK = (-10.5, -14.8, 8.40)        # seat()가 더하는 .05를 합쳐 8.45
X, Z = grid(-19.4, -2.6, -22.4, -7.9)
warp = fractal(X, Z, .33, 3, 4.2) * .55
dx, dz = X - PEAK[0], Z - PEAK[1]


def cone(cx, cz, h, rx, rz, round_, foot):
    d = np.hypot((X - cx + warp * .8) / rx, (Z - cz + warp * .6) / rz) if h < 8 else np.hypot(dx / rx, dz / rz) * (1 + warp * .18)
    return h * np.clip(1 - d ** round_, 0, None) ** foot


main = cone(*PEAK[:2], PEAK[2], 7.5, 6.5, 1.12, 1.45)
shoulder = cone(-14.7, -16, 5.4, 4.7, 5.2, 1.3, 1.45)
east = cone(-7.4, -16.2, 3.9, 4.4, 4.8, 1.3, 1.45)
H = np.maximum(np.maximum(main, shoulder), east) + .22 * np.minimum(np.minimum(main, shoulder), 1.5)
H += fractal(X, Z, .8, 4, 1.7) * .42 * smooth(H, .1, 2.5) * smooth(np.hypot(dx, dz), .3, 1.6)
H = erode(np.maximum(H, 0), 14, .045)
crag = ridged(X, Z, .85, 4, 3.3)
top = smooth(H, 3.4, 6.4)
H += (crag - .55) * .85 * top * smooth(np.hypot(dx, dz), .15, .9)
slab = smooth(fractal(X, Z, .55, 3, 7.7), .02, .3)          # 산허리에 드러난 바위
H += (ridged(X, Z, 1.6, 3, 8.8) - .5) * .32 * slab * smooth(H, 1.4, 2.8) * (1 - top)
H += ridged(X, Z, 3.6, 2, 5.5) * .07 * smooth(H, .3, 1.2) * (1 - top)   # 숲의 잔굴곡
summit = np.exp(-(np.hypot(dx, dz) / .7) ** 2)
H = H * (1 - summit) + (PEAK[2] - np.hypot(dx, dz) ** 1.6 * .8) * summit
H = np.minimum(H, PEAK[2])
edge = np.hypot((X + 10.9) / 7.9, (Z + 14.9) / 6.75) * (1 + warp * .06)
bugak = seat(H, edge)


def paint_bugak(x, y, z, steep, ao, fine):
    a, b = noise_at(x, y, z, .9), noise_at(x, y, z, 3.2)
    green = mix(np.tile(C('#3f5f45'), (len(x), 1)), C('#6b8a60'), smooth(a + b * .5 + ao * .5, -.1, .9))
    rock = mix(np.tile(C('#a8a398'), (len(x), 1)), C('#d2cdc0'), smooth(b, -.3, .4))
    rock = mix(rock, C('#77736b'), smooth(noise_at(x, y * .25, z, 3.6), .12, .5) * .7)
    bare = smooth(steep * 1.35 + (y - 4.6) * .17 + a * .42, .62, .95) * smooth(y, 1.2, 2.6)
    color = mix(green, rock, bare)
    return ground(color, y, a)


# ── 한라산: 넓은 방패형 산체, 절벽으로 둘러싸인 분화구와 백록담, 기슭의 오름 ───────────
TOP = (10.5, -14.8)
X2, Z2 = grid(2.6, 18.9, -22.4, -7.9)
LAKE = 6.70
warp2 = fractal(X2, Z2, .3, 3, 9.4)
hx, hz = X2 - TOP[0], Z2 - TOP[1]
ang = np.arctan2(hz, hx)
d = np.hypot(hx / 7.3, hz / 6.3) * (1 + warp2 * .10)
body = np.interp(d, [0, .22, .29, .37, .48, .62, .76, .89, 1, 1.2], [7.75, 7.55, 6.8, 5.95, 4.85, 3.4, 1.95, .75, 0, 0])
for _ in range(5):
    body[1:-1, 1:-1] = (body[1:-1, 1:-1] * 2 + body[:-2, 1:-1] + body[2:, 1:-1] + body[1:-1, :-2] + body[1:-1, 2:]) / 6


def oreum(cx, cz, h, r, bowl):
    """작은 분화구가 있는 기생화산."""
    q = np.hypot(X2 - cx, (Z2 - cz) * 1.1) / r * (1 + warp2 * .12)
    return h * np.clip(1 - q, 0, 1) ** 1.0 * (1 + .25 * q) - bowl * np.exp(-(q / .17) ** 2)


body += fractal(X2, Z2, .7, 4, 2.9) * .32 * smooth(body, .2, 2)
body = erode(np.maximum(body, 0), 10, .03)
oreums = [(14.6, -13.7, 3.3, 2.9, .42), (6.2, -12.0, 1.55, 1.7, .26), (9.3, -9.9, .95, 1.25, .17), (12.7, -10.3, 1.15, 1.35, .2), (5.6, -16.2, 1.7, 1.9, .2)]
for spec in oreums:
    add = oreum(*spec)
    body = np.where(add > 0, np.maximum(body, body * .55 + add), body)
wall = smooth(body, 4.6, 6.3)
body += (ridged(X2, Z2, 1.15, 4, 6.1) - .5) * .75 * wall
body += (ridged(X2 * 1.0, Z2, 2.2, 3, 2.2) - .5) * .22 * smooth(body, 2.4, 4) * (1 - wall)
body += ridged(X2, Z2, 3.4, 2, 5.5) * .06 * smooth(body, .3, 1.2) * (1 - wall)
# 분화구: 뒤쪽 벽이 높고 앞쪽이 낮아 정면에서도 물이 보인다
c = np.hypot(hx / 1.62, hz / 1.42) * (1 + .07 * np.sin(ang * 3 + 1) + .05 * np.sin(ang * 7))
rim = 7.12 + .34 * np.sin(-ang) + .10 * np.sin(ang * 5 + .7) + (ridged(X2, Z2, 1.9, 3, 4.4) - .5) * .36
bowl = LAKE - .28 + (rim - LAKE + .28) * smooth(c, .38, 1.0) ** 1.25
body = np.where(c < 1, bowl, np.minimum(body, rim + .1) * smooth(c, 1, 1.22) + rim * (1 - smooth(c, 1, 1.22)))
body = np.minimum(body, 7.6)              # 청룡 비행길이 아는 높이를 넘지 않는다
edge2 = np.hypot((X2 - 10.75) / 7.75, (Z2 + 14.9) / 6.75) * (1 + warp2 * .05)
halla = seat(body, edge2)


def paint_halla(x, y, z, steep, ao, fine):
    a, b = noise_at(x, y, z, .8), noise_at(x, y, z, 3)
    green = mix(np.tile(C('#48694b'), (len(x), 1)), C('#78966a'), smooth(a + b * .5 + ao * .4, -.1, .9))
    meadow = mix(np.tile(C('#8b9a6c'), (len(x), 1)), C('#a7a583'), smooth(b, -.3, .4))      # 정상부 초원
    color = mix(green, meadow, smooth(y + a * .9, 3.3, 5.0))
    rock = mix(np.tile(C('#6f6a63'), (len(x), 1)), C('#98928a'), smooth(b, -.3, .4))       # 어두운 현무암·조면암
    c = np.hypot((x - TOP[0]) / 1.62, (z - TOP[1]) / 1.42)
    color = mix(color, rock, smooth(steep * 1.3 + (y - 5.6) * .16 + a * .3, .66, .98) * smooth(y, 3.4, 4.8))
    snow = smooth(y + a * .5 - steep * 1.1, 6.35, 6.95) * smooth(c, .72, .95)
    color = mix(color, C('#f1f5f6'), snow * .92)
    shore = smooth(c, .3, .55) * (1 - smooth(y, LAKE + .03, LAKE + .22)) * (c < 1)
    color = mix(color, C('#b7a78a'), shore * .8)
    return ground(color, y, a)


build('bugak', X, Z, bugak, paint_bugak)
build('halla', X2, Z2, halla, paint_halla)


def flat(name, verts, faces, hexa, rough):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    s = mat.node_tree.nodes['Principled BSDF']
    s.inputs['Base Color'].default_value = linear(hexa)
    s.inputs['Roughness'].default_value = rough
    mesh.materials.append(mat)
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)


# 백록담
ring = [(TOP[0] + 1.25 * math.cos(t), LAKE, TOP[1] - 1.1 * math.sin(t)) for t in np.linspace(0, math.tau, 33)[:-1]]
flat('lake', [(TOP[0], LAKE, TOP[1])] + ring, [(0, 1 + i, 1 + (i + 1) % 32) for i in range(32)], '#4f8fa6', .14)

# 북악산 폭포: 골짜기에서 물이 모이는 길을 따라 흐른다
height = lambda x, z: float(bugak[int(round((z - Z[0, 0]) / STEP)), int(round((x - X[0, 0]) / STEP))])
best = None
for sx in np.arange(-10.6, -7.9, .1):
    for sz in np.arange(-13.9, -12.7, .1):
        if not 3.6 < height(sx, sz) < 5.2:
            continue
        x, z, line = sx, sz, [(sx, height(sx, sz), sz)]
        while len(line) < 60:
            q = min(((x + a * STEP, z + b * STEP) for a in (-1, 0, 1) for b in (-1, 0, 1)), key=lambda p: height(*p))
            if height(*q) >= line[-1][1] - .005 or height(*q) < .55:
                break
            x, z = q
            line.append((x, height(x, z), z))
        if best is None or line[0][1] - line[-1][1] > best[0][1] - best[-1][1]:
            best = line
P = np.array(best)
for _ in range(3):
    P[1:-1] = (P[:-2] + P[1:-1] * 2 + P[2:]) / 4
print('fall', P[0].round(2), P[-1].round(2), len(P))
v, f = [], []
for i, p in enumerate(P):
    t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
    s = np.array([-t[2], 0, t[0]]); s /= np.linalg.norm(s) or 1
    w = .075 + .09 * i / len(P)
    v += [tuple(p - s * w + (0, .09, .06)), tuple(p + (0, .13, .07)), tuple(p + s * w + (0, .09, .06))]
    if i:
        k = 3 * i
        f += [(k - 3, k - 2, k + 1, k), (k - 2, k - 1, k + 2, k + 1)]
flat('fall', v, f, '#dff0f3', .25)

out = os.path.join(ROOT, 'assets/models/mountains.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_animations=False)
print(os.path.getsize(out))
