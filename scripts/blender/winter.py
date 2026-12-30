"""겨울 화단: 꽃을 걷어 낸 흙에 짚을 덮고 마른 줄기만 남긴 둥근 꽃밭과 꽃 상자.

실행: Blender --background --python scripts/blender/winter.py
테두리 돌은 street.glb의 것을 그대로 쓰고, 11월부터 3월까지 그 안의 꽃 대신 놓는다. 원점과 크기는 street.py와 같다.
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, begin, export, rgb

begin({'flowerbed': (0, 0, 0), 'planter': (0, 0, 0)}, {'bare': (.96, 0, 0)})
R = random.Random(21)
tone = lambda c, a=.1: rgb(c) * (1 + R.uniform(-a, a))
SOIL, STRAW, STALK = ('#7a604a', '#866a52', '#6d5541', '#92755b'), ('#dcc591', '#cfb47c', '#e6d3a4', '#bfa26c'), ('#7d6242', '#8f7350', '#6a5238')


def clods(b, spots):
    """고른 흙 위에 남은 작은 덩이."""
    for x, y, z in spots:
        s, a = R.uniform(.012, .030), R.uniform(0, math.tau)
        ring = [(x + s * math.cos(a + k * math.tau / 5) * R.uniform(.7, 1.2), y - .004, z + s * math.sin(a + k * math.tau / 5) * R.uniform(.7, 1.2)) for k in range(5)]
        b.add(ring + [(x, y + s * .6, z)], [(k, (k + 1) % 5, 5) for k in range(5)], tone(R.choice(SOIL)), up=True)


def straw(b, spots, height, long=(.09, .17)):
    """흙을 덮은 짚 가닥. 바닥의 굴곡을 따라 눕는다."""
    for x, z in spots:
        a, l = R.uniform(0, math.tau), R.uniform(*long) / 2
        dx, dz, w = math.cos(a) * l, math.sin(a) * l, .0045
        p = [(x - dx - dz / l * w, x - dx + dz / l * w), (x + dx + dz / l * w, x + dx - dz / l * w)]
        q = [(z - dz + dx / l * w, z - dz - dx / l * w), (z + dz - dx / l * w, z + dz + dx / l * w)]
        lift = R.uniform(.004, .016)
        v = [(p[k][m], height(p[k][m], q[k][m]) + lift, q[k][m]) for k in (0, 1) for m in (0, 1)]
        b.add(v, [(0, 1, 2, 3)], tone(R.choice(STRAW)), up=True)


def stalks(b, spots):
    """가을에 잘라 낸 줄기 밑동."""
    for x, y, z in spots:
        for _ in range(R.randint(4, 6)):
            a, h, t = R.uniform(0, math.tau), R.uniform(.035, .075), R.uniform(.05, .4)
            ox, oz = x + R.uniform(-.014, .014), z + R.uniform(-.014, .014)
            tip = (ox + math.cos(a) * h * t, y + h, oz + math.sin(a) * h * t)
            for q in (0, math.pi / 2):
                d = (math.cos(a + q) * .005, math.sin(a + q) * .005)
                b.add([(ox - d[0], y - .01, oz - d[1]), (ox + d[0], y - .01, oz + d[1]), (tip[0] + d[0] * .7, tip[1], tip[2] + d[1] * .7), (tip[0] - d[0] * .7, tip[1], tip[2] - d[1] * .7)],
                      [(0, 1, 2, 3), (3, 2, 1, 0)], tone(R.choice(STALK)), up=True)


# ---- 둥근 꽃밭
hill = lambda x, z: .045 + .085 * (1 - min(1, math.hypot(x, z) / .68) ** 2)
bed = Batch()
rings = (.685, .62, .52, .40, .27, .13, .001)
v = [(r * math.cos(i / 28 * math.tau), hill(r, 0) + (R.uniform(-.006, .006) if r > .01 else 0), r * math.sin(i / 28 * math.tau)) for r in rings for i in range(28)]
for k in range(len(rings) - 1):
    for i in range(28):
        q = (k * 28 + i, k * 28 + (i + 1) % 28, (k + 1) * 28 + (i + 1) % 28, (k + 1) * 28 + i)
        bed.add([v[n] for n in q], [(0, 1, 2, 3)], tone(R.choice(SOIL), .08), up=True)
disc = lambda n, r0, r1: [(r * math.cos(a), r * math.sin(a)) for r, a in ((math.sqrt(R.uniform(r0 ** 2, r1 ** 2)), R.uniform(0, math.tau)) for _ in range(n))]
clods(bed, [(x, hill(x, z), z) for x, z in disc(110, 0, .64)])
straw(bed, disc(250, 0, .60), hill)
stalks(bed, [(r * math.cos(a), hill(r, 0), r * math.sin(a)) for r, n in ((.52, 13), (.33, 8), (.14, 4)) for a in (i / n * math.tau + r * 5 for i in range(n))])
bed.emit('flowerbed', 'bare')

# ---- 꽃 상자
box = Batch()
flat = lambda x, z: .172 + .012 * (1 - (z / .12) ** 2)
xs, zs = np.linspace(-.285, .285, 9), np.linspace(-.118, .118, 4)
for i in range(8):
    for j in range(3):
        c = [(xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i + 1], zs[j + 1]), (xs[i], zs[j + 1])]
        box.add([(x, flat(x, z), z) for x, z in c], [(0, 1, 2, 3)], tone(R.choice(SOIL), .08), up=True)
inside = lambda n, w=.25, d=.085: [(R.uniform(-w, w), R.uniform(-d, d)) for _ in range(n)]
clods(box, [(x, flat(x, z), z) for x, z in inside(26)])
straw(box, inside(60, .23, .07), flat, (.06, .11))
stalks(box, [(x, flat(x, 0), z) for x, z in ((-.21, .03), (-.10, -.04), (.01, .035), (.12, -.03), (.22, .025))])
box.emit('planter', 'bare')
export('winter.glb', reach=.10, dark=.55, apart=True, compress=True)
