"""위성 중계차(press-van.glb)와 한강 유람선(cruise.glb).

실행: Blender --background --python scripts/blender/vehicles.py
SBS 상표·브레이크등은 src/press-crew.js가, 선실 불빛은 src/river-cruise.js가 붙인다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, hard, lathe, rgb, slab, tube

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

# ---- 유람선: 뱃머리 +z. 다리 밑을 지나므로 높이는 .24를 넘기지 않는다
begin({'boat': (0, 0, 0)}, {'paint': (.45, .05, 0), 'deck': (.8, 0, 0), 'glass': (.2, .2, 0), 'steel': (.4, .4, 0)})
B = 'boat'
stations = [(-.85, .25), (-.8, .29), (-.5, .325), (0, .335), (.4, .325), (.65, .275), (.85, .165), (.97, .06), (1.02, .008)]
levels = [(-.03, .8, 0), (.022, .92, .01), (.03, .945, .012), (.05, .985, .02), (.056, 1, .022), (.09, 1.03, .035)]
sheer = lambda z: .03 * max(0, (z - .2) / .82) ** 2
v, m = [], len(levels)
for z, w in stations:
    for sx in (-1, 1):
        for y, k, rake in levels:
            t = max(0, (z - .4) / .62)
            v.append((sx * w * (k if z < .9 else k * .9), y + sheer(z) * (y + .03) / .12, z + rake * t - (.05 * t * (1 if y < .02 else 0))))
f = []
for i in range(len(stations) - 1):
    a, b = i * 2 * m, (i + 1) * 2 * m
    for k in range(m - 1):
        f += [(a + k, b + k, b + k + 1, a + k + 1), (a + m + k, a + m + k + 1, b + m + k + 1, b + m + k)]
    f.append((a, a + m, b + m, b))
f.append((*range(m), *range(2 * m - 1, m - 1, -1)))
e = (len(stations) - 1) * 2 * m
f.append((*range(e, e + m), *range(e + 2 * m - 1, e + m - 1, -1)))
hull = hard(B, 'paint', WHITE, v, f, sharp=50)
layer = hull.data.color_attributes['Color'].data
bands = ['#8f2f2a', '#1c7384', '#f2b544', '#1c7384', WHITE]                           # levels 사이의 색
for i, poly in enumerate(hull.data.polygons):
    local = i % ((m - 1) * 2 + 1)
    color = bands[local // 2] if i < (len(stations) - 1) * ((m - 1) * 2 + 1) and local < (m - 1) * 2 else bands[0] if i < (len(stations) - 1) * ((m - 1) * 2 + 1) else '#1c7384'
    for li in poly.loop_indices:
        layer[li].color = (*rgb(color), 1)
half = [(w * .985, z) for z, w in stations[:-1]]
slab(B, 'deck', '#d9b98a', half + [(-x, z) for x, z in half[::-1]], .062, .074, 'y', bevel=0)
# 선실
slab(B, 'glass', '#33606f', [(-.245, -.66), (.245, -.66), (.245, .32), (.17, .45), (-.17, .45), (-.245, .32)], .072, .165, 'y', bevel=.006)
for i in range(13):
    block(B, 'paint', WHITE, (.012, .094, .014), (.246, .119, -.655 + i * .081), bevel=0, mirror=True)
for y, h in ((.084, .026), (.16, .014)):
    slab(B, 'paint', WHITE, [(-.252, -.667), (.252, -.667), (.252, .324), (.175, .458), (-.175, .458), (-.252, .324)], y - h / 2, y + h / 2, 'y', bevel=.002)
slab(B, 'deck', '#ede2c8', [(-.285, -.72), (.285, -.72), (.285, .34), (.19, .5), (-.19, .5), (-.285, .34)], .166, .176, 'y', bevel=.003)
slab(B, 'paint', '#1c7384', [(-.288, -.723), (.288, -.723), (.288, .342), (.192, .504), (-.192, .504), (-.288, .342)], .168, .173, 'y', bevel=0)
# 조타실과 차양
slab(B, 'glass', '#33606f', [(-.13, .1), (.13, .1), (.13, .3), (.085, .37), (-.085, .37), (-.13, .3)], .176, .222, 'y', bevel=.004)
slab(B, 'paint', WHITE, [(-.135, .095), (.135, .095), (.135, .302), (.088, .375), (-.088, .375), (-.135, .302)], .176, .19, 'y', bevel=0)
slab(B, 'paint', WHITE, [(-.155, .08), (.155, .08), (.155, .31), (.1, .4), (-.1, .4), (-.155, .31)], .222, .232, 'y', bevel=.003)
for x in (-.2, .2):
    for z in (-.62, -.4, -.18, .04):
        tube(B, 'steel', '#dfe6e4', [(x, .175, z), (x, .226, z)], .005, 6)
for i in range(6):
    block(B, 'paint', WHITE if i % 2 else '#d9583c', (.47, .008, .124), (0, .229, -.62 + i * .122), bevel=.002)
for x in (-.11, .11):
    for z in (-.56, -.44, -.32, -.2, -.08):
        block(B, 'deck', '#c9783f', (.13, .012, .04), (x, .19, z), bevel=.002)
# 난간
rail = [(-.275, .33), (-.275, -.71), (.275, -.71), (.275, .33), (.185, .49), (-.185, .49), (-.275, .33)]
for y in (.192, .207):
    for a, b in zip(rail, rail[1:]):
        tube(B, 'steel', '#f4f6f2', [(a[0], y, a[1]), (b[0], y, b[1])], .0032, 4)
for a, b in zip(rail, rail[1:]):
    k = max(1, round(math.dist(a, b) / .1))
    for i in range(k):
        x, z = np.array(a) + (np.array(b) - a) * i / k
        tube(B, 'steel', '#f4f6f2', [(x, .174, z), (x, .208, z)], .0032, 4)
bow = [(.262, .6), (.165, .8), (.06, .93), (-.06, .93), (-.165, .8), (-.262, .6)]
for a, b in zip(bow, bow[1:]):
    tube(B, 'steel', '#f4f6f2', [(a[0], .135 + sheer(a[1]), a[1]), (b[0], .135 + sheer(b[1]), b[1])], .0035, 4)
for x, z in bow:
    tube(B, 'steel', '#f4f6f2', [(x, .07, z), (x, .135 + sheer(z), z)], .0035, 4)
for z in (-.5, .1):                                                                    # 구명환
    for s in (-1, 1):
        pts = [(s * .283, .19 + .02 * math.cos(a), z + .02 * math.sin(a)) for a in np.linspace(0, math.tau, 13)]
        for k in range(4):
            tube(B, 'paint', '#e2512f' if k % 2 else WHITE, pts[k * 3:k * 3 + 4], .007, 6)
for z in (-.45, -.05, .3):                                                              # 방현재
    ball(B, 'steel', '#2b3439', (.345, .045, z), (.016, .026, .03), 6, 10, mirror=True)
block(B, 'paint', '#bd563c', (.14, .05, .1), (0, .1, -.755), bevel=.01)
tube(B, 'steel', '#dfe6e4', [(0, .075, -.82), (0, .2, -.86)], .004, 5)
export('cruise.glb', reach=.12)
