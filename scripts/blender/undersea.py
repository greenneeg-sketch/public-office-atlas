"""바닷속 생물과 해초, 섬 거북이의 배(undersea.glb).

실행: Blender --background --python scripts/blender/undersea.py
생물은 정면 +z, 가운데가 원점이다. 물고기는 길이 1, 상어 3.4, 고래 13.6이며 꼬리 젓기는 src/undersea.js의 셰이더가 한다.
해초와 산호는 바닥이 y=0이다. 배(belly)는 섬 좌표로, src/deep-sea.js의 bellyAt과 같다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, V3, _object, ball, begin, curve, ellipsoid, export, hard, limb, mix, rgb, sculpt, smin, smooth, soften, tube
from people import side, smax
from texture import cells, noise

NAMES = ('fish0', 'fish1', 'fish2', 'shark', 'whale', 'kelp', 'grass', 'coral0', 'coral1', 'coral2', 'rock', 'star', 'belly')
begin({n: (0, 0, 0) for n in NAMES}, {'skin': (.5, 0, 0), 'weed': (.7, 0, 0), 'stone': (.95, 0, 0)})
rng = np.random.default_rng(7)


def hull(p, rows):
    """rows: (z, 반너비, 반높이, 가운데 높이). 타원 단면을 이은 몸통의 거리."""
    z, w, h, c = np.array(rows, float).T
    q = p[..., 2]
    W, H, C = (np.interp(q, z, v) for v in (w, h, c))
    k = np.hypot(p[..., 0] / W, (p[..., 1] - C) / H)
    d = (k - 1) * np.minimum(W, H) * .85
    return np.maximum(d, np.maximum(z[0] - q, q - z[-1]))


def smoothrows(rows, m=8):
    return [tuple(r) for r in curve(rows, m)]


def blade(p, outline, axis, at, thick, bend=0):
    """납작한 지느러미. outline은 두 축 위의 다각형, axis는 두께 방향."""
    a, b = {'x': (2, 1), 'y': (0, 2)}[axis]
    t = {'x': 0, 'y': 1}[axis]
    u, v = p[..., a], p[..., b]
    o = np.array(outline, float)
    d2, inside = np.full(u.shape, 1e9), np.zeros(u.shape, bool)
    for (x0, y0), (x1, y1) in zip(o, np.roll(o, -1, 0)):
        ex, ey = x1 - x0, y1 - y0
        s = np.clip(((u - x0) * ex + (v - y0) * ey) / (ex * ex + ey * ey), 0, 1)
        d2 = np.minimum(d2, (u - x0 - ex * s) ** 2 + (v - y0 - ey * s) ** 2)
        inside ^= ((y0 > v) != (y1 > v)) & (u < (x1 - x0) * (v - y0) / (y1 - y0 + 1e-12) + x0)
    d = np.sqrt(d2) * np.where(inside, -1, 1)
    level = at + (bend * np.abs(u) if bend else 0)
    return np.maximum(d, np.abs(p[..., t] - level) - thick * np.clip(-d / (thick * 5) + .25, .25, 1))


# ---- 작은 물고기 세 가지: 고등어, 노랑나비고기 같은 납작한 고기, 참돔
def fish(name, rows, colors, fins, eye, n=9):
    rows = smoothrows(rows, 3)
    ring = np.arange(n) / n * math.tau
    v = [(w * math.sin(a), c + h * math.cos(a), z) for z, w, h, c in rows for a in ring]
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)]
    f += [tuple(range(n)), tuple((len(rows) - 1) * n + i for i in range(n))]
    soften(_object(name, 'skin', v, f), colors)
    for color, pts in fins:
        m = len(pts)
        hard(name, 'skin', color, pts, [tuple(range(m)), tuple(range(m))[::-1]] if False else [tuple(range(m))])
    for s in (-1, 1):
        ball(name, 'skin', '#f2f0e4', (s * eye[0], eye[1], eye[2]), (.012, eye[3], eye[3]), 5, 8)
        ball(name, 'skin', '#11181c', (s * (eye[0] + .007), eye[1], eye[2]), (.010, eye[3] * .62, eye[3] * .62), 5, 8)


def mackerel(p, n):
    y = p[:, 1] / .1
    c = mix(np.tile(rgb('#dfe9ea'), (len(p), 1)), rgb('#8fb4bf'), smooth(y, -.3, .35))
    c = mix(c, rgb('#1f5f72'), smooth(y, .25, .7))
    return mix(c, rgb('#0e2f3d'), smooth(np.sin(p[:, 2] * 46 + 2 * y), .2, .6) * smooth(y, .3, .7) * .8)


fish('fish0', [(-.36, .010, .020, 0), (-.26, .022, .036, 0), (-.05, .058, .088, 0), (.18, .068, .100, 0), (.36, .050, .076, -.004), (.46, .024, .038, -.006), (.5, .006, .010, -.008)], mackerel,
     [('#3c6470', [(0, 0, -.33), (0, .13, -.50), (0, .085, -.45), (0, 0, -.40)]), ('#3c6470', [(0, 0, -.33), (0, 0, -.40), (0, -.085, -.45), (0, -.13, -.50)]),
      ('#4b7682', [(0, .085, .12), (0, .150, .06), (0, .085, -.04)]), ('#6f949c', [(0, -.07, -.05), (0, -.115, -.11), (0, -.055, -.16)]),
      ('#6f949c', [(.05, -.02, .24), (.11, -.05, .14), (.05, -.04, .19)]), ('#6f949c', [(-.05, -.02, .24), (-.11, -.05, .14), (-.05, -.04, .19)])], (.040, .018, .385, .017))


def butterfly(p, n):
    c = np.tile(rgb('#f6c53a'), (len(p), 1))
    c = mix(c, rgb('#fdf3d2'), smooth(p[:, 2], .05, .3) * .8)
    c = mix(c, rgb('#16232c'), np.exp(-((p[:, 2] - .30) / .035) ** 2))
    c = mix(c, rgb('#16232c'), np.exp(-((p[:, 2] + .20) / .04) ** 2) * .9)
    return mix(c, rgb('#2d7fc4'), np.exp(-((p[:, 2] - .02) / .07) ** 2) * .75)


fish('fish1', [(-.34, .012, .045, 0), (-.27, .024, .10, 0), (-.08, .052, .235, 0), (.12, .058, .245, 0), (.30, .044, .155, -.01), (.43, .022, .060, -.03), (.5, .008, .018, -.035)], butterfly,
     [('#fdf0c0', [(0, .04, -.32), (0, .13, -.5), (0, 0, -.44), (0, -.13, -.5), (0, -.04, -.32)]),
      ('#f0a92e', [(0, .20, .14), (0, .34, -.10), (0, .30, -.30), (0, .11, -.26), (0, .20, -.10)]), ('#f0a92e', [(0, -.20, .06), (0, -.11, -.26), (0, -.29, -.30), (0, -.31, -.12)]),
      ('#fff3c8', [(.05, -.03, .20), (.12, -.05, .08), (.05, -.08, .14)]), ('#fff3c8', [(-.05, -.03, .20), (-.12, -.05, .08), (-.05, -.08, .14)])], (.036, .03, .315, .024))


def bream(p, n):
    y = p[:, 1] / .2
    c = mix(np.tile(rgb('#f3d3c6'), (len(p), 1)), rgb('#d8614f'), smooth(y, -.5, .5))
    dots = smooth(np.sin(p[:, 2] * 52) * np.sin(p[:, 1] * 60), .5, .8) * smooth(y, .0, .5)
    return mix(c, rgb('#7fc4e4'), dots * .8)


fish('fish2', [(-.34, .016, .035, 0), (-.26, .030, .06, 0), (-.06, .066, .155, .005), (.14, .078, .185, .01), (.32, .062, .145, 0), (.44, .036, .075, -.03), (.5, .010, .022, -.045)], bream,
     [('#c65345', [(0, 0, -.32), (0, .16, -.52), (0, .02, -.41)]), ('#c65345', [(0, 0, -.32), (0, -.02, -.41), (0, -.16, -.52)]),
      ('#d9705c', [(0, .17, .22), (0, .27, .12), (0, .22, -.16), (0, .10, -.18)]), ('#e59a86', [(0, -.12, -.02), (0, -.20, -.08), (0, -.08, -.2)]),
      ('#e59a86', [(.07, -.03, .22), (.17, -.08, .02), (.07, -.07, .15)]), ('#e59a86', [(-.07, -.03, .22), (-.17, -.08, .02), (-.07, -.07, .15)])], (.052, .035, .335, .024))

# ---- 백상아리: 길이 3.4
SHARK = smoothrows([(-1.40, .035, .045, .02), (-1.15, .07, .075, .02), (-.7, .17, .20, .01), (-.1, .30, .335, 0), (.45, .335, .36, 0), (.95, .27, .285, .01), (1.35, .165, .165, .02), (1.60, .075, .07, .03), (1.70, .012, .012, .03)])


def shark(p):
    q = side(p)
    d = hull(p, SHARK)
    d = smin(d, blade(p, [(.62, .25), (.18, .86), (.10, .88), (.14, .5), (.02, .26)], 'x', 0, .035), .07)               # 등지느러미
    d = smin(d, blade(p, [(-1.18, .02), (-1.72, .72), (-1.80, .72), (-1.56, .1), (-1.68, -.42), (-1.62, -.45), (-1.25, -.04)], 'x', 0, .03), .05)
    d = smin(d, blade(q, [(.18, .72), (1.02, .10), (1.03, .02), (.66, .16), (.18, .26)], 'y', -.12, .032, -.28), .06)     # 가슴지느러미
    d = smin(d, blade(q, [(.05, -.42), (.33, -.72), (.31, -.76), (.05, -.66)], 'y', -.16, .022, -.2), .04)
    d = smin(d, blade(p, [(-.86, .12), (-1.02, .27), (-1.0, .1)], 'x', 0, .02), .03)
    mouth = ellipsoid(p, (0, -.150, 1.33), (.145, .030, .17), .22)
    return smax(d, -mouth, .02)


def shark_color(p, n):
    line = -.03 + .05 * noise(p, .35, 3, 2) + .10 * smooth(p[:, 2], 1.0, 1.6)
    c = mix(np.tile(rgb('#eef0ea'), (len(p), 1)), rgb('#66757d'), smooth(p[:, 1] - line, -.03, .04))
    c = c * (1 + .09 * noise(p, .22, 5, 2))[:, None]
    for z in (.62, .68, .74, .80, .86):
        c = mix(c, rgb('#2f393e'), np.exp(-((p[:, 2] - z - .05 * p[:, 1]) / .010) ** 2) * (np.abs(p[:, 1] + .02) < .15) * (np.abs(p[:, 0]) > .14) * .85)
    c = mix(c, rgb('#5a2a2c'), np.exp(-((p[:, 1] + .150 + .22 * (p[:, 2] - 1.33)) / .028) ** 2) * (p[:, 2] > 1.17) * (p[:, 2] < 1.52) * (np.abs(p[:, 0]) < .15))
    return mix(c, rgb('#3e4a50'), smooth(p[:, 1], .7, .86) * .8)


sculpt('shark', 'skin', shark, (-1.2, -.6, -1.95), (1.2, 1.0, 1.8), .021, shark_color, 5200)
for s in (-1, 1):
    ball('shark', 'skin', '#0a0d0f', (s * .176, .085, 1.27), (.022, .032, .032), 7, 10)
teeth = Batch()
for s in (-1, 1):
    for i in range(9):
        a = i / 8 * 1.25
        x, z = s * .125 * math.sin(a), 1.355 + .125 * math.cos(a)
        teeth.add([(x - .012, -.150, z), (x + .012, -.150, z), (x, -.186, z - .004), (x, -.150, z - .012)], [(0, 1, 2), (0, 3, 2), (1, 3, 2)], '#fbfaf2')
teeth.emit('shark', 'skin')

# ---- 혹등고래: 길이 13.6
WHALE = smoothrows([(-5.9, .20, .24, .1), (-5.0, .34, .44, .08), (-3.4, .78, .95, .05), (-1.2, 1.42, 1.50, -.05), (1.0, 1.72, 1.72, -.15), (3.0, 1.62, 1.55, -.15), (4.8, 1.22, 1.10, -.05), (6.1, .72, .60, .05), (6.75, .26, .20, .08)])


def whale(p):
    q = side(p)
    d = hull(p, WHALE)
    d = smin(d, ellipsoid(p, (0, -.62, 3.9), (1.28, .95, 2.4)), .5)                                                       # 부푼 턱
    d = smin(d, blade(p, [(-2.2, 1.0), (-2.75, 1.62), (-2.95, 1.6), (-3.15, .8)], 'x', 0, .11), .22)
    d = smin(d, blade(q, [(.0, -5.3), (1.15, -5.75), (2.35, -6.75), (2.30, -6.9), (1.2, -6.55), (.0, -6.35)], 'y', .1, .13, .03), .22)
    return smin(d, blade(q, [(1.2, 2.6), (2.7, 1.7), (4.5, -.7), (4.45, -1.0), (3.5, -.45), (2.3, .75), (1.2, 1.5)], 'y', -.55, .16, -.12), .25)


def whale_relief(p, n):
    under = smooth(-p[:, 1] - .30, 0, .5) * smooth(p[:, 2], -1.2, .2) * smooth(6.3 - p[:, 2], 0, .8) * (np.abs(p[:, 0]) < 1.7)
    grooves = np.sin(np.arctan2(p[:, 0], -p[:, 1] + .6) * 30)
    return under * grooves * .035 + .015 * noise(p, .8, 2, 2)


def whale_color(p, n):
    c = mix(np.tile(rgb('#2f4350'), (len(p), 1)), rgb('#48606d'), smooth(noise(p, 1.6, 4, 3), -.2, .5))
    pale = smooth(-p[:, 1] - .45 + .35 * noise(p, .9, 6, 2), 0, .4) * (np.abs(p[:, 0]) < 1.8) * smooth(p[:, 2], -3.5, -1.5)
    c = mix(c, rgb('#c9d3d3'), pale * .85)
    groove = smooth(np.sin(np.arctan2(p[:, 0], -p[:, 1] + .6) * 30), -.9, -.2)
    c = c * (1 - .35 * (1 - groove) * pale)[:, None]
    flip = smooth(np.abs(p[:, 0]), 2.0, 2.6) * smooth(p[:, 2], -2, -1)
    c = mix(c, rgb('#d5dddb'), flip * smooth(noise(p, .7, 9, 2) - n[:, 1] * .5, -.3, .2))
    c = mix(c, rgb('#8d9a98'), smooth(noise(p, .16, 12), .62, .8) * smooth(p[:, 2], 3.6, 5.2) * .8)                    # 따개비
    c = mix(c, rgb('#17242b'), np.exp(-((p[:, 1] + .12 - .10 * np.cos((p[:, 2] - 4.4) * .9)) / .055) ** 2) * smooth(p[:, 2], 3.0, 3.6) * (np.abs(p[:, 0]) > .25))
    return c


sculpt('whale', 'skin', whale, (-4.9, -2.6, -7.2), (4.9, 1.9, 7.0), .088, whale_color, 9000, whale_relief)
for s in (-1, 1):
    ball('whale', 'skin', '#0c1114', (s * 1.36, -.33, 3.35), (.10, .10, .13), 7, 10)
    for i in range(7):                                                                                                    # 머리의 혹
        ball('whale', 'skin', '#3c515d', (s * (.25 + .05 * (i % 3)), .98 - i * .095 if i > 2 else 1.18 - i * .06, 4.0 + i * .36), (.09, .06, .10), 5, 8)

# ---- 다시마 숲: 높이 7
b = Batch()
path = [(.10 * math.sin(i * .9), i / 14 * 7, .10 * math.cos(i * .7)) for i in range(15)]
tube('kelp', 'weed', '#6f6a2c', path, lambda u: .035 - .02 * u, 5)
tones = [rgb(c) for c in ('#a08a3a', '#7d7a30', '#bda24a', '#6b6e2e')]
for i in range(34):
    y = .5 + i * .188
    a = i * 2.4 + rng.random() * .5
    long, wide = 1.25 + .6 * rng.random(), .085 + .035 * rng.random()
    ca, sa = math.cos(a), math.sin(a)
    row = []
    for k, (u, w) in enumerate(((0, .2), (.25, .9), (.6, 1), (1, .06))):
        r, h = .03 + long * (.62 * u - .18 * u * u), y + long * .78 * u
        for s in (-1, 1):
            row.append((r * ca - s * wide * w * math.sin(a + k * .5), h + s * .03 * math.sin(k * 3), r * sa + s * wide * w * math.cos(a + k * .5)))
    b.add(row, [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6)], tones[i % 4], up=True)
b.emit('kelp', 'weed')
b = Batch()                                                                                                               # 잘피
for i in range(26):
    a, r = rng.random() * 6.28, .42 * rng.random() ** .5
    x, z, h, lean = r * math.cos(a), r * math.sin(a), .55 + .55 * rng.random(), .25 * rng.random()
    d = rng.random() * 6.28
    row = []
    for u, w in ((0, .7), (.5, 1), (1, .1)):
        cx, cz = x + lean * u * u * math.cos(d), z + lean * u * u * math.sin(d)
        for s in (-1, 1):
            row.append((cx - s * .022 * w * math.sin(d), h * u, cz + s * .022 * w * math.cos(d)))
    b.add(row, [(0, 1, 3, 2), (2, 3, 5, 4)], [rgb('#4f8f4a'), rgb('#3c7a4a'), rgb('#6da456')][i % 3], up=True)
b.emit('grass', 'weed')


# ---- 산호: 가지 산호, 뇌산호, 부채 산호
def branch(at, way, long, thick, depth, color):
    end = np.array(at) + np.array(way) * long
    tube('coral0', 'stone', color if depth else '#ffd9c9', [at, (np.array(at) + end) / 2 + rng.normal(0, .03, 3), end], lambda u: thick * (1 - .3 * u), 6)
    if depth:
        for _ in range(3):
            w = np.array(way) + rng.normal(0, .55, 3)
            w[1] = abs(w[1]) + .35
            branch(tuple(end), w / np.linalg.norm(w), long * .72, thick * .7, depth - 1, color)


for i in range(4):
    a = i * 1.7
    branch((.12 * math.cos(a), -.05, .12 * math.sin(a)), (.45 * math.cos(a), .8, .45 * math.sin(a)), .36, .065, 2, '#e8705f')
sculpt('coral1', 'stone', lambda p: ellipsoid(p, (0, .12, 0), (.62, .50, .58)), (-.8, -.3, -.8), (.8, .8, .8), .035,
       lambda p, n: mix(np.tile(rgb('#8a6a9e'), (len(p), 1)), rgb('#d9b5dd'), smooth(np.sin(noise(p, .22, 3, 2) * 16), -.2, .7)), 1100,
       lambda p, n: .035 * np.sin(noise(p, .22, 3, 2) * 16))
fan = Batch()
for i in range(15):
    a = (i / 14 - .5) * 2.1
    for k in range(5):
        r0, r1 = .12 + k * .19, .12 + (k + 1) * .19
        wig = .05 * math.sin(k * 2 + i)
        p0, p1 = (r0 * math.sin(a), r0 * math.cos(a)), (r1 * math.sin(a + wig), r1 * math.cos(a + wig))
        w = .024 - .003 * k
        fan.add([(p0[0] - w, p0[1], 0), (p0[0] + w, p0[1], 0), (p1[0] + w, p1[1], .01), (p1[0] - w, p1[1], .01)], [(0, 1, 2, 3)], '#f0a03c' if k < 4 else '#ffd884')
        if k:
            s = .13 * r0
            fan.add([(p0[0], p0[1] - .014, 0), (p0[0] + r0 * .15 * math.cos(a), p0[1] - r0 * .15 * math.sin(a) - .014, 0), (p0[0] + r0 * .15 * math.cos(a), p0[1] - r0 * .15 * math.sin(a) + .014, 0), (p0[0], p0[1] + .014, 0)], [(0, 1, 2, 3)], '#e08a35')
fan.emit('coral2', 'weed')
sculpt('rock', 'stone', lambda p: smin(ellipsoid(p, (0, .1, 0), (.95, .62, .8)), ellipsoid(p, (.6, .0, .35), (.6, .45, .6)), .2), (-1.4, -.7, -1.3), (1.5, 1.1, 1.3), .06,
       lambda p, n: mix(mix(np.tile(rgb('#5a5e58'), (len(p), 1)), rgb('#7c7d70'), smooth(noise(p, .5, 3, 3), -.2, .4)), rgb('#4d7a52'), smooth(n[:, 1] + .6 * noise(p, .35, 8, 2), .55, .95) * .75), 1000,
       lambda p, n: .13 * noise(p, .6, 3, 3))
tip = lambda a: .20 if a % 2 else .075
v = [(0, .06, 0)] + [(tip(i + 1) * math.cos(i * math.pi / 5), .012, tip(i + 1) * math.sin(i * math.pi / 5)) for i in range(10)]
hard('star', 'stone', '#e2603a', v, [(0, 1 + (i + 1) % 10, 1 + i) for i in range(10)], sharp=60)

# ---- 섬 거북이의 배: 등딱지 아래 가장자리(.92, -5.42)에서 가운데로 부풀며 이어진다
AROUND, IN = 180, 40


def shoreline(a):
    k = 1 + .045 * np.sin(a * 3 + .5) + .025 * np.sin(a * 7 - .8)
    return 25.7 * k * np.cos(a), 25.5 * k * np.sin(a)


u = np.sin(np.linspace(math.pi / 2, .02, IN))                     # 가장자리에서 촘촘하게
A, U = np.meshgrid(np.arange(AROUND) / AROUND * math.tau, u)
SX, SZ = shoreline(A)
P = np.stack([SX * .92 * U, -5.42 - 2.4 * np.sqrt(np.maximum(0, 1 - U ** 2)), SZ * .92 * U], -1).reshape(-1, 3)
F = [(j * AROUND + i, j * AROUND + (i + 1) % AROUND, (j + 1) * AROUND + (i + 1) % AROUND, (j + 1) * AROUND + i) for j in range(IN - 1) for i in range(AROUND)]
F.append(tuple((IN - 1) * AROUND + i for i in range(AROUND)))
SEAMS = [-17, -9.5, -1.5, 7, 15]                                    # 배딱지는 가운데 줄과 가로 이음새로 열두 판


def plates(p):
    x, z = p[:, 0], p[:, 2]
    d = np.abs(x + .5 * np.sin(z * .35))
    for k, s in enumerate(SEAMS):
        d = np.minimum(d, np.abs(z - s - .10 * np.abs(x) * (1 if k > 2 else -1) - .5 * np.sin(x * .3 + k)))
    return np.minimum(d, np.abs(np.hypot(x / 19.5, z / 20.5) - 1) * 19 + 0)


def belly_color(p, n):
    d = plates(p)
    c = mix(np.tile(rgb('#d9c48c'), (len(p), 1)), rgb('#b0925a'), smooth(noise(p * V3(1, .3, 1), 3.2, 5, 3), -.1, .5))
    c = mix(c, rgb('#5f4a2e'), smooth(noise(p, 2.2, 9, 2), .25, .7) * .55)
    return mix(c, rgb('#4b3a25'), 1 - smooth(d, .10, .42))


soften(_object('belly', 'stone', P, F), belly_color, 12000, lambda p, n: -.0 * p[:, 0])
export('undersea.glb', reach=.5, dark=.5, apart=True, compress=True)
