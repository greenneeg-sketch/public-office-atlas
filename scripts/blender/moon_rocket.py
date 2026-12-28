"""취재차량과 헬기가 합체한 달 우주선(moon-rocket.glb).

실행: Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/moon_rocket.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/moon-rocket.glb assets/models/moon-rocket.glb
실물이 없는 상상의 우주선이다. 색은 SBS 취재차량과 헬기에서 가져왔다. 바닥(착륙 다리 끝)이 y=0, 위로 선다. 조각을 붙이고 다리를 펴는 일은 src/moon-ship.js가 한다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, export, hard, lathe, slab, tube

WHITE, NAVY, SKY, AMBER, DARK, STEEL, BLACK, SOOT = '#f1f3f1', '#005293', '#0086ce', '#f6ac00', '#222b31', '#97a3aa', '#0f1417', '#3a3f43'
# 날개·부스터·다리는 하나만 만들어 돌려 쓴다
begin({'nose': (0, 3.75, 0), 'hullR': (0, 2.2, 0), 'hullL': (0, 2.2, 0), 'ring': (0, 1.28, 0), 'engine': (0, 1.05, 0), 'fin': (0, 1.35, 0),
       'booster': (.86, 1.9, 0), 'leg': (.50, 1.12, 0), 'dish': (0, 3.02, -.60), 'pad': (0, 0, 0)},
      {'paint': (.30, .12, 0), 'steel': (.38, .6, 0), 'rubber': (.75, 0, 0), 'glass': (.08, .2, 0), 'glow': (.5, 0, 1)})
R = .62

# ---- 앞머리: 헬기의 조종석. 앞뒤로 둥근 유리창과 남색 띠
NOSE = [(R, 3.05), (.625, 3.14), (.615, 3.42), (.585, 3.72), (.525, 4.02), (.43, 4.32), (.30, 4.58), (.17, 4.76), (.075, 4.86)]
rel = lambda rows: [(r, h) for r, h in rows]
lathe('nose', 'paint', WHITE, rel(NOSE), (0, 0, 0), n=40, sharp=50)
lathe('nose', 'paint', NAVY, [(R + .008, 3.06), (.636, 3.14), (.634, 3.22), (.62, 3.225)], (0, 0, 0), n=40)
lathe('nose', 'paint', AMBER, [(.632, 3.24), (.634, 3.27), (.62, 3.275)], (0, 0, 0), n=40)
lathe('nose', 'steel', STEEL, [(.10, 4.80), (.085, 4.90), (.035, 4.95), (.022, 5.22), (.001, 5.24)], (0, 0, 0), n=16)
ball('nose', 'glow', '#ff5a3c', (0, 5.25, 0), .030, 6, 10)


def on_nose(a, y, out=0):
    r = np.interp(y, [h for _, h in NOSE], [q for q, _ in NOSE]) + out
    return (r * math.sin(a), y, r * math.cos(a))


for mid, wide, low, high in ((0, .62, 3.50, 4.22), (math.pi * .5, .30, 3.62, 4.02), (-math.pi * .5, .30, 3.62, 4.02)):
    n, m = 16, 10
    def edge(v):                                       # 모서리가 둥근 창
        return wide * (1 - abs(2 * v - 1) ** 3.4 * .42)
    pane = [on_nose(mid + (2 * i / n - 1) * edge(j / m), low + (high - low) * j / m, .012 + .016 * (1 - (2 * i / n - 1) ** 4) * (1 - (2 * j / m - 1) ** 4)) for j in range(m + 1) for i in range(n + 1)]
    hard('nose', 'glass', '#17343f', pane, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)], sharp=60)
    rim = [on_nose(mid - edge(j / m), low + (high - low) * j / m, .010) for j in range(m + 1)]
    rim += [on_nose(mid + (2 * i / n - 1) * edge(1), high, .010) for i in range(1, n)]
    rim += [on_nose(mid + edge(1 - j / m), high - (high - low) * j / m, .010) for j in range(m + 1)]
    rim += [on_nose(mid - (2 * i / n - 1) * edge(0), low, .010) for i in range(1, n)]
    tube('nose', 'paint', DARK, rim + rim[:2], .019, 6)
for s in (-.31, .31):                                  # 앞창을 나누는 살
    tube('nose', 'paint', DARK, [on_nose(s, y, .026) for y in np.linspace(3.51, 4.20, 9)], .012, 5)
for s in (-1, 1):                                      # 헬기에서 온 탐조등
    ball('nose', 'glow', '#fff3d2', on_nose(s * .82, 3.40, .02), .045, 7, 12)
    lathe('nose', 'steel', STEEL, [(.060, -.03), (.064, .03), (.050, .034)], on_nose(s * .82, 3.40, -.005), 'z', 14)

# ---- 몸통: 차를 감싸는 두 쪽. 옆면에 SBS 로고 자리를 비워 둔다
for joint, s in (('hullR', 1), ('hullL', -1)):
    n = 20
    def shell(rows, look, color, joint=joint, s=s):
        v = [(s * r * math.sin(i / n * math.pi), y, r * math.cos(i / n * math.pi)) for r, y in rows for i in range(n + 1)]
        f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(len(rows) - 1) for i in range(n)]
        hard(joint, look, color, v, [q if s > 0 else q[::-1] for q in f], sharp=40)
    shell([(R, 1.36), (R, 1.70), (R, 2.05), (R, 2.4), (R, 2.75), (R, 3.04)], 'paint', WHITE)
    shell([(R - .03, 3.04), (R - .03, 2.2), (R - .03, 1.36)], 'paint', DARK)
    shell([(R + .006, 1.38), (R + .010, 1.40), (R + .010, 1.60), (R + .006, 1.62)], 'paint', NAVY)
    shell([(R + .006, 1.64), (R + .008, 1.645), (R + .008, 1.685), (R + .006, 1.69)], 'paint', SKY)
    shell([(R + .006, 2.90), (R + .008, 2.905), (R + .008, 2.965), (R + .006, 2.97)], 'paint', NAVY)
    for a in (0, math.pi):                             # 맞물리는 이음매
        x, z = s * .02, math.cos(a) * (R + .004)
        block(joint, 'steel', STEEL, (.030, 1.60, .022), (x, 2.2, z), bevel=.005)
        for y in (1.55, 1.98, 2.42, 2.85):
            block(joint, 'paint', AMBER, (.060, .11, .030), (s * .035, y, z), bevel=.008)
    for a, y in ((.62, 2.62), (2.52, 2.62)):           # 둥근 창
        c = (s * R * math.sin(a), y, R * math.cos(a))
        tilt = [(math.cos(t), math.sin(t)) for t in np.arange(20) / 20 * math.tau]
        ux, uz = s * math.cos(a), -math.sin(a)
        ring = [(c[0] * 1.012 + ux * .105 * p, c[1] + .105 * q, c[2] * 1.012 + uz * .105 * p) for p, q in tilt]
        hard(joint, 'glass', '#ffd98e' if a < 1 else '#17343f', [*ring, (c[0] * 1.03, c[1], c[2] * 1.03)], [(i, (i + 1) % 20, 20) for i in range(20)], sharp=60)
        tube(joint, 'steel', STEEL, ring + ring[:2], .020, 6)
    for y in (2.02, 2.08, 2.14):                       # 환기구
        a = 2.45
        block(joint, 'paint', DARK, (.16, .022, .018), (s * R * math.sin(a), y, R * math.cos(a)), bevel=.004, rot=(0, s * a, 0))

# ---- 아래 고리: 차의 바퀴 네 개가 그대로 드러난다
lathe('ring', 'paint', DARK, [(.60, 1.13), (.655, 1.16), (.665, 1.24), (.655, 1.345), (.60, 1.36)], (0, 0, 0), n=40)
lathe('ring', 'paint', AMBER, [(.664, 1.225), (.673, 1.232), (.673, 1.262), (.664, 1.27)], (0, 0, 0), n=40)
for i in range(4):
    a = math.pi / 4 + i * math.pi / 2
    at = (math.sin(a) * .665, 1.245, math.cos(a) * .665)
    # 옆을 보고 선 바퀴
    k = 18
    rows = [(.135, -.02), (.150, .0), (.150, .05), (.130, .07), (.078, .072), (.070, .058), (.001, .058)]
    out, side = np.array([math.sin(a), 0, math.cos(a)]), np.array([math.cos(a), 0, -math.sin(a)])
    v = [np.array(at) + out * h + side * r * math.cos(t) + np.array([0, r * math.sin(t), 0]) for r, h in rows for t in np.arange(k) / k * math.tau]
    f = lambda j0, j1: [(j * k + q, j * k + (q + 1) % k, (j + 1) * k + (q + 1) % k, (j + 1) * k + q) for j in range(j0, j1) for q in range(k)]
    hard('ring', 'rubber', '#23272a', v[:4 * k + k], f(0, 4), sharp=40)
    hard('ring', 'steel', '#c6ced1', v[4 * k:], f(0, 2), sharp=30)

# ---- 엔진: 차의 제트엔진과 부스터가 모인 다섯 노즐
lathe('engine', 'steel', SOOT, [(.58, 1.14), (.56, 1.05), (.42, .97), (.001, .96)], (0, 0, 0), n=32)
for i in range(5):
    a, far = i * math.pi / 2 + math.pi / 4, 0 if i == 4 else .33
    x, z, k = math.sin(a) * far, math.cos(a) * far, 1.25 if i == 4 else .92
    rows = [(.070, 1.00), (.066, .93), (.085, .86), (.128, .74), (.158, .60), (.166, .56), (.150, .56), (.118, .72), (.060, .86), (.001, .88)]
    lathe('engine', 'steel', '#7d868b', [(r * k, 1 - (1 - h) * k) for r, h in rows[:6]], (x, 0, z), n=20)
    lathe('engine', 'glow', '#ff9a4a', [(r * k * .99, 1 - (1 - h) * k) for r, h in rows[6:]], (x, 0, z), n=20)
    for h in (.80, .68):
        r = np.interp(h, [.56, .60, .74, .86], [.166, .158, .128, .085])
        lathe('engine', 'steel', STEEL, [(r * k, 1 - (1 - h) * k - .008), (r * k + .012, 1 - (1 - h) * k), (r * k, 1 - (1 - h) * k + .008)], (x, 0, z), n=20)
for i in range(6):
    a = i * math.pi / 3
    tube('engine', 'steel', '#b98a4f', curve([(math.sin(a) * .50, 1.10, math.cos(a) * .50), (math.sin(a) * .46, .99, math.cos(a) * .46), (math.sin(a + .3) * .30, .95, math.cos(a + .3) * .30)], 5), .018, 6)

# ---- 꼬리날개: 헬기의 회전날개를 접은 모양
fin = [(.60, 1.30), (.66, 2.02), (.98, 1.62), (1.30, .92), (1.33, .62), (1.20, .60), (.92, .95)]
slab('fin', 'paint', WHITE, fin, -.026, .026, 'z', bevel=.014)
slab('fin', 'paint', NAVY, [(1.10, 1.36), (1.302, .925), (1.334, .62), (1.20, .60), (1.02, .84)], -.030, .030, 'z', bevel=.008)
slab('fin', 'paint', AMBER, [(1.035, 1.50), (1.10, 1.36), (1.02, .84), (.965, .905)], -.0295, .0295, 'z', bevel=.006)
tube('fin', 'steel', STEEL, [(.64, 1.96, 0), (.63, 1.34, 0)], .034, 8)

# ---- 곁 부스터
at = (.86, 0, 0)
lathe('booster', 'paint', WHITE, [(.17, 1.16), (.185, 1.22), (.185, 2.24), (.165, 2.42), (.115, 2.58), (.045, 2.69), (.001, 2.71)], at, n=24)
lathe('booster', 'paint', SKY, [(.188, 2.10), (.191, 2.105), (.191, 2.215), (.188, 2.22)], at, n=24)
lathe('booster', 'paint', NAVY, [(.188, 1.24), (.191, 1.245), (.191, 1.40), (.188, 1.405)], at, n=24)
lathe('booster', 'steel', SOOT, [(.17, 1.17), (.10, 1.12), (.085, 1.05), (.125, .92), (.145, .82), (.130, .82), (.10, .96), (.001, 1.02)], at, n=20)
for y in (1.44, 2.02):
    block('booster', 'steel', STEEL, (.16, .06, .10), (.68, y, 0), bevel=.014)

# ---- 착륙 다리(펴진 모습)
tube('leg', 'steel', '#c9d0d2', [(.50, 1.12, 0), (1.02, .10, 0)], .040, 10)
tube('leg', 'steel', STEEL, [(.50, 1.12, 0), (.79, .55, 0)], .058, 10)
for s in (-1, 1):
    tube('leg', 'steel', STEEL, [(.52, .98, s * .20), (.88, .38, 0)], .020, 7)
lathe('leg', 'steel', '#8d979b', [(.20, 0), (.215, .02), (.20, .045), (.07, .085), (.001, .09)], (1.04, 0, 0), n=22)

# ---- 중계 접시: 차의 위성 안테나
P = 'dish'
tube(P, 'steel', STEEL, [(0, 3.02, -.58), (0, 3.08, -.78)], .032, 8)
v, n, m = [], 24, 6
tilt = .5
for j in range(m + 1):
    r = .34 * j / m
    for i in range(n):
        a = i / n * math.tau
        x, y, z = r * math.cos(a), r * math.sin(a), -.10 * (j / m) ** 2
        v.append((x, 3.10 + y * math.cos(tilt) - z * math.sin(tilt), -.80 + z * math.cos(tilt) + y * math.sin(tilt)))
f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)]
hard(P, 'paint', WHITE, v, f, sharp=60)
hard(P, 'paint', '#dfe5e6', np.array(v) + (0, .006, .012), [q[::-1] for q in f], sharp=60)
hub = np.array((0, 3.10 + .26 * math.sin(tilt), -.80 - .26 * math.cos(tilt)))
for i in (0, 8, 16):
    tube(P, 'steel', STEEL, [v[5 * n + i], tuple(hub)], .009, 5)
ball(P, 'paint', AMBER, tuple(hub), .040, 7, 10)

# ---- 발사대: 옥상에서 솟는 받침
P = 'pad'
lathe(P, 'steel', '#59646a', [(1.72, -.30), (1.72, -.02), (1.66, .05), (.92, .05), (.86, .0), (.86, -.30)], (0, 0, 0), n=8 * 6, sharp=30)
lathe(P, 'rubber', '#1c2124', [(.88, -.12), (.001, -.13)], (0, 0, 0), n=32)
for i in range(16):
    a = i / 16 * math.tau
    c = '#f6ac00' if i % 2 else '#22282b'
    ps = [(r * math.sin(a + d), .056, r * math.cos(a + d)) for r, d in ((1.46, -.19), (1.62, -.19), (1.62, .19), (1.46, .19))]
    hard(P, 'paint', c, [*ps, *[(x, .03, z) for x, _, z in ps]], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
for i in range(8):
    a = (i + .5) / 8 * math.tau
    ball(P, 'glow', '#ffd27a', (1.30 * math.sin(a), .065, 1.30 * math.cos(a)), (.055, .030, .055), 6, 10)
for i in range(4):
    a = i * math.pi / 2 + math.pi / 4
    x, z = math.sin(a), math.cos(a)
    block(P, 'steel', '#7b868b', (.16, .62, .16), (1.42 * x, .32, 1.42 * z), top=(.7, .7), bevel=.02, rot=(0, a, 0))
    tube(P, 'steel', '#c9d0d2', [(1.42 * x, .58, 1.42 * z), (.80 * x, .92, .80 * z)], .045, 8)
    ball(P, 'paint', AMBER, (.80 * x, .92, .80 * z), .070, 8, 12)

if __name__ == '__main__':
    export('moon-rocket.glb', reach=.5, dark=.45, samples=24, apart=True, compress=True)
