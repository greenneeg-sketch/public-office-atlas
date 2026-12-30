"""서울섬의 석상과 거북선. 두 동상은 statues.py가 따로 빚는다. 몸을 이루는 덩어리를 겹쳐 놓고 한 살로 합친 뒤(복셀 리메시) 주름을 새기고 필요한 만큼만 남긴다.
좌표는 gov.py와 같다: x는 동쪽(보는 사람의 오른쪽), y는 위, z는 남쪽(앞). 동상은 모두 남쪽을 본다."""
import math
import bpy
from mathutils import Vector


def rings(rows, n=28):
    """타원 고리를 이은 닫힌 덩어리. rows는 (x, y, z, 반너비, 반두께)"""
    V = [(x + rx * math.cos(a * math.tau / n), y, z + rz * math.sin(a * math.tau / n)) for x, y, z, rx, rz in rows for a in range(n)]
    F = [[r * n + i, (r + 1) * n + i, (r + 1) * n + (i + 1) % n, r * n + (i + 1) % n] for r in range(len(rows) - 1) for i in range(n)]
    return V, F + [list(range(n)), list(range((len(rows) - 1) * n, len(rows) * n))[::-1]]


def limb(points, radii, n=12, flat=1):
    """길을 따라가는 팔다리. radii는 점마다의 굵기, flat은 납작한 정도"""
    P = [Vector(p) for p in points]; V = []; side = None; R = list(radii)
    ends = [(P[0] - (P[1] - P[0]).normalized() * R[0] * .6, R[0] * .55)] + list(zip(P, R)) + [(P[-1] + (P[-1] - P[-2]).normalized() * R[-1] * .6, R[-1] * .55)]
    for i, (p, r) in enumerate(ends):
        along = (ends[min(i + 1, len(ends) - 1)][0] - ends[max(i - 1, 0)][0]).normalized()
        side = (side - along * side.dot(along)).normalized() if side else along.cross(Vector((0, 0, 1)) if abs(along.z) < .8 else Vector((1, 0, 0))).normalized()
        up = along.cross(side)
        V += [tuple(p + side * r * math.cos(a * math.tau / n) + up * r * flat * math.sin(a * math.tau / n)) for a in range(n)]
    m = len(ends); F = [[r * n + i, (r + 1) * n + i, (r + 1) * n + (i + 1) % n, r * n + (i + 1) % n] for r in range(m - 1) for i in range(n)]
    return V, F + [list(range(n)), list(range((m - 1) * n, m * n))[::-1]]


def ball(c, r):
    r = r if isinstance(r, tuple) else (r, r, r)
    return rings([(c[0], c[1] - r[1] * math.cos(t), c[2], max(1e-4, r[0] * math.sin(t)), max(1e-4, r[2] * math.sin(t))) for t in [k / 10 * math.pi for k in range(11)]], 16)


def box(x0, x1, y0, y1, z0, z1, lean=0):
    V = [(x, y, z + lean * (y - y0)) for y in (y0, y1) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
    return V, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]


def carve(put, kind, at, size, blocks, voxel, tris, crease=None, soften=3, dress=None):
    """덩어리들을 한 살로 합쳐 새긴다. crease(p, n)는 겉면을 안팎으로 미는 양, dress(p)는 그 자리의 재질 이름."""
    V, F = [], []
    for v, f in blocks: base = len(V); V += [(x, -z, y) for x, y, z in v]; F += [[base + i for i in face] for face in f]
    mesh = bpy.data.meshes.new('clay'); mesh.from_pydata(V, [], F); o = bpy.data.objects.new('clay', mesh); bpy.context.scene.collection.objects.link(o)
    def bake():
        bpy.context.view_layer.update(); new = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); old = o.data; o.data = new; bpy.data.meshes.remove(old)
    m = o.modifiers.new('one', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bake()
    if soften: s = o.modifiers.new('soft', 'SMOOTH'); s.factor = .5; s.iterations = soften; bake()
    if crease:
        moves = [(v.index, v.co + v.normal * crease((v.co.x, v.co.z, -v.co.y), (v.normal.x, v.normal.z, -v.normal.y))) for v in o.data.vertices]
        for i, co in moves: o.data.vertices[i].co = co
        o.data.update()
    count = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if count > tris: d = o.modifiers.new('few', 'DECIMATE'); d.ratio = tris / count; bake()
    spots = [(v.co.x, v.co.z, -v.co.y) for v in o.data.vertices]; world = [(at[0] + x * size, at[1] + y * size, at[2] + z * size) for x, y, z in spots]
    for p in o.data.polygons:
        mid = [sum(spots[i][k] for i in p.vertices) / len(p.vertices) for k in range(3)]; turn = math.atan2(mid[0], mid[2]); uv = []
        for i in p.vertices:
            a = math.atan2(spots[i][0], spots[i][2]); a += math.tau * round((turn - a) / math.tau); uv.append((a, spots[i][1]))
        put(dress(mid) if dress else kind, [world[i] for i in p.vertices], None, uv)
    bpy.data.objects.remove(o, do_unlink=True)


def haetae(put, at, size, fine):
    """광화문 앞 해태: 앞발을 세우고 앉아 고개를 돌렸다."""
    B = [rings([(0, 0, -.12, .20, .22), (0, .10, -.13, .215, .235), (0, .24, -.08, .19, .20), (0, .38, .00, .155, .155), (0, .50, .05, .13, .13), (0, .58, .07, .11, .11)], 24),
         ball((.03, .66, .09), (.165, .150, .160)), ball((.055, .60, .205), (.115, .075, .085)), ball((.060, .635, .262), (.045, .030, .030)), ball((.055, .548, .195), (.100, .040, .085)), ball((.055 - .04, .575, .285), (.018, .020, .014)), ball((.055 + .04, .575, .285), (.018, .020, .014)), ball((.03, .80, .10), (.030, .05, .030)), limb([(0, .16, -.32), (-.04, .30, -.36), (.02, .42, -.32)], [.05, .06, .03])]
    for k in (-1, 1): B += [limb([(k * .10, .40, .08), (k * .125, .20, .155), (k * .125, .05, .18)], [.075, .062, .060]), ball((k * .125, .035, .225), (.066, .040, .075)), ball((k * .185, .13, -.10), (.075, .13, .15)), ball((k * .19, .035, .04), (.060, .040, .095)), ball((.055 + k * .058, .69, .215), (.030, .028, .022)), ball((.03 + k * .135, .755, .06), (.035, .050, .030))]
    for i in range(11): a = math.radians(70 + i * 22); B.append(ball((.02 + math.sin(a) * .165, .62 + .05 * math.cos(i * 2.1), .055 + math.cos(a) * .135), .042))
    carve(put, 'granite', at, size, B, .015 if fine else .06, 3600 if fine else 160, (lambda p, n: .006 * math.sin(p[1] * 60) * math.sin(math.atan2(p[0], p[2]) * 14) if p[1] < .5 and p[2] < .05 else 0) if fine else None, 2)


def turtle_ship(put, at, size, fine):
    """장군상 앞의 거북선: 볼록한 등에 쇠못, 앞에는 용머리."""
    B = [rings([(0, 0, 0, .13, .30), (0, .10, 0, .19, .42), (0, .17, 0, .20, .44)], 20), box(-.225, .225, .15, .215, -.40, .38), rings([(0, .21, -.01, .205, .40), (0, .28, -.01, .18, .36), (0, .335, -.01, .12, .28), (0, .36, -.01, .04, .20)], 20),
         limb([(0, .22, .36), (0, .30, .47), (0, .40, .52)], [.045, .040, .036]), ball((0, .415, .555), (.045, .036, .062)), limb([(0, .22, -.38), (0, .30, -.50)], [.03, .012])]
    for k in (-1, 1):
        B += [limb([(k * .02, .44, .52), (k * .035, .49, .47)], [.010, .004], 6)]
        for i in range(6): B.append(limb([(k * .20, .13, -.30 + i * .12), (k * .34, .02, -.33 + i * .12)], [.010, .014], 6)); B.append(ball((k * .222, .185, -.31 + i * .12), .018))
        if fine:
            for i in range(6): B.append(limb([(k * .10, .32, -.26 + i * .10), (k * .115, .385, -.26 + i * .10)], [.010, .003], 6))
    carve(put, 'bronze', at, size, B, .012 if fine else .05, 3200 if fine else 90, None, 1)


def soldier(put, at, yaw, coat, size=1):
    """광화문 수문장: 전립을 쓰고 깃발 창을 든 군사"""
    c, s = math.cos(yaw), math.sin(yaw)
    def local(kind, verts, face, uv=None): put(kind, [(at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c) for x, y, z in verts], None, uv)
    def add(kind, solid):
        V, F = solid
        for f in F: local(kind, [tuple(v * size for v in V[i]) for i in f], None)
    n = 9
    add(coat, rings([(0, .04, 0, .118, .098), (0, .20, 0, .100, .080), (0, .36, 0, .078, .060), (0, .48, 0, .092, .060), (0, .55, 0, .080, .050), (0, .575, 0, .034, .032)], n)); add('black', rings([(0, .335, 0, .084, .066), (0, .365, 0, .084, .066)], n))
    for k in (-1, 1): add('black', ball((k * .045, .022, .035), (.034, .024, .058))); add(coat, limb([(k * .088, .53, 0), (k * .125, .42, .02), (k * (.120 if k < 0 else .075), .38 if k < 0 else .36, .10)], [.038, .036, .034], 7)); add('skin', ball((k * (.120 if k < 0 else .070), .385 if k < 0 else .36, .125), .022))
    add('skin', ball((0, .63, .004), (.044, .056, .048))); add('black', rings([(0, .665, 0, .125, .125), (0, .672, 0, .125, .125)], 12)); add('black', rings([(0, .67, 0, .052, .052), (0, .74, 0, .040, .040), (0, .75, 0, .02, .02)], n)); add('crimson', ball((0, .762, 0), .018))
    add('timber', limb([(-.122, .01, .13), (-.122, 1.12, .13)], [.009, .009], 6)); add('steel', rings([(-.122, 1.12, .13, .012, .006), (-.122, 1.16, .13, .020, .006), (-.122, 1.23, .13, .001, .001)], 6))
    flag = [(-.122, 1.08, .13), (-.122, .86, .13), (-.32, .97, .10)]; f = 'crimson' if coat == 'azure' else 'azure'; local(f, [tuple(v * size for v in p) for p in flag], None); local(f, [tuple(v * size for v in p) for p in flag[::-1]], None)
