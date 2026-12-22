"""뭉게구름 세 가지. 실행: Blender --background --python scripts/blender/clouds.py"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, begin, ellipsoid, export, mix, rgb, sculpt, smin, smooth
from texture import noise

NAMES = ('cloud1', 'cloud2', 'cloud3')
begin({n: (0, 0, 0) for n in NAMES}, {'mist': (1, 0, 0)})


def shape(seed, half, tops):
    r = random.Random(seed)
    puffs = [((x, y * .5, r.uniform(-.10, .10)), (s, y * .62 + .10, s * .82)) for x, y, s in tops]
    for x, y, s in tops:                                     # 큰 덩어리 위에 작은 송이를 얹는다
        for _ in range(7):
            a, b = r.uniform(0, math.tau), r.uniform(.25, 1.25)
            q = r.uniform(.16, .27) * (s / .55)
            puffs.append(((x + s * .86 * math.cos(a) * math.cos(b), y * .5 + (y * .62 + .10) * .84 * math.sin(b), s * .72 * math.sin(a) * math.cos(b)), (q, q * .92, q)))

    def field(p):
        d = None
        for c, size in puffs:
            e = ellipsoid(p, c, size)
            d = e if d is None else smin(d, e, .13)
        floor = -(p[..., 1] + .13) + .05 * noise(p, .5, seed)    # 아랫면은 평평하게
        return -smin(-d, -floor, .16)
    return field


def tint(p, n):
    low = smooth(p[:, 1], -.16, .42)
    up = smooth(n[:, 1], -.75, .55)
    return mix(rgb('#b9c7d6'), rgb('#ffffff'), np.clip(.30 * low + .70 * up, 0, 1))


SHAPES = {'cloud1': (3, [(-.72, .34, .42), (-.12, .74, .58), (.52, .50, .48), (1.02, .24, .32)]),
          'cloud2': (8, [(-1.02, .24, .34), (-.50, .52, .48), (.10, .40, .50), (.62, .70, .50), (1.12, .30, .34)]),
          'cloud3': (5, [(-.48, .42, .46), (.16, .62, .50), (.68, .28, .36)])}
for name, (seed, tops) in SHAPES.items():
    sculpt(name, 'mist', shape(seed, 1.6, tops), (-1.7, -.35, -.85), (1.7, 1.35, .85), .030, tint, tris=4200,
           relief=lambda p, n: .020 * noise(p, .24, 2, 2))
export('clouds.glb', reach=.5, dark=.72, apart=True, compress=True)
