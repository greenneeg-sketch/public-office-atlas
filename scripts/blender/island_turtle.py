"""섬을 등에 진 바다거북. 등딱지, 머리, 눈, 앞뒤 지느러미발, 꼬리.

실행: Blender --background --python scripts/blender/island_turtle.py
좌표는 src/island-turtle.js의 각 그룹과 같다. 등딱지는 섬 좌표(src/map-island.js의 해안선을 따라 돈다),
머리·눈·꼬리는 각 그룹 안쪽 좌표, 지느러미발은 오른쪽 어깨에서 바깥으로 뻗은 좌표다.
"""
import math
import os
import sys
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, _object, ball, begin, curve, ellipsoid, export, limb, mix, rgb, sculpt, smin, smooth, soften
from people import side, smax
from texture import cells, noise

begin({n: (0, 0, 0) for n in ('shell', 'head', 'eye', 'fore', 'hind', 'tail', 'tip')},
      {'skin': (.78, 0, 0), 'shell': (.6, 0, 0), 'eye': (.18, 0, 0)})
LENGTH = 51.2086                                   # 해안선의 남북 길이
PLATE = [rgb(c) for c in ('#5f6b40', '#4a5a3b', '#6d6a3e', '#55603a', '#3f5038')]
SEAM = rgb('#a9a57e')


def tint(palette, value):
    x = value * (len(palette) - 1e-6)
    return np.array(palette)[x.astype(int)]


# ---- 등딱지: 위쪽 큰 판, 아래 가장자리 판, 배 쪽 판
def shoreline(a):
    k = 1 + .045 * np.sin(a * 3 + .5) + .025 * np.sin(a * 7 - .8)
    return 25.7 * k * np.cos(a), 25.5 * k * np.sin(a)


AROUND, DOWN = 720, 44
profile = np.array(curve([(1.030, -.12), (1.067, -.47), (1.105, -1.12), (1.142, -2.06), (1.166, -3.04),
                          (1.166, -3.80), (1.137, -4.30), (1.085, -4.72), (1.02, -5.08), (.92, -5.42)], 12))
step = np.r_[0, np.cumsum(np.hypot(np.diff(profile[:, 0]) * 25.6, np.diff(profile[:, 1])))]
t = np.linspace(0, 1, DOWN)
radius, height = (np.interp(t * step[-1], step, profile[:, k]) for k in (0, 1))
angle = np.arange(AROUND) / AROUND * math.tau
A, T = np.meshgrid(angle, t)
SX, SZ = shoreline(A)
V = np.stack([SX * radius[:, None], np.repeat(height[:, None], AROUND, 1), SZ * radius[:, None]], -1)
faces = [(j * AROUND + i, j * AROUND + (i + 1) % AROUND, (j + 1) * AROUND + (i + 1) % AROUND, (j + 1) * AROUND + i)
         for j in range(DOWN - 1) for i in range(AROUND)]
RISE = step[-1]


def scutes(a, t):
    """(판 가장자리까지 거리, 판 가운데에서 위아래 -1~1, 판마다 다른 값, 단)"""
    u = a / math.tau
    zig = lambda n, k: np.abs((u * n + k) % 1 * 2 - 1) - .5           # 단 사이의 톱니 이음새
    cuts_ = [np.full_like(u, -.05), .46 + .035 * zig(46, 0), .70 + .012 * zig(46, .5), np.full_like(u, 1.05)]
    edge, across, value, tier = (np.zeros_like(u) for _ in range(4))
    for k, n in enumerate((23, 46, 23)):
        lo, hi = cuts_[k], cuts_[k + 1]
        here = (t >= lo) & (t < hi)
        mid = (t - lo) / (hi - lo) * 2 - 1
        x = u * n + (.25 if k == 1 else 0) + .05 * np.sin(mid * 2.2 + k)
        f = x - np.floor(x)
        wide = 166 / n
        d = np.minimum(np.minimum(f, 1 - f) * wide, np.minimum(t - lo, hi - t) * RISE)
        r = np.sin((np.floor(x) % n + 1) * 91.7 + k * 13.1) * 437.5
        for out, new in ((edge, d), (across, mid), (value, r - np.floor(r)), (tier, k)):
            out[here] = np.broadcast_to(new, u.shape)[here]
    return edge, across, value, tier


def where(p):
    """겉면의 점에서 둘레 각도와 단면 위치를 되찾는다."""
    a = np.arctan2(p[:, 2] / 25.5, p[:, 0] / 25.7) % math.tau
    x, z = shoreline(a)
    r = np.hypot(p[:, 0], p[:, 2]) / np.hypot(x, z)
    d = np.stack([np.hypot((r - q) * 25.6, p[:, 1] - h) for q, h in zip(radius, height)], 1)
    return a, t[d.argmin(1)]


def shell_relief(p, n):
    a, q = A.ravel(), T.ravel()
    edge, across, value, tier = scutes(a, q)
    bulge = smooth(edge, 0, .55) * .2 + smooth(edge, .3, 2.2) * np.where(tier == 0, .26, .1)
    rings = .028 * np.sin(edge * 9 + noise(p, 2.2) * 2) * smooth(edge, .3, .8) * (tier < 2)
    flare = np.where(tier == 1, .34 * (1 - across ** 2) + .16 * across, 0) * smooth(edge, 0, .7)
    return (bulge - .2 + rings + flare + .03 * noise(p, .9, 3, 2)) * smooth(q, 0, .1)


def shell_color(p, n):
    a, q = where(p)
    edge, across, value, tier = scutes(a, q)
    c = tint([rgb(h) for h in ('#6f5834', '#5f4a30', '#7a6440', '#544730')], value)
    ray = noise(np.stack([a * 26.5, across * .4, value * 9], -1), .55, 5, 2)               # 바다거북의 빗살 무늬
    c = mix(c, rgb('#a8834c'), smooth(ray, .02, .42) * .6 * (tier < 2))
    c = mix(c, rgb('#38281a'), smooth(-ray, .1, .5) * .5)
    c = mix(c, rgb('#b9a673'), (tier == 2) * .62)
    c = mix(c, rgb('#d3bf8b'), (1 - smooth(edge, .06, .26)) * .75)
    return c * (1 + .13 * noise(p, .7, 8, 2))[:, None]


soften(_object('shell', 'shell', V.reshape(-1, 3), faces), shell_color, 24000, shell_relief)


# ---- 머리: 앞(+z)을 본다. 부리 끝 z 2.9, 목은 등딱지 속 z -8까지 이어진다
def turned(q, c, yaw):
    d = q - V3(*c)
    s, k = math.sin(yaw), math.cos(yaw)
    return np.stack([d[..., 0] * k - d[..., 2] * s, d[..., 1], d[..., 0] * s + d[..., 2] * k], -1)


SOCKET, EYE = (1.38, .76, .81), (1.657, .772, .935)
mouth_line = lambda z: -.40 + .10 * smooth(z, .2, 1.4) - .10 * smooth(z, 2.0, 2.75) - .16 * (1 - smooth(z, .1, .8))


def head(p):
    q = side(p)
    d = ellipsoid(p, (0, .34, .02), (1.62, 1.12, 1.62))
    d = smin(d, ellipsoid(p, (0, .02, 1.35), (1.22, .82, 1.32)), .5)
    d = smin(d, ellipsoid(q, (.72, -.18, .15), (.92, .72, 1.12)), .5)              # 볼
    d = smin(d, ellipsoid(p, (0, -.58, .75), (1.14, .52, 1.72)), .3)               # 아래턱
    d = smin(d, ellipsoid(p, (0, -.10, 2.36), (.52, .46, .50)), .4)                # 윗부리
    d = smin(d, ellipsoid(p, (0, -.44, 2.66), (.17, .30, .19)), .22)               # 갈고리 부리 끝
    neck = smin(limb(p, (0, .02, -.6), (0, -.55, -3.6), 1.16, 1.08), limb(p, (0, -.55, -3.6), (0, -1.75, -8.2), 1.08, .95), .5)
    d = smin(d, neck, .7)
    d = smin(d, ellipsoid(turned(q, SOCKET, 1.09), (0, .02, .02), (.60, .47, .36)), .3)       # 눈두덩
    d = smax(d, -ellipsoid(turned(q, SOCKET, 1.09), (.018, .012, .40), (.33, .275, .24)), .05)
    return smax(d, -ellipsoid(q, (.17, .16, 2.70), (.065, .055, .12)), .04)                     # 콧구멍


beak = lambda p: smooth(p[:, 2] + .25 * np.abs(p[:, 0]) * -1, 1.72, 2.05) * smooth(.42 - p[:, 1], 0, .14)
scale_size = lambda p: np.where(p[:, 2] < -1.1, .30, np.where(p[:, 1] > .45, .62, .46)) * (1 - .35 * smooth(p[:, 2], .9, 2.0))


def mouth(p):
    return np.exp(-((p[:, 1] - mouth_line(p[:, 2])) / .045) ** 2) * smooth(p[:, 2], .15, .45)


def head_relief(p, n):
    _, edge, _ = cells(p, 'head', scale_size(p), 3)
    plain = np.maximum(beak(p), smooth(-p[:, 1], .55, .85))
    lid = np.linalg.norm(turned(side(p), SOCKET, 1.09) / V3(.40, .33, 1), axis=-1)
    folds = np.sin(p[:, 2] * 5.2 + 1.3 * noise(p, .8, 4) + np.abs(p[:, 0]) * .8) * smooth(-p[:, 2], 1.3, 2.3)
    r = (smooth(edge, .0, .16) * .055 - .04) * (1 - plain) * smooth(lid, .95, 1.25)
    return r - .085 * mouth(p) + .05 * folds + .012 * noise(p, .25, 6, 2)


def head_color(p, n):
    _, edge, value = cells(p, 'head', scale_size(p), 3)
    lid = np.linalg.norm(turned(side(p), SOCKET, 1.09) / V3(.40, .33, 1), axis=-1)
    c = tint(PLATE, value) * (.92 + .5 * smooth(edge, .12, .4) * (value - .35))[:, None]
    c = mix(c, SEAM, (1 - smooth(edge, .035, .12)) * .85)
    under = smooth(-p[:, 1] - .10 * (p[:, 2] < -1), .55, .95)
    c = mix(c, rgb('#c5bf8e') * (1 + .1 * noise(p, .4, 2))[:, None], under * .8)
    c = mix(c, mix(np.tile(rgb('#a58f5c'), (len(p), 1)), rgb('#4f4430'), smooth(noise(p * V3(1, .35, 1), .3, 7, 2), .0, .5) * .7), beak(p))
    c = mix(c, rgb('#75774b'), 1 - smooth(lid, 1.0, 1.35))
    c = mix(c, rgb('#2e3322'), 1 - smooth(lid, .80, .95))
    return mix(c, rgb('#2a2a1e'), np.clip(mouth(p), 0, 1) * .85)


sculpt('head', 'skin', head, (-2.4, -3, -9.4), (2.4, 2, 3.2), .062, head_color, 16500, head_relief)
ball('eye', 'eye', '#8f6a30', (0, 0, 0), (.30, .25, .13), 12, 22)
ball('eye', 'eye', '#0d1312', (.015, .005, .062), (.185, .19, .083), 10, 18)
ball('eye', 'eye', '#ffffff', (-.055, .085, .132), (.042, .036, .015), 6, 10)

# ---- 꼬리: 뒤(-z)로 뻗는다. 뿌리는 등딱지 속에서 시작하고, 끝 마디(tip)는 관절 TIP에서 따로 휜다
TIP = V3(0, -.10, -3.0)                            # src/island-turtle.js의 tailTip 위치와 같다
SPINE = [(1.4, .10, 1.30), (-.6, 0, 1.16), (-1.9, -.07, .99), (-3.0, -.10, .80), (-4.3, -.02, .56), (-5.6, .20, .33), (-6.8, .52, .15), (-7.5, .78, .05)]   # z, y, 반지름
FLAT = V3(1, 1.22, 1)


def tail(first, last):
    def shape(p):
        d = None
        for (z0, y0, r0), (z1, y1, r1) in zip(SPINE[first:last], SPINE[first + 1:last + 1]):
            part = limb(p * FLAT, (0, y0 * 1.22, z0), (0, y1 * 1.22, z1), r0, r1)
            d = part if d is None else smin(d, part, .12)
        for z in np.arange(-.7, -6.9, -.62):                       # 등줄기의 솟은 비늘
            if not SPINE[last][0] - .1 < z < SPINE[first][0] + .1:
                continue
            y, r = (np.interp(-z, [-s[0] for s in SPINE], [s[k] for s in SPINE]) for k in (1, 2))
            d = smin(d, ellipsoid(p, (0, y + r / 1.22, z), (.13 + r * .14, .10 + r * .16, .26)), .09)
        return d
    return shape


def tail_grain(p):
    return .16 + .26 * smooth(p[:, 2], -7, 0)


def tail_middle(p):
    return np.interp(-p[:, 2], [-s[0] for s in SPINE], [s[1] for s in SPINE])


def tail_relief(p, n):
    _, edge, _ = cells(p, 'tail', tail_grain(p), 3)
    folds = np.sin(p[:, 2] * 6.5 + noise(p, .8, 4)) * smooth(p[:, 2], -3.2, -.4)
    return (smooth(edge, 0, .15) * .05 - .035) * smooth(-p[:, 2], -7.4, 6.6) + .025 * folds + .010 * noise(p, .25, 6, 2)


def tail_color(p, n):
    _, edge, value = cells(p, 'tail', tail_grain(p), 3)
    c = tint(PLATE, value) * (.92 + .5 * smooth(edge, .10, .35) * (value - .35))[:, None]
    c = mix(c, SEAM, (1 - smooth(edge, .03, .10)) * .8)
    ridge = smooth(n[:, 1], .55, .95) * (1 - smooth(np.abs(p[:, 0]), .10, .30))
    c = mix(c, rgb('#8d8455'), ridge * .55)
    return mix(c, rgb('#c5bf8e') * (1 + .1 * noise(p, .4, 2))[:, None], smooth(-n[:, 1], .15, .75) * .72)


sculpt('tail', 'skin', tail(0, 3), (-1.7, -1.6, -4.1), (1.7, 1.8, 3.0), .062, tail_color, 5200, tail_relief)
at = lambda f: lambda p, *rest: f(p + TIP, *rest)               # 끝 마디는 관절을 원점으로 둔다
sculpt('tip', 'skin', at(tail(3, 7)), (-1.1, -1.1, -4.9), (1.1, 1.6, 1.1), .05, at(tail_color), 4200, at(tail_relief))

# ---- 지느러미발: 앞 가장자리에 큰 비늘, 뒤 가장자리는 얇고 물결친다
OUTLINE = [(-.095, 0, -.065, .040, .030), (.025, .10, .020, .110, .049), (.177, .22, .158, .135, .042),
           (.370, .10, .246, .131, .035), (.538, -.14, .255, .101, .026), (.649, -.47, .211, .066, .016),
           (.708, -.90, .138, .028, .009), (.724, -1.18, .080, .003, .003)]
for name, size, lift, way in (('fore', LENGTH * .57, 1, 1), ('hind', LENGTH * .245, .6, -1)):
    rows = np.array(curve([(x * size, y * lift, z * size * way, w * size, d * size) for x, y, z, w, d in OUTLINE], 22))
    ahead = np.gradient(rows[:, [0, 2]], axis=0)
    ahead /= np.linalg.norm(ahead, axis=1)[:, None]
    ring = np.arange(88) / 88 * math.tau
    lead = np.cos(ring) * way                                     # 1은 뒤쪽, -1은 앞쪽 가장자리
    thick = np.sin(ring) * (1 - .45 * np.clip(lead, 0, 1))
    P = np.stack([rows[:, 0, None] + ahead[:, 1, None] * rows[:, 3, None] * np.cos(ring),
                  rows[:, 1, None] + rows[:, 4, None] * thick,
                  rows[:, 2, None] - ahead[:, 0, None] * rows[:, 3, None] * np.cos(ring)], -1)
    m, k = P.shape[:2]
    F = [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(m - 1) for i in range(k)]
    F += [tuple(range(k)), tuple((m - 1) * k + i for i in range(k))]
    spine = KDTree(m)
    for j, r in enumerate(rows):
        spine.insert(Vector((r[0], 0, r[2])), j)
    spine.balance()

    def across(p):
        """앞뒤 가장자리 사이의 위치(-1 앞, 1 뒤)와 길이 방향 위치."""
        j = np.array([spine.find(Vector((q[0], 0, q[2])))[1] for q in p])
        d = (p[:, 0] - rows[j, 0]) * ahead[j, 1] - (p[:, 2] - rows[j, 2]) * ahead[j, 0]
        return np.clip(d / np.maximum(rows[j, 3], .02), -1, 1) * way, j / m

    def grain(p):
        e, _ = across(p)
        return size * (.036 + .016 * smooth(-e, .1, .8))

    def fin_relief(p, n):
        e, u = across(p)
        _, edge, _ = cells(p, name, grain(p), 5)
        r = (smooth(edge, 0, .2) - .5) * size * .0042
        rays = np.sin(u * 60 + e * 2) * smooth(e, .35, .95) * size * .0022
        return (r + rays) * smooth(1 - u, 0, .08)

    def fin_color(p, n):
        e, u = across(p)
        _, edge, value = cells(p, name, grain(p), 5)
        c = tint(PLATE, value) * (.86 + .3 * value)[:, None]
        c = mix(c, SEAM, (1 - smooth(edge, .05, .16)) * .7)
        c = mix(c, rgb('#b9b684'), smooth(e, .72, 1) * .55)                   # 밝은 뒤 가장자리
        return mix(c, rgb('#cdc797'), smooth(-n[:, 1], .1, .7) * .62)         # 밝은 아랫면

    soften(_object(name, 'skin', P.reshape(-1, 3), F), fin_color, 9000 if name == 'fore' else 4500, fin_relief)
export('island_turtle.glb', reach=.9, dark=.5, apart=True)
