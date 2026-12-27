"""하늘섬 스튜디오동 7층의 편집실 여섯 칸(sky-suite.glb). 구름다리를 건너면 나오는 복도 양옆에 셋씩 있다.

실행: Blender --background --python scripts/blender/sky_suite.py
한 칸만 만들어 여섯 번 놓는다(src/sky-suites.js). 칸의 좌표: 가운데 바닥이 원점, 편집자가 보는 벽이 -z, 문이 +z.
room 방과 장비, front 문이 난 벽과 복도 절반, door 문짝, ends 복도 양끝(건물 좌표).
편집실의 구성은 사용자가 알려 준 대로다: 49인치 와이드, 27인치 방송용 모니터, 암에 단 27인치 TV, 뒤의 워크스테이션, 양끝 스피커, 의자 둘,
정면 벽의 100인치 TV와 책상 위 색보정 조작반.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, curve, export, lathe, slab, tube

HINGE = (-1.25, 0, 1.625)
begin({'room': (0, 0, 0), 'front': (0, 0, 0), 'door': HINGE, 'ends': (0, 0, 0)},
      {'paint': (.6, 0, 0), 'metal': (.35, .4, 0), 'wood': (.5, 0, 0), 'carpet': (.95, 0, 0), 'glow': (.5, 0, 1), 'floor': (.3, 0, 0)})
rng = np.random.default_rng(49)
X, Z, H = 1.65, 1.575, 1.46                                       # 칸의 반너비, 반깊이, 천장 높이
INK, DARK, STEEL, SILVER = '#1a1e21', '#2a3034', '#9aa5a8', '#cdd4d4'


def wall(b, color, x0, x1, y0, y1, z0, z1, **kw):
    b.box(color, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)


# ---- 방: 카펫, 흡음 벽, 천장의 간접등
b, m, g, w, k = Batch(), Batch(), Batch(), Batch(), Batch()
wall(b, '#2b3135', -X, X, -.02, .002, -Z, Z, skip=(0, 1, 2, 4, 5))
for i in range(6):
    for j in range(6):
        x, z = -X + i * .55, -Z + j * .525
        wall(k, ['#4a525a', '#434b53', '#515a62'][rng.integers(3)], x + .0015, x + .5485, 0, .012, z + .0015, z + .5235, skip=(0, 1, 2, 4, 5))
wall(b, '#5b636a', -X, X, 0, H, -Z - .05, -Z, skip=(2, 3)); wall(b, '#5b636a', -X - .05, -X, 0, H, -Z, Z, skip=(2, 3)); wall(b, '#5b636a', X, X + .05, 0, H, -Z, Z, skip=(2, 3))
wall(b, '#d7d9d6', -X, X, H, H + .04, -Z, Z, skip=(3,))
for s in (-1, 1):                                                  # 옆벽: 천을 씌운 흡음판과 나무 살
    face = lambda a, c, s=s: (min(s * (X - a), s * (X - c)), max(s * (X - a), s * (X - c)))
    for i in range(3):
        for j in range(2):
            z = -Z + .10 + i * .62
            block('room', 'carpet', [['#7a858c', '#8f7f6c', '#6d7880'], ['#6d7880', '#7a858c', '#8f7f6c']][j][i], (.045, .56, .58), (s * (X - .024), .43 + j * .60, z + .29), bevel=.014)
    for i in range(18): wall(w, ['#a9825a', '#b58e64', '#9c764f'][i % 3], *face(0, .035), .10, 1.34, .42 + i * .062, .455 + i * .062)
    wall(m, STEEL, *face(0, .012), .0, .06, -Z, Z)
for i in range(5): block('room', 'carpet', ['#59646c', '#656f77'][i % 2], (.60, .50, .04), (-1.26 + i * .63, .27, -Z + .022), bevel=.012)
for x in (-1.0, 0, 1.0):                                           # 천장 흡음 구름판과 그 둘레 간접등
    block('room', 'carpet', '#c9cbc7', (.82, .035, 1.7), (x, H - .07, -.1), bevel=.012)
for x in (-.5, .5): wall(g, '#ffe6c4', x - .028, x + .028, H - .012, H - .004, -.95, .75)
for x in (-1.0, 0, 1.0): lathe('room', 'glow', '#fff0d8', [(.035, H - .0885), (0, H - .0885)], (x, 0, .45), n=14); lathe('room', 'metal', SILVER, [(.048, H - .087), (.048, H - .093), (.035, H - .093), (.035, H - .087)], (x, 0, .45), n=14)

# ---- 긴 책상
D0, D1, TOP = -1.36, -.68, .345
slab('room', 'wood', '#8a6a4c', [(-1.22, D0), (1.22, D0), (1.22, D1 - .03), (1.05, D1), (-1.05, D1), (-1.22, D1 - .03)], TOP - .03, TOP, 'y', bevel=.007)
for x in (-1.12, 1.12):
    for z in (D0 + .06, D1 - .10): wall(m, DARK, x - .02, x + .02, 0, TOP - .03, z - .02, z + .02)
    wall(m, DARK, x - .02, x + .02, .0, .03, D0 + .02, D1 - .06)
wall(m, DARK, -1.12, 1.12, TOP - .075, TOP - .03, D0 + .05, D0 + .08); wall(b, INK, -1.0, 1.0, TOP - .10, TOP - .05, D0 + .10, D0 + .22)
wall(g, '#7db4ff', -1.18, 1.18, TOP - .028, TOP - .016, D0 - .012, D0 - .002)                        # 벽으로 번지는 뒷빛
block('room', 'paint', '#24292d', (1.0, .006, .26), (0, TOP + .003, -.80), bevel=.003)                 # 긴 받침판
# 49인치 와이드: 살짝 휜 화면
WX, WZ, WW, WH, WY = -.42, -1.0, .62, .176, TOP + .175
n = 16
for i in range(n):
    x0, x1 = -WW / 2 - .008 + (WW + .016) * i / n, -WW / 2 - .008 + (WW + .016) * (i + 1) / n
    z0, z1 = x0 * x0 / 1.7, x1 * x1 / 1.7
    v = [(WX + x, y, WZ + z + d) for y in (WY - WH / 2 - .010, WY + WH / 2 + .008) for x, z, d in ((x0, z0, -.028), (x1, z1, -.028), (x1, z1, -.002), (x0, z0, -.002))]
    b.add(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)] + ([(3, 0, 4, 7)] if i == 0 else []) + ([(1, 2, 6, 5)] if i == n - 1 else []), INK, core=(WX + (x0 + x1) / 2, WY, WZ + (z0 + z1) / 2 - .015))
    a, c = max(x0, -WW / 2), min(x1, WW / 2)
    g.add([(WX + a, WY - WH / 2, WZ + a * a / 1.7), (WX + c, WY - WH / 2, WZ + c * c / 1.7), (WX + c, WY + WH / 2, WZ + c * c / 1.7), (WX + a, WY + WH / 2, WZ + a * a / 1.7)], [(0, 1, 2, 3)], '#3f4a58', core=(WX, WY, WZ - 1))
block('room', 'metal', DARK, (.05, .15, .03), (WX, TOP + .08, WZ - .045), bevel=.008); block('room', 'metal', DARK, (.24, .010, .15), (WX, TOP + .005, WZ - .01), bevel=.004)


def screen(joint, x, y, z, wide, high, deep, rim, yaw=0, tone=INK, light='#55626e'):
    c, s = math.cos(yaw), math.sin(yaw)
    block(joint, 'paint', tone, (wide + rim * 2, high + rim * 2, deep), (x - s * deep / 2, y, z - c * deep / 2), bevel=.006, rot=(0, yaw, 0))
    v = [(x + q * wide / 2 * c + s * .001, y + r * high / 2, z - q * wide / 2 * s + c * .001) for q, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return v, light


def lit(batch, shape):
    batch.add(shape[0], [(0, 1, 2, 3)], shape[1], core=tuple(np.mean(shape[0], 0) - np.array((0, 0, 1))))


# 27인치 방송용 모니터: 두툼한 몸통, 앞쪽 아래 단추 줄, 손잡이
lit(g, screen('room', .10, TOP + .175, -.98, .29, .163, .055, .016, tone='#22272a'))
block('room', 'paint', '#2d3337', (.322, .034, .050), (.10, TOP + .062, -1.007), bevel=.004)
for i in range(7): lathe('room', 'metal', ['#59636a', '#c98f3d'][i == 6], [(.0055, 0), (.0055, .006), (0, .006)], (-.015 + i * .038, TOP + .062, -.982), axis='z', n=8)
wall(g, '#57d98b', .235, .243, TOP + .058, TOP + .066, -.982, -.980)
for q in (-.12, .12): wall(m, DARK, .10 + q - .012, .10 + q + .012, TOP, TOP + .05, -1.05, -.95)
# 암에 단 27인치 TV: 책상 뒤에 물린 기둥에서 두 마디로 뻗어 공중에 뜬다
TX, TY, TZ, TA = .50, TOP + .30, -.94, -.22
lit(g, screen('room', TX, TY, TZ, .30, .169, .016, .006, TA))
px, pz = .62, D0 + .06
tube('room', 'metal', SILVER, [(px, TOP - .05, pz), (px, TOP + .34, pz)], .014, 10); block('room', 'metal', SILVER, (.07, .03, .08), (px, TOP + .012, pz + .01), bevel=.006)
tube('room', 'metal', SILVER, [(px, TOP + .30, pz), (px + .10, TOP + .30, pz + .16)], .016, 8); tube('room', 'metal', SILVER, [(px + .10, TOP + .315, pz + .16), (TX + .012, TY, TZ - .045)], .014, 8)
for at in ((px, TOP + .30, pz), (px + .10, TOP + .307, pz + .16)): lathe('room', 'metal', DARK, [(0, -.028), (.021, -.028), (.021, .028), (0, .028)], at, n=12)
block('room', 'metal', DARK, (.07, .07, .012), (TX + .006, TY, TZ - .026), bevel=.004, rot=(0, TA, 0))
# 워크스테이션: 모니터들 뒤에 선 큰 몸통. 벌집 앞면과 손잡이, 표시등
cx, cz, cw, ch, cd = -.085, -1.20, .20, .41, .27
block('room', 'metal', '#3b4348', (cw, ch, cd), (cx, TOP + ch / 2 + .012, cz), bevel=.012)
for i in range(9):
    for j in range(17):
        x, y = cx - .078 + i * .0188 + (j % 2) * .0094, TOP + .045 + j * .0205
        if x < cx + .085: lathe('room', 'paint', '#0f1214', [(.0068, 0), (0, 0)], (x, y, cz + cd / 2 + .001), axis='z', n=6)
for q in (-.07, .07): tube('room', 'metal', SILVER, curve([(cx + q, TOP + ch, cz - .10), (cx + q, TOP + ch + .035, cz - .07), (cx + q, TOP + ch + .035, cz + .07), (cx + q, TOP + ch, cz + .10)], 4), .008, 7)
wall(g, '#8fd0ff', cx + .086, cx + .092, TOP + .06, TOP + ch - .02, cz + cd / 2, cz + cd / 2 + .002)
# 한 쌍의 큰 모니터링 스피커
for s in (-1, 1):
    x, z, a = s * 1.02, -1.04, -s * .38
    f = np.array((math.sin(a), 0, math.cos(a))); at = lambda y, d: tuple(np.array((x, TOP + y, z)) + f * d)
    block('room', 'carpet', '#15181a', (.17, .022, .19), at(.011, 0), bevel=.004, rot=(0, a, 0))
    block('room', 'paint', '#23282b', (.19, .33, .20), at(.187, 0), bevel=.018, rot=(0, a, 0))
    r_ = np.array((f[2], 0, -f[0])); up = np.array((0, 1, 0))
    for y, rad, tone, dome in ((.135, .072, '#c9cdca', '#8f9797'), (.285, .034, '#4a5256', '#d8dcda')):       # 저음과 고음 유닛
        for r0, r1, d0, d1, c in ((rad + .010, rad, .104, .107, '#0f1214'), (rad, rad * .92, .107, .103, '#30363a'), (rad * .92, rad * .36, .103, .086, tone), (rad * .36, .0, .086, .096, dome)):
            q = np.arange(24) / 24 * math.tau
            ring = lambda r, d: [tuple(np.array(at(y, d)) + r_ * r * math.cos(t) + up * r * math.sin(t)) for t in q]
            b.add(ring(r0, d0) + ring(max(r1, .0005), d1), [(i, (i + 1) % 24, 24 + (i + 1) % 24, 24 + i) for i in range(24)], c, core=at(y, 0))
    b.box('#0f1214', (.09, .016, .004), at(.036, .101), a); g.box('#ffffff', (.012, .005, .004), at(.055, .102), a)
# 자판과 마우스는 책상 한가운데
block('room', 'paint', '#d5d9d8', (.25, .010, .085), (0, TOP + .011, -.79), bevel=.003)
for j in range(5):
    for i in range(15):
        if j == 4 and 3 < i < 10: continue
        tone = '#2b3135'
        if j == 0 and i % 5 == 0: tone = '#c0562f'
        elif (i * 3 + j * 7) % 11 == 0: tone = ['#2f6ea8', '#d9a53f', '#4f9a6b', '#8a5a9a'][(i + j) % 4]                 # 편집용 색 자판
        wall(b, tone, -.120 + i * .0161, -.1055 + i * .0161, TOP + .015, TOP + .0205, -.826 + j * .0152, -.8125 + j * .0152, skip=(2,))
wall(b, '#2b3135', -.056, .038, TOP + .015, TOP + .0205, -.7652, -.7517, skip=(2,))
ball('room', 'paint', '#e9ebe8', (.185, TOP + .010, -.785), .020, 8, 12); block('room', 'paint', '#e9ebe8', (.036, .016, .055), (.185, TOP + .013, -.785), bevel=.007); wall(b, INK, .184, .186, TOP + .020, TOP + .0225, -.812, -.79)
# 음향 조절기, 헤드폰, 컵, 메모, 갑 티슈
block('room', 'metal', DARK, (.13, .035, .10), (.42, TOP + .018, -.80), bevel=.005)
for i in range(3): lathe('room', 'metal', SILVER, [(.012, 0), (.011, .014), (0, .015)], (.38 + i * .04, TOP + .036, -.80), n=12)
tube('room', 'paint', '#1f2427', curve([(.66, TOP + .03, -.82), (.665, TOP + .10, -.80), (.75, TOP + .10, -.80), (.755, TOP + .03, -.82)], 6), .008, 7)
for x in (.66, .755): lathe('room', 'carpet', '#2b3135', [(0, -.018), (.030, -.018), (.034, 0), (.030, .018), (0, .018)], (x, TOP + .035, -.82), axis='x', n=16)
lathe('room', 'paint', '#d9603f', [(.018, 0), (.026, .055), (.022, .055), (.016, .012), (0, .012)], (-.70, TOP, -.78), n=14); lathe('room', 'paint', '#3f2617', [(.0215, .047), (0, .047)], (-.70, TOP, -.78), n=14)
for i, tone in enumerate(('#f4f1e8', '#ffffff', '#e2c65a')): wall(b, tone, .80 + i * .012, .90 + i * .012, TOP + .001 + i * .004, TOP + .004 + i * .004, -.86 + i * .01, -.72 + i * .01)
for x0, x1, z in ((-.30, -.085, -1.12), (.18, .0, -1.1), (.6, .05, -1.18)): tube('room', 'paint', INK, curve([(x0, TOP + .012, z), ((x0 + x1) / 2, TOP + .006, z - .06), (x1, TOP + .02, cz)], 5), .005, 5)


def chair(x, z, a, tone):
    """등받이가 높은 편집용 의자. a는 등이 향한 쪽(+z가 0)."""
    f = np.array((math.sin(a), 0, math.cos(a))); s = np.array((f[2], 0, -f[0])); at = lambda q, y, d: tuple(np.array((x, y, z)) + s * q + f * d)
    for i in range(5):
        t = i * math.tau / 5 + a
        tube('room', 'metal', '#30373a', [(x, .075, z), (x + .15 * math.cos(t), .04, z + .15 * math.sin(t))], .013, 6)
        ball('room', 'metal', '#14181a', (x + .155 * math.cos(t), .02, z + .155 * math.sin(t)), .02, 6, 8)
    tube('room', 'metal', STEEL, [(x, .06, z), (x, .22, z)], .018, 9)
    block('room', 'carpet', tone, (.30, .06, .29), at(0, .245, 0), bevel=.024, rot=(0, a, 0))
    block('room', 'carpet', tone, (.27, .36, .05), at(0, .49, .155), bevel=.022, rot=(.10, a, 0)); block('room', 'carpet', tone, (.17, .10, .045), at(0, .725, .18), bevel=.018, rot=(.08, a, 0))
    tube('room', 'metal', '#30373a', [at(0, .22, .04), at(0, .24, .19), at(0, .46, .185)], .013, 7)
    for q in (-.17, .17):
        tube('room', 'metal', '#30373a', [at(q * .8, .23, .02), at(q, .25, .02), at(q, .355, .03)], .011, 6); block('room', 'paint', INK, (.045, .018, .17), at(q, .365, .0), bevel=.007, rot=(0, a, 0))


chair(-.36, -.36, .10, '#2c343a'); chair(.44, -.34, -.16, '#2c343a')
# 뒷벽의 장비장: 저장장치와 잭 패널
wall(b, INK, .92, 1.56, 0, .92, 1.10, 1.52)
for j in range(9):
    y = .06 + j * .094
    wall(m, ['#454e53', '#565f64', '#3b4348'][j % 3], .95, 1.53, y, y + .084, 1.085, 1.10)
    for i in range(12):
        if j % 3 == 0: wall(b, '#15181a', .97 + i * .045, 1.008 + i * .045, y + .012, y + .072, 1.081, 1.086); wall(g, ['#57d98b', '#57d98b', '#ffb84a'][rng.integers(3)], .985 + i * .045, .991 + i * .045, y + .06, y + .066, 1.079, 1.081)
        elif j % 3 == 1: lathe('room', 'metal', '#c9cfcf', [(.007, 0), (0, -.001)], (.99 + i * .043, y + .042, 1.084), axis='z', n=8)
        elif i < 3: wall(b, '#15181a', .98 + i * .18, 1.13 + i * .18, y + .03, y + .054, 1.082, 1.086)

# ---- 문이 난 벽과 복도의 절반. 문은 x -1.25~-.65, 높이 1.14
f, fm, fg, fk, fw = Batch(), Batch(), Batch(), Batch(), Batch()
P, C = 1.70, 2.30                                                  # 칸 간격의 반, 복도 가운데
for x0, x1, y0, y1 in ((-P, -1.25, 0, H), (-.65, P, 0, H), (-1.25, -.65, 1.14, H)): wall(f, '#e3e1da', x0, x1, y0, y1, Z, Z + .1, skip=(2, 3))
wall(f, '#2b3135', -P, P, -.02, .002, Z + .1, C, skip=(0, 1, 2, 4, 5))
for x in (-1.265, -.635): wall(fm, DARK, x - .015, x + .015, 0, 1.17, Z - .012, Z + .112)
wall(fm, DARK, -1.28, -.62, 1.14, 1.17, Z - .012, Z + .112)
wall(fm, STEEL, -1.25, -.65, .0, .016, Z, Z + .1); wall(fm, STEEL, -.62, P, .0, .07, Z + .1, Z + .108); wall(fm, STEEL, -P, -1.28, .0, .07, Z + .1, Z + .108)
for i in range(9):
    for j in range(2):
        x = -P + i * 2 * P / 9
        wall(fk, ['#56636b', '#4f5c64', '#5d6a72'][rng.integers(3)], x + .0015, x + 2 * P / 9 - .0015, 0, .012, Z + .1 + j * .3125 + .0015, Z + .1 + (j + 1) * .3125 - .0015, skip=(0, 1, 2, 4, 5))
wall(f, '#e9e9e4', -P, P, H, H + .04, Z + .1, C, skip=(3,)); wall(fg, '#fff1d6', -P + .1, P - .1, H - .008, H - .002, C - .05, C)
for i in range(27): wall(fw, ['#a9825a', '#b58e64', '#9c764f'][i % 3], -.05 + i * .062, -.015 + i * .062, .07, 1.36, Z + .1, Z + .128)
block('front', 'paint', '#20262a', (.56, .17, .07), (-.95, 1.29, Z + .135), bevel=.012)                 # 경고등 몸통: 글씨는 화면에서 건다
wall(fm, SILVER, -.56, -.36, .74, .90, Z + .1, Z + .112); wall(fm, DARK, -.52, -.44, .52, .64, Z + .1, Z + .114); wall(fg, '#ff6a5a', -.485, -.475, .61, .62, Z + .114, Z + .116)

# ---- 문짝: 방음문. 경첩에서 돈다
block('door', 'paint', '#4c5b66', (.585, 1.12, .055), (-.95, .575, HINGE[2]), bevel=.008)
for z in (-1, 1):
    d = HINGE[2] + z * .029
    block('door', 'paint', '#5a6a76', (.46, .44, .008), (-.95, .85, d), bevel=.004); block('door', 'paint', '#5a6a76', (.46, .40, .008), (-.95, .30, d), bevel=.004)
    tube('door', 'metal', SILVER, [(-.715, .50, d), (-.715, .50, d + z * .035), (-.715, .72, d + z * .035), (-.715, .72, d)], .010, 8)
    block('door', 'metal', SILVER, (.50, .07, .004), (-.95, .06, d), bevel=.001)

# ---- 정면 벽의 100인치 TV와 색보정 조작반
gg, gb, gm = Batch(), Batch(), Batch()
lit(gg, screen('room', 0, 1.115, -Z + .05, 1.04, .585, .034, .007, light='#6f6a62'))
wall(gm, DARK, -.2, .2, .95, 1.2, -Z, -Z + .02); wall(gg, '#8a7f70', -.51, .51, .792, .798, -Z + .004, -Z + .012)
px, pz, tilt = -.46, -.80, .16
block('room', 'metal', '#2f363a', (.40, .035, .20), (px, TOP + .028, pz), bevel=.008, rot=(tilt, 0, 0))
surface = lambda x, z: (px + x, TOP + .046 - z * math.sin(tilt), pz + z * math.cos(tilt))
for i in range(3):                                                  # 공 셋과 둘레 고리
    at = surface(-.12 + i * .12, .040)
    lathe('room', 'metal', '#8f999c', [(.043, -.002), (.043, .008), (.034, .010), (.034, -.002)], at, n=28); ball('room', 'paint', '#101315', (at[0], at[1] + .004, at[2]), .028, 10, 16)
for i in range(12): lathe('room', 'metal', SILVER, [(.0075, 0), (.007, .014), (0, .015)], surface(-.165 + i * .030, -.030), n=10)
for i in range(2):
    a, c = surface(-.17 + i * .175, -.082), surface(-.005 + i * .175, -.048)
    gg.add([(a[0], c[1] + .001, c[2]), (c[0], c[1] + .001, c[2]), (c[0], a[1] + .001, a[2]), (a[0], a[1] + .001, a[2])], [(0, 1, 2, 3)], ['#3f6fae', '#a8643f'][i], up=True)
for s in (-1, 1):
    for i in range(3):
        for j in range(4): at = surface(s * .185, -.02 + j * .024); gb.box(['#59636a', '#c98f3d'][(i + j) % 5 == 0], (.010, .006, .014), (at[0] - s * i * .0, at[1], at[2]))

# ---- 복도 양끝(건물 좌표, 바닥은 7층)
e, em, eg, ek = Batch(), Batch(), Batch(), Batch()
wall(ek, '#56636b', .80, 1.10, -.02, .012, 1.85, 2.95, skip=(2,)); wall(e, '#e9e9e4', .92, 1.10, H, H + .04, 1.85, 2.95)
for z0, z1 in ((1.80, 1.95), (2.85, 3.0)): wall(e, '#e3e1da', .90, 1.11, 0, H, z0, z1)
wall(e, '#e3e1da', .90, 1.0, 1.30, H, 1.95, 2.85)
for z in (1.965, 2.835): wall(em, DARK, .86, 1.02, 0, 1.31, z - .015, z + .015)
wall(em, DARK, .86, 1.02, 1.28, 1.31, 1.95, 2.85)
wall(e, '#33506a', 11.30, 11.36, 0, H, 1.8, 3.0); wall(em, SILVER, 11.28, 11.30, .0, .07, 1.85, 2.95)
for i, (r_, tone) in enumerate(((.34, '#4f7fa6'), (.24, '#e0a24a'), (.13, '#f1ece0'))): lathe('ends', 'paint', tone, [(0, -.012 - i * .006), (r_, -.012 - i * .006), (r_, 0)], (11.30, .82 - i * .03, 2.4 + i * .04), axis='x', n=40)
for batch, joint, look in ((b, 'room', 'paint'), (m, 'room', 'metal'), (g, 'room', 'glow'), (w, 'room', 'wood'), (f, 'front', 'paint'), (fm, 'front', 'metal'), (fg, 'front', 'glow'), (fw, 'front', 'wood'),
                           (gg, 'room', 'glow'), (gb, 'room', 'paint'), (gm, 'room', 'metal'), (e, 'ends', 'paint'), (em, 'ends', 'metal')):
    batch.emit(joint, look, grid=.3 if look == 'paint' and joint in ('room', 'front') else 0)
k.emit('room', 'carpet', grid=.28); fk.emit('front', 'carpet'); ek.emit('ends', 'carpet')
from sky_light import bake_suite
export('sky-suite.glb', reach=.3, dark=.7, samples=24, compress=True, light=bake_suite)
