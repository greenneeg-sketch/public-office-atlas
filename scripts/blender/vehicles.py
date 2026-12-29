"""위성 중계차(press-van.glb).

실행: Blender --background --python scripts/blender/vehicles.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/press-van.glb assets/models/press-van.glb
오른쪽 옆문(awning)은 위로 열린다. 그 안의 편집석은 field_editor.py가 만든다.
SBS 상표·브레이크등은 src/press-crew.js가 붙인다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, export, hard, lathe, slab, tube

arch = lambda c, r, a, b, n=9: [(c - r * math.cos(t), .128 + r * math.sin(t)) for t in np.linspace(a, b, n)]
WHITE, BLUE, DARK, GLASS, STEEL = '#eef1ec', '#0b5cad', '#1f2a31', '#2f5564', '#98a4aa'

# ---- 중계차: 정면 +z, 너비 .70. 앞자리는 비워 두어 유리 너머로 운전하는 사람이 보인다. 짐칸 옆면 x=±.35는 상표 자리라 평평하게 둔다
R = .348                                                                                    # 지붕 높이(.98)와 예전 지붕(.632)의 차이
HINGE = (.335, 0, .47)                                                                      # 왼쪽 앞문의 경첩. src/press-crew.js와 같다
WHEEL = (.15, .565, .375)                                                                   # 핸들의 가운데
AWNING = (-.35, .93, -.37)                                                                  # 오른쪽 옆문의 경첩. src/field-editor.js와 같다
begin({'van': (0, 0, 0), 'door': HINGE, 'awning': AWNING, 'steer': WHEEL, 'wheel': (0, 0, 0), 'antenna': (0, .62 + R, -.18), 'mast': (0, .73 + R, -.18), 'dish': (0, .785 + R, -.18)},
      {'paint': (.35, .1, 0), 'glass': (.12, .3, 0), 'steel': (.5, .4, 0), 'rubber': (.9, 0, 0), 'lamp': (.5, 0, .9)})
V = 'van'
# 짐칸은 속이 빈 상자다. 오른쪽(x-)은 옆문 자리만큼 뚫려 있다
side = [(-.785, .13), *arch(-.52, .15, .02, math.pi - .02), (.04, .13), (.04, .98), (-.75, .98), (-.785, .945)]
slab(V, 'paint', WHITE, side, .334, .35, 'x', bevel=.005, grid=.09)
slab(V, 'paint', WHITE, [*side[:-3], (.04, .42), (-.785, .42)], -.35, -.334, 'x', bevel=.005, grid=.09)
slab(V, 'paint', WHITE, [(-.785, .42), (-.722, .42), (-.722, .98), (-.75, .98), (-.785, .945)], -.35, -.334, 'x', bevel=0)
slab(V, 'paint', WHITE, [(-.022, .42), (.04, .42), (.04, .98), (-.022, .98)], -.35, -.334, 'x', bevel=0)
slab(V, 'paint', WHITE, [(-.722, .932), (-.022, .932), (-.022, .98), (-.722, .98)], -.35, -.334, 'x', bevel=0)
slab(V, 'paint', WHITE, [(-.785, .945), (-.75, .98), (.04, .98), (.04, .964), (-.743, .964), (-.770, .938)], -.345, .345, 'x', bevel=0, grid=.09)
block(V, 'paint', WHITE, (.69, .82, .015), (0, .54, -.7775), bevel=0, grid=.09)
block(V, 'paint', WHITE, (.69, .84, .012), (0, .555, .034), bevel=0, grid=.09)
slab(V, 'rubber', DARK, [(-.69, .13), *arch(-.52, .15, .02, math.pi - .02), (-.35, .13), (-.35, .292), (-.69, .292)], .20, .335, 'x', bevel=0, mirror=True)
A = 'awning'                                                                                # 위로 열리는 옆문. 바깥은 상표 자리, 안쪽에는 등이 있다
block(A, 'paint', WHITE, (.014, .506, .694), (-.343, .677, -.372), bevel=.003, grid=.12)
block(A, 'steel', '#c7cfd0', (.003, .46, .65), (-.3350, .677, -.372), bevel=0)
block(A, 'lamp', '#fff3d6', (.004, .014, .50), (-.3325, .560, -.372), bevel=0)
block(A, 'steel', STEEL, (.012, .012, .10), (-.354, .452, -.372), bevel=.003)
block(V, 'rubber', '#10161a', (.44, .055, 1.36), (0, .16, -.06), bevel=0)                                                  # 바닥
slab(V, 'paint', WHITE, [(.03, .13), *arch(.38, .15, .02, math.pi - .02), (.64, .13), (.64, .30), (.03, .30)], .225, .35, 'x', bevel=.008, mirror=True)
slab(V, 'paint', WHITE, [(.50, .16), (.64, .16), (.655, .24), (.648, .40), (.61, .465), (.535, .525), (.50, .525)], -.35, .35, 'x', bevel=.02)
slab(V, 'paint', WHITE, [(.0, .93), (.365, .93), (.345, .962), (.30, .98), (.0, .98)], -.35, .35, 'x', bevel=.012)         # 앞자리 지붕
slab(V, 'paint', WHITE, [(.485, .52), (.535, .52), (.37, .945), (.335, .945)], .318, .35, 'x', bevel=.005, mirror=True)     # 앞기둥
slab(V, 'glass', GLASS, [(.528, .525), (.536, .525), (.364, .94), (.356, .94)], -.32, .32, 'x', bevel=0)                   # 앞유리
for x in (-.13, .13):
    block(V, 'rubber', DARK, (.2, .008, .008), (x, .545, .536), bevel=0, rot=(0, 0, .12 if x > 0 else .16))                 # 와이퍼
# 앞자리 안: 계기판, 좌석 둘, 뒷벽
slab(V, 'rubber', '#2b353b', [(.43, .43), (.52, .40), (.525, .53), (.455, .545), (.425, .51)], -.318, .318, 'x', bevel=.01)
block(V, 'rubber', '#4d5a61', (.60, .60, .006), (0, .60, .044), bevel=0)
block(V, 'steel', '#7fc4d8', (.10, .055, .006), (0, .50, .424), bevel=.002)
for x in (-.15, .15):
    block(V, 'rubber', '#39464e', (.17, .13, .17), (x, .255, .165), bevel=.018)
    block(V, 'rubber', '#435159', (.17, .36, .035), (x, .49, .068), bevel=.012)
    block(V, 'rubber', '#435159', (.085, .075, .03), (x, .735, .066), bevel=.010)


def cab_door(joint, s):
    """앞문 한 짝. s는 왼쪽 1, 오른쪽 -1"""
    a, c = sorted((s * .322, s * .352))
    look = lambda name, color, outline, lo=a, hi=c, bevel=.005: slab(joint, name, color, outline, lo, hi, 'x', bevel=bevel)
    look('paint', WHITE, [(.055, .305), (.482, .305), (.482, .52), (.468, .56), (.055, .56)])
    look('paint', WHITE, [(.055, .55), (.09, .55), (.09, .925), (.055, .925)])
    look('paint', WHITE, [(.055, .895), (.345, .895), (.333, .925), (.055, .925)])
    look('paint', WHITE, [(.447, .55), (.472, .55), (.338, .925), (.315, .915)])
    m = s * .337
    look('glass', GLASS, [(.085, .55), (.455, .55), (.325, .905), (.085, .905)], m - .003, m + .003, 0)
    e, f = sorted((s * .345, s * .3555))
    look('paint', BLUE, [(.056, .335), (.481, .335), (.481, .395), (.056, .395)], e, f, 0)
    look('paint', '#f0a431', [(.056, .308), (.481, .308), (.481, .324), (.056, .324)], e, f, 0)
    block(joint, 'steel', STEEL, (.016, .016, .055), (s * .357, .50, .105), bevel=.003)
    block(joint, 'rubber', DARK, (.05, .02, .03), (s * .372, .60, .42), bevel=.004)                                        # 거울
    block(joint, 'rubber', DARK, (.05, .13, .035), (s * .405, .625, .425), bevel=.012)


cab_door('door', 1)
cab_door(V, -1)
turn = lambda a, r=.074: (WHEEL[0] + r * math.cos(a), WHEEL[1] + r * math.sin(a) * .87, WHEEL[2] + r * math.sin(a) * .5)
tube('steer', 'rubber', '#171d21', [turn(i / 20 * math.tau) for i in range(21)], .008, 7)
for a in (.15, math.pi - .15, -math.pi / 2):
    tube('steer', 'steel', '#59666d', [WHEEL, turn(a)], .006, 5)
ball('steer', 'rubber', '#222b30', WHEEL, (.022, .022, .014), 6, 12)
tube(V, 'rubber', '#222b30', [WHEEL, (WHEEL[0], WHEEL[1] - .05, WHEEL[2] + .087)], .012, 7)

block(V, 'rubber', DARK, (.008, .60, .006), (.349, .62, -.02), bevel=0, mirror=True)                                      # 옆문 틈
for y, h, c in ((.365, .06, BLUE), (.316, .016, '#f0a431')):
    for z0, z1 in ((-.782, .045), (.49, .632)):
        slab(V, 'paint', c, [(z0, y - h / 2), (z1, y - h / 2), (z1, y + h / 2), (z0, y + h / 2)], .345, .3535, 'x', bevel=0, mirror=True)
block(V, 'rubber', DARK, (.66, .075, .06), (0, .155, .65), bevel=.018)                                                     # 앞 범퍼
block(V, 'steel', STEEL, (.13, .036, .008), (0, .16, .682), bevel=.002)
for i in range(4):
    block(V, 'rubber', DARK, (.30, .014, .016), (0, .232 + i * .026, .65), bevel=.003)                                      # 그릴
block(V, 'paint', BLUE, (.70, .05, .008), (0, .375, .651), bevel=.002)
block(V, 'steel', '#dfe6e6', (.13, .062, .03), (.262, .27, .638), bevel=.01, mirror=True)
block(V, 'rubber', DARK, (.68, .05, .05), (0, .15, -.8), bevel=.014)
block(V, 'rubber', DARK, (.007, .76, .012), (0, .57, -.782), bevel=0)
for x in (-.03, .03):
    block(V, 'steel', STEEL, (.012, .09, .02), (x, .42, -.79), bevel=.003)
block(V, 'steel', '#c7cfd0', (.3, .06, .26), (0, .655 + R, .1), top=(.85, .85), bevel=.016)                                # 냉방기
for i in range(4):
    block(V, 'rubber', DARK, (.2, .006, .02), (0, .687 + R, .03 + i * .045), bevel=0)
for x in (-.29, .29):
    tube(V, 'steel', STEEL, [(x, .665 + R, -.72), (x, .665 + R, .22)], .009, 6)
    for z in (-.7, -.4, -.1, .2):
        block(V, 'steel', STEEL, (.012, .036, .02), (x, .646 + R, z), bevel=0)
for z in (-.66, -.52):
    tube(V, 'steel', STEEL, [(-.29, .665 + R, z), (.29, .665 + R, z)], .007, 6)
block(V, 'steel', '#c7cfd0', (.34, .07, .1), (0, .69 + R, -.59), bevel=.014)                                               # 조명 상자
lathe(V, 'steel', STEEL, [(.15, 0), (.15, .012), (.11, .02)], (0, .627 + R, -.18), n=20)
block(V, 'paint', '#f0a431', (.1, .03, .05), (0, .652 + R, .27), bevel=.01)                                                # 경광등

W = 'wheel'
lathe(W, 'rubber', '#171d21', [(.09, -.05), (.118, -.05), (.125, -.036), (.125, .036), (.118, .05), (.09, .05)], (0, 0, 0), 'x', 28)
for i in range(28):
    a = i / 28 * math.tau
    block(W, 'rubber', '#0f1417', (.084, .012, .008), (0, .124 * math.cos(a), .124 * math.sin(a)), bevel=0, rot=(a, 0, 0))
lathe(W, 'steel', '#c9d2d4', [(.092, .046), (.088, .054), (.07, .044), (.035, .042), (.03, .056), (.001, .058)], (0, 0, 0), 'x', 20)
for i in range(6):
    a = i / 6 * math.tau
    ball(W, 'rubber', '#20282d', (.045, .056 * math.cos(a), .056 * math.sin(a)), (.004, .013, .013), 5, 8)

# 안테나: 지붕의 받침, 그 안에서 솟는 기둥, 기둥 끝에서 일어서는 접시. 접은 자세로 만든다
lathe('antenna', 'steel', DARK, [(.11, .004), (.11, .026), (.062, .034), (.05, .05), (.044, .11), (.05, .118), (.034, .119)], (0, .62 + R, -.18), n=20)
lathe('mast', 'steel', STEEL, [(.030, -.40), (.030, .012), (.038, .016), (.038, .034), (.001, .036)], (0, .73 + R, -.18), n=16)
block('mast', 'steel', DARK, (.086, .05, .05), (0, .755 + R, -.18), bevel=.010)
N = 'dish'
at = lambda x, y, z: (x, .785 + R + y, -.18 + z)
block(N, 'steel', DARK, (.05, .05, .075), at(0, -.012, 0), bevel=.010)
prof = [(.002, .012), (.07, .021), (.13, .041), (.19, .068), (.23, .092), (.29, .160)]
n = 32
ring = lambda r, h: [at(r * math.cos(i / n * math.tau), h, r * math.sin(i / n * math.tau)) for i in range(n)]
v = sum((ring(r, h) for r, h in prof), []) + sum((ring(r + .004, h - .012) for r, h in prof[::-1]), [])
hard(N, 'paint', WHITE, v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(prof) * 2 - 1) for i in range(n)], sharp=40)
for i in range(12):
    a = i / 12 * math.tau
    tube(N, 'steel', STEEL, [at(r * math.cos(a), h - .014, r * math.sin(a)) for r, h in prof[1:]], .005, 4)
focus = at(0, .235, 0)
for a in (.5, 2.6, 4.7):
    tube(N, 'steel', DARK, [at(.255 * math.cos(a), .122, .255 * math.sin(a)), focus], .006, 5)
ball(N, 'steel', DARK, focus, .03, 7, 12)
export('press-van.glb', reach=.25)
