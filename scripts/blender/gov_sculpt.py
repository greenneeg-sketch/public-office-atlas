"""서울섬의 동상과 석상. 몸을 이루는 덩어리를 겹쳐 놓고 한 살로 합친 뒤(복셀 리메시) 주름을 새기고 필요한 만큼만 남긴다.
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


def curtain(rows, a0, a1, thick, n=26):
    """뒤를 두르는 휘장. rows는 (y, z, 반너비, 반두께), 각은 앞(+z)이 0도, 시계 반대쪽으로 센다"""
    V = []; m = 2 * (n + 1)
    for y, z, rx, rz in rows:
        for k, order in ((1, range(n + 1)), (0, range(n, -1, -1))):
            for i in order:
                a = math.radians(a0 + (a1 - a0) * i / n); V.append((math.sin(a) * (rx + thick * k), y, z + math.cos(a) * (rz + thick * k)))
    F = [[r * m + i, (r + 1) * m + i, (r + 1) * m + (i + 1) % m, r * m + (i + 1) % m] for r in range(len(rows) - 1) for i in range(m)]
    for r in (0, len(rows) - 1): F += [[r * m + i, r * m + i + 1, r * m + m - 2 - i, r * m + m - 1 - i] for i in range(n)]
    return V, F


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


bump = lambda d, r: math.exp(-(d / r) ** 2)


def admiral(put, at, size, fine):
    """충무공 이순신 장군상: 투구와 두정갑, 오른손에 세워 든 긴 칼, 허리에 얹은 왼손. 키를 1로 놓고 빚는다."""
    B = [box(-.23, .23, 0, .045, -.19, .20),
         rings([(0, .04, 0, .212, .172), (0, .07, 0, .214, .175), (0, .16, 0, .192, .158), (0, .30, 0, .165, .138), (0, .42, 0, .143, .120), (0, .485, 0, .126, .106), (0, .53, 0, .128, .108), (0, .60, .003, .147, .115), (0, .67, .002, .158, .112), (0, .72, -.004, .150, .098), (0, .760, -.008, .100, .076), (0, .80, -.004, .056, .056), (0, .83, 0, .050, .052)], 36),
         curtain([(.215, 0, .196, .164), (.30, 0, .178, .150), (.40, 0, .158, .134), (.475, 0, .134, .114)], 22, 338, .014, 40),                     # 갑옷 자락, 앞이 갈라진다
         rings([(0, .470, 0, .142, .120), (0, .488, 0, .150, .127), (0, .508, 0, .150, .127), (0, .524, 0, .140, .118)], 32), ball((0, .497, .128), (.034, .028, .016)),       # 띠와 고리
         rings([(0, .626, .004, .150, .112), (0, .634, .004, .166, .126), (0, .648, .004, .166, .126), (0, .656, .004, .150, .112)], 32)]
    for k in (-1, 1): B += [ball((k * .165, .700, -.004), (.078, .070, .076)), ball((k * .085, .062, .150), (.046, .034, .085))]                 # 어깨 갑옷과 신
    B += [limb([(-.165, .700, 0), (-.232, .628, .000), (-.262, .598, .040), (-.274, .640, .098)], [.062, .060, .054, .038]), ball((-.262, .600, .035), (.060, .058, .060)), ball((-.282, .655, .112), (.036, .034, .034)),     # 칼을 쥔 오른팔
          limb([(.165, .700, 0), (.248, .632, -.030), (.285, .572, -.028), (.215, .528, .046), (.150, .506, .092)], [.062, .060, .056, .046, .036]), ball((.138, .500, .100), (.036, .030, .032)),                    # 허리에 얹은 왼팔
          limb([(-.250, .05, .118), (-.283, .66, .112), (-.300, .97, .110)], [.018, .019, .017], 10), rings([(-.287, .698, .112, .040, .040), (-.288, .714, .112, .040, .040)], 14), ball((-.301, .985, .110), .023),       # 칼집·날밑·칼자루
          ball((0, .868, .012), (.054, .066, .060)), ball((0, .853, .072), (.011, .018, .012)), ball((0, .880, .060), (.040, .009, .012)), limb([(0, .820, .046), (0, .782, .066), (0, .738, .080)], [.034, .031, .015], 12, .5),       # 얼굴과 수염
          limb([(-.004, .834, .066), (-.040, .815, .062)], [.009, .005], 8), limb([(.004, .834, .066), (.040, .815, .062)], [.009, .005], 8),
          rings([(0, .884, .004, .074, .078), (0, .895, .004, .084, .092), (0, .903, .004, .078, .084), (0, .930, 0, .070, .073), (0, .960, 0, .050, .052), (0, .984, 0, .026, .026), (0, 1.0, 0, .012, .012)], 24),       # 투구
          curtain([(.772, -.012, .132, .112), (.800, -.010, .116, .100), (.850, -.004, .090, .082), (.895, 0, .072, .072)], 48, 312, .013, 28),        # 드림
          limb([(0, .995, 0), (0, 1.05, 0)], [.008, .007], 8), ball((0, 1.018, 0), .016), limb([(0, 1.03, 0), (-.020, 1.055, 0), (-.018, 1.085, 0)], [.006, .006, .003], 8), limb([(0, 1.03, 0), (.020, 1.055, 0), (.018, 1.085, 0)], [.006, .006, .003], 8), limb([(0, 1.04, 0), (0, 1.10, 0)], [.006, .003], 8),       # 삼지창 꼭지
          curtain([(.330, -.030, .100, .150), (.480, -.020, .085, .118), (.600, -.012, .085, .120), (.735, -.010, .070, .098)], 150, 214, .018, 12), ball((.03, .700, -.118), (.040, .030, .020))]                     # 등에 늘어진 띠
    def folds(p, n):
        x, y, z = p; a = math.atan2(x, z)
        if y < .215 and y > .05: return .010 * math.sin(a * 13 + 1.2 * math.sin(y * 30)) * min(1, (.235 - y) / .06)
        if .22 < y < .47 and abs(a) < .37: return .007 * math.sin(a * 26)
        if abs(x) > .19 and .55 < y < .70: return .006 * math.sin((x + y) * 95)
        return 0
    def mail(p):
        x, y, z = p; a = abs(math.atan2(x, z)); r = math.hypot(x, z)
        if .222 < y < .462 and a > .42 and abs(x) < .20 and r > .10 and not (z < -.10 and a > 2.55): return 'mail'
        if y > .655 and .115 < abs(x) < .235 and y < .765: return 'mail'
        if .785 < y < .885 and r > .078 and a > .9: return 'mail'
        return 'bronze'
    carve(put, 'bronze', at, size, B, .0085 if fine else .03, 15000 if fine else 420, folds if fine else None, 2, mail if fine else None)


def king(put, at, size, fine):
    """세종대왕상: 용머리 옥좌에 앉아 오른손을 펴 들고 왼손에 책을 폈다."""
    B = [box(-.35, .35, 0, .13, -.36, .22), box(-.27, .27, 0, .075, .20, .40), box(-.35, .35, .12, .66, -.37, -.28)]
    for k in (-1, 1):
        x0, x1 = sorted((k * .275, k * .35)); B += [box(x0, x1, .12, .47, -.34, .17), box(min(k * .265, k * .36), max(k * .265, k * .36), .45, .49, -.36, .19)]
        B += [limb([(k * .312, .48, .10), (k * .315, .50, .20), (k * .325, .535, .26)], [.030, .034, .022]), ball((k * .322, .535, .235), (.032, .026, .042)), limb([(k * .322, .55, .21), (k * .33, .59, .17)], [.010, .004], 8)]       # 팔걸이 끝의 용머리
        B += [limb([(k * .26, .655, -.325), (k * .38, .655, -.325), (k * .47, .69, -.315)], [.026, .028, .018]), ball((k * .455, .688, -.315), (.040, .027, .028)), limb([(k * .43, .70, -.325), (k * .40, .745, -.335)], [.010, .004], 8)]
        B += [ball((k * .125, .372, .125), (.092, .064, .125)), ball((k * .095, .100, .315), (.048, .032, .072))]                                     # 무릎과 신
    B += [rings([(0, .075, .215, .215, .100), (0, .12, .213, .222, .108), (0, .22, .190, .226, .122), (0, .30, .150, .232, .150), (0, .36, .085, .235, .175), (0, .405, .010, .222, .165), (0, .45, -.070, .190, .140), (0, .54, -.105, .176, .122), (0, .63, -.115, .188, .116), (0, .695, -.120, .186, .102), (0, .735, -.120, .140, .084), (0, .770, -.115, .072, .066), (0, .80, -.108, .060, .058)], 36),
          rings([(0, .488, -.085, .180, .132), (0, .500, -.088, .190, .142), (0, .522, -.092, .190, .142), (0, .534, -.095, .178, .130)], 32),                                                                  # 옥대
          limb([(-.170, .690, -.115), (-.262, .610, -.060), (-.318, .560, .000), (-.368, .628, .062), (-.392, .680, .085)], [.072, .080, .082, .068, .056]), ball((-.318, .515, .010), (.066, .085, .072)),                      # 펴 든 오른팔과 넓은 소매
          limb([(-.392, .690, .088), (-.408, .735, .098)], [.028, .032], 10, .6)]
    for i in range(4): a = -.55 + i * .30; B.append(limb([(-.410 + a * .02, .738, .098), (-.418 + a * .085, .785 - abs(a) * .012, .112), (-.424 + a * .10, .815 - abs(a) * .02, .128)], [.0125, .0115, .008], 8))
    B += [limb([(-.390, .715, .108), (-.372, .745, .136)], [.012, .009], 8),
          limb([(.170, .690, -.115), (.258, .590, -.070), (.282, .505, -.010), (.215, .475, .075), (.165, .485, .120)], [.072, .080, .078, .066, .040]), ball((.255, .455, .030), (.075, .062, .080)), ball((.150, .492, .135), (.034, .026, .034)),       # 책을 든 왼팔
          box(.045, .150, .515, .530, .070, .215, 0), box(.150, .255, .515, .530, .070, .215, 0), ball((.150, .512, .142), (.012, .012, .075)),
          ball((0, .872, -.088), (.072, .088, .080)), ball((0, .852, -.050), (.058, .046, .046)), ball((0, .862, -.004), (.014, .021, .016)), ball((0, .893, -.018), (.050, .009, .014)), limb([(0, .808, -.030), (0, .765, -.010), (0, .705, .002)], [.038, .034, .014], 12, .5)]
    for k in (-1, 1): B += [ball((k * .074, .868, -.090), (.011, .026, .016)), limb([(k * .004, .838, -.010), (k * .040, .818, -.018)], [.009, .005], 8), limb([(k * .034, 1.00, -.150), (k * .050, 1.055, -.168), (k * .046, 1.10, -.170)], [.022, .030, .012], 12, .45)]
    B += [rings([(0, .910, -.088, .076, .084), (0, .920, -.088, .084, .092), (0, .965, -.090, .083, .091), (0, .985, -.094, .076, .083), (0, .995, -.110, .064, .062), (0, 1.045, -.124, .056, .046), (0, 1.075, -.130, .030, .024)], 28)]                 # 익선관
    def folds(p, n):
        x, y, z = p
        if .08 < y < .37 and z > .12 and abs(x) < .24: return .011 * math.sin(x * 52 + 5 * math.sin(y * 7) * x) * min(1, (.39 - y) / .12) * (1 if abs(x) < .2 else .4)
        if y > .57 and y < .70 and z > -.04 and abs(x) < .13:
            r = math.hypot(x, y - .632); return .006 * bump(r - .058, .008) + (.005 * math.sin(math.atan2(y - .632, x) * 5 + r * 130) if r < .052 else 0)       # 가슴의 용무늬
        if abs(x) > .20 and .44 < y < .67 and z > -.12: return .007 * math.sin((x * .8 + y) * 80)
        if abs(x) > .33 and y < .45: return -.006 * bump(math.sin(z * 22), .25) - .006 * bump(math.sin((y - .02) * 21), .22)                             # 옥좌의 칸
        if y < .075 and z > .385: return -.007 * bump(math.sin(x * 23), .22)
        return 0
    carve(put, 'gold', at, size, B, .0088 if fine else .035, 16000 if fine else 420, folds if fine else None, 2)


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
