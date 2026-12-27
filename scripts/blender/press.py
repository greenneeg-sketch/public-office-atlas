"""기자단·브리핑 발언자와 그 장비. 실제 인물을 닮지 않은 가상의 얼굴이다.

실행: Blender --background --python scripts/blender/press.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/reporters.glb assets/models/reporters.glb
사람은 똑바로 서서 팔을 내린 자세로 만든다(x+가 그 사람의 왼쪽, z+가 앞, 발바닥이 y=0).
src/press-figure.js가 사람마다 필요한 조각을 골라 뼈대에 묶고, 재질 이름(jacket, sleeve, skin, hair …)마다 색을 입힌다.
fixed, eye, gloss는 여기서 정한 색을 그대로 쓴다. 관절 자리는 src/crew-pose.js의 rest와 같아야 한다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, mix, sculpt, slab, smin, smooth, tube
from people import side, smax

SHOULDER, ELBOW, WRIST = (.122, .648), .518, .398
HEAD = .824
NAMES = ['neck', 'body-suit', 'body-slim', 'body-vest', 'body-puffer', 'tie', 'scarf', 'badge-suit', 'badge-slim', 'badge-vest', 'badge-puffer', 'bag', 'pack',
         *(f'arm{s}-{k}' for s in 'RL' for k in ('suit', 'puffer')), *(f'hand{s}-{k}' for s in 'RL' for k in ('open', 'grip')), 'handR-cup', 'handR-pen', 'handL-hold',
         *(f'leg{s}' for s in 'RL'), *(f'foot{s}-{k}' for s in 'RL' for k in ('shoe', 'sneaker'))]
HEADS = ['head-a', 'head-b', 'head-w', 'hair-part', 'hair-comma', 'hair-crop', 'hair-bob', 'hair-tail', 'glasses', 'headset']
GEAR = ['camera', 'microphone', 'notebook', 'tripod-head', 'tripod-leg']
begin({**{n: (0, 0, 0) for n in NAMES + GEAR}, **{n: (0, 0, 0) for n in HEADS}},
      {**{k: (.85, 0, 0) for k in ('jacket', 'lapel', 'sleeve', 'shirt', 'pants', 'fixed')}, 'skin': (.55, 0, 0), 'hair': (.5, 0, 0), 'eye': (.08, 0, 0), 'gloss': (.25, 0, 0)})
ONE = '#ffffff'
gauss = lambda v, c, r: np.exp(-((v - c) / r) ** 2)


def poly(u, v, points):
    """(u, v) 평면에서 다각형까지의 거리. 안쪽이 음수다."""
    d, inside = None, np.zeros(u.shape, bool)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        ex, ey, wx, wy = bx - ax, by - ay, u - ax, v - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2
        d = q if d is None else np.minimum(d, q)
        cross = ex * wy - ey * wx
        inside ^= ((v >= ay) != (v >= by)) & ((cross > 0) == (by > ay))
    return np.where(inside, -1, 1) * np.sqrt(d)


def front(base, x, y, away=1):
    """옷 겉면의 z. away=-1이면 등 쪽."""
    z = np.linspace(0, .16, 641)
    d = base(np.stack([np.full(641, x), np.full(641, y), z * away], -1).astype('f'))
    out = np.nonzero(d < 0)[0]
    return away * (z[out[-1]] if len(out) else 0)


def patch(joint, look, base, outline, thick, color=ONE, tris=90, voxel=.0026, away=1, sink=.006):
    """옷 겉면을 따라 휘는 덧감: 깃, 주머니, 이름표 줄."""
    xs, ys = [q[0] for q in outline], [q[1] for q in outline]
    field = lambda p: smax(smax(smax(base(p) - thick, poly(p[..., 0], p[..., 1], outline), .0022), -(base(p) + sink), .002), -away * p[..., 2], .001)
    lo, hi = (min(xs) - .008, min(ys) - .008, -.004 if away > 0 else -.13), (max(xs) + .008, max(ys) + .008, .13 if away > 0 else .004)
    return sculpt(joint, look, field, lo, hi, voxel, color, tris)


flip = lambda outline: [(-x, y) for x, y in outline][::-1]


# ---- 몸통
def torso(w=1.0, waist=1.0, bust=0.0, grow=0.0, hem=.352):
    def field(p):
        q = side(p)
        d = ellipsoid(p, (0, .588, .001), (.107 * w, .090, .067))
        d = smin(d, limb(q, (0, .660, -.008), (.106, .642, -.004), .041, .034), .05)
        d = smin(d, limb(q, (0, .690, -.012), (.060, .672, -.010), .030, .022), .03)
        d = smin(d, ellipsoid(p, (0, .490, 0), (.090 * w * waist, .095, .060 * waist)), .07)
        d = smin(d, limb(p, (-.040, .385, -.006), (.040, .385, -.006), .0715, .0715), .07)
        if bust:
            d = smin(d, ellipsoid(q, (.040, .592, .048), (.032, .030, .028)), .035)
        return smax(d - grow, hem - p[..., 1], .006)
    return field


def folds(p, n):
    """허리와 겨드랑이의 옷 주름"""
    a = np.arctan2(p[:, 0], p[:, 2])
    pull = .0016 * np.sin(p[:, 1] * 210 + np.abs(a) * 5 + np.sin(a * 3)) * gauss(p[:, 1], .47, .05) * smooth(np.abs(p[:, 0]), .03, .08)
    return pull + .0011 * np.sin(p[:, 1] * 150 - np.abs(a) * 7) * gauss(p[:, 1], .60, .04) * smooth(np.abs(p[:, 0]), .06, .10)


def collar(joint, look, r, y0, y1, thick, drop, color=ONE, tris=420, gap=.010, lean=.0):
    """목을 두르는 깃. drop은 앞이 내려오는 정도, gap은 앞이 벌어진 너비."""
    def field(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2] + .006
        fall = drop * smooth(z, -.02, .045)
        d = np.abs(np.hypot(x, z * .95) - r - lean * (y - y0 + fall)) - thick
        d = smax(smax(d, y0 - fall - y, .003), y - y1 + fall, .003)
        return smax(d, gap - np.abs(x) + (y1 - fall - y) * -.12, .003) if gap else d
        # 앞 가운데는 비운다
    sculpt(joint, look, lambda p: np.where(p[..., 2] > 0, field(p), smax(smax(np.abs(np.hypot(p[..., 0], (p[..., 2] + .006) * .95) - r - lean * (p[..., 1] - y0)) - thick,
           y0 - drop * smooth(p[..., 2] + .006, -.02, .045) - p[..., 1], .003), p[..., 1] - y1 + drop * smooth(p[..., 2] + .006, -.02, .045), .003)),
           (-.09, y0 - drop - .02, -.09), (.09, y1 + .02, .09), .0028, color, tris)


def seam(joint, base, x0, x1, y, color='#1c2327', r=.0011, away=1, look='fixed'):
    tube(joint, look, color, [(x, y, front(base, x, y, away) + away * .0004) for x in np.linspace(x0, x1, 5)], r, 4)


def button(joint, base, x, y, color='#1d2428', r=.0058):
    lathe(joint, 'gloss', color, [(r, 0), (r, .0022), (r * .75, .0030), (r * .6, .0022), (.0005, .0022)], (x, y, front(base, x, y) - .0004), 'z', 10)


lathe('neck', 'skin', ONE, [(.044, .665), (.0365, .69), (.0345, .72), (.036, .755), (.040, .778)], (0, 0, -.004), n=20)
SUIT_V = [(-.033, .735), (.033, .735), (.0045, .528), (-.0045, .528)]
LAPEL = [(.026, .722), (.046, .706), (.0600, .672), (.0725, .664), (.0610, .632), (.0065, .518), (.0025, .532)]
for name, base in (('body-suit', torso()), ('body-slim', torso(.90, .88, 1))):
    sculpt(name, 'jacket', lambda p, b=base: smax(b(p), -np.where(p[..., 2] > 0, poly(p[..., 0], p[..., 1], SUIT_V), 1), .003),
           (-.17, .34, -.11), (.17, .74, .11), .0040, ONE, 1900, folds)
    patch(name, 'shirt', lambda p, b=base: b(p) + .0045, [(-.040, .725), (.040, .725), (.010, .522), (-.010, .522)], 0, tris=130, sink=.004)
    for f in (lambda o: o, flip):
        patch(name, 'lapel', base, f(LAPEL), .0050, tris=170)
        patch(name, 'lapel', base, f([(.044, .452), (.086, .458), (.086, .444), (.044, .438)]), .0036, tris=60)                 # 주머니 덮개
    patch(name, 'shirt', base, [(-.074, .615), (-.046, .619), (-.050, .631), (-.060, .625), (-.071, .628)], .0035, '#f2efe6', 50)          # 손수건
    for y in (.505, .462):
        button(name, base, .004, y)
    seam(name, base, .003, .006, .40)
    tube(name, 'fixed', '#1c2327', [(.0045, y, front(base, .0045, y) + .0003) for y in np.linspace(.52, .356, 9)], .0010, 4)                     # 앞섶
    tube(name, 'fixed', '#1c2327', [(0, y, front(base, 0, y, -1) - .0003) for y in np.linspace(.43, .356, 5)], .0012, 4)                         # 뒤트임
    collar(name, 'lapel', .0490, .682, .708, .0036, .012, gap=.034, lean=.25)
    collar(name, 'shirt', .0425, .690, .722, .0024, .014, gap=.005, lean=.08)
suit, slim = torso(), torso(.90, .88, 1)

vest = torso(1.02, 1.02, grow=.004, hem=.362)
VEST_V = [(-.036, .74), (.036, .74), (.0055, .600), (.0040, .35), (-.0040, .35), (-.0055, .600)]
armhole = lambda p: np.linalg.norm(np.stack([(np.abs(p[..., 0]) - .128) * .9, (p[..., 1] - .632) * .62], -1), axis=-1) - .034
sculpt('body-vest', 'sleeve', torso(), (-.17, .34, -.11), (.17, .74, .11), .0044, ONE, 1200, folds)
sculpt('body-vest', 'jacket', lambda p: smax(smax(smax(vest(p) - .004, -(vest(p) + .004), .002), -np.where(p[..., 2] > 0, poly(p[..., 0], p[..., 1], VEST_V), 1), .003), -armhole(p), .004),
       (-.17, .34, -.12), (.17, .74, .12), .0034, ONE, 2300, folds)
for f in (lambda o: o, flip):
    for x0, x1, y0, y1 in ((.022, .076, .408, .464), (.026, .072, .540, .590)):
        patch('body-vest', 'jacket', vest, f([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]), .0135, tris=130)
        patch('body-vest', 'lapel', vest, f([(x0 - .002, y1 - .018), (x1 + .002, y1 - .018), (x1 + .002, y1 + .004), (x0 - .002, y1 + .004)]), .0165, tris=90)
        s = 1 if f([(1, 0)])[0][0] > 0 else -1
        x, y = s * (x0 + x1) / 2, y1 - .012
        ball('body-vest', 'gloss', '#c9c2ac', (x, y, front(vest, x, y) + .0165), (.0032, .0032, .0014), 5, 8)
    patch('body-vest', 'fixed', vest, f([(.0045, .600), (.0085, .600), (.0070, .362), (.0040, .362)]), .0058, '#b7b09a', 60)                    # 지퍼
patch('body-vest', 'lapel', vest, [(-.075, .56), (.075, .56), (.075, .65), (-.075, .65)], .0070, tris=160, away=-1)                         # 등판
patch('body-vest', 'fixed', vest, [(-.060, .592), (.060, .592), (.060, .622), (-.060, .622)], .0085, '#e9e6da', 60, away=-1)                 # 등의 반사띠
collar('body-vest', 'sleeve', .0430, .690, .724, .0034, .016, gap=.004)
collar('body-vest', 'lapel', .0500, .684, .706, .0040, .012, gap=.030)

quilt = lambda p: .0048 * np.sqrt(np.abs(np.sin((p[..., 1] - .352) / .037 * math.pi)))
puff = torso(1.03, 1.10, grow=.0055, hem=.345)
sculpt('body-puffer', 'jacket', lambda p: puff(p) - quilt(p) * smooth(np.abs(p[..., 0]) + np.where(p[..., 2] > 0, 0, 1), .004, .016), (-.19, .33, -.13), (.19, .75, .13), .0036, ONE, 2700)
patch('body-puffer', 'fixed', puff, [(-.0042, .700), (.0042, .700), (.0042, .350), (-.0042, .350)], .0036, '#20292e', 110)
for y in (.44, .56, .67):
    block('body-puffer', 'gloss', '#c8ccca', (.006, .010, .004), (0, y, front(puff, 0, y) + .0052), bevel=.001)
for f in (lambda o: o, flip):
    patch('body-puffer', 'fixed', lambda p: puff(p) - .0035, f([(.056, .465), (.061, .467), (.082, .412), (.077, .410)]), .0030, '#20292e', 40)
collar('body-puffer', 'jacket', .0520, .680, .728, .0095, .010, gap=.006, tris=700)
collar('body-puffer', 'shirt', .0420, .690, .736, .0030, .010, gap=0)

patch('tie', 'lapel', lambda p: suit(p) + .0040, [(-.0085, .712), (.0085, .712), (.0060, .693), (.0135, .580), (0, .545), (-.0135, .580), (-.0060, .693)], .0055,
      lambda p, n: np.repeat((.82 + .30 * (np.sin((p[:, 0] + p[:, 1]) * 620) > .25))[:, None], 3, 1), 260, .0018)
patch('tie', 'lapel', lambda p: suit(p) + .0040, [(-.0100, .716), (.0100, .716), (.0066, .694), (-.0066, .694)], .0100, tris=60)


def knit(p, n):
    a = np.arctan2(p[:, 0], p[:, 2])
    return .0009 * np.sin(a * 26 + p[:, 1] * 200)


def scarf(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    ring = np.hypot(np.hypot(x, (z + .004) * .92) - .053, (y - .711 + .22 * (z - .01)) * .86) - .0165
    ring = smin(ring, np.hypot(np.hypot(x - .004, (z + .002) * .90) - .055, (y - .690 + .30 * z) * .95) - .0135, .008)
    tail = smax(smax(slim(p) - .013, -(slim(p) - .001), .003), poly(x, y, [(.012, .69), (.046, .69), (.052, .545), (.018, .540)]), .004)
    return smin(ring, np.where(z > 0, tail, 1), .012)


sculpt('scarf', 'lapel', scarf, (-.09, .53, -.09), (.09, .75, .12), .0028, lambda p, n: np.where(np.abs(np.sin(p[:, 1] * 95))[:, None] > .90, .62, 1.0) * np.ones((1, 3)), 1500, knit)

for name, base in (('badge-suit', suit), ('badge-slim', slim), ('badge-vest', vest), ('badge-puffer', lambda p: puff(p) - .0045)):   # 목걸이 출입증
    x0 = .010
    for f in (lambda o: o, flip):
        s = 1 if f([(1, 0)])[0][0] > 0 else -1
        tube(name, 'fixed', '#1d6f8f', [(s * (.004 + .030 * t) , .560 + .146 * t, front(base, s * (.004 + .030 * t), .560 + .146 * t) + .0046 + .003 * t) for t in np.linspace(0, 1, 9)], .0028, 5, flat=.5)
    z = front(base, 0, .53) + .0075
    block(name, 'gloss', '#c4cacb', (.007, .012, .004), (0, .557, z + .001), bevel=.001)
    block(name, 'gloss', '#f6f5ee', (.040, .052, .0032), (0, .525, z), bevel=.002, rot=(-.05, 0, 0))
    block(name, 'fixed', '#1d6f8f', (.0385, .013, .0010), (0, .5425, z + .0018), bevel=0, rot=(-.05, 0, 0))
    block(name, 'fixed', '#9a8375', (.013, .016, .0010), (-.0095, .524, z + .0020), bevel=0, rot=(-.05, 0, 0))
    for y, w in ((.529, .014), (.523, .012), (.517, .014), (.508, .030)):
        block(name, 'fixed', '#5a666b', (w, .0020, .0010), (.0085 if y > .51 else 0, y, z + .0021), bevel=0, rot=(-.05, 0, 0))


def strap(joint, base, top, bottom, width, color, off=.004):
    """어깨에서 반대쪽 허리로 몸을 감는 끈"""
    for away in (1, -1):
        path = [(top[0] + (bottom[0] - top[0]) * t, top[1] + (bottom[1] - top[1]) * t) for t in np.linspace(.04, .97, 15)]
        pts = [(x, y, front(base, x, y, away) + away * off) for x, y in path]
        tube(joint, 'fixed', color, [(top[0] + .003, top[1] + .004, 0), *pts], width, 6, flat=1)


# 어깨 가방: 등 뒤 허리에 걸친다. 흔드는 팔과 부딪치지 않는다
bag_base = lambda p: puff(p) - .0045
for away, bottom in ((1, (-.104, .425)), (-1, (.030, .450))):
    path = [(.060 + (bottom[0] - .060) * k, .698 + (bottom[1] - .698) * k) for k in np.linspace(.04, 1, 14)]
    tube('bag', 'fixed', '#4a3a2c', [(.063, .702, 0), *[(x, y, front(bag_base, x, y, away) + away * .004) for x, y in path]], .0062, 6, flat=1)
tube('bag', 'fixed', '#4a3a2c', curve([(-.104, .425, front(bag_base, -.104, .425) + .004), (-.122, .418, .004), (-.112, .428, -.050), (-.092, .436, -.090)], 4), .0062, 6, flat=1)
BZ = -.103
block('bag', 'fixed', '#5d4936', (.150, .108, .044), (-.028, .388, BZ), bevel=.011, segments=3)
block('bag', 'fixed', '#6f5842', (.152, .076, .010), (-.028, .410, BZ - .024), bevel=.005)
block('bag', 'fixed', '#6f5842', (.154, .010, .050), (-.028, .4435, BZ), bevel=.005)
for x in (-.068, .012):
    block('bag', 'fixed', '#3d2f23', (.013, .075, .005), (x, .394, BZ - .0300), bevel=.002)
    block('bag', 'gloss', '#c8a868', (.017, .015, .006), (x, .364, BZ - .0320), bevel=.002)
for x in (-.100, .044):
    lathe('bag', 'gloss', '#c8a868', [(.009, -.002), (.009, .002), (.006, .002), (.006, -.002)], (x, .436, BZ), 'x', 12)
# 촬영 기자의 허리 벨트와 배터리 주머니
belt = lambda p: torso(1.02, 1.02, grow=.007, hem=.30)(p)
ring = [(math.sin(a), math.cos(a)) for a in np.linspace(0, math.tau, 25)]


def around(base, a, y):
    r = np.linspace(.02, .19, 681)
    d = base(np.stack([r * math.sin(a), np.full(681, y), r * math.cos(a)], -1).astype('f'))
    return r[np.nonzero(d < 0)[0][-1]]


for y in (.374, .381, .388):
    tube('pack', 'fixed', '#22292d', [(math.sin(a) * around(belt, a, .385), y, math.cos(a) * around(belt, a, .385)) for a in np.linspace(0, math.tau, 33)], .0050, 5)
block('pack', 'gloss', '#9aa3a5', (.026, .022, .008), (0, .381, front(belt, 0, .385) + .004), bevel=.002)
for a, w, h in ((2.25, .050, .066), (1.55, .040, .056), (-2.3, .046, .060)):
    r = around(belt, a, .385) + .015
    at = (math.sin(a) * r, .374, math.cos(a) * r)
    block('pack', 'fixed', '#333c41', (w, h, .030), at, bevel=.006, rot=(0, a, 0))
    block('pack', 'fixed', '#46525a', (w + .003, h * .40, .033), (at[0], .374 + h * .32, at[2]), bevel=.005, rot=(0, a, 0))


# ---- 팔: 어깨에서 소맷부리까지 한 벌. 팔꿈치는 지도 코드가 뼈대로 굽힌다
def sleeve(s, grow, puffy=False):
    x = s * SHOULDER[0]

    def field(p):
        d = limb(p, (x - s * .002, .636, -.002), (x, ELBOW, -.003), .0365 + grow, .0320 + grow)
        d = smin(d, limb(p, (x, ELBOW, -.003), (x, .418, .002), .0320 + grow, .0270 + grow), .012)
        d = smin(d, ellipsoid(p, (x - s * .017, .643, -.003), (.044 + grow, .034 + grow, .038 + grow)), .022)
        if puffy:
            d = d - .0044 * np.sqrt(np.abs(np.sin((p[..., 1] - .418) / .034 * math.pi)))
        return smax(d, .412 - p[..., 1], .004)
    return field


def creases(p, n):
    a = np.arctan2(p[:, 0] - np.sign(p[:, 0]) * .122, p[:, 2])
    return .0017 * np.sin((p[:, 1] - ELBOW) * 230 + a * 1.4) * gauss(p[:, 1], ELBOW, .036) + .0010 * np.sin(p[:, 1] * 190 - a * 2) * gauss(p[:, 1], .435, .02)


for j, s in (('armR', -1), ('armL', 1)):
    x = s * SHOULDER[0]
    lo, hi = (min(x - .06, x + .06), .40, -.065), (max(x - .06, x + .06), .71, .065)
    sculpt(j + '-suit', 'sleeve', sleeve(s, 0), lo, hi, .0036, ONE, 900, creases)
    sculpt(j + '-puffer', 'sleeve', sleeve(s, .003, True), lo, hi, .0034, ONE, 1150)
    for k, color, r in (('-suit', '#f1efe6', .0245), ('-puffer', '#20292e', .0275)):
        lathe(j + k, 'fixed', color, [(r - .004, .420), (r, .418), (r + .0005, .400), (r - .0025, .398), (r - .005, .402)], (x, 0, .001), n=16)
    for i in range(3):
        ball(j + '-suit', 'gloss', '#20272b', (x + s * .0265, .4205 + i * .009, -.010), (.0014, .0032, .0032), 4, 7)


# ---- 손: 손목이 원점, 손가락은 -y, 손바닥은 몸 쪽, 엄지는 앞(+z)을 본다. 좌표는 (손바닥 쪽 a, 손끝 쪽 b, 엄지 쪽 c)
FINGERS = [(.0138, .0350, .0062), (.0047, .0385, .0064), (-.0046, .0360, .0061), (-.0136, .0285, .0054)]


def finger(base, length, curl):
    a, b, c = base
    out, turn = [base], 0
    for part, bend in zip((.44, .32, .24), curl):
        turn += bend
        a, b = a + math.sin(turn) * length * part, b + math.cos(turn) * length * part
        out.append((a, b, c))
    return out


def hand_bones(curls, thumb):
    bones = [((.001, -.010, 0), (.001, .012, 0), .0170, .0165)]
    for (c, length, r), curl in zip(FINGERS, curls):
        bones.append(((.001, .008, c * .62), (0, .036, c), .0112, .0084))
        path = finger((0, .037, c), length, curl)
        bones += [(p, q, r * (1 - .10 * i), r * (.90 - .10 * i)) for i, (p, q) in enumerate(zip(path, path[1:]))]
    bones += [(p, q, .0088 - .0012 * i, .0076 - .0010 * i) for i, (p, q) in enumerate(zip(thumb, thumb[1:]))]
    return bones


POSES = {
    'open': ([(.22, .30, .18), (.27, .34, .2), (.34, .40, .22), (.44, .46, .26)], [(.004, .008, .012), (.009, .026, .0215), (.014, .041, .0225)]),
    'grip': ([(1.02, 1.22, .72), (1.08, 1.28, .74), (1.12, 1.30, .76), (1.16, 1.30, .8)], [(.005, .008, .012), (.019, .023, .0200), (.031, .036, .0140)]),
    'cup': ([(.30, .52, .34), (.34, .60, .36), (.40, .64, .38), (.46, .66, .40)], [(.004, .008, .012), (.010, .022, .0240), (.020, .037, .0260)]),
    'pen': ([(.62, .82, .30), (.78, .96, .40), (1.10, 1.24, .70), (1.16, 1.30, .8)], [(.005, .008, .012), (.018, .026, .0215), (.0285, .043, .0165)]),
    'hold': ([(.10, .16, .10), (.12, .18, .10), (.14, .20, .12), (.18, .22, .14)], [(.004, .008, .012), (.016, .020, .0220), (.0245, .036, .0170)]),
}


def make_hand(joint, s, pose):
    x = s * SHOULDER[0]
    at = lambda q: (x - s * q[0], WRIST - q[1], q[2])
    bones = [(at(p), at(q), r0, r1) for p, q, r0, r1 in hand_bones(*POSES[pose])]

    def field(p):
        d = None
        for i, (a, b, r0, r1) in enumerate(bones):
            e = limb(p, a, b, r0, r1)
            d = e if d is None else smin(d, e, .010 if i < 1 or r0 > .0105 else .0036)
        return d

    def tone(p, n):
        c = np.ones((len(p), 3))
        tips = np.min([np.linalg.norm(p - np.array(b, 'f'), axis=1) for i, (a, b, r0, r1) in enumerate(bones) if i in (4, 8, 12, 16, len(bones) - 1)], 0)
        return mix(c, np.array([1, .80, .74]), .5 * (1 - smooth(tips, .004, .016)))
    sculpt(joint, 'skin', field, (x - .055, .295, -.045), (x + .055, .425, .050), .0021, tone, 760)


for j, s in (('handR', -1), ('handL', 1)):
    for pose in ('open', 'grip') + (('cup', 'pen') if s < 0 else ('hold',)):
        make_hand(f'{j}-{pose}', s, pose)
pen = lambda t: (-.122 + .031 + t * -.020, .398 - .050 + t * .062, .0150 - t * .020)              # 손에 쥔 펜: t=-.25가 촉
tube('handR-pen', 'gloss', '#173a63', [pen(t) for t in (-.05, .3, .7, .95)], .0036, 9)
tube('handR-pen', 'gloss', '#d8dcdc', [pen(-.30), pen(-.05)], lambda u: .0008 + .0027 * u, 9)
tube('handR-pen', 'gloss', '#d8dcdc', [np.add(pen(.55), (-.0045, .001, 0)), np.add(pen(.97), (-.0045, .001, 0))], .0010, 5)
block('handL-open', 'fixed', '#24292c', (.004, .012, .034), (.1435, .404, .0), bevel=.002)                                       # 손목시계
lathe('handL-open', 'fixed', '#24292c', [(.0205, .398), (.0215, .400), (.0215, .409), (.0205, .411)], (.122, 0, 0), n=18)
lathe('handL-open', 'gloss', '#c7cdd0', [(.0105, .0200), (.0105, .0250), (.0085, .0262), (.0005, .0262)], (.122, .4045, 0), 'x', 14)
lathe('handL-open', 'gloss', '#f4f4ee', [(.0082, .0260), (.0082, .0266), (.0005, .0266)], (.122, .4045, 0), 'x', 14)

# ---- 다리와 신
KNEE, ANKLE, HIP = .205, .048, .385
for j, s in (('legR', -1), ('legL', 1)):
    x = s * .048

    def trousers(p, x=x, s=s):
        d = limb(p, (x * .92, .385, -.004), (x, KNEE, .002), .0530, .0400)
        d = smin(d, limb(p, (x, KNEE, .002), (x, .046, -.004), .0405, .0345), .02)
        d = smin(d, ellipsoid(p, (x * .95, .345, -.022), (.042, .045, .038)), .03)
        return smax(d, .030 - p[..., 1] + .10 * p[..., 2], .004)

    def press_line(p, n, x=x):
        a = np.arctan2(p[:, 0] - x, p[:, 2])
        line = .0016 * (gauss(a, 0, .16) + gauss(np.abs(a), math.pi, .16)) * smooth(p[:, 1], .05, .09)
        return line + .0019 * np.sin(p[:, 1] * 330 + a * 1.5) * gauss(p[:, 1], .055, .022) + .0014 * np.sin(p[:, 1] * 230 + a) * gauss(p[:, 1], KNEE, .025)
    sculpt(j, 'pants', trousers, (min(x - .08, x + .08), .02, -.08), (max(x - .08, x + .08), .47, .08), .0042, ONE, 1150, press_line)
for j, s in (('footR', -1), ('footL', 1)):
    x = s * .048
    turn = s * .10                                                    # 발끝을 살짝 벌린다
    foot = lambda t, w: (x + math.sin(turn) * t + w, t)

    def upper(p, wide=1.0, high=0.0):
        q = np.stack([p[..., 0] - x - math.sin(turn) * p[..., 2], p[..., 1], p[..., 2]], -1)
        d = ellipsoid(q, (0, .034, -.012), (.0285 * wide, .034, .038))
        d = smin(d, ellipsoid(q, (0, .024 + high, .050), (.0310 * wide, .0225 + high, .050)), .03)
        d = smin(d, limb(q, (0, .060, -.012), (0, .035, .016), .024, .024), .02)
        return smax(d, .009 - p[..., 1], .003)
    lo, hi = (x - .055, 0, -.07), (x + .055, .095, .12)
    leather = lambda p, n: np.repeat((.80 + .20 * smooth(p[:, 1], .012, .030))[:, None], 3, 1) * np.array([.105, .055, .034])
    sculpt(j + '-shoe', 'gloss', upper, lo, hi, .0030, leather, 620)
    sculpt(j + '-sneaker', 'fixed', lambda p: upper(p, 1.06, .002), lo, hi, .0030, lambda p, n: np.where((gauss(p[:, 2], .012, .010) * (p[:, 1] < .045) > .5)[:, None], np.array([[.85, .84, .80]]), np.array([[.10, .12, .15]])), 620)
    for k, look, color, t in (('-shoe', 'fixed', '#17120f', 0), ('-sneaker', 'fixed', '#ece9e0', .0025)):
        outline = [(foot(.020 + math.sin(a) * (.083 if math.sin(a) > 0 else .073), math.cos(a) * ((.031 if math.sin(a) > 0 else .027) + t))) for a in np.arange(20) / 20 * math.tau]
        slab(j + k, look, color, outline, 0, .0115 + t * 1.6, 'y', bevel=.002)
    for k, color in (('-shoe', '#0e0b09'), ('-sneaker', '#f2efe6')):
        for i in range(4):
            t = .018 + i * .0105
            z = .0565 - i * .0050
            a, b = foot(t, -.0105), foot(t + .004, .0105)
            tube(j + k, 'fixed', color, [(a[0], z - .001, a[1]), ((a[0] + b[0]) / 2, z + .0026, t + .002), (b[0], z - .001, b[1])], .0014, 4)


# ---- 머리: 가운데가 (0, .824, 0), 여기서는 가운데를 원점으로 만든다
EYE = (.0305, .0085, .0525)
R = .0166


def bare(p, wide=1.0, jaw=1.0, chin=0.0):
    q = side(p)
    d = ellipsoid(p, (0, .036, -.014), (.0755 * wide, .0815, .0895))
    d = smin(d, ellipsoid(p, (0, -.030, .016), (.0565 * wide, .068, .058)), .045)
    d = smin(d, ellipsoid(q, (.0340 * jaw, -.054, .008), (.0180, .024, .030)), .035)
    return smin(d, ellipsoid(p, (0, -.0915 + chin, .0430), (.0175 * jaw, .0145, .0165)), .030)


def make_face(wide=1.0, jaw=1.0, chin=0.0, nose=1.0, lips=1.0, open_=1.0, brow=1.0, ears=True):
    def field(p):
        q = side(p)
        d = bare(p, wide, jaw, chin)
        d = smin(d, ellipsoid(q, (.0430 * wide, -.018, .0440), (.0170, .0160, .0180)), .028)                       # 광대
        d = smin(d, limb(q, (.004, .0320, .0720), (.0480, .0300, .0510), .0080 * brow, .0065 * brow), .022)         # 눈두덩
        d = smax(d, -ellipsoid(q, (.0290, .0085, .0830), (.0190, .0100, .0150)), .014)                            # 눈구멍
        d = smin(d, limb(p, (0, .0220, .0690), (0, -.0190, .0870), .0052 * nose, .0072 * nose), .014)
        d = smin(d, ellipsoid(p, (0, -.0245, .0885), (.0092 * nose, .0080, .0088)), .008)
        d = smin(d, ellipsoid(q, (.0112 * nose, -.0275, .0790), (.0060, .0058, .0085)), .006)
        d = smax(d, -ellipsoid(q, (.0058 * nose, -.0335, .0850), (.0028, .0026, .0042)), .002)                      # 콧구멍
        d = smin(d, ellipsoid(p, (0, -.0510, .0540), (.0290, .0200, .0190)), .024)                                # 입 둘레
        d = smax(d, -limb(p, (0, -.0365, .0820), (0, -.0440, .0790), .0018, .0020), .005)                          # 인중
        d = smin(d, limb(q, (.0030, -.0482, .0745), (.0195, -.0515, .0655), .0030 * lips, .0012), .004)
        d = smin(d, limb(q, (0, -.0575, .0735), (.0160, -.0535, .0665), .0037 * lips, .0016), .005)
        d = smax(d, -limb(q, (0, -.0530, .0805), (.0225, -.0505, .0690), .0010, .0010), .0020)                       # 입술 사이
        lid = np.linalg.norm(q - np.array(EYE, 'f'), axis=-1) - (R + .0024)
        d = smin(d, smax(lid, q[..., 1] - .026, .004), .006)
        u, v = (q[..., 0] - EYE[0]) / .0152, q[..., 1] - EYE[1] - .0010 - .055 * (q[..., 0] - EYE[0])
        slit = np.maximum(np.abs(u) - 1, np.where(v > 0, v / (.0068 * open_), -v / .0052) - np.sqrt(np.clip(1 - u * u, 0, 1)) ) * .0045
        d = smax(d, -np.where(p[..., 2] > .05, slit, 1), .0016)
        if ears:
            e = smin(ellipsoid(q, (.0760 * wide, .004, -.012), (.0085, .0240, .0155), .18), ellipsoid(q, (.0720 * wide, -.017, -.006), (.0075, .0095, .0085)), .008)
            e = smax(e, -ellipsoid(q, (.0850 * wide, .006, -.010), (.0070, .0165, .0098), .18), .004)
            e = smin(e, ellipsoid(q, (.0755 * wide, .003, -.0165), (.0060, .0110, .0045), .18), .004)
            d = smin(d, e, .006)
        return d
    return field


def skin_tone(beard):
    def tone(p, n):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        c = np.ones((len(p), 3))
        c = mix(c, np.array([.97, .72, .66]), .42 * gauss(x, .042, .020) * gauss(y, -.018, .016) * (z > .02))             # 볼
        c = mix(c, np.array([.95, .74, .68]), .40 * gauss(x, 0, .011) * gauss(y, -.026, .010) * (z > .07))                # 코끝
        c = mix(c, np.array([.86, .68, .62]), .40 * gauss(x, .030, .018) * gauss(y, -.004, .005) * (z > .04))             # 눈 밑
        c = mix(c, np.array([.93, .70, .64]), .45 * (x > .070) * (z < .012) * (np.abs(y) < .03))                          # 귀
        if beard:
            shade = smooth(-y, .030, .052) * smooth(z, -.02, .02) * (1 - gauss(x, 0, .012) * gauss(y, -.053, .010))
            c = mix(c, np.array([.74, .72, .72]), beard * np.clip(shade, 0, 1))
        c = mix(c, np.array([.30, .16, .14]), .8 * gauss(x, .0058, .0026) * gauss(y, -.0335, .0024) * (z > .07))
        return c
    return tone


def cap(joint, look, color, at, r, reach, out, n=14, inner=0):
    """공 겉면의 둥근 조각. 가운데 방향은 z에서 out만큼 바깥으로 돌린다."""
    s = 1 if at[0] > 0 else -1
    v = [(r * math.sin(a) * math.cos(b), r * math.sin(a) * math.sin(b), r * math.cos(a)) for a in np.linspace(max(inner, .001), reach, 3) for b in np.arange(n) / n * math.tau]
    k, m = math.cos(s * out), math.sin(s * out)
    v = [(at[0] + x * k + z * m, at[1] + y, at[2] - x * m + z * k) for x, y, z in v]
    hard(joint, look, color, v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(2) for j in range(n)] + [tuple(range(n))], sharp=80)


def eyes(joint, iris, lash, brow, face, thick):
    for s in (-1, 1):
        at = (s * EYE[0], EYE[1], EYE[2])
        ball(joint, 'eye', '#efe9e2', at, R, 9, 14)
        cap(joint, 'eye', '#17100d', at, R + .00025, .52, .06)
        cap(joint, 'eye', iris, at, R + .00045, .455, .06)
        cap(joint, 'eye', '#0a0706', at, R + .00065, .215, .06)
        ball(joint, 'eye', '#ffffff', (s * EYE[0] + .0030, EYE[1] + .0032, EYE[2] + R - .0001), (.0014, .0014, .0007), 5, 7)
        edge = lambda u, up: (s * (EYE[0] + .0152 * u), EYE[1] + .0010 + .055 * .0152 * u + (.0068 if up else -.0052) * math.sqrt(max(0, 1 - u * u)))
        for up in (True, False):
            pts = []
            for u in np.linspace(-1, 1, 11):
                x, y = edge(u, up)
                z = EYE[2] + math.sqrt(max(1e-6, (R + (.0032 if up else .0022)) ** 2 - (x - at[0]) ** 2 - (y - at[1]) ** 2))
                pts.append((x, y, z))
            if lash > 1 and up:
                pts.append((s * (EYE[0] + .0178), EYE[1] + .0052, pts[-1][2] - .0012))
            tube(joint, 'fixed', '#1a110e' if up else '#6d4b41', pts, (lambda u: (.0008 + .0009 * u) * lash) if up else .00045, 5)
        arch = [(.0130, .0322), (.0240, .0346), (.0350, .0352), (.0450, .0328), (.0520, .0288)]
        shape = [(s * x, y + thick * (1 - i * .16)) for i, (x, y) in enumerate(arch)] + [(s * x, y - thick * (1 - i * .20)) for i, (x, y) in reversed(list(enumerate(arch)))]
        patch(joint, 'hair', face, shape if s > 0 else shape[::-1], .0016, lambda p, n: np.repeat((.75 + .25 * np.sin(p[:, 0] * 2300 + p[:, 1] * 900))[:, None], 3, 1), 110, .0014, sink=.003)


def mouth(joint, face, color, lips):
    """입술은 얼굴에 색을 칠하지 않고 얇은 조각으로 얹어 가장자리를 또렷하게 한다. 입꼬리는 살짝 올린다."""
    line = lambda x: -.0532 + 5.5 * x * x
    xs = np.linspace(-.0205, .0205, 13)
    k = np.sqrt(np.clip(1 - (xs / .0205) ** 2, 0, 1))
    upper = [(x, line(x) + .0046 * lips * h * (1 - .22 * math.exp(-(x / .003) ** 2))) for x, h in zip(xs, k)]
    lower = [(x, line(x) - .0058 * lips * h) for x, h in zip(xs, k)]
    middle = [(x, line(x)) for x in xs]
    for outline, tone in ((middle + upper[-2:0:-1], .90), (lower + middle[-2:0:-1], 1.0)):
        patch(joint, 'skin', face, outline, .0009, lambda p, n, tone=tone: np.repeat(np.array([color]) * tone, len(p), 0), 150, .0010, sink=.003)
    tube(joint, 'fixed', '#5a2a26', [(x, line(x), front(face, x, line(x)) + .0004) for x in np.linspace(-.0205, .0205, 11)], .00055, 4)


faces = {
    'head-a': (dict(), (.34, (.86, .60, .56)), ('#3a2114', 1.0, .0028)),
    'head-b': (dict(wide=1.035, jaw=1.10, chin=.004, nose=1.12, open_=.88, brow=1.12), (.55, (.82, .58, .54)), ('#2c1a10', .9, .0034)),
    'head-w': (dict(wide=.955, jaw=.84, chin=.005, nose=.84, lips=1.18, open_=1.16, brow=.80), (0, (.82, .38, .40)), ('#472a19', 1.35, .0018)),
}
for name, (shape, (beard, lipstick), (iris, lash, brow)) in faces.items():
    face = make_face(**shape)
    sculpt(name, 'skin', face, (-.10, -.125, -.115), (.10, .13, .11), .0019, skin_tone(beard), 4000)
    eyes(name, iris, lash, brow, face, brow)
    mouth(name, face, lipstick, shape.get('lips', 1))

# ---- 머리카락: 두피를 덮는 바탕 위에 결을 따라 가닥을 얹는다
C, S = np.array((0, .036, -.014)), np.array((.0755, .0815, .0895))
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
on = lambda v, h: tuple(C + S * unit(v) * (1 + h))


def lock(path, r0, r1):
    """path: [(방향, 두피에서 뜬 높이)]. 끝으로 갈수록 가늘다."""
    pts = [on(v, h) for v, h in path]
    m = len(pts) - 1
    return [(a, b, r0 + (r1 - r0) * (i / m) ** 1.6, r0 + (r1 - r0) * ((i + 1) / m) ** 1.6) for i, (a, b) in enumerate(zip(pts, pts[1:]))]


HAIRLINE = [(.13, .080), (.066, .080), (.050, .070), (.040, .046), (.026, .040), (.023, .000), (.010, -.004), (.006, .026), (-.012, .034), (-.028, .022),
            (-.031, -.018), (-.044, -.050), (-.13, -.056), (-.13, .18), (.13, .18)]


def hair(name, locks, thick=.0055, tris=2400, line=HAIRLINE, voxel=.0026, extra=None, blend=.0060, groove=.0006, around=False, box=((-.125, -.125, -.135), (.125, .165, .125))):
    def field(p):
        d = smax(bare(p) - thick, poly(p[..., 2], p[..., 1], line), .004)
        for a, b, r0, r1 in locks:
            d = smin(d, limb(p, a, b, r0, r1), blend)
        if extra is not None:
            d = smin(d, extra(p), .006)
        return d

    def flow(p):
        if around:
            return np.arctan2(p[:, 0], p[:, 2] + .02) * .8
        return np.arctan2(p[:, 0], p[:, 1] + .10 - p[:, 2] * .35)
    strands = lambda p, n: groove * (np.sin(flow(p) * 74 + np.sin(p[:, 2] * 60) * 1.2) + .6 * np.sin(flow(p) * 131 + p[:, 1] * 30))
    shade = lambda p, n: np.repeat(np.clip(.80 + .22 * np.sin(flow(p) * 74 + np.sin(p[:, 2] * 60) * 1.2) + .14 * np.sin(flow(p) * 131 + p[:, 1] * 30), .45, 1.2)[:, None], 3, 1)
    sculpt(name, 'hair', field, *box, voxel, shade, tris, strands)


rng = np.random.default_rng(7)
jit = lambda k: rng.uniform(-k, k)


def swept(s, rise, fall, count=11):
    """가르마(s쪽)에서 양옆으로 넘긴 머리"""
    out = []
    for i in range(count):
        z = .92 - i * .175
        root = (s * .34, .98, z)
        far = [(root, .03), ((s * -.05, 1.0, z + .04), .06 + rise * max(0, 1 - i * .16)), ((-s * .52, .80, z + .02), .08 + rise * .6 * max(0, 1 - i * .2)),
               ((-s * .90, .40, z * .85), .055), ((-s * 1.0, .02 - fall * (i < 2), z * .72 + jit(.03)), .025)]
        near = [(root, .03), ((s * .70, .74, z), .06), ((s * .96, .30, z * .85), .045), ((s * 1.0, -.04, z * .72 + jit(.03)), .02)]
        out += lock(far, .0155, .0050) + lock(near, .0125, .0045)
    return out


hair('hair-part', swept(1, .10, 0), tris=2400)
comma = swept(-1, .15, .1)
for i, (x, y) in enumerate(((-.12, .10), (.06, .02), (.22, -.02), (.40, .02), (.56, .10))):                 # 이마로 내려온 앞머리
    comma += lock([((-.20 + i * .10, .92, .62), .07), ((-.16 + i * .13, .66, .92), .17), ((x, y + .34, 1.0), .13), ((x + .10, y + .16, 1.0), .055)], .0120, .0030)
hair('hair-comma', comma, tris=2500)

crop = []
for i in range(58):                                                   # 짧게 자르고 앞으로 세운 머리
    a, t = i * 2.399963, math.sqrt((i + .5) / 58)
    v = np.array((math.sin(a) * t * .80, 1.0 - t * t * .42, math.cos(a) * t * .92 - .02))
    crop += lock([(v, .02), (v + np.array((jit(.08), .05, .10 + jit(.05))), .085), (v + np.array((jit(.16), .02, .26 + jit(.08))), .10 + jit(.03))], .0105, .0026)
hair('hair-crop', crop, thick=.0030, tris=2500, groove=.0003)

BOB = [(.13, .086), (.070, .086), (.056, .060), (.048, .020), (.040, -.05), (.030, -.092), (-.13, -.092), (-.13, .18), (.13, .18)]


def bob_shell(p):
    q = side(p)
    d = smin(bare(p) - .011, ellipsoid(p, (0, -.036, -.024), (.083, .076, .076)), .035)
    d = smax(d, -ellipsoid(p, (0, -.030, .078), (.061, .110, .070)), .010)
    d = smax(d, -limb(p, (0, -.14, -.004), (0, -.04, -.004), .050, .046), .010)
    return smax(d, -.090 - p[..., 1] - .10 * p[..., 2], .010)


bob = swept(1, .05, 0, 9)
for s in (-1, 1):
    for i in range(9):                                               # 귀를 덮고 턱선에서 안으로 말린 끝
        a = .62 + i * .24
        x, z = s * math.sin(a), math.cos(a)
        r = 1.0 + .02 * (i % 2)
        pts = [(x * .064, .075, z * .072 - .012), (x * .083 * r, .020, z * .089 * r - .014), (x * .086 * r, -.035, z * .086 * r - .018), (x * .081, -.072 + jit(.002), z * .076 - .018), (x * .067, -.088 + jit(.002), z * .063 - .014)]
        bob += [(p, q, .0135 - .0018 * k, .0135 - .0018 * (k + 1) - (.004 if k == 3 else 0)) for k, (p, q) in enumerate(zip(pts, pts[1:]))]
hair('hair-bob', bob, line=BOB, tris=3800, extra=bob_shell, groove=.0004, around=True)

tail = []
for i in range(15):                                                  # 이마에서 뒤로 당겨 묶은 머리
    a = -1.42 + i * .203
    v = (math.sin(a) * .98, .62 + .30 * math.cos(a), math.cos(a) * .98)
    tail += lock([((v[0], v[1] * .92, v[2] * .98), .015), ((v[0] * .92, v[1] + .42, v[2] * .35), .055), ((v[0] * .50, .80, -.55), .055), ((v[0] * .08, .46, -.95), .06)], .0115, .0085)
for i in range(6):
    dx = (i - 2.5) * .0075
    pts = [(dx * .4, .070, -.108), (dx * 1.2, .066, -.132 - .004 * (i % 2)), (dx * 1.7, .010, -.146), (dx * 1.5 + jit(.004), -.050, -.134), (dx * .8, -.092 + jit(.010), -.118)]
    tail += [(p, q, r, w) for p, q, r, w in zip(pts, pts[1:], (.0095, .0125, .0125, .0100), (.0125, .0125, .0100, .0030))]
for s in (-1, 1):
    tail += lock([((s * .55, .72, .84), .05), ((s * .82, .30, .84), .09), ((s * .88, -.14, .74), .07), ((s * .84, -.50, .66), .03)], .0052, .0016)
hair('hair-tail', tail, thick=.0045, tris=2900, box=((-.115, -.125, -.175), (.115, .155, .115)))
lathe('hair-tail', 'fixed', '#8c2f3b', [(.0100, -.006), (.0150, -.004), (.0150, .004), (.0100, .006)], (0, .069, -.115), 'z', 14)

# 안경과 헤드셋
for s in (-1, 1):
    lens = [(s * .0315 + math.cos(a) * .0185, .0055 + math.sin(a) * .0145 * (1 + .10 * math.sin(a)), .0800 - .0030 * abs(math.cos(a))) for a in np.linspace(0, math.tau, 23)]
    tube('glasses', 'gloss', '#1b1e21', lens, .0014, 6)
    tube('glasses', 'gloss', '#1b1e21', curve([(s * .0500, .0100, .0770), (s * .0700, .0110, .0580), (s * .0800, .0120, .0100), (s * .0815, .0080, -.0170), (s * .0790, -.0060, -.0270)], 4), .0013, 5)
    tube('glasses', 'gloss', '#c9cfd0', [(s * .0100, -.0020, .0830), (s * .0085, -.0060, .0815)], .0011, 5)
tube('glasses', 'gloss', '#1b1e21', curve([(-.0135, .0080, .0800), (0, .0115, .0840), (.0135, .0080, .0800)], 4), .0013, 5)
tube('headset', 'gloss', '#262d31', curve([(-.0880, .004, -.010), (-.0880, .070, -.012), (-.050, .126, -.014), (0, .1415, -.014), (.050, .126, -.014), (.0880, .070, -.012), (.0880, .004, -.010)], 6), .0048, 7, flat=1.5)
lathe('headset', 'fixed', '#14181a', [(.012, 0), (.0225, .002), (.0240, .010), (.0225, .016)], (.0770, .000, -.011), 'x', 18)
lathe('headset', 'gloss', '#39444a', [(.0215, .015), (.0215, .022), (.0150, .0255), (.0005, .0255)], (.0770, .000, -.011), 'x', 18)
block('headset', 'fixed', '#14181a', (.008, .030, .022), (-.0850, .030, -.011), bevel=.004)
tube('headset', 'gloss', '#262d31', curve([(.0980, -.006, -.006), (.0960, -.036, .030), (.0700, -.056, .066), (.0400, -.058, .0860)], 5), .0018, 5)
ball('headset', 'fixed', '#0f1214', (.0370, -.0575, .0880), (.0068, .0058, .0062), 7, 10)

# ---- 어깨에 메는 방송 카메라. 몸통 가운데가 원점, 렌즈가 +z, 손잡이는 (0, .098, .01), 줌 손잡이는 오른쪽(-x)
K, BODY, DARK, RUB, MET = 'camera', '#66747c', '#3c474e', '#23292d', '#a9b4b8'
slab(K, 'fixed', BODY, [(-.085, -.052), (.070, -.052), (.085, -.040), (.085, .030), (.072, .052), (-.074, .052), (-.085, .044)], -.040, .040, 'x', bevel=.005)
slab(K, 'fixed', DARK, [(-.078, -.045), (.030, -.045), (.030, .040), (-.078, .040)], .039, .0445, 'x', bevel=.002)
slab(K, 'fixed', DARK, [(-.078, -.045), (.052, -.045), (.052, .040), (-.078, .040)], -.0445, -.039, 'x', bevel=.002)
block(K, 'gloss', '#11181c', (.003, .032, .044), (.0445, .012, .056), bevel=.002)                                              # 옆 화면
block(K, 'gloss', '#3f7f96', (.001, .026, .037), (.0463, .012, .056), bevel=0)
for i in range(4):                                                  # 화면 아래 단추와 음량 손잡이
    block(K, 'gloss', ('#8f999d', '#8f999d', '#b8422f', '#8f999d')[i], (.003, .005, .006), (.0415, -.013, .041 + i * .010), bevel=.001)
for i in range(2):
    lathe(K, 'gloss', MET, [(.0062, 0), (.0062, .007), (.0050, .008), (.0005, .008)], (.0395, -.031, .047 + i * .018), 'x', 14)
for i in range(6):
    block(K, 'fixed', RUB, (.0022, .0022, .034), (-.0446, -.038 + i * .0045, .066), bevel=0)
for i in range(3):                                                  # 뒤쪽 소리 단자
    lathe(K, 'gloss', MET, [(.0080, 0), (.0080, .005), (.0055, .005), (.0055, .001), (.0005, .001)], (-.0445 + 0, .022 - i * .022, -.058), 'x', 14)
slab(K, 'fixed', RUB, [(-.070, -.052), (.010, -.052), (.006, -.066), (-.018, -.060), (-.042, -.060), (-.066, -.066)], -.030, .030, 'x', bevel=.004)     # 어깨 받침
block(K, 'fixed', '#39454c', (.070, .088, .034), (0, -.002, -.103), bevel=.005)                                                  # 배터리
block(K, 'fixed', DARK, (.074, .010, .037), (0, .012, -.103), bevel=.002)
for i in range(4):
    block(K, 'gloss', '#69c46f' if i < 3 else '#2c3a30', (.004, .004, .002), (-.012 + i * .008, -.026, -.1205), bevel=0)
block(K, 'fixed', DARK, (.060, .070, .022), (0, 0, -.131), bevel=.004)                                                              # 무선 송신기
for s in (-1, 1):
    tube(K, 'fixed', RUB, [(s * .020, .034, -.131), (s * .022, .052, -.132), (s * .030, .112, -.140)], lambda u: .0045 - .0012 * u, 8)
# 위 손잡이
for z, lean in ((-.050, .008), (.058, -.006)):
    block(K, 'fixed', DARK, (.018, .048, .016), (0, .074, z), bevel=.004, lean=(0, lean))
tube(K, 'fixed', DARK, curve([(0, .094, -.056), (0, .0985, -.036), (0, .098, .010), (0, .0985, .050), (0, .0965, .078)], 4), .0085, 10)
tube(K, 'fixed', RUB, [(0, .098, -.026), (0, .098, .040)], .0100, 12)
block(K, 'gloss', '#b8422f', (.007, .004, .010), (0, .1075, .055), bevel=.001)
block(K, 'fixed', DARK, (.024, .013, .018), (0, .1080, .078), bevel=.003)
block(K, 'fixed', '#e9edec', (.040, .026, .022), (0, .1250, .084), bevel=.004)                                                     # 위 조명
block(K, 'gloss', '#fff6d8', (.035, .021, .003), (0, .1250, .0955), bevel=.001)
# 뷰파인더: 왼쪽(+x)으로 나와 오른쪽 눈에 닿는다
tube(K, 'fixed', MET, [(.010, .066, .066), (.086, .066, .066)], .0042, 10)
block(K, 'fixed', DARK, (.026, .030, .012), (.022, .064, .066), bevel=.003)
slab(K, 'fixed', DARK, [(.0840, .047), (.0840, .079), (.1160, .079), (.1160, .047)], .0560, .108, bevel=.005)
lathe(K, 'fixed', RUB, [(.0120, .002), (.0125, -.010), (.0175, -.020), (.0165, -.024), (.0110, -.012), (.0005, -.012)], (.1000, .0630, .0560), 'z', 18)
# 산탄형 마이크
for z in (.050, .080):
    lathe(K, 'fixed', DARK, [(.0105, -.004), (.0125, -.004), (.0125, .004), (.0105, .004)], (-.031, .078, z), 'z', 14)
block(K, 'fixed', DARK, (.008, .024, .008), (-.031, .060, .065), bevel=.001)
tube(K, 'fixed', '#20272b', [(-.031, .078, .020), (-.031, .078, .110)], .0080, 12)
ball(K, 'fixed', '#101415', (-.031, .078, .1420), (.0135, .0135, .0400), 11, 14)
tube(K, 'fixed', RUB, curve([(-.031, .078, .020), (-.034, .070, -.004), (-.044, .048, -.030), (-.0485, .024, -.056)], 5), .0022, 6)
# 렌즈: 마운트, 조리개·줌·초점 고리, 네모 후드
RINGS = [(.0310, .084), (.0310, .092), (.0265, .094), (.0265, .100), (.0290, .101), (.0290, .112), (.0270, .113), (.0270, .120), (.0305, .121), (.0305, .140),
         (.0285, .141), (.0285, .147), (.0330, .148), (.0330, .172), (.0310, .173), (.0310, .180), (.0345, .182), (.0360, .196), (.0320, .196), (.0290, .186), (.0005, .186)]
lathe(K, 'fixed', DARK, RINGS, (0, .002, 0), 'z', 30)
for z0, z1, r, n in ((.122, .139, .0305, 26), (.149, .171, .0330, 30)):
    for i in range(n):
        a = i / n * math.tau
        block(K, 'fixed', RUB, (.0022, .0026, z1 - z0), (math.cos(a) * r, .002 + math.sin(a) * r, (z0 + z1) / 2), bevel=0, rot=(0, 0, a))
for z, r, color in ((.1165, .0274, '#d6b14c'), (.1440, .0289, '#e7ebea'), (.1765, .0314, '#c23b2d')):
    lathe(K, 'gloss', color, [(r, -.0008), (r + .0003, 0), (r, .0008)], (0, .002, z), 'z', 30)
ball(K, 'eye', '#27405a', (0, .002, .1830), (.0285, .0285, .0085), 9, 24)
ball(K, 'eye', '#6d5a92', (-.006, .009, .1890), (.0100, .0100, .0028), 6, 14)
ball(K, 'eye', '#dcecf2', (-.011, .014, .1902), (.0045, .0045, .0018), 5, 10)
W0, H0, W1, H1 = .038, .034, .047, .036
hood = []
for (w, h, z, t) in ((W0, H0, .186, 0), (W1, H1, .230, 0), (W1 - .003, H1 - .003, .230, 0), (W0 - .003, H0 - .003, .188, 0)):
    hood += [(-w, .002 - h, z), (w, .002 - h, z), (w, .002 + h, z), (-w, .002 + h, z)]
hard(K, 'fixed', RUB, hood, [(k * 4 + i, k * 4 + (i + 1) % 4, ((k + 1) % 4) * 4 + (i + 1) % 4, ((k + 1) % 4) * 4 + i) for k in range(4) for i in range(4)], bevel=.0012)
# 오른손이 들어가는 줌 손잡이와 끈
block(K, 'fixed', BODY, (.026, .046, .078), (-.0430, .000, .1390), bevel=.007, segments=3)
block(K, 'fixed', MET, (.012, .008, .024), (-.0430, .0255, .1500), bevel=.003)
ball(K, 'gloss', '#b8422f', (-.0430, .010, .1785), (.0050, .0050, .0030), 5, 10)
band = [(-.0540, 0, .1000), (-.0800, 0, .1080), (-.0880, 0, .1360), (-.0830, 0, .1640), (-.0540, 0, .1740)]
for y in (-.009, -.003, .003, .009):
    tube(K, 'fixed', RUB, curve([(x, y - .004, z) for x, _, z in band], 4), .0033, 5)
tube(K, 'fixed', RUB, curve([(-.040, -.020, .104), (-.044, -.040, .090), (-.036, -.044, .070)], 5), .0024, 6)

# ---- 방송사 마이크: 쥐는 곳이 원점, 위가 +y. 네모 표지는 .062 폭으로 비워 둔다
M = 'microphone'
lathe(M, 'gloss', '#22292d', [(.0070, -.062), (.0088, -.060), (.0092, -.040), (.0100, .010), (.0112, .036), (.0120, .080), (.0145, .084)], (0, 0, 0), n=18)
lathe(M, 'fixed', '#0f1315', [(.0098, -.048), (.0104, -.046), (.0104, -.042), (.0098, -.040)], (0, 0, 0), n=18)
tube(M, 'fixed', '#0f1315', [(0, -.060, 0), (0, -.092, .003)], lambda u: .0032 - .001 * u, 7)
block(M, 'gloss', '#c23b2d', (.004, .008, .002), (0, .022, .0104), bevel=.001)
block(M, 'fixed', '#1a4f7c', (.062, .040, .062), (0, .058, 0), bevel=.004)
for y in (.0365, .0795):
    block(M, 'fixed', '#e9edee', (.0640, .0030, .0640), (0, y, 0), bevel=.001)
foam = lambda p, n: np.repeat((.70 + .30 * (np.sin(p[:, 0] * 900) * np.sin(p[:, 1] * 900) * np.sin(p[:, 2] * 900) > -.2))[:, None], 3, 1) * np.array([.030, .034, .038])
sculpt(M, 'fixed', lambda p: ellipsoid(p, (0, .104, 0), (.0200, .0255, .0200)), (-.03, .07, -.03), (.03, .14, .03), .0022, foam, 520, lambda p, n: .0005 * np.sin(p[:, 0] * 900) * np.sin(p[:, 1] * 900))

# ---- 취재 수첩: 가운데가 원점, 종이가 +y, 위쪽이 +z
N = 'notebook'
block(N, 'fixed', '#1f5b76', (.080, .0035, .112), (0, -.0045, 0), bevel=.001)
block(N, 'fixed', '#f4f1e4', (.076, .0065, .106), (0, .0005, -.001), bevel=.0008)
hard(N, 'fixed', '#faf8ee', [(-.037, .0040, -.052), (.037, .0040, -.052), (.037, .0040, .046), (-.037, .0040, .046), (-.037, .0052, -.050), (.037, .0066, -.048), (.037, .0044, .046), (-.037, .0044, .046)],
     [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
for i in range(8):
    z = .036 - i * .0105
    block(N, 'fixed', '#9fb6c4', (.066, .0004, .0008), (0, .0058, z), bevel=0)
    if i < 5:
        w = (.052, .060, .044, .056, .026)[i]
        for k in range(int(w / .007)):
            block(N, 'fixed', '#2c3a52', (.0050, .0005, .0022 + .0010 * ((k * 7 + i) % 3)), (-.031 + k * .007, .0061, z + .0024), bevel=0)
for i in range(11):
    x = -.034 + i * .0068
    tube(N, 'gloss', '#aeb6b9', [(x, .0042 + .0052 * math.sin(a), .0540 + .0052 * math.cos(a)) for a in np.linspace(0, math.tau, 8)], .0008, 4)

# ---- 삼각대: 머리는 카메라 받침 가운데(위)가 원점, 다리는 위 끝이 원점이고 -y로 뻗는다
T, L = 'tripod-head', 'tripod-leg'
block(T, 'fixed', DARK, (.050, .010, .078), (0, -.005, 0), bevel=.003)
block(T, 'gloss', MET, (.042, .004, .070), (0, -.011, 0), bevel=.001)
block(T, 'fixed', BODY, (.044, .030, .044), (0, -.028, 0), bevel=.006)
lathe(T, 'fixed', DARK, [(.020, -.030), (.024, -.028), (.024, .028), (.020, .030)], (0, -.030, 0), 'x', 20)
for s in (-1, 1):
    lathe(T, 'gloss', MET, [(.013, 0), (.013, s * .006), (.010, s * .008), (.0005, s * .008)], (s * .030, -.030, 0), 'x', 16)
lathe(T, 'fixed', BODY, [(.030, -.078), (.034, -.070), (.032, -.050), (.022, -.044)], (0, 0, 0), n=22)
ball(T, 'gloss', '#c8d46a', (.018, -.049, .018), (.005, .003, .005), 5, 10)
tube(T, 'gloss', MET, [(-.030, -.034, -.004), (-.052, -.062, -.110), (-.066, -.080, -.170)], .0036, 8)                                   # 방향 손잡이
tube(T, 'fixed', RUB, [(-.066, -.080, -.170), (-.080, -.098, -.232)], .0072, 10)
lathe(T, 'fixed', DARK, [(.034, -.100), (.040, -.092), (.040, -.080), (.030, -.076)], (0, 0, 0), n=22)
for s in (-1, 1):
    tube(L, 'fixed', DARK, [(s * .011, -.004, 0), (s * .011, -.300, 0)], .0062, 9)
    tube(L, 'gloss', MET, [(s * .0072, -.270, .004), (s * .0072, -.470, .004)], .0045, 8)
block(L, 'fixed', BODY, (.036, .026, .020), (0, -.008, 0), bevel=.004)
for y in (-.296, -.462):
    block(L, 'fixed', BODY, (.036, .024, .020), (0, y, .002), bevel=.004)
    block(L, 'gloss', '#b8422f', (.010, .014, .008), (.021, y, .002), bevel=.002)
tube(L, 'fixed', DARK, [(0, -.450, .002), (0, -.590, .002)], .0068, 9)
lathe(L, 'fixed', RUB, [(.0080, -.612), (.0125, -.608), (.0125, -.596), (.0070, -.584)], (0, 0, .002), n=14)
tube(L, 'gloss', MET, [(0, -.462, -.004), (0, -.430, -.090)], .0030, 6)                                                              # 벌림대
export('reporters.glb', reach=.045, dark=.62, samples=24, apart=True, compress=True)
