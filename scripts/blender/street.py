"""거리 시설: 마포대로(연석·차선·보도), 벤치, 꽃 상자, 둥근 꽃밭, 버스 정류장, 신호등, 승용차.

실행: Blender --background --python scripts/blender/street.py
마포대로만 지도 좌표 그대로이고, 나머지는 바닥 가운데가 원점이며 앞은 +z다.
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, export, hard, lathe, rgb, slab, tube

NAMES = ('boulevard', 'bench', 'planter', 'flowerbed', 'shelter', 'signal', 'car')
begin({n: (0, 0, 0) for n in NAMES}, {'stone': (.92, 0, 0), 'line': (.85, 0, 0), 'solid': (.7, 0, 0), 'leaf': (.92, 0, 0),
      'metal': (.45, .35, 0), 'pane': (.12, .1, 0), 'paint': (.32, .1, 0), 'glow': (.5, 0, 1)})
R = random.Random(9)
tone = lambda c, a=.06: rgb(c) * (1 + R.uniform(-a, a))

# ---- 마포대로: 대교 남단에서 대법원 앞길까지. 차도는 x -1.15~.55, 동쪽에 주차 칸
W, E, BAY, Z0, Z1, P0, P1 = -1.15, .55, 1.05, 4.20, 8.73, 4.95, 8.05
b, line = Batch(), Batch()
for x0, x1, inner in ((W - .47, W - .05, W - .05), (BAY + .05, BAY + .47, BAY + .05)):      # 보도
    b.box('#a59c88', (x1 - x0, .06, Z1 - Z0), ((x0 + x1) / 2, .030, (Z0 + Z1) / 2), skip=(2,))
    for r in range(3):
        for z in np.arange(Z0 + .01, Z1 - .1, .1615):
            w = (x1 - x0) / 3
            color = '#d2b45a' if r == 1 and int(round((z - Z0) / .1615)) % 1 == 0 else ('#cfc4ae', '#c3b8a2', '#d6ccb8')[(r + int(z * 7)) % 3]
            b.add([(x0 + r * w + .005, .064, z), (x0 + (r + 1) * w - .005, .064, z), (x0 + (r + 1) * w - .005, .064, z + .152), (x0 + r * w + .005, .064, z + .152)], [(0, 1, 2, 3)], tone(color, .05), up=True)


def curb(x0, z0, x1, z1):
    n = max(1, round(math.hypot(x1 - x0, z1 - z0) / .36))
    for i in range(n):
        s, t = (i + .5) / n, 1 / n
        b.box(tone('#d9d3c4', .05), (abs(x1 - x0) * t - .006 if x1 != x0 else .055, .078, abs(z1 - z0) * t - .006 if z1 != z0 else .055),
              (x0 + (x1 - x0) * s, .039, z0 + (z1 - z0) * s), skip=(2,))


curb(W - .025, Z0, W - .025, Z1)
curb(BAY + .025, Z0, BAY + .025, Z1)
for z0, z1 in ((Z0, P0), (P1, Z1)):                                    # 주차 칸 앞뒤로 내민 보도 턱
    b.box('#c9bea8', (BAY - E - .05, .062, z1 - z0), ((E + BAY) / 2 + .025, .031, (z0 + z1) / 2), skip=(2,))
    curb(E + .025, z0, E + .025, z1)


def paint(x0, z0, x1, z1, color='#f1eee2'):
    line.add([(x0, .0445, z0), (x1, .0445, z0), (x1, .0445, z1), (x0, .0445, z1)], [(0, 1, 2, 3)], color, up=True)


mid = (W + E) / 2
for x in (mid - .020, mid + .020):
    paint(x - .008, Z0 + .05, x + .008, 8.05, '#e6b93f')
paint(W + .045, Z0 + .05, W + .062, 8.05)
for z in np.arange(P0, P1 + .01, (P1 - P0) / 3):
    paint(E + .01, z - .009, BAY - .01, z + .009)
paint(E + .002, P0, E + .020, P1)
paint(W + .06, 8.12, mid - .05, 8.165)                                  # 정지선
for x in np.arange(W + .07, E - .08, .165):                             # 횡단보도
    paint(x, 8.26, x + .090, 8.62)
b.emit('boulevard', 'stone')
line.emit('boulevard', 'line')

# ---- 벤치
for x in (-.26, .26):
    slab('bench', 'metal', '#3b4b4e', [(-.10, 0), (-.07, 0), (-.055, .15), (.085, .15), (.095, 0), (.125, 0), (.11, .175), (-.075, .175), (-.155, .37), (-.178, .362)], x - .014, x + .014, axis='x', bevel=.003)
for i in range(4):
    block('bench', 'solid', ('#a9794f', '#9f7048')[i % 2], (.66, .018, .044), (0, .184, -.050 + i * .051), bevel=.004)
for i in range(3):
    block('bench', 'solid', ('#a9794f', '#9f7048')[i % 2], (.66, .044, .016), (0, .235 + i * .053, -.098 - i * .022), bevel=.004, rot=(-.38, 0, 0))


def blossoms(batch, spots, colors, size, lift):
    """작은 잎과 꽃: 사방으로 기운 마름모 조각."""
    for x, y, z in spots:
        a, t = R.uniform(0, math.tau), R.uniform(.1, .7)
        u = np.array((math.cos(a), t * .7, math.sin(a))) * size * R.uniform(.75, 1.2)
        v = np.array((-math.sin(a), R.uniform(-.4, .4), math.cos(a))) * size * R.uniform(.55, .85)
        c = np.array((x, y + lift, z))
        batch.add([c - u, c - v, c + u, c + v], [(0, 1, 2, 3)], tone(R.choice(colors), .16), up=True)


GREEN = ('#4f7d45', '#5f8f4e', '#456f40', '#6d9c58')
PINK, WHITE, YELLOW = ('#e0588f', '#d9437e', '#ec7fab'), ('#f6eee6', '#f0dfe4'), ('#f2c24a', '#eead33')
# ---- 꽃 상자
block('planter', 'stone', '#c2bbaa', (.62, .15, .28), (0, .075, 0), bevel=.012)
block('planter', 'stone', '#d5cebe', (.66, .030, .32), (0, .150, 0), bevel=.008)
leaf = Batch()
leaf.box('#3d4a30', (.56, .05, .22), (0, .165, 0), skip=(2,))
inside = lambda w, d: (R.uniform(-w, w), R.uniform(-d, d))
blossoms(leaf, [(x, .19 + .07 * (1 - (z / .12) ** 2) * R.uniform(.3, 1), z) for x, z in (inside(.28, .115) for _ in range(170))], GREEN, .040, .0)
for k, colors in enumerate((PINK, WHITE, YELLOW)):
    blossoms(leaf, [(-.19 + k * .19 + x, .235 + .045 * (1 - (z / .12) ** 2), z) for x, z in (inside(.09, .11) for _ in range(34))], colors, .026, .01)
leaf.emit('planter', 'leaf')

# ---- 둥근 꽃밭
for i in range(30):
    a = i / 30 * math.tau
    block('flowerbed', 'stone', ('#c9c2b1', '#bdb6a5')[i % 2], (.145, .10, .07), (.70 * math.cos(a), .04, .70 * math.sin(a)), bevel=.010, rot=(0, math.pi / 2 - a, 0))
leaf = Batch()
rings = [(.68, .05), (.50, .10), (.28, .15), (.001, .17)]
v = [(r * math.cos(i / 24 * math.tau), y, r * math.sin(i / 24 * math.tau)) for r, y in rings for i in range(24)]
leaf.add(v, [(k * 24 + i, k * 24 + (i + 1) % 24, (k + 1) * 24 + (i + 1) % 24, (k + 1) * 24 + i) for k in range(3) for i in range(24)], '#48663a', up=True)
hill = lambda r: .05 + .12 * (1 - (r / .68) ** 2)
ring = lambda r0, r1, n: [(r * math.cos(a), hill(r), r * math.sin(a)) for r, a in ((math.sqrt(R.uniform(r0 ** 2, r1 ** 2)), R.uniform(0, math.tau)) for _ in range(n))]
blossoms(leaf, ring(0, .66, 420), GREEN, .048, .022)
for r0, r1, n, colors in ((.50, .64, 190, PINK), (.33, .46, 130, WHITE), (.12, .28, 90, YELLOW), (0, .10, 26, PINK)):
    blossoms(leaf, ring(r0, r1, n), colors, .034, .052)
leaf.emit('flowerbed', 'leaf')

# ---- 버스 정류장
for x in np.arange(-.72, .73, .24):
    for z in (-.18, .06, .30):
        block('shelter', 'stone', ('#cfc4ae', '#c3b8a2')[int(round(x * 10 + z * 10)) % 2], (.232, .05, .232), (x, .025, z), bevel=.004)
for x in (-.66, 0, .66):
    block('shelter', 'metal', '#3f5358', (.034, .82, .034), (x, .46, -.24), bevel=.004)
    slab('shelter', 'metal', '#3f5358', [(-.255, .845), (-.255, .885), (.30, .955), (.30, .935)], x - .014, x + .014, axis='x', bevel=.003)
slab('shelter', 'metal', '#2f6f8f', [(-.30, .880), (-.30, .905), (.34, .985), (.34, .958)], -.74, .74, axis='x', bevel=.006)
for x in (-.33, .33):
    block('shelter', 'pane', '#8fb4bd', (.60, .56, .010), (x, .50, -.245), bevel=0)
for y in (.205, .795):
    block('shelter', 'metal', '#3f5358', (1.32, .022, .022), (0, y, -.24), bevel=.003)
for i in range(3):
    block('shelter', 'solid', '#a9794f', (.72, .018, .042), (-.22, .235, -.165 + i * .050), bevel=.004)
for x in (-.50, .06):
    block('shelter', 'metal', '#3f5358', (.022, .19, .13), (x, .135, -.115), bevel=.003)
block('shelter', 'metal', '#3f5358', (.055, .74, .36), (.690, .43, -.045), bevel=.008)                     # 광고판을 겸한 옆 벽
block('shelter', 'solid', '#e8eef0', (.062, .56, .28), (.690, .47, -.045), bevel=0)
block('shelter', 'solid', '#3a78b5', (.066, .20, .28), (.690, .65, -.045), bevel=0)
lathe('shelter', 'metal', '#3f5358', [(.016, .05), (.014, 1.12)], (-.86, 0, .22), n=8)                    # 표지 기둥
block('shelter', 'solid', '#2f66ad', (.20, .20, .020), (-.86, 1.16, .22), bevel=.004)
block('shelter', 'solid', '#f4f4ee', (.150, .070, .024), (-.86, 1.185, .22), bevel=.010)                   # 버스 그림
for x in (-.90, -.82):
    lathe('shelter', 'solid', '#f4f4ee', [(.014, -.012), (.014, .012)], (x, 1.140, .22), axis='z', n=8)
block('shelter', 'solid', '#f4f4ee', (.17, .24, .014), (-.86, .86, .22), bevel=.003)
block('shelter', 'solid', '#6f95bd', (.13, .040, .017), (-.86, .94, .22), bevel=0)

# ---- 신호등: 차량용 세 등은 +z를 보고, 보행자용은 +x를 본다
lathe('signal', 'metal', '#56666a', [(.055, 0), (.055, .03), (.030, .05), (.026, 1.42), (.030, 1.44), (.001, 1.46)], (0, 0, 0), n=10)
tube('signal', 'metal', '#56666a', [(0, 1.30, 0), (-.20, 1.36, 0), (-.62, 1.38, 0)], .015, 7)
block('signal', 'solid', '#22292b', (.36, .125, .075), (-.50, 1.36, .035), bevel=.012)
for i, color in enumerate(('#7a2a22', '#77601f', '#3fe08a')):
    lathe('signal', 'glow' if i == 2 else 'solid', color, [(.040, .070), (.036, .080), (.001, .084)], (-.605 + i * .105, 1.36, 0), axis='z', n=12)
    slab('signal', 'solid', '#22292b', [(-.605 + i * .105 + .048 * math.cos(a), 1.36 + .048 * math.sin(a)) for a in np.linspace(.1, math.pi - .1, 7)]
         + [(-.605 + i * .105 + .041 * math.cos(a), 1.36 + .041 * math.sin(a)) for a in np.linspace(math.pi - .1, .1, 7)], .070, .115, axis='z', bevel=0)
block('signal', 'solid', '#22292b', (.075, .20, .085), (.045, .80, 0), bevel=.010)
for y, color, look in ((.845, '#e2473a', 'glow'), (.755, '#1f5a3c', 'solid')):
    block('signal', look, color, (.012, .064, .058), (.084, y, 0), bevel=.004)

# ---- 승용차: 길이 1.0, 앞은 +z. 흰 차체는 지도에서 차마다 다른 색으로 물들인다
C = 'car'
side = [(-.485, .125), (-.495, .20), (-.480, .235), (-.30, .250), (.17, .245), (.44, .215), (.492, .175), (.495, .120), (.46, .085), (-.46, .085)]
slab(C, 'paint', '#ffffff', side, -.205, .205, axis='x', bevel=.020)
roof = [(-.36, .240), (-.225, .345), (-.12, .362), (.03, .355), (.20, .240)]
n = len(roof)
v = [(s * (.188 if y < .25 else .150), y, z) for s in (-1, 1) for z, y in roof]
hard(C, 'paint', '#ffffff', v, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], .012)
GLASS = '#26343b'
for s in (-1, 1):
    x = lambda y: s * (.188 - (y - .240) / .115 * .038 + .004)
    for z0, z1, t0, t1 in ((-.285, -.110, -.200, -.110), (-.090, .150, -.090, .030)):
        y0, y1 = .252, .335
        q = [(x(y0), y0, z0), (x(y0), y0, z1), (x(y1), y1, t1), (x(y1), y1, t0)]
        hard(C, 'pane', GLASS, q + [(a - s * .01, b_, c) for a, b_, c in q], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
    for z in (-.300, .300):
        lathe(C, 'solid', '#1f2324', [(.050, -.036), (.078, -.034), (.082, -.020), (.082, .020), (.078, .034), (.050, .036)], (s * .180, .082, z), axis='x', n=16)
        lathe(C, 'metal', '#b9c0c2', [(.050, .034), (.044, .038), (.012, .040), (.001, .040)] if s > 0 else [(.001, -.040), (.012, -.040), (.044, -.038), (.050, -.034)], (s * .180, .082, z), axis='x', n=10)
    block(C, 'solid', '#fdf6dd', (.090, .034, .020), (s * .135, .182, .484), bevel=.006)
    block(C, 'solid', '#b3261f', (.080, .032, .014), (s * .145, .200, -.488), bevel=.004)
    block(C, 'paint', '#ffffff', (.045, .030, .034), (s * .213, .262, .125), bevel=.008)
for (y0, z0, w0), (y1, z1, w1) in (((.256, .186, .166), (.340, .058, .140)), ((.256, -.352, .166), (.334, -.248, .140))):
    d = .006 if z0 > 0 else -.006
    q = [(-w0, y0, z0 + d), (w0, y0, z0 + d), (w1, y1, z1 + d), (-w1, y1, z1 + d)]
    hard(C, 'pane', GLASS, q + [(a, b_ - .012, c - d * 2) for a, b_, c in q], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
block(C, 'solid', '#2a2f31', (.19, .030, .014), (0, .130, .492), bevel=.004)
for z in (.497, -.494):
    block(C, 'solid', '#eef0ea', (.090, .026, .008), (0, .150 if z < 0 else .098, z), bevel=0)
block(C, 'solid', '#23282a', (.36, .03, .92), (0, .080, 0), bevel=.006)
export('street.glb', reach=.14, dark=.5, apart=True, compress=True)
