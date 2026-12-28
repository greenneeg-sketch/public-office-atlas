"""하늘섬과 SBS 목동 사옥 겉모습(sky-island.glb).

실행: Blender --background --python scripts/blender/sky_island.py   (끝나면 sky_far.py도 돌려 먼 모습을 맞춘다)
좌표는 src/sky-plan.js와 같다. 윗면이 y=0, 정문(실제 동쪽)이 +z, 사무동(실제 남쪽)이 -x, 스튜디오동(실제 북쪽)이 +x다.
크기는 실제의 1/3이다. 한국강구조학회지 2003년 9월호 「SBS 신사옥의 구조설계」의 치수를 따랐다:
사무동 24.3x56.7m(양끝 코어 7.5m, 가운데 무주공간 40.5m, 기준층 4.62m), 스튜디오동 33.75x72.9m 높이 36.96m,
아트리움 폭 21.6m 깊이 24.3m 앞벽 높이 47.5m, 사무동 동쪽 밖의 유리 승강기 통로, 옥상 동쪽 가운데의 철탑.
겉 마감은 SBS 사사 157~160쪽과 건축공간연구원 AURUM의 외관 사진을 보고 정했다. 스튜디오동의 앞뒤 위치는 자료에 없어 가운데를 맞췄다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import block, Batch, _object, ball, begin, curve, export, hard, lathe, mix, rgb, smooth, soften, tube
from texture import noise

ROOFTOP = (-10.35, 34, -3)                                     # 압축된 좌표는 기준점에서 멀수록 거칠다. 옥상은 기준점을 옥상에 둔다
begin({'roof': ROOFTOP, 'topfine': ROOFTOP} | {n: (0, 0, 0) for n in ('land', 'tower', 'studio', 'atrium', 'garden', 'tree', 'islet0', 'islet1', 'islet2', 'dish', 'fine')},
      {'stone': (.92, 0, 0), 'panel': (.5, .1, 0), 'concrete': (.9, 0, 0), 'paint': (.55, 0, 0), 'wood': (.6, 0, 0), 'metal': (.36, .45, 0), 'leaf': (.85, 0, 0), 'glass': (.1, 0, 1), 'clear': (.05, 0, 1), 'glow': (.5, 0, 1)})
rng = np.random.default_rng(22)
F, H, SH = 1.545, 34.0, 12.3                                   # 층 높이, 사무동 높이, 스튜디오동 높이
WHITE, SILVER, STEEL, DARK, TEAL = '#e9edeb', '#c9d0d0', '#a9b4b7', '#3a4347', '#5f9c98'
STONE, GRASS = '#b9ae98', '#6f9a4c'


def wall(b, color, x0, x1, y0, y1, z0, z1, **kw):
    b.box(color, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)


near = 'fine'
fp, fd = Batch(), Batch()                                      # 가까이에서만 보이는 잔손질(sky-fine.glb): 판과 쇠붙이


# ---- 섬: 윗면, 아치 옹벽, 아래 테라스, 거꾸로 선 바위산
N = 160
ANG = np.arange(N) / N * math.tau
CX, CZ = 0, 3


def rim(a, r=25.0):
    return r * (1 + .035 * np.sin(3 * a + .6) + .022 * np.sin(5 * a + 2.1) + .012 * np.sin(9 * a))


def ring_mesh(joint, look, rings, color, close=(False, False)):
    """rings: (반지름 배열, 높이 배열). 안에서 밖으로, 위에서 아래로 잇는다."""
    v = []
    for r, y in rings:
        r, y = np.broadcast_to(r, N), np.broadcast_to(y, N)
        v += np.stack([CX + r * np.cos(ANG), y, CZ + r * np.sin(ANG)], 1).tolist()
    m = len(rings)
    f = [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(m - 1) for i in range(N)]
    if close[0]: f.append(tuple(range(N)))
    if close[1]: f.append(tuple((m - 1) * N + i for i in range(N)))
    return soften(_object(joint, look, v, f), color)


def turf(p, n):
    k = noise(p, 3.2, 3, 3)
    c = mix(np.tile(rgb(GRASS), (len(p), 1)), rgb('#8fb05a'), smooth(k, -.2, .5))
    return mix(c, rgb('#557f3d'), smooth(noise(p, .8, 8, 2), .15, .6) * .5)


R = rim(ANG)
T = R + 3.1 + .35 * np.sin(4 * ANG + 1)
ring_mesh('land', 'leaf', [(R * k, 0) for k in (.02, .2, .4, .55, .7, .82, .92, .975)] + [(R * .995, -.05), (R * 1.004, -.22)], turf, (True, False))
ring_mesh('land', 'leaf', [(R * .97, -3.1), (R + 1.0, -3.08), (T - .7, -3.12), (T - .15, -3.2), (T + .02, -3.5)], turf)

depth = [0, .04, .10, .18, .28, .40, .52, .64, .76, .87, .95, 1]
rows = []
for d in depth:
    wide = (1 - d) ** .62 if d < 1 else .02
    bump = np.array([noise(np.stack([np.cos(ANG) * 9 * max(wide, .1), np.full(N, d * 13), np.sin(ANG) * 9 * max(wide, .1)], 1).astype('f'), s, 11 + i, 2) for i, s in enumerate((3.4, 1.2))])
    spur = np.abs(np.sin(ANG * 7 + 1.3 * np.sin(ANG * 2 + d * 5)))                # 세로로 갈라진 골
    soft = min(1, d * 5)
    rows.append((T * wide * (1 + soft * (.13 * bump[0] + .07 * bump[1] - .07 * spur)) + .02 - .3 * (1 - soft), -3.45 - 13 * d + 1.1 * bump[1] * (d > .02)))


def rock(p, n):
    k = noise(p * np.array([1, 2.6, 1], 'f'), 2.2, 5, 3)
    c = mix(np.tile(rgb('#8d8069'), (len(p), 1)), rgb('#b7a88a'), smooth(k, -.25, .4))
    c = mix(c, rgb('#5d5546'), smooth(noise(p, .9, 9, 2), .1, .6) * .7)
    c = mix(c, rgb('#5f7f45'), smooth(noise(p, 1.6, 14, 2) + (p[:, 1] + 6) * .16, .15, .6) * .85)   # 위쪽은 이끼
    return c * (.62 + .38 * smooth(p[:, 1], -19, -4))[:, None]


ring_mesh('land', 'stone', rows, rock, (False, True))
# 바위 끝에 매달린 작은 봉우리들
for i in range(26):
    a, k = rng.uniform(0, math.tau), rng.uniform(.18, .82)
    x, z = CX + 26 * k * math.cos(a), CZ + 26 * k * math.sin(a)
    top, long, wide = -3.45 - 13 * (1 - k ** 1.6) + 1.6, rng.uniform(2.2, 5), rng.uniform(.8, 1.9)
    m = 9
    v = [(x + wide * s * (1 + .25 * math.sin(j * 2.4 + i)) * math.cos(j / m * math.tau), top - long * t, z + wide * s * (1 + .25 * math.cos(j * 3.1 + i)) * math.sin(j / m * math.tau))
         for t, s in ((0, 1.15), (.3, .9), (.62, .5), (1, .04)) for j in range(m)]
    f = [(q * m + j, q * m + (j + 1) % m, (q + 1) * m + (j + 1) % m, (q + 1) * m + j) for q in range(3) for j in range(m)] + [tuple(3 * m + j for j in range(m)), tuple(range(m))]
    soften(_object('land', 'stone', v, f), rock)

# 옹벽: 돌기둥 사이 아치가 이어진 회랑
b, arches = Batch(), 72
for i in range(arches):
    a0, a1 = i / arches * math.tau, (i + 1) / arches * math.tau
    p0, p1 = [np.array([CX + rim(a) * math.cos(a), CZ + rim(a) * math.sin(a)]) * 1 for a in (a0, a1)]
    mid, way = (p0 + p1) / 2, p1 - p0
    w = np.linalg.norm(way); way /= w
    out = np.array([way[1], -way[0]])
    out *= np.sign(out @ (mid - (CX, CZ)))
    turn = math.atan2(out[0], out[1])
    tone = [STONE, '#c4b9a2', '#aca189'][rng.integers(3)]
    at = lambda u, n, y: (mid[0] + way[0] * u + out[0] * n, y, mid[1] + way[1] * u + out[1] * n)
    b.box(tone, (.34, 3.1, .5), at(-w / 2, .1, -1.6), turn)
    b.box('#cfc5b0', (.46, .16, .62), at(-w / 2, .12, -.95), turn)
    b.box('#cdc3ad', (w + .04, .26, .62), at(0, .1, -.02), turn)                    # 난간 밑돌
    half, spring, m = w / 2 - .17, -.95, 8
    ring = [(half * math.cos(t), spring + min(half, .72) * math.sin(t)) for t in np.linspace(0, math.pi, m + 1)]
    for (u0, y0), (u1, y1) in zip(ring, ring[1:]):
        q = [at(u, n, y) for n in (.0, .24) for u, y in ((u0, y0), (u0, -.12), (u1, -.12), (u1, y1))]
        b.add(q, [(4, 5, 6, 7), (0, 4, 7, 3)], tone)
    q = [at(u, -.5, y) for u, y in ((-half, -3.1), (half, -3.1), (half, -.1), (-half, -.1))]
    b.add(q, [(0, 1, 2, 3)], '#5a5347', core=at(0, -2, -1.5))
    if i % 5:                                                                        # 담쟁이
        for _ in range(9):
            u, y, s = rng.uniform(-w / 2, w / 2), -rng.uniform(0, 1) ** 2 * 2.6, rng.uniform(.10, .24)
            q = [at(u + dx * s, .34 + rng.uniform(0, .1), y + dy * s) for dx, dy in ((-1, 0), (0, -1.2), (1, 0), (0, .8))]
            b.add(q, [(0, 1, 2, 3)], ['#5c8440', '#7aa04c', '#48703a'][rng.integers(3)], core=at(u, -1, y))
for i in range(arches * 2):                                                          # 난간 동자기둥과 손잡이
    a = i / (arches * 2) * math.tau
    front = abs(math.atan2(math.sin(a - math.pi / 2), math.cos(a - math.pi / 2)))
    x, z = CX + rim(a, 24.9) * math.cos(a), CZ + rim(a, 24.9) * math.sin(a)
    b.box('#d3cab6', (.13, .42, .13), (x, .31, z), -a)
    a1 = (i + 1) / (arches * 2) * math.tau
    x1, z1 = CX + rim(a1, 24.9) * math.cos(a1), CZ + rim(a1, 24.9) * math.sin(a1)
    b.box('#d3cab6', (.17, .09, math.hypot(x1 - x, z1 - z) + .05), ((x + x1) / 2, .55, (z + z1) / 2), math.atan2(x1 - x, z1 - z))
b.emit('land', 'stone')

# ---- 마당과 진입로. 사진의 회색 판석
b = Batch()
for i in range(-9, 6):
    for j in range(0, 18):
        x, z = -2.7 + i * .98 + 1.5, 6.9 + j * .98
        if math.hypot(x - CX, z - CZ) > 23.4 or (abs(x + 2.7) > 2.6 and z > 12.6): continue
        b.box(['#c3c3bc', '#b8b9b3', '#cdccc4'][rng.integers(3)], (.955, .05, .955), (x, .005, z), skip=(2,))
for i in range(26):                                                                  # 물도랑 덮개와 점자블록
    wall(fp, '#5a6163', -5.55 + i * .222, -5.36 + i * .222, .02, .034, 8.78, 8.92, skip=(2,))
for i in range(2):
    x = [-4.275, -1.125][i]
    for j in range(4):
        wall(fp, '#d9b23a', x - .5 + j * .25 + .004, x - .25 + j * .25 - .004, .02, .038, 7.55, 7.8, skip=(2,))
        for q in range(9): fp.box('#e3c04e', (.03, .012, .03), (x - .5 + j * .25 + .05 + (q % 3) * .075, .043, 7.6 + (q // 3) * .075), skip=(2,))
wall(b, '#a5a59d', -7.4, 2.0, -.06, .014, 6.4, 24.4, skip=(2,)); wall(b, '#b2b1a9', -15.2, 13.8, -.06, .012, -13.8, 13.0, skip=(2,))                    # 건물 둘레 판석
b.emit('garden', 'stone')


def fan(x, y, z, r_=.3):
    """위로 바람을 내는 실외기 팬: 테두리, 날개, 철망."""
    lathe(near, 'metal', '#9aa4a6', [(r_, 0), (r_ + .03, 0), (r_ + .03, .10), (r_, .10), (r_, 0)], (x, y, z), n=24)
    lathe(near, 'metal', '#2a3032', [(r_, .01), (0, .01)], (x, y, z), n=24)
    blades = Batch()
    for q in range(5): blades.box('#5d686b', (r_ * .9, .012, .11), (x + r_ * .48 * math.cos(q * math.tau / 5), y + .045, z + r_ * .48 * math.sin(q * math.tau / 5)), -q * math.tau / 5)
    blades.emit(near, 'metal')
    for k in (.35, .65, .95): lathe(near, 'metal', '#c3cbca', [(r_ * k - .005, .095), (r_ * k + .005, .095), (r_ * k, .105), (r_ * k - .005, .095)], (x, y, z), n=24)
    for q in range(3): tube(near, 'metal', '#c3cbca', [(x - r_ * math.cos(q * 1.047), y + .1, z - r_ * math.sin(q * 1.047)), (x + r_ * math.cos(q * 1.047), y + .1, z + r_ * math.sin(q * 1.047))], .005, 4)


def cooler(b, x0, x1, y, h, z0, z1, fans):
    """공조기: 받침, 옆 루버, 점검문, 위쪽 팬."""
    wall(fd, DARK, x0 + .05, x1 - .05, y, y + .08, z0 + .05, z1 - .05)
    wall(b, '#cfd4d1', x0, x1, y + .08, y + h, z0, z1)
    for k in range(int((h - .3) / .065)):
        for x, way in ((x0, -1), (x1, 1)): wall(fd, '#7d888a', min(x, x + way * .015), max(x, x + way * .015), y + .18 + k * .065, y + .21 + k * .065, z0 + .1, z1 - .1)
    for z, way in ((z0, -1), (z1, 1)):
        wall(fp, '#dfe3e0', x0 + .08, (x0 + x1) / 2 - .02, y + .14, y + h - .08, min(z, z + way * .012), max(z, z + way * .012)); wall(fp, '#dfe3e0', (x0 + x1) / 2 + .02, x1 - .08, y + .14, y + h - .08, min(z, z + way * .012), max(z, z + way * .012))
        wall(fd, DARK, (x0 + x1) / 2 - .10, (x0 + x1) / 2 - .06, y + h * .5, y + h * .5 + .12, min(z, z + way * .03), max(z, z + way * .03))
    for x, z, r_ in fans: fan(x, y + h, z, r_)


# ---- 사무동
X0, X1, Z0, Z1 = -14.4, -6.3, -9.9, 9.0
BAY = 2.5                                                                            # 양끝 흰 칸의 폭
b, g, d, s = Batch(), Batch(), Batch(), Batch()
for x, face in ((X0, -1), (X1, 1)):                                                  # 긴 두 면: 가운데 유리 커튼월과 양끝 흰 틀
    inset = x - face * .10
    a, c = min(inset, inset - face * .02), max(inset, inset - face * .02)
    out = (0,) if face > 0 else (1,)                                                  # 안쪽 면은 만들지 않아 안에서는 밖이 보인다
    if face < 0: wall(g, TEAL, a, c, 3.1, H - .2, Z0 + BAY, Z1 - BAY, skip=out)
    else:                                                                             # 7층은 구름다리로 나가는 문을 비운다
        for y0, y1, z0, z1 in ((3.1, 6 * F, Z0 + BAY, Z1 - BAY), (7 * F, H - .2, Z0 + BAY, Z1 - BAY), (6 * F, 7 * F, Z0 + BAY, 1.95), (6 * F, 7 * F, 2.85, Z1 - BAY)):
            wall(g, TEAL, a, c, y0, y1, z0, z1, skip=out)
    for z0, z1 in ((Z0, Z0 + BAY), (Z1 - BAY, Z1)):
        wall(g, TEAL, min(x, x - face * .1), max(x, x - face * .1), .2, H - .3, z0 + .12, z1 - .12)
        for k in range(23):
            wall(b, WHITE, min(x - face * .1, x + face * .07), max(x - face * .1, x + face * .07), k * F - .02, k * F + .42, z0, z1)
        for k in range(22):
            for q in range(1, 3): wall(fd, '#d5dbda', min(x - face * .1, x + face * .015), max(x - face * .1, x + face * .015), k * F + .42, (k + 1) * F - .02, z0 + (z1 - z0) * q / 3 - .022, z0 + (z1 - z0) * q / 3 + .022)
            for y in (k * F + .425, (k + 1) * F - .035): wall(fd, DARK, min(x - face * .1, x + face * .02), max(x - face * .1, x + face * .02), y - .008, y + .014, z0 + .24, z1 - .24)
            wall(fd, '#d5dbda', min(x - face * .1, x + face * .015), max(x - face * .1, x + face * .015), k * F + 1.10, k * F + 1.13, z0 + .24, z1 - .24)
            wall(fp, '#f3f5f3', min(x - face * .1, x + face * .10), max(x - face * .1, x + face * .10), k * F + .395, k * F + .425, z0 + .2, z1 - .2)
        for z in (z0 + .11, z1 - .11):
            wall(b, WHITE, min(x - face * .1, x + face * .12), max(x - face * .1, x + face * .12), 0, H + .25, z - .13, z + .13)
    for k in range(2, 23):                                                           # 층마다 얇은 차양
        if not (face > 0 and k < 10):
            wall(d, STEEL, min(x - face * .1, x + face * .10), max(x - face * .1, x + face * .10), k * F - .03, k * F + .03, Z0 + BAY, Z1 - BAY)
            wall(fd, '#d5dbda', min(x + face * .10, x + face * .125), max(x + face * .10, x + face * .125), k * F - .012, k * F + .045, Z0 + BAY, Z1 - BAY)
            for i in range(14): wall(fd, '#8f9a9d', min(x - face * .1, x + face * .10), max(x - face * .1, x + face * .10), k * F - .075, k * F - .03, math.ceil(Z0 + BAY) + i - .010, math.ceil(Z0 + BAY) + i + .010)
    for z in np.arange(math.ceil(Z0 + BAY), Z1 - BAY, 1.0):                             # 커튼월의 세로 알루미늄 날
        for lo, hi in ((10 * F if face > 0 else 3.25, 12 * F + .1), (14 * F + .2, H - .35)):
            wall(fd, '#d5dbda', min(x - face * .1, x - face * .015), max(x - face * .1, x - face * .015), lo, hi, z - .014, z + .014)
    y0, y1 = 12 * F, 14 * F                                                          # 13·14층 회의 공간: 안으로 들인 발코니
    wall(b, '#7f8a8c', min(x - face * .1, x + face * .02), max(x - face * .1, x + face * .02), y0 + .10, y0 + .45, Z0 + BAY, Z1 - BAY)
    for i in range(5):
        z = Z0 + BAY + (Z1 - Z0 - 2 * BAY) * i / 4
        wall(b, WHITE, min(x - face * .1, x + face * .14), max(x - face * .1, x + face * .14), y0 - .1, y1 + .1, z - .11, z + .11)
    wall(b, WHITE, min(x - face * .1, x + face * .14), max(x - face * .1, x + face * .14), y1 - .1, y1 + .2, Z0 + BAY, Z1 - BAY)
    wall(b, WHITE, min(x - face * .1, x + face * .10), max(x - face * .1, x + face * .10), H - .35, H + .25, Z0, Z1)
for z, face in ((Z0, -1), (Z1, 1)):                                                  # 좁은 두 면: 흰 틀 두 줄과 가운데 깊은 틈, 검은 차양
    mid = (X0 + X1) / 2
    if face > 0:                                                                     # 동쪽은 틈 대신 승강기 통로로 이어진다
        for x0, x1 in ((mid - 1.15, mid - .62), (mid + .62, mid + 1.15)): wall(g, TEAL, x0, x1, .2, H - .3, z - .1, z)
    for x0, x1 in ((X0, mid - 1.15), (mid + 1.15, X1)):
        wall(g, TEAL, x0 + .1, x1 - .1, .2, H - .3, min(z, z - face * .1), max(z, z - face * .1))
        for k in range(23):
            wall(b, WHITE, x0, x1, k * F - .02, k * F + .42, min(z - face * .1, z + face * .07), max(z - face * .1, z + face * .07))
        for k in range(22):
            wall(fd, '#d5dbda', (x0 + x1) / 2 - .022, (x0 + x1) / 2 + .022, k * F + .42, (k + 1) * F - .02, min(z - face * .1, z + face * .015), max(z - face * .1, z + face * .015))
            for y in (k * F + .425, (k + 1) * F - .035): wall(fd, DARK, x0 + .25, x1 - .25, y - .008, y + .014, min(z - face * .1, z + face * .02), max(z - face * .1, z + face * .02))
            wall(fp, '#f3f5f3', x0 + .2, x1 - .2, k * F + .395, k * F + .425, min(z - face * .1, z + face * .10), max(z - face * .1, z + face * .10))
        for x in (x0 + .12, x1 - .12):
            wall(b, SILVER, x - .14, x + .14, 0, H + .25, min(z - face * .1, z + face * .14), max(z - face * .1, z + face * .14))
    if face > 0: continue
    back = z - face * 1.25
    wall(g, '#6fa9a4', mid - 1.1, mid + 1.1, 0, H, min(back, back - face * .05), max(back, back - face * .05))
    for x in (mid - 1.1, mid + 1.1):
        wall(b, '#d7dcda', x - .06, x + .06, 0, H, min(z, back), max(z, back))
    for k in range(1, 23):
        y = k * F
        wall(d, DARK, mid - 1.28, mid + 1.28, y - .05, y + .05, min(back, z + face * .42), max(back, z + face * .42))
        wall(d, DARK, mid - 1.28, mid + 1.28, y + .05, y + .10, min(z + face * .34, z + face * .42), max(z + face * .34, z + face * .42))
        wall(s, '#9fc4c0', mid - 1.05, mid + 1.05, y + .06, y + .48, min(z + face * .20, z + face * .22), max(z + face * .20, z + face * .22))
# 누드 엘리베이터: 동쪽으로 내민 유리 통로
EX, EW, E1 = (X0 + X1) / 2, .66, Z1 + 2.4
ev = Batch()
for x in (EX - EW, EX + EW):
    ev.add([(x, .05, Z1), (x, .05, E1), (x, H + 2.2, E1), (x, H + 2.2, Z1)], [(0, 1, 2, 3)], '#a9d2cc', core=(EX, 10, Z1 + 1))
    for z in (Z1 + 1.06, E1): tube('tower', 'metal', SILVER, [(x, 0, z), (x, H + 2.2, z)], .055, 8)
ev.add([(EX - EW, .05, E1), (EX + EW, .05, E1), (EX + EW, H + 2.2, E1), (EX - EW, H + 2.2, E1)], [(0, 1, 2, 3)], '#a9d2cc', core=(EX, 10, Z1))
ev.emit('tower', 'clear')
for k in range(1, 23):
    for x in (EX - EW, EX + EW): wall(d, STEEL, x - .03, x + .03, k * F - .05, k * F + .05, Z1, E1)
    wall(d, STEEL, EX - EW, EX + EW, k * F - .05, k * F + .05, E1 - .03, E1 + .03)
wall(b, SILVER, EX - EW - .08, EX + EW + .08, H + 2.2, H + 2.4, Z1 - .1, E1 + .08)
wall(b, '#cfc7b8', X0 + .3, X1 - .14, 0, 3.05, Z0 + .3, -.13)                          # 1층 안쪽 벽. 앞쪽은 유리를 두른 로비다
wall(s, '#a9d2cc', X0 + .04, X0 + .08, 0, 3.1, Z0 + BAY, Z1 - BAY); wall(b, WHITE, X0, X0 + .2, 3.0, 3.25, Z0 + BAY, Z1 - BAY)
b.emit('tower', 'panel'); g.emit('tower', 'glass'); d.emit('tower', 'metal'); s.emit('tower', 'clear')

# ---- 옥상
low_fine, near = (fp, fd), 'topfine'
b, d, fp, fd = Batch(), Batch(), Batch(), Batch()
roof = Batch()
wall(roof, '#a9aca6', X0 + .05, X1 - .05, H - .25, H - .05, Z0 + .05, Z1 - .05)         # 옥상 바닥: 받침 위의 판석. 가까이 붙이면 압축할 때 겹쳐 지글거린다
for i in range(13):
    for j in range(31):
        x, z = X0 + .13 + i * .6, Z0 + .13 + j * .6
        wall(roof, ['#b9bcb6', '#b1b4ae', '#c0c2bb'][rng.integers(3)], x + .008, min(x + .592, X1 - .12), H - .02, H, z + .008, z + .592, skip=(0, 1, 2, 4, 5))
roof.emit('roof', 'stone')
for x0, x1, z0, z1 in ((X0 - .03, X1 + .03, Z0 - .03, Z0 + .15), (X0 - .03, EX - .65, Z1 - .15, Z1 + .03), (EX + .65, X1 + .03, Z1 - .15, Z1 + .03), (X0 - .03, X0 + .15, Z0, Z1), (X1 - .15, X1 + .03, Z0, Z1)):
    wall(d, SILVER, x0, x1, H + .32, H + .345, z0, z1)                                  # 난간벽 덮개와 안전 난간
for x in (X0 + .06, X1 - .06):
    for y in (H + .5, H + .66): tube('topfine', 'metal', SILVER, [(x, y, Z0 + .06), (x, y, Z1 - .06)], .014, 6)
    for i in range(20): wall(fd, SILVER, x - .012, x + .012, H + .34, H + .66, Z0 + .06 + i * (Z1 - Z0 - .12) / 19 - .012, Z0 + .06 + i * (Z1 - Z0 - .12) / 19 + .012)
wall(b, '#dfe3e0', X0, X1, H, H + .32, Z0, Z0 + .12); wall(b, '#dfe3e0', X0, EX - .65, H, H + .32, Z1 - .12, Z1); wall(b, '#dfe3e0', EX + .65, X1, H, H + .32, Z1 - .12, Z1)
wall(b, '#dfe3e0', X0, X0 + .12, H, H + .32, Z0, Z1); wall(b, '#dfe3e0', X1 - .12, X1, H, H + .32, Z0, Z1)
# 옥상 철제 차양과 기계실
wall(b, '#7b8486', -11.95, -8.75, H, H + 1.5, -1.4, 2.0)
for k in range(5): wall(d, DARK, -11.97, -8.73, H + .25 + k * .26, H + .37 + k * .26, -1.42, 2.02)
for k in range(16): wall(fd, '#5b6668', -11.99, -8.71, H + .12 + k * .083, H + .155 + k * .083, -1.44, 2.04)
wall(d, SILVER, -12.0, -8.7, H + 1.47, H + 1.53, -1.45, 2.05)
for z in (-1.0, .3, 1.55): fan(-11.2, H + 1.52, z, .42); fan(-9.5, H + 1.52, z, .42)
for j in range(3): cooler(b, -13.8, -12.7, H, .85, -9.1 + j * 1.1, -8.15 + j * 1.1, [(-13.52, -8.62 + j * 1.1, .2), (-12.98, -8.62 + j * 1.1, .2)])
for k in range(3):                                                                   # 설비 배관
    tube('topfine', 'metal', ['#c8d0cf', '#c8d0cf', '#c98f3d'][k], curve([(-12.62 + k * .1, H + .16, -5.9), (-12.62 + k * .1, H + .16, -2.2), (-12.3 + k * .1, H + .16, -1.7), (-11.97, H + .16 + k * .12, -1.0 + k * .1)], 5), .035, 8)
for z in (-4.6, -2.0, .8, 3.4):
    for x in (X0 + .35, X1 - .35):
        wall(d, STEEL, x - .06, x + .06, H, H + 2.7, z - .06, z + .06)
    wall(d, STEEL, X0 + .1, X1 - .1, H + 2.62, H + 2.76, z - .05, z + .05)
for i in range(27):
    x = X0 + .2 + (X1 - X0 - .4) * i / 26
    hard('roof', 'metal', '#c4cccc', [(x - .12, H + 2.80, -5.0), (x + .10, H + 2.95, -5.0), (x + .10, H + 2.95, 3.6), (x - .12, H + 2.80, 3.6)], [(0, 1, 2, 3), (3, 2, 1, 0)])
for x in (X0 - .02, X1 + .02):                                                       # 간판 받침 틀
    for y in (H + .9, H + 2.2): wall(d, STEEL, x - .05, x + .05, y - .05, y + .05, -4.9, 2.9)
    for i in range(9): wall(d, STEEL, x - .03, x + .03, H, H + 2.3, -4.9 + i * .975 - .03, -4.9 + i * .975 + .03)
for x, y, z, r_ in ((-12.4, H + 3.7, 1.8, .85), (-8.4, H + 3.5, -3.0, .5)):               # 레이돔: 조각 이음과 받침
    ball('roof', 'panel', '#eef0ec', (x, y, z), r_, 18, 28)
    for axis in 'xyz': lathe('topfine', 'metal', '#c9d0cd', [(r_ + .002, -.006), (r_ + .009, 0), (r_ + .002, .006)], (x, y, z), axis=axis, n=40)
    lathe('roof', 'metal', STEEL, [(.55 * r_, H + 2.95 - y), (.6 * r_, H + 2.95 - y), (.62 * r_, -.72 * r_), (.5 * r_, -.8 * r_)], (x, y, z), n=24)
# 격자 철탑
mx, mz, base, tall = -10.35, 4.65, H, 13.5
leg = lambda y: .62 * (1 - y / tall) ** .8 + .07
for k in range(18):
    y0, y1 = k * tall / 18, (k + 1) * tall / 18
    p = lambda q, y: (mx + leg(y) * [1, 1, -1, -1][q % 4], base + y, mz + leg(y) * [1, -1, -1, 1][q % 4])
    for q in range(4):
        tube('roof', 'metal', '#8d979b', [p(q, y0), p(q, y1)], .035, 5)
        tube('roof', 'metal', '#9aa4a7', [p(q, y0), p(q + 1, y1)], .018, 4)
        tube('roof', 'metal', '#9aa4a7', [p(q, y1), p(q + 1, y1)], .016, 4)
for y, r in ((8.6, .75), (10.2, .6)):
    lathe('roof', 'metal', '#8d979b', [(r - .05, 0), (r, 0), (r, .07), (r - .05, .07)], (mx, base + y, mz), n=20)
    for q in range(5):
        a = q / 5 * math.tau + y
        lathe('roof', 'paint', '#e6e9e6', [(.02, 0), (.20, .05), (.26, .13), (.24, .13), (.02, .04)], (mx + (r + .05) * math.cos(a), base + y + .1, mz + (r + .05) * math.sin(a)), n=12)
tube('roof', 'metal', '#c9513d', [(mx, base + tall, mz), (mx, base + tall + 2.2, mz)], .04, 6)
# 헬리포트: 뒤로 내민 원판과 V자 버팀
hx, hz, hy = -10.35, -11.4, H + 1.5
for q in range(24):                                                                  # 헬리포트 둘레등
    a = (q + .5) / 24 * math.tau
    if math.sin(a) > 0 and abs(3.88 * math.cos(a)) < .8: continue
    lathe('topfine', 'glow', ['#8dffb0', '#ffe08a'][q % 2], [(.05, 0), (.045, .05), (0, .06)], (hx + 3.88 * math.cos(a), hy, hz + 3.88 * math.sin(a)), n=8)
lathe('roof', 'stone', '#8a9294', [(0, -.22), (3.6, -.22), (4.0, -.10), (4.0, 0), *[(r / 10, 0) for r in range(35, 4, -5)], (.05, 0), (0, 0)], (hx, hy, hz), n=56)
lathe('roof', 'paint', '#e9d25a', [(3.55, 0), (3.55, .02), (3.72, .02), (3.72, 0), (3.55, 0)], (hx, hy, hz), n=56)
hpad = Batch()
for x0, x1, z0, z1 in ((-1.05, -.65, -1.4, 1.4), (.65, 1.05, -1.4, 1.4), (-.65, .65, -.2, .2)):
    wall(hpad, '#f2f2ea', hx + x0, hx + x1, hy + .005, hy + .02, hz + z0, hz + z1, skip=(2,))
hpad.emit('roof', 'paint')
gate = .96                                                                           # 둘레 안전 난간은 계단 앞에서 끊는다
for r, y in ((4.95, .31), (4.5, .15)):
    open_ = math.asin(gate / r)
    tube('roof', 'metal', '#c7cfcf', [(hx + r * math.cos(a), hy + y, hz + r * math.sin(a)) for a in (math.pi / 2 + open_ + k * (math.tau - 2 * open_) / 72 for k in range(73))], .035, 6)
struts = [i / 28 * math.tau for i in range(28)]
for a, b_ in [(a, a) for a in struts if not (math.sin(a) > 0 and abs(4.95 * math.cos(a)) < gate + .25)] + [(math.pi / 2 + way * math.asin(gate / 3.95), math.pi / 2 + way * math.asin(gate / 4.95)) for way in (-1, 1)]:
    tube('roof', 'metal', '#aab4b6', [(hx + 3.95 * math.cos(a), hy - .06, hz + 3.95 * math.sin(a)), (hx + 4.95 * math.cos(b_), hy + .3, hz + 4.95 * math.sin(b_))], .03, 5)
for x0, x1 in ((-1.6, -2.6), (-1.6, -.2), (1.6, .2), (1.6, 2.6)):
    tube('roof', 'metal', SILVER, [(hx + x0, H - 2.2, Z0 + .05), (hx + x1, hy - .2, hz - 1.2)], .10, 8)
step = lambda i: H + 1.5 * (i + 1) / 9 - (.02 if i == 8 else 0)                     # 맨 윗단은 원판과 겹치지 않게 조금 낮춘다
for i in range(9): wall(fp, '#e9d25a', -11.15, -9.55, step(i) - .01, step(i) + .02, -5.25 - .24 * i - .05, -5.25 - .24 * i)
for i in range(9):                                                                   # 헬리포트로 오르는 계단
    wall(b, '#9aa19f', -11.15, -9.55, H, step(i), -5.25 - .24 * i - .26, -5.25 - .24 * i)
for x in (-11.21, -9.49):
    tube('roof', 'metal', SILVER, [(x, H + .5, -5.2), (x, H + 2.05, -7.5)], .03, 6)
b.emit('roof', 'panel'); d.emit('roof', 'metal'); fp.emit('topfine', 'panel'); fd.emit('topfine', 'metal')
(fp, fd), near = low_fine, 'fine'

# ---- 스튜디오동
A0, A1, C0, C1 = .9, 12.15, -12.6, 11.7
b, g, d, base = Batch(), Batch(), Batch(), Batch()
wall(b, '#d9dcd7', A0, A1, 0, SH - .1, C0 + .3, C1 - .3, skip=(0,))
for y0, y1, z0, z1 in ((0, SH - .1, C0 + .3, 1.95), (0, 6 * F, 1.95, 2.85), (6 * F + 1.3, SH - .1, 1.95, 2.85), (0, SH - .1, 2.85, 5.2), (1.5, SH - .1, 5.2, 6.1), (0, SH - .1, 6.1, C1 - .3)):       # 로비에서 스튜디오로, 구름다리에서 편집실로 드는 문
    b.add([(A0, y0, z0), (A0, y0, z1), (A0, y1, z1), (A0, y1, z0)], [(0, 1, 2, 3)], '#d9dcd7', core=(6, 5, 0))
wall(base, '#c2c3bc', A0 - .02, A1 + .02, 0, 1.75, C0 + .25, C1 - .25, skip=(0, 3))
base.emit('studio', 'concrete')
for z, way in ((C1 - .25, 1), (C0 + .25, -1)):                                        # 밑동의 환기창과 철문, 물막이
    wall(fd, SILVER, A0 + .9, A1, 1.70, 1.77, min(z, z + way * .05), max(z, z + way * .05))
    for i in range(4):
        x = A0 + 2.6 + i * 2.3
        wall(fd, '#4b5557', x - .7, x + .7, .95, 1.45, min(z, z + way * .012), max(z, z + way * .012))
        for q in range(8): wall(fd, '#a9b3b3', x - .68, x + .68, .97 + q * .06, .995 + q * .06, min(z, z + way * .03), max(z, z + way * .03))
for z, face in ((C1, 1), (C0, -1)):                                                  # 바닥에서 들린 유리 막과 둥근 환기구
    x0, x1 = A0 + 1.75, A1 - .55
    wall(g, TEAL, x0, x1, 1.75, SH + .25, min(z + face * .20, z + face * .28), max(z + face * .20, z + face * .28))
    wall(b, SILVER, x0 - .05, x1 + .05, SH + .2, SH + .36, min(z - face * .4, z + face * .32), max(z - face * .4, z + face * .32))
    wall(b, SILVER, x0 - .05, x1 + .05, 1.62, 1.78, min(z - face * .4, z + face * .30), max(z - face * .4, z + face * .30))
    for r in range(7):
        y = 2.7 + r * 1.5
        for c in (.28, .72):
            x = x0 + (x1 - x0) * c
            wall(b, '#c5ccc9', x - 1.05, x + 1.05, y - .34, y + .34, min(z + face * .27, z + face * .32), max(z + face * .27, z + face * .32))
            for o in (-.5, .5):
                lathe('fine', 'metal', '#dfe5e3', [(.30, face * .325), (.30, face * .375), (.335, face * .375), (.345, face * .325)], (x + o, y, z), axis='z', n=22)
                m = 18
                v = [(x + o + .30 * math.cos(q / m * math.tau), y + .30 * math.sin(q / m * math.tau), z + face * .335) for q in range(m)]
                b.add(v, [tuple(range(m))], '#2f3638', core=(x + o, y, z))
                for q in range(4):
                    wall(d, '#7d8688', x + o - .24, x + o + .24, y - .2 + q * .125, y - .175 + q * .125, min(z + face * .33, z + face * .36), max(z + face * .33, z + face * .36))
    for i in range(8):                                                                # 유리 막을 잡는 세로살과 십자 고정쇠
        x = x0 + (x1 - x0) * i / 7
        wall(fd, '#d5dbda', x - .018, x + .018, 1.78, SH + .2, min(z + face * .27, z + face * .31), max(z + face * .27, z + face * .31))
        for r in range(8):
            y = 1.95 + r * 1.5
            for q in (-1, 1): tube('fine', 'metal', '#b9c3c3', [(x - .07, y - .07 * q, z + face * .315), (x + .07, y + .07 * q, z + face * .315)], .009, 4)
    for x in (A0 + 1.28, A1 - .02):                                                   # 흰 판과 가로 루버 띠
        for k in range(8):
            y = .3 + k * 1.5
            wall(b, WHITE, x - .42, x + .42, y + 1.12, y + 1.6, min(z, z - face * .4), max(z, z - face * .4))
            for q in range(6): wall(d, '#6b7577', x - .40, x + .40, y + q * .18, y + q * .18 + .10, min(z - face * .02, z - face * .3), max(z - face * .02, z - face * .3))
        wall(b, '#59625f', x - .40, x + .40, 0, SH, min(z - face * .3, z - face * .4), max(z - face * .3, z - face * .4))
for z0, z1 in ((C0 + 1.6, C0 + 5.4), (C1 - 5.4, C1 - 1.6)):                             # 북쪽 면의 흰 탑 둘과 검은 루버 머리
    wall(b, WHITE, A1 - .2, A1 + .75, 0, SH + .6, z0, z1)
    wall(b, '#4b5355', A1 - 1.6, A1 + .7, SH + .6, SH + 2.1, z0 + .05, z1 - .05)
    for q in range(8): wall(d, '#727c7e', A1 - 1.64, A1 + .74, SH + .72 + q * .17, SH + .79 + q * .17, z0 + .02, z1 - .02)
    for k in range(1, 9): wall(d, '#b9c0bf', A1 + .75, A1 + .757, k * 1.55, k * 1.55 + .025, z0, z1)
wall(g, TEAL, A1 + .15, A1 + .25, .9, SH + .1, C0 + 5.4, C1 - 5.4)
for z0, z1 in ((C0 + .4, C0 + 1.6), (C1 - 1.6, C1 - .4)): wall(g, TEAL, A1 + .02, A1 + .12, .9, SH + .1, z0, z1)
for r in range(7):
    for c in (-5.0, -.45, 4.1):
        for o in (-.36, .36):
            m, y = 16, 2.2 + r * 1.5
            v = [(A1 + .27, y + .25 * math.sin(q / m * math.tau), c + o + .25 * math.cos(q / m * math.tau)) for q in range(m)]
            b.add(v, [tuple(range(m))], '#2f3638', core=(A1, y, c + o))
wall(b, '#aab0ad', A0, A1, SH - .1, SH + .12, C0 + .3, C1 - .3)                        # 옥상과 설비
for x, z, w, l, h in ((4, -5, 2.6, 3, .9), (8, -7.4, 2, 3.4, 1.2), (8.6, 4.6, 2.4, 4, .8), (4.2, 6, 1.6, 2.6, .7), (6.5, -1, 3, 2.4, .5)):
    cooler(b, x - w / 2, x + w / 2, SH + .12, h, z - l / 2, z + l / 2, [(x + (i - .5) * w * .5, z + (j - 1) * l * .3, min(w, l) * .13) for i in range(2) for j in range(3)])
lathe('studio', 'metal', '#b9a98d', [(1.05 * math.cos(t), SH + .1 + .8 * math.sin(t)) for t in np.linspace(0, 1.5, 7)], (2.6, 0, 1.0), n=20)
for z in (-9.0, 8.2):                                                                 # 옥상 배관과 난간
    for k in range(3): tube('fine', 'metal', '#c8d0cf', curve([(2.2, SH + .3 + k * .11, z), (6.5, SH + .3 + k * .11, z), (10.6, SH + .3 + k * .11, z), (11.2, SH + .2 + k * .11, z - .5)], 4), .04, 8)
for y in (SH + .42, SH + .62): tube('fine', 'metal', SILVER, [(A0 + .08, y, C0 + .5), (A0 + .08, y, C1 - .5)], .014, 6)
for i in range(24): wall(fd, SILVER, A0 + .068, A0 + .092, SH + .1, SH + .62, C0 + .5 + i * (C1 - C0 - 1) / 23 - .012, C0 + .5 + i * (C1 - C0 - 1) / 23 + .012)
b.emit('studio', 'panel'); g.emit('studio', 'glass'); d.emit('studio', 'metal')
# 모서리의 둥근 유리 계단탑
for x, z in ((A0 + .15, C1 + .1), (A1 + .55, C1 - .05), (A1 + .55, C0 + .05), (A0 + .15, C0 - .1)):
    n, top = 20, SH + 1.0
    v = [(x + .86 * math.cos(i / n * math.tau), y, z + .86 * math.sin(i / n * math.tau)) for y in (.1, top) for i in range(n)]
    hard('studio', 'clear', '#8fc0ba', v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], sharp=60)
    for k in range(18):
        lathe('studio', 'metal', '#b7c2c2', [(.845, 0), (.885, 0), (.885, .045), (.845, .045), (.845, 0)], (x, .1 + (top - .1) * k / 17, z), n=20)
    lathe('studio', 'metal', '#9fb1b1', [(0, 0), (.9, 0), (.9, .10), (0, .16)], (x, top, z), n=20)
    lathe('studio', 'paint', '#cfd4d0', [(.10, 0), (.10, top)], (x, 0, z), n=10)
    steps = Batch()
    for i in range(150):
        a = i * .36
        steps.box('#8e9896', (.62, .045, .24), (x + .45 * math.cos(a), .2 + i * (top - .4) / 150, z + .45 * math.sin(a)), -a)
    steps.emit('studio', 'metal')

# ---- 아트리움: 비스듬한 유리 지붕, 앞 유리벽의 세로 트러스와 활처럼 휜 가로 트러스 네 단
top = lambda x: 15.8 - (x + 6.3) / 7.2 * 1.6
clear, frame = Batch(), Batch()
G0, G1, L, R1 = -1.6, 6.5, -6.3, .9
DOORS = (-4.76, -.64)
q = lambda z, x0, x1, y0, y1: clear.add([(x0, y0, z), (x1, y0, z), (x1, min(y1, top(x1)), z), (x0, min(y1, top(x0)), z)], [(0, 1, 2, 3)], '#a9d2cc', core=(-2.7, 5, 2.5))
q(G0, L, R1, 0, 99)
q(G1, L, DOORS[0], 0, 99); q(G1, DOORS[1], R1, 0, 99); q(G1, *DOORS, 2.05, 99)
clear.add([(L, top(L), G0), (R1, top(R1), G0), (R1, top(R1), G1), (L, top(L), G1)], [(0, 1, 2, 3)], '#a9d2cc', up=True)
clear.add([(R1, SH, G0), (R1, SH, G1), (R1, top(R1), G1), (R1, top(R1), G0)], [(0, 1, 2, 3)], '#a9d2cc', core=(-2, 13, 2))
clear.emit('atrium', 'clear')
for i in range(8):                                                                    # 구멍 뚫린 세로 트러스
    x = L + 7.2 * i / 7
    low = 2.05 if DOORS[0] < x < DOORS[1] else 0
    for z in (G1 - .06, G1 - .26): wall(frame, WHITE, x - .025, x + .025, low, top(x), z - .02, z + .02)
    for k in range(int((top(x) - low) / .45)): wall(frame, WHITE, x - .022, x + .022, low + k * .45, low + k * .45 + .16, G1 - .26, G1 - .06)
    wall(frame, SILVER, x - .025, x + .025, 0, top(x), G0 - .03, G0 + .03)
for k in range(1, 20):                                                                # 유리를 잡는 가는 줄
    y = k * F / 2
    right = min(R1, L + (15.8 - y) / 1.6 * 7.2)
    for z in (G0, G1):
        spans = [(L, DOORS[0]), (DOORS[1], right)] if z == G1 and y < 2.05 else [(L, right)]     # 정문 앞에서는 끊는다
        for a, c in spans: wall(frame, '#b4bfbf', a, c, y - .008, y + .008, z - .01, z + .01)
for x in DOORS: wall(frame, SILVER, x - .025, x + .025, 0, 2.05, G1 - .03, G1 + .03)     # 문틀
wall(frame, SILVER, *DOORS, 2.02, 2.08, G1 - .03, G1 + .03)
for y in (3.4, 6.47, 9.53, 12.7):
    bow = lambda x, y=y: (x, y, G1 - .2 - .62 * (1 - ((x + 2.7) / 3.6) ** 2))
    xs = np.linspace(L, R1, 15)
    tube('atrium', 'paint', WHITE, [(x, y, G1 - .16) for x in (L, R1)], .045, 8)
    tube('atrium', 'paint', WHITE, [bow(x) for x in xs], .045, 8)
    for a, c in zip(xs, xs[1:]):
        tube('atrium', 'paint', WHITE, [(a, y, G1 - .16), bow((a + c) / 2), (c, y, G1 - .16)], .016, 4)
for z in np.linspace(G0 + .3, G1 - .5, 5):                                            # 지붕의 물고기 배 모양 트러스
    for dz in (-.13, .13): tube('atrium', 'paint', WHITE, [(L, top(L) - .06, z + dz), (R1, top(R1) - .06, z + dz)], .032, 6)
    belly = lambda x: top(x) - .15 - .95 * (1 - ((x + 2.7) / 3.6) ** 2)
    xs = np.linspace(L, R1, 13)
    tube('atrium', 'paint', WHITE, [(x, belly(x), z) for x in xs], .035, 6)
    for a, c in zip(xs, xs[1:]):
        for dz in (-.13, .13): tube('atrium', 'paint', WHITE, [(a, top(a) - .06, z + dz), ((a + c) / 2, belly((a + c) / 2), z), (c, top(c) - .06, z + dz)], .012, 4)
for i in range(8):
    x = L + 7.2 * i / 7
    wall(frame, '#c3cccb', x - .02, x + .02, top(x) - .05, top(x) + .01, G0, G1)
# 정문 캐노피: 끝이 뾰족한 흰 기둥 넷과 비스듬히 들린 유리
for x in (-5.0, -3.47, -1.93, -.4):
    tube('atrium', 'paint', '#eef1ef', [(x, 0, 7.25), (x, 3.3, 7.25), (x, 4.3, 7.25)], lambda u: .085 * (1 if u < .5 else 1 - (u - .5) * 1.7), 10)
    tube('atrium', 'paint', '#dfe5e3', [(x, 2.1, 7.25), (x, 3.0, 8.6)], .055, 8)
    tube('atrium', 'metal', '#cfd6d5', [(x, 4.1, 7.25), (x, 2.95, 8.5)], .012, 4)
glass = Batch()
glass.add([(-5.15, 2.2, 7.1), (-.25, 2.2, 7.1), (-.25, 3.05, 8.7), (-5.15, 3.05, 8.7)], [(0, 1, 2, 3)], '#a9d2cc', up=True)
glass.emit('atrium', 'clear')
slope = lambda z: 2.2 + (z - 7.1) / 1.6 * .85
for i in range(8):                                                                   # 캐노피 유리를 받치는 살과 둥근 집게
    x = -5.05 + i * .671
    tube('fine', 'metal', '#dfe5e3', [(x, slope(7.1) - .04, 7.1), (x, slope(8.7) - .04, 8.7)], .02, 6)
    for z in (7.35, 7.9, 8.45): lathe('fine', 'metal', '#c3cbca', [(.045, .015), (.04, .035), (0, .04)], (x, slope(z), z), n=10)
tube('fine', 'metal', '#dfe5e3', [(-5.15, 3.04, 8.7), (-.25, 3.04, 8.7)], .03, 8)
for x in (-5.0, -3.47, -1.93, -.4):
    lathe('fine', 'metal', SILVER, [(.085, .02), (.15, .02), (.15, .05), (.09, .07)], (x, 0, 7.25), n=16)
    lathe('fine', 'metal', SILVER, [(.085, 2.05), (.10, 2.06), (.10, 2.16), (.085, 2.17)], (x, 0, 7.25), n=16)
    for q in range(6): ball('fine', 'metal', '#8f999b', (x + .12 * math.cos(q * 1.047), .055, 7.25 + .12 * math.sin(q * 1.047)), .012, 4, 6)
wall(frame, SILVER, -5.2, -.2, 2.10, 2.2, 6.95, 7.3)
frame.emit('atrium', 'metal')

# ---- 마당: 돌받침 등기둥, 푸른 표지석, 소나무, 산울타리, 연못
b = Batch()
for x in (-5.6, .2):
    for z in (9.4, 12.0, 14.6, 17.2):
        wall(b, '#bdb7ab', x - .16, x + .16, 0, .62, z - .16, z + .16)
        wall(b, '#4c5355', x - .165, x + .165, .62, .67, z - .165, z + .165)
        wall(b, '#4c5355', x - .165, x + .165, 1.62, 1.68, z - .165, z + .165)
wall(b, '#0c4d96', 5.6, 7.8, 0, 1.1, 14.4, 14.65); wall(b, '#bcb6aa', 5.45, 7.95, 0, .12, 14.3, 14.75)
b.emit('garden', 'paint')
lamps = Batch()
for x in (-5.6, .2):
    for z in (9.4, 12.0, 14.6, 17.2): wall(lamps, '#f4f1e2', x - .12, x + .12, .67, 1.62, z - .12, z + .12)
lamps.emit('garden', 'glow')


def leaf_ball(b, at, r, tones, leaves=60, flat=.7, size=.2, core=.82):
    v = [(at[0] + core * r * math.sin(a) * math.cos(t), at[1] + core * r * flat * math.cos(a), at[2] + core * r * math.sin(a) * math.sin(t)) for a in (.02, .7, 1.4, 2.1, 3.1) for t in np.arange(7) / 7 * math.tau]
    b.add(v, [(j * 7 + i, j * 7 + (i + 1) % 7, (j + 1) * 7 + (i + 1) % 7, (j + 1) * 7 + i) for j in range(4) for i in range(7)], tones[0], core=at)
    for _ in range(leaves):
        n = rng.normal(size=3); n /= np.linalg.norm(n)
        if n[1] < -.5: n[1] = -n[1]
        p = np.array(at) + n * (r, r * flat, r) * rng.uniform(core + .03, 1.1)
        u = np.cross(n, rng.normal(size=3)); u /= np.linalg.norm(u) + 1e-6
        w = np.cross(n, u) + n * rng.uniform(-.5, .5)
        k = size * rng.uniform(.6, 1.3)
        b.add([p - u * k, p - w * k * .6, p + u * k, p + w * k * .6], [(0, 1, 2, 3)], tones[1 + rng.integers(len(tones) - 1)], core=at)


leaves = Batch()
PINE = ['#2f5237', '#3f6a40', '#4d7a48', '#365d3b']
for i, (x, z, h) in enumerate(((9.6, 15.6, 4.2), (13.2, 14.8, 5.0), (16.6, 9.0, 4.4), (8.4, 19.4, 3.6), (12.2, 18.4, 4.6), (-17.6, 5.4, 4.8), (-17.4, 12.0, 4.2), (17.4, 1.6, 4.6), (-18.6, -3.6, 4.4))):
    lean = rng.uniform(-.7, .7, 2)
    path = curve([(x, -.1, z), (x + lean[0] * .5, h * .4, z - lean[1] * .4), (x - lean[0] * .2, h * .72, z + lean[1] * .5), (x + lean[0], h, z + lean[1])], 5)
    tube('garden', 'stone', '#7d5a42', path, lambda u: .17 * (1 - .7 * u), 7)
    for k in range(6):
        a, y = k * 2.3 + i, h * (.62 + .08 * k)
        reach = (1.35 - .16 * k)
        c = (x + lean[0] * y / h + reach * math.cos(a), y, z + lean[1] * y / h + reach * math.sin(a))
        tube('garden', 'stone', '#7d5a42', [(x + lean[0] * y / h * .7, y - .4, z + lean[1] * y / h * .7), c], .05, 5)
        leaf_ball(leaves, c, .95 - .06 * k, PINE, 96, .38, .14, .5)
for x in np.arange(2.6, 13.6, .5):                                                    # 산울타리
    z = 13.4 - max(0, x - 11) * .3
    leaf_ball(leaves, (x, .3, z), .42, ['#3b6135', '#558044', '#6a944f'], 16, .85, .12)
FLOWER = ['#4f7f3f', '#e9c94c', '#e88aa0', '#f3efe2', '#7aa052']
for i in range(70):
    a, r = rng.uniform(0, math.tau), rng.uniform(17, 23.6)
    x, z = CX + r * math.cos(a), CZ + r * math.sin(a)
    if z < 13.4 and abs(x) < 15.5 or abs(x + 2.7) < 4 and z > 0 or math.hypot((x + 10) / 4.6, (z - 16.0) / 3.2) < 1: continue
    leaf_ball(leaves, (x, .08, z), rng.uniform(.25, .5), FLOWER, 18, .5, .10)
leaves.emit('garden', 'leaf')
stones = Batch()
for i in range(44):                                                                   # 연못 둘레 돌
    a = i / 44 * math.tau
    s = rng.uniform(.22, .42)
    if abs(a - math.atan2(12.8 / 2.75, -10 / 4.15)) < .3: continue                      # 물길이 나가는 자리
    if abs(a - math.pi / 2) < .2: continue                                              # 디딤돌이 들어가는 자리
    stones.box(['#a39a88', '#b9b09d', '#8f8776'][rng.integers(3)], (s, .26, s * .8), (-10 + 4.15 * math.cos(a), .05, 15.8 + 2.75 * math.sin(a)), rng.uniform(0, 3))
stones.emit('garden', 'stone')

# 사옥 앞의 붉은 고리: 네모난 단면의 띠를 둥글게 말아 세웠다(연못 가운데)
rx, ry, rz, R, B, D, e = -10, 1.65, 15.8, 1.55, .36, .15, .018
lathe('garden', 'paint', '#e4695c', [(R, -D + e), (R, D - e), (R - e, D), (R - B + e, D), (R - B, D - e), (R - B, -D + e), (R - B + e, -D), (R - e, -D), (R, -D + e)], (rx, ry, rz), axis='z', n=96)
hard('garden', 'stone', '#a9a59b', [(rx + x, y, rz + z) for y in (-.05, .13) for x, z in ((-.75, -.34), (.75, -.34), (.75, .34), (-.75, .34))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], bevel=.015)
# 앞쪽 물가에서 고리까지 놓은 디딤돌과 둥근 돌단(sky-plan.js의 ringDeck과 같은 자리)
lathe('garden', 'stone', '#b4afa3', [(0, -.05), (1.10, -.05), (1.10, .20), (1.17, .215), (1.17, .285), (1.155, .30), (0, .30)], (rx, 0, rz), n=64)
lathe('garden', 'stone', '#8d877b', [(.96, .301), (1.0, .301), (1.0, .305), (.96, .305), (.96, .301)], (rx, 0, rz), n=64)
for i, tone in enumerate(('#aaa496', '#b7b1a4', '#a29c8f')):
    z0 = rz + 1.27 + i * .64; z1 = z0 + .52
    hard('garden', 'stone', tone, [(rx + x, y, z) for y in (-.05, .16) for x, z in ((-.62, z0), (.62, z0), (.62, z1), (-.62, z1))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], bevel=.022)

# ---- 섬을 품은 큰 나무: 스튜디오동 뒤에 서서 뿌리가 바위를 감고 내려간다
tx, tz = 3.5, -18.4
bark = '#7b664d'
tube('tree', 'stone', bark, curve([(tx, -.6, tz), (tx - .3, 3, tz - .1), (tx + .4, 8.5, tz + .2), (tx, 15, tz)], 8), lambda u: 1.9 * (1 - u) ** 1.3 + .7, 14)
for i in range(11):
    a = i / 11 * math.tau + .2
    away = 1 if math.sin(a) < .1 else .55
    r1, r2 = 2.6 * away, 5.2 * away
    pts = [(tx + .6 * math.cos(a), 1.7, tz + .6 * math.sin(a)), (tx + r1 * math.cos(a + .1), .25, tz + r1 * math.sin(a + .1)), (tx + r2 * math.cos(a + .25), -.05, tz + r2 * math.sin(a + .25))]
    if math.sin(a) < -.25:
        o = math.atan2(tz + r2 * math.sin(a + .25) - CZ, tx + r2 * math.cos(a + .25) - CX)
        e = float(rim(np.array(o)))
        for k, y, w in ((1.03, -.1, 0), (1.05, -2.4, .04), (1.13, -3.3, .02), (1.13, -4.6, .06), (.97, -7, .1), (.80, -10, .03), (.70, -13 - (i % 3) * 1.4, .12)):
            pts.append((CX + e * k * math.cos(o + w), y, CZ + e * k * math.sin(o + w)))
    tube('tree', 'stone', bark, curve(pts, 6), lambda u: .52 * (1 - u) ** .7 + .06, 8)
crown = Batch()
GREEN = ['#4b7038', '#6b9546', '#85ad52', '#587f3d', '#9cbd62']
for i in range(22):
    a, y = i * 2.4, 12.5 + (i % 7) * 1.5
    reach = 7.4 - abs(y - 15.5) * .62
    c = np.array((tx + reach * math.cos(a), y + 1.2, tz + reach * .82 * math.sin(a) - .4))
    tube('tree', 'stone', bark, curve([(tx, 9 + (i % 5) * 1.1, tz), (tx + reach * .5 * math.cos(a), y, tz + reach * .4 * math.sin(a)), c], 5), lambda u: .36 * (1 - u) + .06, 7)
    leaf_ball(crown, tuple(c), rng.uniform(2.6, 3.5), GREEN, 190, .66, .30)
for c, r in (((tx, 24, tz), 4.0), ((tx + 2.2, 21.4, tz + 1.4), 3.8), ((tx - 2.6, 21.8, tz - .8), 3.8)):
    leaf_ball(crown, c, r, GREEN, 280, .62, .32)
for i in range(34):                                                                   # 아래 테라스의 작은 나무와 덤불
    a = i / 34 * math.tau + rng.uniform(-.06, .06)
    e, k = float(rim(np.array(a))) + rng.uniform(1.0, 2.3), rng.uniform(.55, 1.15)
    x, z = CX + e * math.cos(a), CZ + e * math.sin(a)
    if i % 3 == 0:
        leaf_ball(crown, (x, -2.8, z), k * .6, ['#4f7f3f', '#6d9a4a', '#8bb05a'], 26, .7, .13)
        continue
    tube('tree', 'stone', bark, [(x, -3.2, z), (x + .1, -2.4, z), (x, -1.6, z + .1)], .08 * k, 6)
    leaf_ball(crown, (x, -1.35, z), k, GREEN, 60, .8, .17)
crown.emit('tree', 'leaf')

# ---- 떠 있는 작은 섬들
for i, (r, top_tree) in enumerate(((3.6, 1), (2.3, 0), (1.7, 1))):
    m = 26
    q = np.arange(m) / m * math.tau
    wob = 1 + .12 * np.sin(3 * q + i) + .06 * np.sin(7 * q)
    rows = [(0.02, .1), (.6, .08), (.94, .02), (1.0, -.18)]
    v = [(r * k * w * math.cos(t), y * r / 2, r * k * w * math.sin(t)) for k, y in rows for t, w in zip(q, wob)]
    soften(_object(f'islet{i}', 'leaf', v, [(j * m + n, j * m + (n + 1) % m, (j + 1) * m + (n + 1) % m, (j + 1) * m + n) for j in range(3) for n in range(m)] + [tuple(range(m))]), turf)
    rows = [(1.0, -.18), (.97, -.5), (.72, -1.05), (.45, -1.7), (.2, -2.4), (.02, -3.0)]
    v = [(r * k * w * (1 + .13 * math.sin(5 * t + j * 2)) * math.cos(t), y * r / 2, r * k * w * (1 + .13 * math.sin(5 * t + j * 2)) * math.sin(t)) for j, (k, y) in enumerate(rows) for t, w in zip(q, wob)]
    soften(_object(f'islet{i}', 'stone', v, [(j * m + n, j * m + (n + 1) % m, (j + 1) * m + (n + 1) % m, (j + 1) * m + n) for j in range(5) for n in range(m)]), rock)
    b = Batch()
    if top_tree:
        tube(f'islet{i}', 'stone', bark, [(0, 0, 0), (.15 * r, r * .45, 0), (0, r * .8, .1)], lambda u: r * .07 * (1 - .5 * u), 7)
        for c, k in (((0, r, 0), .55), ((.4 * r, r * .8, .1), .4), ((-.35 * r, r * .85, -.1), .42)): leaf_ball(b, c, k * r, GREEN, 60, .7, .09 * r)
    else:
        lathe(f'islet{i}', 'metal', '#dfe4e2', [(.05, 0), (.55, .16), (.86, .46), (.82, .47), (.5, .2), (.05, .06)], (0, .75, 0), n=24, rot=(.7, 0, 0))
        tube(f'islet{i}', 'metal', STEEL, [(0, 0, 0), (0, .8, 0)], .07, 8)
        leaf_ball(b, (.9, .15, .4), .4, FLOWER, 24, .6, .1)
    b.emit(f'islet{i}', 'leaf')

# ---- 섬 밑의 송신 접시: 아래 세상으로 방송을 보낸다
lathe('dish', 'metal', '#dfe4e2', [(.1, 0), (1.8, -.35), (3.2, -1.15), (4.0, -2.2), (3.9, -2.25), (3.1, -1.3), (1.75, -.5), (.1, -.16)], (0, -15.1, 3), n=40)
for i in range(3):
    a = i / 3 * math.tau
    tube('dish', 'metal', STEEL, [(3.4 * math.cos(a), -16.7, 3 + 3.4 * math.sin(a)), (0, -19.1, 3)], .06, 6)
tube('dish', 'metal', STEEL, [(0, -12.5, 3), (0, -15.3, 3)], .5, 12)
ball('dish', 'glow', '#ff5a4a', (0, -19.3, 3), .32, 8, 12)
# 진입로: 등기둥 사이의 돌 벤치와 바닥에 묻은 띠조명, 화분
for u in (-5.6, .2):
    for z in (10.7, 13.3, 15.9):
        block('fine', 'stone', '#b9b6ad', (.36, .20, 1.30), (u, .24, z), bevel=.02); block('fine', 'metal', '#3a4347', (.26, .16, 1.10), (u, .08, z), bevel=.01)
        for k in range(4): block('fine', 'wood', '#a9825a', (.075, .028, 1.22), (u - .129 + k * .086, .354, z), bevel=.006)
        for q in (-.13, .13): tube('fine', 'glow', '#ffe3b0', [(u + q, .125, z - .55), (u + q, .125, z + .55)], .008, 5)
for u in (-4.75, -.65):
    for k in range(7): block('fine', 'glow', '#fff0cf', (.05, .05, 1.1), (u, .012, 8.6 + k * 1.55), bevel=.006)
for u, z in ((-5.72, 7.55), (.32, 7.55)):
    lathe('fine', 'stone', '#8f9694', [(0, 0), (.20, 0), (.27, .34), (.27, .38), (.235, .38), (.225, .33), (0, .33)], (u, .01, z), n=24)
    shrub = Batch(); leaf_ball(shrub, (u, .60, z), .30, ('#3f6d35', '#558a43', '#6b9c4e'), leaves=90, flat=.95, size=.10); shrub.emit('fine', 'leaf')
fp.emit('fine', 'panel'); fd.emit('fine', 'metal')
export('sky-island.glb', reach=1.3, dark=.58, samples=24, apart=False, compress=True, apiece={'sky-fine.glb': ['fine', 'topfine', 'garden']})
