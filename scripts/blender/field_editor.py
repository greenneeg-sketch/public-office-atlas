"""취재차량 안의 편집석과 영상편집기자의 소품(field-editor.glb). 옆문이 처음 열릴 때 받는다.

실행: Blender --background --python scripts/blender/field_editor.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/field-editor.glb assets/models/field-editor.glb
cabin은 차 기준 좌표(vehicles.py와 같다), neckset은 사람 기준 좌표(press.py와 같다)다. 화면 그림은 src/field-editor.js가 붙인다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, export, lathe, slab, tube

begin({'cabin': (0, 0, 0), 'neckset': (0, 0, 0), 'card': (0, 0, 0)},
      {'matte': (.85, 0, 0), 'gloss': (.3, 0, 0), 'steel': (.4, .6, 0), 'lamp': (.5, 0, 1.0)})
C, DARK, RUB, MET, WALL, TOP = 'cabin', '#2b343a', '#1b2124', '#a9b3b8', '#c3cacc', '#b98a56'
# ---- 벽과 바닥: 흡음판을 댄 안벽, 고무 바닥
block(C, 'matte', '#474f54', (.664, .010, .80), (0, .194, -.37), bevel=0, grid=.08)
block(C, 'matte', WALL, (.004, .66, .79), (.331, .632, -.37), bevel=0, grid=.07)
block(C, 'matte', WALL, (.66, .004, .78), (0, .960, -.365), bevel=0, grid=.07)
block(C, 'matte', '#5e6b72', (.66, .75, .006), (0, .575, -.765), bevel=0, grid=.07)
block(C, 'matte', '#5e6b72', (.66, .75, .006), (0, .575, .024), bevel=0, grid=.07)
for i in range(9):
    block(C, 'matte', '#6d7b82', (.052, .30, .010), (-.276 + i * .069, .745, .017), bevel=.004)
for i in range(4):
    block(C, 'matte', '#6d7b82', (.052, .30, .010), (.276 - i * .069, .745, -.757), bevel=.004)
for z in (-.62, -.40, -.18):
    block(C, 'lamp', '#fff1cf', (.30, .006, .040), (.02, .955, z), bevel=0)
# ---- 책상: 자작나무 상판, 앞쪽을 둥글게. 다리와 선반
slab(C, 'matte', TOP, [(-.325, -.755), (.325, -.755), (.325, -.335), (.09, -.335), (.02, -.300), (-.30, -.300), (-.325, -.325)], .444, .458, 'y', bevel=.003)
slab(C, 'matte', '#e6d3b2', [(-.3255, -.754), (.3255, -.754), (.3255, -.334), (.09, -.334), (.02, -.299), (-.30, -.299), (-.3255, -.324)], .4465, .4500, 'y', bevel=0)
for x in (-.29, .29):
    block(C, 'steel', '#59646a', (.018, .25, .018), (x, .32, -.70), bevel=.003)
block(C, 'matte', DARK, (.24, .17, .26), (.19, .285, -.60), bevel=.008)                            # 책상 밑의 배터리와 전원 장치
for i in range(4):
    block(C, 'gloss', ('#69c46f', '#69c46f', '#e0a040', '#69c46f')[i], (.012, .008, .003), (.12 + i * .03, .34, -.469), bevel=0)
# ---- 벽에 단 큰 화면(시간줄), 뒤쪽의 결과 화면, 노트북
block(C, 'gloss', RUB, (.012, .272, .464), (.3235, .690, -.485), bevel=.004)
block(C, 'steel', '#59646a', (.012, .06, .10), (.329, .690, -.485), bevel=0)


def turned(at, yaw, tilt=0):
    k, s, c, d = math.cos(yaw), math.sin(yaw), math.cos(tilt), math.sin(tilt)
    def put(x, y, z):
        y, z = y * c - z * d, y * d + z * c
        return (at[0] + x * k + z * s, at[1] + y, at[2] - x * s + z * k)
    return put


def panel(look, color, at, yaw, w, h, d, tilt=0, off=(0, 0, 0)):
    put = turned(at, yaw, tilt)
    from figure import CUBE, hard
    hard(C, look, color, [put(off[0] + a * w / 2, off[1] + b * h / 2, off[2] + c * d / 2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], CUBE, bevel=min(w, h, d) * .3)


SCREEN = (.075, .640, -.680)
panel('gloss', RUB, SCREEN, -.62, .262, .156, .012, off=(0, 0, -.007))
panel('steel', '#59646a', SCREEN, -.62, .022, .12, .012, off=(0, -.115, -.018))
panel('steel', '#59646a', SCREEN, -.62, .12, .006, .07, off=(0, -.179, -.012))
LAP = (-.16, .4600, -.352)                                                                    # 자판의 가운데
block(C, 'steel', '#8d979c', (.172, .007, .112), LAP, bevel=.002)
block(C, 'matte', '#22282c', (.150, .0015, .050), (LAP[0], .4640, LAP[2] - .018), bevel=0)
for r in range(4):
    for c in range(11):
        block(C, 'matte', '#39424a', (.0108, .0014, .0098), (LAP[0] - .067 + c * .0134, .4653, LAP[2] - .037 + r * .0125), bevel=0)
block(C, 'gloss', '#7d878c', (.052, .0010, .030), (LAP[0], .4640, LAP[2] + .032), bevel=0)
panel('steel', '#8d979c', (LAP[0], .4635, LAP[2] - .058), 0, .172, .112, .005, tilt=-.30, off=(0, .057, -.003))
panel('gloss', RUB, (LAP[0], .4635, LAP[2] - .058), 0, .164, .102, .001, tilt=-.30, off=(0, .057, -.0002))
# ---- 색보정 조작반, 외장 저장장치, 카드 읽는 기계, 카드 지갑, 커피
block(C, 'matte', DARK, (.150, .016, .085), (.075, .466, -.420), bevel=.004)
for i in range(3):
    lathe(C, 'gloss', RUB, [(.017, 0), (.017, .004), (.013, .006), (.0005, .006)], (.030 + i * .045, .474, -.420), n=20)
    ball(C, 'gloss', ('#b8422f', '#4a9e5c', '#3f74c0')[i], (.030 + i * .045, .479, -.420), (.0095, .0080, .0095), 7, 14)
for i in range(9):
    lathe(C, 'gloss', MET, [(.0036, 0), (.0032, .007), (.0005, .007)], (.010 + i * .016, .474, -.392), n=10)
for i, c in enumerate(('#e0a040', '#3f74c0', '#59646a')):
    block(C, 'gloss', c, (.050, .014, .078), (-.262, .4655 + i * .0150, -.650), bevel=.003)
    block(C, 'lamp', '#9fe7b4', (.005, .003, .002), (-.246, .4655 + i * .0150, -.610), bevel=0)
tube(C, 'matte', RUB, curve([(-.262, .466, -.611), (-.262, .461, -.560), (-.225, .461, -.500), (-.225, .461, -.400), (-.244, .462, -.360)], 6), .0025, 6)
block(C, 'matte', DARK, (.046, .026, .056), (-.285, .471, -.480), bevel=.004)
block(C, 'gloss', '#0c1012', (.030, .005, .002), (-.285, .474, -.4515), bevel=0)
block(C, 'lamp', '#6fb6ff', (.006, .003, .002), (-.270, .480, -.4515), bevel=0)
block(C, 'matte', '#7a3b2d', (.052, .010, .070), (.195, .463, -.420), bevel=.003)
for i in range(3):
    block(C, 'gloss', '#d8dcdd', (.012, .003, .018), (.181 + i * .015, .469, -.420), bevel=0)
lathe(C, 'gloss', '#f1efe8', [(.014, 0), (.019, .046), (.0175, .046), (.013, .003), (.0005, .003)], (.262, .458, -.440), n=20)
lathe(C, 'matte', '#7a4a2a', [(.0168, .012), (.0180, .030)], (.262, .458, -.440), n=20)
# ---- 접이식 의자: X자 다리에 천을 걸었다
X, Z = -.16, -.17
for s in (-1, 1):
    for a, b in ((-.075, .070), (.075, -.070)):
        tube(C, 'steel', MET, [(X + s * .080, .202, Z + a), (X + s * .080, .335, Z + b)], .0050, 8)
for z in (-.070, .070):
    tube(C, 'steel', MET, [(X - .084, .335, Z + z), (X + .084, .335, Z + z)], .0050, 8)
for z in (-.075, .075):
    tube(C, 'steel', MET, [(X - .084, .203, Z + z), (X + .084, .203, Z + z)], .0045, 8)

block(C, 'matte', '#2f5b86', (.156, .008, .148), (X, .338, Z), bevel=.003)
# ---- 벽걸이: 둘둘 만 전선, 방송용 조끼 자리의 고리
for k, c in enumerate(('#c23b2d', '#20282d')):
    tube(C, 'matte', c, [(.318, .60 + .040 * math.sin(a), -.09 - k * .010 + .040 * math.cos(a)) for a in np.linspace(0, math.tau * 2.97, 60)], .0040, 6)

# ---- 목에 건 헤드폰: 목 뒤로 띠가 지나고 귀덮개가 쇄골 위에 놓인다
N = 'neckset'
arc = [(.070 * math.sin(a), .728 - .012 * math.cos(a), -.012 - .076 * math.cos(a)) for a in np.linspace(-1.95, 1.95, 21)]
tube(N, 'matte', RUB, arc, .0075, 8, flat=1)
tube(N, 'steel', MET, [(x * 1.04, y + .003, z * 1.03) for x, y, z in arc[3:-3]], .0032, 6)
for s in (-1, 1):
    at = (s * .060, .706, .046)
    lathe(N, 'matte', RUB, [(.0005, -.013), (.024, -.013), (.0285, -.008), (.0285, .002), (.022, .006), (.0005, .006)], at, 'y', 22, rot=(1.05, 0, -s * .45))
    lathe(N, 'gloss', '#d9a441', [(.0005, .0058), (.0165, .0058), (.0165, .0085), (.0130, .0098), (.0005, .0098)], at, 'y', 20, rot=(1.05, 0, -s * .45))
tube(N, 'matte', RUB, curve([(.066, .690, .060), (.060, .640, .088), (.050, .580, .092), (.056, .500, .088)], 6), .0024, 6)

# ---- 메모리카드: 멀리서도 보이도록 실제보다 크게 만들었다
K = 'card'
slab(K, 'gloss', '#20282d', [(-.018, -.024), (.018, -.024), (.018, .016), (.010, .024), (-.018, .024)], -.0028, .0028, 'z', bevel=.0008)
for s in (-1, 1):
    block(K, 'gloss', '#ef8a24', (.030, .022, .0006), (0, -.007, s * .0030), bevel=0)
    block(K, 'gloss', '#fff6e4', (.022, .005, .0004), (0, -.002, s * .0034), bevel=0)
for i in range(5):
    block(K, 'gloss', '#d8b45a', (.0036, .009, .0006), (-.0135 + i * .0050, .0155, -.0030), bevel=0)
export('field-editor.glb', reach=.22, dark=.5, apart=True)
