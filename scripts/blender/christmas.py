"""크리스마스 장식: 광장의 큰 트리, 선물 상자, 눈사람, 전구 기둥, 가로등에 거는 화환. 꼬마전구는 src/christmas.js가 붙인다.

트리와 상자는 트리 밑동, 나머지는 각자의 발밑이 원점이다.
실행: Blender --background --python scripts/blender/christmas.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/christmas.glb assets/models/christmas.glb
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, export, hard, lathe, rgb, tube

begin({n: (0, 0, 0) for n in ('tree', 'star', 'gifts', 'snowman', 'post', 'wreath')},
      {'leaf': (.9, 0, 0), 'solid': (.55, 0, 0), 'shine': (.22, .25, 0), 'glow': (.4, 0, 1)})
R = random.Random(25)
HEIGHT, REACH, FOOT = 3.95, 1.18, .42
cone = lambda y: REACH * max(0, 1 - (y - FOOT) / (HEIGHT - FOOT)) ** .92     # src/christmas.js의 treeRadius와 같다

lathe('tree', 'solid', '#6b4a33', [(.12, 0), (.10, .5), (.05, 2.4)], (0, 0, 0), n=10)
b = Batch()
b.add([(0, HEIGHT - .15, 0)] + [(.80 * REACH * math.cos(a), FOOT + .06, .80 * REACH * math.sin(a)) for a in np.arange(16) / 16 * math.tau],
      [(0, 1 + i, 1 + (i + 1) % 16) for i in range(16)], '#1f3a2a')
y, row = FOOT, 0
while y < HEIGHT - .06:
    r = cone(y)
    n = max(6, round(r * 64))
    for i in range(n):
        a = (i + .5 * (row % 2) + R.uniform(-.25, .25)) / n * math.tau
        d, s = np.array((math.cos(a), 0, math.sin(a))), np.array((-math.sin(a), 0, math.cos(a)))
        reach, c = r * R.uniform(.86, 1.07), rgb(R.choice(('#2b5a3f', '#356a49', '#24503a', '#417852'))) * R.uniform(.8, 1.15)
        for t0, t1, w0, w1, shade in ((.52, .80, .058, .064, .7), (.72, 1.0, .062, .004, 1.15)):
            q = []
            for t, w in ((t0, w0), (t1, w1)):
                m = d * reach * t + (0, y + .02 - .20 * r / REACH * t * t, 0)
                q += [m - s * w - (0, .035, 0), m, m + s * w - (0, .035, 0)]
            b.add(q, [(0, 1, 4, 3), (1, 2, 5, 4)], c * shade, up=True)
    y += .074 - .006 * (y / HEIGHT)
    row += 1
b.emit('tree', 'leaf')
for k in range(3):                                                   # 붉은 리본
    pts = []
    for t in np.linspace(0, 1, 46):
        yy = FOOT + .18 + (HEIGHT - FOOT - .55) * t
        a = t * 2.1 * math.tau + k / 3 * math.tau
        rr = cone(yy) * .985 + .02
        pts.append((rr * math.cos(a), yy - .05 - .035 * abs(math.sin(t * 40)), rr * math.sin(a)))
    tube('tree', 'solid', ('#b3262e', '#d8b14a', '#b3262e')[k], pts, .022, 5)
for i in range(64):                                                  # 방울
    t = ((i + .5) / 64) ** 1.25
    yy = FOOT + .05 + (HEIGHT - FOOT - .45) * t
    a = i * 2.39996
    size = R.uniform(.050, .074) * (1 - .35 * t)
    rr = cone(yy) * 1.0
    x, z = rr * math.cos(a), rr * math.sin(a)
    ball('tree', 'shine', ('#c4232c', '#e3b64a', '#dfe5ea', '#2f6fb3', '#c4232c')[i % 5], (x, yy - .12, z), size, rings=7, n=10)
    lathe('tree', 'shine', '#d9b45a', [(.014, 0), (.014, .018)], (x, yy - .12 + size * .95, z), n=6)
star = [((.24 if i % 2 == 0 else .10) * math.sin(i / 10 * math.tau), HEIGHT + .16 + (.24 if i % 2 == 0 else .10) * math.cos(i / 10 * math.tau), 0) for i in range(10)]
hard('star', 'glow', '#ffd766', star + [(0, HEIGHT + .16, .075), (0, HEIGHT + .16, -.075)], [(i, (i + 1) % 10, 10) for i in range(10)] + [((i + 1) % 10, i, 11) for i in range(10)], sharp=10)

for i in range(13):                                                  # 선물 상자
    a, r = i / 13 * math.tau + R.uniform(-.1, .1), R.uniform(1.02, 1.28) if i % 3 else .84
    w, h, d, t = R.uniform(.20, .34), R.uniform(.14, .30), R.uniform(.20, .32), R.uniform(0, 1.5)
    x, z = r * math.cos(a), r * math.sin(a)
    box, tie = (('#b8292f', '#f0e6d2'), ('#2c6a4a', '#e2b84c'), ('#f1ece0', '#b8292f'), ('#2d5f97', '#eef1f2'), ('#d9a93f', '#a3232b'))[i % 5]
    block('gifts', 'solid', box, (w, h, d), (x, h / 2, z), bevel=.008, rot=(0, t, 0))
    block('gifts', 'solid', box, (w + .018, h * .22, d + .018), (x, h * .90, z), bevel=.006, rot=(0, t, 0))
    for size in ((.036, h * 1.035, d + .026), (w + .026, h * 1.035, .036)):
        block('gifts', 'solid', tie, size, (x, h * .52, z), bevel=0, rot=(0, t, 0))
    for s in (-1, 1):
        ball('gifts', 'solid', tie, (x + s * .036 * math.cos(t), h * 1.05 + .018, z - s * .036 * math.sin(t)), (.040, .022, .026), rings=6, n=8)

N = 'snowman'
for yy, r in ((.21, .25), (.53, .185), (.80, .135)):
    ball(N, 'solid', '#f3f7fa', (0, yy, 0), (r, r * .94, r), rings=14, n=20)
for s in (-1, 1):
    ball(N, 'solid', '#22272a', (s * .048, .835, .118), .016, rings=6, n=8)
    arm = [(s * .15, .58, .02), (s * .30, .68, .05), (s * .39, .79, .06)]
    tube(N, 'solid', '#6b4c34', arm, .012, 6, tip=True)
    tube(N, 'solid', '#6b4c34', [arm[1], (s * .36, .67, .10)], .008, 5, tip=True)
for q in range(5):
    a = (q - 2) * .30
    ball(N, 'solid', '#22272a', (.066 * math.sin(a), .775 - .020 * math.cos(a) + .0, .124), .009, rings=5, n=6)
for yy in (.48, .56, .64):
    ball(N, 'solid', '#22272a', (0, yy, .180 - abs(yy - .53) * .25), .016, rings=6, n=8)
lathe(N, 'solid', '#e0762c', [(.022, 0), (.014, .07), (.0, .14)], (0, .800, .125), axis='z', n=9)
lathe(N, 'solid', '#b3262e', [(.125, -.028), (.142, 0), (.125, .028)], (0, .690, 0), n=18)
block(N, 'solid', '#b3262e', (.062, .20, .024), (.075, .590, .165), bevel=.008, rot=(.10, 0, -.10))
lathe(N, 'solid', '#26303a', [(.175, .900), (.175, .916), (.108, .920), (.104, 1.075), (.0, 1.080)], (0, 0, -.01), n=20, sharp=30)
lathe(N, 'solid', '#b3262e', [(.111, .922), (.110, .958)], (0, 0, -.01), n=20)

lathe('post', 'solid', '#33484a', [(.075, 0), (.075, .03), (.045, .06), (.024, .12), (.020, 1.86), (.034, 1.88), (.020, 1.92), (.0, 1.96)], (0, 0, 0), n=10)
for i in range(16):                                                  # 줄무늬
    if i % 2 == 0:
        lathe('post', 'solid', '#c23a3f', [(.0245, .16 + i * .10), (.0240, .26 + i * .10)], (0, 0, 0), n=10)

w = Batch()                                                          # 화환: 앞(+z)을 본다
for _ in range(210):
    a, t = R.uniform(0, math.tau), R.uniform(0, math.tau)
    c = np.array(((.125 + .036 * math.cos(t)) * math.cos(a), (.125 + .036 * math.cos(t)) * math.sin(a), .036 * math.sin(t)))
    u = np.array([R.gauss(0, 1) for _ in range(3)]); u = u / np.linalg.norm(u) * .030
    v = np.cross(u, c); v = v / np.linalg.norm(v) * .012
    w.add([c - u, c - v, c + u, c + v], [(0, 1, 2, 3)], rgb(R.choice(('#2f6345', '#3d7a54', '#27543a'))) * R.uniform(.8, 1.2), core=(.125 * math.cos(a), .125 * math.sin(a), -.03))
w.emit('wreath', 'leaf')
for i in range(8):
    a = i / 8 * math.tau + .4
    ball('wreath', 'solid', ('#c4232c', '#e3b64a')[i % 2], (.125 * math.cos(a), .125 * math.sin(a), .040), .017, rings=6, n=8)
for s in (-1, 1):
    ball('wreath', 'solid', '#b3262e', (s * .038, -.125, .048), (.040, .024, .016), rings=6, n=10)
    block('wreath', 'solid', '#b3262e', (.022, .095, .010), (s * .022, -.185, .046), bevel=.002, rot=(0, 0, s * .28))
export('christmas.glb', reach=.25, dark=.45, apart=True, compress=True)
