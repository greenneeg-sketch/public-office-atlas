"""한강 둔치: 돌 호안, 갓돌과 난간, 강변 산책로, 물가 계단, 잔디 비탈.

실행: Blender --background --python scripts/blender/riverside.py
좌표는 지도 전체 좌표 그대로다. 강의 윤곽은 index.html의 riverShape와 같아야 한다.
청사가 물가까지 나온 곳은 limits에 적힌 만큼 호안을 강 쪽으로 내민다.
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, begin, export, rgb

begin({n: (0, 0, 0) for n in ('quay', 'slope')}, {'stone': (.92, 0, 0), 'rail': (.5, .3, 0), 'grass': (.95, 0, 0)})
random.seed(4)


def bezier(a, b, c, d, n=60):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = map(np.array, (a, b, c, d))
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3


south = np.vstack([bezier((-29, -2.6), (-14, -4.2), (-6, -.6), (2, -2.2)), bezier((2, -2.2), (10, -3.8), (18, -1.2), (29, -2.8))])
north = np.vstack([bezier((29, 1.6), (16, .2), (8, 2.6), (0, 1.2)), bezier((0, 1.2), (-9, -.4), (-18, 2.2), (-29, .8))])[::-1]
limits = [(-21.5, 9), (-21, 2.75), (-20, 2.6), (-19, 2.5), (-18, 2.4), (-17, 2.3), (-16, 2.2), (-15, 2.0), (-14.4, 2.0), (-13.6, 9), (-8.6, 9), (-8, 2.0), (-7.5, 1.78),
          (-7, 1.58), (-6.5, 1.4), (-6.0, 1.42), (-5.4, 9), (4.2, 9), (4.6, 2.4), (5, 2.2), (5.5, 2.35), (6, 2.5), (6.6, 2.65), (7.2, 9), (16.4, 9), (17, 2.3), (18, 2.14), (18.7, 2.14), (19.2, 9)]
END, STEP = 21.6, .1
grid = np.arange(-END - 1, END + 1 + STEP / 2, STEP)
flare = np.clip((np.abs(grid) - 20) / 8, 0, 1)
flare = flare * flare * (3 - 2 * flare)
line = {-1: -np.interp(grid, north[:, 0], north[:, 1]) - flare,
        1: np.minimum(-np.interp(grid, south[:, 0], south[:, 1]) + flare, np.interp(grid, *zip(*limits)))}
w = np.exp(-(np.arange(-8, 9) / 3.2) ** 2)
line[1][8:-8] = np.convolve(line[1], w / w.sum(), 'valid')


def at(side, x, d, y):
    """강가 x에서 물 바깥쪽으로 d만큼 떨어진 높이 y의 점."""
    return x, y, float(np.interp(x, grid, line[side])) + side * d


# 물가 계단: (강가, 왼쪽 끝, 오른쪽 끝, 뒤쪽 산책로까지 잇는 길 끝의 z)
stairs = [(-1, -7.5, -6.3, None), (-1, -3.2, -2.0, -2.52), (-1, 2.0, 3.2, -2.55), (-1, 7.6, 8.8, -2.65), (1, 1.6, 2.8, None), (1, 13.2, 14.4, None)]
stone, rail, grass = Batch(), Batch(), Batch()
GREY = ('#aaa595', '#9c9889', '#b4af9f', '#918e81', '#a5a192')
PAVE = ('#cfc4ae', '#c6baa3', '#d6ccb8', '#bfb49e')


def in_stairs(side, x, pad=0):
    return any(s == side and a - pad < x < b + pad for s, a, b, _ in stairs)


def prism(batch, color, side, x0, x1, profile, faces=None):
    """profile은 (d, y) 꼭짓점들. x0에서 x1까지 강가를 따라 민다."""
    m = len(profile)
    v = [at(side, x, d, y) for x in (x0, x1) for d, y in profile]
    f = [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
    batch.add(v, [f[i] for i in (faces if faces is not None else range(m))] + ([tuple(range(m)), tuple(range(m, 2 * m))] if faces is None else []), color)


def shade(color, amount=.10):
    return rgb(color) * (1 + random.uniform(-amount, amount))


for side in (-1, 1):
    # 막돌 호안: 물속에서 갓돌 밑까지 네 단으로 쌓는다
    rows = [(-.17, -.06), (-.085, -.012), (0, .042), (.085, .095), (.165, .142)]
    for k in range(4):
        x = -END - random.random() * .2
        while x < END:
            length = random.uniform(.17, .30)
            if not in_stairs(side, x + length / 2):
                (d0, y0), (d1, y1) = rows[k], rows[k + 1]
                g, b = .010, random.uniform(.018, .034)
                out = lambda t, s, h: at(side, t, d0 + (d1 - d0) * s - h * .55, y0 + (y1 - y0) * s + h * .83)
                a0, a1 = x + g, x + length - g
                v = [out(a0, .04, -.01), out(a1, .04, -.01), out(a1, .96, -.01), out(a0, .96, -.01),
                     out(a0 + .03, .24, b), out(a1 - .03, .22, b), out(a1 - .03, .80, b), out(a0 + .03, .78, b)]
                tone = shade(random.choice(GREY), .12) * (.62 if k == 0 else .84 if k == 1 else 1)
                stone.add(v, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], tone, core=out((a0 + a1) / 2, .5, -.2))
            x += length
    for x in np.arange(-END, END, .3):                       # 돌 사이로 보이는 어두운 바탕
        if not in_stairs(side, x + .15):
            stone.add([at(side, x, -.17, -.07), at(side, x + .3, -.17, -.07), at(side, x + .3, .175, .135), at(side, x, .175, .135)], [(0, 1, 2, 3)], '#6d6a5e', up=True)
    for x in np.arange(-END, END - .01, .48):                # 갓돌
        prism(stone, shade('#d3ccbb', .06), side, x + .004, x + .476, [(.155, .10), (.155, .162), (.168, .175), (.272, .175), (.285, .162), (.285, .10)], (0, 1, 2, 3, 4))
    for x in np.arange(-END, END - .01, .24):                # 산책로 판석 세 줄과 안쪽 경계석
        stone.add([at(side, x, .28, .124), at(side, x + .24, .28, .124), at(side, x + .24, .74, .124), at(side, x, .74, .124)], [(0, 1, 2, 3)], '#8f8775', up=True)
        for r in range(3):
            shift = .12 if r % 2 else 0
            a, b, d = x + shift + .006, x + shift + .234, .289 + r * .143
            stone.add([at(side, a, d, .143), at(side, b, d, .143), at(side, b, d + .131, .143), at(side, a, d + .131, .143)], [(0, 1, 2, 3)], shade(PAVE[(r + int(round(x / .24))) % 4] if r != 1 else '#b9ab90', .05), up=True)
    for x in np.arange(-END, END - .01, .48):
        prism(stone, shade('#bfb8a6', .05), side, x + .004, x + .476, [(.72, .10), (.72, .158), (.775, .158), (.775, .08)], (0, 1, 2))
    for x in np.arange(-END, END - .01, .3):                 # 잔디 비탈
        for d0, y0, d1, y1 in ((.765, .150, .90, .085), (.90, .085, 1.10, -.004)):
            grass.add([at(side, x, d0, y0), at(side, x + .3, d0, y0), at(side, x + .3, d1, y1), at(side, x, d1, y1)], [(0, 1, 2, 3)], '#ffffff', up=True)
    for end in (-1, 1):                                      # 양 끝을 막는 돌더미
        for i in range(26):
            d, r = random.uniform(-.1, 1.0), random.uniform(.07, .15)
            x, y, z = at(side, end * (END + random.uniform(-.05, .20)), d, .02)
            v = [(x + r * math.cos(a) * random.uniform(.8, 1.2), y + h * r, z + r * math.sin(a) * random.uniform(.8, 1.2)) for h in (-.5, .5) for a in np.arange(5) / 5 * math.tau] + [(x, y + r * .95, z)]
            stone.add(v, [(j, (j + 1) % 5, 5 + (j + 1) % 5, 5 + j) for j in range(5)] + [(5 + j, 5 + (j + 1) % 5, 10) for j in range(5)], shade(random.choice(GREY), .14))
    # 난간: 계단이 있는 곳은 비운다
    posts = [x for x in np.arange(-END + .3, END - .2, .6) if not in_stairs(side, x, .05)]
    for x in posts:
        px, py, pz = at(side, x, .22, .175)
        rail.box('#3d5557', (.026, .150, .026), (px, py + .075, pz), skip=(2,))
        rail.box('#55706f', (.036, .014, .036), (px, py + .155, pz))
        if x + .6 in posts or any(abs(x + .6 - q) < .01 for q in posts):
            for h, t in ((.135, .013), (.080, .009), (.040, .009)):
                prism(rail, '#48605f', side, x, x + .6, [(.22 - t / 2, .175 + h - t / 2), (.22 + t / 2, .175 + h - t / 2), (.22 + t / 2, .175 + h + t / 2), (.22 - t / 2, .175 + h + t / 2)], range(4))

for side, a, b, end in stairs:
    n = 3
    for k, (d0, d1, top) in enumerate(((.055, .165, .128), (-.055, .055, .086), (-.165, -.055, .046), (-.275, -.165, .008))):
        for i in range(n):
            x0, x1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            prism(stone, shade('#c9c2b1' if k < 2 else '#a9a494', .05), side, x0 + .003, x1 - .003, [(d0, -.08), (d0, top), (d1, top), (d1, -.08)], (0, 1))
    for x in (a - .035, b + .035):                           # 양옆 소맷돌
        prism(stone, '#b7b09e', side, x - .035, x + .035, [(-.30, -.08), (-.30, .050), (.10, .200), (.29, .200), (.29, -.08)])
    for k in range(3):                                       # 산책로에서 잔디로 내려가는 작은 계단
        d = .775 + k * .10
        prism(stone, shade('#c9c2b1', .04), side, (a + b) / 2 - .30, (a + b) / 2 + .30, [(d, -.02), (d, .128 - k * .040), (d + .10, .128 - k * .040), (d + .10, -.02)])
    if end is not None:                                      # 뒤쪽 보행로까지 놓은 디딤길
        mid = (a + b) / 2
        z = at(side, mid, 1.09, 0)[2]
        while abs(z) < abs(end):
            for dx in (-.20, 0, .20):
                stone.box(shade(random.choice(PAVE), .06), (.188, .05, .15), (mid + dx, .034, z + side * .08), skip=(2,))
            z += side * .162

stone.emit('quay', 'stone')
rail.emit('quay', 'rail')
grass.emit('slope', 'grass')
export('riverside.glb', reach=.16, dark=.5, compress=True)
