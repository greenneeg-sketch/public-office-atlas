"""작은 소품: 석등, 공소청 앞 '정의·질서·평화' 조형물, 강가 가로등, 보행로 볼라드.

실행: Blender --background --python scripts/blender/props.py
원점은 모두 바닥 가운데. glow 조각은 지도 코드가 밤에 켜는 재질로 바꾼다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, ball, begin, block, export, hard, lathe, mix, rgb, slab, smooth, tube
from texture import noise

begin({n: (0, 0, 0) for n in ('lantern', 'monument', 'lamppost', 'bollard', 'justice')},
      {'stone': (.9, 0, 0), 'metal': (.45, .15, 0), 'glow': (.5, 0, 1)})
L, PALE, STONE, WORN = 'lantern', '#d5cfbf', '#c5beac', '#a9a392'


def octagon(color, rows, bevel=.006, turn=math.pi / 8, look='stone', joint=L, n=8):
    v = [(r * math.cos(turn + i / n * math.tau), y, r * math.sin(turn + i / n * math.tau)) for r, y in rows for i in range(n)]
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rows) - 1) for i in range(n)]
    f += [tuple(range(n)), tuple((len(rows) - 1) * n + i for i in range(n))]
    hard(joint, look, color, v, f, bevel)


def lotus(y, r, up, petals=8, color=PALE):
    """연꽃잎을 새긴 받침. up이면 위로 핀 꽃, 아니면 엎은 꽃."""
    n, m = petals * 6, 7
    v = []
    for k in range(m):
        t = k / (m - 1)
        for i in range(n):
            p = abs(math.sin(i / 6 * math.pi))
            wide = (.52 + .48 * math.sin(t * math.pi / 2)) if up else (1 - .48 * (1 - math.cos(t * math.pi / 2)))
            q = r * wide * (1 + .07 * p * (1 if .1 < t < .95 else 0))
            a = i / n * math.tau
            v.append((q * math.cos(a), y + .075 * t + .010 * p * (1 if up and k == m - 1 else 0), q * math.sin(a)))
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(m - 1) for i in range(n)]
    f += [tuple(range(n)), tuple((m - 1) * n + i for i in range(n))]
    hard(L, 'stone', color, v, f, sharp=50)


# ---- 석등
block(L, 'stone', WORN, (.36, .055, .36), (0, .0275, 0), bevel=.010)
octagon(STONE, [(.172, .055), (.172, .105)], .008)
lotus(.105, .150, False)
octagon(PALE, [(.070, .175), (.060, .20), (.056, .37), (.056, .53), (.066, .565)], .004)
octagon(STONE, [(.072, .355), (.072, .385)], .005)
lotus(.565, .165, True)
octagon(STONE, [(.172, .640), (.172, .672)], .007)
for i in range(8):                                                    # 불을 밝히는 칸: 기둥 여덟, 창 네 개, 막힌 벽 네 개
    a = math.pi / 8 + i / 8 * math.tau
    block(L, 'stone', PALE, (.034, .240, .034), (.128 * math.cos(a), .790, .128 * math.sin(a)), bevel=.004, rot=(0, -a, 0))
    b = i / 8 * math.tau
    if i % 2:
        block(L, 'stone', PALE, (.018, .240, .090), (.117 * math.cos(b), .790, .117 * math.sin(b)), bevel=.003, rot=(0, -b, 0))
    else:
        for y in (.690, .890):
            block(L, 'stone', PALE, (.022, .040, .090), (.117 * math.cos(b), y, .117 * math.sin(b)), bevel=.003, rot=(0, -b, 0))
lathe(L, 'glow', '#fff2c4', [(.096, .676), (.096, .902)], (0, 0, 0), n=8)
octagon(STONE, [(.158, .908), (.166, .935)], .005)
rows, n = [], 48                                                      # 처마 끝이 살짝 들린 팔각 지붕돌
for r, y, lift in ((.150, .932, 0), (.245, .945, .030), (.258, .972, .034), (.215, 1.008, .016), (.150, 1.056, .006), (.092, 1.112, .002), (.060, 1.150, 0)):
    for i in range(n):
        a = i / n * math.tau
        corner = math.cos(((a / (math.pi / 4) + .5) % 1 - .5) * math.pi / 4)
        edge = abs((a / (math.pi / 4)) % 1 * 2 - 1)
        flat = math.cos(math.pi / 8) / math.cos((a - math.pi / 8) % (math.pi / 4) - math.pi / 8)
        rows.append((r * flat * math.cos(a), y + lift * (1 - abs((a / (math.pi / 4) - .0) % 1 * 2 - 1)) ** 2 * 0 + lift * edge ** 3, r * flat * math.sin(a)))
hard(L, 'stone', '#b4ae9d', rows, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(6) for i in range(n)]
     + [tuple(range(n)), tuple(6 * n + i for i in range(n))], sharp=26)
lathe(L, 'stone', PALE, [(.058, 1.148), (.064, 1.164), (.040, 1.176), (.034, 1.186), (.052, 1.204), (.050, 1.228), (.026, 1.250), (.001, 1.272)], (0, 0, 0), n=16)

# ---- 정의·질서·평화
M = 'monument'
block(M, 'stone', '#6d564c', (1.56, .040, .80), (0, .020, 0), bevel=.008)
for i in range(4):
    for j in range(2):
        block(M, 'stone', ('#7b6358', '#735b50', '#806a5e')[(i * 2 + j) % 3], (.362, .034, .352), (-.549 + i * .366, .055, -.178 + j * .356), bevel=.005)
points = [(-.78, 1.02, -.14), (-.18, .89, .13), (.25, .85, .20), (.78, 1.07, -.13), (-.53, .08, .13), (-.19, .48, -.12), (.03, .08, -.26),
          (.45, .08, .12), (-.39, .81, -.32), (.38, .83, -.31), (-.34, .56, .24), (.44, .52, .26), (.27, .48, .06)]
facets = [(0, 4, 10), (0, 10, 1), (1, 10, 5), (10, 4, 5), (1, 5, 6), (1, 6, 2), (2, 6, 12), (2, 12, 7), (2, 7, 11), (2, 11, 3), (3, 11, 7),
          (0, 8, 4), (0, 1, 8), (8, 1, 9), (1, 2, 9), (2, 3, 9), (3, 7, 9), (8, 9, 6)]
pts = np.array(points, float)
for k, face in enumerate(facets):                                     # 청동판을 이어 붙인 면. 모서리마다 용접선이 드러난다
    tri = pts[list(face)]
    mid = tri.mean(0)
    normal = np.cross(tri[1] - tri[0], tri[2] - tri[0]); normal /= np.linalg.norm(normal)
    small = mid + (tri - mid) * .965
    v = [*(small + normal * .010), *(small - normal * .010)]
    tone = ('#646d70', '#596265', '#6f7673', '#525b5f')[k % 4]
    hard(M, 'metal', tone, v, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], .004)
edges = {tuple(sorted(e)) for f in facets for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}
for a, b in sorted(edges):
    tube(M, 'metal', '#7d7461', [pts[a], pts[b]], .0125, 6)
for i in sorted({i for e in edges for i in e}):
    ball(M, 'metal', '#7d7461', points[i], .014, 5, 8)
for i in (4, 6, 7):                                                    # 바닥에 고정한 발
    x, _, z = points[i]
    lathe(M, 'metal', '#565c5b', [(.080, .070), (.078, .084), (.034, .090), (.020, .110)], (x, 0, z), n=14)
    for t in range(4):
        a = t / 4 * math.tau + .6
        lathe(M, 'metal', '#9a9384', [(.009, .084), (.009, .094), (.001, .095)], (x + .060 * math.cos(a), 0, z + .060 * math.sin(a)), n=6)
for x in (-.57, .57):                                                  # 이름판 받침
    block(M, 'stone', '#61554a', (.09, .16, .09), (x, .080, .49), bevel=.008)

# ---- 강가 가로등
P, IRON = 'lamppost', '#35565e'
lathe(P, 'metal', IRON, [(.095, 0), (.095, .030), (.070, .050), (.066, .110), (.046, .135), (.050, .150), (.040, .165)], (0, 0, 0), n=16)
n = 16                                                                 # 세로 홈을 판 기둥
v = [(r * (1 if i % 2 else .82) * math.cos(i / n * math.tau), y, r * (1 if i % 2 else .82) * math.sin(i / n * math.tau)) for r, y in ((.036, .16), (.027, 1.02)) for i in range(n)]
hard(P, 'metal', IRON, v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(n + i for i in range(n))], sharp=20)
lathe(P, 'metal', '#44707a', [(.034, .60), (.040, .612), (.034, .624)], (0, 0, 0), n=16)
lathe(P, 'metal', IRON, [(.028, 1.01), (.046, 1.03), (.030, 1.055), (.034, 1.085), (.076, 1.120), (.082, 1.136), (.070, 1.140)], (0, 0, 0), n=18)
lathe(P, 'glow', '#f4efdc', [(.066, 1.136), (.110, 1.180), (.124, 1.235), (.110, 1.300), (.074, 1.340), (.001, 1.345)], (0, 0, 0), n=20)
for i in range(4):
    a = i / 4 * math.tau + .4
    tube(P, 'metal', IRON, [(r * math.cos(a), y, r * math.sin(a)) for r, y in ((.076, 1.134), (.117, 1.180), (.131, 1.235), (.117, 1.300), (.074, 1.347))], .006, 5)
lathe(P, 'metal', IRON, [(.090, 1.330), (.086, 1.345), (.040, 1.375), (.016, 1.385), (.018, 1.400), (.001, 1.420)], (0, 0, 0), n=18)

# ---- 볼라드
B, IRON = 'bollard', '#45595a'
lathe(B, 'metal', IRON, [(.066, .0), (.066, .014), (.046, .024), (.038, .040), (.034, .285), (.050, .300), (.054, .312), (.046, .312)], (0, 0, 0), n=12)
lathe(B, 'glow', '#f4efdc', [(.043, .308), (.043, .386)], (0, 0, 0), n=12)
for i in range(3):
    lathe(B, 'metal', IRON, [(.043, .320 + i * .022), (.056, .315 + i * .022), (.056, .320 + i * .022), (.043, .327 + i * .022)], (0, 0, 0), n=12)
lathe(B, 'metal', IRON, [(.058, .382), (.060, .394), (.040, .410), (.001, .414)], (0, 0, 0), n=12)
# ---- 대법원 잔디광장 '법과 정의의 상': 세로 고리는 해태의 뿔과 꼬리, 가로 고리는 저울
J = 'justice'


def band(color, center, radii, a0, a1, width, depth, turn, m=44):
    """각도 a0에서 a1까지 두께가 변하는 납작한 고리. width·depth는 0~1을 받는 함수, turn은 세로축 회전."""
    v, k, s = [], math.cos(turn), math.sin(turn)
    for i in range(m + 1):
        t = i / m
        a = a0 + (a1 - a0) * t
        for r, d in ((0, -1), (0, 1), (-1, 1), (-1, -1)):
            x, y, z = (radii[0] + r * width(t)) * math.cos(a), (radii[1] + r * width(t)) * math.sin(a), d * depth(t) / 2
            v.append((center[0] + x * k + z * s, center[1] + y, center[2] - x * s + z * k))
    f = [(4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + 4 + j) for i in range(m) for j in range(4)]
    f += [(0, 1, 2, 3), tuple(4 * m + j for j in range(4))]
    hard(J, 'metal', color, v, f, .004, sharp=30)


BRONZE = '#4b5250'
bump = lambda t: math.sin(math.pi * t)
lathe(J, 'stone', '#a9a392', [(.235, 0), (.235, .035), (.215, .050), (.001, .050)], (0, 0, 0), n=28)
# 세로 고리: 위 끝에서 내려와 바닥을 지나 안쪽으로 뾰족하게 올라간다
band(BRONZE, (0, .475, 0), (.255, .430), math.radians(112), math.radians(-196), lambda t: .030 + .085 * bump(min(1, t * 1.05)) ** .8, lambda t: .035 + .105 * bump(t) ** .7, 1.05)
# 가로 고리: 위가 평평하게 잘린 저울 접시
band('#525956', (0, .555, 0), (.385, .400), math.radians(182), math.radians(358), lambda t: .135 - .030 * bump(t), lambda t: .125, -.10)
for tip, foot, wide in (((.012, .86, .02), (.004, .300, .0), .040), ((-.235, .420, .03), (.010, .575, .0), .062)):   # 가운데를 가르는 두 날
    tip, foot = np.array(tip), np.array(foot)
    axis = (tip - foot) / np.linalg.norm(tip - foot)
    out = np.cross(axis, (0, 0, 1))
    v = [tip, foot + out * wide, foot - out * wide, foot + np.array((0, 0, wide * .8)), foot - np.array((0, 0, wide * .8))]
    hard(J, 'metal', '#5b625e', v, [(0, 1, 3), (0, 3, 2), (0, 2, 4), (0, 4, 1), (1, 4, 2, 3)], sharp=10)
export('props.glb', reach=.14, dark=.45, apart=True, compress=True)
