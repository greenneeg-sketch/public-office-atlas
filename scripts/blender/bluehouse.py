"""청와대 본관 모델. Blender 5.x에서 실행해 assets/models/bluehouse.glb를 만든다.

실행: Blender --background --python scripts/blender/bluehouse.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/bluehouse.glb assets/models/bluehouse.glb
좌표는 index.html의 blueHouse()와 같다(x 오른쪽, y 위, z 정면).
비율은 본관 정면 사진에서 쟀다: 처마폭 5.1을 기준으로 용마루 3.65, 몸체 4.26,
2층 창 9칸, 박공이 정면을 향한 좌우 별채. 현관 바닥 .44와 보 밑 1.58은
기존 문·브리핑 동선과 맞물리므로 바꾸지 않는다.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import begin, box, brackets, column, export, panel, roof

begin({  # 선형값이 아닌 화면색(sRGB)
    'tile': ('#1f5a70', .5), 'ridge': ('#f1f0ea', .8), 'cap': ('#17414f', .55),
    'stone': ('#e6e0d1', .88), 'trim': ('#f2ede0', .85), 'bracket': ('#c9c8bd', .9),
    'gable': ('#c98f78', .9), 'emblem': ('#ead9c4', .8), 'dark': ('#2b2722', .8),
    'glass0': ('#33566b', .2), 'glass1': ('#33566b', .2), 'glass2': ('#33566b', .2),
    'frieze': ('#2e7d5b', .86),
})


def bays(w, d, x, z, y0, y1, nx, nz, r, stone='stone'):
    """기둥 사이에 창을 넣은 한 층."""
    h, cy = y1 - y0, (y0 + y1) / 2
    box(stone, w, h, d, x, cy, z)
    for s, face in ((1, 'front'), (-1, 'back')):
        zz, bay = z + s * d / 2, w / nx
        for i in range(nx + 1):
            box('trim', r * 2, h, .07, x - w / 2 + bay * i, cy, zz + s * .02)
        for i in range(nx):
            panel('glass%d' % ((i * 7 + 1) % 3), bay - r * 2.7, h * .80, x - w / 2 + bay * (i + .5), cy, zz + s * .008, face)
    for s, face in ((1, 'right'), (-1, 'left')):
        xx, bay = x + s * w / 2, d / nz
        for i in range(nz + 1):
            box('trim', .07, h, r * 2, xx + s * .02, cy, z - d / 2 + bay * i)
        for i in range(nz):
            panel('glass%d' % ((i * 5 + 2) % 3), bay - r * 2.7, h * .80, xx + s * .008, cy, z - d / 2 + bay * (i + .5), face)


def rail(x0, x1, y, z):
    n = max(2, round(abs(x1 - x0) / .1))
    for i in range(n + 1):
        box('trim', .022, .085, .022, x0 + (x1 - x0) * i / n, y + .042, z)
    box('trim', abs(x1 - x0) + .03, .022, .036, (x0 + x1) / 2, y + .092, z)


# 기단과 1층: 가운데는 문 뒤 공간을 비운다
box('stone', 7.9, .26, 3.6, 0, .13, -.2)
box('trim', 7.98, .045, 3.68, 0, .245, -.2)
MW, MD, MZ = 4.26, 2.1, -.45
box('stone', 4.2, 1.32, 1.85, 0, .92, -.56)
for s in (-1, 1):
    box('stone', 1.69, 1.32, .34, s * 1.255, .92, .53)
    for i in range(3):
        panel('glass%d' % i, .40, .92, s * (.72 + .52 * i), .84, .705)
    for i in range(4):          # 발코니를 받치는 굵은 기둥
        box('trim', .15, 1.30, .15, s * (1.17 + .31 * i), .91, 1.0)
for i in range(9):              # 1층 뒷면
    panel('glass%d' % (i % 3), .30, .86, -1.86 + .465 * i, .84, -1.493, 'back')
for i in range(10):
    box('trim', .09, 1.30, .07, -2.0925 + .465 * i, .91, -1.51)
box('stone', .82, .06, .34, 0, 1.585, .53)
box('dark', .81, 1.12, .03, 0, .99, .40)
for s in (-1, 1):
    box('trim', .055, 1.10, .085, s * .41, .99, .77)
box('trim', .875, .055, .085, 0, 1.54, .77)
box('stone', 4.46, .10, 2.66, 0, 1.61, -.25)     # 발코니 바닥
for s in (-1, 1):
    rail(s * 1.14, s * 2.2, 1.66, 1.05)

# 2층 아홉 칸, 단청 띠, 공포, 큰 지붕
bays(MW, MD, 0, MZ, 1.66, 2.24, 9, 4, .043)
box('trim', MW + .10, .10, MD + .10, 0, 2.275, MZ)
for s, face, side in ((1, 'front', 'right'), (-1, 'back', 'left')):
    panel('frieze', MW + .08, .085, 0, 2.275, MZ + s * (MD / 2 + .056), face)
    panel('frieze', MD + .08, .085, s * (MW / 2 + .056), 2.275, MZ, side)
box('stone', MW, .22, MD, 0, 2.38, MZ)
brackets(MW, MD, 0, 2.31, MZ, .19, .142)
roof(5.1, 3.2, .92, .55, 0, 2.50, MZ, (MW, MD, 2.49), .15, 1)

# 좌우 별채: 삼각 박공이 정면을 본다
for s in (-1, 1):
    x = s * 3.17
    bays(1.26, 1.80, x, -.1, .26, 1.13, 3, 4, .036)
    box('trim', 1.38, .08, 1.92, x, 1.12, -.1)
    panel('frieze', 1.36, .068, x, 1.12, -.1 + .96 + .006)
    panel('frieze', 1.90, .068, x + s * .696, 1.12, -.1, 'right' if s > 0 else 'left')
    box('stone', 1.26, .20, 1.80, x, 1.23, -.1)
    brackets(1.26, 1.80, x, 1.17, -.1, .15, .14)
    roof(2.34, 1.76, .70, .60, x, 1.36, -.1, (1.80, 1.26, 1.33), .10, .74, turn=True, emblem=True)
    box('stone', .62, .09, 1.25, s * 2.36, 1.10, -.45)     # 연결 회랑
    box('dark', .50, .80, .95, s * 2.36, .66, -.55)
    for z in (.10, -.95):
        box('trim', .10, .80, .10, s * 2.36, .66, z)

# 현관 포치
box('trim', 1.9, .18, 1.15, 0, .35, 1.05)
for i in range(4):
    x = 1.45 * (i / 3 - .5)
    column('trim', .078, .068, 1.152, x, .44, 1.5)
    box('trim', .19, .05, .19, x, .465, 1.5)
    box('trim', .215, .048, .21, x, 1.559, 1.5)
box('trim', 1.96, .13, 1.18, 0, 1.645, 1.05)
panel('frieze', 1.9, .10, 0, 1.645, 1.648)
roof(2.36, 1.62, .33, .5, 0, 1.755, 1.05, (1.90, 1.14, 1.71), .07, .62, rows=5)

print(export('bluehouse.glb', smooth_shade=('tile',)))
