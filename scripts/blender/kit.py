"""건물 모델 공용 도구. 각 건물 스크립트가 불러 쓴다.

좌표는 index.html의 건물 함수와 같다(x 오른쪽, y 위, z 정면).
"""
import math
import os
import random
import sys
import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COLORS = {}
parts = {}   # 재질별 꼭짓점, 면, 면별 UV, 매끈함


def begin(colors):
    COLORS.clear()
    COLORS.update(colors)
    parts.clear()
    parts.update({name: ([], [], [], []) for name in colors})


def normal(pts):
    n = [0, 0, 0]
    for (ax, ay, az), (bx, by, bz) in zip(pts, pts[1:] + pts[:1]):
        n[0] += (ay - by) * (az + bz)
        n[1] += (az - bz) * (ax + bx)
        n[2] += (ax - bx) * (ay + by)
    return n


def add(name, verts, faces, uvs=None, smooth=False, aim=None, core=None):
    """aim은 면이 향할 방향, core는 면이 등질 안쪽 점(면마다 하나 또는 공통)."""
    V, F, U, S = parts[name]
    if aim or core:
        turned = []
        for i, face in enumerate(faces):
            pts = [verts[k] for k in face]
            want = aim
            if core:
                c = core[i] if isinstance(core, list) else core
                want = [sum(q[k] for q in pts) / len(pts) - c[k] for k in range(3)]
            inward = sum(a * b for a, b in zip(normal(pts), want)) < 0
            turned.append(tuple(reversed(face)) if inward else face)
        faces = turned
    base = len(V)
    V.extend((x, -z, y) for x, y, z in verts)
    for i, face in enumerate(faces):
        F.append([base + k for k in face])
        U.append(uvs[i] if uvs else [(0, 0)] * len(face))
        S.append(smooth)


def box(name, w, h, d, x, y, z):
    v = [(x + a * w / 2, y + b * h / 2, z + c * d / 2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    add(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], core=(x, y, z))


def panel(name, w, h, x, y, z, face='front'):
    """UV가 있는 한 장짜리 창·단청 띠."""
    a, b = w / 2, h / 2
    if face == 'front':
        v = [(x - a, y - b, z), (x + a, y - b, z), (x + a, y + b, z), (x - a, y + b, z)]
    elif face == 'back':
        v = [(x + a, y - b, z), (x - a, y - b, z), (x - a, y + b, z), (x + a, y + b, z)]
    else:
        s = 1 if face == 'right' else -1
        v = [(x, y - b, z + s * a), (x, y - b, z - s * a), (x, y + b, z - s * a), (x, y + b, z + s * a)]
    add(name, v, [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])


def column(name, r0, r1, h, x, y, z, n=14):
    v = [(x + r * math.cos(i / n * math.tau), yy, z + r * math.sin(i / n * math.tau))
         for r, yy in ((r0, y), (r1, y + h)) for i in range(n)]
    add(name, v, [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], smooth=True, core=(x, y + h / 2, z))


def sweep(name, pts, width, height, drop=0):
    """직사각형 단면을 선을 따라 밀어 마루와 처마 테두리를 만든다."""
    v = []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[2] - a[2]
        n = math.hypot(tx, tz) or 1
        sx, sz = -tz / n * width / 2, tx / n * width / 2
        for s, yy in ((-1, -drop), (1, -drop), (1, height), (-1, height)):
            v.append((p[0] + s * sx, p[1] + yy, p[2] + s * sz))
    f = [(4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k)
         for i in range(len(pts) - 1) for k in range(4)]
    mid = lambda i: [sum(q[k] for q in v[4 * i:4 * i + 8]) / 8 for k in range(3)]
    inside = [mid(i) for i in range(len(pts) - 1) for _ in range(4)] + [mid(0), mid(len(pts) - 2)]
    f += [(3, 2, 1, 0), tuple(4 * (len(pts) - 1) + k for k in range(4))]
    add(name, v, f, core=inside)


class Wall:
    """벽 위의 기준점. u는 벽을 따라 오른쪽, v는 위, n은 벽 바깥."""
    count = 0

    def __init__(self, x, y, z, angle=0):
        self.o, self.c, self.s = (x, y, z), math.cos(angle), math.sin(angle)

    def at(self, u, v, n):
        x, y, z = self.o
        return x + u * self.c + n * self.s, y + v, z - u * self.s + n * self.c

    def block(self, name, w, h, d, u, v, n):
        p = [self.at(u + a * w / 2, v + b * h / 2, n + c * d / 2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
        add(name, p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)],
            core=self.at(u, v, n))

    def prism(self, name, outline, n0, n1):
        m = len(outline)
        p = [self.at(u, v, n) for n in (n0, n1) for u, v in outline]
        mid = tuple(sum(q[k] for q in p) / len(p) for k in range(3))
        add(name, p, [tuple(range(m)), tuple(range(m, 2 * m))]
            + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], core=mid)

    def glass(self, w, h, u, v, n):
        Wall.count += 1
        p = [self.at(u + a * w / 2, v + b * h / 2, n) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        add('glass%d' % (Wall.count * 7 % 3), p, [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])


    def pane(self, w, h, u, v, n):
        """창틀 그림이 없는 어두운 유리. 밤에는 칸마다 밝기가 다르다."""
        Wall.count += 1
        p = [self.at(u + a * w / 2, v + b * h / 2, n) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        add('pane%d' % ((Wall.count * 2654435761 >> 13) % 5 % 3), p, [(0, 1, 2, 3)])

    def grid(self, w, y0, y1, cols, rows, pier, band, depth=.045, u=0, name='pier', spandrel=None, sink=0):
        """돌 살 사이로 유리가 물러난 창 격자. pier·band는 세로·가로 살의 폭."""
        dx, dy = (w - pier) / cols, (y1 - y0 - band) / rows
        for c in range(cols):
            for r in range(rows):
                self.pane(dx - pier, dy - band, u - w / 2 + pier / 2 + dx * (c + .5), y0 + band / 2 + dy * (r + .5), .004)
        for c in range(cols + 1):
            self.block(name, pier, y1 - y0, depth, u - w / 2 + pier / 2 + dx * c, (y0 + y1) / 2, depth / 2)
        for r in range(rows + 1):
            d = depth - sink
            self.block(spandrel or name, w, band, d, u, y0 + band / 2 + dy * r, d / 2)


class Block:
    """네 벽을 가진 상자. angle만큼 돌려 놓을 수 있다."""

    def __init__(self, name, w, y0, y1, d, x, z, angle=0):
        self.w, self.d = w, d
        self.mid = Wall(x, 0, z, angle)
        if name:
            self.mid.block(name, w, y1 - y0, d, 0, (y0 + y1) / 2, 0)
        side = lambda u, n, turn: Wall(*self.mid.at(u, 0, n), angle + turn)
        self.front, self.back = side(0, d / 2, 0), side(0, -d / 2, math.pi)
        self.right, self.left = side(w / 2, 0, math.pi / 2), side(-w / 2, 0, -math.pi / 2)
        self.walls = ((self.front, w), (self.right, d), (self.back, w), (self.left, d))


def lathe(name, rings, x, z, seg=24, smooth=True):
    """(반지름, 높이) 목록을 돌려 만든 면."""
    p = [(x + r * math.sin(i / seg * math.tau), y, z + r * math.cos(i / seg * math.tau)) for r, y in rings for i in range(seg)]
    f = [(seg * j + i, seg * j + (i + 1) % seg, seg * j + seg + (i + 1) % seg, seg * j + seg + i)
         for j in range(len(rings) - 1) for i in range(seg)]
    add(name, p, f, smooth=smooth, core=(x, (rings[0][1] + rings[-1][1]) / 2 - .001, z))


def shrub(name, r, x, y, z, leaves=54, tall=.8, size=.040):
    """어두운 속에 잎을 한 장씩 붙인 둥근 관목. name-light 재질이 있으면 잎을 섞어 쓴다."""
    lathe(name, [(r * .86 * math.cos(t), y + r * tall * .86 * math.sin(t)) for t in (-.9, -.3, .3, .9, 1.5)], x, z, 8)
    rng = random.Random(round(x * 977 + z * 131 + r * 53))
    light = name + '-light' if name + '-light' in parts else name
    for i in range(leaves):
        a, t = rng.uniform(0, math.tau), math.asin(rng.uniform(-.55, 1))
        n = (math.cos(a) * math.cos(t), math.sin(t), math.sin(a) * math.cos(t))
        p = [x + r * n[0], y + r * tall * n[1], z + r * n[2]]
        spin, s = rng.uniform(0, math.tau), size * rng.uniform(.7, 1.3)
        e = (-math.sin(a), 0, math.cos(a))
        g = (-math.cos(a) * math.sin(t), math.cos(t), -math.sin(a) * math.sin(t))
        u = [(e[k] * math.cos(spin) + g[k] * math.sin(spin) + n[k] * rng.uniform(-.4, .5)) * s for k in range(3)]
        w = [(g[k] * math.cos(spin) - e[k] * math.sin(spin)) * s * .6 for k in range(3)]
        add(light if i % 2 else name, [tuple(p[k] + q * u[k] + m * w[k] + n[k] * .006 for k in range(3)) for q, m in ((-1, 0), (0, -1), (1, 0), (0, 1))],
            [(0, 1, 2, 3)], aim=n)


def roof(W, D, h, gt, cx, y0, cz, wall, lift, ridge, turn=False, emblem=False, rows=7, pitch=.076):
    """팔작지붕(tile·ridge·cap·bracket·trim·gable 재질을 쓴다). 용마루는 X축, turn이면 Z축. wall은 (폭, 깊이, 벽 윗면 높이)."""
    hw, hd = W / 2, D / 2
    rh = hw - hd * (1 - gt)

    def put(p):
        x, y, z = p
        return (cx + z, y0 + y, cz + x) if turn else (cx + x, y0 + y, cz + z)

    def rise(t):
        return h * (.62 * (1 - t) ** 1.9 + .38 * (1 - t))

    def curl(x, z):
        return lift * (abs(x) / hw) ** 5 * (abs(z) / hd) ** 4

    def front(x, t, s):
        z = s * hd * t
        return x, rise(t) + curl(x, z), z

    def side(z, t, s):
        x = s * (rh + (t - gt) * hd)
        return x, rise(t) + curl(x, z), z

    def slope(half, point, start):
        # 기왓등은 물매 방향으로 나란히 내려가고 추녀에서 잘린다.
        n = round(2 * half / pitch)
        p, bump = 2 * half / n, pitch * .27
        cols = [(-half, 0)]
        for i in range(n):
            c = -half + (i + .5) * p
            cols += [(c - .27 * p, 0), (c - .13 * p, bump), (c + .13 * p, bump), (c + .27 * p, 0)]
        cols.append((half, 0))
        v = []
        for a, up in cols:
            t0 = min(1, start(abs(a)))
            for r in range(rows + 1):
                x, y, z = point(a, t0 + (1 - t0) * r / rows)
                v.append(put((x, y + up, z)))
        m = rows + 1
        add('tile', v, [(i * m + r, i * m + r + 1, (i + 1) * m + r + 1, (i + 1) * m + r)
                        for i in range(len(cols) - 1) for r in range(rows)], smooth=True, aim=(0, 1, 0))

    for s in (-1, 1):
        slope(hw, lambda x, t, s=s: front(x, t, s), lambda x: max(0, gt + (x - rh) / hd) if x > rh else 0)
        slope(hd, lambda z, t, s=s: side(z, t, s), lambda z: max(gt, z / hd))

    # 박공벽: 지붕면 안쪽으로 들인 삼각벽과 원형 장식
    for s in (-1, 1):
        gx, n = s * (rh - .05), 12
        top = [(gx, rise(abs(i / n)) - .01, i / n * hd) for i in range(-n, n + 1) if abs(i / n) <= gt + .02]
        low = rise(gt) - .05
        v = [put(p) for p in top] + [put((gx, low, p[2])) for p in top]
        k = len(top)
        outward = (0, 0, s) if turn else (s, 0, 0)
        add('gable', v, [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)], aim=outward)
        if emblem:
            r, cy = h * .115, low + (h - low) * .40
            ring = [put((gx + s * .014, cy + r * math.sin(a / 18 * math.tau), r * math.cos(a / 18 * math.tau)))
                    for a in range(18)]
            add('emblem', ring, [tuple(range(18))], aim=outward)

    # 처마 끝 막새 띠와 처마 밑면
    edge = lambda k: [front(-hw + 2 * hw * i / k, 1, 1) for i in range(k + 1)]
    edge_side = lambda k, s: [side(-hd + 2 * hd * i / k, 1, s) for i in range(k + 1)]
    ww, wd, wy = wall
    wy -= y0
    for s in (-1, 1):
        lines = [[(x, y, s * abs(z)) for x, y, z in edge(28)], edge_side(18, s)]
        for j, line in enumerate(lines):
            sweep('ridge', [put((x, y - .015, z)) for x, y, z in line], .045 * ridge, .03, .035)
            inner = [(max(-ww / 2, min(ww / 2, x)), wy, max(-wd / 2, min(wd / 2, z))) for x, y, z in line]
            v = [put((x, y - .045, z)) for x, y, z in line] + [put(p) for p in inner]
            m = len(line)
            add('bracket', v, [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], aim=(0, -1, 0))
            half = hw if j == 0 else hd
            count = round(2 * half / .115)
            for i in range(1, count):       # 서까래
                a = -half + 2 * half * i / count
                e = front(a, 1, s) if j == 0 else side(a, 1, s)
                b = (max(-ww / 2, min(ww / 2, e[0])), wy, max(-wd / 2, min(wd / 2, e[2])))
                e = (e[0] * .985, e[1] - .055, e[2] * .985)
                sweep('trim', [put((b[0], b[1] - .012, b[2])), put(e)], .034, .012, .03)

    # 흰 양성 마루와 위의 어두운 기와 갓
    def white(pts, w, up):
        sweep('ridge', [put(p) for p in pts], w * ridge, up * ridge, .03)
        sweep('cap', [put((x, y + up * ridge, z)) for x, y, z in pts], w * ridge * 1.15, .022 * ridge)

    white([(x * rh, h + .035 * h * abs(x) ** 3, 0) for x in [i / 10 - 1 for i in range(21)]], .10, .135)
    for a in (-1, 1):
        for s in (-1, 1):
            white([front(a * rh, i / 10 * gt, s) for i in range(11)], .085, .075)
            hip = [gt + (1 - gt) * i / 8 for i in range(9)]
            white([(a * (rh + (t - gt) * hd), rise(t) + curl(rh + (t - gt) * hd, hd * t), s * hd * t)
                   for t in hip], .08, .07)
        # 용마루 끝 취두
        k = ridge
        x, y = a * rh, h * 1.035
        prof = [(-.075, -.03), (.055, -.03), (.06, .16), (.035, .245), (-.03, .235), (.0, .185), (-.07, .15)]
        v = [put((x + a * px * k, y + py * k, q * .06 * k)) for q in (-1, 1) for px, py in prof]
        m = len(prof)
        add('cap', v, [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))]
            + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)],
            core=tuple(sum(p[c] for p in v) / len(v) for c in range(3)))


def brackets(w, d, x, y, z, h, step):
    """공포: 위로 갈수록 내미는 세 단."""
    n, m = round(w / step), round(d / step)
    spots = [(x - w / 2 + w * i / n, z + s * d / 2, 0, s) for s in (-1, 1) for i in range(n + 1)]
    spots += [(x + s * w / 2, z - d / 2 + d * i / m, s, 0) for s in (-1, 1) for i in range(1, m)]
    for px, pz, nx, nz in spots:
        for k in range(3):
            out = .04 + .05 * k
            wide = .045 + .022 * k
            box('bracket' if k < 2 else 'trim', wide if nz else out, h * .27, out if nz else wide,
                px + nx * out / 2, y + h * (.17 + .33 * k), pz + nz * out / 2)


def linear(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c] + [1]


def export(filename, smooth_shade=(), no_shade=()):
    """구석 그늘을 굽고 assets/models에 GLB로 내보낸다. smooth_shade 재질은 그늘을 꼭짓점마다 하나만 둔다.
    no_shade는 모서리 값만으로 벽 전체가 어두워지는 큰 상자용 재질이다."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for old in [*bpy.data.meshes, *bpy.data.materials]:   # 다시 실행해도 재질 이름에 .001이 붙지 않게 비운다
        bpy.data.batch_remove([old])
    objects = []
    for name, (V, F, U, S) in parts.items():
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(V, [], F)
        if name.startswith(('glass', 'frieze')):
            uv = mesh.uv_layers.new(name='UVMap')
            for i, c in enumerate(c for face in U for c in face):
                uv.data[i].uv = c
        mesh.polygons.foreach_set('use_smooth', S)
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = linear(COLORS[name][0])
        shader.inputs['Roughness'].default_value = COLORS[name][1]
        mesh.materials.append(mat)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        objects.append(obj)

    # 구석 그늘(AO)을 꼭짓점 색으로 굽는다: 처마 밑과 기둥 뒤가 자연스럽게 어두워진다
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    if scene.world is None:
        scene.world = bpy.data.worlds.new('World')
    scene.world.light_settings.distance = .55
    baked = [o for o in objects if not o.name.startswith(('glass', 'frieze', 'dark', 'lamp', 'pane')) and o.name not in no_shade]
    for o in baked:
        layer = o.data.color_attributes.new('ao', 'BYTE_COLOR', 'POINT' if o.name in smooth_shade else 'CORNER')
        o.data.color_attributes.active_color = layer
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for c in layer.data:            # 완전한 검정은 피한다
            k = .5 + .5 * c.color[0]
            c.color = (k, k, k, 1)

    out = os.path.join(ROOT, 'assets/models', filename)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True,
                              export_vertex_color='ACTIVE', export_animations=False,
                              export_meshopt_compression_enable=True)
    return {'tris': sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons), 'bytes': os.path.getsize(out)}


def export_painted(filename, distance=.4, plain=()):
    """재질 이름이 '물체|색'인 조각들을 물체마다 한 덩어리로 합치고, 색과 구석 그늘을 꼭짓점 색에 담는다.
    작은 조각이 많은 모형을 물체마다 한 번에 그릴 수 있다. plain은 그늘을 굽지 않는 색이다."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.world = scene.world or bpy.data.worlds.new('World')
    scene.world.light_settings.distance = distance
    mat = bpy.data.materials.new('paint')
    mat.use_nodes = True
    next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Roughness'].default_value = .8
    groups = {}
    for key in parts:
        groups.setdefault(key.split('|')[0], []).append(key)
    objects = []
    for name, keys in groups.items():
        V, F, S, C = [], [], [], []
        for key in keys:
            v, f, _, s = parts[key]
            F += [[i + len(V) for i in face] for face in f]
            V += v
            S += s
            C += [(linear(COLORS[key]), key.split('|')[1] in plain)] * len(f)
        if not F:
            continue
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(V, [], F)
        mesh.polygons.foreach_set('use_smooth', S)
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        objects.append((obj, C))
    for obj, C in objects:
        mesh = obj.data
        for other, _ in objects:           # 겹쳐 놓인 다른 물체의 그늘이 섞이지 않게 한다
            other.hide_render = other is not obj
        layer = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        mesh.color_attributes.active_color = layer
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for face, (color, flat) in zip(mesh.polygons, C):
            for i in face.loop_indices:
                k = 1 if flat else .42 + .58 * layer.data[i].color[0]
                layer.data[i].color = (color[0] * k, color[1] * k, color[2] * k, 1)
    out = os.path.join(ROOT, 'assets/models', filename)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True,
                              export_vertex_color='ACTIVE', export_animations=False)
    return {'tris': sum(len(p.vertices) - 2 for o, _ in objects for p in o.data.polygons), 'bytes': os.path.getsize(out)}
