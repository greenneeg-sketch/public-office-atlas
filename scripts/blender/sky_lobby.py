"""하늘섬 SBS 사옥의 1층 로비와 아트리움, 7층 사무 공간(sky-lobby.glb).

실행: Blender --background --python scripts/blender/sky_lobby.py
좌표는 sky_island.py, src/sky-plan.js와 같다. 처음 다가갈 때 받는다.
자료에서 확인되는 것: 아트리움의 폭과 깊이, 7층 구름다리의 단면(폭 2.1m, 사다리꼴 상자보에 양 날개)과 매단 봉,
사무동 동쪽의 유리 승강기, 기둥 없는 사무 공간, 회전문, 대나무 화단과 은빛 긴 의자.
안내대·출입 게이트·카페·책상의 자리는 상상으로 놓은 것이다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, curve, export, hard, lathe, slab, tube

CAB = (-10.35, 0, 10.72)
begin({'hall': (0, 0, 0), 'cab': CAB, 'door': (0, 0, 0), 'revolve': (-2.7, 0, 6.5), 'panel': (0, 0, 0)},
      {'floor': (.16, .05, 0), 'paint': (.55, 0, 0), 'metal': (.32, .5, 0), 'wood': (.6, 0, 0), 'glass': (.1, 0, 1), 'leaf': (.8, 0, 0), 'clear': (.05, 0, 1), 'glow': (.5, 0, 1)})
rng = np.random.default_rng(5)
F = 1.545
WHITE, SILVER, STEEL, DARK, WOOD = '#eef0ed', '#cfd5d4', '#a9b4b7', '#3a4347', '#a9825a'


def wall(b, color, x0, x1, y0, y1, z0, z1, **kw):
    b.box(color, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)


# ---- 윤이 나는 바닥
b = Batch()
def tiles(tones, x0, x1, z0, z1, step, y=0):
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step)
    for i in range(nx):
        for j in range(nz):
            x, z, sx, sz = x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz, (x1 - x0) / nx, (z1 - z0) / nz
            wall(b, tones[rng.integers(len(tones))], x + .006, x + sx - .006, y - .02, y + .022, z + .006, z + sz - .006, skip=(2,))
tiles(['#dfe1dc', '#e7e8e3', '#d8dad5'], -6.3, .9, -1.6, 6.5, .8)
tiles(['#cbc4b8', '#d3ccc0', '#c3bcaf'], -14.3, -6.3, .05, 6.5, .9)
tiles(['#cbc4b8', '#d3ccc0'], -11, -9.7, 6.5, 10.1, .65)
Y = 6 * F
tiles(['#8f9a9c', '#98a3a5', '#889395'], -14.3, -6.3, -1, 6.5, .6, Y)                    # 7층: 전도성 타일을 깐 이중바닥
tiles(['#cbc4b8', '#d3ccc0'], -11, -9.7, 6.5, 10.1, .65, Y)
b.emit('hall', 'floor')

# ---- 아트리움 양옆: 사무동은 유리 커튼월(겉모형), 스튜디오동은 층마다 흰 띠와 유리
b, m, c, w, g, pane = Batch(), Batch(), Batch(), Batch(), Batch(), Batch()
for y0, y1, z0, z1 in ((0, 1.5, -1.6, 5.2), (0, 1.5, 6.1, 6.5), (1.5, F + .5, -1.6, 6.5)): wall(b, '#dadeda', .8, .9, y0, y1, z0, z1)   # 스튜디오 문을 비운다
for k in range(1, 8):
    wall(b, WHITE, .74, .9, k * F + .02, k * F + .5, -1.6, 6.5)
    wall(pane, '#5f9c98', .80, .84, k * F + .5, (k + 1) * F + .02, -1.6, 6.5)
    for i in range(9): wall(m, SILVER, .77, .80, k * F + .5, (k + 1) * F + .02, -1.6 + i * 1.0125 - .015, -1.6 + i * 1.0125 + .015)
for z in (.1, 2.2, 4.3, 6.35):
    lathe('hall', 'paint', '#e6e9e6', [(.17, 0), (.17, 3.05)], (-6.36, 0, z), n=16)
wall(b, WHITE, -6.5, -6.18, 2.95, 3.3, -1.6, 6.5)
wall(b, '#cfc7b8', -6.42, -6.22, 0, 3.0, -1.6, .02)

# ---- 7층 유리 구름다리: 사다리꼴 상자보와 양 날개, 두 줄의 매단 봉
prism = lambda batch, tone, shape, x0, x1: batch.add([(x, y, z) for x in (x0, x1) for z, y in shape],
    [tuple(range(len(shape))), tuple(range(len(shape), 2 * len(shape)))] + [(i, (i + 1) % len(shape), len(shape) + (i + 1) % len(shape), len(shape) + i) for i in range(len(shape))], tone)
mid = 2.4
prism(b, '#eef1ef', [(mid - .12, Y - .05), (mid + .12, Y - .05), (mid + .07, Y - .24), (mid - .07, Y - .24)], -6.3, .8)
for i in range(9):
    x = -6.1 + i * .85
    for s in (-1, 1): prism(b, '#eef1ef', [(mid + s * .1, Y - .05), (mid + s * .44, Y - .05), (mid + s * .44, Y - .09), (mid + s * .09, Y - .17)], x - .015, x + .015)
wall(c, '#b6dcd6', -6.3, .8, Y - .04, Y, mid - .44, mid + .44)
for z in (mid - .44, mid + .44):
    wall(b, WHITE, -6.3, .8, Y - .10, Y + .01, z - .025, z + .025)
    wall(c, '#a9d2cc', -6.3, .8, Y, Y + .5, z - .01, z + .01)
    wall(m, STEEL, -6.3, .8, Y + .5, Y + .54, z - .025, z + .025)
    for i in (1, 3, 5, 7):
        x = -6.1 + i * .85
        tube('hall', 'metal', SILVER, [(x, Y, z), (x, 15.8 - (x + 6.3) / 4.5 - .9, z)], .014, 5)
wall(m, STEEL, .74, .8, Y, Y + 1.3, mid - .42, mid + .42); wall(c, '#8fc0ba', .72, .74, Y + .05, Y + 1.25, mid - .38, mid + .38)

# ---- 7층 사무 공간: 기둥이 없다
wall(b, '#eceeea', -14.3, -6.3, Y + 1.46, Y + 1.5, -1, 6.5, skip=(3,))
wall(b, '#d9d4c8', -14.3, -6.3, Y, Y + 1.46, -1.1, -1.0)
for i in range(6): wall(g, '#fff8e8', -13.4 + i * 1.2, -13.28 + i * 1.2, Y + 1.445, Y + 1.46, -.6, 6.1)
for i in range(2):
    for j in range(5):
        x, z = -13.35 + i * .72, -.2 + j * 1.25
        wall(w, '#c9a679', x - .34, x + .34, Y + .27, Y + .30, z - .5, z + .5)
        for q in (-.46, .46): wall(m, STEEL, x - .3, x + .3, Y, Y + .27, z + q - .012, z + q + .012)
        for q in (-.23, .23):
            wall(m, DARK, x + (.12 - .24 * i) - .01, x + (.12 - .24 * i) + .01, Y + .33, Y + .53, z + q - .18, z + q + .18)
            wall(g, '#8fd0ff', x + (.105 - .21 * i) - .004, x + (.105 - .21 * i) + .004, Y + .345, Y + .515, z + q - .165, z + q + .165)
            wall(b, '#e9ebe8', x - (.14 - .28 * i) - .05, x - (.14 - .28 * i) + .05, Y + .30, Y + .31, z + q - .13, z + q + .13)
    wall(b, '#b9c4c2', -13.0, -12.98, Y + .2, Y + .5, -.7, 5.3)
block('hall', 'wood', WOOD, (1.4, .05, 1.0), (-8.5, Y + .36, 4.85), bevel=.03)
for x in (-9.0, -8.0): wall(m, STEEL, x - .04, x + .04, Y, Y + .34, 4.6, 5.1)
for x, z in ((-9.0, 4.2), (-8.0, 4.2), (-9.0, 5.5), (-8.0, 5.5)):
    block('hall', 'paint', '#2f6ea8', (.28, .05, .28), (x, Y + .24, z), bevel=.02)
    block('hall', 'paint', '#2f6ea8', (.28, .28, .04), (x, Y + .42, z + math.copysign(.14, z - 4.85)), bevel=.015)
    wall(m, STEEL, x - .02, x + .02, Y, Y + .22, z - .02, z + .02)

# ---- 승강기 앞 통로: 1층과 7층은 열려 있고 나머지 층은 벽이 보인다
for y, h in ((0, 3.0), (Y, 1.46)):
    for x0, x1 in ((-11.06, -11.0), (-9.7, -9.64)): wall(b, '#d5cdbf', x0, x1, y, y + h, 6.4, 9.0)
    for x0, x1 in ((-14.3, -11.0), (-9.7, -6.3)): wall(b, '#d5cdbf', x0, x1, y, y + h, 6.45, 6.52)
    wall(g, '#fff2d2', -10.45, -10.25, y + h - .08, y + h - .06, 6.8, 8.9 if y == 0 else 9.8)
for k in range(1, 22):
    if k == 6: continue
    wall(b, '#dfe3e0', -11, -9.7, k * F, k * F + .07, 9.0, 10.12)
    wall(pane, '#5f9c98', -11, -9.7, k * F + .07, (k + 1) * F, 8.96, 9.0)
    wall(g, '#fff2d2', -10.7, -10.0, (k + 1) * F - .05, (k + 1) * F - .03, 9.2, 9.9)
wall(b, '#dfe3e0', -11, -9.7, Y - .1, Y - .02, 9.0, 10.12); wall(b, '#dfe3e0', -11, -9.7, 33.9, 34.0, 9.0, 10.12)

# ---- 안내대와 출입 게이트
outer = [(-2.7 + 1.5 * math.cos(t), .2 + .75 * math.sin(t)) for t in np.linspace(.12, math.pi - .12, 13)]
inner = [(-2.7 + 1.2 * math.cos(t), .2 + .45 * math.sin(t)) for t in np.linspace(.12, math.pi - .12, 13)][::-1]
slab('hall', 'paint', WHITE, outer + inner, 0, .52, 'y', bevel=.01)
slab('hall', 'wood', WOOD, [(x * 1.02 + .054, z * 1.02) for x, z in outer] + inner, .52, .57, 'y', bevel=.008)
for t in np.linspace(.3, math.pi - .3, 9): wall(g, '#bfe4ff', -2.7 + 1.52 * math.cos(t) - .02, -2.7 + 1.52 * math.cos(t) + .02, .1, .13, .2 + .77 * math.sin(t) - .02, .2 + .77 * math.sin(t) + .02)
for x in (-3.2, -2.2):
    block('hall', 'metal', DARK, (.30, .20, .02), (x, .70, .42), bevel=.005, rot=(.12, 0, 0))
    wall(g, '#7fc4ff', x - .13, x + .13, .62, .78, .405, .408)
for x in (-12.4, -11.08, -9.62, -8.3):
    slab('hall', 'metal', SILVER, [(x - .06, 5.5), (x + .06, 5.5), (x + .06, 6.3), (x - .06, 6.3)], 0, .48, 'y', bevel=.02)
    wall(g, '#57d98b', x - .03, x + .03, .482, .487, 5.6, 5.7)
    if x in (-12.4, -9.62): wall(c, '#a9d2cc', x + .06, x + 1.26, .1, .46, 5.89, 5.91)

# ---- 대나무 화단과 은빛 긴 의자
wall(b, '#c6c1b4', -.05, .8, 0, .34, -1.5, 4.9); wall(b, '#6b5a43', .02, .74, .30, .345, -1.43, 4.83)
stalk = ['#7da04a', '#93b257', '#6a8f42']
leaves = Batch()
for i in range(38):
    x, z, h = rng.uniform(.08, .6), rng.uniform(-1.3, 4.7), rng.uniform(3.4, 5.6)
    lx, lz = rng.uniform(-.5, .12), rng.uniform(-.35, .35)
    tube('hall', 'leaf', stalk[i % 3], [(x, .3, z), (x + lx * .25, h * .5, z + lz * .3), (x + lx, h, z + lz)], .024, 5)
    for k in range(20):
        t = rng.uniform(.42, 1)
        p = np.array((x + lx * t * t, h * t, z + lz * t * t)) + rng.normal(size=3) * (.16, .10, .16)
        d = rng.normal(size=3) * (1, .5, 1); d /= np.linalg.norm(d); s = np.cross(d, (0, 1, 0)); s /= np.linalg.norm(s) + 1e-6
        q = rng.uniform(.12, .2)
        leaves.add([p - d * q, p - s * .022, p + d * q - (0, .05, 0), p + s * .022], [(0, 1, 2, 3)], ['#5f8a3c', '#7fa84d', '#4c7534'][k % 3], up=True)
for i in range(48):
    p = np.array((rng.uniform(0, .56), rng.uniform(.36, .55), rng.uniform(-1.35, 4.75)))
    d = rng.normal(size=3) * (1, .3, 1); d /= np.linalg.norm(d); s = np.cross(d, (0, 1, 0)); s /= np.linalg.norm(s) + 1e-6
    leaves.add([p - d * .16, p - s * .06, p + d * .16, p + s * .06], [(0, 1, 2, 3)], ['#3f6d35', '#558a43'][i % 2], up=True)
leaves.emit('hall', 'leaf')
for z in (-.4, 1.5, 3.7):
    for k in range(7): wall(m, SILVER, -.72 + k * .075, -.67 + k * .075, .24, .27, z - .8, z + .8)
    for k in range(5): wall(m, SILVER, -.20 + k * .018, -.185 + k * .018, .30 + k * .055, .335 + k * .055, z - .8, z + .8)
    for q in (-.6, .6): wall(m, STEEL, -.68, -.2, 0, .24, z + q - .02, z + q + .02)

# ---- 사무동 로비: 2층 높이. 카페와 안내판
wall(b, '#e2e0d8', -14.3, -6.3, 3.02, 3.08, 0, 6.5)
wall(b, '#cfc7b8', -14.3, -6.4, 0, 3.05, -.12, 0)
for i in range(26): wall(w, ['#a9825a', '#b58e64', '#9c764f'][i % 3], -14.2 + i * .29, -14.2 + i * .29 + .22, .06, 3.02, .0, .05)
for i in range(5): wall(g, '#fff2d2', -13.6, -7.0, 3.0, 3.02, .8 + i * 1.3, .9 + i * 1.3)
wall(w, WOOD, -13.9, -13.2, 0, .55, 1.0, 5.2); wall(b, '#f1efe8', -13.95, -13.1, .55, .60, .95, 5.25)
wall(b, '#4a4f50', -14.28, -14.2, 1.2, 2.3, 1.2, 5.0)
for i in range(3): wall(g, '#ffe3b0', -14.2, -14.19, 1.35, 2.15, 1.35 + i * 1.22, 2.4 + i * 1.22)
block('hall', 'metal', SILVER, (.34, .32, .5), (-13.6, .77, 1.7), bevel=.03)
for i in range(5):
    lathe('hall', 'paint', '#f6f4ee', [(.035, 0), (.05, .09), (.044, .09), (.03, .01)], (-13.4, .61, 2.6 + i * .16), n=10)
for z in (2, 3.1, 4.2):
    tube('hall', 'metal', DARK, [(-13.55, 3.05, z), (-13.55, 2.2, z)], .008, 4)
    lathe('hall', 'metal', '#c98f3d', [(.02, .16), (.16, 0), (.15, 0), (.01, .14)], (-13.55, 2.05, z), n=14)
    ball('hall', 'glow', '#fff0c8', (-13.55, 2.07, z), .05, 6, 8)
for x, z in ((-11.4, 2.0), (-11.6, 4.4), (-7.9, 4.8), (-9.4, 2.9)):
    lathe('hall', 'paint', '#f4f2ea', [(0, .46), (.34, .46), (.34, .49), (0, .49)], (x, 0, z), n=20)
    lathe('hall', 'metal', STEEL, [(.18, 0), (.18, .02), (.025, .04), (.025, .46)], (x, 0, z), n=12)
    for a in (.4, 2.5, 4.6):
        q = (x + .52 * math.cos(a), z + .52 * math.sin(a))
        block('hall', 'paint', ['#d9603f', '#2f6ea8', '#e2b23c'][int(a) % 3], (.24, .04, .24), (q[0], .28, q[1]), bevel=.015, rot=(0, -a, 0))
        block('hall', 'paint', ['#d9603f', '#2f6ea8', '#e2b23c'][int(a) % 3], (.03, .24, .24), (q[0] + .12 * math.cos(a), .42, q[1] + .12 * math.sin(a)), bevel=.012, rot=(0, -a, 0))
        for s in (-.08, .08): wall(m, STEEL, q[0] + s - .01, q[0] + s + .01, 0, .27, q[1] + s - .01, q[1] + s + .01)
# 전광판 틀(그림은 src/sky-island.js가 띄운다)과 스튜디오 문
wall(b, '#20272a', .68, .8, 2.55, 5.45, -.3, 5.1)

b.emit('hall', 'paint'); m.emit('hall', 'metal'); c.emit('hall', 'clear'); w.emit('hall', 'wood'); g.emit('hall', 'glow'); pane.emit('hall', 'glass')

# ---- 움직이는 유리 승강기, 미닫이문 한 짝(x=0 가운데), 회전문 날개
b, m, c, g = Batch(), Batch(), Batch(), Batch()
x, _, z = CAB
wall(b, '#e8ebe8', x - .50, x + .50, -.09, .015, z - .50, z + .50); wall(b, '#e8ebe8', x - .50, x + .50, 1.40, 1.50, z - .50, z + .50)
wall(g, '#fff6dc', x - .38, x + .38, 1.385, 1.40, z - .38, z + .38)
for q in (-.49, .49):
    if q > 0:                                                                         # 앞은 열리는 문(panel)이 막는다
        wall(c, '#b6dcd6', x - .5, x + .5, .02, 1.4, z + q - .008, z + q + .008)
        wall(m, SILVER, x - .48, x + .48, .48, .51, z + q * .94 - .012, z + q * .94 + .012)
    for u in (-.49, .49): wall(m, STEEL, x + u - .02, x + u + .02, 0, 1.42, z + q - .02, z + q + .02)
wall(m, STEEL, x + .46, x + .49, .02, .92, z - .42, z - .28); wall(m, DARK, x + .452, x + .46, .58, .88, z - .41, z - .29); wall(g, '#ffd27a', x + .447, x + .452, .66, .80, z - .375, z - .325)
b.emit('cab', 'paint'); m.emit('cab', 'metal'); c.emit('cab', 'clear'); g.emit('cab', 'glow')
c, m = Batch(), Batch()
wall(c, '#a9d2cc', -.46, .46, .05, 1.95, -.012, .012)
for y in (.03, 1.96): wall(m, SILVER, -.475, .475, y - .03, y + .03, -.02, .02)
for u in (-.46, .46): wall(m, SILVER, u - .018, u + .018, 0, 1.98, -.02, .02)
c.emit('door', 'clear'); m.emit('door', 'metal')
c, m = Batch(), Batch()                                                               # 승강기 문 한 짝(x=0 가운데)
wall(c, '#a9d2cc', -.115, .115, .03, 1.39, -.005, .005)
for y in (.03, 1.385): wall(m, SILVER, -.125, .125, y - .02, y + .015, -.009, .009)
for u in (-.118, .118): wall(m, SILVER, u - .008, u + .008, .01, 1.4, -.009, .009)
c.emit('panel', 'clear'); m.emit('panel', 'metal')
x, _, z = (-2.7, 0, 6.5)
c, m = Batch(), Batch()
for a in range(4):
    t = a * math.pi / 2 + math.pi / 4
    q = lambda r, s, y: (x + r * math.cos(t) - s * math.sin(t), y, z + r * math.sin(t) + s * math.cos(t))
    c.add([q(.04, 0, .06), q(.88, 0, .06), q(.88, 0, 1.92), q(.04, 0, 1.92)], [(0, 1, 2, 3)], '#a9d2cc')
    for y in (.05, .5, 1.92): c.add([q(.04, -.012, y), q(.88, -.012, y), q(.88, -.012, y + .035), q(.04, -.012, y + .035)], [(0, 1, 2, 3), (3, 2, 1, 0)], SILVER)
    tube('revolve', 'metal', SILVER, [q(.88, 0, .04), q(.88, 0, 1.95)], .016, 5)
tube('revolve', 'metal', SILVER, [(x, 0, z), (x, 2.0, z)], .035, 8)
c.emit('revolve', 'clear')
lathe('hall', 'metal', '#bfc6c4', [(0, 2.0), (1.0, 2.0), (1.0, 2.12), (0, 2.12)], (x, 0, z), n=32)
lathe('hall', 'metal', '#bfc6c4', [(.93, .022), (.99, .022), (.99, .05), (.93, .05), (.93, .022)], (x, 0, z), n=32)
for s in (-1, 1):                                                                     # 회전문을 감싼 둥근 유리
    v = [(x + .96 * math.cos(t) * s, y, z + .96 * math.sin(t)) for y in (.04, 2.0) for t in np.linspace(-.75, .75, 9)]
    hard('hall', 'clear', '#a9d2cc', v, [(i, i + 1, 10 + i, 9 + i) for i in range(8)], sharp=80)
export('sky-lobby.glb', reach=.9, dark=.5, samples=24, compress=True)
