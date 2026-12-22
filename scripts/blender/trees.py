"""나무 세 종류(소나무, 느티나무, 전나무)와 건물 앞 산울타리.

나무는 원점에 서고 반지름 .44, 높이 1.6 안에 든다(index.html의 kaijuTrees가 이 크기로 불길을 붙인다).
산울타리는 길이 3으로 만들고 화면에서 늘이거나 줄인다. 좌표는 x 오른쪽, y 위, z 정면.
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

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new('World')
mat = bpy.data.materials.new('leaf')
mat.use_nodes = True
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


def foliage(blobs, voxel, tris, rough, scale, seed, boxes=()):
    """덩어리들을 하나로 녹여 붙이고 잎 뭉치처럼 울퉁불퉁하게 만든 뒤 가볍게 줄인다."""
    made = []
    for x, y, z, rx, ry, rz in blobs:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, location=B((x, y, z)))
        bpy.context.object.scale = (rx, rz, ry)
        made.append(bpy.context.object)
    for x, y, z, w, h, d in boxes:
        bpy.ops.mesh.primitive_cube_add(size=1, location=B((x, y, z)))
        bpy.context.object.scale = (w, d, h)
        made.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:
        o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mod = o.modifiers.new('melt', 'REMESH')
    mod.mode, mod.voxel_size = 'VOXEL', voxel
    bpy.ops.object.modifier_apply(modifier='melt')
    normals = [v.normal.copy() for v in o.data.vertices]
    for v, n in zip(o.data.vertices, normals):
        p = v.co * scale + Vector((seed, seed * 1.7, 0))
        bump = 1 - 2 * min(1, noise.voronoi(p)[0][0] * 1.25)
        v.co += n * rough * (bump + .5 * noise.noise(p * .5))
    mod = o.modifiers.new('light', 'DECIMATE')
    mod.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.ops.object.modifier_apply(modifier='light')
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


def finish(name, wood, leaves, bark, dark, light, distance):
    """나무 하나를 한 덩어리로 합치고 색과 그늘을 꼭짓점에 담는다."""
    count = 0
    for o in wood:
        count += len(o.data.vertices)
    bpy.ops.object.select_all(action='DESELECT')
    for o in wood + leaves:
        o.select_set(True)
        o.data.materials.clear()
    first = (wood + leaves)[0]
    bpy.context.view_layer.objects.active = first
    bpy.ops.object.join()
    first.name = first.data.name = name
    mesh = first.data
    mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index', [0] * len(mesh.polygons))
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    v = np.empty(len(mesh.vertices) * 3, 'f'); mesh.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    n = np.empty(len(v) * 3, 'f'); mesh.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
    layer = mesh.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = layer
    for o in scene.objects:
        o.hide_render = o is not first
    scene.world.light_settings.distance = distance
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    ao = np.empty(len(v) * 4, 'f'); layer.data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]
    C = lambda h: np.array(linear(h)[:3])
    mottled = np.array([noise.noise(Vector(p) * 7) for p in v.tolist()])
    lift = np.clip(.42 + .42 * n[:, 2] + .5 * mottled, 0, 1)[:, None]
    green = C(dark) + (C(light) - C(dark)) * lift
    trunk = np.array([C(bark) * (1 + .5 * noise.noise(Vector((p[0] * 30, p[1] * 30, p[2] * 5)))) for p in v.tolist()])
    is_wood = (np.arange(len(v)) < count)[:, None]
    color = np.where(is_wood, trunk, green) * (.34 + .66 * ao)[:, None]
    mesh.color_attributes.remove(layer)
    layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([np.clip(color, 0, 1), np.ones((len(v), 1))], 1).astype('f').ravel())
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = 0
    print(name, 'tris', sum(len(p.vertices) - 2 for p in mesh.polygons), 'size', v.min(0).round(2), v.max(0).round(2))


# 소나무: 굽은 붉은 줄기 위에 납작한 솔잎 구름이 층층이 얹힌다
wood = [limb([(0, -.05, 0), (.03, .2, .01), (-.03, .45, .02), (.05, .75, 0), (.02, 1.05, -.02), (.05, 1.32, 0)], [.075, .056, .05, .042, .032, .015]),
        limb([(-.02, .52, .02), (-.13, .66, .06), (-.24, .74, .09)], [.028, .02, .01], 5),
        limb([(.05, .72, 0), (.16, .84, -.05), (.25, .92, -.08)], [.026, .018, .01], 5),
        limb([(.03, .62, .01), (.08, .74, .12), (.1, .8, .22)], [.022, .016, .01], 5)]
leaves = [foliage([(-.23, .80, .08, .185, .075, .17)], .022, 78, .035, 9, 1),
          foliage([(.23, .98, -.08, .19, .08, .18), (.10, .88, .21, .16, .07, .14)], .022, 120, .035, 9, 2),
          foliage([(-.09, 1.13, -.06, .21, .085, .2), (.05, 1.17, .08, .19, .08, .17)], .022, 110, .035, 9, 3),
          foliage([(.05, 1.40, 0, .17, .10, .16)], .022, 78, .035, 9, 4)]
finish('pine', wood, leaves, '#a0644a', '#36594a', '#6b8f66', .3)

# 느티나무: 갈라진 가지 위의 둥글고 넓은 수관
wood = [limb([(0, -.05, 0), (.01, .22, 0), (0, .5, 0), (.02, .8, 0)], [.075, .052, .046, .03]),
        limb([(0, .4, 0), (-.13, .62, .05), (-.2, .8, .06)], [.034, .024, .014], 5),
        limb([(0, .42, 0), (.14, .64, -.04), (.2, .82, -.05)], [.034, .024, .014], 5)]
random.seed(5)
blobs = [(0, 1.05, 0, .31, .36, .31)]
for i in range(8):
    a = i / 8 * math.tau
    blobs.append((.235 * math.cos(a), .88 + .06 * (i % 2) + .03 * random.random(), .235 * math.sin(a), .165, .17, .165))
for i in range(5):
    a = i / 5 * math.tau + .4
    blobs.append((.17 * math.cos(a), 1.20, .17 * math.sin(a), .15, .155, .15))
finish('zelkova', wood, [foliage(blobs, .03, 400, .045, 7, 8)], '#7d6650', '#446a48', '#8aa86e', .3)

# 전나무: 처진 가지 끝이 들쭉날쭉한 층층 원뿔
wood = [limb([(0, -.05, 0), (0, .3, 0), (0, .55, 0)], [.065, .05, .045])]
leaves = []
random.seed(3)
levels = [(.26, .40, .50), (.47, .35, .46), (.68, .29, .43), (.88, .225, .40), (1.07, .16, .36), (1.24, .095, .34)]
for j, (y, r, h) in enumerate(levels):
    n = 9 if j < 3 else 7
    turn = random.random()
    v = [(0, y + h, 0)]
    for k in range(2 * n):
        a = (k / 2 + turn) / n * math.tau
        out = r * ((1 + .1 * random.random()) if k % 2 == 0 else .70)
        v.append((out * math.cos(a), y + (-.035 + .03 * random.random() if k % 2 == 0 else .045), out * math.sin(a)))
    v.append((0, y + .09, 0))
    m = 2 * n
    f = [(0, 1 + (k + 1) % m, 1 + k) for k in range(m)] + [(m + 1, 1 + k, 1 + (k + 1) % m) for k in range(m)]
    leaves.append(obj('tier', v, f, False))
finish('fir', wood, leaves, '#7b5c45', '#30543f', '#668c69', .3)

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


leafy_hedge()

out = os.path.join(ROOT, 'assets/models/trees.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_animations=False,
                          export_meshopt_compression_enable=True)
print(os.path.getsize(out))
