"""국회의사당 로봇. 어깨 장갑은 의사당 돔, 가슴 문양은 무궁화 다섯 꽃잎에서 따왔다.

실행: Blender --background --python scripts/blender/robot.py
관절 위치(JOINTS)는 index.html의 robot 그룹과 같아야 한다.
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, hard, lathe, slab, tube

W, B, R, D, G, S = '#eef1f4', '#1f55ab', '#d5332d', '#29323a', '#f3bd3c', '#8a96a1'
begin({'body': (0, 0, 0), 'rhead': (0, 5.05, 0), 'rarmL': (-1.35, 4.35, 0), 'rarmR': (1.35, 4.35, 0),
       'rlegL': (-.52, 2.35, 0), 'rlegR': (.52, 2.35, 0)},
      {'armor': (.34, .35, 0), 'steel': (.45, .7, 0), 'gold': (.3, .5, 1), 'eye': (.3, 0, 1)})
A = 'armor'


def dome(joint, color, at, r, ribs, rings=9):
    """의사당 지붕처럼 세로 골이 있는 반구"""
    m = ribs * 2
    verts = []
    for k in range(rings):
        t = k / (rings - 1) * math.pi / 2
        for i in range(m):
            q = math.cos(t) * (1 if i % 2 else .965) + .003
            a = i / m * math.tau
            verts.append((at[0] + r[0] * q * math.cos(a), at[1] + r[1] * math.sin(t), at[2] + r[2] * q * math.sin(a)))
    faces = [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for k in range(rings - 1) for i in range(m)]
    hard(joint, A, color, verts, faces + [tuple(range(m)), tuple((rings - 1) * m + i for i in range(m))], sharp=50)


# 가슴
slab('body', A, B, [(-.98, 4.62), (.98, 4.62), (1.06, 4.3), (.78, 3.72), (-.78, 3.72), (-1.06, 4.3)], -.55, .42, bevel=.06)
slab('body', A, B, [(-.94, 4.56), (.94, 4.56), (.98, 4.28), (.66, 3.84), (-.66, 3.84), (-.98, 4.28)], .38, .66, bevel=.05, inset=.86)
slab('body', A, W, [(.3, 4.66), (.98, 4.66), (.98, 4.5), (.42, 4.5)], -.2, .72, bevel=.03, mirror=True)      # 빗장뼈 장갑
for i in range(4):                                                                                            # 흡기구
    block('body', 'steel', D, (.4 - i * .035, .055, .1), (.58, 4.36 - i * .1, .655), bevel=.01, rot=(.35, 0, 0), mirror=True)
slab('body', 'steel', S, [(.33, 4.43), (.83, 4.43), (.72, 3.99), (.36, 3.99)], .6, .645, bevel=.012, mirror=True)
lathe('body', 'steel', D, [(.3, 0), (.3, .06), (.25, .09)], (0, 4.2, .6), 'z', 28)
for i in range(5):                                                                                            # 무궁화
    a = math.pi / 2 + i * math.tau / 5
    c = (.115 * math.cos(a), 4.2 + .115 * math.sin(a), .71)
    ball('body', 'gold', G, c, (.088, .088, .035), 7, 12)
ball('body', 'gold', '#fff0b0', (0, 4.2, .74), (.05, .05, .035), 6, 10)
lathe('body', 'steel', D, [(.27, 0), (.24, .32)], (0, 4.58, 0), n=16)                                          # 목
lathe('body', A, W, [(.46, 0), (.44, .1), (.36, .13)], (0, 4.58, 0), n=8, bevel=.015)
# 배
block('body', 'steel', D, (.86, .95, .66), (0, 3.36, 0), bevel=.05)
for i in range(3):
    slab('body', A, W, [(-.4 + i * .03, 3.66 - i * .25), (.4 - i * .03, 3.66 - i * .25), (.36 - i * .03, 3.47 - i * .25), (-.36 + i * .03, 3.47 - i * .25)],
         .2, .46, bevel=.03)
block('body', A, W, (.24, .78, .74), (.52, 3.34, 0), top=(1.25, 1.1), bevel=.05, mirror=True)
# 허리와 치마 장갑
block('body', A, R, (1.42, .36, .96), (0, 2.8, 0), top=(.9, .92), bevel=.06)
slab('body', 'gold', G, [(-.17, 2.93), (.17, 2.93), (.11, 2.68), (-.11, 2.68)], .46, .53, bevel=.02)
block('body', 'steel', D, (.95, .42, .7), (0, 2.45, 0), bevel=.05)
slab('body', A, B, [(.06, 2.72), (.52, 2.72), (.56, 1.98), (.34, 1.82), (.1, 1.98)], .46, .58, bevel=.03, rot=(-.14, 0, 0), at=(.3, 2.72, .5), mirror=True)
slab('body', A, W, [(.16, 2.56), (.44, 2.56), (.46, 2.12), (.33, 2.0), (.18, 2.12)], .57, .62, bevel=.015, rot=(-.14, 0, 0), at=(.3, 2.72, .5), mirror=True)
slab('body', A, W, [(-.42, 2.86), (.42, 2.86), (.5, 1.95), (.2, 1.74), (-.4, 1.95)], .82, 1.0, 'x', bevel=.04, rot=(0, 0, .13), at=(.86, 2.86, 0), mirror=True)
block('body', A, R, (.05, .5, .42), (1.03, 2.42, 0), bevel=.015, rot=(0, 0, .13), at_=(.86, 2.86, 0), mirror=True)
slab('body', A, B, [(-.55, 2.72), (.55, 2.72), (.5, 1.95), (-.5, 1.95)], -.62, -.5, bevel=.03, rot=(.12, 0, 0), at=(0, 2.72, -.5))
# 등 추진기
block('body', A, W, (1.05, .95, .34), (0, 4.08, -.68), top=(.85, .8), bevel=.06)
block('body', 'steel', S, (.4, .6, .1), (0, 4.1, -.86), bevel=.03)
lathe('body', 'steel', D, [(.12, .22), (.2, 0), (.17, .02), (.05, .16)], (.3, 3.4, -.72), n=16, mirror=True)
# 어깨: 의사당 돔처럼 세로 골이 있는 반구
for s in (-1, 1):
    dome('body', B, (s * 1.37, 4.45, 0), (.66, .56, .67), 24)
    lathe('body', A, W, [(.6, -.16), (.7, -.12), (.73, 0), (.71, .06), (.62, .09)], (s * 1.37, 4.43, 0), n=8, bevel=.02)
    ball('body', 'gold', G, (s * 1.37, 5.03, 0), .07, 7, 12)
    lathe('body', 'steel', D, [(.24, 0), (.24, .5)], (s * 1.18 - .25, 4.35, 0), 'x', 14)

# 머리
H = 'rhead'
slab(H, A, W, [(-.3, 5.0), (.3, 5.0), (.36, 5.2), (.36, 5.34), (-.36, 5.34), (-.36, 5.2)], -.34, .28, bevel=.05)
lathe(H, A, W, [(.4, 0), (.44, .03), (.44, .08), (.38, .11)], (0, 5.29, -.02), n=28)                                            # 투구: 의사당 돔
dome(H, B, (0, 5.38, -.02), (.37, .3, .37), 24)
lathe(H, 'gold', G, [(.07, 0), (.07, .05), (.03, .08), (.02, .2), (.001, .24)], (0, 5.66, -.02), n=12)
slab(H, 'steel', D, [(-.27, 4.9), (.27, 4.9), (.31, 5.25), (-.31, 5.25)], .1, .34, bevel=.03)
slab(H, 'eye', '#ff3b30', [(-.27, 5.2), (0, 5.145), (.27, 5.2), (.28, 5.275), (0, 5.225), (-.28, 5.275)], .3, .385, bevel=.008)
slab(H, A, S, [(-.17, 5.13), (0, 5.19), (.17, 5.13), (.13, 4.86), (0, 4.79), (-.13, 4.86)], .26, .43, bevel=.03, inset=.72)     # 턱 가리개
for y in (4.93, 5.01):
    block(H, 'steel', D, (.13, .024, .03), (0, y, .41), bevel=.005)
slab(H, A, R, [(-.1, 5.27), (.1, 5.27), (.07, 5.52), (0, 5.58), (-.07, 5.52)], .3, .45, bevel=.02, inset=.8)                  # 이마 장식
slab(H, A, R, [(-.24, 5.0), (.16, 5.0), (.2, 5.34), (-.2, 5.48), (-.34, 5.3)], .36, .46, 'x', bevel=.03, mirror=True)           # 귀 장갑
slab(H, A, R, [(-.02, 5.4), (.1, 5.3), (-.42, 5.72), (-.5, 5.7)], .43, .49, 'x', bevel=.012, mirror=True)                       # 뒤로 젖힌 귀 날개

# 팔
J = 'rarmR'
X = 1.37
for j in ('rarmR', 'rarmL'):
    s = 1 if j[-1] == 'R' else -1
    lathe(j, 'steel', D, [(.2, -.1), (.24, 0), (.24, .3), (.2, .4)], (s * X, 3.98, 0), n=16)              # 어깨와 팔꿈치를 잇는 위팔
    lathe(j, A, W, [(.25, 0), (.31, .06), (.31, .52), (.25, .6)], (s * X, 3.52, 0), n=8, bevel=.025)
    lathe(j, 'steel', D, [(.18, -.34), (.23, -.3), (.23, .3), (.18, .34)], (s * X, 3.42, 0), 'x', 18)
    lathe(j, 'gold', G, [(.1, 0), (.08, .035)] if s > 0 else [(.1, 0), (.08, -.035)], (s * (X + .34), 3.42, 0), 'x', 14)
slab(J, A, B, [(X - .29, 3.3), (X + .29, 3.3), (X + .37, 3.0), (X + .33, 2.4), (X - .33, 2.4), (X - .37, 3.0)], -.38, .38, bevel=.07, mirror=True)
slab(J, A, W, [(X - .2, 3.2), (X + .2, 3.2), (X + .22, 2.62), (X, 2.48), (X - .22, 2.62)], .36, .45, bevel=.025, mirror=True)
block(J, A, R, (.72, .12, .8), (X, 2.42, 0), bevel=.03, mirror=True)
block(J, 'steel', D, (.4, .2, .4), (X, 2.3, 0), bevel=.03, mirror=True)
block(J, 'steel', S, (.46, .34, .42), (X, 2.08, .02), bevel=.06, mirror=True)
for i in range(4):
    block(J, 'steel', D, (.1, .24, .2), (X - .165 + i * .11, 2.02, .24), bevel=.03, mirror=True)
block(J, 'steel', D, (.12, .24, .16), (X - .26, 2.1, .14), bevel=.03, rot=(0, 0, .3), mirror=True)
# 의사당 기둥 무늬 방패
shield = [(-.5, 4.12), (.52, 4.12), (.66, 3.75), (.6, 2.3), (.04, 1.72), (-.52, 2.3), (-.6, 3.75)]
slab('rarmL', A, R, shield, -1.86, -1.98, 'x', bevel=.03)
inner = [(.03 + (z - .03) * .84, 2.98 + (y - 2.98) * .88) for z, y in shield]
slab('rarmL', A, W, inner, -1.95, -2.05, 'x', bevel=.02, inset=.95)
for z in (-.24, .03, .3):
    block('rarmL', A, B, (.05, 1.15 if z == .03 else .95, .1), (-2.055, 3.05, z), bevel=.015)
block('rarmL', A, B, (.05, .1, .82), (-2.055, 3.68, .03), bevel=.015)
block('rarmL', 'steel', D, (.3, .3, .3), (-1.76, 2.95, 0), bevel=.03)

# 다리
J, X = 'rlegR', .55
ball(J, 'steel', D, (.5, 2.3, 0), .27)
slab(J, A, W, [(X - .33, 2.2), (X + .34, 2.2), (X + .32, 1.45), (X - .27, 1.45)], -.38, .38, bevel=.07, mirror=True)
lathe(J, 'steel', D, [(.2, -.33), (.24, -.3), (.24, .3), (.2, .33)], (X + .02, 1.33, -.02), 'x', 18, mirror=True)
slab(J, A, R, [(X - .23, 1.55), (X + .27, 1.55), (X + .29, 1.3), (X + .02, 1.08), (X - .25, 1.3)], .3, .52, bevel=.05, inset=.8, mirror=True)
slab(J, A, B, [(.46, 1.24), (-.4, 1.24), (-.62, .8), (-.54, .28), (.46, .28), (.52, .8)], X - .38, X + .42, 'x', bevel=.08, mirror=True)
slab(J, A, W, [(X - .17, 1.02), (X + .21, 1.02), (X + .24, .5), (X + .02, .34), (X - .2, .5)], .48, .57, bevel=.025, mirror=True)
block(J, A, S, (.06, .5, .36), (X + .43, .72, -.1), bevel=.02, mirror=True)
lathe(J, 'steel', D, [(.22, 0), (.26, .24)], (X + .02, .12, -.02), n=14, mirror=True)
slab(J, A, R, [(-.5, -.03), (.94, -.03), (.92, .1), (.52, .3), (-.3, .32), (-.52, .16)], X - .4, X + .44, 'x', bevel=.05, mirror=True)
slab(J, A, W, [(.42, .335), (.55, .3), (.95, .11), (.955, .02), (.86, .02)], X - .28, X + .32, 'x', bevel=.02, mirror=True)
block(J, 'steel', D, (.8, .06, 1.3), (X + .02, -.03 + .03, .2), bevel=.01, mirror=True)
export('robot.glb', reach=.7)
