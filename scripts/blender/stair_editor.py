"""국회 계단에서 노트북으로 마감하는 영상편집기자의 소품(stair-editor.glb).

실행: Blender --background --factory-startup --python scripts/blender/stair_editor.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/stair-editor.glb assets/models/stair-editor.glb
laptop은 자판의 가운데, cup은 손에 쥐는 가운데, beside는 앉은 계단의 윗면, neckset은 사람(press.py) 기준 좌표다. 화면 그림은 src/stair-editor.js가 붙인다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import CUBE, begin, block, curve, export, hard, lathe, slab, tube

begin({'laptop': (0, 0, 0), 'cup': (0, 0, 0), 'beside': (0, 0, 0), 'neckset': (0, 0, 0)},
      {'matte': (.85, 0, 0), 'gloss': (.3, 0, 0), 'steel': (.4, .6, 0), 'lamp': (.5, 0, 1.0)})
DARK, RUB, MET = '#2b343a', '#1b2124', '#a9b3b8'
# ---- 노트북: 화면은 뒤로 .32 기울었다(stair-editor.js의 lid와 같다)
L, TILT, HINGE = 'laptop', -.32, (.0035, -.062)


def lid(look, color, w, h, d, off):
    c, s = math.cos(TILT), math.sin(TILT)
    def put(x, y, z):
        return (x, HINGE[0] + y * c - z * s, HINGE[1] + y * s + z * c)
    hard(L, look, color, [put(off[0] + a * w / 2, off[1] + b * h / 2, off[2] + e * d / 2) for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)], CUBE, bevel=min(w, h, d) * .3)


block(L, 'steel', '#8d979c', (.196, .008, .126), (0, 0, 0), bevel=.0025)
block(L, 'matte', '#22282c', (.172, .0015, .056), (0, .0045, -.022), bevel=0)
for r in range(4):
    for c in range(12):
        block(L, 'matte', '#39424a', (.0116, .0014, .0106), (-.0693 + c * .0126, .0058, -.0425 + r * .0136), bevel=0)
block(L, 'gloss', '#7d878c', (.058, .0010, .034), (0, .0045, .034), bevel=0)
lid('steel', '#8d979c', .196, .126, .0055, (0, .064, -.0030))
lid('gloss', RUB, .188, .116, .0010, (0, .064, 0))
lathe(L, 'gloss', '#c9d0d3', [(.0005, 0), (.0105, 0), (.0105, .0008), (.0005, .0008)], (0, HINGE[0] + .064 * math.cos(TILT) - .003, HINGE[1] + .064 * math.sin(TILT) - .0070), 'z', 18)
block(L, 'gloss', '#d8dcdd', (.014, .0045, .030), (.104, .0005, .022), bevel=.001)                    # 옆에 꽂은 메모리카드와 저장장치 선
block(L, 'gloss', '#ef8a24', (.012, .0012, .016), (.105, .0032, .026), bevel=0)
# ---- 종이컵: 뚜껑과 골판지 띠
lathe('cup', 'gloss', '#f1efe8', [(.0005, -.036), (.0165, -.036), (.0230, .030), (.0005, .030)], (0, 0, 0), n=22)
lathe('cup', 'matte', '#9b6b40', [(.0190, -.022), (.0222, .012), (.0232, .012), (.0200, -.022)], (0, 0, 0), n=22)
lathe('cup', 'gloss', '#2f3a40', [(.0245, .028), (.0245, .033), (.0215, .035), (.0205, .041), (.0005, .041)], (0, 0, 0), n=22)
# ---- 옆에 둔 것들: 방석, 장비 가방, 외장 저장장치, 보조 전원, 카드 지갑, 접은 삼각대
B = 'beside'
slab(B, 'matte', '#6b4a3a', [(-.125, -.085), (.125, -.085), (.125, .075), (-.125, .075)], 0, .016, 'y', bevel=.006)
for x in (-.06, .0, .06):
    block(B, 'matte', '#5b3e30', (.003, .0012, .150), (x, .0165, -.005), bevel=0)
X, Z = -.300, -.030
block(B, 'matte', DARK, (.185, .130, .100), (X, .066, Z), bevel=.018)
block(B, 'matte', '#39454d', (.150, .070, .016), (X, .050, Z + .055), bevel=.007)
block(B, 'gloss', '#d9a441', (.040, .006, .003), (X, .078, Z + .0635), bevel=.001)
block(B, 'matte', '#39454d', (.189, .020, .104), (X, .118, Z), bevel=.006)
tube(B, 'matte', RUB, curve([(X - .055, .128, Z), (X - .040, .172, Z), (X + .040, .172, Z), (X + .055, .128, Z)], 6), .0050, 8)
tube(B, 'matte', '#3f74c0', curve([(X + .092, .110, Z), (X + .125, .060, Z + .015), (X + .118, .008, Z + .045), (X + .060, .006, Z + .085), (X - .040, .006, Z + .080)], 6), .0060, 6, flat=.45)
for s in (-1, 1):                                                                                 # 가방 위에 얹은 접은 삼각대
    tube(B, 'steel', '#59646a', [(X - .125, .141 + .006 * s, Z - .012 * s), (X + .115, .141 + .006 * s, Z - .012 * s)], .0062, 8)
for x in (-.125, .115):
    tube(B, 'matte', RUB, [(X + x - .008, .141, Z), (X + x + .008, .141, Z)], .0150, 10)
for i, c in enumerate(('#e0a040', '#3f74c0')):                                                       # 오른쪽: 저장장치 두 개와 보조 전원
    block(B, 'gloss', c, (.052, .013, .078), (.190, .0068 + i * .0140, .010), bevel=.003)
    block(B, 'lamp', '#9fe7b4', (.005, .003, .002), (.206, .0068 + i * .0140, .0498), bevel=0)
block(B, 'gloss', '#e8ebec', (.042, .017, .082), (.252, .0088, .008), bevel=.005)
for i in range(4):
    block(B, 'lamp', '#8ec2ff', (.004, .002, .002), (.240 + i * .008, .012, .0496), bevel=0)
block(B, 'matte', '#7a3b2d', (.050, .008, .062), (.305, .0045, .020), bevel=.003)
for i in range(3):
    block(B, 'gloss', '#d8dcdd', (.012, .003, .017), (.291 + i * .014, .0092, .018), bevel=0)
# ---- 목에 건 헤드폰(field_editor.py와 같은 꼴, 색만 다르다)
N = 'neckset'
arc = [(.070 * math.sin(a), .728 - .012 * math.cos(a), -.012 - .076 * math.cos(a)) for a in np.linspace(-1.95, 1.95, 21)]
tube(N, 'matte', RUB, arc, .0075, 8, flat=1)
tube(N, 'steel', MET, [(x * 1.04, y + .003, z * 1.03) for x, y, z in arc[3:-3]], .0032, 6)
for s in (-1, 1):
    at = (s * .060, .706, .046)
    lathe(N, 'matte', RUB, [(.0005, -.013), (.024, -.013), (.0285, -.008), (.0285, .002), (.022, .006), (.0005, .006)], at, 'y', 22, rot=(1.05, 0, -s * .45))
    lathe(N, 'gloss', '#c8ced1', [(.0005, .0058), (.0165, .0058), (.0165, .0085), (.0130, .0098), (.0005, .0098)], at, 'y', 20, rot=(1.05, 0, -s * .45))
export('stair-editor.glb', reach=.18, dark=.5, apart=True)
