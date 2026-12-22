"""경찰청과 공소청. assets/models/police.glb, prosecution.glb를 만든다.

실행: Blender --background --python scripts/blender/offices.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high <파일> <같은 파일>
사진에서 확인한 모습
- 경찰청: 바닥에서 옥상 위까지 뻗은 은색 세로 핀, 둥근 네 모서리, 핀 사이로 비어 보이는 꼭대기 층, 철탑 두 개.
- 공소청: 밝은 화강석 몸체, 세로로 긴 어두운 유리 홈, 길쭉한 창, 위쪽이 둥근 높은 기둥이 받친 현관.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Block, begin, box, column, export, lathe, sweep

PANES = {'pane%d' % i: ('#34444e', .2) for i in range(3)}


def police():
    begin({'body': ('#2f3134', .7), 'pier': ('#c3c8cb', .42), 'band': ('#55524c', .7), 'trim': ('#a9b0b4', .5),
           'mast': ('#d6dadb', .5), 'red': ('#b5493d', .6), 'canopy': ('#4f9c90', .3), 'stone': ('#b9b8b0', .9), **PANES})
    G, TOP = .16, 4.18
    main = Block('body', 5.36, G, TOP, 1.90, 0, -.35)
    ROWS = 13
    dy = (TOP - .86) / ROWS
    for wall, w in main.walls:
        n = 20 if w > 3 else 7
        dx = w / n
        for r in range(ROWS):
            y = .86 + dy * r
            wall.block('band', w, dy * .34, .03, 0, y + dy * .17, .015)
            for c in range(n):
                wall.pane(dx * .74, dy * .62, -w / 2 + dx * (c + .5), y + dy * .67, .010)
        wall.block('trim', w, .05, .10, 0, .84, .05)
        for c in range(n):                                      # 1층의 높은 창
            wall.pane(dx * .74, .58, -w / 2 + dx * (c + .5), .50, .010)
        for c in range(1, n):                                   # 옥상 위까지 뻗는 핀
            wall.block('pier', dx * .27, 4.78 - G, .115, -w / 2 + dx * c, (4.78 + G) / 2, .0575)
    box('body', 4.9, .54, 1.45, 0, TOP + .27, -.35)             # 핀 뒤로 물러난 꼭대기 층
    box('trim', 5.56, .06, 2.10, 0, TOP + .02, -.35)
    for z in (-1.40, .70):
        box('trim', 5.42, .075, .10, 0, 4.79, z)
    for x in (-2.78, 2.78):
        box('trim', .10, .075, 2.0, x, 4.79, -.35)
    # 둥근 네 모서리: 판 이음매가 있는 원통
    for x in (-2.74, 2.74):
        for z in (-1.36, .66):
            rings = []
            for i in range(9):
                y = G + (4.86 - G) / 9 * i
                rings += [(.262, y), (.262, y + (4.86 - G) / 9 - .022), (.250, y + (4.86 - G) / 9 - .016), (.250, y + (4.86 - G) / 9 - .004)]
            lathe('pier', rings + [(.262, 4.86), (.02, 4.865)], x, z, 24, False)
    box('stone', 1.5, .34, .8, -.5, 4.70, -.45)
    # 옥상 철탑 두 개
    for x in (-1.9, 1.9):
        base, z0 = 4.72, -.45
        for lv in range(6):
            y0, y1 = base + lv * .20, base + (lv + 1) * .20
            r0, r1 = .105 - lv * .015, .105 - (lv + 1) * .015
            name = 'red' if lv % 2 else 'mast'
            for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                sweep(name, [(x + sx * r0, y0, z0 + sz * r0), (x + sx * r1 + .0001, y1, z0 + sz * r1)], .016, .016)
            for sz in (-1, 1):
                sweep(name, [(x - r0, y0, z0 + sz * r0), (x + r1, y1, z0 + sz * r1)], .009, .009)
            for sx in (-1, 1):
                box(name, .010, .010, 2 * r1, x + sx * r1, y1, z0)
                box(name, 2 * r1, .010, .010, x, y1, z0 + sx * r1)
        box('mast', .12, .02, .12, x, base + 1.20, z0)
        column('mast', .010, .006, .36, x, base + 1.20, z0, 6)
        for k, dz in ((-1, .06), (1, -.04)):
            column('mast', .055, .055, .035, x + k * .12, base + .74 + dz, z0 + .10, 12)
    # 녹색 유리 현관 차양
    for i in range(5):
        sweep('canopy', [(-1.16 + i * .58 - .275, .865, 1.02), (-1.16 + i * .58 + .275, .865, 1.02)], .86, .025)
    for i in range(6):
        box('trim', .03, .05, .90, -1.45 + i * .58, .865, 1.02)
    for z in (.60, 1.45):
        box('trim', 2.96, .06, .04, 0, .87, z)
    for x in (-1.40, 1.40):
        column('pier', .035, .035, .80, x, .06, 1.40, 10)
    box('stone', 2.5, .18, .54, 0, .09, 1.01)
    print(export('police.glb', no_shade=('body', 'pier', 'band', 'canopy')))


def prosecution():
    begin({'body': ('#dedad0', .92), 'pier': ('#e8e4da', .9), 'stone': ('#d3cec1', .92), 'trim': ('#efebe1', .88),
           'seam': ('#c4beb0', .95), 'dark': ('#22343a', .25), 'mullion': ('#6f8582', .5), **PANES})
    G, TOP = .16, 4.50
    main = Block('body', 5.60, G, TOP, 2.10, 0, -.45)
    # 앞뒤: 가운데 창 격자, 어두운 유리 홈, 막힌 끝 벽
    for wall in (main.front, main.back):
        wall.grid(3.90, 1.62, 4.42, 16, 11, .115, .12, .07)
        wall.block('pier', 3.90, 1.46, .07, 0, .89, .035)
        for s in (-1, 1):
            wall.block('dark', .30, TOP - G, .012, s * 2.10, (TOP + G) / 2, .006)
            for k in (-1, 0, 1):
                wall.block('mullion', .012, TOP - G, .02, s * 2.10 + k * .10, (TOP + G) / 2, .015)
            for r in range(15):
                wall.block('mullion', .30, .014, .02, s * 2.10, G + .15 + r * .29, .015)
            end = .55
            u = s * (2.25 + end / 2)
            wall.block('pier', end, TOP - G + .06, .13, u, (TOP + G) / 2 + .03, .065)
            for r in range(6):                                  # 끝 벽의 짝 지은 가는 창
                for k in (-1, 1):
                    wall.pane(.05, .26, u + k * .055, 1.55 + r * .50, .134)
            for r in range(1, 15):
                wall.block('seam', end + .004, .007, .134, u, G + r * .295, .066)
    for wall in (main.left, main.right):
        wall.grid(1.50, 1.62, 4.42, 6, 11, .115, .12, .07)
        for s in (-1, 1):
            wall.block('pier', .42, TOP - G + .06, .07, s * .96, (TOP + G) / 2 + .03, .035)
            for r in range(1, 15):
                wall.block('seam', .424, .007, .074, s * .96, G + r * .295, .036)
        wall.grid(1.50, .40, 1.50, 6, 2, .13, .12, .07)
    box('trim', 5.80, .07, 2.30, 0, 4.545, -.45)
    box('stone', 5.66, .10, 2.16, 0, 4.61, -.45)
    # 옥상 설비동
    top = Block('body', 2.4, 4.6, 4.98, 1.2, -.3, -.65)
    for wall, w in top.walls:
        wall.grid(w, 4.68, 4.92, round(w / .16), 1, .05, .04, .03)
    box('trim', 2.5, .05, 1.3, -.3, 5.0, -.65)
    # 현관: 네모 기둥 위에 둥근 기둥, 길쭉한 창이 든 상부
    porch = Block('body', 3.90, 1.16, 1.72, .50, 0, .86)
    porch.front.grid(3.90, 1.22, 1.66, 13, 1, .15, .06, .05)
    for wall in (porch.left, porch.right):
        wall.grid(.50, 1.22, 1.66, 2, 1, .10, .06, .03)
    box('trim', 4.04, .06, .62, 0, 1.74, .87)
    box('stone', 3.96, .05, .58, 0, 1.15, .87)
    for i in range(6):
        x = -1.65 + i * .66
        box('trim', .19, .72, .19, x, .52, 1.00)
        box('stone', .22, .03, .22, x, .89, 1.00)
        column('trim', .072, .072, .24, x, .90, 1.00, 16)
    box('trim', 3.16, .18, .45, 0, .09, .93)
    for s in (-1, 1):                                           # 현관 양옆 청동 유리벽
        main.front.block('dark', .28, .90, .02, s * 1.78, .66, .075)
    # 뒤쪽 낮은 별관
    wing = Block('body', 2.1, G, 1.36, 1.6, 2.15, -1.85)
    for wall, w in wing.walls:
        wall.grid(w, .30, 1.32, round(w / .22), 4, .085, .10, .05)
    box('trim', 2.28, .07, 1.78, 2.15, 1.40, -1.85)
    print(export('prosecution.glb', no_shade=('body', 'pier', 'seam', 'mullion')))


police()
prosecution()
