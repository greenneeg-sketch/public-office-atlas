"""한강 괴수. 한 덩어리 피부를 빚어 index.html의 관절(head, armL, legL, tail0 …)에 묶는다.

실행: Blender --background --python scripts/blender/kaiju.py
좌표는 index.html의 kaiju 그룹과 같다(x 오른쪽, y 위, z 정면, 발바닥 -.05).
관절 위치(BONES)는 index.html과 똑같아야 한다. 입 안은 불이 나오는 (0, 3.81, 1.37)에 맞췄다.
"""
import math
import os
import sys
import bpy
import numpy as np
import openvdb
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import ROOT, linear

VOXEL = .034
SKIN_TRIS = 44000
BONES = {'body': (0, 0, 0), 'head': (0, 4.35, .3),
         'armL': (-1.15, 3.15, .35), 'armR': (1.15, 3.15, .35),
         'legL': (-.72, 1.5, 0), 'legR': (.72, 1.5, 0),
         **{'tail%d' % i: (0, 1.6 - i * .17, -1.05 - i * .88) for i in range(6)}}
NAMES = list(BONES)
V3 = lambda *a: np.array(a, 'f')


def smooth(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---- 살덩이: 타원체와 굵기가 변하는 막대를 부드럽게 이어 붙인다
def ellipsoid(p, c, r, tilt=0):
    q = p - V3(*c)
    if tilt:
        s, k = math.sin(tilt), math.cos(tilt)
        q = np.stack([q[..., 0], q[..., 1] * k + q[..., 2] * s, -q[..., 1] * s + q[..., 2] * k], -1)
    r = V3(*r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-5)


def limb(p, a, b, ra, rb):
    a, b = V3(*a), V3(*b)
    d = b - a
    h = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * d, axis=-1) - (ra + (rb - ra) * h)


FLESH = []   # (관절, 함수, 인자, 이어 붙는 부드러움)


def flesh(bone, fn, *args, k=.22, mirror=False):
    FLESH.append((bone, fn, args, k))
    if mirror:
        flip = lambda v: (-v[0], *v[1:])
        other = (flip(args[0]), args[1], *args[2:]) if fn is ellipsoid else (flip(args[0]), flip(args[1]), *args[2:])
        FLESH.append((bone.replace('R', 'L'), fn, other, k))


flesh('body', ellipsoid, (0, 1.72, -.12), (.98, .92, .92))
flesh('body', ellipsoid, (0, 2.3, .12), (1.06, 1.02, 1.0))
flesh('body', ellipsoid, (0, 3.02, .1), (1.0, .8, .84))
flesh('body', limb, (-.78, 3.28, .08), (.78, 3.28, .08), .5, .5)
flesh('body', limb, (0, 3.35, -.08), (0, 4.2, .12), .8, .6)
flesh('body', ellipsoid, (.42, 3.02, .62), (.5, .42, .34), k=.12, mirror=True)      # 가슴 근육
flesh('head', ellipsoid, (0, 4.55, .18), (.68, .5, .7))
flesh('head', ellipsoid, (0, 4.27, .88), (.56, .29, .66), .12, k=.16)                # 주둥이
flesh('head', ellipsoid, (0, 4.4, 1.3), (.34, .17, .24), k=.12)
flesh('head', limb, (.17, 4.62, 1.08), (.66, 4.87, .5), .12, .18, k=.06, mirror=True)   # 눈두덩
flesh('head', ellipsoid, (.52, 4.12, .3), (.26, .4, .42), k=.14, mirror=True)        # 턱 근육
flesh('head', ellipsoid, (0, 3.68, .76), (.48, .17, .68), .2, k=.1)                  # 아래턱
flesh('head', limb, (.3, 4.02, .92), (.42, 3.98, .55), .09, .1, k=.06, mirror=True)
flesh('armR', ellipsoid, (1.14, 3.16, .16), (.46, .5, .46), mirror=True)
flesh('armR', limb, (1.22, 3.05, .12), (1.52, 2.5, .02), .37, .27, k=.14, mirror=True)
flesh('armR', limb, (1.52, 2.5, .02), (1.2, 2.14, .46), .29, .2, k=.1, mirror=True)
flesh('armR', ellipsoid, (1.16, 2.1, .5), (.25, .22, .27), k=.08, mirror=True)
FINGERS = [((1.32, 2.2, .62), (1.24, 2.2, .86)), ((1.3, 2.07, .64), (1.2, 2.06, .9)), ((1.26, 1.94, .6), (1.15, 1.92, .84)),
           ((.99, 2.16, .58), (1.0, 2.13, .8))]
for a, b in FINGERS:
    flesh('armR', limb, a, b, .1, .075, k=.05, mirror=True)
flesh('legR', ellipsoid, (.8, 1.18, .08), (.58, .8, .74), mirror=True)
flesh('legR', limb, (.86, .9, .02), (.88, .26, -.1), .47, .36, k=.16, mirror=True)
flesh('legR', ellipsoid, (.88, .1, .28), (.47, .27, .68), k=.14, mirror=True)
TOES = [((.6, .08, .66), (.5, .05, 1.04)), ((.88, .1, .72), (.88, .06, 1.18)), ((1.16, .08, .64), (1.27, .05, 1.0))]
for a, b in TOES:
    flesh('legR', limb, a, b, .19, .14, k=.06, mirror=True)
TAIL = [(0, 1.62, -.55, .84), (0, 1.36, -1.25, .64), (0, 1.12, -2.05, .5), (0, .9, -2.95, .38), (0, .74, -3.85, .28),
        (0, .66, -4.75, .19), (0, .68, -5.6, .11), (0, .8, -6.3, .045)]
for a, b in zip(TAIL, TAIL[1:]):
    flesh('tail', limb, a[:3], b[:3], a[3], b[3], k=.1)


def cavity(p):          # 벌린 입 안
    return ellipsoid(p, (0, 3.93, 1.0), (.44, .15, .74), .16)


def eyes(p):
    return np.minimum(*(ellipsoid(p, (s * .43, 4.58, .8), (.19, .15, .17)) for s in (-1, 1)))


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def field(p):
    d = None
    for _, fn, args, k in FLESH:
        e = fn(p, *args)
        d = e if d is None else smin(d, e, k)
    d = -smin(-d, cavity(p), .06)
    d = -smin(-d, eyes(p), .05)
    for s in (-1, 1):
        d = -smin(-d, ellipsoid(p, (s * .16, 4.48, 1.5), (.075, .055, .12)), .04)
    return np.maximum(d, -.05 - p[..., 1])


lo, hi = V3(-2.1, -.3, -6.6), V3(2.1, 5.4, 1.9)
size = np.ceil((hi - lo) / VOXEL).astype(int)
axes = [lo[i] + np.arange(size[i]) * VOXEL for i in range(3)]
grid_values = np.empty(size, 'f')
for i in range(0, size[2], 16):
    grid_values[:, :, i:i + 16] = field(np.stack(np.meshgrid(axes[0], axes[1], axes[2][i:i + 16], indexing='ij'), -1).astype('f'))
band = VOXEL * 3
grid = openvdb.FloatGrid(band)
grid.copyFromArray(np.clip(grid_values, -band, band))
points, quads = grid.convertToQuads()
v = points * VOXEL + lo
to_blender = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
from_blender = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def link(name, verts, faces, smoothed=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(np.asarray(verts, 'f')).tolist(), [], [list(map(int, f)) for f in faces])
    mesh.validate()
    bpy.ops.object.select_all(action='DESELECT')
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.polygons.foreach_set('use_smooth', [smoothed] * len(mesh.polygons))
    return obj


def read(mesh, what):
    a = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get(what, a)
    return from_blender(a.reshape(-1, 3))


# ---- 비늘과 배 주름을 새긴다
def belly_mask(p, n):
    front = smooth(n[:, 2], .15, .6) * (1 - smooth(np.abs(p[:, 0]), .46, .72))
    chest = front * smooth(p[:, 1], .75, 1.1) * (1 - smooth(p[:, 1], 3.55, 3.9))
    under = smooth(-n[:, 1], .3, .8) * smooth(-p[:, 2], .9, 1.5)
    throat = smooth(-n[:, 1], .1, .7) * smooth(p[:, 1], 3.3, 3.6) * (1 - smooth(p[:, 1], 3.75, 3.9))
    return np.maximum(np.maximum(chest, under), throat)


def scales(p):
    """비늘 한 장의 높이 0~1. 꼬리·머리·발은 잘게, 등은 크게."""
    out = np.empty(len(p), 'f')
    for i, (x, y, z) in enumerate(p.tolist()):
        s = .2 if z > -1.5 and .8 < y < 3.9 else .14
        d = noise.voronoi(Vector((x / s, y / s * .85, z / s)))[0]
        out[i] = d[1] - d[0]
    return smooth(out, .02, .38)


def quiet(p):          # 입·눈·손끝은 비늘을 새기지 않는다
    near = np.minimum(np.minimum(cavity(p), eyes(p)), np.linalg.norm(np.abs(p) - V3(.16, 4.48, 1.5), axis=1) - .05)
    return smooth(near, .02, .1)


skin = link('skin', v, quads)
mesh = skin.data
n = read(mesh, 'normal')
p = read(mesh, 'co')
belly = belly_mask(p, n)
along = np.where(p[:, 2] < -1, p[:, 2], p[:, 1])
plate = np.abs(np.sin(along * math.pi / .27)) ** .45
wrinkle = np.array([noise.fractal(Vector((x * 1.7, y * 3.2, z * 1.7)), 1, 2, 3) for x, y, z in p.tolist()])
face = smooth(p[:, 1], 3.9, 4.2) * smooth(p[:, 2], -.1, .5)      # 얼굴 비늘은 얕게
lift = (scales(p) * .036 - .014) * (1 - belly) * (1 - face * .62) + (plate * .055 - .035) * belly + wrinkle * .014
lift *= quiet(p) * smooth(p[:, 1], -.02, .1)
mesh.vertices.foreach_set('co', to_blender(p + n * lift[:, None]).astype('f').ravel())
mesh.update()
mod = skin.modifiers.new('small', 'DECIMATE')
mod.ratio = min(1, SKIN_TRIS / sum(len(q.vertices) - 2 for q in mesh.polygons))
bpy.context.view_layer.objects.active = skin
bpy.ops.object.modifier_apply(modifier='small')

# ---- 뿔·이빨·발톱·지느러미
hard = {'bone': ([], [], []), 'fin': ([], [], []), 'eye': ([], [], []), 'pupil': ([], [], [])}


def attach(kind, bone, verts, faces):
    V, F, B = hard[kind]
    F.extend([[len(V) + i for i in f] for f in faces])
    V.extend(verts)
    B.extend([bone] * len(verts))


def spike(kind, bone, path, radius, n=8, flat=1):
    """점들을 지나며 끝으로 갈수록 가늘어지는 뿔."""
    path = [np.array(q, float) for q in path]
    verts, m = [], len(path)
    for i, c in enumerate(path[:-1]):
        t = path[min(i + 1, m - 1)] - path[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        side = np.cross(t, (0, 1, 0) if abs(t[1]) < .9 else (0, 0, 1))
        side /= np.linalg.norm(side)
        up = np.cross(side, t)
        r = radius * (1 - i / (m - 1)) ** .75
        verts += [tuple(c + r * (math.cos(a) * side * flat + math.sin(a) * up)) for a in np.arange(n) / n * math.tau]
    verts.append(tuple(path[-1]))
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 2) for j in range(n)]
    faces += [((m - 2) * n + j, (m - 2) * n + (j + 1) % n, len(verts) - 1) for j in range(n)] + [tuple(range(n))[::-1]]
    attach(kind, bone, verts, faces)


def bend(a, b, c, m=9):
    a, b, c = map(np.array, (a, b, c))
    return [(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for t in np.linspace(0, 1, m)]


def ball(kind, bone, c, r, rings=10, n=16):
    verts = [(c[0] + r[0] * math.sin(a) * math.cos(b), c[1] + r[1] * math.cos(a), c[2] + r[2] * math.sin(a) * math.sin(b))
             for a in np.linspace(.001, math.pi - .001, rings) for b in np.arange(n) / n * math.tau]
    attach(kind, bone, verts, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
                               for i in range(rings - 1) for j in range(n)])


def fan(bone, root, spines, thick=.045):
    """가시 사이에 막이 걸린 지느러미. root와 spines는 같은 수의 점이다."""
    root, spines = [np.array(q, float) for q in root], [np.array(q, float) for q in spines]
    rows, cols = 6, (len(root) - 1) * 4 + 1
    flat = np.cross(spines[len(spines) // 2] - root[0], root[-1] - root[0])
    flat /= np.linalg.norm(flat)
    front, back = [], []
    for j in range(cols):
        u = j / 4
        i = min(int(u), len(root) - 2)
        f = u - i
        a, b = root[i] * (1 - f) + root[i + 1] * f, spines[i] * (1 - f) + spines[i + 1] * f
        b = b + (a - b) * .3 * math.sin(f * math.pi)            # 가시 사이는 움푹
        for r in np.linspace(0, 1, rows):
            q = a + (b - a) * r
            w = thick * (1 - r) ** .7 * (1.0 if f == 0 else .45) + .004
            front.append(tuple(q + flat * w)); back.append(tuple(q - flat * w))
    m = len(front)
    faces = []
    for j in range(cols - 1):
        for i in range(rows - 1):
            a, b, c, d = j * rows + i, j * rows + i + 1, (j + 1) * rows + i + 1, (j + 1) * rows + i
            faces += [(a, b, c, d), (m + d, m + c, m + b, m + a)]
    rim = [i for i in range(rows)] + [j * rows + rows - 1 for j in range(1, cols)] + [(cols - 1) * rows + i for i in range(rows - 2, -1, -1)]
    faces += [(rim[i], m + rim[i], m + rim[i + 1], rim[i + 1]) for i in range(len(rim) - 1)]
    attach('fin', bone, front + back, faces)


for s in (-1, 1):
    side = 'L' if s < 0 else 'R'
    X = lambda x, y, z: (s * x, y, z)
    spike('bone', 'head', bend(X(.36, 4.86, .12), X(.72, 5.3, -.12), X(.5, 5.72, -.72)), .15, 10)       # 큰 뿔
    spike('bone', 'head', bend(X(.6, 4.7, .06), X(.9, 4.82, -.1), X(1.0, 5.04, -.4), 6), .09)            # 작은 뿔
    ball('eye', 'head', X(.42, 4.575, .8), (.15, .13, .14))
    ball('pupil', 'head', X(.435, 4.565, .925), (.028, .085, .03), 8, 10)
    for i in range(7):                                                                          # 윗니·아랫니
        a = .1 + i * .235
        x, z = .4 * math.sin(a), 1.0 + .56 * math.cos(a)
        big = 1.7 if i == 1 else 1
        spike('bone', 'head', [X(x, 4.2, z - .09), X(x, 4.08, z - .07), X(x, 4.06 - .02 * i - .07 * big, z - .06), X(x, 4.04 - .02 * i - .15 * big, z - .08)], .05, 7)
        x, z = .36 * math.sin(a + .1), .88 + .52 * math.cos(a + .1)
        big = 1.5 if i == 2 else 1
        y = 3.72 + .03 * i
        spike('bone', 'head', [X(x, y - .06, z), X(x, y + .07 * big, z + .02), X(x, y + .16 * big, z)], .042, 7)
    for a, b in FINGERS:
        a, b = np.array(a), np.array(b)
        d = (b - a) / np.linalg.norm(b - a)
        spike('bone', 'arm' + side, bend(X(*(b - d * .04)), X(*(b + d * .16)), X(*(b + d * .22 + (0, -.16, 0))), 5), .062, 7)
    for a, b in TOES:
        a, b = np.array(a), np.array(b)
        d = (b - a) / np.linalg.norm(b - a)
        spike('bone', 'leg' + side, bend(X(*(b - d * .02 + (0, .03, 0))), X(*(b + d * .22 + (0, .07, 0))), X(*(b + d * .36 + (0, -.08, 0))), 6), .12, 8)
    # 물고기 같은 볼 지느러미와 메기 수염
    fan('head', [X(.62, 4.5, .02), X(.68, 4.28, .0), X(.68, 4.06, .02), X(.62, 3.86, .08)],
        [X(1.12, 4.78, -.42), X(1.32, 4.4, -.42), X(1.24, 4.0, -.36), X(.98, 3.68, -.22)], .035)
    spike('bone', 'head', bend(X(.3, 3.6, 1.2), X(.5, 3.42, 1.55), X(.62, 3.12, 1.5), 7), .034, 6)
    fan('arm' + side, [X(1.56, 2.78, -.12), X(1.62, 2.58, -.18), X(1.6, 2.4, -.12)],
        [X(1.74, 2.96, -.5), X(1.84, 2.66, -.56), X(1.76, 2.36, -.42)], .03)

# 등지느러미: 목에서 꼬리 끝까지 살갗 위에 뿌리를 박는다
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get())


def back_at(origin, direction):
    hit = tree.ray_cast(Vector(to_blender(np.array([origin], 'f'))[0]), Vector(to_blender(np.array([direction], 'f'))[0]))[0]
    return from_blender(np.array([hit[:]]))[0]


BACK = [(4.5, .34, .4), (4.02, .6, .5), (3.42, .92, .6), (2.76, 1.12, .62), (2.12, 1.0, .56)]
for y, tall, wide in BACK:
    roots = [back_at((0, y + wide * k, -4), (0, 0, 1)) + (0, 0, .1) for k in (.45, .15, -.15, -.45)]
    fan('head' if y > 4.3 else 'body', roots,
        [r + np.array((0, tall * u, -tall * w)) for r, u, w in zip(roots, (.62, .5, .22, -.04), (.6, 1.0, .82, .42))], .07)
for i, (z, tall) in enumerate([(-1.42, .84), (-2.12, .7), (-2.86, .56), (-3.62, .44), (-4.4, .33), (-5.15, .24)]):
    wide = .3 + tall * .32
    roots = [back_at((0, 5, z + wide * k), (0, -1, 0)) - (0, .06, 0) for k in (.5, .16, -.16, -.5)]
    fan('tail%d' % i, roots, [r + np.array((0, tall * u, -tall * w)) for r, u, w in zip(roots, (.55, 1.0, .85, .4), (.1, .45, .7, .72))], .05)
tip = np.array(TAIL[-1][:3])
fan('tail5', [tip + (0, .1, .5), tip + (0, .05, .2), tip + (0, -.02, .05), tip + (0, -.08, .3)],
    [tip + (0, .62, -.1), tip + (0, .4, -.6), tip + (0, -.05, -.62), tip + (0, -.32, -.12)], .03)

# ---- 관절에 묶는다
def tail_weights(z):
    at = np.array([BONES['tail%d' % i][2] for i in range(6)])
    w = np.zeros((len(z), 6))
    u = np.clip((at[0] - z) / .88, 0, 5)
    i = np.minimum(u.astype(int), 4)
    w[np.arange(len(z)), i] = 1 - (u - i)
    w[np.arange(len(z)), i + 1] = u - i
    return w


def skin_weights(p):
    near = {}
    for bone, fn, args, _ in FLESH:
        d = fn(p, *args)
        near[bone] = np.minimum(near.get(bone, d), d)
    names = list(near)
    d = np.stack([near[b] for b in names], 1)
    w = np.exp(-(d - d.min(1, keepdims=True)) / .1)
    out = np.zeros((len(p), len(NAMES)))
    for i, b in enumerate(names):
        if b == 'tail':
            out[:, NAMES.index('tail0'):] += w[:, i:i + 1] * tail_weights(p[:, 2])
        else:
            out[:, NAMES.index(b)] += w[:, i]
    keep = np.argsort(out, 1)[:, -4:]
    top = np.zeros_like(out)
    np.put_along_axis(top, keep, np.take_along_axis(out, keep, 1), 1)
    top[top < .02] = 0
    return top / top.sum(1, keepdims=True)


arm = bpy.data.armatures.new('rig')
rig = bpy.data.objects.new('rig', arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (x, y, z) in BONES.items():      # 모두 위를 보게 해 기본 회전이 0이 되게 한다
    b = arm.edit_bones.new(name)
    b.head, b.tail, b.roll = (x, -z, y), (x, -z, y + .3), 0
    if name != 'body':
        b.parent = arm.edit_bones['body']
bpy.ops.object.mode_set(mode='OBJECT')


def bind(obj, weights):
    for i, name in enumerate(NAMES):
        group = obj.vertex_groups.new(name=name)
        for k in np.where(weights[:, i] > 0)[0]:
            group.add([int(k)], float(weights[k, i]), 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('rig', 'ARMATURE').object = rig


bind(skin, skin_weights(read(mesh, 'co')))
LOOK = {'skin': ('#ffffff', .72), 'bone': ('#e6d6ae', .45), 'fin': ('#3fb7c9', .42), 'eye': ('#ffb52e', .25), 'pupil': ('#120c08', .3)}
objects = [skin]
for kind, (V, F, B) in hard.items():
    obj = link(kind, V, F)
    w = np.zeros((len(B), len(NAMES)))
    w[np.arange(len(B)), [NAMES.index(b) for b in B]] = 1
    bind(obj, w)
    objects.append(obj)
for obj in objects:
    m = bpy.data.materials.new(obj.name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = linear(LOOK[obj.name][0])
    shader.inputs['Roughness'].default_value = LOOK[obj.name][1]
    obj.data.materials.append(m)

# ---- 그늘과 색
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 40
scene.world = bpy.data.worlds.new('World')
mesh = skin.data


def shade(obj, distance):
    layer = obj.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    obj.data.color_attributes.active_color = layer
    scene.world.light_settings.distance = distance
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(obj.data.vertices) * 4, 'f')
    layer.data.foreach_get('color', a)
    obj.data.color_attributes.remove(layer)
    return a.reshape(-1, 4)[:, 0]


def paint(obj, color):
    layer = obj.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([np.clip(color, 0, 1), np.ones((len(color), 1))], 1).astype('f').ravel())
    obj.data.color_attributes.active_color = layer
    obj.data.color_attributes.render_color_index = 0


C = lambda h: np.array(linear(h)[:3])
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[:, None]
p, n = read(mesh, 'co'), read(mesh, 'normal')
belly = belly_mask(p, n)
patch = np.array([noise.fractal(Vector((x * 1.1, y * 1.1, z * 1.1)), 1, 2, 4) for x, y, z in p.tolist()])
back = np.clip(smooth(-n[:, 2], -.1, .8) * (p[:, 2] > -1.2) + smooth(n[:, 1], .1, .8), 0, 1)
color = mix(np.tile(C('#4f7f74'), (len(p), 1)), C('#2c5257'), back * .8)
color = mix(color, C('#1f3d42'), smooth(patch, .05, .5) * .75)
color = mix(color, C('#7fae8c'), smooth(-patch, .15, .6) * .45)
color = mix(color, C('#cfc79c'), belly * .92)
color *= (.6 + .4 * np.maximum(scales(p), np.maximum(belly, 1 - quiet(p))))[:, None]
nostril = np.linalg.norm((np.abs(p) - V3(.16, 4.48, 1.5)) / (.075, .055, .12), axis=1)
color = mix(color, C('#0e1a1a'), (1 - smooth(nostril, .9, 1.35)) * .9)
color = mix(color, C('#3a4038'), (1 - smooth(p[:, 1], .0, .35)) * .3)
color = mix(color, C('#7d1f26'), 1 - smooth(cavity(p), .015, .05))
color *= (.42 + .58 * shade(skin, .9) * (.45 + .55 * shade(skin, .14)))[:, None]
paint(skin, color * 1.35)      # 밤에도 몸의 윤곽이 읽히게
fin = next(o for o in objects if o.name == 'fin')
q = read(fin.data, 'co')
reach = np.zeros(len(q))
reach[:] = np.tile(np.linspace(0, 1, 6), len(q) // 6)
paint(fin, mix(np.tile(C('#1d5660'), (len(q), 1)), C('#a8f4ee'), reach ** 1.3))

for obj in objects:
    mesh = obj.data
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
out = os.path.join(ROOT, 'assets/models/kaiju.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                          export_animations=False, export_skins=True, export_def_bones=False)
print({'tris': {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in objects}, 'bytes': os.path.getsize(out)})
