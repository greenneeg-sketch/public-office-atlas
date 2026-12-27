"""중계차가 바닷속으로 들어가면 나오는 잠수함 부품(press-van-sub.glb).

실행: Blender --background --python scripts/blender/van_sub.py
차체와 색은 vehicles.py와 맞춘다. 움직임은 src/van-sub.js가 한다. 오른쪽만 만든 것(tank, plane)은 왼쪽에 뒤집어 쓴다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, ball, begin, block, ellipsoid, export, hard, lathe, sculpt, slab, tube

WHITE, BLUE, DARK, STEEL, AMBER = '#eef1ec', '#0b5cad', '#1f2a31', '#98a4aa', '#f0a431'
begin({n: (0, 0, 0) for n in ('collar', 'dome', 'sail', 'scope', 'tank', 'plane', 'rudder', 'lamp', 'beam')},
      {'paint': (.35, .1, 0), 'steel': (.42, .5, 0), 'rubber': (.8, 0, 0), 'glass': (.06, 0, 0), 'glow': (.5, 0, 1)})


def shell(joint, look, color, rows, power=3.2, n=40, sharp=50, caps=(True, True)):
    """rows: (z, 반너비, 반높이, 가운데 높이). 모서리가 둥근 네모 단면을 잇는다."""
    v = []
    for z, w, h, c in rows:
        for i in range(n):
            a = i / n * math.tau
            s, k = math.sin(a), math.cos(a)
            v.append((w * math.copysign(abs(s) ** (2 / power), s), c + h * math.copysign(abs(k) ** (2 / power), k), z))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)]
    if caps[0]: f.append(tuple(range(n)))
    if caps[1]: f.append(tuple((len(rows) - 1) * n + i for i in range(n)))
    return hard(joint, look, color, v, f, sharp=sharp)


# ---- 앞머리: 운전석을 감싸는 테와 둥근 조종석 유리. 앞으로 나오며 커진다
shell('collar', 'paint', WHITE, [(.30, .372, .275, .375), (.34, .384, .287, .375), (.60, .384, .287, .375), (.66, .368, .272, .375)], caps=(False, False))
shell('collar', 'paint', BLUE, [(.40, .3855, .2885, .375), (.405, .389, .292, .375), (.475, .389, .292, .375), (.48, .3855, .2885, .375)], caps=(False, False))
shell('collar', 'steel', STEEL, [(.645, .374, .278, .375), (.65, .384, .288, .375), (.69, .384, .288, .375), (.70, .362, .266, .375), (.69, .345, .25, .375)], caps=(False, False))
for i in range(16):
    a = i / 16 * math.tau
    s, k = math.sin(a), math.cos(a)
    p = lambda v: math.copysign(abs(v) ** (2 / 3.2), v)
    ball('collar', 'steel', '#dfe6e6', (.366 * p(s), .375 + .268 * p(k), .698), (.011, .011, .008), 5, 8)
rows = [(.69 + .34 * math.sin(t), .352 * math.cos(t) ** .8, .256 * math.cos(t) ** .8, .375) for t in np.linspace(0, 1.50, 11)]
shell('dome', 'glass', '#bfe6f2', rows, power=2.7, caps=(False, True))

# ---- 지붕의 사령탑: 접힌 접시를 덮으며 솟는다
tower = lambda s: [(-.50 + .02 * s, .010), (-.40, .20 - .02 * s), (-.14, .285 - .03 * s), (.10, .23 - .03 * s), (.215 - .05 * s, .10), (.235 - .06 * s, .010)]
def lofted(joint, look, color, levels, wide=0):
    v, m = [], 0
    for y, s, grow in levels:
        half = tower(s)
        long = lambda z: -.14 + (z + .14) * (1 + (grow - 1) * wide)
        ring = [(x * grow, y, long(z)) for z, x in half] + [(-x * grow, y, long(z)) for z, x in half[::-1]]
        m = len(ring)
        v += ring
    k = len(levels)
    hard(joint, look, color, v, [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(k - 1) for i in range(m)] + [tuple(range(m)), tuple((k - 1) * m + i for i in range(m))], .012, sharp=45)
lofted('sail', 'paint', WHITE, [(.62, 0, 1.08), (.69, 0, 1.03), (.90, 1, .98), (.955, 1.6, .86)])
lofted('sail', 'paint', BLUE, [(.735, .2, 1.056), (.80, .55, 1.046)], 1)
lofted('sail', 'paint', AMBER, [(.812, .6, 1.044), (.826, .65, 1.042)], 1)
for s in (-1, 1):
    for z in (-.30, -.16, -.02):
        lathe('sail', 'steel', STEEL, [(.036, -.008), (.036, .008), (.027, .012), (.024, .006)], (s * .262, .865, z), 'x', 18)
        lathe('sail', 'glow', '#ffe2a0', [(.026, -.004), (.026, .005), (.001, .007)], (s * .262, .865, z), 'x', 16)
lathe('sail', 'steel', STEEL, [(.105, 0), (.105, .02), (.085, .034), (.02, .04), (.001, .04)], (0, .95, -.27), n=24)              # 승강구
tube('sail', 'steel', DARK, [(-.05, .985, -.27), (0, 1.01, -.27), (.05, .985, -.27)], .008, 6)
for s in (-1, 1):
    tube('sail', 'steel', STEEL, [(s * .17, .95, -.40), (s * .17, 1.03, -.38), (s * .17, 1.03, -.02), (s * .13, .95, .06)], .008, 6)
# 잠망경
tube('scope', 'steel', STEEL, [(0, .70, -.02), (0, 1.22, -.02)], .022, 14)
block('scope', 'steel', DARK, (.062, .066, .085), (0, 1.245, -.005), bevel=.012)
lathe('scope', 'glow', '#8fe3ff', [(.020, 0), (.020, .006), (.001, .008)], (0, 1.248, .038), 'z', 16)
tube('scope', 'steel', DARK, [(.07, .80, -.10), (.07, 1.12, -.10)], .007, 6)

# ---- 옆구리 부력 탱크
prof = [(.001, -.62), (.045, -.60), (.078, -.54), (.092, -.44), (.095, -.1), (.095, .16), (.086, .30), (.055, .40), (.02, .445), (.001, .45)]
lathe('tank', 'paint', AMBER, [(r, z) for r, z in prof], (0, 0, 0), 'z', 28)
for z in (-.36, .10):
    lathe('tank', 'steel', DARK, [(.0965, z - .02), (.1005, z - .016), (.1005, z + .016), (.0965, z + .02)], (0, 0, 0), 'z', 28)
    block('tank', 'steel', STEEL, (.09, .045, .05), (-.115, .03, z), bevel=.008)
for i in range(5):
    block('tank', 'rubber', DARK, (.01, .02, .026), (.091, -.012, -.22 + i * .05), bevel=.003)

# ---- 꼬리의 가로·세로 키와 앞쪽 수평타
foil = lambda joint, color, outline, a, b, axis: slab(joint, 'paint', color, outline, a, b, axis, bevel=.006)
foil('plane', WHITE, [(0, -.10), (.24, -.13), (.25, -.04), (.18, .06), (0, .11)], -.013, .013, 'y')
foil('plane', AMBER, [(.0, -.135), (.235, -.16), (.24, -.128), (0, -.098)], -.0135, .0135, 'y')
foil('rudder', WHITE, [(-.10, 0), (-.155, .25), (-.05, .26), (.06, .15), (.10, 0)], -.013, .013, 'x')
foil('rudder', AMBER, [(-.13, 0), (-.185, .245), (-.152, .25), (-.098, 0)], -.0135, .0135, 'x')

# ---- 앞 조명과 빛줄기
for x in (-.15, .15):
    lathe('lamp', 'steel', DARK, [(.030, -.07), (.052, -.05), (.058, .03), (.064, .036), (.064, .046), (.052, .046)], (x, 0, 0), 'z', 22)
    lathe('lamp', 'glow', '#fff4cf', [(.052, .038), (.001, .044)], (x, 0, 0), 'z', 20)
    block('lamp', 'steel', STEEL, (.02, .07, .03), (x, .06, -.02), bevel=.004)
tube('lamp', 'steel', STEEL, [(-.24, .10, -.02), (.24, .10, -.02)], .012, 8)
# 배기구와 집게팔
A = 'beam'
tube(A, 'steel', STEEL, [(0, 0, 0), (.0, -.03, .16)], .020, 10)
ball(A, 'steel', DARK, (0, -.03, .16), .028, 8, 12)
tube(A, 'steel', STEEL, [(0, -.03, .16), (0, -.12, .31)], .016, 10)
for s in (-1, 1):
    tube(A, 'steel', AMBER, [(0, -.12, .31), (s * .045, -.145, .35), (s * .040, -.19, .40), (s * .006, -.215, .425)], .009, 6)
export('press-van-sub.glb', reach=.14)
