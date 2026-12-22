"""기자단·브리핑 발언자. 실제 인물을 닮지 않은 가상의 얼굴이다.

실행: Blender --background --python scripts/blender/press.py
관절마다 따로 만들고 색은 흰색으로 둔다. 재질 이름(jacket, skin, hair …)을 보고
src/press-crew.js가 사람마다 색을 입힌다. fixed만 여기서 정한 색을 그대로 쓴다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, ellipsoid, export, lathe, limb, mix, rgb, sculpt, slab, smin, smooth, tube

NAMES = ['body', 'tie', 'badge', 'bag', 'head', 'hair-part-left', 'hair-part-right', 'hair-cropped', 'hair-bob', 'ears',
         'armR', 'armL', 'legR', 'legL', 'camera']
begin({n: (0, 0, 0) for n in NAMES}, {k: (.8, 0, 0) for k in ('jacket', 'lapel', 'skin', 'hair', 'fixed')})
ONE = '#ffffff'
side = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
smax = lambda a, b, k: -smin(-a, -b, k)


# ---- 몸
def torso(p):
    q = side(p)
    d = ellipsoid(p, (0, .605, 0), (.112, .095, .072))
    d = smin(d, limb(q, (.0, .668, -.004), (.098, .655, -.004), .043, .040), .05)
    d = smin(d, ellipsoid(p, (0, .5, -.004), (.099, .1, .067)), .08)
    d = smin(d, limb(p, (-.034, .43, -.004), (.034, .43, -.004), .074, .074), .07)
    d = smin(d, limb(p, (-.036, .37, -.004), (.036, .37, -.004), .078, .078), .05)
    return smax(d, .372 - p[..., 1], .006)


sculpt('body', 'jacket', torso, (-.17, .34, -.12), (.17, .74, .12), .006, ONE, 1500)
lathe('body', 'skin', ONE, [(.046, .66), (.038, .7), (.037, .75), (.044, .78)], (0, 0, 0), n=14)
slab('body', 'fixed', '#eceae0', [(-.034, .712), (.034, .712), (.026, .62), (0, .555), (-.026, .62)], .03, .074, bevel=.006, rot=(-.06, 0, 0), at=(0, .6, .07))
for s in (-1, 1):
    slab('body', 'lapel', ONE, [(s * .03, .715), (s * .052, .7), (s * .066, .66), (s * .046, .648), (s * .05, .635), (s * .004, .535), (s * .016, .62)][::s],
         .05, .083, bevel=.004, rot=(-.06, 0, 0), at=(0, .6, .07))
    slab('body', 'fixed', '#f6f4ec', [(s * .002, .708), (s * .036, .73), (s * .036, .702), (s * .016, .686)][::s], .03, .062, bevel=.003)
    block('body', 'lapel', ONE, (.05, .009, .012), (s * .066, .452, .066), bevel=.002, rot=(0, s * .5, 0))
for y in (.51, .465):
    ball('body', 'fixed', '#20282c', (0, y, .071), (.006, .006, .004), 5, 8)
slab('tie', 'fixed', '#8a3d48', [(-.009, .697), (.009, .697), (.006, .68), (.013, .59), (0, .567), (-.013, .59), (-.006, .68)], .07, .084, bevel=.003, rot=(-.06, 0, 0), at=(0, .6, .07))
block('badge', 'fixed', '#f3f2e9', (.042, .052, .006), (-.05, .55, .075), bevel=.002, rot=(-.03, -.3, 0))
block('badge', 'fixed', '#337e93', (.042, .013, .008), (-.05, .569, .0755), bevel=.001, rot=(-.03, -.3, 0))
strap = [(.05, .706, .0), (.058, .7, .045), (.02, .62, .079), (-.04, .52, .072), (-.092, .44, .05), (-.118, .42, -.01)]
tube('bag', 'fixed', '#2b3a43', curve(strap, 5), .0085, 6)
tube('bag', 'fixed', '#2b3a43', curve([(.05, .706, 0), (.03, .66, -.075), (-.04, .52, -.08), (-.118, .43, -.045)], 5), .0085, 6)
block('bag', 'fixed', '#2b3a43', (.052, .13, .15), (-.14, .385, -.02), bevel=.014)
block('bag', 'fixed', '#3a4c56', (.012, .07, .13), (-.166, .405, -.02), bevel=.006)

# ---- 팔과 다리
for j, s in (('armR', 1), ('armL', -1)):
    sculpt(j, 'jacket', lambda p: smin(limb(p, (0, -.008, 0), (s * .012, -.1, -.004), .043, .034), limb(p, (s * .012, -.1, -.004), (s * .004, -.185, .008), .034, .029), .02),
           (-.07, -.23, -.07), (.07, .06, .07), .006, ONE, 420)
    lathe(j, 'fixed', '#eceae0', [(.024, -.216), (.026, -.205)], (s * .004, 0, .009), n=12)

    def hand(p):
        d = ellipsoid(p, (s * .002, -.232, .013), (.017, .026, .024))
        d = smin(d, limb(p, (s * -.004, -.245, .015), (s * -.01, -.268, .019), .017, .013), .012)
        return smin(d, limb(p, (s * -.01, -.222, .028), (s * -.018, -.244, .037), .009, .007), .008)
    sculpt(j, 'skin', hand, (-.05, -.3, -.03), (.05, -.19, .06), .004, ONE, 220)
for j, s in (('legR', 1), ('legL', -1)):
    trousers = lambda p: smin(limb(p, (0, .01, 0), (s * .004, -.15, .004), .056, .042), limb(p, (s * .004, -.15, .004), (s * .004, -.32, -.002), .042, .035), .03)
    sculpt(j, 'fixed', lambda p: smax(trousers(p), -.318 - p[..., 1], .006), (-.08, -.34, -.08), (.08, .08, .08), .007, '#2b3a46', 380)

    def shoe(p):
        d = smin(ellipsoid(p, (s * .004, -.332, -.01), (.032, .034, .043)), ellipsoid(p, (s * .008, -.342, .055), (.034, .025, .058)), .03)
        return smax(d, -.362 - p[..., 1], .005)
    sculpt(j, 'fixed', shoe, (-.06, -.38, -.08), (.07, -.28, .14), .005, '#3a2d27', 260)
    slab(j, 'fixed', '#15191b', [(s * .004 + math.cos(a) * (.031 if math.sin(a) < 0 else .034), .02 + math.sin(a) * .088) for a in np.arange(14) / 14 * math.tau], -.3675, -.357, 'y', bevel=0)


# ---- 머리: 가운데가 (0, .01, 0), 턱 -.113, 정수리 .13
def skull(p):
    q = side(p)
    d = ellipsoid(p, (0, .042, -.012), (.083, .088, .093))
    d = smin(d, ellipsoid(p, (0, -.03, .012), (.067, .068, .062)), .05)
    d = smin(d, ellipsoid(p, (0, -.088, .038), (.026, .02, .024)), .035)
    return smin(d, ellipsoid(q, (.05, -.015, .038), (.025, .024, .026)), .03)


def face(p):
    q = side(p)
    d = skull(p)
    d = smin(d, ellipsoid(q, (.033, .04, .062), (.024, .006, .012)), .014)
    d = smax(d, -ellipsoid(q, (.034, .018, .084), (.019, .0095, .013)), .012)
    d = smin(d, limb(p, (0, .022, .072), (0, -.022, .09), .0055, .009), .014)
    d = smin(d, ellipsoid(q, (.011, -.027, .08), (.008, .0065, .009)), .008)
    d = smin(d, ellipsoid(p, (0, -.0535, .0685), (.021, .0042, .01)), .006)
    return smin(d, ellipsoid(p, (0, -.065, .068), (.018, .0055, .01)), .006)


def face_color(p, n):
    c = np.ones((len(p), 3))
    lips = np.exp(-(p[:, 0] / .021) ** 4 - ((p[:, 1] + .0605 - p[:, 0] ** 2 * 16) / .0085) ** 4) * (p[:, 2] > .05)
    c = mix(c, np.array([.66, .3, .3]), lips * .8)
    blush = np.exp(-((np.abs(p[:, 0]) - .047) / .02) ** 2 - ((p[:, 1] + .018) / .018) ** 2) * (p[:, 2] > .02)
    return mix(c, np.array([1, .74, .7]), blush * .5)


sculpt('head', 'skin', face, (-.11, -.13, -.13), (.11, .15, .12), .0036, face_color, 1900)
for s in (-1, 1):
    ball('head', 'fixed', '#f4efe8', (s * .034, .0175, .0695), (.0175, .0108, .0078), 7, 12, rot=(0, s * .34, 0))
    ball('head', 'fixed', '#2c1c14', (s * .0335, .0175, .0757), (.0076, .0092, .0034), 6, 10)
    ball('head', 'fixed', '#ffffff', (s * .0335 + .002, .0205, .0785), (.0017, .0017, .001), 5, 6)
    tube('head', 'fixed', '#2a1d18', [(s * .0175, .0255, .0755), (s * .033, .0302, .0765), (s * .051, .0245, .0665)], .0016, 5)       # 속눈썹
    tube('head', 'hair', ONE, curve([(s * .016, .0455, .076), (s * .033, .051, .0745), (s * .053, .0445, .061)], 4), lambda u: .0038 - .002 * u, 6, flat=1)
    sculpt('ears', 'skin', lambda p: smax(ellipsoid(p, (s * .083, .002, -.008), (.011, .026, .016)), -ellipsoid(p, (s * .094, .004, -.002), (.008, .015, .009)), .005),
           (min(s * .06, s * .105), -.035, -.035), (max(s * .06, s * .105), .04, .02), .0035, ONE, 160)

strand = lambda p: .0009 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .02) * 26 + p[:, 2] * 40)
shade = lambda p, n: np.repeat((.92 + .08 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .02) * 26 + p[:, 2] * 40))[:, None], 3, 1)
line = lambda p, front, nape: ((p[..., 2] - .055) * (front - nape) - (p[..., 1] - front) * .115) / math.hypot(front - nape, .115)
# 귀 앞뒤로 내려오는 이마선 위쪽만 남긴다
sculpt('hair-cropped', 'hair', lambda p: smax(skull(p) - .007, line(p, .086, -.055), .006), (-.13, -.12, -.14), (.13, .16, .12), .0042, shade, 700, lambda p, n: strand(p) * .6)
for name, s in (('hair-part-left', -1), ('hair-part-right', 1)):
    def part(p, s=s):
        d = smax(skull(p) - .011, line(p, .082, -.07), .006)
        d = smin(d, limb(p, (s * .045, .112, .052), (-s * .05, .1, .062), .017, .02), .025)          # 앞머리를 한쪽으로 넘김
        d = smin(d, ellipsoid(p, (-s * .02, .125, .01), (.058, .023, .065)), .03)
        return smax(d, .013 - np.linalg.norm(p[..., :2] - np.array([s * .047, .145], 'f'), axis=-1), .008)
    sculpt(name, 'hair', part, (-.13, -.12, -.14), (.13, .18, .12), .0042, shade, 850, lambda p, n: strand(p))


def bob(p):
    d = smin(skull(p) - .015, ellipsoid(p, (0, -.03, -.022), (.108, .115, .088)), .04)
    d = smax(d, -.125 - p[..., 1], .02)
    d = smax(d, -ellipsoid(p, (0, -.045, .085), (.073, .125, .1)), .012)
    return smin(d, limb(p, (.03, .093, .064), (-.06, .055, .056), .016, .013), .02)


sculpt('hair-bob', 'hair', bob, (-.14, -.15, -.14), (.14, .17, .13), .0045, shade, 1100, lambda p, n: strand(p))

# ---- 방송 카메라: 상표 자리(x=.089, -.076)는 평평하게 둔다
C, K, G, L = 'camera', '#2a3a44', '#17212a', '#8fb4bd'
slab(C, 'fixed', K, [(-.12, -.065), (.105, -.065), (.121, -.045), (.121, .05), (.1, .071), (-.1, .071), (-.121, .05)], -.0735, .0715, 'x', bevel=.007)
slab(C, 'fixed', G, [(-.1, -.055), (.062, -.055), (.062, .042), (-.1, .042)], .07, .0865, 'x', bevel=.005)
lathe(C, 'fixed', G, [(.047, .11), (.047, .135), (.041, .14), (.041, .165), (.046, .168), (.046, .185), (.052, .19), (.058, .235), (.052, .235), (.044, .2), (.001, .2)], (0, .009, 0), 'z', 22)
lathe(C, 'fixed', '#6b7f88', [(.0425, .147), (.0435, .15), (.0435, .157), (.0425, .16)], (0, .009, 0), 'z', 22)
ball(C, 'fixed', L, (0, .009, .2), (.04, .04, .013), 7, 18)
ball(C, 'fixed', '#e6f6f8', (-.014, .024, .211), (.008, .008, .003), 5, 8)
tube(C, 'fixed', G, curve([(0, .068, .075), (0, .105, .055), (0, .112, 0), (0, .108, -.06), (0, .068, -.085)], 5), .012, 8)            # 손잡이
tube(C, 'fixed', G, [(.028, .1, -.01), (.028, .1, .15)], .011, 10)                                                                    # 마이크
ball(C, 'fixed', '#10181d', (.028, .1, .16), (.015, .015, .035), 7, 12)
block(C, 'fixed', G, (.05, .032, .075), (-.098, .045, .01), bevel=.007)                                                                 # 뷰파인더
lathe(C, 'fixed', '#0f161a', [(.014, 0), (.02, -.03), (.021, -.042), (.012, -.042)], (-.098, .045, -.026), 'z', 14)
block(C, 'fixed', '#10181d', (.1, .02, .1), (0, -.074, -.045), bevel=.008)                                                              # 어깨 받침
block(C, 'fixed', '#3b4d58', (.09, .09, .032), (0, 0, -.135), bevel=.006)                                                               # 배터리
export('press-crew.glb', reach=.05, dark=.68)
