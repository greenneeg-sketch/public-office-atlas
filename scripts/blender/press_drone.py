"""기자단을 따라다니는 초소형 촬영 드론. 날개를 둥근 틀로 감싼 네 날개 드론이다.

실행: Blender --background --python scripts/blender/press_drone.py
코드(src/press-drones.js)가 줄여서 쓴다. 카메라는 앞(+z)을 본다. 날개 자리는 PROPS와 press-drones.js의 props가 같다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, export, hard, lathe, slab, tube

begin({'mini': (0, 0, 0), 'prop': (0, 0, 0)},
      {'matte': (.62, 0, 0), 'gloss': (.18, .1, 0), 'glass': (.12, .2, 0), 'front-light': (.5, 0, 1), 'rear-light': (.5, 0, 1), 'blade': (.5, 0, 1)})
D, WHITE, DARK, BLUE = 'mini', '#eef1f0', '#1f2a31', '#1261a8'
PROPS = [(s * .335, z * .315) for s in (-1, 1) for z in (-1, 1)]
for x, z in PROPS:
    lathe(D, 'matte', WHITE, [(.262, -.050), (.288, -.050), (.296, -.010), (.292, .062), (.276, .070), (.262, .050), (.262, -.050)], (x, 0, z), n=26)
    lathe(D, 'matte', BLUE, [(.2965, -.004), (.299, .008), (.2975, .024), (.2945, .024), (.2965, -.004)], (x, 0, z), n=26)
    lathe(D, 'matte', DARK, [(.001, -.052), (.040, -.050), (.044, -.010), (.036, .012), (.001, .014)], (x, 0, z), n=12)
    for k in range(3):                                                                                       # 모터를 잡는 살
        a = k / 3 * math.tau + math.atan2(-x, -z)
        block(D, 'matte', DARK, (.018, .012, .236), (x + .150 * math.sin(a), -.044, z + .150 * math.cos(a)), bevel=0, rot=(0, a, 0))
slab(D, 'matte', WHITE, [(-.065, .335), (.065, .335), (.092, .24), (.075, 0), (.092, -.24), (.060, -.34), (-.060, -.34), (-.092, -.24), (-.075, 0), (-.092, .24)], -.045, .078, 'y', bevel=.024, inset=.8, segments=3)
slab(D, 'matte', DARK, [(-.048, .10), (.048, .10), (.052, -.24), (-.052, -.24)], .070, .100, 'y', bevel=.010, inset=.9)       # 배터리
for i in range(3): block(D, 'front-light', '#8dffc6', (.013, .004, .008), (-.024 + i * .024, .1005, -.19), bevel=0)
block(D, 'matte', BLUE, (.055, .005, .075), (0, .0795, .185), bevel=0)
for s in (-1, 1):
    ball(D, 'front-light', '#fff2cf', (s * .052, .018, .338), (.013, .011, .008), 5, 10)
    block(D, 'rear-light', '#ff4a35', (.036, .012, .008), (s * .032, .022, -.342), bevel=0)
    tube(D, 'matte', DARK, [(s * .036, .07, -.29), (s * .050, .20, -.325)], .006, 5)                                             # 안테나
    tube(D, 'matte', DARK, curve([(s * .074, -.055, .30), (s * .082, -.085, .33), (s * .076, -.098, .375)], 4), .010, 6)        # 짐벌 팔
# 짐벌 카메라
block(D, 'matte', DARK, (.120, .098, .098), (0, -.092, .372), bevel=.020, segments=3)
lathe(D, 'gloss', '#10181d', [(.040, .410), (.044, .420), (.044, .452), (.037, .456), (.034, .436), (.001, .436)], (0, -.092, 0), 'z', 18)
ball(D, 'glass', '#2f6f8c', (0, -.092, .436), (.033, .033, .014), 6, 14)
ball(D, 'glass', '#d9f3f8', (-.011, -.080, .4475), (.007, .006, .002), 4, 6)
ball(D, 'rear-light', '#ff3524', (.043, -.055, .421), (.007, .007, .004), 5, 8)                                                   # 촬영 표시등
for t in range(3):
    turn, v, m = t / 3 * math.tau, [], 7
    for r in np.linspace(.03, .250, m):
        u = (r - .03) / .22
        chord, pitch = .016 + .026 * math.sin(math.pi * min(1, u * 1.25 + .15)), .50 - .28 * u
        for e, y in ((-1, 0), (0, .006), (1, 0), (0, -.003)):
            z, y_ = e * chord * math.cos(pitch), y - e * chord * math.sin(pitch)
            v.append((r * math.cos(turn) - z * math.sin(turn), y_, r * math.sin(turn) + z * math.cos(turn)))
    hard('prop', 'blade', '#2b3a43', v, [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(m - 1) for k in range(4)] + [(0, 1, 2, 3), tuple((m - 1) * 4 + k for k in range(4))], sharp=60)
lathe('prop', 'blade', BLUE, [(.030, -.010), (.032, .010), (.020, .022), (.001, .024)], (0, 0, 0), n=12)
export('press-drone.glb', reach=.12, dark=.5, apart=True)
