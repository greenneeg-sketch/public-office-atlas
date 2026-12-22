"""청사 현관: 돌계단·소맷돌·난간·문틀·손잡이와 국기 게양대의 받침·깃봉.

치수는 index.html의 addGlassEntrance·finishEntranceSteps 호출과 같아야 한다. 유리와 등불은 화면 쪽 재질을 쓴다.
실행: Blender --background --python scripts/blender/entrances.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/entrances.glb assets/models/entrances.glb
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import begin, block, export, lathe, slab, tube

# 유리문 (x, z, 바닥, 폭, 높이, 칸) / 계단 (x, z, 폭, 단, 단 높이, 바닥, 단 너비, 돌색)
DOORS = {'assembly': (0, 1.052, .28, 1.15, 1.55, 2), 'supreme': (0, .671, .265, 1.16, .69, 2), 'constitutional': (.19, .839, .254, 1.61, .50, 3),
         'police': (0, .77, .18, 2.38, .59, 4), 'prosecution': (0, .715, .18, 3.20, .76, 6)}
STEPS = {'bluehouse': (0, 1.71, 1.60, 3, .11, 0, .19, '#d8d2c2'), 'assembly': (0, 1.72, 3.0, 3, .09, 0, .17, '#d8d2c2'),
         'supreme': (0, .96, 1.42, 2, .0525, .16, .18, '#d9d6cc'), 'constitutional': (.19, 1.26, 1.85, 2, .047, .16, .20, '#d5cdbd'),
         'police': (0, 1.32, 2.50, 2, .09, 0, .17, '#d3cec0'), 'prosecution': (0, 1.22, 3.05, 2, .09, 0, .17, '#d9d3c4')}
begin({n: (0, 0, 0) for n in (*STEPS, 'pole')}, {'solid': (.62, 0, 0), 'foot': (.8, 0, 0), 'top': (.5, .3, 0)})
STEEL, FRAME, BRONZE = '#c9cfcd', '#3f4d52', '#6b5a45'

for name, (x, z, y, w, h, n) in DOORS.items():
    pane = w / n
    for i in range(n + 1):                                          # 세로 문틀
        block(name, 'solid', FRAME, (.030, h + .02, .060), (x - w / 2 + i * pane, y + h / 2, z + .030), bevel=.005)
    for yy, t in ((y + .022, .040), (y + h, .046)):                 # 아래·위 문틀
        block(name, 'solid', FRAME, (w + .050, t, .066), (x, yy, z + .032), bevel=.006)
    if h > .9:                                                       # 높은 문은 위쪽 고정창을 나눈다
        block(name, 'solid', FRAME, (w, .032, .050), (x, y + h * .74, z + .030), bevel=.005)
    for i in range(n):
        hx = x - w / 2 + pane * (i + .5) + (-1 if i % 2 else 1) * pane * .34
        long, mid = min(.46, h * .46), y + min(h * .46, .50)
        tube(name, 'solid', STEEL, [(hx, mid - long / 2, z + .075), (hx, mid + long / 2, z + .075)], .0085, 7)
        for dy in (-.36, .36):
            tube(name, 'solid', STEEL, [(hx, mid + dy * long, z + .02), (hx, mid + dy * long, z + .075)], .006, 5)
        block(name, 'solid', STEEL, (pane - .05, .034, .012), (x - w / 2 + pane * (i + .5), y + .062, z + .026), bevel=.003)   # 발판
    block(name, 'solid', BRONZE, (w + .10, .020, .13), (x, y + .008, z + .075), bevel=.005)

for name, (x, z, w, n, rise, base, run, stone) in STEPS.items():
    top, last = base + n * rise, z + run * (n - 1)
    for i in range(n):
        h, sw, cz = (n - i) * rise, w + i * .08, z + run * i
        block(name, 'solid', stone, (sw, h, run + .045), (x, base + h / 2 - .004, cz), bevel=.006)
        block(name, 'solid', '#c3bdae', (sw + .020, .020, .046), (x, base + h - .006, cz + run / 2 + .012), bevel=.007)      # 디딤돌 코
        block(name, 'solid', '#8b8a82', (sw - .16, .004, .016), (x, base + h + .003, cz + run / 2 - .030), bevel=0)             # 미끄럼 막이
    for s in (-1, 1):                                               # 소맷돌
        cx, half = x + s * (w / 2 + .115), .055
        rail = [(z - run / 2 - .02, base), (last + run / 2 + .10, base), (last + run / 2 + .10, base + rise * .55 + .045), (z + .02, top + .045), (z - run / 2 - .02, top + .045)]
        slab(name, 'solid', stone, rail, cx - half, cx + half, axis='x', bevel=.007)
        block(name, 'solid', '#c3bdae', (.145, max(.09, rise + .06), .135), (cx, base + max(.09, rise + .06) / 2, last + run / 2 + .145), bevel=.012)
        rx, up = x + s * (w / 2 - .18), .34                          # 난간
        a, b = (rx, top + up, z - .05), (rx, base + rise + up, last + .09)
        tube(name, 'solid', STEEL, [(rx, a[1], a[2] - .07), a, b, (rx, b[1] - .010, b[2] + .055), (rx, b[1] - .055, b[2] + .062)], .0155, 8)
        for t in (.02, .98):
            zz = a[2] + (b[2] - a[2]) * t
            yy = a[1] + (b[1] - a[1]) * t
            foot = top if t < .5 else base + rise
            tube(name, 'solid', STEEL, [(rx, foot, zz), (rx, yy, zz)], .012, 7)
            lathe(name, 'solid', STEEL, [(.030, 0), (.030, .008), (.016, .018)], (rx, foot, zz), n=10)
        tube(name, 'solid', STEEL, [(rx, a[1] - up * .48, a[2]), (rx, b[1] - up * .48, b[2])], .008, 6)

lathe('pole', 'foot', '#c6c1b4', [(.105, -.01), (.105, .035), (.092, .050), (.066, .056), (.066, .088), (.052, .100)], (0, 0, 0), n=14, sharp=40)
lathe('pole', 'foot', '#7c8787', [(.040, .098), (.040, .150), (.028, .165)], (0, 0, 0), n=12)
lathe('pole', 'top', '#ffffff', [(.020, -.022), (.030, -.012), (.018, -.002), (.030, .012), (.041, .034), (.038, .056), (.024, .078), (.006, .094)], (0, 0, 0), n=12)
export('entrances.glb', reach=.16, dark=.5, apart=True, compress=True)
