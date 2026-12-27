"""중계차가 물에 들어가거나 하늘로 오를 때 나오는 부품(press-van-jet.glb).

실행: Blender --background --python scripts/blender/van_jet.py
차체와 색은 vehicles.py와 맞춘다. 접고 펴는 움직임은 src/van-jet.js가 한다.
날개는 오른쪽 하나만 만들고 왼쪽은 뒤집어 쓴다. 모두 편 자세로 만든다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, hard, lathe, slab, tube

WHITE, BLUE, DARK, STEEL, AMBER = '#eef1ec', '#0b5cad', '#1f2a31', '#98a4aa', '#f0a431'

begin({'wing': (0, 0, 0), 'tip': (.36, .022, 0), 'engine': (.2, -.105, 0), 'fan': (.2, -.105, .17), 'duct': (0, 0, 0), 'prop': (0, 0, .03), 'booster': (0, 0, 0), 'hinge': (0, 0, 0)},
      {'paint': (.35, .1, 0), 'steel': (.42, .5, 0), 'rubber': (.8, 0, 0), 'glow': (.5, 0, 1)})


def foil(joint, color, root, tip, x0, x1, y, thick, look='paint', bevel=.004):
    """앞뒤가 얇은 날개 판. root·tip은 (뒤 z, 앞 z)."""
    prof = [(0, .10), (.08, .55), (.3, 1), (.62, .8), (1, .12)]                     # 앞에서 뒤로 (비율, 두께)
    ring = lambda x, back, front, t: [(x, y + s * t / 2 * h, front + (back - front) * u) for s, q in ((1, prof), (-1, prof[::-1])) for u, h in q]
    a, b = ring(x0, *root, thick), ring(x1, *tip, thick * .72)
    m = len(a)
    hard(joint, look, color, a + b, [tuple(range(m))[::-1], tuple(range(m, 2 * m))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], bevel, sharp=40)


# ---- 안쪽 날개와 그 밑의 제트엔진
foil('wing', WHITE, (-.24, .17), (-.23, .12), 0, .36, 0, .034)
foil('wing', BLUE, (-.236, -.17), (-.226, -.165), .02, .35, .002, .037)                # 뒷전 띠
block('wing', 'rubber', DARK, (.05, .05, .36), (.012, 0, -.035), bevel=.008)
block('wing', 'steel', STEEL, (.03, .055, .2), (.2, -.035, -.02), top=(.7, 1.2), bevel=.006)   # 엔진 기둥
E, Z = (.2, -.105, 0), 'z'
lathe('engine', 'paint', WHITE, [(.058, .205), (.07, .2), (.079, .17), (.08, .05), (.074, -.08), (.06, -.16)], E, Z, 28)
lathe('engine', 'steel', STEEL, [(.0575, .205), (.0715, .213), (.0795, .19), (.0805, .165)], E, Z, 28)       # 흡입구 테
lathe('engine', 'paint', BLUE, [(.0805, .1), (.0815, .098), (.0812, .062), (.080, .06)], E, Z, 28)
lathe('engine', 'steel', DARK, [(.061, -.155), (.056, -.215), (.047, -.216), (.05, -.15)], E, Z, 24)
lathe('engine', 'glow', '#ff9a3c', [(.05, -.19), (.001, -.19)], E, Z, 20)
lathe('engine', 'rubber', '#0d1215', [(.057, .15), (.001, .15)], E, Z, 20)
F = 'fan'
at = lambda x, y, z: (.2 + x, -.105 + y, .17 + z)
lathe(F, 'steel', '#dfe6e6', [(.018, -.012), (.017, .004), (.009, .02), (.001, .026)], at(0, 0, 0), Z, 14)
for i in range(12):
    a = i / 12 * math.tau
    p = lambda r, d, z: at(r * math.cos(a + d), r * math.sin(a + d), z)
    hard(F, 'steel', '#55626a', [p(.016, -.16, -.01), p(.016, .16, .004), p(.056, .2, .006), p(.056, -.02, -.012)], [(0, 1, 2, 3), (3, 2, 1, 0)])

# ---- 바깥 날개: 안쪽 날개 위에 접혀 있다가 넘어가며 펴진다
T = 'tip'
foil(T, WHITE, (-.23, .12), (-.235, -.01), .36, .72, 0, .026)
foil(T, BLUE, (-.226, -.165), (-.231, -.185), .37, .71, .0015, .029)
foil(T, AMBER, (.075, .1225), (-.045, -.0075), .37, .71, .001, .0275)                   # 앞전 띠
tube(T, 'steel', STEEL, [(.36, .012, -.2), (.36, .012, .09)], .011, 10)
slab(T, 'paint', WHITE, [(-.245, -.012), (-.02, -.012), (-.13, .11), (-.235, .125)], .712, .728, 'x', bevel=.004)
slab(T, 'paint', BLUE, [(-.24, .07), (-.092, .07), (-.13, .108), (-.2345, .122)], .7105, .7295, 'x', bevel=0)
ball(T, 'glow', '#7dffb0', (.728, .0, -.04), (.009, .009, .02), 6, 10)

# ---- 뒤쪽 프로펠러와 보호 테
lathe('duct', 'rubber', DARK, [(.150, -.055), (.166, -.045), (.170, .02), (.158, .055), (.150, .05), (.147, 0), (.150, -.055)], (0, 0, 0), Z, 36)
lathe('duct', 'paint', AMBER, [(.1690, -.02), (.1712, -.018), (.1722, .002), (.1702, .004)], (0, 0, 0), Z, 36)
for i in range(3):
    a = i / 3 * math.tau + math.pi / 2
    tube('duct', 'steel', STEEL, [(.02 * math.cos(a), .02 * math.sin(a), .05), (.152 * math.cos(a), .152 * math.sin(a), .035)], .008, 6)
lathe('duct', 'steel', STEEL, [(.03, .045), (.03, .24), (.001, .24)], (0, 0, 0), Z, 16)
P = 'prop'
lathe(P, 'steel', '#d9a23c', [(.034, .02), (.034, -.02), (.024, -.052), (.001, -.07)], (0, 0, .0), Z, 18)
for i in range(5):
    a = i / 5 * math.tau
    rows = []
    for r, w, twist in ((.028, .022, 1.0), (.07, .042, .75), (.115, .046, .52), (.142, .02, .4)):
        for s in (-1, 1):
            u, d = s * w * math.cos(twist), s * w * math.sin(twist) * .6
            rows.append((r * math.cos(a) - u * math.sin(a), r * math.sin(a) + u * math.cos(a), d))
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(3)]
    hard(P, 'steel', '#e0ac49', rows, faces + [f[::-1] for f in faces], sharp=60)

# ---- 뒤쪽 부스터
B = 'booster'
lathe(B, 'paint', WHITE, [(.05, .20), (.064, .17), (.066, -.02), (.06, -.05)], (0, 0, 0), Z, 26)
lathe(B, 'paint', AMBER, [(.0665, .02), (.0678, .018), (.0676, -.008), (.066, -.01)], (0, 0, 0), Z, 26)
lathe(B, 'steel', STEEL, [(.058, -.045), (.044, -.075), (.05, -.1), (.068, -.145), (.062, -.146), (.043, -.1), (.036, -.075)], (0, 0, 0), Z, 26)
lathe(B, 'glow', '#5cc8ff', [(.042, -.085), (.001, -.085)], (0, 0, 0), Z, 20)
for i in range(4):
    a = i / 4 * math.tau + math.pi / 4
    block(B, 'steel', DARK, (.012, .012, .1), (.066 * math.cos(a), .066 * math.sin(a), -.03), bevel=.003, rot=(0, 0, a))

# ---- 바퀴를 들어 올리는 팔
block('hinge', 'steel', STEEL, (.13, .028, .05), (-.02, 0, 0), bevel=.006)
tube('hinge', 'steel', DARK, [(-.075, 0, -.04), (-.075, 0, .04)], .02, 12)
export('press-van-jet.glb', reach=.12)
