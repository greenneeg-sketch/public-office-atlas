"""북한 내각 청사. assets/models/nkcabinet.glb를 만든다. 지도에서는 0.6배로 놓는다.

실행: Blender --background --python scripts/blender/nkcabinet.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high <파일> <같은 파일>
김일성광장 옆 청사 사진에서 확인한 모습: 밝은 양끝 벽, 회갈색 가운데 벽의 납작한 기둥 줄,
아치형 맨 위층 창, 굵은 어두운 처마와 받침돌, 옥상 난간. 국기·구호판은 지도 코드가 그린다.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Block, begin, box, column, export, sweep

begin({'body': ('#8f8b80', .95), 'end': ('#c3c6c3', .93), 'pier': ('#a8a294', .92), 'trim': ('#d0d2cd', .9),
       'stone': ('#a9aca9', .95), 'eave': ('#5a6063', .85), 'roof': ('#4b5154', .9), 'dark': ('#2d2a26', .7),
       'steel': ('#7d8488', .6), **{'pane%d' % i: ('#34444e', .2) for i in range(3)}})
FLOOR, TOP = .55, 3.02
# 기단: 두 단
box('stone', 7.6, .42, 3.4, 0, .21, .3)
box('trim', 7.66, .05, 3.46, 0, .44, .3)
box('stone', 7.36, .11, 3.16, 0, .50, .26)
for i in range(5):                                          # 기단에 붙은 넓은 계단
    h = .50 - i * .10
    box('trim', 2.4 + i * .12, h, .17, 0, h / 2, 2.08 + i * .16)
for s in (-1, 1):
    box('stone', .24, .56, .62, s * 1.46, .28, 2.24)
main = Block('body', 6.9, FLOOR, TOP, 2.5, 0, 0)
ROW = (TOP - FLOOR - .30) / 4


def window(wall, u, y, w, h, arch=False, n=.012, frame='trim'):
    wall.pane(w, h, u, y, n)
    wall.block(frame, w + .06, .03, .05, u, y - h / 2 - .012, n + .008)
    for s in (-1, 1):
        wall.block(frame, .022, h, .03, u + s * (w / 2 + .008), y, n + .006)
    wall.block(frame, .012, h, .012, u, y, n + .005)
    if arch:
        t = [(u + w / 2 * math.cos(k / 8 * math.pi), y + h / 2 + w / 2 * math.sin(k / 8 * math.pi)) for k in range(9)]
        wall.prism('dark', t, n - .01, n + .002)
        r0, r1 = w / 2, w / 2 + .024
        for k in range(8):
            a, b = k / 8 * math.pi, (k + 1) / 8 * math.pi
            wall.prism(frame, [(u + r * math.cos(q), y + h / 2 + r * math.sin(q)) for r, q in ((r0, a), (r1, a), (r1, b), (r0, b))], n - .01, n + .022)
    else:
        wall.block(frame, w + .05, .022, .035, u, y + h / 2 + .010, n + .008)


for wall in (main.front, main.back):
    for s in (-1, 1):                                       # 앞으로 조금 나온 밝은 양끝
        wall.block('end', 1.20, TOP - FLOOR, .16, s * 2.88, (TOP + FLOOR) / 2, .08)
        for c in (-1, 0, 1):
            for r in range(4):
                window(wall, s * 2.88 + c * .36, FLOOR + .30 + ROW * r, .17, .29, r == 3, .172)
        for k in (-1, 1):                                   # 모서리 돌
            for r in range(9):
                wall.block('trim', .10 if r % 2 else .07, .15, .02, s * 2.88 + k * .555, FLOOR + .19 + r * .265, .17)
    BAYS = 13
    step = 4.56 / BAYS
    for i in range(BAYS):
        u = (i - (BAYS - 1) / 2) * step
        for r in range(4):
            if wall is main.front and r == 0 and abs(i - 6) <= 1:
                continue
            window(wall, u, FLOOR + .30 + ROW * r, .155, .30, r == 3)
        for r in range(3):
            wall.block('pier', step * .52, .07, .03, u, FLOOR + .30 + ROW * (r + .5), .012)
    for i in range(BAYS + 1):                               # 납작한 기둥과 주두
        u = (i - BAYS / 2) * step
        wall.block('pier', .115, TOP - FLOOR - .12, .13, u, (TOP + FLOOR) / 2 - .02, .065)
        wall.block('trim', .165, .055, .17, u, TOP - .10, .085)
        wall.block('trim', .150, .10, .16, u, FLOOR + .05, .08)
for wall in (main.left, main.right):
    wall.block('end', 2.5, TOP - FLOOR, .05, 0, (TOP + FLOOR) / 2, .025)
    for c in range(6):
        for r in range(4):
            window(wall, (c - 2.5) * .38, FLOOR + .30 + ROW * r, .17, .29, r == 3, .062)
# 현관: 아치문 세 개와 발코니
for i in (-1, 0, 1):
    u = i * step
    main.front.block('dark', .20, .46, .02, u, FLOOR + .25, .012)
    main.front.prism('dark', [(u + .10 * math.cos(k / 8 * math.pi), FLOOR + .48 + .10 * math.sin(k / 8 * math.pi)) for k in range(9)], .002, .022)
main.front.block('trim', step * 3.5, .06, .34, 0, FLOOR + .66, .17)
for i in range(13):
    main.front.block('trim', .022, .10, .022, (i - 6) * step * 3.4 / 12, FLOOR + .74, .32)
main.front.block('trim', step * 3.5, .025, .05, 0, FLOOR + .80, .32)
for s in (-1, 1):
    column('trim', .05, .042, .62, s * step * 1.62, FLOOR, 1.25 + .28, 12)
# 굵은 처마: 띠, 받침돌, 넓은 판
box('trim', 7.10, .09, 2.86, 0, 3.03, 0)
box('stone', 7.16, .09, 2.92, 0, 3.12, 0)
for z in (-1.53, 1.53):
    for i in range(44):
        box('trim', .075, .085, .17, (i - 21.5) * .167, 3.185, z)
for x in (-3.65, 3.65):
    for i in range(17):
        box('trim', .17, .085, .075, x, 3.185, (i - 8) * .167)
box('eave', 7.62, .09, 3.38, 0, 3.27, 0)
box('eave', 7.78, .06, 3.54, 0, 3.345, 0)
box('roof', 7.3, .08, 3.06, 0, 3.41, 0)
# 옥상 난간과 구호판 받침대
for z in (-1.66, 1.66):
    box('trim', 7.5, .03, .05, 0, 3.57, z)
    for i in range(51):
        box('trim', .035, .19, .035, (i - 25) * .149, 3.47, z)
for x in (-3.74, 3.74):
    box('trim', .05, .03, 3.32, x, 3.57, 0)
    for i in range(23):
        box('trim', .035, .19, .035, x, 3.47, (i - 11) * .148)
for i in range(12):
    x = (i - 5.5) * .56
    box('steel', .035, 1.0, .035, x, 3.92, .46)
    sweep('steel', [(x, 3.45, -.10), (x + .0001, 4.20, .44)], .028, .028)
for y in (3.72, 4.28):
    box('steel', 6.5, .035, .035, 0, y, .45)
print(export('nkcabinet.glb', no_shade=('body', 'end', 'pier', 'roof', 'eave')))
