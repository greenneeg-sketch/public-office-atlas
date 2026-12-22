"""백악관 본관 모델(북쪽 정면). assets/models/whitehouse.glb를 만든다.

실행: Blender --background --python scripts/blender/whitehouse.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/whitehouse.glb assets/models/whitehouse.glb
비율은 북쪽 정면 사진에서 쟀다: 창 11칸, 앞 기둥 4개, 1층 창 위의 삼각·활꼴 장식.
옥상 바닥 2.37은 옥상 대결과 깃대가 딛는 높이라 바꾸지 않는다.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import add, begin, box, column, export, sweep

begin({
    'stone': ('#f1eee4', .9), 'trim': ('#fbf9f2', .85), 'roof': ('#b4b5b1', .9), 'dark': ('#2d3033', .7),
    'door': ('#f4f1e8', .7), 'hedge': ('#2f6a42', .95), 'flower': ('#c2352c', .9), 'lamp': ('#d9b566', .5),
    'glass0': ('#33566b', .2), 'glass1': ('#33566b', .2), 'glass2': ('#33566b', .2),
})
W, D = 4.70, 2.55
FLOOR, EAVE, DECK = .20, 1.88, 2.37
count = 0


class Wall:
    """벽 위의 기준점. u는 벽을 따라 오른쪽, v는 위, n은 벽 바깥."""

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
        global count
        count += 1
        p = [self.at(u + a * w / 2, v + b * h / 2, n) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        add('glass%d' % (count * 7 % 3), p, [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]])


def arc(half, rise, v, n=8):
    """활꼴 윤곽: 밑변은 곧고 윗변만 둥글다."""
    r = (half * half + rise * rise) / (2 * rise)
    a = math.asin(half / r)
    return [(r * math.sin(a - 2 * a * i / n), v + rise - r + r * math.cos(a - 2 * a * i / n)) for i in range(n + 1)]


def window(wall, w=.19, h=.38, hood=None):
    """창틀, 받침돌이 달린 창턱, 1층 창 위의 삼각·활꼴 장식."""
    wall.glass(w, h, 0, 0, .012)
    for s in (-1, 1):
        wall.block('trim', .034, h + .05, .036, s * (w / 2 + .015), 0, .014)
        wall.block('trim', .024, .035, .036, s * (w / 2 + .004), -h / 2 - .052, .014)
    wall.block('trim', w + .10, .034, .046, 0, h / 2 + .018, .016)
    wall.block('trim', w + .11, .028, .060, 0, -h / 2 - .022, .022)
    if hood:
        half, base = w / 2 + .075, h / 2 + .065
        wall.block('trim', 2 * half, .020, .075, 0, base, .030)
        for s in (-1, 1):
            wall.block('trim', .026, .055, .045, s * (half - .025), base - .035, .018)
        if hood == 'tri':
            wall.prism('trim', [(-half, base), (half, base), (0, base + .078)], -.01, .040)
            for s in (-1, 1):
                wall.prism('trim', [(0, base + .070), (s * half, base), (s * (half + .012), base + .014),
                                    (0, base + .094)], -.01, .070)
        else:
            top = arc(half, .062, base)
            wall.prism('trim', top, -.01, .040)
            rim = arc(half + .012, .078, base + .004)
            for i in range(len(top) - 1):
                wall.prism('trim', [top[i], top[i + 1], rim[i + 1], rim[i]], -.01, .070)


def baluster_run(wall, u0, u1, v):
    """항아리꼴 난간동자 한 칸."""
    n = max(2, round((u1 - u0) / .058))
    profile = ((0, .013), (.045, .023), (.095, .011), (.145, .017))
    for i in range(n):
        cx, _, cz = wall.at(u0 + (u1 - u0) * (i + .5) / n, 0, 0)
        p = [(cx + r * math.cos(k / 5 * math.tau), wall.o[1] + v + y, cz + r * math.sin(k / 5 * math.tau))
             for y, r in profile for k in range(5)]
        add('trim', p, [(5 * j + k, 5 * j + (k + 1) % 5, 5 * j + 5 + (k + 1) % 5, 5 * j + 5 + k)
                        for j in range(3) for k in range(5)], smooth=True, core=(cx, wall.o[1] + v + .07, cz))


def balustrade(wall, stops, v=2.17):
    """stops마다 받침 기둥을 세우고 사이를 난간동자로 채운다."""
    a, b = stops[0], stops[-1]
    wall.block('stone', b - a, .05, .10, (a + b) / 2, v + .015, 0)
    wall.block('trim', b - a + .02, .034, .11, (a + b) / 2, v + .20, 0)
    for u in stops:
        wall.block('stone', .10, .15, .085, u, v + .11, 0)
    for u0, u1 in zip(stops, stops[1:]):
        baluster_run(wall, u0 + .055, u1 - .055, v + .04)


def dentils(wall, a, b, v, n, size=.032, step=.072):
    k = round((b - a) / step)
    for i in range(k + 1):
        wall.block('trim', size, size, .045, a + (b - a) * i / k, v, n)


def ionic(x, z, y0, y1, r=.075, turn=0):
    """매끈한 몸통, 둥근 주초, 양쪽 소용돌이가 있는 이오니아식 주두."""
    box('trim', r * 2.7, .035, r * 2.7, x, y0 + .0175, z)
    column('trim', r * 1.25, r * 1.18, .035, x, y0 + .035, z, 16)
    column('trim', r, r * .84, y1 - y0 - .15, x, y0 + .07, z, 16)
    w = Wall(x, y1 - .062, z, turn)
    for s in (-1, 1):
        ring = [(s * r * .98 + r * .36 * math.cos(k / 8 * math.tau), r * .36 * math.sin(k / 8 * math.tau)) for k in range(8)]
        w.prism('trim', ring, -r * .95, r * .95)
    w.block('trim', r * 1.9, .040, r * 1.7, 0, .010, 0)
    w.block('trim', r * 2.55, .026, r * 2.3, 0, .043, 0)


front, back = Wall(0, 0, D / 2), Wall(0, 0, -D / 2, math.pi)
sides = [Wall(W / 2, 0, 0, math.pi / 2), Wall(-W / 2, 0, 0, -math.pi / 2)]

# 몸체, 기단, 처마
box('stone', W, 2.0, D, 0, 1.12, 0)
box('trim', W + .08, .14, D + .08, 0, .13, 0)
for grow, y, h in ((.035, 1.74, .022), (.05, EAVE + .02, .035), (.17, EAVE + .115, .04), (.21, EAVE + .15, .03)):
    box('trim', W + 2 * grow, h, D + 2 * grow, 0, y, 0)
box('stone', W + .04, .16, D + .04, 0, 2.11, 0)
for wall, half in ((front, W / 2), (back, W / 2), (sides[0], D / 2), (sides[1], D / 2)):
    dentils(wall, -half - .06, half + .06, EAVE + .067, .075)

# 옥상: 난간 안쪽의 한 단 높은 바닥과 굴뚝
box('stone', W - .42, .22, D - .42, 0, DECK - .115, 0)
box('roof', W - .46, .012, D - .46, 0, DECK - .006, 0)
for s in (-1, 1):
    box('stone', .30, .52, .30, s * 1.55, 2.62, -.55)
    box('trim', .39, .05, .39, s * 1.55, 2.88, -.55)
    box('trim', .34, .04, .34, s * 1.55, 2.925, -.55)
    for k in (-1, 1):
        column('dark', .035, .03, .07, s * 1.55 + k * .07, 2.94, -.55, 8)

# 북쪽 정면: 창 11칸
SIDE = (.98, 1.33, 1.68, 2.03)
for s in (-1, 1):
    for i, x in enumerate(SIDE):
        window(Wall(s * x, 1.36, D / 2))
        window(Wall(s * x, .66, D / 2), hood='tri' if i % 2 == 0 else 'arc')
    window(Wall(s * .43, 1.36, D / 2))
    window(Wall(s * .43, .66, D / 2), hood='arc')
    balustrade(Wall(0, 0, D / 2 + .02), sorted(s * x for x in (.86, 1.155, 1.505, 1.855, 2.32)))
window(Wall(0, 1.36, D / 2))

# 정문: 부채꼴 채광창과 옆창
door = Wall(0, FLOOR, D / 2)
door.block('trim', .50, .74, .030, 0, .37, .012)
door.block('door', .21, .56, .030, 0, .29, .032)
for v in (.17, .41):
    for s in (-1, 1):
        door.block('trim', .070, .17, .012, s * .048, v, .050)
for s in (-1, 1):
    door.glass(.075, .50, s * .178, .30, .031)
fan = [(.20 * math.cos(k / 12 * math.pi), .60 + .17 * math.sin(k / 12 * math.pi)) for k in range(13)]
door.prism('dark', fan, .0, .034)
for k in range(1, 6):
    a = k / 6 * math.pi
    door.prism('trim', [(.018 * math.cos(a) - .004 * math.sin(a), .60 + .018 * math.sin(a) + .004 * math.cos(a)),
                        (.018 * math.cos(a) + .004 * math.sin(a), .60 + .018 * math.sin(a) - .004 * math.cos(a)),
                        (.195 * math.cos(a) + .004 * math.sin(a), .60 + .165 * math.sin(a) - .004 * math.cos(a)),
                        (.195 * math.cos(a) - .004 * math.sin(a), .60 + .165 * math.sin(a) + .004 * math.cos(a))], .03, .042)

# 현관 포치: 앞 기둥 4개, 옆 기둥, 매달린 등, 삼각 지붕
PZ, PW = 2.02, .80
box('stone', 1.90, .20, .98, 0, .10, 1.74)
for x in (-.76, -.255, .255, .76):
    ionic(x, PZ, FLOOR, EAVE)
for s in (-1, 1):
    ionic(s * .76, 1.62, FLOOR, EAVE, turn=math.pi / 2)
    box('trim', .13, EAVE - FLOOR, .035, s * .76, (EAVE + FLOOR) / 2, D / 2 + .012)
depth = PZ + .09 - D / 2
porch = Wall(0, 0, PZ + .09)
box('stone', 2 * PW + .10, .115, depth, 0, EAVE + .05, D / 2 + depth / 2)
box('trim', 2 * PW + .13, .020, depth + .015, 0, EAVE + .018, D / 2 + depth / 2)
for s in (-1, 1):
    dentils(Wall(s * (PW + .05), 0, D / 2 + depth / 2, s * math.pi / 2), -depth / 2 + .1, depth / 2, EAVE + .125, .022)
dentils(porch, -PW - .04, PW + .04, EAVE + .125, .022)
box('trim', 2 * PW + .27, .035, depth + .085, 0, EAVE + .155, D / 2 + depth / 2 + .0425)
base, apex, half = EAVE + .172, 2.60, PW + .135
porch.prism('stone', [(-half + .10, base), (half - .10, base), (0, apex - .05)], -depth - .55, .0)
for s in (-1, 1):
    porch.prism('trim', [(0, apex - .045), (s * half, base), (s * half, base + .035), (0, apex)], -depth - .55, .085)
    n = 11
    for i in range(1, n):
        t = i / n
        porch.block('trim', .030, .030, .05, s * half * t, base + (apex - .068 - base) * (1 - t) - .006, .022)
column('dark', .006, .006, EAVE - 1.13, 0, 1.13, 1.68, 6)
for y, r0, r1, h, name in ((.93, .045, .062, .15, 'lamp'), (.905, .030, .060, .025, 'dark'), (1.08, .070, .018, .055, 'dark')):
    column(name, r0, r1, h, 0, y, 1.68, 6)
for k in range(6):
    a = k / 6 * math.tau
    sweep('dark', [(.047 * math.cos(a), .925, 1.68 + .047 * math.sin(a)), (.066 * math.cos(a), 1.085, 1.68 + .066 * math.sin(a))], .010, .008)

# 옆면
for wall in sides:
    x, _, z = wall.o
    a = math.pi / 2 if x > 0 else -math.pi / 2
    for i in range(4):
        window(Wall(x, 1.50, -.93 + .62 * i, a), h=.34)
    balustrade(Wall(x + (.02 if x > 0 else -.02), 0, 0, a), [-1.275, -.77, -.26, .26, .77, 1.275])

# 남쪽: 둥글게 나온 현관과 발코니
BOW, COL = .66, .90
pt = lambda r, a: (r * math.sin(a), -D / 2 - r * math.cos(a) * .92)


def half_disc(name, r, y0, y1, n=24):
    ring = [pt(r, -math.pi / 2 + math.pi * i / n) for i in range(n + 1)]
    m = len(ring)
    p = [(x, y, z) for y in (y0, y1) for x, z in ring]
    add(name, p, [tuple(range(m)), tuple(range(m, 2 * m))] + [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)],
        core=(0, (y0 + y1) / 2, -D / 2 - r * .3))


half_disc('stone', BOW, .06, EAVE + .1)
half_disc('stone', COL + .12, .06, .22)
half_disc('trim', COL + .07, 1.06, 1.11)
half_disc('stone', COL + .09, EAVE, EAVE + .11)
half_disc('trim', COL + .20, EAVE + .11, EAVE + .17)
half_disc('stone', COL + .09, EAVE + .17, 2.19)
half_disc('trim', COL + .12, 2.35, 2.385)
for i in range(6):
    a = -math.pi / 2 + math.pi * (i + .5) / 6
    x, z = pt(COL, a)
    ionic(x, z, .22, EAVE, r=.058, turn=math.pi - a)
for i in range(3):
    a = -.95 + .95 * i
    x, z = pt(BOW, a)
    for y, h in ((.64, .50), (1.45, .44)):
        window(Wall(x, y, z, math.pi - a), h=h)
for i in range(37):                     # 발코니와 지붕의 둥근 난간
    a = -math.pi / 2 + math.pi * i / 36
    x, z = pt(COL + .055, a)
    column('dark', .005, .005, .15, x, 1.11, z, 4)
    column('trim', .020, .014, .16, x, 2.19, z, 5)
rail = [pt(COL + .055, -math.pi / 2 + math.pi * i / 24) for i in range(25)]
sweep('dark', [(x, 1.26, z) for x, z in rail], .016, .012)
for s in (-1, 1):
    for i, x in enumerate((1.25, 1.62, 1.99)):
        window(Wall(s * x, 1.36, -D / 2, math.pi))
        window(Wall(s * x, .66, -D / 2, math.pi), hood='arc' if i % 2 else 'tri')
    balustrade(Wall(0, 0, -D / 2 - .02, math.pi), sorted(s * x for x in (1.06, 1.435, 1.805, 2.32)))

# 동·서 연결 회랑
for s in (-1, 1):
    cx = s * 2.95
    box('stone', 1.10, .90, 1.50, cx, .57, -.20)
    box('trim', 1.20, .10, 1.80, cx, .11, -.15)
    box('trim', 1.24, .06, 1.84, cx, 1.04, -.15)
    box('trim', 1.30, .03, 1.90, cx, 1.085, -.15)
    box('roof', 1.14, .012, 1.74, cx, 1.105, -.15)
    dentils(Wall(cx, 0, .75), -.56, .56, .995, .0)
    for i in range(5):
        column('trim', .036, .031, .84, cx - .50 + .25 * i, .16, .68, 10)
        box('trim', .085, .025, .085, cx - .50 + .25 * i, .995, .68)
    for i in range(4):
        window(Wall(cx - .375 + .25 * i, .62, .55), w=.12, h=.46)
        window(Wall(cx - .375 + .25 * i, .62, -.95, math.pi), w=.12, h=.46)
    for i in range(3):
        window(Wall(s * 3.50, .62, -.65 + .45 * i, s * math.pi / 2), w=.16, h=.46)

# 정면 화단: 낮은 산울타리와 붉은 꽃
for s in (-1, 1):
    for i in range(8):
        x, z, top = s * (1.12 + .165 * i), 1.45, .215 + .025 * (i * 5 % 3)
        rings = [(.115, .05), (.135, .12), (.105, top - .03), (.04, top)]
        p = [(x + r * math.cos(k / 9 * math.tau), y, z + r * math.sin(k / 9 * math.tau)) for r, y in rings for k in range(9)]
        add('hedge', p, [(9 * j + k, 9 * j + (k + 1) % 9, 9 * j + 9 + (k + 1) % 9, 9 * j + 9 + k)
                         for j in range(3) for k in range(9)] + [tuple(range(27, 36))], smooth=True, core=(x, .1, z))
    box('flower', 1.36, .045, .07, s * 1.70, .075, 1.615)

print(export('whitehouse.glb', no_shade=('stone', 'roof')))
