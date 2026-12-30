"""괴수의 날개 뼈와 로봇의 날개·광선총. 날개의 얇은 막은 src/giant-gear.js가 뼈를 따라 그린다.

실행: Blender --background --python scripts/blender/giants.py
뼈는 관절에서 +x로 뻗는다. 광선총은 손아귀가 원점이고 총구가 -y다(팔을 내린 자세). 크기는 index.html의 괴수·로봇 그룹과 같다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, lathe, limb, mix, rgb, sculpt, slab, smin, smooth, tube, V3

W, B, R, D, G, S = '#eef1f4', '#1f55ab', '#d5332d', '#29323a', '#f3bd3c', '#8a96a1'
begin({k: (0, 0, 0) for k in ('k-arm', 'k-fore', 'k-finger', 'r-hub', 'r-blade', 'r-rifle')},
      {'skin': (.72, 0, 0), 'bone': (.45, 0, 0), 'armor': (.34, .35, 0), 'steel': (.45, .7, 0), 'gold': (.3, .5, 1), 'beam': (.3, 0, 1)})

# ---- 괴수: 어깨에서 팔꿈치(1.25), 손목(1.35), 손가락(3)
dark, mid, pale = rgb('#26332c'), rgb('#4a5d51'), rgb('#7f9382')


def hide(p, n):
    ring = .5 + .5 * np.sin(p[:, 0] * 34 + np.sin(p[:, 1] * 30) * 1.2)
    c = mix(np.tile(dark, (len(p), 1)), mid, ring * .55 + .25 * smooth(n[:, 2], -.2, .9))
    return mix(c, pale, smooth(-n[:, 1], .5, 1) * .45)


def ridge(p, n):
    return .012 * np.sin(p[:, 0] * 34 + np.sin(p[:, 1] * 30) * 1.2)


sculpt('k-arm', 'skin', lambda p: smin(smin(limb(p, (-.12, 0, 0), (1.25, 0, 0), .27, .155), limb(p, (.12, .06, .02), (.72, .05, .03), .25, .17), .16),
       np.linalg.norm(p - V3(1.25, 0, 0), axis=-1) - .20, .12), (-.5, -.4, -.4), (1.6, .45, .4), .022, hide, tris=1500, relief=ridge)
sculpt('k-fore', 'skin', lambda p: smin(limb(p, (0, 0, 0), (1.35, 0, 0), .165, .11), smin(limb(p, (.15, .04, 0), (.75, .03, 0), .175, .10), np.linalg.norm(p - V3(1.35, 0, 0), axis=-1) - .17, .1), .1),
       (-.3, -.3, -.3), (1.65, .3, .3), .02, hide, tris=1200, relief=ridge)
for a, up, back in ((0, .42, -.05), (.16, .30, .10)):       # 손목의 갈고리
    tube('k-fore', 'bone', '#e6d6ae', [(1.33 + a, .08, 0), (1.40 + a, .08 + up * .6, back * .5), (1.36 + a * 1.5, .08 + up, back)], lambda t: .062 * (1 - t) + .004, 8, tip=True)
tube('k-arm', 'bone', '#e6d6ae', [(1.22, .12, 0), (1.18, .34, -.04), (1.06, .50, -.10)], lambda t: .075 * (1 - t) + .004, 8, tip=True)
knots = (0, .95, 1.9)
sculpt('k-finger', 'skin', lambda p: np.minimum.reduce([limb(p, (0, 0, 0), (2.72, 0, 0), .085, .030)] + [np.linalg.norm((p - V3(k, 0, 0)) * V3(.6, 1, 1), axis=-1) - (.105 - k * .025) for k in knots]),
       (-.2, -.18, -.18), (2.85, .18, .18), .017, hide, tris=900)
tube('k-finger', 'bone', '#e6d6ae', [(2.66, 0, 0), (2.88, .02, 0), (3.06, -.04, 0)], lambda t: .042 * (1 - t) + .003, 7, tip=True)

# ---- 로봇: 등에 붙는 축과, 부챗살로 펼치는 날개깃 하나
lathe('r-hub', 'steel', D, [(.24, -.16), (.30, -.12), (.30, .12), (.24, .16)], (0, 0, 0), 'z', 20)
lathe('r-hub', 'armor', B, [(.20, .15), (.20, .20), (.12, .24)], (0, 0, 0), 'z', 20)
lathe('r-hub', 'gold', G, [(.09, .23), (.07, .27), (.001, .28)], (0, 0, 0), 'z', 14)
block('r-hub', 'steel', S, (.5, .22, .2), (-.28, 0, .06), bevel=.03)
blade = [(.10, .14), (1.0, .26), (2.75, .20), (3.35, -.06), (2.35, -.24), (.9, -.30), (.10, -.14)]
slab('r-blade', 'armor', W, blade, -.05, .05, bevel=.03)
slab('r-blade', 'armor', B, [(.62, .16), (1.05, .21), (2.55, .16), (2.95, .02), (2.2, -.06), (.8, -.08)], -.085, .085, bevel=.022, inset=.97)
slab('r-blade', 'armor', R, [(2.72, .165), (2.95, .13), (3.22, -.045), (3.02, -.085)], -.075, .075, bevel=.012)
for i in range(4):
    x = .95 + i * .36
    slab('r-blade', 'beam', '#7ff0ff', [(x, -.135), (x + .28, -.125), (x + .26, -.185), (x + .02, -.20)], -.068, .068, bevel=.008)
lathe('r-blade', 'steel', D, [(.13, -.09), (.13, .09)], (.12, 0, 0), 'z', 14)
tube('r-blade', 'steel', S, [(.2, .02, .075), (.6, .05, .085)], .03, 8)

# ---- 광선총: 손아귀(0,0,0), 총구 y=-2.05
P = 'r-rifle'
block(P, 'steel', D, (.17, .20, .42), (0, 0, .0), bevel=.03)                                                  # 손잡이
block(P, 'armor', W, (.34, 1.05, .40), (0, -.38, .34), top=(.9, .92), bevel=.05)                              # 몸통
block(P, 'armor', B, (.36, .46, .30), (0, .30, .33), top=(.8, .7), bevel=.05)                                 # 개머리
block(P, 'armor', R, (.38, .13, .43), (0, -.80, .34), bevel=.025)
block(P, 'steel', S, (.22, .62, .20), (0, -1.12, .34), bevel=.03)
lathe(P, 'steel', D, [(.085, -2.0), (.115, -1.97), (.115, -1.80), (.075, -1.76), (.075, -1.1)], (0, 0, .36), n=16)
lathe(P, 'gold', G, [(.125, -1.62), (.14, -1.60), (.14, -1.52), (.125, -1.50)], (0, 0, .36), n=16)
lathe(P, 'beam', '#ff9ad5', [(.001, -2.03), (.07, -2.02), (.07, -1.98), (.001, -1.97)], (0, 0, .36), n=16)
for i in range(3):                                                                                           # 식히는 홈에서 새는 빛
    for s in (-1, 1):
        block(P, 'beam', '#ff9ad5', (.02, .09, .20), (s * .168, -.18 - i * .17, .36), bevel=.004)
block(P, 'steel', D, (.13, .52, .15), (0, -.22, .62), bevel=.03)                                              # 조준경
lathe(P, 'beam', '#7ff0ff', [(.001, -.50), (.055, -.50), (.055, -.47), (.001, -.47)], (0, 0, .62), n=14)
lathe(P, 'steel', S, [(.13, -.30), (.16, -.26), (.16, .20), (.13, .24)], (0, -.40, .02), n=14)                 # 에너지 통
export('giant-gear.glb', reach=.3, dark=.45, samples=24, apart=True)
