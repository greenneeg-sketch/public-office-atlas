"""하늘섬 SBS 사옥 1층의 뉴스 스튜디오(sky-studio.glb).

실행: Blender --background --python scripts/blender/sky_studio.py
좌표는 sky_island.py, src/sky-plan.js와 같다. 로비와 함께 받는다.
방송 화면에서 보이는 것: 휘어진 LED 벽과 그 위의 파란 띠, 검은 유리 상판에 콘크리트 질감인 부메랑형 앵커 테이블.
방의 크기와 로봇 카메라·부조정실·조명·모니터의 자리는 상상으로 놓은 것이다. LED 벽의 그림은 src/sky-studio.js가 그린다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, begin, block, export, lathe, slab, tube

begin({'studio': (0, 0, 0), 'robot': (40, 0, 0), 'robothead': (40, .55, 0)},
      {'paint': (.7, 0, 0), 'metal': (.4, .4, 0), 'stage': (.1, .1, 0), 'glow': (.5, 0, 1), 'lamp': (.5, 0, 1)})
U, DW, LW, LR = 5.8, 1.6, 1.2, 4.4                                # 테이블 가운데, LED 벽의 중심과 반지름
STEEL, DARK, INK, STONE = '#8d979b', '#23282c', '#14181b', '#8b8e8d'
b, m, g, s, lamp = Batch(), Batch(), Batch(), Batch(), Batch()


def wall(batch, color, x0, x1, y0, y1, z0, z1, **kw):
    batch.box(color, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)


arc = lambda r, w, t: (U + r * math.cos(t), w + r * math.sin(t))


def bow(batch, tone, w, r0, r1, y0, y1, t0, t1, n):
    """둥글게 휜 상자."""
    for i in range(n):
        a, c = t0 + (t1 - t0) * i / n, t0 + (t1 - t0) * (i + 1) / n
        v = [(p[0], y, p[1]) for y in (y0, y1) for p in (arc(r0, w, a), arc(r1, w, a), arc(r1, w, c), arc(r0, w, c))]
        batch.add(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], tone)


# ---- 문과 방: 문턱, 바닥, 흡음 벽, 천장
wall(b, '#b9bcb8', .78, 1.0, -.02, .02, 5.2, 6.1)
for z0, z1 in ((5.14, 5.2), (6.1, 6.16)): wall(m, STEEL, .72, 1.0, 0, 1.56, z0, z1)
wall(m, STEEL, .72, 1.0, 1.5, 1.56, 5.14, 6.16)
wall(s, '#4a535a', .95, 10.6, -.02, .024, -3.9, 6.2, skip=(2,))
wall(b, '#3d464c', .93, .97, 0, 2.9, -3.9, 5.2); wall(b, '#3d464c', .93, .97, 1.5, 2.9, 5.2, 6.1); wall(b, '#3d464c', .93, .97, 0, 2.9, 6.1, 6.2)
wall(b, '#3d464c', 10.56, 10.62, 0, 2.9, -3.9, 6.2); wall(b, '#3d464c', .95, 10.6, 0, 2.9, -3.94, -3.9); wall(b, '#3d464c', .95, 10.6, 0, 2.9, 6.18, 6.24)
wall(b, '#2c3338', .95, 10.6, 2.9, 2.94, -3.9, 6.2)
rng = np.random.default_rng(8)
for i in range(12):
    for y in (.12, 1.02, 1.92):
        z = 1.35 + (i % 12) * .8
        tone = ['#6b7780', '#606c75', '#76828b'][rng.integers(3)]
        wall(b, tone, z - .37, z + .37, y, y + .82, 6.13, 6.18)
for i in range(7):
    for y in (.12, 1.02, 1.92):
        z = -.05 + i * .8
        tone = ['#6b7780', '#606c75', '#76828b'][rng.integers(3)]
        wall(b, tone, 10.51, 10.56, y, y + .82, z, z + .74)
        if z + .74 < 5.1: wall(b, tone, .97, 1.02, y, y + .82, z, z + .74)

# ---- LED 벽의 받침과 파란 띠, 바닥 테두리 빛
A0, A1 = math.radians(205), math.radians(335)
bow(b, INK, LW, LR - .03, LR + .16, 0, .10, A0, A1, 40)
bow(b, INK, LW, LR + .03, LR + .16, .10, 2.4, A0, A1, 40)
for i in range(40):
    a, c = A0 + (A1 - A0) * i / 40, A0 + (A1 - A0) * (i + 1) / 40
    bow(g, ['#2f6fe0', '#3f83ee', '#2a62cf', '#4a8ff2'][(i * 7) % 4], LW, LR - .06, LR + .03, 2.09, 2.34, a + .003, c - .003, 1)
bow(b, INK, LW, LR - .08, LR + .16, 2.34, 2.42, A0, A1, 40); bow(b, INK, LW, LR - .06, LR + .03, 2.05, 2.09, A0, A1, 40)
bow(g, '#cfe4ff', LW, LR - .30, LR - .28, .0, .030, A0, A1, 40)
for t in (A0, A1):
    p = arc(LR + .05, LW, t); wall(m, STEEL, p[0] - .06, p[0] + .06, 0, 2.42, p[1] - .06, p[1] + .06)

# ---- 부메랑형 앵커 테이블
D0, D1 = math.radians(226), math.radians(314)
bow(b, STONE, DW, 2.12, 2.60, 0, .29, D0 + .05, D1 - .05, 26)
for i in range(26):                                                # 콘크리트 판을 이어 붙인 앞면
    a = D0 + .05 + (D1 - D0 - .1) * i / 26; c = a + (D1 - D0 - .1) / 26
    bow(b, ['#979a98', '#868a89', '#8f9391'][rng.integers(3)], DW, 2.095, 2.12, .03, .27, a + .004, c - .004, 1)
bow(b, '#9a9d9b', DW, 2.05, 2.70, .29, .335, D0, D1, 30)
bow(s, '#20262b', DW, 2.09, 2.66, .33, .345, D0 + .015, D1 - .015, 30)
bow(g, '#4a8ff2', DW, 2.10, 2.115, .275, .29, D0 + .05, D1 - .05, 26)
for q in (-.18, .18):                                              # 앵커가 보는 원고
    x, z = arc(2.52, DW, math.radians(270) + q)
    block('studio', 'paint', '#f3f2ec', (.16, .006, .11), (x, .352, z), bevel=.001, rot=(0, -q, 0))
    lathe('studio', 'metal', INK, [(.02, 0), (.02, .012), (.004, .016), (.004, .09), (0, .09)], (x + .16, .345, z), n=8)

# ---- 로봇 카메라: 바퀴 달린 받침대가 혼자 움직이고, 기둥이 오르내리며, 머리가 돈다. 사람이 잡는 손잡이가 없다.
# 한 대만 만들어 src/sky-studio.js가 세 대로 놓는다. 앞은 +z, 머리의 원점은 기둥 꼭대기다.
RX, HY = 40, .55
at = lambda q, y, d: (RX + q, y, d)
def put(look, tone, size, q, y, d, bevel=.004, pitch=0, joint='robothead'): block(joint, look, tone, size, at(q, y, d), bevel=bevel, rot=(pitch, 0, 0))
def rod(look, tone, pts, rad, n=8, joint='robothead'): tube(joint, look, tone, [at(*p) for p in pts], rad, n)
def ring(look, tone, profile, joint='robot', n=36): lathe(joint, look, tone, profile, (RX, 0, 0), n=n)
# 받침대: 낮은 원반, 둘레의 푸른 띠, 앞뒤 거리 감지기, 바퀴
ring('paint', '#2b3135', [(0, .03), (.215, .03), (.235, .045), (.235, .075)]); ring('paint', '#e6e9e8', [(.235, .087), (.228, .115), (.17, .15), (.10, .165), (.085, .17)])
ring('glow', '#46b4ff', [(.236, .074), (.239, .078), (.239, .084), (.236, .088)])
for i in range(3):
    a = i * math.tau / 3 + .5
    c = (.17 * math.cos(a), .17 * math.sin(a))
    tube('robot', 'paint', INK, [(RX + c[0] - .012 * math.sin(a), .024, c[1] + .012 * math.cos(a)), (RX + c[0] + .012 * math.sin(a), .024, c[1] - .012 * math.cos(a))], .024, 12)
for d in (-1, 1): put('paint', INK, (.09, .022, .012), 0, .060, d * .234, .004, joint='robot'); put('glow', '#8fd6ff', (.05, .006, .003), 0, .060, d * .2405, .001, joint='robot')
put('metal', '#4b555b', (.12, .07, .06), 0, .19, -.09, .010, joint='robot'); put('glow', '#5fe08a', (.05, .006, .003), 0, .205, -.1215, .001, joint='robot')
ring('metal', '#6a757c', [(.085, .16), (.085, .33), (.078, .34), (.062, .345)], n=28)
# 오르내리는 기둥은 머리에 붙어 함께 움직인다
ring('metal', '#c3cbcc', [(.056, .20), (.056, .515), (.050, .52)], 'robothead', 28)
ring('metal', '#3a4347', [(.055, .515), (.066, .52), (.066, .545), (.045, .55)], 'robothead', 24); ring('glow', '#46b4ff', [(.067, .529), (.069, .531), (.069, .535), (.067, .537)], 'robothead', 28)
# 팬·틸트 머리: 양옆에서 받치는 두 팔과 모터
put('metal', '#59636a', (.20, .035, .11), 0, .568, 0, .010)
for q in (-.092, .092): put('metal', '#e0e4e3', (.024, .15, .085), q, .645, -.01, .009); rod('metal', '#3a4347', [(q * 1.10, .685, -.01), (q * 1.28, .685, -.01)], .030, 24); rod('glow', '#46b4ff', [(q * 1.28, .685, -.01), (q * 1.285, .685, -.01)], .012, 16)
# 몸통과 렌즈
put('metal', '#565f65', (.135, .145, .25), 0, .688, -.075, .012); put('paint', '#23282b', (.115, .125, .05), 0, .686, -.222, .010)
for i in range(4): put('paint', INK, (.09, .004, .005), 0, .725 - i * .014, -.248, .001)
put('paint', '#30363a', (.135, .135, .16), 0, .692, .125, .014)
for d0, d1, rad, tone in ((.20, .222, .062, '#23282b'), (.222, .228, .058, '#8d979b'), (.228, .238, .054, INK)): rod('paint', tone, [(0, .692, d0), (0, .692, d1)], rad, 28)
rod('stage', '#24324a', [(0, .692, .236), (0, .692, .2405)], .046, 28)
# 머리 위: 구도를 재는 감지기
put('paint', '#2b3135', (.17, .040, .06), 0, .790, .02, .012); put('metal', '#59636a', (.05, .03, .05), 0, .768, .0, .004)
for q in (-.055, 0, .055): rod('paint', '#0b0e10', [(q, .790, .048), (q, .790, .053)], .012, 16); rod('glow', '#46b4ff' if q else '#9fe3ff', [(q, .790, .053), (q, .790, .0535)], .005, 10)
rod('paint', INK, [(.03, .65, -.245), (.05, .58, -.27), (.05, .50, -.18), (.04, .40, -.10)], .008, 8)
# 프롬프터: 비스듬한 유리와 검은 천막, 아래에 누운 화면
rb, rg = Batch(), Batch()
put('metal', '#3a4347', (.03, .012, .34), 0, .598, .27, .003); put('paint', INK, (.29, .022, .19), 0, .592, .36, .006); put('glow', '#c9dbe8', (.25, .002, .155), 0, .604, .36, .0005)
for s_ in (-1, 1): rb.add([at(s_ * .15, .60, .265), at(s_ * .15, .60, .45), at(s_ * .15, .80, .455), at(s_ * .13, .795, .255)], [(0, 1, 2, 3)], '#15181a', core=at(0, .7, .35))
rb.add([at(-.15, .80, .455), at(.15, .80, .455), at(.13, .795, .255), at(-.13, .795, .255)], [(0, 1, 2, 3)], '#15181a', core=at(0, .6, .35))
rg.add([at(-.135, .612, .435), at(.135, .612, .435), at(.135, .785, .29), at(-.135, .785, .29)], [(0, 1, 2, 3)], '#2b3b4c', core=at(0, .6, .2))
for i in range(5):                                                 # 유리에 비친 원고
    y, d = .762 - i * .028, .312 + i * .0235
    wide = (.21, .17, .22, .19, .12)[i]
    rg.add([at(-wide / 2, y - .006, d + .008), at(wide / 2, y - .006, d + .008), at(wide / 2, y + .006, d - .002), at(-wide / 2, y + .006, d - .002)], [(0, 1, 2, 3)], '#f4f8fb', core=at(0, y - .1, d - .2))
for q in (-.145, .145): rod('metal', '#8d979b', [(q, .60, .45), (q, .80, .455)], .005, 6)
rb.emit('robothead', 'paint'); rg.emit('robothead', 'glow')
# 켜짐등
put('lamp', '#ff3b30', (.085, .022, .020), 0, .822, -.03, .005); put('lamp', '#ff3b30', (.055, .016, .010), 0, .815, .452, .003); put('lamp', '#ff3b30', (.05, .02, .003), 0, .745, -.2505, .001)

# ---- 뒤쪽의 무인 부조정실: 여러 화면을 보는 벽과 의자 없는 조종대. 화면 그림은 src/control-room.js가 그린다.
wall(b, INK, 3.48, 8.12, .70, 2.40, 6.06, 6.14); wall(g, '#3f83ee', 3.48, 8.12, .675, .69, 6.05, 6.10); wall(g, '#3f83ee', 3.48, 8.12, 2.41, 2.425, 6.05, 6.10)
wall(b, '#343d43', 4.15, 7.45, .02, .40, 5.50, 5.90); wall(b, '#c9cecc', 4.02, 7.58, .40, .43, 5.24, 5.96)
wall(g, '#46b4ff', 4.15, 7.45, .385, .398, 5.485, 5.50)
for x in (4.3, 5.25, 6.35, 7.3): wall(m, STEEL, x - .02, x + .02, .02, .40, 5.44, 5.50)
b.add([(4.40, .43, 5.30), (7.20, .43, 5.30), (7.20, .60, 5.74), (4.40, .60, 5.74)], [(0, 1, 2, 3)], '#23282c', core=(5.8, 0, 5.6))
b.add([(4.40, .43, 5.74), (7.20, .43, 5.74), (7.20, .60, 5.74), (4.40, .60, 5.74)], [(0, 1, 2, 3)], '#1b2023', core=(5.8, .5, 5.5))
for x in (4.40, 7.20): b.add([(x, .43, 5.30), (x, .43, 5.74), (x, .60, 5.74)], [(0, 1, 2)], '#1b2023', core=(5.8, .45, 5.6))

# ---- 바닥 모니터와 벽의 안내 화면 틀
for x in (3.0, 8.6):
    q = .35 if x < U else -.35
    block('studio', 'paint', INK, (.86, .50, .05), (x, .46, 2.1), bevel=.012, rot=(-.16, math.pi + q, 0))
    tube('studio', 'metal', STEEL, [(x, .22, 2.12), (x, .02, 2.12)], .02, 6); lathe('studio', 'metal', STEEL, [(.18, .02), (.18, .04), (0, .05)], (x, 0, 2.12), n=16)
wall(b, INK, 10.46, 10.52, .62, 1.78, 1.55, 3.65)

# ---- 천장 조명 틀과 조명
for z in (-2.2, -.6, 1.0, 2.6, 4.2): tube('studio', 'metal', '#7d888d', [(1.0, 2.70, z), (10.56, 2.70, z)], .022, 6)
for x in (2.4, 4.7, 7.0, 9.3): tube('studio', 'metal', '#7d888d', [(x, 2.74, -3.6), (x, 2.74, 6.1)], .018, 6)
for z, tilt in ((1.0, .55), (2.6, .75), (-.6, .15)):
    for x in (2.0, 3.5, 5.0, 6.6, 8.1, 9.6):
        block('studio', 'metal', DARK, (.36, .09, .26), (x, 2.56, z), bevel=.015, rot=(tilt, 0, 0))
        block('studio', 'glow', '#fff6e4', (.31, .008, .21), (x, 2.56 - .048 * math.cos(tilt), z - .048 * math.sin(tilt)), bevel=.001, rot=(tilt, 0, 0))
        tube('studio', 'metal', DARK, [(x, 2.60, z), (x, 2.71, z)], .012, 5)
# 로비 쪽 문 위의 표시등 틀
wall(b, INK, .69, .75, 1.62, 1.98, 5.08, 6.22); wall(lamp, '#ff3b30', .682, .69, 1.67, 1.93, 5.86, 6.16)
for batch, look in ((b, 'paint'), (m, 'metal'), (g, 'glow'), (s, 'stage'), (lamp, 'lamp')): batch.emit('studio', look)
export('sky-studio.glb', reach=.7, dark=.4, samples=24, compress=True)
