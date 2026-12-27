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
      {'floor': (.16, .05, 0), 'carpet': (.95, 0, 0), 'paint': (.55, 0, 0), 'metal': (.32, .5, 0), 'wood': (.6, 0, 0), 'glass': (.1, 0, 1), 'leaf': (.8, 0, 0), 'clear': (.05, 0, 1), 'glow': (.5, 0, 1)})
rng = np.random.default_rng(5)
F = 1.545
WHITE, SILVER, STEEL, DARK, WOOD = '#eef0ed', '#cfd5d4', '#a9b4b7', '#3a4347', '#a9825a'


def wall(b, color, x0, x1, y0, y1, z0, z1, **kw):
    b.box(color, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)


# ---- 윤이 나는 바닥
b = Batch()
def tiles(tones, x0, x1, z0, z1, step, y=0, rim=None, bed=None):
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step)
    gap = .004 if y < 1 else .0015
    for i in range(nx):
        for j in range(nz):
            x, z, sx, sz = x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz, (x1 - x0) / nx, (z1 - z0) / nz
            edge = rim and (i in (0, nx - 1) or j in (0, nz - 1))
            wall(b, rim if edge else tones[rng.integers(len(tones))], x + gap, x + sx - gap, y, y + .022, z + gap, z + sz - gap, skip=(0, 1, 2, 4, 5))
    under = bed or (.017 if y < 1 else .002)                                                  # 높은 층은 좌표가 성기게 저장되어 넉넉히 띄운다
    wall(b, '#5d605e', x0, x1, y - .02, y + under, z0, z1, skip=(0, 1, 2, 4, 5))
tiles(['#d3d4ce', '#dadbd5', '#cccdc7'], -6.3, .9, -1.6, 6.5, .8, rim='#6f7577')
tiles(['#d3d4ce', '#cccdc7'], -11, -9.7, 6.5, 10.12, .65, .025, bed=.0145)      # 저장 단위(약 .008)로 맞춰져도 광장 돌, 밑판, 타일이 서로 다른 높이에 남는다
tiles(['#b9ae9d', '#c1b6a5', '#b1a695'], -14.3, -6.3, .05, 6.5, .9)
Y = 6 * F
tiles(['#cbc4b8', '#d3ccc0'], -11, -9.7, 6.5, 10.1, .65, Y)
b.emit('hall', 'floor', grid=.42)
b = Batch()
tiles(['#5f7076', '#67787e', '#586970', '#6d7c80'], -14.3, -6.3, -1, 6.5, .6, Y)          # 7층: 이중바닥 위의 카펫 타일
wall(b, '#3f4547', -4.85, -.55, .024, .032, 4.75, 5.45, skip=(2,)); wall(b, '#4a4038', -13.0, -12.75, .024, .03, 1.2, 5.0, skip=(2,))   # 흙털이 매트
b.emit('hall', 'carpet', grid=.42)


# ---- 되풀이해 쓰는 가구
def leaf_blade(batch, tone, root, tip, wide, sag=.1):
    a, d = np.array(root, float), np.array(tip, float)
    side = np.cross(d - a, (0, 1, 0)); side /= np.linalg.norm(side) + 1e-6
    mid = (a + d) / 2 + (0, sag, 0)
    batch.add([a, mid - side * wide, mid + side * wide, d], [(0, 1, 3), (0, 3, 2)], tone, up=True)


def plant(x, y, z, tall, green=('#3f6d35', '#558a43', '#6b9c4e')):
    lathe('hall', 'paint', '#ece8de', [(.0, 0), (.13, 0), (.17, .02), (.19, .30), (.17, .30), (.16, .26), (0, .26)], (x, y, z), n=20)
    lathe('hall', 'paint', '#4a3526', [(.165, .27), (0, .275)], (x, y, z), n=16)
    for i in range(34):
        a, k = i * 2.4, rng.uniform(.35, 1)
        reach = .10 + .34 * k * tall
        leaf_blade(leaves, green[i % 3], (x + .02 * math.cos(a), y + .27, z + .02 * math.sin(a)), (x + reach * math.cos(a), y + .3 + tall * (1.15 - k * .75), z + reach * math.sin(a)), rng.uniform(.035, .06), .16 * tall)


def shell(x, y, z, a, color, wide=.15, joint='hall'):
    """등받이까지 한 장으로 휜 의자 앉음판. a는 등이 향한 쪽."""
    side = curve([(.17, .004, 0), (.13, -.006, 0), (.04, -.014, 0), (-.05, -.010, 0), (-.115, .02, 0), (-.15, .09, 0), (-.172, .18, 0), (-.186, .26, 0), (-.192, .31, 0)], 2)
    v, rows, across = [], len(side), 11
    for i, (d, h, _) in enumerate(side):
        t = i / (rows - 1)
        half = wide * min(1, .80 + 1.6 * t) * (1 if t < .55 else 1 - .42 * ((t - .55) / .45) ** 2.4)      # 앞은 조금 좁고 어깨는 둥글다
        for q in np.linspace(-1, 1, across):
            curl, lift = .034 * abs(q) ** 2.2, max(0, min(1, (t - .38) / .25))
            back, up, w_ = -(d + curl * lift), h + curl * (1 - lift), half * q
            v.append((x + back * math.cos(a) - w_ * math.sin(a), y + up, z + back * math.sin(a) + w_ * math.cos(a)))
    f = [(i * across + j, i * across + j + 1, (i + 1) * across + j + 1, (i + 1) * across + j) for i in range(rows - 1) for j in range(across - 1)]
    hard(joint, 'paint', color, v, f, sharp=80)
    rim = [v[j] for j in range(across)] + [v[i * across + across - 1] for i in range(1, rows)] + [v[(rows - 1) * across + j] for j in range(across - 2, -1, -1)] + [v[i * across] for i in range(rows - 2, -1, -1)]
    tube(joint, 'paint', color, rim, .009, 5)


def cup(x, y, z, tone='#f6f4ee', r_=.032):
    lathe('hall', 'paint', tone, [(r_ * .7, 0), (r_, .055), (r_ * .88, .055), (r_ * .6, .012), (0, .012)], (x, y, z), n=12)
    lathe('hall', 'paint', '#4a2c18', [(r_ * .84, .046), (0, .046)], (x, y, z), n=12)


# ---- 아트리움 양옆: 사무동은 유리 커튼월(겉모형), 스튜디오동은 층마다 흰 띠와 유리
b, m, c, w, g, pane = Batch(), Batch(), Batch(), Batch(), Batch(), Batch()
for y0, y1, z0, z1 in ((0, 1.5, -1.6, 5.2), (0, 1.5, 6.1, 6.5), (1.5, F + .5, -1.6, 6.5)): wall(b, '#dadeda', .8, .9, y0, y1, z0, z1)   # 스튜디오 문을 비운다
for k in range(1, 8):
    for z0, z1 in (((-1.6, 1.93), (2.87, 6.5)) if k == 6 else ((-1.6, 6.5),)):            # 7층은 구름다리에서 편집실로 드는 문을 비운다
        wall(b, WHITE, .74, .9, k * F + .02, k * F + .5, z0, z1)
        wall(pane, '#5f9c98', .80, .84, k * F + .5, (k + 1) * F + .02, z0, z1)
    if k == 6: wall(pane, '#5f9c98', .80, .84, k * F + 1.34, (k + 1) * F + .02, 1.93, 2.87)
    for i in range(9):
        if k == 6 and i == 4: continue
        wall(m, SILVER, .77, .80, k * F + .5, (k + 1) * F + .02, -1.6 + i * 1.0125 - .015, -1.6 + i * 1.0125 + .015)
for z in (.1, 2.2, 4.3, 6.35):
    lathe('hall', 'paint', '#e6e9e6', [(.17, k * .305) for k in range(11)], (-6.36, 0, z), n=20)
    lathe('hall', 'metal', STEEL, [(.17, .02), (.195, .02), (.195, .10), (.172, .115)], (-6.36, 0, z), n=20)
    lathe('hall', 'metal', STEEL, [(.172, 2.86), (.185, 2.87), (.185, 2.90), (.172, 2.91)], (-6.36, 0, z), n=20)
for y in (.40, .77, 1.14): wall(m, STEEL, .792, .801, y, y + .012, -1.6, 5.2)
for i in range(6): wall(m, STEEL, .792, .801, .34, 1.5, -.4 + i * 1.12 - .005, -.4 + i * 1.12 + .005)
wall(b, WHITE, -6.5, -6.18, 2.95, 3.3, -1.6, 6.5)
wall(b, '#cfc7b8', -6.42, -6.22, 0, 3.0, -1.6, .02); wall(m, STEEL, -6.222, -6.205, .02, .11, -1.6, .02)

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
    tube('hall', 'metal', STEEL, [(-6.3, Y + .52, z), (.8, Y + .52, z)], .026, 10)
    wall(g, '#dff1ff', -6.3, .8, Y + .002, Y + .010, z - math.copysign(.034, z - mid) - .006, z - math.copysign(.034, z - mid) + .006)
    for i in range(18): wall(m, SILVER, -6.12 + i * .4 - .025, -6.12 + i * .4 + .025, Y + .01, Y + .09, z - .022, z + .022)
    for i in (1, 3, 5, 7):
        x = -6.1 + i * .85
        tube('hall', 'metal', SILVER, [(x, Y, z), (x, 15.8 - (x + 6.3) / 4.5 - .9, z)], .014, 5)
for z in (mid - .47, mid + .47): wall(m, DARK, .72, .92, Y, Y + 1.33, z - .02, z + .02)       # 편집실로 드는 문틀
wall(m, DARK, .72, .92, Y + 1.30, Y + 1.34, mid - .49, mid + .49); wall(b, '#20262a', .70, .78, Y + 1.36, Y + 1.56, mid - .42, mid + .42)

# ---- 7층 사무 공간: 기둥이 없다
wall(b, '#eceeea', -14.3, -6.3, Y + 1.46, Y + 1.5, -1, 6.5, skip=(3,))
for i in range(1, 14): wall(m, '#c3c9c7', -14.3 + i * .6 - .006, -14.3 + i * .6 + .006, Y + 1.443, Y + 1.462, -1, 6.5)
for i in range(1, 13): wall(m, '#c3c9c7', -14.3, -6.3, Y + 1.443, Y + 1.462, -1 + i * .6 - .006, -1 + i * .6 + .006)
wall(b, '#d9d4c8', -14.3, -6.3, Y, Y + 1.46, -1.1, -1.0); wall(m, STEEL, -14.3, -6.3, Y + .02, Y + .09, -1.0, -.985)
for i in range(6): wall(g, '#fff8e8', -13.4 + i * 1.2, -13.28 + i * 1.2, Y + 1.44, Y + 1.455, -.6, 6.1)
for i in range(5):                                                                   # 천장 공조구
    lathe('hall', 'metal', '#dfe3e0', [(.13, 1.452), (.13, 1.44), (.10, 1.436), (.10, 1.445), (.06, 1.436), (.06, 1.445), (0, 1.440)], (-12.8 + i * 1.2, Y, 2.0), n=20)
def screen(x, z, way):
    """모니터: 얇은 테두리와 받침. way는 화면이 보는 쪽(±x). 화면은 겹쳐 깜박이지 않게 src/sky-suites.js가 붙인다."""
    block('hall', 'metal', '#23292b', (.018, .215, .37), (x, Y + .455, z), bevel=.006)
    wall(m, STEEL, x - way * .03 - .012, x - way * .03 + .012, Y + .30, Y + .47, z - .018, z + .018)
    block('hall', 'metal', STEEL, (.12, .008, .16), (x - way * .02, Y + .304, z), bevel=.003)
def task_chair(x, z, a, color):
    y = Y
    for k in range(5):
        t = a + k * math.tau / 5
        tube('hall', 'metal', '#2f3638', [(x, y + .065, z), (x + .13 * math.cos(t), y + .035, z + .13 * math.sin(t))], .012, 6)
        ball('hall', 'metal', '#1e2324', (x + .135 * math.cos(t), y + .018, z + .135 * math.sin(t)), .018, 5, 8)
    tube('hall', 'metal', STEEL, [(x, y + .06, z), (x, y + .20, z)], .016, 8)
    block('hall', 'carpet', color, (.27, .05, .27), (x, y + .225, z), bevel=.022, rot=(0, -a, 0))
    bx, bz = x + .14 * math.cos(a), z + .14 * math.sin(a)
    tube('hall', 'metal', '#2f3638', [(x + .06 * math.cos(a), y + .2, z + .06 * math.sin(a)), (bx + .03 * math.cos(a), y + .22, bz + .03 * math.sin(a)), (bx + .02 * math.cos(a), y + .4, bz + .02 * math.sin(a))], .012, 6)
    block('hall', 'carpet', color, (.035, .28, .25), (bx, y + .43, bz), bevel=.016, rot=(0, -a, 0))
mb = Batch()                                                                         # 모서리를 깎아 낼 가구
for i in range(2):
    way = 1 - 2 * i                                                                  # 두 줄이 마주 본다
    for j in range(5):
        x, z = -13.35 + i * .72, -.2 + j * 1.25
        block('hall', 'wood', '#c9a679', (.68, .028, 1.14), (x, Y + .286, z), bevel=.008)
        for q in (-.52, .52): wall(m, STEEL, x - .3, x + .3, Y, Y + .27, z + q - .012, z + q + .012)
        wall(mb, '#e4e6e2', x - .26, x + .08, Y + .02, Y + .25, z + .30, z + .49)      # 서랍
        for k in range(3): wall(m, STEEL, x - way * .27 - .006 if way > 0 else x + .082, x - way * .27 + .006 if way > 0 else x + .092, Y + .20 - k * .075, Y + .21 - k * .075, z + .35, z + .44)
        for q in (-.25, .25):
            screen(x + .16 * way, z + q, -way)
            wall(mb, ['#2f3638', '#e9ebe8'][rng.integers(2)], x - .10 * way - .055, x - .10 * way + .055, Y + .301, Y + .311, z + q - .14, z + q + .14)
            ball('hall', 'paint', '#2f3638', (x - .10 * way, Y + .308, z + q + .19), .022, 5, 8)
            task_chair(x - .52 * way, z + q * 1.05, math.pi if way > 0 else 0, ['#2b5d8c', '#3b4a50', '#c0562f'][(i + j + (q > 0)) % 3])
        cup(x - .02 * way, Y + .30, z + .03, ['#f6f4ee', '#2f6ea8', '#d9603f'][j % 3])
        for k in range(rng.integers(1, 4)): wall(mb, ['#ffffff', '#f3efe2', '#e2b23c', '#2f6ea8'][k], x + .20 * way - .07, x + .20 * way + .07, Y + .301 + k * .008, Y + .308 + k * .008, z - .055 + k * .01, z + .045 + k * .01)
wall(mb, '#7f9296', -13.0, -12.98, Y + .18, Y + .52, -.75, 5.35); wall(m, STEEL, -13.005, -12.975, Y + .52, Y + .53, -.75, 5.35)
block('hall', 'wood', WOOD, (1.5, .035, 1.0), (-8.5, Y + .355, 4.85), bevel=.012)
for x in (-9.0, -8.0): wall(m, STEEL, x - .03, x + .03, Y, Y + .34, 4.6, 5.1); wall(m, STEEL, x - .12, x + .12, Y + .02, Y + .035, 4.5, 5.2)
lathe('hall', 'metal', DARK, [(.09, .373), (.10, .385), (.05, .40), (0, .40)], (-8.5, Y, 4.85), n=16)
for x, z in ((-9.0, 4.15), (-8.0, 4.15), (-9.0, 5.55), (-8.0, 5.55)): task_chair(x, z, math.copysign(math.pi / 2, z - 4.85), '#2f6ea8')
for q in (-.32, .30): wall(mb, '#ffffff', -8.62 + q, -8.42 + q, Y + .373, Y + .377, 4.55, 4.68)
# 뒷벽의 낮은 책장과 서류철, 화이트보드, 벽시계
for k in range(9):
    x = -13.9 + k * .8
    wall(mb, '#e9e6dd', x, x + .78, Y + .02, Y + .05, -.98, -.70); wall(mb, '#e9e6dd', x, x + .78, Y + .56, Y + .59, -.98, -.70); wall(mb, '#e9e6dd', x, x + .78, Y + .29, Y + .31, -.98, -.70)
    for q in (0, .76): wall(mb, '#e9e6dd', x + q, x + q + .02, Y + .02, Y + .58, -.98, -.70)
    wall(b, '#8d887c', x, x + .78, Y + .02, Y + .58, -.985, -.96)
    for shelf in (.05, .31):
        at = x + .03
        while at < x + .70:
            w_, h_ = rng.uniform(.018, .045), rng.uniform(.15, .215)
            if rng.random() < .86: wall(b, ['#2f6ea8', '#d9603f', '#e2b23c', '#f1efe8', '#5a7f6b', '#3a4347', '#8a5a78'][rng.integers(7)], at, at + w_ - .003, Y + shelf, Y + shelf + h_, -.94, -.94 + rng.uniform(.15, .19))
            at += w_
wall(mb, '#cfd5d4', -11.2, -9.2, Y + .72, Y + 1.32, -1.0, -.98); wall(b, '#fbfcfa', -11.17, -9.23, Y + .75, Y + 1.29, -.98, -.96)
for k in range(14):
    x0, y0 = -11.05 + (k % 5) * .37, Y + 1.2 - (k // 5) * .15
    wall(b, ['#2b5d8c', '#c0562f', '#3a4347'][k % 3], x0, x0 + rng.uniform(.12, .3), y0, y0 + .014, -.962, -.944)
lathe('hall', 'paint', '#f6f6f2', [(0, .02), (.13, .02), (.145, .03), (.15, 0)], (-12.6, Y + 1.1, -1.0), axis='z', n=28)
for a, q in ((.9, .10), (2.4, .07)): wall(m, DARK, -12.604, -12.596, Y + 1.1, Y + 1.1 + q, -.975, -.972); wall(m, DARK, -12.6, -12.6 + q * .7, Y + 1.096, Y + 1.104, -.975, -.972)
# ---- 승강기 앞 통로: 1층과 7층은 열려 있고 나머지 층은 벽이 보인다
for y, h in ((0, 3.0), (Y, 1.46)):
    for x0, x1 in ((-11.06, -11.0), (-9.7, -9.64)): wall(b, '#d5cdbf', x0, x1, y, y + h, 6.4, 9.0)
    for x0, x1 in ((-14.3, -11.03), (-9.67, -6.3)): wall(b, '#d5cdbf', x0, x1, y, y + h, 6.45, 6.52)
    wall(g, '#fff2d2', -10.45, -10.25, y + h - .08, y + h - .06, 6.8, 8.9 if y == 0 else 9.8)
    for x, way in ((-11.0, 1), (-9.7, -1)):                                          # 걸레받이, 돌판 줄눈, 액자
        face = lambda a, c: (min(x + way * a, x + way * c), max(x + way * a, x + way * c))
        wall(m, STEEL, *face(0, .012), y + .02, y + .10, 6.52, 9.0)
        for z in (7.14, 7.76, 8.38): wall(m, '#8f897b', *face(0, .008), y + .1, y + min(h, 1.46), z - .004, z + .004)
        for k, z in enumerate((7.45, 8.07)):
            wall(mb, '#2f3638', *face(.0, .022), y + .62, y + 1.08, z - .22, z + .22); wall(b, '#f4f1e8', *face(.02, .030), y + .635, y + 1.065, z - .205, z + .205)
            tone = [['#0f63ad', '#ef8a2b'], ['#d9603f', '#2f6ea8'], ['#5a9a7a', '#e2b23c'], ['#7a5a8a', '#4aa0c0']][k + (0 if way > 0 else 2)]
            for q, (r_, c_) in enumerate(((.13, tone[0]), (.075, tone[1]), (.035, '#f4f1e8'))):
                lathe('hall', 'paint', c_, [(0, way * (.040 + q * .010)), (r_, way * (.040 + q * .010)), (r_, way * .028)], (x, y + .86 - q * .012, z + q * .018), axis='x', n=28)
    wall(m, DARK, -9.715, -9.70, y + .52, y + .74, 8.72, 8.82)                          # 부름 단추
    for q in (.58, .67): wall(g, '#ffd27a', -9.718, -9.714, y + q - .016, y + q + .016, 8.75, 8.79)
    wall(m, DARK, -10.55, -10.15, y + 1.40, y + 1.455, 10.03, 10.06); wall(g, '#ff9b4a', -10.40, -10.30, y + 1.412, y + 1.444, 10.026, 10.03)
for k in range(1, 22):
    if k == 6: continue
    wall(b, '#dfe3e0', -11, -9.7, k * F, k * F + .07, 9.0, 10.12)
    wall(pane, '#5f9c98', -11, -9.7, k * F + .07, (k + 1) * F, 8.96, 9.0)
    wall(g, '#fff2d2', -10.7, -10.0, (k + 1) * F - .05, (k + 1) * F - .03, 9.2, 9.9)
wall(b, '#dfe3e0', -11, -9.7, Y - .1, Y - .02, 9.0, 10.12); wall(b, '#dfe3e0', -11, -9.7, 33.9, 34.0, 9.0, 10.12)

# ---- 안내대와 출입 게이트
arc = lambda rx, rz, n=25, t0=.12: [(-2.7 + rx * math.cos(t), .2 + rz * math.sin(t)) for t in np.linspace(t0, math.pi - t0, n)]
outer, inner = arc(1.5, .75), arc(1.2, .45)[::-1]
slab('hall', 'metal', DARK, arc(1.46, .71) + inner, 0, .07, 'y', bevel=.004)
slab('hall', 'floor', '#e9e8e2', outer + inner, .08, .50, 'y', bevel=.012)
slab('hall', 'wood', WOOD, arc(1.57, .82) + arc(1.16, .41)[::-1], .53, .57, 'y', bevel=.010)
rib = Batch()
for t in np.linspace(.16, math.pi - .16, 74): rib.box('#b08a60', (.022, .30, .03), (-2.7 + 1.505 * math.cos(t), .285, .2 + .755 * math.sin(t)), math.atan2(math.cos(t) / 1.5, math.sin(t) / .75))
rib.emit('hall', 'wood')
for t0, t1 in zip(np.linspace(.13, math.pi - .13, 41), np.linspace(.13, math.pi - .13, 41)[1:]):
    p = lambda t, rx, y: (-2.7 + rx * math.cos(t), y, .2 + (rx - .75) * math.sin(t))
    g.add([p(t0, 1.505, .505), p(t1, 1.505, .505), p(t1, 1.505, .525), p(t0, 1.505, .525)], [(0, 1, 2, 3)], '#fff0cf', core=(-2.7, .5, .2))
    g.add([p(t0, 1.465, .072), p(t1, 1.465, .072), p(t1, 1.50, .078), p(t0, 1.50, .078)], [(0, 1, 2, 3)], '#fff0cf')
for x in (-3.2, -2.2):
    block('hall', 'metal', '#23292b', (.34, .20, .018), (x, .71, .42), bevel=.006, rot=(.12, 0, 0))
    wall(m, STEEL, x - .02, x + .02, .57, .68, .425, .445); block('hall', 'metal', STEEL, (.16, .008, .10), (x, .574, .43), bevel=.003)
    wall(g, '#9fd0f2', x - .155, x + .155, .625, .795, .402, .406)
    wall(mb, '#2f3638', x - .12, x + .12, .572, .582, .26, .33)
block('hall', 'paint', '#2f3638', (.13, .03, .13), (-2.7, .585, .72), bevel=.01); block('hall', 'paint', '#2f3638', (.04, .03, .15), (-2.735, .61, .72), bevel=.012)   # 전화기
lathe('hall', 'clear', '#bfe0dc', [(.035, 0), (.05, .06), (.03, .13), (.038, .15)], (-1.85, .57, .68), n=16)      # 꽃병
for k in range(9):
    a, q = k * 2.4, .03 + .008 * k
    tip = (-1.85 + q * math.cos(a), .80 + .018 * (k % 4), .68 + q * math.sin(a))
    tube('hall', 'leaf', '#5f8a3c', [(-1.85, .60, .68), tip], .004, 4); ball('hall', 'leaf', ['#f3efe2', '#e88aa0', '#e9c94c'][k % 3], tip, .024, 5, 8)
for x in (-12.4, -11.08, -9.62, -8.3):
    slab('hall', 'metal', SILVER, [(x - .06, 5.5), (x + .06, 5.5), (x + .06, 6.3), (x - .06, 6.3)], 0, .48, 'y', bevel=.02)
    wall(g, '#57d98b', x - .03, x + .03, .482, .487, 5.6, 5.7); wall(m, DARK, x - .045, x + .045, .481, .485, 5.78, 5.98)
    for q in (-.061, .061): wall(g, '#bfe9ff', x + q - .001, x + q + .001, .36, .375, 5.58, 6.22)
    if x in (-12.4, -9.62): wall(c, '#a9d2cc', x + .06, x + 1.26, .1, .46, 5.89, 5.91)

# ---- 대나무 화단과 은빛 긴 의자
wall(b, '#c6c1b4', -.05, .8, 0, .33, -1.5, 4.9); wall(mb, '#d9d5ca', -.075, .06, .33, .36, -1.52, 4.92); wall(b, '#6b5a43', .02, .74, .30, .345, -1.43, 4.83)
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
for z in (-.9, .5, 1.9, 3.3, 4.5): lathe('hall', 'glow', '#fff0c8', [(.035, .352), (0, .358)], (.12, 0, z), n=12)
for i in range(48):
    p = np.array((rng.uniform(0, .56), rng.uniform(.36, .55), rng.uniform(-1.35, 4.75)))
    d = rng.normal(size=3) * (1, .3, 1); d /= np.linalg.norm(d); s = np.cross(d, (0, 1, 0)); s /= np.linalg.norm(s) + 1e-6
    leaves.add([p - d * .16, p - s * .06, p + d * .16, p + s * .06], [(0, 1, 2, 3)], ['#3f6d35', '#558a43'][i % 2], up=True)
leaves.emit('hall', 'leaf')
for z in (-.4, 1.5, 3.7):
    for k in range(7): wall(mb, SILVER, -.72 + k * .075, -.665 + k * .075, .24, .268, z - .8, z + .8)
    for k in range(5): wall(mb, SILVER, -.20 + k * .018, -.182 + k * .018, .30 + k * .055, .342 + k * .055, z - .8, z + .8)
    for q in (-.6, .6):
        tube('hall', 'metal', STEEL, [(-.70, .0, z + q), (-.66, .235, z + q)], .016, 8); tube('hall', 'metal', STEEL, [(-.22, .0, z + q), (-.22, .235, z + q), (-.12, .57, z + q)], .016, 8)
        wall(m, STEEL, -.71, -.2, .222, .24, z + q - .016, z + q + .016)

# ---- 사무동 로비: 2층 높이. 카페와 안내판
wall(b, '#e2e0d8', -14.3, -6.3, 3.02, 3.08, 0, 6.5)
wall(b, '#cfc7b8', -14.3, -6.4, 0, 3.05, -.12, 0)
for i in range(26): wall(w, ['#a9825a', '#b58e64', '#9c764f'][i % 3], -14.2 + i * .29, -14.2 + i * .29 + .22, .06, 3.02, .0, .05)
for i in range(5): wall(g, '#fff2d2', -13.6, -7.0, 3.0, 3.015, .8 + i * 1.3, .9 + i * 1.3); wall(m, '#b9bfbd', -13.64, -6.96, 3.005, 3.02, .78 + i * 1.3, .92 + i * 1.3)
for i in range(1, 9): wall(m, '#bdbbb3', -14.3 + i * .9 - .005, -14.3 + i * .9 + .005, 3.014, 3.022, 0, 6.5)
for i in range(5):
    for j in range(4):
        at = (-13.4 + i * 1.6, 0, 1.5 + j * 1.3)
        lathe('hall', 'metal', '#e6e8e5', [(.075, 3.02), (.075, 3.008), (.055, 3.006), (.050, 3.016)], at, n=16); lathe('hall', 'glow', '#fff0cf', [(.05, 3.012), (0, 3.012)], at, n=12)
wall(m, STEEL, -14.3, -6.5, .02, .07, .05, .062)
wall(b, '#4a3a2c', -13.86, -13.24, 0, .08, 1.04, 5.16); wall(w, '#8d6a48', -13.9, -13.22, .08, .55, 1.0, 5.2)
for i in range(62): wall(w, ['#a9825a', '#b58e64', '#9c764f'][i % 3], -13.215, -13.185, .10, .535, 1.02 + i * .0675, 1.066 + i * .0675)
wall(g, '#ffe3b0', -13.235, -13.20, .537, .546, 1.0, 5.2)
slab('hall', 'floor', '#efeee8', [(-13.97, .93), (-13.08, .93), (-13.08, 5.27), (-13.97, 5.27)], .55, .60, 'y', bevel=.012)
wall(b, '#4a4f50', -14.28, -14.2, 1.2, 2.3, 1.2, 5.0); wall(m, STEEL, -14.21, -14.17, 1.17, 1.2, 1.2, 5.0); wall(m, STEEL, -14.21, -14.17, 2.3, 2.33, 1.2, 5.0)
for i in range(3): wall(g, '#ffe3b0', -14.2, -14.19, 1.35, 2.15, 1.35 + i * 1.22, 2.4 + i * 1.22)
# 커피 기계: 두 갈래 추출구와 데우는 선반
mx, mz = -13.62, 1.75
block('hall', 'metal', '#d5d9d8', (.32, .10, .62), (mx, .66, mz), bevel=.018); block('hall', 'metal', '#c6cccb', (.18, .20, .62), (mx - .07, .80, mz), bevel=.02)
block('hall', 'metal', '#d5d9d8', (.34, .10, .64), (mx + .01, .94, mz), bevel=.022); wall(m, '#2f3638', mx + .18, mx + .183, .91, .97, mz - .28, mz + .28)
for q in (-.15, .15):
    lathe('hall', 'metal', '#8f999a', [(.0, .845), (.035, .845), (.038, .89), (.03, .90)], (mx + .10, 0, mz + q), n=14)
    tube('hall', 'metal', '#2a1d14', [(mx + .13, .855, mz + q), (mx + .25, .845, mz + q)], .012, 7); cup(mx + .10, .71, mz + q)
    ball('hall', 'glow', '#7fd0ff', (mx + .185, .94, mz + q), .008, 4, 6)
for q in (-.28, .28): tube('hall', 'metal', '#e3e7e6', [(mx + .14, .90, mz + q), (mx + .19, .86, mz + q), (mx + .17, .74, mz + q)], .007, 6)
for i in range(5):
    for j in range(2): lathe('hall', 'paint', '#f6f4ee', [(.026, .99), (.033, 1.04), (.028, 1.04), (0, 1.0)], (mx - .06 + j * .1, 0, mz - .22 + i * .11), n=10)
for q in (2.22, 2.42):                                                              # 원두 분쇄기
    block('hall', 'metal', DARK, (.13, .24, .12), (-13.66, .72, q), bevel=.012); lathe('hall', 'clear', '#c9dcd8', [(.03, .84), (.07, .92), (.07, 1.02), (0, 1.03)], (-13.66, 0, q), n=14)
    lathe('hall', 'paint', '#4a2c18', [(.028, .845), (.062, .92), (0, .93)], (-13.66, 0, q), n=12)
x0, x1, z0, z1 = -13.86, -13.2, 2.75, 3.95                                            # 빵 진열장
wall(m, SILVER, x0, x1, .60, .64, z0, z1); wall(m, SILVER, x0, x1, .98, 1.0, z0, z1); wall(g, '#ffe9bf', x1 - .05, x1 - .02, .972, .98, z0 + .03, z1 - .03)
wall(c, '#b6dcd6', x0 + .05, x1 - .02, .80, .81, z0 + .02, z1 - .02); wall(c, '#a9d2cc', x1 - .008, x1, .64, .98, z0, z1)
for z in (z0, z1): wall(c, '#a9d2cc', x0, x1, .64, .98, z - .004, z + .004)
for i in range(9):
    z = z0 + .11 + i * .123
    lathe('hall', 'paint', '#fbfaf6', [(.0, 0), (.05, .004), (.055, .012), (0, .010)], (-13.36, .641, z), n=14); lathe('hall', 'paint', '#fbfaf6', [(.0, 0), (.05, .004), (.055, .012), (0, .010)], (-13.36, .811, z), n=14)
    if i % 3 == 0: tube('hall', 'paint', '#c98a3c', [(-13.40, .665, z - .03), (-13.35, .675, z), (-13.40, .665, z + .03)], lambda u: .008 + .016 * math.sin(math.pi * u), 7)
    elif i % 3 == 1: ball('hall', 'paint', '#d9a55a', (-13.36, .668, z), .03, 6, 10)
    else: lathe('hall', 'paint', '#7a4526', [(.034, .012), (.036, .045), (0, .05)], (-13.36, .641, z), n=12)
    lathe('hall', 'paint', ['#f3d9c2', '#e88aa0', '#6b4a2c'][i % 3], [(.032, .010), (.030, .05), (0, .056)], (-13.36, .811, z), n=12); ball('hall', 'paint', '#c0392e', (-13.36, .872, z), .009, 4, 6)
for i, tone in enumerate(('#c98f3d', '#7a4526', '#e2d9c0', '#a83a3a', '#5a7f4b')):        # 시럽 병
    lathe('hall', 'paint', tone, [(.0, 0), (.028, .0), (.028, .11), (.012, .15), (.012, .19), (0, .19)], (-13.72, .60, 4.12 + i * .075), n=12); lathe('hall', 'metal', '#20272a', [(.014, .19), (.014, .215), (0, .22)], (-13.72, .60, 4.12 + i * .075), n=8)
wall(mb, '#2a3134', -13.39, -13.36, .66, .87, 4.57, 4.87); wall(g, '#bfe3ff', -13.342, -13.336, .68, .85, 4.59, 4.85); wall(m, STEEL, -13.41, -13.38, .60, .68, 4.69, 4.75); wall(m, STEEL, -13.46, -13.30, .60, .612, 4.62, 4.82)   # 계산대
for z in (1.6, 4.6): tube('hall', 'metal', DARK, [(-14.24, 3.02, z), (-14.24, 2.3, z)], .012, 7); lathe('hall', 'metal', DARK, [(.04, 3.0), (.04, 3.02)], (-14.24, 0, z), n=12)
for z in (2, 3.1, 4.2):
    tube('hall', 'metal', DARK, [(-13.55, 3.02, z), (-13.55, 2.2, z)], .006, 5)
    lathe('hall', 'metal', DARK, [(.05, 3.0), (.05, 3.02)], (-13.55, 0, z), n=12)
    lathe('hall', 'metal', '#c98f3d', [(.018, .19), (.03, .165), (.08, .12), (.15, .03), (.165, 0), (.158, 0), (.14, .03), (.07, .11), (.01, .14)], (-13.55, 2.05, z), n=24)
    ball('hall', 'glow', '#fff0c8', (-13.55, 2.09, z), .045, 7, 10)
for n_, (x, z) in enumerate(((-11.4, 2.0), (-11.6, 4.4), (-7.9, 4.8), (-9.4, 2.9))):
    slab('hall', 'wood', '#b58e64', [(x + .345 * math.cos(q * math.tau / 40), z + .345 * math.sin(q * math.tau / 40)) for q in range(40)], .458, .49, 'y', bevel=.008)
    lathe('hall', 'metal', '#3f4a4d', [(.19, .022), (.19, .032), (.05, .05), (.022, .07), (.022, .44), (.09, .462)], (x, 0, z), n=36)
    cup(x + .13, .50, z + .06); cup(x - .12, .50, z - .10)
    lathe('hall', 'paint', '#fbfaf6', [(0, 0), (.045, 0), (.064, .020), (.060, .024), (.040, .012), (0, .012)], (x + .13, .488, z + .06), n=20)
    lathe('hall', 'clear', '#bfe0dc', [(.02, 0), (.026, .05), (.012, .075)], (x - .02, .49, z + .15), n=10); leaf_blade(leaves2 := Batch(), '#558a43', (x - .02, .50, z + .15), (x + .02, .65, z + .17), .018, .02); leaves2.emit('hall', 'leaf')
    for a in (.4, 2.5, 4.6):
        q = (x + .54 * math.cos(a), z + .54 * math.sin(a))
        tone = ['#d9603f', '#2f6ea8', '#e2b23c'][int(a) % 3]
        shell(q[0], .275, q[1], a, tone)
        for k in range(4):
            t = a + math.pi / 4 + k * math.pi / 2
            tube('hall', 'wood', '#a9825a', [(q[0] + .07 * math.cos(t), .262, q[1] + .07 * math.sin(t)), (q[0] + .15 * math.cos(t), .022, q[1] + .15 * math.sin(t))], lambda u: .013 - .004 * u, 7)
        tube('hall', 'metal', '#3f4a4d', [(q[0] + .07 * math.cos(a + math.pi / 4 + k * math.pi / 2), .255, q[1] + .07 * math.sin(a + math.pi / 4 + k * math.pi / 2)) for k in range(5)], .008, 5)
# ---- 로비와 카페의 쉼터
def sofa(x0, x1, z0, z1, y, tone, way, cushions=('#e2b23c', '#2f6ea8')):
    """벽을 등진 긴 소파. way는 앉은 사람이 보는 쪽(±z)."""
    n = max(1, round((x1 - x0) / .62)); back = z0 if way > 0 else z1
    for x in (x0 + .06, x1 - .06):
        for z in (z0 + .06, z1 - .06): tube('hall', 'metal', DARK, [(x, y, z), (x, y + .10, z)], .014, 7)
    block('hall', 'carpet', tone, (x1 - x0, .10, z1 - z0), ((x0 + x1) / 2, y + .14, (z0 + z1) / 2), bevel=.03)
    for i in range(n):
        w_ = (x1 - x0 - .2) / n; x = x0 + .1 + w_ * (i + .5)
        block('hall', 'carpet', tone, (w_ - .012, .10, z1 - z0 - .13), (x, y + .235, (z0 + z1) / 2 + way * .05), bevel=.035, segments=3)
        block('hall', 'carpet', tone, (w_ - .012, .26, .11), (x, y + .39, back + way * .085), bevel=.04, segments=3, rot=(way * -.14, 0, 0))
    for x in (x0 + .05, x1 - .05): block('hall', 'carpet', tone, (.10, .26, z1 - z0), (x, y + .26, (z0 + z1) / 2), bevel=.035, segments=3)
    for i, c_ in enumerate(cushions): block('hall', 'carpet', c_, (.19, .19, .07), ((x0 + .22, x1 - .22)[i % 2], y + .375, back + way * .19), bevel=.03, segments=3, rot=(way * -.3, 0, .25 - .5 * (i % 2)))
def round_table(x, z, y, r_, h, tone='#e9e8e2', look='floor'):
    slab('hall', look, tone, [(x + r_ * math.cos(q * math.tau / 32), z + r_ * math.sin(q * math.tau / 32)) for q in range(32)], y + h - .028, y + h, 'y', bevel=.007)
    lathe('hall', 'metal', DARK, [(r_ * .55, .022), (r_ * .55, .032), (.03, .05), (.018, .07), (.018, h - .05), (.07, h - .028)], (x, y, z), n=20)
def armchair(x, z, a, tone):
    c_, s_ = math.cos(a), math.sin(a); at = lambda f, q: (x + f * c_ - q * s_, z + f * s_ + q * c_)              # f는 앞쪽, a는 보는 쪽
    for f, q in ((.15, .15), (.15, -.15), (-.13, .15), (-.13, -.15)): p = at(f, q); tube('hall', 'wood', WOOD, [(p[0], .02, p[1]), (p[0], .14, p[1])], .014, 7)
    p = at(.02, 0); block('hall', 'carpet', tone, (.38, .13, .40), (p[0], .205, p[1]), bevel=.045, segments=3, rot=(0, -a, 0))
    pts = [(*at(-.17 + .30 * max(0, abs(q) - .55) / .45, .215 * min(1, abs(q) / .55) * (1 if q > 0 else -1)), .50 - .13 * max(0, abs(q) - .55) / .45) for q in np.linspace(-1, 1, 17)]
    for h0 in (.23, .262, .294, .326, .358, .39, .422, .454): tube('hall', 'carpet', tone, [(px, min(top, h0), pz) for px, pz, top in pts], .045, 8)
sofa(-10.7, -7.7, .09, .66, 0, '#5b6f78', 1)
round_table(-9.2, 1.12, 0, .26, .26); cup(-9.12, .262, 1.16); wall(mb, '#f3efe2', -9.36, -9.18, .262, .272, 1.03, 1.15); wall(mb, '#2f6ea8', -9.34, -9.19, .274, .284, 1.04, 1.14)
for i, x in enumerate((-10.45, -9.55, -8.65, -7.75)):                                    # 나무 벽의 액자: 하늘섬의 네 때
    wall(mb, '#2f3638', x - .27, x + .27, 1.22, 1.98, .055, .080)
    wall(b, ['#f0b27a', '#8fc4de', '#e07a5f', '#1f3556'][i], x - .235, x + .235, 1.255, 1.945, .080, .098)
    sx = x + [.08, .10, -.07, .09][i]; slab('hall', 'paint', ['#fff1c9', '#fdf6d8', '#ffd98a', '#f1efe2'][i], [(sx + .075 * math.cos(q * math.tau / 28), 1.74 + .075 * math.sin(q * math.tau / 28)) for q in range(28)], .096, .116, 'z', bevel=0)
    b.add([(x + px, 1.52 + py, .118) for px, py in ((-.17, 0), (.17, 0), (.09, -.08), (.02, -.17), (-.05, -.09))], [(0, 4, 3, 2, 1)], ['#7a4a3a', '#3f6d5a', '#4a2a3a', '#0c1626'][i])
    for q, h in ((-.07, .17), (.05, .09)): wall(b, ['#8a5644', '#e9efec', '#5a3444', '#2f4a72'][i], x + q - .035, x + q + .035, 1.52, 1.52 + h, .108, .122)
    tube('hall', 'metal', DARK, [(x, 2.06, .05), (x, 2.12, .10), (x, 2.12, .17)], .008, 6); wall(g, '#fff0cf', x - .12, x + .12, 2.09, 2.105, .15, .18)
# 로비 왼쪽 안의 안락의자 둘과 탁자, 층 안내판
for z, a in ((-1.0, .35), (-.05, -.35)): armchair(-5.75, z, a, '#c0562f')
round_table(-5.2, -.52, 0, .2, .3); wall(mb, '#ffffff', -5.29, -5.13, .302, .312, -.60, -.48)
slab('hall', 'metal', '#2a3134', [(-5.62, 1.52), (-5.62, 2.08), (-5.54, 2.08), (-5.54, 1.52)], .0, 1.22, 'y', bevel=.008); wall(m, STEEL, -5.70, -5.46, .02, .036, 1.46, 2.14)
# 안내대 위에 매단 유리 구슬 조형물: 별자리처럼 높낮이가 다르다
for i in range(17):
    a = i * 2.4; q = .16 + .075 * i ** .82 * 1.35
    x, z = -2.7 + q * math.cos(a) * 1.45, .25 + q * math.sin(a) * .62; y = 2.75 + (i * 7 % 17) * .23
    top = 15.8 - (x + 6.3) / 4.5 - .12
    r_ = .10 + .045 * (i % 3)
    tube('hall', 'metal', '#c9d0cd', [(x, y + r_, z), (x, top, z)], .004, 4)
    lathe('hall', 'metal', '#d8b46a', [(.022, r_ - .012), (.022, r_ + .03), (0, r_ + .034)], (x, y, z), n=10)
    ball('hall', 'clear', '#cfe6e2', (x, y, z), r_, 9, 14); ball('hall', 'glow', '#fff0cf', (x, y, z), r_ * .48, 7, 10)

# ---- 7층 한가운데의 보도국 데스크: 타원 탁자, 여섯 자리, 매단 등과 영상 벽 틀
NX, NZ = -8.95, 1.05
oval = lambda rx, rz, n=48: [(NX + rx * math.cos(q * math.tau / n), NZ + rz * math.sin(q * math.tau / n)) for q in range(n)]
slab('hall', 'floor', '#eceae3', oval(1.05, .62), Y + .335, Y + .37, 'y', bevel=.010)
slab('hall', 'wood', WOOD, oval(.74, .36), Y + .03, Y + .33, 'y', bevel=.012); slab('hall', 'metal', DARK, oval(.70, .32), Y + .0, Y + .04, 'y', bevel=.004)
ring = [(px, Y + .315, pz) for px, pz in oval(1.0, .57)]; tube('hall', 'glow', '#fff0cf', ring + ring[:1], .010, 5)
for k in range(6):
    t = (k + .5) * math.tau / 6; px, pz = NX + .60 * math.cos(t), NZ + .30 * math.sin(t); way = math.atan2(math.sin(t) * 1.2, math.cos(t))
    turn = (0, -way, 0)
    block('hall', 'metal', '#23292b', (.020, .19, .32), (px, Y + .53, pz), bevel=.006, rot=turn); tube('hall', 'metal', STEEL, [(px - .03 * math.cos(way), Y + .37, pz - .03 * math.sin(way)), (px - .03 * math.cos(way), Y + .50, pz - .03 * math.sin(way))], .014, 7)
    c_, s_ = math.cos(way), math.sin(way); f = .030
    g.add([(px + f * c_ - q * s_, Y + .53 + h, pz + f * s_ + q * c_) for q, h in ((-.145, -.08), (.145, -.08), (.145, .08), (-.145, .08))], [(0, 1, 2, 3), (3, 2, 1, 0)], ['#9fd0f2', '#e9f0f2', '#f2c98f'][k % 3])
    kx, kz = NX + .86 * math.cos(t), NZ + .47 * math.sin(t)
    block('hall', 'paint', '#2f3638', (.09, .014, .26), (kx, Y + .380, kz), bevel=.004, rot=turn)
    task_chair(NX + 1.36 * math.cos(t), NZ + .98 * math.sin(t), way, ['#2b5d8c', '#c0562f', '#3b4a50'][k % 3])
cup(NX + .05, Y + .372, NZ - .02, '#d9603f'); cup(NX - .2, Y + .372, NZ + .06)
hoop = [(px, Y + 1.19, pz) for px, pz in oval(.80, .44)]                                 # 매단 타원 등
tube('hall', 'metal', '#dfe3e0', hoop + hoop[:1], .030, 8); low = [(px, Y + 1.155, pz) for px, _, pz in hoop]; tube('hall', 'glow', '#fff6e0', low + low[:1], .014, 5)
for q in range(4): t = q * math.tau / 4 + .6; tube('hall', 'metal', STEEL, [(NX + .8 * math.cos(t), Y + 1.2, NZ + .44 * math.sin(t)), (NX + .8 * math.cos(t), Y + 1.46, NZ + .44 * math.sin(t))], .006, 5)
wall(mb, '#1f2528', -8.92, -6.62, Y + .66, Y + 1.36, -1.0, -.955)                        # 영상 벽(그림은 src/sky-suites.js)
for x in (-8.35, -7.77, -7.19): wall(m, '#3a4347', x - .004, x + .004, Y + .67, Y + 1.35, -.956, -.944)
# 복사기와 정수기, 분리수거함
block('hall', 'paint', '#e6e8e5', (.42, .40, .40), (-9.15, Y + .22, 6.2), bevel=.02); block('hall', 'paint', '#3a4347', (.44, .09, .42), (-9.15, Y + .47, 6.2), bevel=.02); block('hall', 'paint', '#e6e8e5', (.40, .05, .36), (-9.15, Y + .54, 6.22), bevel=.015)
for q in (.10, .22): wall(mb, '#c9cdca', -9.33, -8.97, Y + q, Y + q + .10, 5.985, 6.0)
wall(g, '#9fd0f2', -9.05, -8.96, Y + .485, Y + .515, 5.972, 5.982); wall(mb, '#ffffff', -9.28, -9.06, Y + .56, Y + .572, 6.1, 6.3)
block('hall', 'paint', '#f1f2ef', (.22, .62, .22), (-8.5, Y + .33, 6.28), bevel=.02); lathe('hall', 'clear', '#8fc4e8', [(.03, .64), (.085, .69), (.085, .90), (.07, .93), (0, .93)], (-8.5, Y, 6.28), n=18)
for q, c_ in ((-.04, '#2f6ea8'), (.04, '#d9603f')): wall(mb, c_, -8.5 + q - .012, -8.5 + q + .012, Y + .47, Y + .50, 6.14, 6.165)
for i, c_ in enumerate(('#5a7f6b', '#2f6ea8', '#8a8f8c')): lathe('hall', 'paint', c_, [(0, 0), (.075, 0), (.085, .30), (.078, .30), (.07, .05), (0, .05)], (-8.12 + i * .2, Y + .01, 6.3), n=18)
leaves = Batch()
for x, y, z, tall in ((-6.75, 0, .35, 1.0), (-14.0, 0, 5.75, .9), (-6.65, Y, 6.2, .9), (-14.0, Y, 6.1, 1.0)): plant(x, y, z, tall)
leaves.emit('hall', 'leaf')
# 전광판 틀(그림은 src/sky-island.js가 띄운다)과 스튜디오 문
wall(b, '#20272a', .68, .8, 2.55, 5.45, -.3, 5.1)

b.emit('hall', 'paint', grid=.42); m.emit('hall', 'metal'); mb.emit('hall', 'paint', bevel=.004); c.emit('hall', 'clear'); w.emit('hall', 'wood', grid=.5); g.emit('hall', 'glow'); pane.emit('hall', 'glass')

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
from sky_light import bake_rooms
export('sky-lobby.glb', reach=.35, dark=.7, samples=24, compress=True, light=bake_rooms)
