"""앞 잔디밭의 대형 전광판. 화면(5.76×3.24)은 지도 코드가 z=.20에 붙인다.

실행: Blender --background --python scripts/blender/billboard.py
원점은 바닥 가운데, 앞은 +z. glow 조각은 밤에 켜지는 재질로 바뀐다.
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import begin, block, export, lathe, slab, tube

begin({'billboard': (0, 0, 0)}, {'metal': (.55, .1, 0), 'stone': (.9, 0, 0), 'glow': (.5, 0, 1)})
B, DARK, BLACK, STEEL, PALE = 'billboard', '#5b6a75', '#20282e', '#8794a0', '#b3bec5'
W, H, Y = 5.76, 3.24, 2.93


def part(size, at, color=STEEL, look='metal', bevel=.008, **kw):
    block(B, look, color, size, at, bevel=bevel, **kw)


# 기초와 기둥
for s in (-1, 1):
    x = s * 1.85
    part((1.15, .14, 1.15), (x, .05, -.08), '#b9b5aa', 'stone', .02)
    part((.78, .12, .78), (x, .17, -.08), '#c9c5ba', 'stone', .02)
    part((.56, .035, .56), (x, .245, -.08), STEEL)
    for a in (-1, 1):
        for b in (-1, 1):
            lathe(B, 'metal', PALE, [(.028, .26), (.028, .30), (.001, .305)], (x + a * .22, 0, -.08 + b * .22), n=6)
            block(B, 'metal', STEEL, (.03, .20, .09), (x + a * .0, .36, -.08 + b * .19), bevel=.004) if a > 0 else None
    part((.30, 4.10, .30), (x, 2.28, -.14), DARK, bevel=.02)
    for y in (.62, .98):
        part((.33, .035, .33), (x, y, -.14), PALE)
part((3.42, .13, .16), (0, .70, -.14), DARK)
for s in (-1, 1):                                                     # 아래 엇대
    tube(B, 'metal', STEEL, [(s * 1.70, .32, -.14), (s * .12, .66, -.14)], .035, n=8)

# 함체: 앞은 테두리, 뒤는 모듈 판과 환기구
part((W + .38, H + .38, .24), (0, Y, .0), DARK, bevel=.025, grid=.6)
for y, h in ((Y + H / 2 + .095, .15), (Y - H / 2 - .095, .15)):
    part((W + .40, h, .16), (0, y, .165), BLACK, bevel=.012)
for s in (-1, 1):
    part((.15, H + .10, .16), (s * (W / 2 + .095), Y, .165), BLACK, bevel=.012)
    part((.035, H + .16, .03), (s * (W / 2 + .115), Y, .252), '#fff2cf', 'glow', .004)
part((W, H, .02), (0, Y, .15), BLACK, bevel=0)
for i in range(6):
    for j in range(4):
        x, y = -2.5 + i * 1.0, Y - 1.29 + j * .86
        part((.93, .80, .05), (x, y, -.140), '#74838e', bevel=.012)
        for k in range(4):
            part((.52, .022, .02), (x, y - .20 + k * .055, -.172), BLACK, bevel=0)
        part((.09, .03, .03), (x + .30, y + .24, -.178), PALE, bevel=.004)

# 뒤쪽 보강대와 점검 사다리
for y in (Y - 1.0, Y + 1.0):
    part((W + .1, .13, .13), (0, y, -.25), STEEL)
for s in (-1, 1):
    part((.035, 3.9, .035), (2.45 + s * .16, 2.75, -.40), PALE, bevel=.004)
for k in range(17):
    part((.30, .022, .022), (2.45, .95 + k * .225, -.40), PALE, bevel=0)

# 화면 아래 점검 발판과 난간
part((W + .30, .045, .44), (0, .97, .30), STEEL)
for k in range(24):
    part((.012, .012, .40), (-2.88 + k * .25, .998, .30), PALE, bevel=0)
for k in range(9):
    x = -2.94 + k * .735
    part((.022, .20, .022), (x, 1.09, .50), PALE, bevel=.003)
part((W + .16, .024, .024), (0, 1.19, .50), PALE, bevel=.004)
for s in (-1.85, 0, 1.85):
    slab(B, 'metal', DARK, [(.02, .95), (.48, .95), (.02, .74)], s - .025, s + .025, axis='x', bevel=.004)

# 꼭대기 덮개와 조명
part((W + .56, .10, .46), (0, Y + H / 2 + .235, .06), '#74838e', bevel=.025)
part((W + .30, .022, .03), (0, Y + H / 2 + .185, .255), '#fff2cf', 'glow', .003)
for k in range(4):
    x = -2.1 + k * 1.4
    tube(B, 'metal', STEEL, [(x, Y + H / 2 + .26, .10), (x, Y + H / 2 + .40, .22), (x, Y + H / 2 + .42, .52)], .020, n=6)
    part((.30, .06, .13), (x, Y + H / 2 + .41, .56), DARK, rot=(.5, 0, 0))
    part((.25, .02, .09), (x, Y + H / 2 + .378, .545), '#fff2cf', 'glow', .003, rot=(.5, 0, 0))
lathe(B, 'metal', PALE, [(.014, Y + H / 2 + .28), (.008, Y + H / 2 + .72), (.001, Y + H / 2 + .73)], (W / 2 - .1, 0, -.02), n=8)

export('billboard.glb', compress=True)
