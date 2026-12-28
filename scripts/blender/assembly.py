"""국회의사당 본관 모델. assets/models/assembly.glb를 만든다.

실행: Blender --background --python scripts/blender/assembly.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/assembly.glb assets/models/assembly.glb
정면 사진에서 확인한 모습: 팔각기둥 24개(앞 8개), 얇고 넓은 지붕, 안으로 물러난 격자 창 벽,
가운데 어두운 청동 격자와 유리 현관, 밝은 민트색 돔. 가운데(x=0)를 갈라 여는 장면에도 쓴다.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Wall, add, begin, box, export

begin({
    'stone': ('#e9e6dc', .9), 'trim': ('#f6f3ea', .85), 'wall': ('#dedace', .9), 'roof': ('#b9bab4', .92),
    'bronze': ('#7d6a52', .6), 'lattice': ('#a08a6c', .55), 'dark': ('#24292b', .7), 'dome': ('#9cc9b6', .62), 'rib': ('#86b5a3', .6),
    'glass0': ('#33566b', .2), 'glass1': ('#33566b', .2), 'glass2': ('#33566b', .2),
})
FLOOR, SOFFIT, ROOF = .28, 2.20, 2.60
BW, BD, BZ = 5.16, 2.12, -.16          # 안쪽 건물
CZ = -.35                              # 돔 가운데
SPACING = 5.91 / 7                     # 앞 기둥 간격


def octagon(name, rings, x, z):
    """높이별 반지름으로 팔각 기둥을 만든다. 평평한 면이 정면을 본다."""
    p = [(x + r / math.cos(math.pi / 8) * math.cos(math.pi / 8 + i * math.pi / 4), y,
          z + r / math.cos(math.pi / 8) * math.sin(math.pi / 8 + i * math.pi / 4)) for r, y in rings for i in range(8)]
    n = len(rings)
    add(name, p, [(8 * j + i, 8 * j + (i + 1) % 8, 8 * j + 8 + (i + 1) % 8, 8 * j + 8 + i)
                  for j in range(n - 1) for i in range(8)], core=(x, (rings[0][1] + rings[-1][1]) / 2, z))


# 기단
box('stone', 6.6, .20, 3.2, 0, .10, 0)
box('trim', 6.46, .08, 3.06, 0, .24, 0)
for s in (-1, 1):                      # 기단 폭 전체로 이어지는 앞 계단. 가운데는 현관 계단(entrances.glb)이 있다
    for top, z in ((.186, 1.77), (.093, 1.94)):
        box('trim', 1.80, .030, z - 1.55, s * 2.40, top - .015, (z + 1.55) / 2)
        box('stone', 1.80, top - .03, z - 1.57, s * 2.40, (top - .03) / 2, (z + 1.53) / 2)
    box('stone', .10, .30, .46, s * 3.35, .15, 1.76)
    box('trim', .13, .03, .49, s * 3.35, .315, 1.76)

# 팔각기둥 24개
spots = [((i - 3.5) * SPACING, z) for z in (-1.50, 1.41) for i in range(8)]
spots += [(x, -1.03 + i * .66) for x in (-2.955, 2.955) for i in range(4)]
for x, z in spots:
    octagon('trim', [(.155, FLOOR), (.155, FLOOR + .05), (.120, FLOOR + .07), (.100, SOFFIT - .10),
                     (.150, SOFFIT - .03), (.150, SOFFIT + .01)], x, z)

# 안쪽 건물: 기둥 사이마다 세 줄씩, 다섯 층의 창
box('wall', BW, SOFFIT - FLOOR, BD, 0, (SOFFIT + FLOOR) / 2, BZ)
ROWS, LOW, STORY = 5, .42, .335


def windows(wall, width, bays, skip=()):
    bay = width / bays
    for b in range(bays):
        u0 = -width / 2 + bay * (b + .5)
        if b in skip:
            continue
        for k in range(3):
            u = u0 + (k - 1) * bay * .285
            for r in range(ROWS):
                wall.glass(bay * .215, STORY * .60, u, LOW + STORY * (r + .5), .006)
        for k in range(4):                              # 창 사이 세로 살
            wall.block('trim', bay * .055, SOFFIT - FLOOR - .10, .045, u0 + (k - 1.5) * bay * .285,
                       (SOFFIT + FLOOR) / 2, .022)
        for r in range(ROWS + 1):                       # 층마다 가로 띠
            wall.block('stone', bay * .90, STORY * .17, .028, u0, LOW + STORY * r, .014)
    for b in range(bays + 1):                           # 기둥 자리의 넓은 벽기둥
        wall.block('stone', bay * .13, SOFFIT - FLOOR, .07, -width / 2 + bay * b, (SOFFIT + FLOOR) / 2, .03)


front = Wall(0, 0, BZ + BD / 2)
back = Wall(0, 0, BZ - BD / 2, math.pi)
windows(front, BW, 7, skip=(3,))
windows(back, BW, 7)
for s in (-1, 1):
    windows(Wall(s * BW / 2, 0, BZ, s * math.pi / 2), BD, 3)

# 가운데: 청동 격자와 유리 현관
bay = BW / 7
front.block('bronze', bay * .88, 1.24, .03, 0, 1.55, .012)
for i in range(9):
    front.block('lattice', .014, 1.24, .05, (i - 4) * bay * .105, 1.55, .025)
for i in range(11):
    front.block('lattice', bay * .88, .014, .05, 0, .95 + i * .12, .025)
front.block('trim', bay * 1.10, .07, .34, 0, .90, .15)           # 현관 차양
front.block('dark', bay * .92, .58, .02, 0, FLOOR + .29, .008)
for i in range(4):
    front.glass(bay * .19, .48, (i - 1.5) * bay * .225, FLOOR + .27, .022)
for s in (-1, 1):
    front.block('trim', .05, .60, .30, s * bay * .50, FLOOR + .30, .14)

# 처마 밑: 기둥을 잇는 보와 우물 천장
for z in (-1.50, 1.41):
    box('stone', 6.10, .10, .13, 0, SOFFIT + .05, z)
for x in (-2.955, 2.955):
    box('stone', .13, .10, 2.91, x, SOFFIT + .05, -.045)
for i in range(29):                                              # 앞뒤 천장 갈비
    for z in (1.12, -1.33):
        box('stone', .035, .06, .50 if z > 0 else .30, (i - 14) * SPACING / 4, SOFFIT + .06, z)

# 지붕: 아래가 살짝 좁은 얇은 판
W, D, RZ = 6.90, 3.50, -.05


def slab(name, w0, d0, y0, w1, d1, y1):
    p = [(a * w / 2, y, RZ + c * d / 2) for w, d, y in ((w0, d0, y0), (w1, d1, y1)) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    add(name, p, [(0, 1, 2, 3), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)],
        core=(0, (y0 + y1) / 2, RZ))


slab('stone', 6.50, 3.12, SOFFIT + .09, W - .06, D - .06, SOFFIT + .20)
slab('trim', W, D, SOFFIT + .20, W, D, ROOF - .03)
box('roof', W - .16, .02, D - .16, 0, ROOF - .025, RZ)
for z in (RZ - D / 2 + .035, RZ + D / 2 - .035):
    box('trim', W, .05, .07, 0, ROOF - .005, z)
for x in (-W / 2 + .035, W / 2 - .035):
    box('trim', .07, .05, D, x, ROOF - .005, RZ)
for i in range(1, 28):                                           # 처마 돌판 이음매
    for s in (-1, 1):
        box('roof', .010, .15, .006, (i / 28 - .5) * W, SOFFIT + .285, RZ + s * (D / 2 + .001))
for i in range(1, 14):
    for s in (-1, 1):
        box('roof', .006, .15, .010, s * (W / 2 + .001), SOFFIT + .285, RZ + (i / 14 - .5) * D)

# 돔: 낮은 받침, 채광창 띠, 갈비가 있는 돔
SEG = 72


def lathe(name, rings, smooth=True):
    p = [(r * math.sin(i / SEG * math.tau), y, CZ + r * math.cos(i / SEG * math.tau)) for r, y in rings for i in range(SEG)]
    f = [(SEG * j + i, SEG * j + (i + 1) % SEG, SEG * j + SEG + (i + 1) % SEG, SEG * j + SEG + i)
         for j in range(len(rings) - 1) for i in range(SEG)]
    add(name, p, f, smooth=smooth, core=(0, 1.6, CZ))


def ring(name, r, y0, y1):
    lathe(name, [(r, y0), (r, y1)])
    lathe(name, [(r, y1), (r - .16, y1 + .001)], smooth=False)


ring('stone', 1.50, ROOF - .03, ROOF + .07)
ring('wall', 1.38, ROOF + .07, ROOF + .25)
for i in range(24):
    a = (i + .5) / 24 * math.tau
    w = Wall(1.385 * math.sin(a), 0, CZ + 1.385 * math.cos(a), a)
    w.glass(.25, .12, 0, ROOF + .16, .004)
    a = i / 24 * math.tau
    Wall(1.385 * math.sin(a), 0, CZ + 1.385 * math.cos(a), a).block('trim', .055, .18, .04, 0, ROOF + .16, .01)
ring('trim', 1.45, ROOF + .25, ROOF + .31)
R, H, Y0 = 1.38, .98, ROOF + .31
arch = [(R * math.cos(t * math.pi / 2 / 18), Y0 + H * math.sin(t * math.pi / 2 / 18)) for t in range(18)] + [(.03, Y0 + H)]
lathe('dome', arch)
for i in range(24):                                              # 동판 이음 갈비
    a = i / 24 * math.tau
    s, c = math.sin(a), math.cos(a)
    p = []
    for t, (r, y) in enumerate(arch[:-1]):
        for side, lift in ((-1, -.004), (-1, .016), (1, .016), (1, -.004)):
            e = t * math.pi / 2 / 18
            rr, half = r + lift * math.cos(e), .012 * (.35 + .65 * r / R)
            p.append((rr * s + side * half * c, y + lift * math.sin(e), CZ + rr * c - side * half * s))
    m = len(arch) - 1
    f = [(4 * j + k, 4 * j + k + 1, 4 * j + 5 + k, 4 * j + 4 + k) for j in range(m - 1) for k in range(3)]
    core = [tuple(sum(p[q][n] for q in range(4 * j, 4 * j + 8)) / 8 - (0, .01, 0)[n] for n in range(3))
            for j in range(m - 1) for _ in range(3)]
    add('rib', p, f, core=core)
lathe('rib', [(.15, Y0 + H - .012), (.14, Y0 + H + .025), (.02, Y0 + H + .04)])

print(export('assembly.glb', smooth_shade=('dome', 'rib'), no_shade=('roof',)))
