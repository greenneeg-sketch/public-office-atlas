"""위성 중계차(press-van.glb).

실행: Blender --background --python scripts/blender/vehicles.py
SBS 상표·브레이크등은 src/press-crew.js가 붙인다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, hard, lathe, slab, tube

arch = lambda c, r, a, b, n=9: [(c - r * math.cos(t), .128 + r * math.sin(t)) for t in np.linspace(a, b, n)]
WHITE, BLUE, DARK, GLASS, STEEL = '#eef1ec', '#0b5cad', '#1f2a31', '#2f5564', '#98a4aa'

# ---- 중계차: 정면 +z, 너비 .70, 옆면 x=±.35는 상표 자리라 평평하게 둔다
begin({'van': (0, 0, 0), 'wheel': (0, 0, 0), 'antenna': (0, .62, -.18), 'mast': (0, .73, -.18), 'dish': (0, .785, -.18)},
      {'paint': (.35, .1, 0), 'glass': (.12, .3, 0), 'steel': (.5, .4, 0), 'rubber': (.9, 0, 0)})
V = 'van'
side = [(-.785, .13), *arch(-.52, .15, .02, math.pi - .02), *arch(.38, .15, .02, math.pi - .02), (.64, .13), (.655, .24), (.63, .335), (.5, .385), (.345, .6), (.29, .632), (-.75, .632), (-.785, .6)]
slab(V, 'paint', WHITE, side, -.35, .35, 'x', bevel=.022, grid=.07)
block(V, 'rubber', '#10161a', (.62, .12, 1.36), (0, .19, -.06), bevel=0)
tilt = math.atan2(.155, .215)
block(V, 'glass', GLASS, (.6, .235, .02), (0, .492, .43), top=(.93, 1), bevel=.008, rot=(-tilt, 0, 0))                # 앞유리
for x in (-.13, .13):
    block(V, 'rubber', DARK, (.2, .008, .008), (x, .41, .492), bevel=0, rot=(0, 0, .12 if x > 0 else .16))              # 와이퍼
slab(V, 'glass', GLASS, [(.2, .41), (.445, .41), (.33, .575), (.2, .575)], .343, .356, 'x', bevel=.004, mirror=True)       # 옆 창
block(V, 'rubber', DARK, (.012, .39, .006), (.349, .39, .185), bevel=0, mirror=True)                                      # 문 틈
block(V, 'rubber', DARK, (.012, .2, .006), (.349, .3, .49), bevel=0, mirror=True)
block(V, 'steel', STEEL, (.016, .014, .05), (.354, .36, .225), bevel=.003, mirror=True)
for y, h, c in ((.285, .05, BLUE), (.24, .014, '#f0a431')):
    slab(V, 'paint', c, [(-.782, y - h / 2), (.625, y - h / 2), (.62, y + h / 2), (-.782, y + h / 2)], .345, .3535, 'x', bevel=0, mirror=True)
block(V, 'rubber', DARK, (.66, .075, .06), (0, .155, .65), bevel=.018)                                                     # 앞 범퍼
block(V, 'steel', STEEL, (.13, .036, .008), (0, .16, .682), bevel=.002)
for i in range(3):
    block(V, 'rubber', DARK, (.27, .013, .016), (0, .232 + i * .024, .65), bevel=.003)                                      # 그릴
block(V, 'steel', '#dfe6e6', (.13, .062, .03), (.262, .27, .638), bevel=.01, mirror=True)
block(V, 'rubber', DARK, (.68, .05, .05), (0, .15, -.8), bevel=.014)
block(V, 'rubber', DARK, (.007, .42, .012), (0, .4, -.782), bevel=0)
for x in (-.03, .03):
    block(V, 'steel', STEEL, (.012, .07, .02), (x, .3, -.79), bevel=.003)
block(V, 'rubber', DARK, (.03, .02, .05), (.37, .44, .42), bevel=.004, mirror=True)                                        # 거울
block(V, 'rubber', DARK, (.05, .1, .035), (.4, .455, .43), bevel=.012, mirror=True)
block(V, 'steel', '#c7cfd0', (.3, .06, .26), (0, .655, .1), top=(.85, .85), bevel=.016)                                    # 냉방기
for i in range(4):
    block(V, 'rubber', DARK, (.2, .006, .02), (0, .687, .03 + i * .045), bevel=0)
for x in (-.29, .29):
    tube(V, 'steel', STEEL, [(x, .665, -.72), (x, .665, .22)], .009, 6)
    for z in (-.7, -.4, -.1, .2):
        block(V, 'steel', STEEL, (.012, .036, .02), (x, .646, z), bevel=0)
for z in (-.66, -.52):
    tube(V, 'steel', STEEL, [(-.29, .665, z), (.29, .665, z)], .007, 6)
block(V, 'steel', '#c7cfd0', (.34, .07, .1), (0, .69, -.59), bevel=.014)                                                   # 조명 상자
lathe(V, 'steel', STEEL, [(.15, 0), (.15, .012), (.11, .02)], (0, .627, -.18), n=20)
block(V, 'paint', '#f0a431', (.1, .03, .05), (0, .652, .27), bevel=.01)                                                    # 경광등

W = 'wheel'
lathe(W, 'rubber', '#171d21', [(.09, -.05), (.118, -.05), (.125, -.036), (.125, .036), (.118, .05), (.09, .05)], (0, 0, 0), 'x', 28)
for i in range(28):
    a = i / 28 * math.tau
    block(W, 'rubber', '#0f1417', (.084, .012, .008), (0, .124 * math.cos(a), .124 * math.sin(a)), bevel=0, rot=(a, 0, 0))
lathe(W, 'steel', '#c9d2d4', [(.092, .046), (.088, .054), (.07, .044), (.035, .042), (.03, .056), (.001, .058)], (0, 0, 0), 'x', 20)
for i in range(6):
    a = i / 6 * math.tau
    ball(W, 'rubber', '#20282d', (.045, .056 * math.cos(a), .056 * math.sin(a)), (.004, .013, .013), 5, 8)

# 안테나: 지붕의 받침, 그 안에서 솟는 기둥, 기둥 끝에서 일어서는 접시. 접은 자세로 만든다
lathe('antenna', 'steel', DARK, [(.11, .004), (.11, .026), (.062, .034), (.05, .05), (.044, .11), (.05, .118), (.034, .119)], (0, .62, -.18), n=20)
lathe('mast', 'steel', STEEL, [(.030, -.40), (.030, .012), (.038, .016), (.038, .034), (.001, .036)], (0, .73, -.18), n=16)
block('mast', 'steel', DARK, (.086, .05, .05), (0, .755, -.18), bevel=.010)
N = 'dish'
at = lambda x, y, z: (x, .785 + y, -.18 + z)
block(N, 'steel', DARK, (.05, .05, .075), at(0, -.012, 0), bevel=.010)
prof = [(.002, .012), (.07, .021), (.13, .041), (.19, .068), (.23, .092), (.29, .160)]
n = 32
ring = lambda r, h: [at(r * math.cos(i / n * math.tau), h, r * math.sin(i / n * math.tau)) for i in range(n)]
v = sum((ring(r, h) for r, h in prof), []) + sum((ring(r + .004, h - .012) for r, h in prof[::-1]), [])
hard(N, 'paint', WHITE, v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(prof) * 2 - 1) for i in range(n)], sharp=40)
for i in range(12):
    a = i / 12 * math.tau
    tube(N, 'steel', STEEL, [at(r * math.cos(a), h - .014, r * math.sin(a)) for r, h in prof[1:]], .005, 4)
focus = at(0, .235, 0)
for a in (.5, 2.6, 4.7):
    tube(N, 'steel', DARK, [at(.255 * math.cos(a), .122, .255 * math.sin(a)), focus], .006, 5)
ball(N, 'steel', DARK, focus, .03, 7, 12)
export('press-van.glb', reach=.25)
