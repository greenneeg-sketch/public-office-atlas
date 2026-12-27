"""캐릭터·탈것 공용 도구. 관절마다 조각을 모아 관절 이름의 노드로 내보낸다.

좌표는 index.html의 각 그룹과 같다(x 오른쪽, y 위, z 정면). 조각은 전체 좌표로 놓고,
내보낼 때 관절 위치를 원점으로 바꾼다.
"""
import math
import os
import bpy
import bmesh
import numpy as np
import openvdb
from mathutils import Euler, Matrix, Vector
from kit import ROOT, linear

V3 = lambda *a: np.array(a, 'f')
to_blender = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
from_blender = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
rgb = lambda h: np.array(linear(h)[:3]) if isinstance(h, str) else np.asarray(h)
JOINTS, LOOKS, objects = {}, {}, []


def begin(joints, looks):
    """joints: 이름→(x, y, z), looks: 이름→(거칠기, 금속성, 발광 세기)"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    JOINTS.clear(); JOINTS.update(joints)
    LOOKS.clear(); LOOKS.update(looks)
    objects.clear()


def smooth(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]


# ---- 부드러운 살: 거리 함수를 이어 붙인다
def ellipsoid(p, c, r, tilt=0):
    q = p - V3(*c)
    if tilt:
        s, k = math.sin(tilt), math.cos(tilt)
        q = np.stack([q[..., 0], q[..., 1] * k + q[..., 2] * s, -q[..., 1] * s + q[..., 2] * k], -1)
    r = V3(*r)
    k0 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / np.maximum(np.linalg.norm(q / (r * r), axis=-1), 1e-5)


def limb(p, a, b, ra, rb):
    a, b = V3(*a), V3(*b)
    d = b - a
    h = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * d, axis=-1) - (ra + (rb - ra) * h)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def sculpt(joint, look, field, lo, hi, voxel, color, tris=None, relief=None):
    """field(p)가 0인 겉면을 만든다. color(p, n)은 꼭짓점 색, relief(p, n)은 새길 높이."""
    lo, hi = V3(*lo), V3(*hi)
    size = np.ceil((hi - lo) / voxel).astype(int)
    ax = [lo[i] + np.arange(size[i]) * voxel for i in range(3)]
    values = np.empty(size, 'f')
    for i in range(0, size[2], 16):
        values[:, :, i:i + 16] = field(np.stack(np.meshgrid(ax[0], ax[1], ax[2][i:i + 16], indexing='ij'), -1).astype('f'))
    grid = openvdb.FloatGrid(voxel * 3)
    grid.copyFromArray(np.clip(values, -voxel * 3, voxel * 3))
    v, quads = grid.convertToQuads()
    return soften(_object(joint, look, v * voxel + lo, quads), color, tris, relief)


def soften(obj, color, tris=None, relief=None):
    """겉면을 새기고(relief), 면을 줄이고(tris), 꼭짓점 색을 칠한다."""
    mesh = obj.data
    if relief:
        p, n = read(mesh, 'co'), read(mesh, 'normal')
        mesh.vertices.foreach_set('co', to_blender(p + n * relief(p, n)[:, None]).astype('f').ravel())
        mesh.update()
    if tris:
        mod = obj.modifiers.new('small', 'DECIMATE')
        mod.ratio = min(1, tris / sum(len(q.vertices) - 2 for q in mesh.polygons))
        bpy.ops.object.modifier_apply(modifier='small')
    p, n = read(mesh, 'co'), read(mesh, 'normal')
    c = color(p, n) if callable(color) else np.tile(rgb(color), (len(p), 1))
    obj['point'] = 1
    layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype('f').ravel())
    return obj


def read(mesh, what):
    a = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get(what, a)
    return from_blender(a.reshape(-1, 3))


def _object(joint, look, verts, faces):
    mesh = bpy.data.meshes.new(joint)
    mesh.from_pydata(to_blender(np.asarray(verts, 'f').reshape(-1, 3)).tolist(), [], [list(map(int, f)) for f in faces])
    mesh.validate()
    b = bmesh.new(); b.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(mesh); b.free()
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(joint, mesh)
    obj['joint'], obj['look'] = joint, look
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    objects.append(obj)
    return obj


# ---- 딱딱한 조각
def hard(joint, look, color, verts, faces, bevel=0, rot=None, at=None, mirror=False, segments=2, sharp=35, grid=0):
    """rot은 at을 중심으로 한 (x, y, z) 라디안. mirror는 반대쪽 관절(R↔L)에도 뒤집어 놓는다.
    grid는 넓은 면을 나누는 간격으로, 구석 그늘이 면 전체로 번지는 것을 막는다."""
    v = np.asarray(verts, float).reshape(-1, 3)
    if rot:
        c = np.array(at if at is not None else (v.min(0) + v.max(0)) / 2, float)
        v = (v - c) @ np.array(Euler(rot).to_matrix()).T + c
    obj = _object(joint, look, v, faces)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, segments, 'ANGLE', math.radians(28)
        bpy.ops.object.modifier_apply(modifier='bevel')
    if grid:
        b = bmesh.new(); b.from_mesh(obj.data)
        for axis in range(3):
            across = [q.co[axis] for q in b.verts]
            for at_ in np.arange(min(across) + grid, max(across) - grid * .3, grid):
                normal = Vector([float(i == axis) for i in range(3)])
                bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=normal * float(at_), plane_no=normal)
        b.to_mesh(obj.data); b.free()
    mesh = obj.data
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    if bevel:                                          # 넓은 면이 모서리 음영에 물들지 않게
        mod = obj.modifiers.new('flat', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier='flat')
        mesh = obj.data
    layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    layer.data.foreach_set('color', np.tile([*rgb(color), 1], (len(mesh.loops), 1)).astype('f').ravel())
    if mirror:
        other = joint[:-1] + {'R': 'L', 'L': 'R'}[joint[-1]] if joint[-1] in 'RL' and joint[:-1] + 'L' in JOINTS else joint
        hard(other, look, color, v * (-1, 1, 1), [f[::-1] for f in faces], bevel, segments=segments, sharp=sharp)
    return obj


CUBE = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def block(joint, look, color, size, at, top=(1, 1), lean=(0, 0), bevel=.03, **kw):
    """top은 윗면의 (가로, 앞뒤) 비율, lean은 윗면이 밀린 거리."""
    w, h, d = size
    v = [(at[0] + a * w / 2 * (top[0] if b > 0 else 1) + (lean[0] if b > 0 else 0), at[1] + b * h / 2,
          at[2] + c * d / 2 * (top[1] if b > 0 else 1) + (lean[1] if b > 0 else 0))
         for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    return hard(joint, look, color, v, CUBE, bevel, at=kw.pop('at_', at), **kw)


def slab(joint, look, color, outline, a, b, axis='z', bevel=.03, inset=1, **kw):
    """윤곽을 a에서 b까지 밀어 낸다. axis z: 윤곽은 (x, y), axis x: 윤곽은 (z, y), axis y: 윤곽은 (x, z).
    inset은 b쪽 윤곽을 가운데로 줄이는 비율."""
    m = len(outline)
    o = np.array(outline, float)
    c = (o.min(0) + o.max(0)) / 2
    put = {'z': lambda u, v, w: (u, v, w), 'x': lambda u, v, w: (w, v, u), 'y': lambda u, v, w: (u, w, v)}[axis]
    v = [put(*q, a) for q in o] + [put(*q, b) for q in c + (o - c) * inset]
    faces = [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(i, m + i, m + (i + 1) % m, (i + 1) % m) for i in range(m)]
    return hard(joint, look, color, v, faces, bevel, **kw)


def lathe(joint, look, color, profile, at, axis='y', n=20, bevel=0, **kw):
    """profile은 (반지름, 축 방향 거리) 목록. 처음과 끝이 같으면 속이 빈 고리다."""
    ring = tuple(profile[0]) == tuple(profile[-1])
    put = {'y': lambda a, b, h: (a, h, b), 'x': lambda a, b, h: (h, a, b), 'z': lambda a, b, h: (a, b, h)}[axis]
    v = [np.add(at, put(r * math.cos(i / n * math.tau), r * math.sin(i / n * math.tau), h)) for r, h in profile for i in range(n)]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
             for k in range(len(profile) - 1) for i in range(n)]
    if profile[0][0] > 1e-6 and not ring:
        faces.append(tuple(range(n)))
    if profile[-1][0] > 1e-6 and not ring:
        faces.append(tuple((len(profile) - 1) * n + i for i in range(n)))
    obj = hard(joint, look, color, v, faces, bevel, **kw)
    return obj


def curve(points, m=10):
    """점들을 지나는 매끄러운 선."""
    p = [np.array(q, float) for q in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, m, endpoint=False):
            a, b, c, d = p[i - 1:i + 3]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def tube(joint, look, color, path, radius, n=8, tip=None, flat=1, **kw):
    """radius는 숫자나 0~1을 받는 함수. tip이 True면 끝을 뾰족하게 모은다."""
    path = [np.array(q, float) for q in path]
    m, verts, side = len(path), [], None
    for i, c in enumerate(path):
        t = path[min(i + 1, m - 1)] - path[max(i - 1, 0)]
        t = t / (np.linalg.norm(t) or 1)
        side = np.cross(t, (0, 1, 0) if abs(t[1]) < .9 else (0, 0, 1)) if side is None else side - t * (side @ t)
        side = side / (np.linalg.norm(side) or 1)
        up = np.cross(side, t)
        u = i / (m - 1)
        r = radius(u) if callable(radius) else radius * ((1 - u) ** .8 if tip else 1)
        r = max(r, 1e-4)
        verts += [tuple(c + r * (math.cos(a) * side * flat + math.sin(a) * up)) for a in np.arange(n) / n * math.tau]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]
    faces += [tuple(range(n)), tuple((m - 1) * n + j for j in range(n))]
    return hard(joint, look, color, verts, faces, sharp=60, **kw)


def ball(joint, look, color, at, r, rings=10, n=16, **kw):
    r = (r, r, r) if np.isscalar(r) else r
    v = [(at[0] + r[0] * math.sin(a) * math.cos(b), at[1] + r[1] * math.cos(a), at[2] + r[2] * math.sin(a) * math.sin(b))
         for a in np.linspace(.02, math.pi - .02, rings) for b in np.arange(n) / n * math.tau]
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(rings - 1) for j in range(n)]
    f += [tuple(range(n)), tuple((rings - 1) * n + j for j in range(n))]
    return hard(joint, look, color, v, f, sharp=60, **kw)


class Batch:
    """작은 조각 수천 개를 한 물체로 모은다. 면의 방향은 조각 가운데에서 바깥쪽으로 맞춘다."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, verts, faces, color, up=False, core=None):
        base = len(self.v)
        p = np.asarray(verts, float)
        mid = p.mean(0) if core is None else np.array(core, float)
        tone = rgb(color) if isinstance(color, str) else color
        for face in faces:
            q = p[list(face)]
            n = sum(np.cross(q[i] - q[0], q[i + 1] - q[0]) for i in range(1, len(q) - 1))
            if n @ ((0, 1, 0) if up else q.mean(0) - mid) < 0:
                face = face[::-1]
            self.f.append([base + i for i in face])
            self.c.append(tone)
        self.v += p.tolist()

    def box(self, color, size, at, turn=0, skip=()):
        """skip은 만들지 않을 면: 0 왼쪽, 1 오른쪽, 2 아래, 3 위, 4 뒤, 5 앞."""
        k, s = math.cos(turn), math.sin(turn)
        v = [(at[0] + x * k + z * s, at[1] + b * size[1] / 2, at[2] - x * s + z * k)
             for a in (-1, 1) for b in (-1, 1) for c in (-1, 1) for x, z in ((a * size[0] / 2, c * size[2] / 2),)]
        self.add(v, [f for i, f in enumerate(CUBE) if i not in skip], color, core=at)

    def emit(self, joint, look, grid=0, bevel=0):
        """grid는 넓은 면을 나눠 빛을 촘촘히 굽는 간격, bevel은 모서리를 깎는 폭."""
        mesh = bpy.data.meshes.new(joint)
        mesh.from_pydata(to_blender(np.asarray(self.v, 'f')).tolist(), [], self.f)
        mesh.polygons.foreach_set('use_smooth', [False] * len(self.f))
        layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        layer.data.foreach_set('color', np.array([[*c, 1] for c, f in zip(self.c, self.f) for _ in f], 'f').ravel())
        obj = bpy.data.objects.new(joint, mesh)
        obj['joint'], obj['look'] = joint, look
        bpy.context.scene.collection.objects.link(obj)
        if bevel:
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new('bevel', 'BEVEL')
            mod.width, mod.segments, mod.limit_method, mod.angle_limit, mod.harden_normals = bevel, 1, 'ANGLE', math.radians(40), False
            bpy.ops.object.modifier_apply(modifier='bevel')
        if grid:
            b = bmesh.new(); b.from_mesh(mesh)
            big = [f for f in b.faces if max(e.calc_length() for e in f.edges) > grid * 1.3]
            for axis in range(3):
                across = [q.co[axis] for f in big if f.is_valid for q in f.verts]
                if not across: continue
                normal = Vector([float(i == axis) for i in range(3)])
                for at in np.arange(min(across) + grid, max(across) - grid * .3, grid):
                    near = [f for f in b.faces if max(e.calc_length() for e in f.edges) > grid * 1.3 and min(q.co[axis] for q in f.verts) < at - .001 and max(q.co[axis] for q in f.verts) > at + .001]
                    if near: bmesh.ops.bisect_plane(b, geom=[*{q for f in near for q in f.verts}, *{e for f in near for e in f.edges}, *near], plane_co=normal * float(at), plane_no=normal)
            b.to_mesh(mesh); b.free()
        objects.append(obj)
        return obj


def export(filename, reach=.5, dark=.45, samples=32, apart=False, compress=False, light=None, apiece=None):
    """구석 그늘을 색에 굽고, 관절·재질별로 합쳐 내보낸다.
    apart는 서로 다른 관절이 한자리에 겹쳐 있을 때 남의 그늘을 받지 않게 한다.
    light(조각들)는 물체 이름마다 모서리별 빛의 세기(0~1)를 돌려주고, 그 값은 색의 네 번째 자리에 담긴다.
    apiece(파일 이름→관절들)에 적은 관절은 가까이 갔을 때만 받도록 다른 파일로 뗀다."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.world = bpy.data.worlds.new('World')
    scene.world.light_settings.distance = reach
    groups = {}
    for o in objects:
        groups.setdefault((o['joint'], o['look'], bool(o.get('point'))), []).append(o)
    joined = []
    for (joint, look, point), members in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in members:
            o.select_set(True)
        bpy.context.view_layer.objects.active = members[0]
        if len(members) > 1:
            bpy.ops.object.join()
        joined.append((joint, look, point, bpy.context.view_layer.objects.active))
    shine = light(joined) if light else {}
    for joint, look, point, obj in joined:
        mesh = obj.data
        base = mesh.color_attributes['Color']
        count = len(base.data) * 4
        c = np.empty(count, 'f'); base.data.foreach_get('color', c); c = c.reshape(-1, 4)
        for other, *_, o in joined if apart else ():
            o.hide_render = other != joint
        if not LOOKS[look][2]:
            layer = mesh.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT' if point else 'CORNER')
            mesh.color_attributes.active_color = layer
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            a = np.empty(count, 'f'); layer.data.foreach_get('color', a)
            c[:, :3] *= dark + (1 - dark) * np.round(a.reshape(-1, 4)[:, :1] * 24) / 24
            mesh.color_attributes.remove(mesh.color_attributes['ao'])
        if obj.name in shine:
            c[:, 3] = shine[obj.name]
        mesh.color_attributes.remove(mesh.color_attributes['Color'])
        layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT' if point else 'CORNER')
        layer.data.foreach_set('color', np.clip(c, 0, 1).ravel())
        mesh.color_attributes.active_color = layer
        mesh.color_attributes.render_color_index = 0
        m = bpy.data.materials.get(look) or bpy.data.materials.new(look)
        m.use_nodes = True
        shader = m.node_tree.nodes['Principled BSDF']
        shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
        shader.inputs['Roughness'].default_value, shader.inputs['Metallic'].default_value = LOOKS[look][:2]
        mesh.materials.clear()
        mesh.materials.append(m)
    pivots = {}
    for joint, at in JOINTS.items():
        e = bpy.data.objects.new('pivot', None)
        scene.collection.objects.link(e)
        e.location = to_blender(np.array([at], 'f'))[0]
        pivots[joint] = e
    for joint, look, point, obj in joined:
        obj.data.transform(Matrix.Translation(-pivots[joint].location))
        obj.name = obj.data.name = f'{joint}-{look}{"-soft" if point else ""}'
        obj.parent = pivots[joint]
    for joint, e in pivots.items():
        e.name = joint
    apart_joints = {joint: name for name, joints in (apiece or {}).items() for joint in joints}
    for name in (filename, *(apiece or {})):
        mine = [(joint, o) for joint, *_, o in joined if apart_joints.get(joint, filename) == name]
        bpy.ops.object.select_all(action='DESELECT')
        for o in [o for _, o in mine] + [e for joint, e in pivots.items() if apart_joints.get(joint, filename) == name]:
            o.select_set(True)
        out = os.path.join(ROOT, 'assets/models', name)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', use_selection=bool(apiece),
                                  export_animations=False, export_meshopt_compression_enable=compress)
        print(name, {'tris': sum(len(f.vertices) - 2 for _, o in mine for f in o.data.polygons), 'meshes': len(mine), 'bytes': os.path.getsize(out)})
