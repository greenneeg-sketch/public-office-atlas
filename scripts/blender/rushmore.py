"""러시모어산. 원본 스캔을 줄이고, 잘린 옆·뒷면에 산비탈을 이어 붙인다.

원본: "Mt Rushmore, South Dakota" by jerryfisher, CC BY 4.0 (assets/models/CREDITS.md)
실행: Blender --background --python scripts/blender/rushmore.py -- <원본 scene.gltf>
좌표는 다른 건물과 같다(x 오른쪽, y 위, z 정면). 원점은 산 바닥 가운데다.
"""
import math
import os
import sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import ROOT, linear

SOURCE = sys.argv[-1]
WIDTH = 12.6             # 바위 부분의 폭
TURN = math.radians(-24) # 네 얼굴이 모두 보이는 관람대 쪽 각도
ROCK_TRIS = 52000
STEP = .15               # 산비탈 격자 간격
# 원본 정면에서 본 얼굴 가운데(x, z): 워싱턴, 제퍼슨, 루스벨트, 링컨
FACES = [(-67.8, 75), (-54.6, 75), (-44, 73), (-22.4, 69)]


def smooth(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
pieces = [o for o in bpy.data.objects if o.type == 'MESH']
for o in pieces:
    o.data.transform(o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix()
bpy.ops.object.select_all(action='DESELECT')
for o in pieces:
    o.select_set(True)
bpy.context.view_layer.objects.active = pieces[0]
bpy.ops.object.join()
rock = bpy.context.view_layer.objects.active
for o in list(bpy.data.objects):
    if o is not rock:
        bpy.data.objects.remove(o)
spin = Matrix.Rotation(TURN, 4, 'Z')
tree = BVHTree.FromObject(rock, bpy.context.evaluated_depsgraph_get())
heads = [spin @ (tree.ray_cast(Vector((x, -500, z)), Vector((0, 1, 0)))[0] + Vector((0, 5, 0))) for x, z in FACES]
rock.data.transform(spin)


def coords(mesh):
    v = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get('co', v)
    return v.reshape(-1, 3)


v = coords(rock.data)
lo, hi = v.min(0), v.max(0)
scale = WIDTH / (hi[0] - lo[0])
fit = Matrix.Scale(scale, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
rock.data.transform(fit)
heads = [fit @ h for h in heads]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=.0005)
bpy.ops.object.mode_set(mode='OBJECT')
v = coords(rock.data)
print('SIZE', v.min(0), v.max(0))

# 위에서 내려다본 높이. 스캔 밖은 가장 가까운 가장자리 높이에서 비탈로 내려간다.
tree = BVHTree.FromObject(rock, bpy.context.evaluated_depsgraph_get())
gx = np.arange(-9.6, 9.61, STEP)
gy = np.arange(-6.0, 7.21, STEP)   # Blender y+가 산 뒤쪽
top = np.full((len(gy), len(gx)), np.nan)
for j, y in enumerate(gy):
    for i, x in enumerate(gx):
        hit = tree.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))[0]
        if hit:
            top[j, i] = hit.z
inside = ~np.isnan(top)
X, Y = np.meshgrid(gx, gy)
pad = np.pad(inside, 1)
edge = inside & ~(pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:])
ex, ey, eh = X[edge], Y[edge], top[edge]
eh = np.array([eh[np.hypot(ex - a, ey - b) < .8].mean() for a, b in zip(ex, ey)])   # 좁은 틈은 메운다
dx, dy = X[..., None] - ex, Y[..., None] - ey
d2 = dx * dx + dy * dy
dist = np.sqrt(d2.min(-1))
w = 1 / (d2 + .03) ** 1.7
rim = (w * eh).sum(-1) / w.sum(-1)
wave = (np.sin(X * 1.9 + Y * 1.1) * .5 + np.sin(X * 3.7 - Y * 2.9 + 1.3) * .3 + np.sin(X * 7.1 + Y * 6.3) * .16)
crag = (np.abs(np.sin(X * 2.3 + np.sin(Y * 1.7) * 1.4)) * .5 + np.abs(np.sin(Y * 3.1 + X * 1.3 + np.sin(X * 2.9))) * .35
        + np.abs(np.sin(X * 5.3 - Y * 4.7)) * .15)
ang = np.arctan2(Y, X)
spur = np.abs(np.sin(ang * 4.5 + .6)) * .7 + np.abs(np.sin(ang * 9 + 2)) * .3
reach = .45 + rim * (.62 + .34 * spur)             # 높을수록 멀리까지 내려간다
t = np.clip(dist / reach, 0, 1)
slope = (1 - t) ** 1.55 * (1 - .12 * np.sin(t * math.pi * 3) * t)
hill = rim * slope + (wave * .22 - crag * .75 + .3) * np.sin(np.clip(t, 0, 1) * math.pi) * np.clip(rim, 0, 2) / 2
hill = np.where(t >= 1, -.35, hill - .05 - .3 * smooth(t, .8, 1))
# 스캔 안쪽으로 몇 칸 파고들며 겉면보다 낮게 숨어 이음매에 틈이 없게 한다
low = np.where(inside, top, 99)
for _ in range(2):
    q = np.pad(low, 1, constant_values=99)
    low = np.min([q[1 + a:q.shape[0] - 1 + a, 1 + b:q.shape[1] - 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0)
hill = np.where(inside, np.where(dist < STEP * 3.2, np.minimum(low, rim) - .06 - dist * .25, np.nan), hill)
keep = ~np.isnan(hill)
index = -np.ones(hill.shape, int)
index[keep] = np.arange(keep.sum())
hv = np.stack([X[keep], Y[keep], hill[keep]], 1)
hf = []
for j in range(len(gy) - 1):
    for i in range(len(gx) - 1):
        q = [index[j, i], index[j, i + 1], index[j + 1, i + 1], index[j + 1, i]]
        if min(q) >= 0 and hv[q, 2].max() > -.34:
            hf.append(q)
mesh = bpy.data.meshes.new('slope')
mesh.from_pydata(hv.tolist(), [], hf)
mesh.update()
slope_obj = bpy.data.objects.new('slope', mesh)
bpy.context.scene.collection.objects.link(slope_obj)

# 바닥과 잘린 벽은 비탈에 가려지므로 지운다
nrm = np.empty(len(rock.data.polygons) * 3, 'f'); rock.data.polygons.foreach_get('normal', nrm); nrm = nrm.reshape(-1, 3)
flat = np.empty(len(rock.data.polygons) * 3, 'f'); rock.data.polygons.foreach_get('center', flat); cen = flat.reshape(-1, 3)
ii = np.clip(((cen[:, 0] - gx[0]) / STEP).round().astype(int), 0, len(gx) - 1)
jj = np.clip(((cen[:, 1] - gy[0]) / STEP).round().astype(int), 0, len(gy) - 1)
near = np.nan_to_num(np.where(inside, np.where(edge, top, 99), rim), nan=0)[jj, ii]
gone = (nrm[:, 2] < -.9) & (cen[:, 2] < .6)
gone |= (np.abs(nrm[:, 2]) < .12) & (nrm[:, 1] > -.1) & (cen[:, 2] < near - .45) & (near < 50)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
rock.data.polygons.foreach_set('select', gone)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')

# 얼굴 쪽은 촘촘하게, 나머지 바위는 성기게 줄인다
def head_weight(p, front=False):
    k = np.zeros(len(p))
    for h in heads if not front else [h + Vector((0, -.25, 0)) for h in heads]:
        k = np.maximum(k, 1 - smooth(np.linalg.norm(p - np.array(h), axis=1) / (11 * scale), .85, 1.3))
    return k


v = coords(rock.data)
# 스캔이 매끈한 바위에는 세로로 갈라진 화강암 결을 새긴다. 얼굴은 건드리지 않는다.
n = np.empty(len(v) * 3, 'f'); rock.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
joint = np.array([1 - abs(noise.noise(Vector((x * 1.5, y * 1.5, z * .42)))) * 2 for x, y, z in v.tolist()])
grain = np.array([noise.fractal(Vector((x * 2.2, y * 2.2, z * 1.5)), 1, 2, 4) for x, y, z in v.tolist()])
coat = heads[0] + Vector((.1, -.3, -1.15))      # 워싱턴의 옷깃
plain = np.maximum(head_weight(v), 1 - smooth(np.linalg.norm((v - np.array(coat)) / (1.25, 1.5, 1), axis=1), .7, 1.2))
wall = (1 - np.clip(n[:, 2], 0, 1) * .6) * (1 - plain)
v += n * ((grain * .022 - smooth(joint, .84, .98) * .04) * wall)[:, None]
# 멀리서도 이목구비가 읽히게 얼굴의 잔굴곡만 키운다
e = np.empty(len(rock.data.edges) * 2, 'i'); rock.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
deg = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]
soft = v.astype('f8')
for step in range(60):
    if step == 6:
        fair = soft.copy()          # 스캔 잡티를 뺀 모양
    near = np.stack([np.bincount(e[:, 0], soft[e[:, 1], a], len(v)) + np.bincount(e[:, 1], soft[e[:, 0], a], len(v)) for a in range(3)], 1)
    soft = soft * .4 + near / deg * .6
rise = np.clip(((fair - soft) * n).sum(1), -.045, .045)   # 법선 방향으로만 밀어 면이 접히지 않는다
v = v + ((fair - v) * .8 + n * rise[:, None] * .75) * plain[:, None]
rock.data.vertices.foreach_set('co', v.astype('f').ravel()); rock.data.update()
group = rock.vertex_groups.new(name='rough')
k = plain
for level in np.linspace(0, 1, 6):
    ids = np.where(np.abs(k - level) <= .1)[0]
    group.add(ids.tolist(), 1 - .85 * level, 'REPLACE')
mod = rock.modifiers.new('small', 'DECIMATE')
mod.ratio = ROCK_TRIS / sum(len(p.vertices) - 2 for p in rock.data.polygons)
mod.vertex_group = 'rough'
mod.vertex_group_factor = 1.0
bpy.context.view_layer.objects.active = rock
bpy.ops.object.modifier_apply(modifier='small')
rock.vertex_groups.clear()
c = np.array([p.center[:] for p in rock.data.polygons]); print('HEADTRIS', [tuple(round(q, 2) for q in h) for h in heads], [int((np.linalg.norm(c - np.array(h), axis=1) < 11 * scale).sum()) for h in heads], len(c))

bpy.ops.object.select_all(action='DESELECT')
slope_obj.select_set(True); rock.select_set(True)
bpy.context.view_layer.objects.active = rock
is_rock = len(rock.data.vertices)
bpy.ops.object.join()
mesh = rock.data
mesh.name = rock.name = 'rushmore'
mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
mesh.materials.clear()
mat = bpy.data.materials.new('granite')
mat.use_nodes = True
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .94
mesh.materials.append(mat)
mesh.polygons.foreach_set('material_index', [0] * len(mesh.polygons))
while mesh.uv_layers:
    mesh.uv_layers.remove(mesh.uv_layers[0])
while mesh.color_attributes:
    mesh.color_attributes.remove(mesh.color_attributes[0])

# 그늘은 구석(AO)을 굽고, 색은 높이·경사·얼굴 위치로 정한다
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new('World')
layer = mesh.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
mesh.color_attributes.active_color = layer


def shade(distance):
    scene.world.light_settings.distance = distance
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(mesh.vertices) * 4, 'f'); layer.data.foreach_get('color', a)
    return a.reshape(-1, 4)[:, 0]


ao, fine = shade(1.1), shade(.16)
v = coords(mesh)
n = np.empty(len(v) * 3, 'f'); mesh.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
C = lambda h: np.array(linear(h)[:3])
mix = lambda a, b, t: a + (b - a) * t[:, None]
x, y, z = v.T
vein = np.sin(x * 5.1 + z * .9 + np.sin(y * 2.3)) * .5 + np.sin(x * 11.3 - z * 1.7 + y * 3.1) * .3 + np.sin(x * 23 + z * 4) * .2
face = head_weight(v, front=True)
crack = smooth(np.array([1 - abs(noise.noise(Vector((a * 1.5, b * 1.5, c * .42)))) * 2 for a, b, c in v.tolist()]), .76, .98)
streak = np.array([noise.fractal(Vector((a * 2.6, b * 2.6, c * .5)), 1, 2, 4) for a, b, c in v.tolist()])
steep = 1 - np.clip(n[:, 2], 0, 1)
color = mix(np.tile(C('#adabA6'), (len(v), 1)), C('#c0beb9'), smooth(steep, .3, .9))
color = mix(color, C('#6d6a66'), np.clip(smooth(streak, 0, .7) * .75 + crack * .5, 0, 1) * (1 - face))
color = mix(color, C('#eeece7'), face * .9)
talus = smooth(n[:, 2], .55, .82) * (1 - smooth(z, 2.6, 3.6)) * (np.arange(len(v)) < is_rock)
color = mix(color, C('#aea89e'), talus * .8)
hillside = (np.arange(len(v)) >= is_rock).astype(float)
green = hillside * (1 - smooth(z + vein * .45, 1.2, 3.4))
color = mix(color, C('#6b9468'), green * .85)
color = mix(color, C('#798967'), 1 - smooth(z + vein * .12, .05, .6))
color *= ((.62 + .38 * ao + .12 * face) * (.12 + .88 * smooth(fine, .1, .95)))[:, None]
mesh.color_attributes.remove(layer)
layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
layer.data.foreach_set('color', np.concatenate([np.clip(color, 0, 1), np.ones((len(v), 1))], 1).astype('f').ravel())
mesh.color_attributes.active_color = layer
mesh.color_attributes.render_color_index = 0
out = os.path.join(ROOT, 'assets/models/rushmore.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                          export_animations=False, use_selection=True,
                          export_copyright='Based on "Mt Rushmore, South Dakota" by jerryfisher, CC BY 4.0')
print({'tris': sum(len(p.vertices) - 2 for p in mesh.polygons), 'bytes': os.path.getsize(out)})
