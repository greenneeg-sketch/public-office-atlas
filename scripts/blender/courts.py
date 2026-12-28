"""대법원과 헌법재판소. assets/models/supreme.glb, constitutional.glb를 만든다.

실행: Blender --background --python scripts/blender/courts.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high <파일> <같은 파일>
사진에서 확인한 모습
- 대법원: 요철이 있는 두 갈래 꼭대기, 앞으로 나온 가운데 몸체, 앞마당을 감싸며 벌어지는 동·서관, 연녹색 지붕.
- 헌법재판소: 막힌 양끝 벽, 굵은 세로 기둥, 무궁화 장식이 든 띠, 거친 돌 기단, 옥상 정원과 돔, 거친 화강석 정문 기둥과 낮은 담장.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Block, Wall, begin, box, column, export, lathe, shrub

GATE_Z, GATE_HALF = 2.62, 1.22                     # 헌법재판소 정문. index.html의 이름판과 같다
PANES = {'pane%d' % i: ('#34444e', .2) for i in range(3)}


def supreme():
    begin({'body': ('#d9d6cd', .9), 'pier': ('#e4e1d8', .88), 'stone': ('#d2cec3', .9), 'trim': ('#ece8dd', .85),
           'roof': ('#a9c4b2', .85), **PANES})
    G = .16
    # 본관
    tower = Block('body', 2.94, G, 4.50, 1.90, 0, -.68)
    tower.front.grid(2.94, 3.86, 4.44, 18, 2, .075, .10)
    for s in (-1, 1):                                        # 가운데 몸체 양옆으로 보이는 뒷벽
        tower.front.grid(.33, 1.50, 3.86, 2, 8, .075, .10, u=s * 1.305)
    tower.back.grid(2.94, .60, 4.44, 18, 12, .075, .10)
    for wall in (tower.left, tower.right):
        wall.grid(1.90, .60, 4.44, 11, 12, .075, .10)
    heart = Block('body', 2.28, G, 3.94, .30, 0, .39)
    heart.front.grid(2.28, .98, 3.90, 14, 9, .075, .10)
    for wall in (heart.left, heart.right):
        wall.block('pier', .30, 2.92, .02, 0, 2.44, .01)
    box('trim', 2.38, .07, .42, 0, 3.965, .36)
    # 두 갈래 꼭대기: 세로 홈과 톱니 모양 흉벽
    box('trim', 3.02, .08, 1.98, 0, 4.53, -.68)
    for s in (-1, 1):
        crown = Block('body', 1.20, 4.57, 5.20, 1.66, s * .78, -.68)
        for wall, w in crown.walls:
            n = 7 if w < 1.5 else 9
            wall.grid(w, 4.60, 5.20, n, 1, .075, .07, .05)
            for i in range(n + 1):
                wall.block('trim', .085, .17, .11, -w / 2 + .0375 + (w - .075) / n * i, 5.27, .0)
        box('stone', 1.22, .06, 1.68, s * .78, 5.21, -.68)
        box('stone', .70, .20, .95, s * .78, 5.33, -.75)
        Block('body', .16, 4.57, 4.98, 1.40, s * 1.41, -.68)          # 낮은 어깨
        box('trim', .20, .05, 1.44, s * 1.41, 5.0, -.68)
    box('body', .36, .42, 1.40, 0, 4.78, -.68)
    # 낮은 앞 건물
    low = Block('body', 5.30, G, 1.46, .95, 0, .06)
    for s in (-1, 1):
        low.front.grid(1.42, .60, 1.40, 9, 3, .07, .09, u=s * 1.86)
    low.back.grid(5.30, .60, 1.40, 30, 3, .07, .09)
    box('trim', 5.36, .06, 1.01, 0, 1.48, .06)
    for s in (-1, 1):
        box('roof', 1.45, .02, .80, s * 1.88, 1.515, .06)
    # 앞으로 벌어지는 동관·서관
    for s in (-1, 1):
        wing = Block('body', .98, G, 1.86, 2.62, s * 2.78, .80, s * .15)
        for wall, w in wing.walls:
            wall.grid(w, .50, 1.78, 5 if w < 1 else 14, 4, .075, .10)
            wall.block('stone', w + .04, .22, .05, 0, G + .11, .03)
        wing.mid.block('trim', 1.08, .07, 2.72, 0, 1.885, 0)
        wing.mid.block('roof', .92, .03, 2.56, 0, 1.92, 0)
        wing.mid.block('trim', .30, .12, .60, 0, 1.97, -.4)
    # 현관
    box('trim', 1.60, .10, .52, 0, 1.18, .76)
    box('stone', 1.52, .22, .44, 0, 1.02, .74)
    for x in (-.70, .70):
        box('trim', .15, .78, .40, x, .55, .76)
    box('trim', 1.44, .105, .24, 0, .2125, .79)
    print(export('supreme.glb', no_shade=('body', 'pier', 'roof')))


def constitutional():
    begin({'body': ('#d3d5d2', .92), 'pier': ('#e0e2df', .9), 'stone': ('#c3c6c2', .95), 'trim': ('#e6e8e4', .88),
           'dome': ('#9db8ab', .6), 'leaf': ('#48703f', .95), 'leaf-light': ('#6b9355', .95), 'bronze': ('#b9b2a2', .7), 'annex': ('#cdb6a2', .9),
           'dark': ('#30383c', .6), **PANES})
    G, X = .16, .19
    main = Block('body', 5.70, G, 2.36, 2.10, X, -.49)
    # 거친 돌 기단: 층마다 어긋난 큰 돌
    for wall, w in main.walls:
        for r in range(2):
            n = round(w / .40)
            for i in range(n):
                wall.block('stone', w / n - .014, .135, .075 + .012 * ((i * 5 + r * 3) % 3), -w / 2 + w / n * (i + .5), G + .075 + r * .15, .03)
        wall.block('trim', w + .10, .035, .11, 0, .475, .04)
    # 굵은 기둥 사이로 물러난 세 층의 창
    BAYS, SPAN, LOW, TOP = 15, 5.02, .50, 1.82
    step = SPAN / BAYS
    for wall in (main.front, main.back):
        for i in range(BAYS):
            u = (i - (BAYS - 1) / 2) * step
            for r in range(3):
                y = LOW + .22 + r * .44
                for k in (-1, 1):
                    wall.pane(step * .275, .34, u + k * step * .150, y, .012)
                wall.block('dark', step * .62, .075, .03, u, y + .21, .014)
            wall.block('dark', .012, TOP - LOW, .04, u, (LOW + TOP) / 2, .02)
        for i in range(BAYS + 1):
            u = (i - BAYS / 2) * step
            wall.block('pier', step * .40, TOP - LOW, .15, u, (LOW + TOP) / 2, .075)
        for s in (-1, 1):                                         # 막힌 양끝
            wall.block('pier', .36, 2.36 - .49, .17, s * 2.68, 1.425, .075)
        # 무궁화 장식과 작은 창이 번갈아 드는 띠
        wall.block('trim', 5.02, .07, .19, 0, 1.85, .085)
        n = 9
        cell = SPAN / n
        for i in range(n):
            u = (i - (n - 1) / 2) * cell
            wall.block('pier', cell * .30, .21, .13, u, 1.99, .065)
            for k in range(5):
                a = k / 5 * math.tau + math.pi / 2
                pu, pv = u + .042 * math.cos(a), 1.99 + .042 * math.sin(a)
                wall.prism('bronze', [(pu + .032 * math.cos(q / 7 * math.tau), pv + .032 * math.sin(q / 7 * math.tau)) for q in range(7)], .125, .150)
            wall.prism('trim', [(u + .022 * math.cos(q / 7 * math.tau), 1.99 + .022 * math.sin(q / 7 * math.tau)) for q in range(7)], .14, .160)
            if i < n - 1:
                for k in (-1, 1):
                    wall.pane(cell * .30, .16, u + cell * (.5 + k * .165), 1.99, .012)
                wall.block('pier', cell * .035, .21, .10, u + cell / 2, 1.99, .05)
        wall.block('trim', 5.02, .06, .19, 0, 2.12, .085)
    for wall in (main.left, main.right):
        wall.grid(1.5, LOW, TOP, 5, 3, .13, .09, .08)
        for s in (-1, 1):
            wall.block('pier', .30, 1.87, .09, s * .90, 1.425, .045)
        wall.block('trim', 2.1, .07, .10, 0, 1.85, .05)
    # 세 줄 코니스와 난간
    for y, grow, h in ((2.20, .36, .05), (2.28, .42, .07), (2.37, .48, .05)):
        box('trim', 5.62 + grow, h, 2.02 + grow, X, y, -.49)
    for z in (-1.62, .64):
        box('trim', 5.92, .035, .05, X, 2.53, z)
        for i in range(37):
            box('pier', .045, .12, .035, X + (i - 18) * .162, 2.455, z)
    for x in (X - 2.96, X + 2.96):
        box('trim', .05, .035, 2.30, x, 2.53, -.49)
        for i in range(14):
            box('pier', .035, .12, .045, x, 2.455, -.49 + (i - 6.5) * .166)
    # 옥상 정원, 돔
    for i, x in enumerate((-2.42, -2.08, -1.75, -1.30, -.98, -.66, .92, 1.27, 1.62, 1.96, 2.38, 2.72)):
        shrub('leaf', .10 + .035 * (i * 5 % 3), X - .05 + x * .97, 2.47, .36 - .12 * (i % 2))
        shrub('leaf', .09 + .03 * (i * 7 % 3), X - .05 + x * .97, 2.45, -1.30 + .1 * (i % 2))
    box('trim', 2.15, .17, 1.22, X, 2.47, -.62)
    box('stone', 2.25, .035, 1.32, X, 2.565, -.62)
    lathe('trim', [(.66, 2.57), (.66, 2.62), (.60, 2.63), (.60, 2.70), (.64, 2.71)], X, -.62, 32, False)
    lathe('dome', [(.62 * math.cos(t * math.pi / 16), 2.71 + .34 * math.sin(t * math.pi / 16)) for t in range(8)] + [(.03, 3.05)], X, -.62, 32)
    for i in range(16):
        a = i / 16 * math.tau
        w = Wall(X, 0, -.62, a - math.pi / 2)                     # u가 돔 바깥쪽을 향한다
        arc = lambda r, t: (r * math.cos(t * math.pi / 16), 2.71 + (r - .28) * math.sin(t * math.pi / 16))
        for t in range(7):
            w.prism('dome', [arc(.60, t), arc(.632, t), arc(.632, t + 1), arc(.60, t + 1)], -.007, .007)
    # 현관: 넓은 차양과 받침 기둥
    box('dark', 2.16, .05, .74, X, .775, 1.00)
    box('trim', 2.26, .06, .84, X, .83, 1.00)
    for x in (-.62, -.07, .45, 1.00):
        box('pier', .13, .56, .16, x, .44, .74)
    for s in (-1, 1):                                             # 현관 양옆 돌받침
        for r in range(3):
            box('stone', .30 - r * .02, .125, .34 - r * .02, X + s * 1.27, .222 + r * .13, 1.22)
    box('trim', 1.9, .094, .38, X, .207, 1.01)
    # 별관: 기둥이 늘어선 낮은 건물
    wing = Block('annex', 1.06, G, 1.24, 1.82, -2.47, 1.30)
    for wall, w in wing.walls:
        wall.grid(w, .30, 1.14, 4 if w < 1.2 else 7, 2, .085, .06, .06, name='annex')
    box('trim', 1.20, .09, 1.96, -2.47, 1.275, 1.30)
    # 정문: 거친 돌을 쌓은 기둥 둘과 낮은 담장. 이름판은 index.html이 붙인다
    Z = GATE_Z
    for s in (-1, 1):
        x = X + s * GATE_HALF
        for r in range(6):
            grow = .012 * ((r * 5 + s) % 3)
            box('stone', .34 + grow, .142, .34 + grow, x, .06 + .15 * r + .071, Z)
            box('dark', .325, .010, .325, x, .06 + .15 * r + .146, Z)
        box('trim', .42, .05, .42, x, .985, Z)
        box('stone', .32, .035, .32, x, 1.027, Z)
        end = -1.90 if s < 0 else 3.02
        a, b = sorted((x + s * .17, end))
        n = max(2, round((b - a) / .34))
        for r in range(2):
            for i in range(n):
                box('stone', (b - a) / n - .012, .118, .15 + .010 * ((i * 3 + r) % 3), a + (b - a) * (i + .5) / n, .06 + .125 * r + .06, Z)
        box('trim', b - a, .04, .21, (a + b) / 2, .33, Z)
    print(export('constitutional.glb', smooth_shade=('leaf', 'leaf-light'), no_shade=('body', 'pier', 'annex', 'dome')))


supreme()
constitutional()
