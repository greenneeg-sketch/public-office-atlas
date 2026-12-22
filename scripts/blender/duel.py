"""옥상 대결의 두 인물. 양복 입은 사람과 회색 방문자이며, 실제 인물을 닮지 않은 가상의 얼굴이다.

실행: Blender --background --python scripts/blender/duel.py
관절 이름은 src/rooftop-duel.js가 읽는다. 몸은 발바닥이 y 0인 좌표, 머리는 얼굴 가운데,
다리는 고관절, 손은 손목이 원점이다. 팔(upper, lower)은 길이 1로 만들어 두면 지도 코드가 늘여 잇는다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import (V3, ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, mix, read, rgb, sculpt, slab, smin,
                    smooth, to_blender, tube)
from people import face, face_color, line, shade, side, skull, smax, strand
from texture import noise

PARTS = ('body', 'head', 'leg', 'upper', 'elbow', 'lower', 'fist', 'palm')
begin({f'{who}-{n}': (0, 0, 0) for who in ('suit', 'grey') for n in PARTS}, {'matte': (.72, 0, 0), 'gloss': (.22, 0, 0)})
M = 'matte'
SUIT, LAPEL, SHIRT, TIE, SKIN, HAIR = '#28344a', '#33435c', '#e9e9e6', '#c91f2c', '#dfa583', '#c8a566'
ARM = .24                                          # 팔 마디의 실제 길이. 길이 1로 늘여 내보낸다


def stretch(obj, k):
    p = read(obj.data, 'co') * V3(1, k, 1)
    obj.data.vertices.foreach_set('co', to_blender(p).ravel())


# ==== 양복 입은 사람
def torso(p):
    q = side(p)
    d = ellipsoid(p, (0, .82, -.005), (.225, .25, .155))
    d = smin(d, limb(q, (.02, 1.02, -.012), (.232, .985, -.012), .085, .092), .10)
    d = smin(d, ellipsoid(p, (0, .70, .022), (.212, .19, .165)), .12)
    d = smin(d, limb(p, (-.095, .55, .0), (.095, .55, .0), .158, .158), .10)
    return smax(d, .468 - p[..., 1], .01)


def cloth_folds(p, n):
    s = np.sign(p[:, 0])
    pull = np.sin((p[:, 1] - .69) * 70 + np.abs(p[:, 0]) * 38) * np.exp(-((p[:, 1] - .67) / .07) ** 2) * smooth(np.abs(p[:, 0]), .03, .12)
    arm = np.sin(p[:, 1] * 62 - np.abs(p[:, 0]) * 45) * smooth(np.abs(p[:, 0]), .15, .24) * smooth(p[:, 1], .78, .9) * smooth(1.0 - p[:, 1], 0, .06)
    return .0032 * pull + .003 * arm + .0022 * noise(p, .07, 2, 2) + 0 * s


weave = lambda color: lambda p, n: rgb(color) * (1 + .10 * noise(p, .05, 5, 2))[:, None]
sculpt('suit-body', M, torso, (-.36, .42, -.24), (.36, 1.16, .26), .013, weave(SUIT), 3200, cloth_folds)


def front(x, y):
    """정면에서 본 겉면의 z. 옷깃 자리는 목까지 이어 본다."""
    field = lambda p: smin(torso(p), limb(p, (0, 1.0, -.004), (0, 1.25, -.004), .094, .094), .05)
    p = np.stack([x, y, np.full_like(x, .4)], -1).astype('f')
    for _ in range(40):
        p[:, 2] -= np.clip(field(p), -.05, .05)
    return np.maximum(p[:, 2], .01)


def drape(color, outline, off, look=M, fold=None):
    """(x, y) 윤곽의 옷감을 몸 앞면에 얹는다. off는 겉면에서 떠 있는 두께."""
    obj = slab('suit-body', look, color, outline, 0, 1, bevel=0, grid=.036)
    p = read(obj.data, 'co')
    z = front(p[:, 0], p[:, 1])
    lift = off + (fold(p) if fold else 0)
    p[:, 2] = np.where(p[:, 2] > .5, z + lift, z - .02)
    obj.data.vertices.foreach_set('co', to_blender(p).ravel())
    obj.data.update()


drape(SHIRT, [(-.088, 1.10), (.088, 1.10), (.098, 1.0), (.012, .675), (-.012, .675), (-.098, 1.0)], .004)
drape(TIE, [(-.021, 1.045), (.021, 1.045), (.017, 1.005), (.037, .73), (.03, .665), (-.03, .665), (-.037, .73), (-.017, 1.005)], .010)
drape(TIE, [(-.027, 1.082), (.027, 1.082), (.019, 1.035), (-.019, 1.035)], .023)
for s in (-1, 1):
    w = lambda pts: [(s * x, y) for x, y in pts][::s]
    drape(LAPEL, w([(.080, 1.095), (.112, 1.085), (.168, 1.0), (.128, .973), (.172, .955), (.012, .672), (.006, .70), (.090, .985)]), .015,
          fold=lambda p: .006 * smooth(np.abs(p[:, 0]), .03, .12))
    drape(SHIRT, w([(.018, 1.088), (.06, 1.122), (.098, 1.10), (.082, 1.028), (.046, 1.045)]), .024)
    drape(LAPEL, w([(.115, .665), (.215, .665), (.215, .632), (.115, .632)]), .009)
drape('#f1efe9', [(.112, .905), (.172, .912), (.166, .936), (.146, .925), (.131, .941)], .014)                    # 가슴 손수건
drape('#1a2333', [(.004, .67), (.012, .67), (.028, .475), (.018, .475)], .004)                                     # 앞여밈
for y in (.655, .585):
    ball('suit-body', 'gloss', '#141a24', (-.012, y, float(front(np.array([-.012]), np.array([y]))[0]) + .007), (.012, .012, .007), 6, 10)
lathe('suit-body', M, SKIN, [(.082, 1.03), (.074, 1.10), (.074, 1.20)], (0, 0, -.004), n=18)
lathe('suit-body', M, SHIRT, [(.098, 1.055), (.092, 1.115), (.084, 1.118), (.084, 1.08)], (0, 0, -.004), n=22)     # 옷깃

# 다리와 구두: 고관절 y .53
def trousers(p):
    d = smin(limb(p, (0, .02, 0), (0, -.25, .008), .108, .086), limb(p, (0, -.25, .008), (0, -.47, -.004), .086, .078), .05)
    return smax(d, -.462 - p[..., 1], .008)


def trouser_folds(p, n):
    crease = .007 * np.exp(-(p[:, 0] / .012) ** 2) * (p[:, 2] > 0)
    ankle = np.sin(p[:, 1] * 95 + p[:, 0] * 25) * smooth(-p[:, 1], .34, .43)
    knee = np.sin(p[:, 1] * 80 - p[:, 0] * 40) * np.exp(-((p[:, 1] + .25) / .05) ** 2)
    return crease + .004 * ankle + .003 * knee


sculpt('suit-leg', M, trousers, (-.15, -.5, -.15), (.15, .16, .15), .011, weave(SUIT), 900, trouser_folds)
shoe = lambda p: smax(smin(ellipsoid(p, (0, -.462, -.03), (.062, .055, .078)), ellipsoid(p, (0, -.487, .098), (.065, .042, .112)), .05), -.512 - p[..., 1], .006)
sculpt('suit-leg', 'gloss', shoe, (-.09, -.53, -.13), (.09, -.38, .23), .009, '#231a18', 420)
slab('suit-leg', M, '#101215', [((.066 if math.sin(a) < 0 else .070) * math.cos(a), .042 + .165 * math.sin(a)) for a in np.arange(18) / 18 * math.tau], -.53, -.508, 'y', bevel=0)

# 팔: +y가 손 쪽
wrinkle = lambda at: lambda p, n: .0042 * np.sin(p[:, 1] * 105 + 2.2 * np.sin(np.arctan2(p[:, 0], p[:, 2])) + noise(p, .06, 3) * 2) * np.exp(-((p[:, 1] - at) / .07) ** 2) + .002 * noise(p, .05, 8)
h = ARM / 2
stretch(sculpt('suit-upper', M, lambda p: limb(p, (0, -h, 0), (0, h, 0), .089, .073), (-.13, -.25, -.13), (.13, .23, .13), .011, weave(SUIT), 700, wrinkle(h)), 1 / ARM)
stretch(sculpt('suit-lower', M, lambda p: smax(limb(p, (0, -h, 0), (0, h, 0), .077, .060), p[..., 1] - h + .04, .008), (-.11, -.22, -.11), (.11, .19, .11), .010, weave(SUIT), 640, wrinkle(-h)), 1 / ARM)
stretch(lathe('suit-lower', M, SHIRT, [(.045, h - .06), (.054, h - .05), (.054, h - .018), (.045, h - .018)], (0, 0, 0), n=18), 1 / ARM)
stretch(ball('suit-lower', 'gloss', '#c9a24a', (0, h - .03, .055), (.007, .007, .004), 5, 8), 1 / ARM)
sculpt('suit-elbow', M, lambda p: ellipsoid(p, (0, 0, 0), (.078, .078, .078)), (-.1, -.1, -.1), (.1, .1, .1), .011, weave(SUIT), 260, wrinkle(0))


def make_hands(who, color, size, fingers, slim):
    """주먹은 z축으로 놓인 칼자루를 감아 쥐고, 편 손은 손가락을 살짝 굽힌다."""
    k = size
    spread = (np.arange(fingers) - (fingers - 1) / 2)
    grip = [(.034 * math.cos(a), .038 + .034 * math.sin(a)) for a in np.radians([-150, -205, -260, -315, -10, 35])]

    def fist(p):
        q = p / k
        d = ellipsoid(q, (-.012, -.002, 0), (.036 * slim, .050, .050))
        for i, z in enumerate(spread * (.088 / max(fingers - 1, 1)) * (.78 if fingers == 4 else .9)):
            pts = [(x * (1 - .05 * abs(i - 1)), y, z) for x, y in grip]
            f = np.min([limb(q, a, b, .0135 * slim, .0135 * slim) for a, b in zip(pts, pts[1:])], axis=0)
            d = smin(d, f, .008)
        d = smin(d, limb(q, (-.018, .0, -.045), (.022, .034, -.052), .016 * slim, .013 * slim), .012)
        return smin(d, limb(q, (0, -.07, 0), (0, -.03, 0), .034 * slim, .034 * slim), .03) * k

    def palm(p):
        q = p / k
        d = ellipsoid(q, (0, .012, 0), (.022, .046, .040))
        for i, z in enumerate(spread * (.068 / max(fingers - 1, 1))):
            long = .062 - .010 * abs(i - 1.2)
            a, b, c = (0, .045, z), (-.006, .045 + long * .6, z * 1.15), (-.022, .045 + long * 1.15, z * 1.15)
            d = smin(d, np.minimum(limb(q, a, b, .0125 * slim, .0115 * slim), limb(q, b, c, .0115 * slim, .0095 * slim)), .010)
        d = smin(d, limb(q, (-.006, -.004, -.034), (-.026, .045, -.056), .0145 * slim, .011 * slim), .014)
        return smin(d, limb(q, (0, -.07, 0), (0, -.02, 0), .030 * slim, .030 * slim), .025) * k

    for joint, field in (('fist', fist), ('palm', palm)):
        sculpt(f'{who}-{joint}', M, field, (-.1 * k, -.12 * k, -.1 * k), (.1 * k, .16 * k, .1 * k), .0062 * k, color, 800 if who == 'suit' else 600)


make_hands('suit', lambda p, n: mix(np.tile(rgb(SKIN), (len(p), 1)), rgb('#c9775f'), .35 * smooth(noise(p, .03, 4), .1, .8)), 1.22, 4, 1)

# 머리: 얼굴 가운데가 원점. 지도 코드가 1.85배로 키운다
def man(p):
    d = smin(face(p), ellipsoid(side(p), (.052, -.06, .02), (.024, .036, .034)), .03)                               # 넓은 턱
    return smin(d, ellipsoid(p, (0, -.105, .045), (.028, .017, .022)), .02)


sculpt('suit-head', M, man, (-.12, -.14, -.13), (.12, .15, .125), .0036, lambda p, n: face_color(p, n) * rgb(SKIN), 2600)
for s in (-1, 1):
    ball('suit-head', 'gloss', '#f2eee6', (s * .034, .0175, .0695), (.0175, .0100, .0078), 7, 12, rot=(0, s * .34, 0))
    ball('suit-head', 'gloss', '#4f6a78', (s * .0335, .0172, .0757), (.0072, .0086, .0032), 6, 10)
    ball('suit-head', 'gloss', '#10151a', (s * .0335, .0172, .0781), (.0036, .0042, .0018), 5, 8)
    tube('suit-head', M, '#7d5438', [(s * .0175, .0250, .0757), (s * .033, .0290, .0768), (s * .051, .0240, .0668)], .0017, 5)
    tube('suit-head', M, '#a5814c', curve([(s * .014, .0440, .0775), (s * .033, .0500, .0762), (s * .055, .0425, .0610)], 4), lambda u: .0052 - .0026 * u, 6)
    sculpt('suit-head', M, lambda p: smax(ellipsoid(p, (s * .084, .002, -.008), (.012, .028, .017)), -ellipsoid(p, (s * .096, .004, -.002), (.009, .016, .010)), .005),
           (min(s * .06, s * .108), -.04, -.04), (max(s * .06, s * .108), .045, .025), .0035, SKIN, 180)


def combed(p):
    d = smax(skull(p) - .010, line(p, .084, -.075), .006)
    d = smin(d, limb(p, (.050, .100, .052), (-.058, .100, .068), .020, .021), .024)                                   # 옆으로 넘긴 앞머리
    d = smin(d, ellipsoid(p, (-.012, .124, .004), (.068, .026, .074)), .03)
    return smin(d, ellipsoid(side(p), (.080, .045, -.03), (.014, .045, .05)), .02)


comb = lambda p: np.sin((p[:, 1] - .30 * p[:, 0] - .1 * p[:, 2]) * 300 + 3 * noise(p, .05, 3))
sculpt('suit-head', M, combed, (-.13, -.12, -.14), (.13, .18, .13), .0042,
       lambda p, n: rgb(HAIR) * (.93 + .15 * comb(p) + .06 * noise(p, .03, 2))[:, None], 1700, lambda p, n: .0017 * comb(p))

# ==== 회색 방문자
PALE, DUSK = rgb('#8fa8b0'), rgb('#5d7783')


def visitor_skin(p, n):
    c = np.tile(rgb('#7c96a1'), (len(p), 1))
    c = mix(c, PALE, smooth(noise(p, .05, 3, 2), .05, .6) * .5)
    c = mix(c, DUSK, smooth(noise(p, .028, 9), .35, .7) * .55)
    return mix(c, rgb('#a9bcc0'), smooth(n[:, 2], .5, 1) * .22)


def slender(p):
    q = side(p)
    d = ellipsoid(p, (0, .875, -.004), (.122, .120, .086))
    d = smin(d, limb(p, (0, .82, -.006), (0, .66, 0), .078, .066), .07)
    d = smin(d, limb(q, (0, .955, -.012), (.150, .962, -.008), .042, .046), .05)
    d = smin(d, ellipsoid(q, (.040, .618, -.002), (.066, .060, .066)), .05)
    d = smin(d, ellipsoid(q, (.056, .902, .058), (.052, .040, .032)), .03)                                            # 가슴
    d = smin(d, ellipsoid(p, (0, .745, .052), (.052, .085, .030)), .03)
    return smin(d, limb(p, (0, .95, -.012), (0, 1.24, -.004), .046, .038), .05)


def ribs(p, n):
    a = np.abs(p[:, 0])
    cage = np.sin(p[:, 1] * 165 + a * 55) * smooth(a, .035, .07) * smooth(p[:, 1], .76, .80) * smooth(.875 - p[:, 1], 0, .03)
    belly = (np.cos(p[:, 1] * 150) * .5 - 1.1 * np.exp(-(p[:, 0] / .008) ** 2)) * smooth(p[:, 2], .03, .06) * smooth(p[:, 1], .66, .70) * smooth(.83 - p[:, 1], 0, .04)
    collar = np.exp(-((p[:, 1] - .957 - a * .12) / .010) ** 2) * smooth(p[:, 2], .0, .03) * smooth(a, .012, .03)
    neck = np.sin(p[:, 1] * 230) * smooth(p[:, 1], 1.02, 1.07) * .5
    return .0036 * cage + .0042 * belly + .007 * collar + .003 * neck


sculpt('grey-body', M, slender, (-.24, .52, -.13), (.24, 1.27, .14), .0088, visitor_skin, 3200, ribs)


def alien(p):
    q = side(p)
    d = ellipsoid(p, (0, .045, -.022), (.172, .142, .170))
    d = smin(d, ellipsoid(p, (0, -.105, .040), (.072, .080, .070)), .13)
    d = smin(d, limb(q, (.018, .040, .128), (.135, .078, .078), .016, .013), .035)                                    # 눈 위 뼈
    d = smin(d, ellipsoid(q, (.075, -.062, .070), (.036, .024, .034)), .035)                                          # 광대
    d = smin(d, ellipsoid(p, (0, -.078, .108), (.011, .022, .010)), .02)
    d = smax(d, -lens(q, .058, .034, .034), .012)
    d = smax(d, -ellipsoid(q, (.0065, -.092, .121), (.0032, .0045, .008)), .003)
    return smax(d, -ellipsoid(p, (0, -.139, .108), (.026, .0032, .02)), .005)                                         # 입


def lens(q, w, h_, d_):
    """안쪽이 낮고 바깥이 치켜 올라간 큰 눈"""
    c = q - V3(.077, -.006, .106)
    yaw, roll = .52, .50
    x = c[..., 0] * math.cos(yaw) - c[..., 2] * math.sin(yaw)
    z = c[..., 0] * math.sin(yaw) + c[..., 2] * math.cos(yaw)
    u, v = x * math.cos(roll) + c[..., 1] * math.sin(roll), -x * math.sin(roll) + c[..., 1] * math.cos(roll)
    return ellipsoid(np.stack([u, v, z], -1), (0, 0, 0), (w, h_, d_))


def veins(p, n):
    top = smooth(p[:, 1], .04, .1)
    crease = -.004 * np.exp(-(p[:, 0] / .009) ** 2) * top
    return crease + .0028 * np.maximum(noise(p, .035, 5, 2), 0) * top + .001 * noise(p, .012, 2)


sculpt('grey-head', M, alien, (-.2, -.21, -.21), (.2, .21, .19), .0068, visitor_skin, 3200, veins)
sculpt('grey-head', 'gloss', lambda p: lens(side(p), .060, .036, .030), (-.18, -.09, .03), (.18, .1, .18), .006, '#0b1015', 900)
for s in (-1, 1):
    ball('grey-head', 'gloss', '#cfe2e6', (s * .064, .006, .1385), (.0085, .0052, .0026), 5, 8, rot=(0, s * .5, s * .5))


def shank(p):
    d = smin(limb(p, (0, .01, 0), (0, -.27, .012), .068, .044), limb(p, (0, -.27, .012), (0, -.56, -.008), .044, .028), .03)
    d = smin(d, ellipsoid(p, (0, -.285, .026), (.034, .038, .034)), .025)
    d = smin(d, ellipsoid(p, (0, -.38, -.026), (.032, .070, .034)), .03)
    d = smin(d, ellipsoid(p, (0, -.582, .028), (.044, .030, .078)), .03)
    for t in (-1, 0, 1):
        d = smin(d, limb(p, (t * .022, -.592, .075), (t * .046, -.599, .148 - abs(t) * .018), .017, .0135), .012)
    return smax(d, -.614 - p[..., 1], .004)


sculpt('grey-leg', M, shank, (-.1, -.64, -.1), (.1, .1, .19), .0085, visitor_skin, 1200)
stretch(sculpt('grey-upper', M, lambda p: smin(limb(p, (0, -h, 0), (0, h, 0), .046, .031), ellipsoid(p, (0, -h * .5, .006), (.040, .07, .040)), .03), (-.08, -.2, -.08), (.08, .18, .08), .0078, visitor_skin, 420), 1 / ARM)
stretch(sculpt('grey-lower', M, lambda p: smin(limb(p, (0, -h, 0), (0, h, 0), .032, .023), ellipsoid(p, (0, -h * .5, 0), (.036, .07, .034)), .03), (-.07, -.18, -.07), (.07, .17, .07), .0074, visitor_skin, 420), 1 / ARM)
sculpt('grey-elbow', M, lambda p: ellipsoid(p, (0, 0, 0), (.034, .034, .034)), (-.05, -.05, -.05), (.05, .05, .05), .008, visitor_skin, 120)
make_hands('grey', visitor_skin, 1.0, 3, .82)
export('duel.glb', reach=.09, dark=.55, apart=True)
