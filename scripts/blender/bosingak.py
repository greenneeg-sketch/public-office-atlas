"""보신각: 앞면 5칸·옆면 4칸의 두 층 누각과 종, 당목, 종 치는 사람, 청사초롱.

실행: Blender --background --python scripts/blender/bosingak.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/bosingak.glb assets/models/bosingak.glb
base·roof·hall은 제자리에 둔다. bell은 종이 매달린 점, log는 당목의 가운데, ringer는 발밑, lantern은 매단 점이 원점이고
src/new-year.js가 자리를 잡아 움직인다.
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import add, begin, box, brackets, column, export_painted, lathe, roof, sweep

PAINT = {
    'base': {'stone': '#c9c3b4', 'edge': '#ddd8ca', 'seam': '#a59f91'},
    'roof': {'tile': '#454f54', 'ridge': '#b9bab2', 'cap': '#343c40', 'gable': '#a8503c'},
    'hall': {'pillar': '#cfc9ba', 'foot': '#b2ac9d', 'slab': '#d9d3c5', 'wood': '#a56f47', 'plank': '#8d5c3a', 'red': '#a03a2b',
             'green': '#2f7d64', 'blue': '#33689f', 'gold': '#e3b953', 'white': '#efe9da', 'bracket': '#3c8a70', 'trim': '#d8674a', 'rope': '#c9b48a'},
    'bell': {'bronze': '#7f6a43', 'relief': '#a08a58'},
    'log': {'wood': '#b98a58', 'band': '#5a4a3a', 'rope': '#d8c8a0'},
    'ringer': {'robe': '#f2efe6', 'sash': '#2f5f9a', 'skin': '#e0b391', 'hat': '#22252a', 'shoe': '#3a3532'},
    'lantern': {'red': '#d8392f', 'blue': '#2c57a8', 'gold': '#e8bd52', 'cord': '#4a3a30'},
}
begin({f'{thing}|{name}': color for thing, looks in PAINT.items() for name, color in looks.items()})

W, D = 2.9, 2.2                                       # 기둥 바깥 줄
XS = [-1.45, -.95, -.35, .35, .95, 1.45]
ZS = [-1.1, -.55, 0, .55, 1.1]
FLOOR, BEAM = 1.04, 2.06
rim = [(x, z) for x in XS for z in ZS if abs(x) == 1.45 or abs(z) == 1.1]

# ---- 돌 기단과 앞 계단
box('base|stone', 3.74, .12, 3.04, 0, .06, 0)
box('base|edge', 3.80, .03, 3.10, 0, .125, 0)
box('base|stone', 3.48, .09, 2.78, 0, .175, 0)
box('base|edge', 3.54, .03, 2.84, 0, .225, 0)
for i in range(11):
    box('base|seam', .008, .10, 3.045, -1.7 + .34 * i, .058, 0)
for i in range(3):
    box('base|edge', .95, .075 * (3 - i), .13, 0, .0375 * (3 - i), 1.485 + .12 * i)

# 기단 둘레의 돌난간. 계단 앞은 비운다
RX, RZ = 1.68, 1.33
def stone_rail(x0, z0, x1, z1):
    n = max(1, round((abs(x1 - x0) + abs(z1 - z0)) / .42))
    flat = z0 == z1
    for i in range(n + 1):
        x, z = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n
        box('base|edge', .062, .25, .062, x, .365, z)
        box('base|stone', .078, .022, .078, x, .497, z)
        lathe('base|edge', [(.018, .508), (.030, .525), (.024, .548), (.002, .558)], x, z, 8)
    w, d = abs(x1 - x0), abs(z1 - z0)
    for y, h, t in ((.445, .034, .036), (.275, .030, .044)):
        box('base|edge', w if flat else t, h, t if flat else d, (x0 + x1) / 2, y, (z0 + z1) / 2)
    for i in range(n):
        x, z = x0 + (x1 - x0) * (i + .5) / n, z0 + (z1 - z0) * (i + .5) / n
        box('base|stone', .05 if flat else .028, .15, .028 if flat else .05, x, .36, z)
stone_rail(-RX, RZ, -.52, RZ); stone_rail(.52, RZ, RX, RZ); stone_rail(-RX, -RZ, RX, -RZ)
for s in (-1, 1): stone_rail(s * RX, -RZ, s * RX, RZ)

# ---- 아래층: 돌 주춧돌 위에 붉은 둥근 기둥만 선 열린 칸
for x in XS:
    for z in ZS:
        if abs(x) < 1 and abs(z) < .6 and abs(x) > .5:
            continue
        box('hall|foot', .19, .05, .19, x, .265, z)
        column('hall|pillar', .080, .072, .07, x, .29, z, 12)
        column('hall|red', .062, .057, .57, x, .355, z, 12)
box('hall|red', W + .26, .055, D + .26, 0, .945, 0)
box('hall|green', W + .30, .055, D + .30, 0, .998, 0)
box('hall|wood', W + .22, .03, D + .22, 0, FLOOR - .015, 0)
for i in range(22):                                   # 마루 널
    box('hall|plank', .006, .004, D + .2, -1.5 + .143 * i, FLOOR, 0)

# ---- 위층: 붉은 기둥, 난간, 단청 보
for x, z in rim:
    column('hall|foot', .068, .060, .035, x, FLOOR, z, 12)
    column('hall|red', .047, .043, BEAM - FLOOR - .02, x, FLOOR + .03, z, 12)


def between(a, b, name, h, thick, y):
    (x0, z0), (x1, z1) = a, b
    box(name, abs(x1 - x0) + (thick if x0 == x1 else 0), h, abs(z1 - z0) + (thick if z0 == z1 else 0), (x0 + x1) / 2, y, (z0 + z1) / 2)


sides = [[(x, s * 1.1) for x in XS] for s in (1, -1)] + [[(s * 1.45, z) for z in ZS] for s in (1, -1)]
for n, line in enumerate(sides):
    for a, b in zip(line, line[1:]):
        flat = n < 2
        length = abs(b[0] - a[0]) + abs(b[1] - a[1])
        between(a, b, 'hall|green', .085, .062, BEAM - .01)
        between(a, b, 'hall|trim', .022, .074, BEAM - .064)
        between(a, b, 'hall|blue', .038, .086, BEAM + .052)
        between(a, b, 'hall|white', .012, .096, BEAM + .076)
        for t, c, w in ((.10, 'trim', .035), (.17, 'white', .018), (.22, 'blue', .035), (.78, 'blue', .035), (.83, 'white', .018), (.90, 'trim', .035), (.5, 'gold', .05)):
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            box('hall|' + c, w if flat else .068, .070, .068 if flat else w, x, BEAM - .01, z)
        for t in (0, 1):                              # 기둥머리의 낙양각
            x, z = a[0] + (b[0] - a[0]) * (.13 + .74 * t), a[1] + (b[1] - a[1]) * (.13 + .74 * t)
            s = length * .15
            box('hall|green', s if flat else .034, .036, .034 if flat else s, x, BEAM - .090, z)
        out = (0, .085 if n == 0 else -.085) if flat else (.085 if n == 2 else -.085, 0)   # 난간은 기둥 바깥으로 낸다
        ra, rb = ((q[0] + out[0], q[1] + out[1]) for q in (a, b))
        for y, h, c in ((FLOOR + .205, .024, 'red'), (FLOOR + .125, .016, 'red'), (FLOOR + .02, .03, 'red')):
            between(ra, rb, 'hall|' + c, h, .026, y)
        between(ra, rb, 'hall|green', .070, .012, FLOOR + .070)
        for i in range(max(3, round(length / .12)) + 1):
            t = i / max(3, round(length / .12))
            box('hall|red', .017, .20, .017, ra[0] + (rb[0] - ra[0]) * t, FLOOR + .10, ra[1] + (rb[1] - ra[1]) * t)
for x in (-.95, -.35, .35, .95):                      # 종과 당목을 거는 대들보
    box('hall|green', .07, .09, D, x, BEAM + .03, 0)
box('hall|red', 1.0, .11, .12, 0, BEAM + .03, 0)
box('hall|green', 1.5, .07, .07, -.75, BEAM + .03, 0)
box('hall|wood', W - .04, .02, D - .04, 0, BEAM + .10, 0)

# ---- 공포와 팔작지붕. 공용 도구가 쓰는 이름을 이 모형의 칠에 잇는다.
alias = {'tile': 'roof|tile', 'ridge': 'roof|ridge', 'cap': 'roof|cap', 'gable': 'roof|gable', 'bracket': 'hall|bracket', 'trim': 'hall|trim'}
for short, name in alias.items():
    kit.parts[short] = kit.parts[name]
box('hall|white', W + .02, .20, D + .02, 0, 2.24, 0)
brackets(W + .02, D + .02, 0, 2.15, 0, .20, .20)
roof(3.92, 3.22, .96, .52, 0, 2.47, 0, (W + .1, D + .1, 2.43), .17, .86, rows=8, pitch=.086)
for s in (-1, 1):                                     # 박공널
    for q in (-1, 1):
        sweep('gable', [(s * 1.19, 2.47 + .96 * (1.0 - .92 * t) * .98 - .02, q * .80 * t) for t in (0, .33, .66, .98)], .03, .02, .05)
for short in alias:
    del kit.parts[short]

# ---- 종: 매단 점이 원점. 아래로 .92
body = [(.245, -.90), (.268, -.885), (.270, -.82), (.262, -.62), (.250, -.44), (.232, -.32), (.205, -.235), (.150, -.185), (.0, -.172)]
lathe('bell|bronze', [(.225, -.86), (.245, -.90)] + body[1:], 0, 0, 36)
lathe('bell|bronze', [(.0, -.30), (.17, -.34), (.215, -.60), (.225, -.86)], 0, 0, 24)
for lo, hi, r in ((-.875, -.80, .277), (-.345, -.300, .243), (-.60, -.585, .268), (-.57, -.562, .266)):
    lathe('bell|relief', [(r - .012, lo - .004), (r, lo), (r - .004 * (hi > -.5), hi), (r - .016, hi + .004)], 0, 0, 36)
for k in range(4):                                    # 유곽과 아홉 꼭지
    a = (k + .5) / 4 * math.tau
    side = lambda u, y, n: (n * math.sin(a) + u * math.cos(a), y, n * math.cos(a) - u * math.sin(a))
    for u, y, w, h in ((0, -.365, .19, .012), (0, -.525, .19, .012), (-.09, -.445, .012, .17), (.09, -.445, .012, .17)):
        p = [side(u + i * w / 2, y + j * h / 2, (.242 - .055 * (y + .445 + j * h / 2)) + m) for m in (0, .012) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        add('bell|relief', p, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], core=side(u, y, .24))
    for i in range(9):
        x, y, z = side((i % 3 - 1) * .052, -.445 + (i // 3 - 1) * .046, .236 - .055 * ((i // 3 - 1) * .046))
        n = (math.sin(a), math.cos(a))
        ring = [(x + .012 * math.cos(q) * n[1], y + .012 * math.sin(q), z - .012 * math.cos(q) * n[0]) for q in (0, 1.257, 2.513, 3.77, 5.027)]
        tip = (x + n[0] * .026, y, z + n[1] * .026)
        add('bell|relief', ring + [tip], [(j, (j + 1) % 5, 5) for j in range(5)], core=(x, y, z))
for s in (-1, 1):                                     # 당좌: 당목이 닿는 연꽃 자리
    for r, out in ((.072, .272), (.044, .279)):
        n = 16
        ring = [(s * out, -.70 + r * (1 + .10 * (i % 2)) * math.sin(i / n * math.tau), r * (1 + .10 * (i % 2)) * math.cos(i / n * math.tau)) for i in range(n)]
        back = [(s * .24, y, z) for _, y, z in ring]
        add('bell|relief', ring + back, [tuple(range(n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], core=(s * .2, -.70, 0))
for s in (-1, 1):                                     # 용뉴: 두 마리 용이 등을 맞대고 고리를 이룬다
    sweep('bell|relief', [(s * (.105 - .075 * t + .05 * math.sin(t * math.pi)), -.19 + .19 * t, 0) for t in (0, .2, .4, .6, .8, 1)], .055, .02, .02)
    box('bell|relief', .07, .04, .06, s * .12, -.165, 0)
box('bell|relief', .10, .05, .07, 0, -.01, 0)


def rod(name, a, b, ra, rb, n=12):
    """a에서 b로 뻗은 둥근 막대."""
    d = [b[k] - a[k] for k in range(3)]
    size = math.sqrt(sum(v * v for v in d))
    d = [v / size for v in d]
    u = (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)
    e = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    size = math.sqrt(sum(v * v for v in e))
    e = [v / size for v in e]
    f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]
    v = [tuple(c[k] + r * (math.cos(i / n * math.tau) * e[k] + math.sin(i / n * math.tau) * f[k]) for k in range(3)) for c, r in ((a, ra), (b, rb)) for i in range(n)]
    mid = tuple((a[k] + b[k]) / 2 for k in range(3))
    add(name, v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], smooth=True, core=mid)
    add(name, v, [tuple(range(n)), tuple(range(n, 2 * n))], core=mid)


# ---- 당목: 가운데가 원점. 밧줄은 위로 .72
rod('log|wood', (-.47, 0, 0), (.47, 0, 0), .050, .050)
for x in (-.455, -.27, .27, .455):
    rod('log|band', (x - .014, 0, 0), (x + .014, 0, 0), .054, .054)
for x in (-.27, .27):
    for s in (-1, 1):
        rod('log|rope', (x, .02, s * .05), (x, .72, s * .02), .007, .007, 5)

# ---- 종 치는 사람: 두루마기와 갓. +z를 보고 두 손으로 당목을 잡는다
lathe('ringer|robe', [(.118, .035), (.112, .10), (.080, .27), (.066, .345), (.078, .42), (.064, .475), (.026, .497), (.0, .50)], 0, 0, 14)
lathe('ringer|sash', [(.070, .335), (.073, .345), (.073, .362), (.070, .372)], 0, 0, 14)
rod('ringer|sash', (.02, .350, .066), (.045, .20, .098), .010, .012, 5)
lathe('ringer|skin', [(.0, .488), (.024, .495), (.043, .525), (.047, .555), (.040, .588), (.0, .612)], 0, .004, 12)
lathe('ringer|hat', [(.0, .590), (.098, .592), (.100, .598), (.050, .604), (.044, .672), (.0, .676)], 0, 0, 16)
for s in (-1, 1):
    rod('ringer|robe', (s * .066, .445, .0), (s * .090, .375, .085), .030, .034, 8)
    rod('ringer|robe', (s * .090, .375, .085), (s * .070, .390, .165), .034, .026, 8)
    rod('ringer|skin', (s * .070, .390, .160), (s * .066, .392, .195), .015, .013, 6)
    box('ringer|shoe', .05, .035, .10, s * .045, .018, .03)

# ---- 청사초롱: 위는 붉고 아래는 푸르다. 매단 점이 원점
rod('lantern|cord', (0, 0, 0), (0, -.045, 0), .003, .003, 4)
for r, y0, y1, c in ((.030, -.045, -.056, 'gold'), (.046, -.056, -.118, 'red'), (.046, -.118, -.180, 'blue'), (.030, -.180, -.190, 'gold')):
    lathe('lantern|' + c, [(r * .55, y0), (r, y0 - .006), (r * 1.06, (y0 + y1) / 2), (r, y1 + .006), (r * .55, y1)], 0, 0, 10)
rod('lantern|gold', (0, -.19, 0), (0, -.235, 0), .008, .003, 5)

print(export_painted('bosingak.glb', distance=.34, plain=()))
