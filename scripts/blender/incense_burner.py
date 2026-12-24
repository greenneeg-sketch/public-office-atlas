"""백제 금동대향로(incense-burner.glb). 앞마당에 세우는 큰 조형물.

실행: Blender --background --python scripts/blender/incense_burner.py
참고: 국립부여박물관 소장 실물 사진(높이 61.8cm). 1 = 약 10cm, 원점은 돌 받침 바닥 가운데, 정면은 +z, 봉황은 +x를 본다.
실물의 구성을 따른다: 봉황과 여의주, 악사 다섯과 새 다섯, 산봉우리 74개, 덩굴무늬 띠 둘, 연꽃잎 여덟 장씩 세 단,
기둥을 문 채 한 발을 든 용, 구름과 물결을 뚫새긴 둥근 받침. 돌 받침과 조명은 지도에 세우려고 더한 것이다.
"""
import math
import os
import random
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, mix, objects, rgb, sculpt, smin, smooth, tube

GOLD, PALE, DEEP, RUST = '#d7a23f', '#f0c76a', '#a8742c', '#7a4a22'
BASE = .62                                 # 돌 받침 높이
B = 'burner'
begin({B: (0, 0, 0)}, {'gold': (.36, .38, 0), 'stone': (.9, 0, 0), 'dark': (.8, .1, 0), 'glow': (.5, 0, 1)})
rng = random.Random(1993)                  # 능산리에서 나온 해
UP = lambda y: y + BASE


def paint(obj, color):
    """꼭짓점마다 색 하나. 매끈한 조각은 이렇게 두어야 파일이 작다."""
    layer = obj.data.color_attributes
    layer.remove(layer['Color'])
    c = np.asarray(color, float)
    c = np.tile(c, (len(obj.data.vertices), 1)) if c.ndim == 1 else c
    layer.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype('f').ravel())
    obj['point'] = 1
    return obj


def sheet(f, nu, nv, low=DEEP, high=PALE, sharp=60, outward=False):
    """f(u, v)가 (자리, 밝기 0~1)을 돌려주는 얇은 금속판. u는 -1~1, v는 0~1."""
    got = [f(u, t) for t in np.linspace(0, 1, nv) for u in np.linspace(-1, 1, nu)]
    faces = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    if outward:                                                            # 면이 바깥을 봐야 그늘이 제대로 구워진다
        p = np.array([q[0] for q in got], float)
        way = sum(np.cross(p[b] - p[a], p[c] - p[a]) @ (p[a] * (1, 0, 1)) for a, b, c, d in faces)
        if way < 0:
            faces = [q[::-1] for q in faces]
    k = np.clip([q[1] for q in got], 0, 1)[:, None]
    return paint(hard(B, 'gold', GOLD, [q[0] for q in got], faces, sharp=sharp), rgb(low) * (1 - k) + rgb(high) * k)


def spiral(center, r0, r1, turns, start, plane, n=22):
    """plane: (가로축, 세로축) 단위벡터"""
    a, b = (np.array(q, float) for q in plane)
    return [np.array(center) + (r0 + (r1 - r0) * t) * (math.cos(start + turns * math.tau * t) * a + math.sin(start + turns * math.tau * t) * b)
            for t in np.linspace(0, 1, n)]


def around(a, r, y):
    return np.array([r * math.sin(a), y, r * math.cos(a)])


def frame(a):
    """바깥, 옆"""
    return np.array([math.sin(a), 0, math.cos(a)]), np.array([math.cos(a), 0, -math.sin(a)])


# ======== 몸통: 연꽃 그릇
BOWL = [(.16, 2.15), (.36, 2.175), (.56, 2.25), (.72, 2.38), (.83, 2.55), (.895, 2.75), (.92, 2.95), (.925, 3.02)]
bowl_r = lambda y: float(np.interp(y, [p[1] for p in BOWL], [p[0] for p in BOWL]))
def on_bowl(s):
    """바닥 가운데(0)에서 테두리(1)까지 따라가는 단면의 (반지름, 높이, 바깥 방향)"""
    d = np.cumsum([0] + [math.dist(p, q) for p, q in zip(BOWL, BOWL[1:])]); d /= d[-1]
    at = lambda t: np.array([np.interp(t, d, [p[k] for p in BOWL]) for k in (0, 1)])
    t = at(min(s + .03, 1)) - at(max(s - .03, 0)); t /= np.linalg.norm(t)
    return (*at(s), np.array([t[1], -t[0]]))
lathe(B, 'gold', DEEP, [(r, UP(y)) for r, y in BOWL] + [(.93, UP(3.03)), (.93, UP(3.045)), (.915, UP(3.05)), (.915, UP(3.135)), (.935, UP(3.14)), (.935, UP(3.158)), (.90, UP(3.16))],
      (0, 0, 0), n=72, sharp=40)


def petal(a, s0, s1, w, lift, over):
    """끝이 둥글고 가운데가 살짝 들어간 연꽃잎. 가장자리에 빗금을 새긴 도톰한 테가 있다."""
    def f(u, v):
        top = math.sqrt(max(0, 1 - abs(u) ** 2.5)) * .62 + .38 - .05 * math.exp(-(u * 6) ** 2)
        t = v * top                                                                                       # 꽃잎 안의 높이
        r, y, n = on_bowl(max(s0 + (s1 - s0) * t, 0))
        gap = min(1 - abs(u), (1 - v) * 1.25)                                                             # 테까지의 거리
        rim = math.exp(-((gap - .05) / .055) ** 2)
        hatch = math.exp(-((gap - .19) / .10) ** 2) * (.5 + .5 * math.cos(math.atan2(t - .45, u) * 46))
        curl = max(0, t - .66) / .34
        up = over + .040 * (1 - u * u) * math.sin(math.pi * min(t + .12, 1)) + .010 * hatch + lift * curl ** 2
        q = around(a + u * w * (.80 + .20 * float(smooth(np.array(t), 0, .5))), r + n[0] * up, y + n[1] * up + lift * .35 * curl)
        return q + (0, BASE, 0), .30 + .75 * rim + .25 * hatch - .25 * (1 - t)
    tube(B, 'gold', PALE, [f(u, 1)[0] for u in np.sin(np.linspace(-1.5, 1.5, 17))], .0125, 4)
    return sheet(f, 17, 8, '#c08a3a', '#f4d27c', outward=True)


for row, (s0, s1, w, lift, turn, over) in enumerate(((.04, .46, .34, .07, 0, .052), (.22, .74, .39, .085, .5, .030), (.46, .985, .40, .085, 0, .010))):
    for k in range(8):
        petal((k + turn) / 8 * math.tau, s0, s1, w, lift, over)


def critter(at, a, kind, size, flip=1, up=(0, 1, 0)):
    """판 위에 도드라지게 새긴 작은 짐승. 옆모습으로 붙인다."""
    out, side = frame(a)
    up = np.array(up, float)
    side = side * flip
    p = lambda x, y, z=0: tuple(np.array(at) + size * (x * side + y * up + z * out))
    t = lambda pts, r, **kw: tube(B, 'gold', PALE, [p(*q) for q in pts], lambda u: size * r * (.35 + .8 * math.sin(math.pi * (.16 + .70 * u))), 5, **kw)
    if kind == 'bird':
        t(curve([(-.5, .05, .05), (-.1, 0, .12), (.25, .15, .14), (.42, .5, .10), (.62, .5, .08)], 3), .17)
        t([(-.05, .1, .16), (-.35, .48, .2), (-.7, .62, .12)], .16)
        t([(.05, -.1, .05), (.1, -.5, .05)], .06)
    elif kind == 'fish':
        t([(.62, .1, .05), (.38, .08, .12), (.1, .03, .15), (-.2, 0, .11), (-.45, 0, .07), (-.62, .1, .05), (-.85, .3, .05)], .24)
        t([(.12, .2, .12), (-.1, .42, .08)], .09)
        t([(-.5, 0, .05), (-.8, -.25, .05)], .1)
    else:
        t(curve([(-.5, .1, .06), (-.1, .16, .14), (.3, .14, .14), (.5, .42, .12), (.72, .4, .1)], 3), .19)
        for x, d in ((-.42, -.2), (-.25, .08), (.22, -.06), (.36, .2)):
            t([(x, .05, .08), (x + d * .5, -.22, .08), (x + d, -.48, .06)], .085)
        t(curve([(-.48, .15, .06), (-.75, .35, .06), (-.66, .62, .05)], 3), .06)


for row, (s, turn, size) in enumerate(((.60, .5, .135), (.84, 0, .145))):
    for k in range(8):
        a = (k + turn) / 8 * math.tau + (.05 if k % 2 else -.05)
        r, y, n = on_bowl(s)
        out, _ = frame(a)
        critter(around(a, r + n[0] * .075, UP(y + n[1] * .075)), a, ('bird', 'fish', 'beast')[(k + row) % 3], size, 1 if k % 2 else -1,
                np.array([0, 1, 0]) * .9 + out * .25)

# 덩굴무늬 띠: 그릇과 뚜껑의 맞닿는 자리
def scroll(y, r, h, waves):
    line = [around(i / (waves * 10) * math.tau, r, UP(y + h * .32 * math.sin(i / 10 * math.tau))) for i in range(waves * 10 + 1)]
    tube(B, 'gold', PALE, line, .0075, 4)
    for k in range(waves * 2):
        a, s = (k + .5) / (waves * 2) * math.tau, 1 if k % 2 else -1
        out, side = frame(a)
        tube(B, 'gold', PALE, spiral(around(a, r, UP(y - s * h * .10)), h * .34, h * .05, 1.1 * s, s * math.pi / 2, (side, (0, 1, 0)), 9), .0065, 3)
scroll(3.093, .918, .085, 18)
lathe(B, 'gold', DEEP, [(.90, UP(3.168)), (.94, UP(3.17)), (.94, UP(3.188)), (.92, UP(3.192)), (.92, UP(3.285)), (.94, UP(3.29)), (.935, UP(3.308)), (.89, UP(3.312))], (0, 0, 0), n=72, sharp=40)
scroll(3.238, .923, .09, 18)

# ======== 뚜껑: 겹겹의 산
DOME = [(.90, 3.30), (.88, 3.45), (.83, 3.65), (.74, 3.88), (.62, 4.10), (.48, 4.30), (.33, 4.48), (.21, 4.62), (.165, 4.72), (.15, 4.80)]
dome_r = lambda y: float(np.interp(y, [p[1] for p in DOME], [p[0] for p in DOME]))
lathe(B, 'gold', DEEP, [(r, UP(y)) for r, y in DOME], (0, 0, 0), n=48, sharp=60)
rise = lambda y, over: float(smooth(np.array(y), -.01, over))


def peak(a, y0, h, half, lift, sway, nu=15, nv=8):
    """산봉우리 한 장. 큰 봉우리 양옆에 어깨 봉우리가 있고, 능선을 따라 테와 주름이 겹겹이 지며 끝이 바깥으로 젖혀진다."""
    out, side = frame(a)
    top = lambda u: max(1 - abs(u - .06 * sway) * 1.75, .66 - abs(u - .52) * 1.7, .60 - abs(u + .56) * 1.8, .16)
    def f(u, v):
        ridge = sum(top(u + d) for d in (-.05, 0, .05)) / 3
        y = h * ridge * v
        deep = h * ridge - y                                                                                # 능선에서 내려온 거리
        band = .5 + .5 * math.cos(min(deep / .042, 3.0) * math.pi)                                          # 능선을 따라 도는 겹줄
        foot = rise(y, .13) * (1 - abs(u) ** 6 * .8)                                                       # 밑동은 바탕에 묻힌다
        r = dome_r(min(y0 + y, 4.75)) - .012
        r += foot * (.03 + lift * (y / h) ** 1.2 + .075 * (1 - u * u) * (1 - .6 * y / h) + .017 * band)
        r += foot * .012 * math.sin(u * 13 + sway * 4) * min(1, deep / .1)                                         # 골짜기
        q = out * r + side * (u * half + sway * .06 * (y / h) ** 2) + (0, UP(y0 + y), 0)
        return q, .12 + .50 * band * (1 if deep < .13 else .5) + .38 * y / h
    sheet(f, nu, nv, '#8a5a26', '#f2cd74', 75, True)
    y = h * top(.06 * sway)
    tip = out * (dome_r(min(y0 + y, 4.75)) + .03 + lift) + side * (sway * .06 + .06 * sway * half) + (0, UP(y0 + y), 0)
    return tip


ROWS = [(17, 3.300, .42, .262, .10), (17, 3.42, .50, .245, .13), (15, 3.62, .50, .232, .14), (12, 3.85, .48, .222, .14), (8, 4.08, .46, .225, .13)]
assert sum(q[0] for q in ROWS) + 5 == 74
spots = []
for row, (n, y0, h, half, lift) in enumerate(ROWS):
    for k in range(n):
        a = (k + (row % 2) * .5 + rng.uniform(-.1, .1)) / n * math.tau
        tall = h * rng.uniform(.86, 1.14)
        peak(a, y0, tall, half * rng.uniform(.92, 1.08), lift, rng.uniform(-1, 1))
        spots.append((a, y0 + tall * .33, dome_r(y0 + tall * .30) + lift * .24 + .070, row, k))


def person(at, a, size, prop):
    """앉은 사람. 소매가 넓은 옷과 묶은 머리."""
    out, side = frame(a)
    p = lambda x, y, z=0: tuple(np.array(at) + size * (x * side + np.array([0, y, 0]) + z * out))
    g = lambda pts, r, color=PALE, n=7: tube(B, 'gold', color, [p(*q) for q in pts], lambda u: size * r(u), n)
    g([(0, -.05, .05), (0, .1, .06), (0, .4, .03), (0, .74, 0)], lambda u: .40 - .2 * u, GOLD, 9)           # 치마와 몸
    ball(B, 'gold', PALE, p(0, .97, .02), size * .165, 7, 9)
    ball(B, 'gold', DEEP, p(-.06, 1.16, -.05), size * .09, 5, 7)
    for s in (-1, 1):
        g([(s * .17, .68, .02), (s * .31, .48, .13), (s * .13, .42, .34)], lambda u: .085 + .05 * u, GOLD, 6)
    if prop == 'flute':
        g([(.0, .86, .2), (.0, .42, .52)], lambda u: .035, DEEP, 5)
    elif prop == 'zither':
        block(B, 'gold', DEEP, (size * .95, size * .07, size * .26), p(0, .3, .42), bevel=0, rot=(0, a, 0))
    elif prop == 'lute':
        ball(B, 'gold', DEEP, p(.1, .45, .38), (size * .18,) * 3, 6, 9)
        g([(.1, .5, .4), (-.35, .8, .3)], lambda u: .04, DEEP, 5)
    elif prop == 'drum':
        lathe(B, 'gold', DEEP, [(size * .2, 0), (size * .24, size * .12), (size * .2, size * .24)], p(0, .22, .42), n=10)
    elif prop == 'pipes':
        for i in range(5):
            g([(-.12 + i * .06, .9, .22), (-.12 + i * .06, .52 + i * .04, .26)], lambda u: .03, DEEP, 4)


for a, y, r, row, k in spots:                                              # 산속의 짐승과 사람
    if (k + row) % 2 == 0 and row < 4:
        critter(around(a, r, UP(y)), a, 'beast' if (k // 2 + row) % 3 else 'bird', .118 - row * .009, 1 if k % 4 < 2 else -1)
    elif row in (0, 1, 2) and k % 6 == 1:
        person(around(a, r + .005, UP(y - .05)), a, .135, None)
    elif row < 3 and k % 3 == 0:                                           # 나무
        at = around(a, r, UP(y - .04))
        tube(B, 'gold', PALE, [at, at + (0, .08, 0)], .008, 4)
        for q in range(3):
            ball(B, 'gold', PALE, at + (0, .06 + q * .032, 0), (.046 - q * .011, .020, .046 - q * .011), 4, 7)

for k, prop in enumerate(('flute', 'zither', 'lute', 'drum', 'pipes')):       # 악사 다섯
    a = (k + .5) / 5 * math.tau
    person(around(a, .345, UP(4.50)), a, .215, prop)
for k in range(5):                                                         # 봉우리 위에서 봉황을 올려다보는 새 다섯
    a = k / 5 * math.tau
    tip = peak(a, 4.30, .46, .15, .10, 0, 13, 9)
    out, side = frame(a)
    q = lambda x, y: tuple(tip + out * (x - .012) + (0, y, 0))
    tube(B, 'gold', PALE, curve([q(.085, .035), q(.05, .03), q(0, .055), q(-.045, .10), q(-.05, .165), q(-.10, .20)], 4), lambda u: .044 * math.sin(math.pi * (.16 + .78 * u)) + .006, 8)
    tube(B, 'gold', PALE, curve([q(.06, .04), q(.12, .085), q(.125, .19)], 4), lambda u: .030 * (1 - .9 * u), 6)
for k in range(5):                                                         # 악사 뒤로 솟은 바위
    a = (k + .5) / 5 * math.tau
    for y0, h, w in ((4.42, .16, .16), (4.52, .27, .10)):
        def rock(u, v, y0=y0, h=h, w=w, a=a):
            y = h * v * (1 - u * u * .6)
            band = .5 + .5 * math.cos((h * (1 - u * u * .6) - y) / .04 * math.pi)
            return around(a + u * w / .30, dome_r(y0 + y) - .01 + rise(y, .05) * (.045 + .012 * band), UP(y0 + y)), .2 + .5 * band
        sheet(rock, 11, 7, '#8a5a26', '#f2cd74', 75, True)
for k in range(10):                                                        # 연기 구멍
    a, y = (k + .25) / 10 * math.tau, 4.36 if k % 2 else 4.05
    out, side = frame(a)
    c = around(a, dome_r(y) + .012, UP(y))
    hard(B, 'dark', '#1c120a', [c + .032 * (math.cos(t) * side + math.sin(t) * np.array([0, 1, 0])) - out * .01 * math.sin(t) for t in np.arange(10) / 10 * math.tau], [tuple(range(10))])

# ======== 꼭대기: 여의주를 딛고 선 봉황
lathe(B, 'gold', GOLD, [(.15, UP(4.78)), (.17, UP(4.80)), (.12, UP(4.825)), (.09, UP(4.84))], (0, 0, 0), n=24)
ball(B, 'gold', PALE, (0, UP(4.915), 0), (.150, .092, .150), 14, 28)
Y = UP(0)
def bird(p):
    d = ellipsoid(p, (.035, Y + 5.33, 0), (.135, .205, .115), 0)
    d = smin(d, ellipsoid(p, (-.045, Y + 5.24, 0), (.15, .13, .10)), .08)
    d = smin(d, limb(p, (.05, Y + 5.43, 0), (-.012, Y + 5.60, 0), .088, .056), .06)
    d = smin(d, limb(p, (-.012, Y + 5.60, 0), (.045, Y + 5.695, 0), .054, .046), .04)
    d = smin(d, ellipsoid(p, (.085, Y + 5.705, 0), (.070, .050, .044)), .03)
    d = smin(d, limb(p, (.13, Y + 5.70, 0), (.195, Y + 5.665, 0), .028, .007), .015)
    d = smin(d, limb(p, (.185, Y + 5.668, 0), (.198, Y + 5.635, 0), .010, .004), .008)
    d = smin(d, limb(p, (.12, Y + 5.68, 0), (.155, Y + 5.645, 0), .016, .006), .01)
    for s in (-1, 1):
        d = smin(d, limb(p, (.0, Y + 5.22, s * .055), (-.015, Y + 5.10, s * .05), .062, .028), .03)
    return d
def feathers(p, n):
    y = p[:, 1] - Y
    k = smooth(y, 5.12, 5.2) * (1 - smooth(y, 5.60, 5.64))
    a = np.arctan2(p[:, 2], p[:, 0] - .02)
    return .0035 * k * np.sin(y * 150 + 1.6 * np.cos(a * 16))
sculpt(B, 'gold', bird, (-.24, Y + 5.02, -.17), (.24, Y + 5.80, .17), .0085, lambda p, n: np.tile(rgb(PALE), (len(p), 1)), 5500, feathers)
ball(B, 'gold', PALE, (.112, Y + 5.606, 0), .036, 9, 14)                      # 턱 밑의 여의주
for s in (-1, 1):
    ball(B, 'dark', '#1c120a', (.105, Y + 5.722, s * .040), .010, 5, 8)
    tube(B, 'gold', PALE, curve([(.10, Y + 5.735, s * .036), (.05, Y + 5.75, s * .05), (-.03, Y + 5.765, s * .055)], 4), .010, 5, tip=True)
    tube(B, 'gold', PALE, curve([(.12, Y + 5.675, s * .03), (.06, Y + 5.665, s * .052), (-.005, Y + 5.69, s * .062)], 4), .010, 5, tip=True)
    tube(B, 'gold', PALE, [(-.015, Y + 5.62, s * .03), (-.055, Y + 5.68, s * .05), (-.06, Y + 5.74, s * .052)], .016, 5, tip=True)
    x = -.012
    tube(B, 'gold', PALE, [(x, Y + 5.13, s * .05), (x - .004, Y + 5.0, s * .048)], .021, 8)            # 다리와 발가락
    for dx, dz in ((.10, 0), (.085, .05), (.085, -.045), (-.07, 0)):
        tube(B, 'gold', PALE, curve([(x, Y + 5.02, s * .048), (x + dx * .5, Y + 5.016, s * .048 + dz * .5), (x + dx, Y + 4.985, s * .048 + dz)], 3), .013, 5, tip=True)
    tube(B, 'gold', PALE, [(x - .01, Y + 5.065, s * .048), (x - .06, Y + 5.085, s * .048)], .011, 5, tip=True)
# 볏
crest = [(.135, 5.735), (.150, 5.765), (.146, 5.79), (.158, 5.815), (.145, 5.84), (.120, 5.848), (.112, 5.872), (.085, 5.885), (.060, 5.872), (.050, 5.848), (.028, 5.838), (.022, 5.812), (.034, 5.79), (.018, 5.768), (.03, 5.735)]
for s in (-1, 1):
    c = np.mean(crest, 0)
    hard(B, 'gold', PALE, [(c[0], Y + c[1], s * .022)] + [(x, Y + y, s * .003) for x, y in crest], [(0, i + 1, (i + 1) % len(crest) + 1) for i in range(len(crest))], sharp=80)


def feathered(inner, outer, bulge, ribs, side, lean, nu=15, nv=22, tone=PALE):
    """두 선 사이를 채우는 깃판. inner·outer는 (x, y) 점 목록이고 깃을 따라 골이 진다."""
    a, b = (np.array(curve([(x, y, 0) for x, y in q], 8)) for q in (inner, outer))
    pick = lambda c, t: np.array([np.interp(t * (len(c) - 1), range(len(c)), c[:, k]) for k in range(3)])
    def f(u, v):
        t = (u + 1) / 2
        p = pick(a, v) * (1 - t) + pick(b, v) * t
        z = side * (lean(v, t) + bulge * math.sin(math.pi * t) + .006 * math.cos(t * ribs * math.tau))
        return (p[0], Y + p[1], z), .75 + .25 * math.cos(t * ribs * math.tau)
    return sheet(f, nu, nv, GOLD, tone, 70)


for s in (-1, 1):                                                        # 펼쳐 올린 날개: 어깨에서 뒤로 휘어 오른다
    lean = lambda v, t: .085 + .10 * v + .035 * v * (1 - t)
    feathered([(.05, 5.42), (-.03, 5.47), (-.12, 5.50), (-.20, 5.58), (-.235, 5.665), (-.225, 5.72)],
              [(.0, 5.25), (-.12, 5.21), (-.24, 5.26), (-.315, 5.40), (-.315, 5.56), (-.235, 5.725)], .035, 6, s, lean, 31)
    for k in range(3):                                                   # 날갯죽지의 덧깃
        tube(B, 'gold', PALE, curve([(.045 - k * .01, Y + 5.40 - k * .045, s * .105), (-.06, Y + 5.385 - k * .05, s * .145), (-.17, Y + 5.42 - k * .045, s * .165), (-.225, Y + 5.49 - k * .05, s * .165)], 4),
             lambda u: .021 * (1 - .8 * u), 6)
    tube(B, 'gold', PALE, spiral((-.05, Y + 5.255, s * .122), .05, .012, 1.2, 2.2, ((1, 0, 0), (0, 1, 0)), 14), .013, 6)
# 길게 뻗은 꽁지
feathered([(-.10, 5.27), (-.24, 5.30), (-.36, 5.44), (-.41, 5.62), (-.50, 5.74), (-.63, 5.82), (-.735, 5.955)],
          [(-.08, 5.13), (-.28, 5.15), (-.44, 5.36), (-.49, 5.56), (-.57, 5.67), (-.68, 5.77), (-.735, 5.955)], .035, 4, 1, lambda v, t: 0, 21, 30)
feathered([(-.10, 5.27), (-.24, 5.30), (-.36, 5.44), (-.41, 5.62), (-.50, 5.74), (-.63, 5.82), (-.735, 5.955)],
          [(-.08, 5.13), (-.28, 5.15), (-.44, 5.36), (-.49, 5.56), (-.57, 5.67), (-.68, 5.77), (-.735, 5.955)], .035, 4, -1, lambda v, t: 0, 21, 30)
for s in (-1, 1):
    feathered([(-.40, 5.36), (-.50, 5.49), (-.61, 5.62)], [(-.33, 5.25), (-.51, 5.42), (-.61, 5.62)], .02, 3, s, lambda v, t: .012, 13, 10)

# ======== 아래: 기둥을 물고 오르는 용
lathe(B, 'gold', DEEP, [(.085, UP(1.92)), (.085, UP(2.10)), (.20, UP(2.13)), (.20, UP(2.16))], (0, 0, 0), n=24)
R = .84
coil = [around(t, R + .05 * math.sin(t * 3), .19 + .05 * math.sin(t * 2.5)) for t in np.linspace(4.25, 4.25 - 5.2, 15)]
spine = curve([(0.02, 1.80, 0), (.015, 1.55, .0), (.045, 1.28, 0), (.06, 1.02, .01), (0, .76, .02), (-.17, .52, .03), (-.44, .36, .03), *[tuple(q) for q in coil]], 7)
spine = [np.array(q) + (0, BASE, 0) for q in spine]
def thick(u):
    return float(np.interp(u, [0, .08, .18, .26, .40, .6, .8, .95, 1], [.10, .115, .145, .17, .15, .13, .095, .035, .004]))
tube(B, 'gold', GOLD, spine, thick, 16)
m = len(spine)
for i in range(4, m - 6, 2):                                             # 배의 비늘 줄과 등지느러미
    t = spine[i + 1] - spine[i - 1]; t /= np.linalg.norm(t)
    u, r = i / (m - 1), thick(i / (m - 1))
    out = np.array([spine[i][0], 0, spine[i][2]]) if u > .32 else np.array([1., 0, .0])
    out = out - t * (out @ t); out /= np.linalg.norm(out) or 1
    up = np.cross(t, out); up *= 1 if up[1] >= 0 or u < .32 else -1
    if u > .32:
        c = spine[i] + up * r * .92
        hard(B, 'gold', PALE, [c - t * .055, c + t * .055, c + up * .085 + t * .05, c + out * .012, c - out * .012], [(0, 3, 2), (3, 1, 2), (1, 4, 2), (4, 0, 2)], sharp=80)
    for k in (-1, 0, 1):
        w = [math.cos(q) * out + math.sin(q) * np.cross(t, out) for q in np.linspace(k * .75 - .33, k * .75 + .33, 3)]
        tube(B, 'gold', PALE, [spine[i] + q * (r + .003) + t * .024 * (1 - abs(j - 1)) for j, q in enumerate(w)], .008, 4)

# 머리: 위로 벌린 입이 기둥을 문다
def lock(a, y0, y1, r0, r1, w, roll):
    """머리 뒤에서 목을 타고 흘러 끝이 바깥으로 말리는 갈기 한 가닥의 선"""
    out, side = frame(a)
    out = out * (1, 1, .82)
    mid = [out * (r0 + (r1 - r0) * t ** 1.4 + .03 * math.sin(math.pi * t)) + side * .05 * math.sin(t * 4) + (.02, UP(y0 + (y1 - y0) * t), 0) for t in np.linspace(0, 1, 6)]
    hook = spiral(mid[-1] + out * roll, roll, roll * .42, .85, math.pi, (out, (0, -1, 0)), 8)
    path = mid + hook[1:]
    return path, [w * (.62 + .45 * math.sin(math.pi * min(i / 6 + .1, 1))) if i < 6 else w * (.62 - .062 * (i - 6)) for i in range(len(path))]


LOCKS = [lock((k + .5) / 7 * math.tau, 1.84, (1.50, 1.36, 1.58)[k % 3], .075, .150, .046, .070) for k in range(7)]
LOCKS += [lock((k + 1.0) / 7 * math.tau, 1.66, (1.16, 1.30, 1.22)[k % 3], .085, .155, .046, .074) for k in range(7)]
def head(p):
    y = UP(1.90)
    d = ellipsoid(p, (.01, y - .10, 0), (.125, .16, .13))
    d = smin(d, limb(p, (-.05, y - .06, 0), (-.155, y + .115, 0), .085, .042), .05)             # 위턱
    d = smin(d, limb(p, (-.155, y + .115, 0), (-.275, y + .15, 0), .040, .012), .03)           # 말려 올라간 코
    d = smin(d, limb(p, (.07, y - .06, 0), (.14, y + .10, 0), .072, .038), .05)                # 아래턱
    d = smin(d, limb(p, (.14, y + .10, 0), (.25, y + .035, 0), .036, .008), .03)
    for s in (-1, 1):
        d = smin(d, ellipsoid(p, (-.055, y + .00, s * .088), (.040, .035, .032)), .02)           # 눈두덩
    d = smin(d, limb(p, (.015, UP(1.75), 0), (.03, UP(1.30), 0), .095, .105), .04)
    for path, w in LOCKS:
        for i in range(len(path) - 1):
            d = smin(d, limb(p, path[i], path[i + 1], w[i], w[i + 1]), .009)
    return d
def strands(p, n):
    """갈기의 결"""
    a = np.arctan2(p[:, 2], p[:, 0] - .02)
    return .006 * smooth(-p[:, 1], -UP(1.76), -UP(1.68)) * np.sin(a * 34 + p[:, 1] * 12)
def mane_color(p, n):
    out = n[:, 0] * (p[:, 0] - .02) + n[:, 2] * p[:, 2]
    r = np.hypot(p[:, 0] - .02, p[:, 2])
    return mix(np.tile(rgb(DEEP), (len(p), 1)), np.tile(rgb(PALE), (len(p), 1)), np.clip(smooth(r, .10, .20) + smooth(p[:, 1], UP(1.72), UP(1.85)), 0, 1))
sculpt(B, 'gold', head, (-.38, UP(.96), -.34), (.40, UP(2.16), .34), .0100, mane_color, 7500, strands)
for s in (-1, 1):
    ball(B, 'dark', '#1c120a', (-.070, UP(1.905), s * .118), .015, 5, 8)
    for x, y, tx, ty in ((-.11, 2.00, -.082, 2.07), (-.145, 2.05, -.108, 2.11), (.115, 1.98, .088, 2.05)):
        tube(B, 'gold', PALE, [(x, UP(y - .02), s * .038), (tx, UP(ty), s * .048)], .014, 5, tip=True)
# 뿔처럼 뻗어 나와 길게 드리운 갈기
long_mane = curve([(-.06, UP(1.84), .02), (-.20, UP(1.80), .04), (-.30, UP(1.68), .05), (-.32, UP(1.45), .05), (-.31, UP(1.18), .05), (-.36, UP(.99), .05), (-.47, UP(.93), .05), (-.55, UP(1.0), .05), (-.50, UP(1.08), .05), (-.44, UP(1.03), .05)], 6)
tube(B, 'gold', PALE, long_mane, lambda u: .034 * (1 - .4 * u), 8)
for (x, y), t in (((-.25, 1.86), .2), ((-.36, 1.73), .9), ((-.40, 1.58), 1.4)):
    c = spiral((x, UP(y), .05), .065, .014, 1.15, t + 2.4, ((-1, 0, 0), (0, 1, 0)), 14)
    tube(B, 'gold', PALE, curve([(-.17, UP(1.80), .035), (-.27, UP(min(y - .10, 1.74)), .045), tuple(c[0])], 4)[:-1] + c, lambda u: .026 * (1 - .4 * u), 7)
tube(B, 'gold', GOLD, [(-.32, UP(1.36), .05), (-.02, UP(1.36), .02)], .016, 6)

# 치켜든 앞발
leg = curve([(.02, UP(.66), .03), (.30, UP(.68), .06), (.62, UP(.74), .07), (.86, UP(.88), .06), (.955, UP(1.14), .05), (.93, UP(1.42), .04), (.80, UP(1.585), .03), (.64, UP(1.60), .02), (.56, UP(1.54), .02)], 7)
tube(B, 'gold', GOLD, leg, lambda u: float(np.interp(u, [0, .3, .5, .7, .88, 1], [.13, .092, .078, .054, .038, .044])), 14)
ball(B, 'gold', PALE, (.80, UP(.95), .07), (.085, .085, .07), 9, 14)
tube(B, 'gold', PALE, curve([(.72, UP(.74), .05), (.95, UP(.84), .05), (1.07, UP(1.04), .045), (1.08, UP(1.26), .04)], 6), lambda u: .055 * (1 - u) ** .7 + .002, 8, flat=.6)
tube(B, 'gold', PALE, curve([(.72, UP(.88), .05), (.66, UP(.96), .05), (.64, UP(1.03), .05)], 4), .032, 6, tip=True)
for pts in ([(.58, 1.57, .03), (.50, 1.66, .05), (.44, 1.62, .06), (.43, 1.69, .07)], [(.57, 1.55, .0), (.46, 1.56, -.01), (.39, 1.47, -.01), (.38, 1.54, -.01)],
            [(.57, 1.53, -.02), (.50, 1.46, -.05), (.41, 1.40, -.06), (.39, 1.46, -.07)], [(.61, 1.55, .02), (.64, 1.44, .03), (.62, 1.33, .03), (.56, 1.29, .03)]):
    tube(B, 'gold', PALE, curve([(x, UP(y), z) for x, y, z in pts], 5), lambda u: .036 * (1 - u) ** .6 + .003, 8)

# 땅을 짚은 세 발
for a, turn in ((-1.05, 1), (.55, 1), (2.75, -1)):
    hip = around(a, R * .78, UP(.27))
    foot = around(a + .34 * turn, 1.10, UP(.07))
    knee = (hip + foot) / 2 + (0, .17, 0)
    tube(B, 'gold', GOLD, curve([hip, knee, foot + (0, .03, 0)], 7), lambda u: .10 - .055 * u, 10)
    ball(B, 'gold', PALE, tuple(hip + (0, .06, 0)), .095, 8, 12)
    out, side = frame(a + .34 * turn)
    for k in (-1, 0, 1):
        d = out + side * k * .75
        tube(B, 'gold', PALE, curve([foot + (0, .02, 0), foot + d * .085 + (0, .055, 0), foot + d * .155 + (0, -.045, 0)], 4), lambda u: .030 * (1 - u) ** .6 + .002, 7)
# 몸에서 피어오르는 불꽃 갈기
for x, z, h, lean in ((-.66, .10, .50, .16), (-.53, .16, .60, .13), (-.40, .20, .66, .10), (-.10, -.22, .62, -.02), (.02, -.24, .52, -.03)):
    tube(B, 'gold', PALE, curve([(x, UP(.36), z), (x + lean * .3, UP(.36 + h * .4), z), (x + lean * 1.25, UP(.36 + h * .72), z), (x + lean, UP(.36 + h), z)], 6), lambda u: .045 * (1 - u) ** .75 + .002, 8, flat=.55)

# 뚫새김 받침: 둥근 테 안에 맞물린 구름과 물결
def cloud(a, r, size, turn, y=.075, tone=GOLD):
    out, side = frame(a)
    c = around(a, r, UP(y))
    line = spiral(c, size, size * .16, 1.35 * turn, .3, (side * turn, out), 15)
    tail = [c + side * turn * -size * 1.7 + out * size * .55, c + side * turn * -size * .5 + out * size * 1.12]
    line = curve([tail[0], tail[1], line[2]], 4)[:-1] + line[2:]
    tube(B, 'gold', tone, line, lambda u: size * (.10 + .20 * math.sin(math.pi * min(u * 1.15, 1)) ** .8), 7)
for k in range(15):
    cloud(k / 15 * math.tau, 1.05, .125, 1 if k % 2 else -1, .075, (GOLD, PALE)[k % 2])
for k in range(9):
    cloud((k + .4) / 9 * math.tau, .60, .115, 1 if k % 2 else -1, .085, (DEEP, GOLD)[k % 2])
for k in range(30):                                                       # 테두리를 이루는 물결 깃
    a = k / 30 * math.tau
    pts = [around(a + t * .34, 1.13 + .06 * math.sin(t * math.pi), UP(.045 + .035 * math.sin(t * math.pi))) for t in np.linspace(0, 1, 9)]
    tube(B, 'gold', (GOLD, PALE, DEEP)[k % 3], pts, lambda u: .034 * math.sin(math.pi * (.12 + .8 * u)) + .004, 7)
for k in range(10):                                                       # 안쪽을 잇는 줄기
    a = (k + .2) / 10 * math.tau
    tube(B, 'gold', DEEP, curve([around(a, .30, UP(.08)), around(a + .25, .55, UP(.11)), around(a + .1, .82, UP(.09)), around(a + .3, 1.05, UP(.06))], 5), .030, 6)
tube(B, 'gold', DEEP, [around(t, .30, UP(.08)) for t in np.linspace(0, math.tau, 25)], .032, 7)

# ======== 돌 받침과 조명
lathe(B, 'stone', '#8f8d86', [(2.02, 0), (2.02, .10), (1.98, .14), (1.76, .145)], (0, 0, 0), n=48, sharp=30)
lathe(B, 'stone', '#a9a69d', [(1.76, .10), (1.76, .24), (1.72, .28), (1.52, .285)], (0, 0, 0), n=48, sharp=30)
lathe(B, 'stone', '#bdb9ae', [(1.40, .24), (1.40, .52), (1.50, .56), (1.50, .60), (1.47, .62)], (0, 0, 0), n=48, sharp=30)
for k in range(24):                                                      # 돌에 새긴 연꽃잎
    a = k / 24 * math.tau
    out, side = frame(a)
    def f(u, v):
        w = .185 * math.sin(math.pi * (.2 + .5 * v)) ** .7 * (1 - .75 * smooth(np.array(v), .7, 1.0) * 1)
        r = 1.41 + .075 * (1 - u * u) * math.sin(math.pi * (.12 + .7 * v)) + .02 * v
        return around(a + u * w / 1.4, r, .285 + .245 * v * (1 - .1 * u * u))
    v = [f(u, t) for t in np.linspace(0, 1, 7) for u in np.linspace(-1, 1, 7)]
    hard(B, 'stone', '#cbc7bb', v, [(j * 7 + i, j * 7 + i + 1, (j + 1) * 7 + i + 1, (j + 1) * 7 + i) for j in range(6) for i in range(6)], sharp=70)
for k in range(8):                                                       # 바닥에서 비추는 등
    a = (k + .5) / 8 * math.tau
    at = around(a, 1.64, .285)
    lathe(B, 'dark', '#2b2a28', [(.075, 0), (.075, .05), (.055, .055)], tuple(at), n=14)
    lathe(B, 'glow', '#ffe0a0', [(.054, .056), (.001, .064)], tuple(at), n=14)


# 매끈한 금속 조각은 꼭짓점 색으로 바꾸고, 도금이 남은 곳과 벗겨진 곳을 나눈다
for o in objects:
    if o['look'] == 'gold' and not o.get('point'):
        paint(o, o.data.color_attributes['Color'].data[0].color[:3])


def patina():
    for o in objects:
        if o['look'] not in ('gold', 'stone'):
            continue
        mesh = o.data
        layer = mesh.color_attributes['Color']
        c = np.empty(len(layer.data) * 4, 'f'); layer.data.foreach_get('color', c); c = c.reshape(-1, 4)
        p = np.empty(len(mesh.vertices) * 3, 'f'); mesh.vertices.foreach_get('co', p); p = p.reshape(-1, 3)
        if layer.domain == 'CORNER':
            i = np.empty(len(mesh.loops), 'i'); mesh.loops.foreach_get('vertex_index', i); p = p[i]
        x, y, z = p.T
        k = np.sin(x * 7.1 + 1.7 * np.sin(z * 5.3)) * np.sin(y * 6.3 + 1.3 * np.sin(x * 4.1)) * np.sin(z * 4.7 + 1.9 * np.sin(y * 6.7))
        k = np.clip(k * 1.6, -1, 1)[:, None]
        if o['look'] == 'gold':
            c[:, :3] = np.where(k > 0, c[:, :3] * (1 - .32 * k) + rgb(RUST) * .32 * k, c[:, :3] * (1 - .08 * k))
        else:
            c[:, :3] *= 1 + .06 * k
        layer.data.foreach_set('color', c.astype('f').ravel())
patina()
if '--save' in sys.argv:
    import bpy
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--save') + 1])
export('incense-burner.glb', reach=.32, dark=.30, compress=True)
