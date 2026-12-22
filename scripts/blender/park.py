"""남쪽 잔디밭의 공원: 둥근 광장과 분수, 연못과 육각정, 산책길. 좌표는 지도와 같다.

실행: Blender --background --python scripts/blender/park.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/park.glb assets/models/park.glb
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, curve, export, hard, lathe, rgb, slab, tube

PX, PZ, PR = 1.5, 16.2, 2.62           # 광장
WX, WZ, RX, RZ = 8.7, 16.3, 2.45, 1.65  # 연못
KX, KZ = 9.2, 16.2                      # 정자
begin({n: (0, 0, 0) for n in ('ground', 'fountain', 'jet', 'pond', 'pavilion')},
      {'stone': (.9, 0, 0), 'solid': (.75, 0, 0), 'leaf': (.92, 0, 0), 'water': (.12, 0, 1), 'jet': (.2, 0, 1), 'tile': (.6, 0, 0)})
R = random.Random(21)
tone = lambda c, a=.06: rgb(c) * (1 + R.uniform(-a, a))

# ---- 광장 바닥: 둥글게 돌린 판석과 여덟 갈래 무늬
b = Batch()
top = .048
rings = np.linspace(1.02, PR - .12, 9)
for j, (r0, r1) in enumerate(zip(rings, rings[1:])):
    n = round(2 * math.pi * r1 / .24 / 8) * 8
    for i in range(n):
        a0, a1 = (i + .025) / n * math.tau, (i + .975) / n * math.tau
        ray = abs(((i + .5) / n * 8 + .5) % 1 - .5) < .09 + .02 * (j < 3)
        color = '#8d7462' if ray else '#a58d78' if j in (3, 7) else ('#cbc0ab', '#d5cbb7', '#c2b6a0')[(i * 5 + j * 3) % 3]
        b.add([(PX + r * math.cos(a), top, PZ + r * math.sin(a)) for r, a in ((r0 + .006, a0), (r1 - .006, a0), (r1 - .006, a1), (r0 + .006, a1))], [(0, 1, 2, 3)], tone(color), up=True)
seg = 72
disc = [(PX + (PR - .10) * math.cos(i / seg * math.tau), top - .022, PZ + (PR - .10) * math.sin(i / seg * math.tau)) for i in range(seg)]
b.add(disc, [tuple(range(seg))], '#8f8674', up=True)
for i in range(seg):                                                # 경계석
    a = (i + .5) / seg * math.tau
    gap = min(abs((a - q + math.pi) % math.tau - math.pi) for q in (0, math.pi / 2, math.pi, -math.pi / 2)) < .19
    if not gap:
        b.box(tone('#d8d2c3', .04), (.105, .085, 2 * math.pi * PR / seg - .010), (PX + (PR - .05) * math.cos(a), .034, PZ + (PR - .05) * math.sin(a)), turn=-a, skip=(2,))


def path(points, width):
    """판석 산책길."""
    line = curve(points, 14)
    length, row = 0, 0
    p = np.array(line)[:, [0, 2]]
    steps = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    at = lambda s: np.array([np.interp(s, steps, p[:, k]) for k in (0, 1)])
    d = lambda s: (lambda q: q / np.linalg.norm(q))(at(min(s + .05, steps[-1])) - at(max(s - .05, 0)))
    side = lambda s: np.array((-d(s)[1], d(s)[0]))
    s = 0
    while s < steps[-1] - .05:
        e = min(s + .235, steps[-1])
        cuts = np.linspace(-width / 2 + .05, width / 2 - .05, 5) + (.09 if row % 2 else 0) * np.array([0, 1, 1, 1, 0])
        for q in range(4):
            c = [at(s + .006) + side(s) * (cuts[q] + .005), at(s + .006) + side(s) * (cuts[q + 1] - .005), at(e - .006) + side(e) * (cuts[q + 1] - .005), at(e - .006) + side(e) * (cuts[q] + .005)]
            b.add([(x, .036, z) for x, z in c], [(0, 1, 2, 3)], tone(('#c9bea9', '#bfb39d', '#d2c8b4')[(row * 2 + q) % 3]), up=True)
        c = [at(s) - side(s) * width / 2, at(s) + side(s) * width / 2, at(e) + side(e) * width / 2, at(e) - side(e) * width / 2]
        b.add([(x, .014, z) for x, z in c], [(0, 1, 2, 3)], '#9a917e', up=True)
        s, row = e, row + 1


path([(PX, 0, PZ - PR + .1), (1.3, 0, 12.7), (.9, 0, 11.75)], .95)
path([(PX, 0, PZ + PR - .1), (1.6, 0, 20.1), (1.6, 0, 21.15)], .95)
path([(PX - PR + .1, 0, PZ), (-3.8, 0, 16.0), (-6.4, 0, 16.3)], .95)
path([(PX + PR - .1, 0, PZ), (5.2, 0, 16.2), (6.15, 0, 16.2)], .85)
b.emit('ground', 'stone')

# ---- 분수: 바깥 못, 가운데 접시 두 층
lathe('fountain', 'stone', '#cfc8b8', [(.98, .03), (.98, .23), (1.02, .24), (1.02, .285), (.86, .285), (.86, .10)], (PX, 0, PZ), n=40, sharp=30)
lathe('fountain', 'stone', '#c8c0ae', [(.20, .08), (.17, .16), (.10, .26), (.09, .46), (.14, .53), (.46, .60), (.52, .655), (.49, .665), (.42, .625), (.10, .60)], (PX, 0, PZ), n=28, sharp=40)
lathe('fountain', 'stone', '#c8c0ae', [(.07, .60), (.055, .70), (.05, .84), (.09, .89), (.24, .925), (.275, .965), (.255, .970), (.05, .935), (.03, 1.02), (.0, 1.05)], (PX, 0, PZ), n=24, sharp=40)
for i in range(16):
    a = i / 16 * math.tau
    block('fountain', 'stone', '#ddd7c9', (.045, .115, .05), (PX + .995 * math.cos(a), .135, PZ + .995 * math.sin(a)), bevel=.010, rot=(0, -a, 0))
for r, y in ((.87, .225), (.455, .647), (.235, .960)):
    w = Batch()
    w.add([(PX + r * math.cos(i / 32 * math.tau), y, PZ + r * math.sin(i / 32 * math.tau)) for i in range(32)], [tuple(range(32))], '#6fb3c4', up=True)
    w.emit('fountain', 'water')
j = Batch()                                                         # 물줄기: 흐름은 화면에서 만든다
def ribbon(points, width):
    p = [np.array(q, float) for q in points]
    for turn in (0, 1):
        for u, v in zip(p, p[1:]):
            s = np.array((-(p[-1] - p[0])[2], 0, (p[-1] - p[0])[0])); s = s / (np.linalg.norm(s) or 1) if np.linalg.norm(s) > 1e-3 else np.array((1., 0, 0))
            s = np.array((0, 1., 0)) if turn else s
            j.add([u - s * width / 2, u + s * width / 2, v + s * width / 2, v - s * width / 2], [(0, 1, 2, 3)], '#e8f6fa', up=True)
for n, r0, r1, y0, y1, up in ((14, .27, .40, .965, .66, .02), (22, .515, .70, .655, .235, .03)):
    for i in range(n):
        a = i / n * math.tau
        ribbon([(PX + (r0 + (r1 - r0) * t) * math.cos(a), y0 + up * 4 * t * (1 - t) + (y1 - y0) * t * t, PZ + (r0 + (r1 - r0) * t) * math.sin(a)) for t in np.linspace(0, 1, 7)], .030)
for i in range(10):
    a = (i + .5) / 10 * math.tau
    ribbon([(PX + (.80 - .36 * t) * math.cos(a), .235 + 1.75 * t * (1 - t) * .9 + .42 * t, PZ + (.80 - .36 * t) * math.sin(a)) for t in np.linspace(0, 1, 9)], .026)
ribbon([(PX, 1.03, PZ), (PX + .004, 1.42, PZ)], .05)
j.emit('jet', 'jet')

# ---- 연못: 자연석 둘레와 연잎
def shore(a, k=1.0):
    q = 1 + .06 * math.sin(3 * a + 1) + .05 * math.sin(5 * a)
    return WX + RX * k * q * math.cos(a), WZ + RZ * k * q * math.sin(a)
w = Batch()
rim = [shore(i / 48 * math.tau) for i in range(48)]
w.add([(x, .012, z) for x, z in rim], [tuple(range(48))], '#3f8296', up=True)
w.emit('pond', 'water')
i, a = 0, 0
while a < math.tau - .04:
    size = R.uniform(.17, .30)
    x, z = shore(a, 1.02)
    if not (x < 6.7 and abs(z - 16.2) < .40):
        g = [(x + size * .62 * q[0], .015 + size * .30 * q[1], z + size * .55 * q[2]) for q in
             [(math.cos(t) * k * R.uniform(.8, 1.1), y, math.sin(t) * k * R.uniform(.8, 1.1)) for y, k in ((-.3, 1), (.45, .95), (.95, .5)) for t in np.arange(7) / 7 * math.tau]]
        f = [(7 * m + n, 7 * m + (n + 1) % 7, 7 * m + 7 + (n + 1) % 7, 7 * m + 7 + n) for m in range(2) for n in range(7)] + [tuple(range(14, 21))]
        hard('pond', 'stone', R.choice(('#9a958a', '#8a867d', '#aaa498', '#7f7d74')), g, f, bevel=0, sharp=25)
    a += size * .98 / (RX * abs(math.sin(a)) + RZ * abs(math.cos(a)))
l = Batch()
for _ in range(34):
    a, k = R.uniform(0, math.tau), R.uniform(.45, .86)
    x, z = shore(a, k)
    if abs(z - 16.2) < .45 and x < KX or math.hypot(x - KX, z - KZ) < 1.0:
        continue
    r, t = R.uniform(.07, .125), R.uniform(0, math.tau)
    l.add([(x, .020, z)] + [(x + r * math.cos(t + q), .022, z + r * math.sin(t + q)) for q in np.linspace(.25, math.tau - .25, 10)], [tuple(range(11))], tone(R.choice(('#5a9150', '#6ba35a', '#4c8048')), .1), up=True)
for _ in range(9):                                                   # 갈대
    a = R.uniform(math.pi * 1.05, math.pi * 1.9)
    x0, z0 = shore(a, .93)
    for _ in range(12):
        x, z, h, lean = x0 + R.uniform(-.13, .13), z0 + R.uniform(-.07, .07), R.uniform(.25, .5), R.uniform(-.09, .09)
        l.add([(x - .008, .01, z), (x + .008, .01, z), (x + lean, h, z + lean * .4)], [(0, 1, 2)], tone('#7d9a58', .15), core=(x, .1, z - 1))
l.emit('pond', 'leaf')

# ---- 육각정: 돌기둥 위 마루, 붉은 기둥, 단청 띠, 기와지붕
hexa = lambda r, y, off=0: [(KX + r * math.cos((k + off) / 6 * math.tau), y, KZ + r * math.sin((k + off) / 6 * math.tau)) for k in range(6)]
WOOD, RED, GREEN = '#9a6a45', '#a2402f', '#2f7d68'
for x, y, z in hexa(.70, 0):
    lathe('pavilion', 'stone', '#b9b3a5', [(.075, -.05), (.065, .20)], (x, 0, z), n=10)
v = hexa(.93, .20) + hexa(.93, .255)
hard('pavilion', 'solid', WOOD, v, [tuple(range(6)), tuple(range(6, 12))] + [(k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k) for k in range(6)], bevel=.008)
for i in range(9):                                                   # 놓인 다리
    block('pavilion', 'solid', ('#a9794f', '#9a6c47')[i % 2], (.245, .030, .52), (6.13 + i * .262, .215 - .11 * max(0, 1 - i / 2.5), 16.2), bevel=.006)
for s in (-1, 1):
    tube('pavilion', 'solid', RED, [(6.35, .42, 16.2 + s * .25), (8.36, .50, 16.2 + s * .25)], .016, 7)
    for x in np.linspace(6.35, 8.36, 6):
        block('pavilion', 'solid', RED, (.036, .34, .036), (x, .33, 16.2 + s * .25), bevel=.006)
posts = hexa(.74, .255)
for k, (x, y, z) in enumerate(posts):
    lathe('pavilion', 'solid', RED, [(.045, .255), (.042, 1.02)], (x, 0, z), n=12)
    lathe('pavilion', 'stone', '#c9c3b5', [(.065, .25), (.065, .285), (.05, .295)], (x, 0, z), n=12)
    x2, _, z2 = posts[(k + 1) % 6]
    mx, mz, turn, long = (x + x2) / 2, (z + z2) / 2, -math.atan2(z2 - z, x2 - x), math.hypot(x2 - x, z2 - z)
    for y, h, d, c in ((.985, .060, .055, GREEN), (.930, .035, .040, '#c9573d'), (1.035, .040, .075, '#3a6fa0'), (1.070, .030, .10, GREEN)):
        block('pavilion', 'solid', c, (long, h, d), (mx, y, mz), bevel=.004, rot=(0, turn, 0))
    for q in np.linspace(-.40, .40, 7):                             # 단청 점무늬
        block('pavilion', 'solid', ('#e9c65a', '#efe6d6')[int(round(q * 7.5)) % 2], (.030, .024, .062), (mx + q * long * math.cos(turn), .985, mz - q * long * math.sin(turn)), bevel=0, rot=(0, turn, 0))
    if k != 2:                                                       # 서쪽 다리 쪽은 비운다
        for y in (.40, .52):
            block('pavilion', 'solid', RED, (long, .026, .026), (mx, y, mz), bevel=.004, rot=(0, turn, 0))
        for q in np.linspace(-.42, .42, 7):
            block('pavilion', 'solid', RED, (.016, .24, .016), (mx + q * long * math.cos(turn), .39, mz - q * long * math.sin(turn)), bevel=0, rot=(0, turn, 0))
roof = lambda t, a: (lambda c: (1.18 * (1 - t) ** 1.0 * c + .035 * t, 1.09 + .74 * t ** 1.45 + .085 * (1 - t) ** 3 * (c - .866) / .134))(math.cos(math.pi / 6) / math.cos((a % (math.pi / 3)) - math.pi / 6))
n, m = 72, 9
v = []
for q in range(m + 1):
    for i in range(n):
        a = i / n * math.tau
        r, y = roof(q / m, a)
        v.append((KX + r * math.cos(a), y + (.012 if i % 2 else 0) * (1 - q / m), KZ + r * math.sin(a)))
hard('pavilion', 'tile', '#3f4b52', v, [(n * q + i, n * q + (i + 1) % n, n * q + n + (i + 1) % n, n * q + n + i) for q in range(m) for i in range(n)], sharp=80)
under = [(x, y - .012, z) for x, y, z in v[:n]] + [(KX + .60 * math.cos(i / n * math.tau), 1.09, KZ + .60 * math.sin(i / n * math.tau)) for i in range(n)]
hard('pavilion', 'solid', '#8a5a3c', under, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], sharp=80)
for k in range(6):                                                   # 내림마루
    a = k / 6 * math.tau + 1e-4
    tube('pavilion', 'tile', '#59666c', [(KX + roof(t, a)[0] * math.cos(a), roof(t, a)[1] + .022, KZ + roof(t, a)[0] * math.sin(a)) for t in np.linspace(0, .97, 9)], .026, 7)
lathe('pavilion', 'stone', '#b9b3a5', [(.075, 1.80), (.075, 1.86), (.04, 1.885), (.062, 1.935), (.045, 1.985), (.0, 2.05)], (KX, 0, KZ), n=14)
export('park.glb', reach=.22, dark=.45, apart=True, compress=True)
