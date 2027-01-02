"""나무 세 종류(소나무, 느티나무, 전나무)와 건물 앞 산울타리.

나무는 원점에 서고 반지름 .44, 높이 1.6 안에 든다(index.html의 kaijuTrees가 이 크기로 불길을 붙인다).
산울타리는 길이 3으로 만들고 화면에서 늘이거나 줄인다. 좌표는 x 오른쪽, y 위, z 정면.
인자로 grove를 주면 같은 모양을 잎 수만 줄여 gov-trees.glb로 내보낸다(청사 섬에는 수백 그루를 심는다).
"""
import math
import os
import random
import sys
import bpy
import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import ROOT, linear

GROVE = sys.argv[-1] == 'grove'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new('World')
mat = bpy.data.materials.new('leaf')
mat.use_nodes = True
mat.use_backface_culling = False
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .92
B = lambda p: (p[0], -p[2], p[1])


def obj(name, verts, faces, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([B(p) for p in verts], [], faces)
    mesh.polygons.foreach_set('use_smooth', [smooth] * len(faces))
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    return o


def limb(points, radii, n=7):
    if GROVE:
        points, radii, n = [points[0], points[len(points) // 2], points[-1]], [radii[0], radii[len(radii) // 2], radii[-1]], 4
    v, f = [], []
    for i, p in enumerate(points):
        t = (Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
        s = t.cross(Vector((0, 0, 1))).normalized()
        u = s.cross(t)
        v += [tuple(Vector(p) + radii[i] * (math.cos(k / n * math.tau) * s + math.sin(k / n * math.tau) * u)) for k in range(n)]
    for i in range(len(points) - 1):
        f += [(n * i + (k + 1) % n, n * i + k, n * i + n + k, n * i + n + (k + 1) % n) for k in range(n)]
    f.append(tuple(n * (len(points) - 1) + k for k in reversed(range(n))))
    return obj('limb', v, f)


def leafy(name, wood, clumps, count, size, bark, greens, seed, needle=False, core='#2f4a32', hearts=None):
    """줄기와 가지 위에 잎(needle이면 솔잎 다발)을 한 장씩 붙인다. clumps는 잎 뭉치 타원체 (x, y, z, rx, ry, rz)."""
    rng = random.Random(seed)
    v, f, c = [], [], []
    for o in wood:
        base = len(v)
        v += [(p.co.x, p.co.z, -p.co.y) for p in o.data.vertices]
        f += [tuple(base + i for i in q.vertices) for q in o.data.polygons]
        c += [np.array(linear(bark)[:3]) * rng.uniform(.75, 1.15) for _ in o.data.polygons]
        bpy.data.objects.remove(o, do_unlink=True)
    wooden = len(f)
    low = min(y - ry for _, y, _, _, ry, _ in clumps)
    high = max(y + ry for _, y, _, _, ry, _ in clumps)
    for x, y, z, rx, ry, rz in hearts or clumps:             # 비쳐 보이지 않게 어두운 속을 채운다
        k = len(v)
        rings = [(0, -1), (1, -.1), (.62, .66), (0, 1)] if GROVE else [(0, -1), (.75, -.62), (1, 0), (.75, .62), (0, 1)]
        for r, h in rings:
            v += [(x + .74 * rx * r * math.cos(a), y + .70 * ry * h, z + .74 * rz * r * math.sin(a)) for a in np.arange(7) / 7 * math.tau]
        f += [(k + 7 * j + i, k + 7 * j + 7 + i, k + 7 * j + 7 + (i + 1) % 7, k + 7 * j + (i + 1) % 7) for j in range(len(rings) - 1) for i in range(7)]
        c += [np.array(linear(core)[:3])] * 7 * (len(rings) - 1)
    weight = [rx * rz + rx * ry + ry * rz for _, _, _, rx, ry, rz in clumps]
    for _ in range(count):
        x, y, z, rx, ry, rz = rng.choices(clumps, weight)[0]
        while True:
            n = Vector([rng.gauss(0, 1) for _ in range(3)]).normalized()
            p = Vector((x + rx * n.x, y + ry * n.y, z + rz * n.z))
            if all(sum(((p[i] - q[i]) / q[3 + i]) ** 2 for i in range(3)) > .72 for q in clumps if q != (x, y, z, rx, ry, rz)):
                break
        out = Vector((n.x / rx, n.y / ry, n.z / rz)).normalized()
        face = (out + Vector([rng.uniform(-.6, .6) for _ in range(3)]) + Vector((0, .35, 0))).normalized()
        u = face.cross(Vector([rng.uniform(-1, 1) for _ in range(3)])).normalized()
        w = face.cross(u)
        s, k = size * rng.uniform(.7, 1.3), len(v)
        wide = .30 if needle else .58
        if needle:                                            # 솔잎은 바깥으로 뻗는다
            u = (out + u * .8 + Vector((0, .3, 0))).normalized(); w = u.cross(face).normalized()
        v += [tuple(p - u * s), tuple(p - w * s * wide + out * s * .22), tuple(p + u * s), tuple(p + w * s * wide + out * s * .22)]
        f.append((k, k + 1, k + 2, k + 3))
        lift = .62 + .38 * (p.y - low) / (high - low) + .16 * out.y
        c.append(np.array(linear(rng.choice(greens))[:3]) * lift * rng.uniform(.82, 1.2))
    solid(name, v, f, c, wooden, clumps)


def solid(name, v, f, c, wooden, clumps):
    """면마다 한 색인 물체로 만들고, 잎과 속의 면이 뭉치 바깥을 보게 돌린다."""
    centers = np.array([q[:3] for q in clumps])
    turned = []
    for i, face in enumerate(f):
        if i >= wooden:
            p = np.array([v[k] for k in face]); mid = p.mean(0)
            near = centers[np.argmin(((centers - mid) ** 2).sum(1))]
            if np.cross(p[2] - p[0], p[3] - p[1]) @ (mid - near + (0, .02, 0)) < 0:
                face = tuple(reversed(face))
        turned.append(face)
    o = obj(name, v, turned, False)
    mesh = o.data
    mesh.materials.append(mat)
    layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    layer.data.foreach_set('color', np.array([[*np.clip(tone, 0, 1), 1] for face, tone in zip(turned, c) for _ in face], 'f').ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    p = np.array(v)
    print(name, 'tris', sum(len(q.vertices) - 2 for q in mesh.polygons), 'size', p.min(0).round(2), p.max(0).round(2))


# 소나무: 굽은 붉은 줄기 위에 납작한 솔잎 구름이 층층이 얹힌다
wood = [limb([(0, -.05, 0), (.03, .2, .01), (-.03, .45, .02), (.05, .75, 0), (.02, 1.05, -.02), (.05, 1.32, 0)], [.075, .056, .05, .042, .032, .015]),
        limb([(-.02, .52, .02), (-.13, .66, .06), (-.24, .74, .09)], [.028, .02, .01], 5),
        limb([(.05, .72, 0), (.16, .84, -.05), (.25, .92, -.08)], [.026, .018, .01], 5),
        limb([(.03, .62, .01), (.08, .74, .12), (.1, .8, .22)], [.022, .016, .01], 5)]
clumps = [(-.23, .80, .08, .17, .065, .155), (.22, .98, -.08, .175, .07, .165), (.10, .87, .21, .145, .06, .13),
          (-.09, 1.13, -.06, .19, .075, .18), (.06, 1.17, .08, .17, .07, .155), (.05, 1.38, 0, .16, .09, .15)]
leafy('pine', wood, clumps, 200 if GROVE else 1500, .098 if GROVE else .050, '#a0644a', ('#3f6b4b', '#4d7a52', '#5d8a5a', '#36594a'), 1, needle=True, core='#2b4634')

# 느티나무: 갈라진 가지 위의 둥글고 넓은 수관
wood = [limb([(0, -.05, 0), (.01, .22, 0), (0, .5, 0), (.02, .8, 0)], [.075, .052, .046, .03]),
        limb([(0, .4, 0), (-.13, .62, .05), (-.2, .8, .06)], [.034, .024, .014], 5),
        limb([(0, .42, 0), (.14, .64, -.04), (.2, .82, -.05)], [.034, .024, .014], 5)]
random.seed(5)
blobs = [(0, 1.05, 0, .28, .34, .28)]
for i in range(8):
    a = i / 8 * math.tau
    blobs.append((.235 * math.cos(a), .88 + .06 * (i % 2) + .03 * random.random(), .235 * math.sin(a), .15, .155, .15))
for i in range(5):
    a = i / 5 * math.tau + .4
    blobs.append((.17 * math.cos(a), 1.20, .17 * math.sin(a), .14, .145, .14))
leafy('zelkova', wood, blobs, 215 if GROVE else 1700, .098 if GROVE else .047, '#7d6650', ('#54804d', '#648f55', '#76a05f', '#486f45'), 8, hearts=[(0, 1.02, 0, .40, .36, .40)] if GROVE else None)

# 전나무: 처진 가지마다 솔잎이 촘촘한 층층 원뿔
rng = random.Random(3)
trunk = limb([(0, -.05, 0), (0, .3, 0), (0, .9, 0), (0, 1.5, 0)], [.06, .05, .03, .008])
v = [(p.co.x, p.co.z, -p.co.y) for p in trunk.data.vertices]
f = [tuple(q.vertices) for q in trunk.data.polygons]
c = [np.array(linear('#7b5c45')[:3])] * len(f)
bpy.data.objects.remove(trunk, do_unlink=True)
wooden = len(f)
k = len(v)                                                   # 어두운 속 원뿔
v += [(0, 1.45, 0)] + [(.27 * math.cos(a), .27, .27 * math.sin(a)) for a in np.arange(9) / 9 * math.tau]
f += [(k, k + 1 + (i + 1) % 9, k + 1 + i) for i in range(9)] + [tuple(k + 1 + i for i in range(9))]
c += [np.array(linear('#243f30')[:3])] * 10
y, layer_no = .24, 0
while y < 1.5:
    reach = .43 * (1 - (y - .24) / 1.36) ** .9
    n = max(4, round(reach * (19 if GROVE else 34)))
    for i in range(n):
        a = (i + .5 * (layer_no % 2) + rng.uniform(-.2, .2)) / n * math.tau
        d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
        r = reach * rng.uniform(.85, 1.08)
        tone = np.array(linear(rng.choice(('#35604a', '#417052', '#4d7e58', '#2f5642')))[:3]) * rng.uniform(.85, 1.15)
        for t0, t1, w0, w1 in (((.30, 1.0, .082, .012),) if GROVE else ((.30, .72, .052, .062), (.62, 1.0, .058, .004))):
            q = len(v)
            for t, w in ((t0, w0), (t1, w1)):
                drop = -.10 * reach / .43 * t * t * 1.3 + .05 * t
                centre = d * r * t + Vector((0, y + drop, 0))
                v += [tuple(centre - side * w - Vector((0, .018, 0))), tuple(centre), tuple(centre + side * w - Vector((0, .018, 0)))]
            f += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
            c += [tone * (.9 if GROVE else .62 if t0 < .5 else 1.12)] * 2
    y += (.058 + .018 * (1.5 - y)) * (1.9 if GROVE else 1)
    layer_no += 1
fixed = []
for i, face in enumerate(f):                                 # 가지는 모두 위를 본다
    p = np.array([v[k] for k in face])
    if i >= wooden + 10 and np.cross(p[2] - p[0], p[3] - p[1])[1] < 0:
        face = tuple(reversed(face))
    fixed.append(face)
solid('fir', v, fixed, c, len(fixed), [(0, .8, 0, 1, 1, 1)])

# 다듬은 산울타리: 어두운 속 위에 잎을 촘촘히 붙이고, 앞에는 낮은 철쭉을 심는다
def leafy_hedge():
    rng = random.Random(12)
    v, f, c = [], [], []

    def leaf(p, n, size, colors):
        n = (Vector(n) + Vector([rng.uniform(-.75, .75) for _ in range(3)])).normalized()
        u = n.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
        w = n.cross(u)
        p, k, s = Vector(p) + n * .012, len(v), size * rng.uniform(.75, 1.25)
        v.extend([tuple(p - u * s), tuple(p - w * s * .55 + n * s * .2), tuple(p + u * s), tuple(p + w * s * .55 + n * s * .2)])
        f.append((k, k + 1, k + 2, k + 3))
        tone = np.array(linear(rng.choice(colors))[:3]) * rng.uniform(.8, 1.2)
        c.append(tone)

    def solid(x, y, z, w, h, d, color):
        k = len(v)
        v.extend([(x + a * w / 2, y + b_ * h / 2, z + e * d / 2) for a in (-1, 1) for b_ in (-1, 1) for e in (-1, 1)])
        f.extend([tuple(k + i for i in q) for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4))])
        c.extend([np.array(linear(color)[:3])] * 6)

    W, H, D = 2.90, .52, .42
    solid(0, H / 2 - .02, 0, W - .05, H - .02, D - .05, '#2f4c30')
    green = ('#4c7747', '#5a874f', '#416a40', '#6b9959')
    wave = lambda x: .012 * math.sin(x * 9) + .010 * math.sin(x * 23 + 1)
    for _ in range(620):
        x = rng.uniform(-W / 2, W / 2)
        leaf((x, H + wave(x), rng.uniform(-D / 2, D / 2)), (0, 1.5, 0), .048, green)
    for sign, count in ((1, 640), (-1, 260)):
        for _ in range(count):
            leaf((rng.uniform(-W / 2, W / 2), rng.uniform(.02, H), sign * D / 2), (0, .5, sign), .048, green)
    for sign in (-1, 1):
        for _ in range(90):
            leaf((sign * W / 2, rng.uniform(.02, H), rng.uniform(-D / 2, D / 2)), (sign, .5, 0), .048, green)
    bloom = (('#d9437e', '#e25f95', '#c93470'), ('#f3e3e6', '#f7f0ea'), ('#e98bb0', '#e0709f'))
    for i in range(11):                                       # 철쭉 덤불
        x, r = -1.32 + i * .264, rng.uniform(.125, .155)
        colors = bloom[(i * 2) % 3 if i % 4 else 0]
        for j in range(96):
            a, b_ = rng.uniform(0, math.tau), math.asin(rng.uniform(.05, 1))
            n = (math.cos(a) * math.cos(b_), math.sin(b_), math.sin(a) * math.cos(b_))
            leaf((x + r * n[0] * 1.15, r * 1.25 * n[1], D / 2 + .07 + r * .85 * n[2]), n, .042 if j % 3 else .050, colors if j % 3 else green)
        solid(x, r * .38, D / 2 + .03, r * 1.0, r * .76, r * .8, '#47683b')
    o = obj('hedge', v, f, False)
    mesh = o.data
    mesh.materials.append(mat)
    p = np.array(v)
    layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    out = []
    for face, tone in zip(f, c):
        shade = .55 + .45 * min(1, max(0, p[list(face)][:, 1].mean() / .34))     # 밑동으로 갈수록 그늘
        out += [[*np.clip(tone * shade, 0, 1), 1]] * len(face)
    layer.data.foreach_set('color', np.array(out, 'f').ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    print('hedge tris', sum(len(q.vertices) - 2 for q in mesh.polygons))


if not GROVE:
    leafy_hedge()

out = os.path.join(ROOT, 'assets/models', 'gov-trees.glb' if GROVE else 'trees.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_animations=False,
                          export_meshopt_compression_enable=True)
print(os.path.getsize(out))
