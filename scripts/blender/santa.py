"""산타 썰매(santa.glb): 산타, 썰매, 루돌프와 사슴, 선물과 낙하산. 앞은 +z.

실행: Blender --background --python scripts/blender/santa.py
사슴은 한 마리만 만들고 src/santa-sleigh.js가 다섯 번 놓는다. 다리는 어깨·무릎, 고개는 목에서 움직인다.
서로 다른 물건은 그늘이 옮지 않게 x로 떨어뜨려 만든다(관절 원점 기준으로 내보낸다).
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, mix, rgb, sculpt, slab, smin, smooth, tube

RED, DEEP, WHITE, GOLD, DARK, SKIN = '#c3262d', '#8d1a22', '#f4f1ea', '#dcae4e', '#2a211e', '#e9b08e'
FUR, BELLY, BROWN, HORN = '#8a5b38', '#c9a47c', '#5b3a24', '#d8c19a'
D, F, H, P = 4, 6, 8, 10                       # 사슴 몸, 앞다리, 뒷다리, 선물이 놓이는 x
begin({'sleigh': (0, 0, 0), 'santa': (0, .40, -.10), 'head': (0, .93, -.06), 'arm': (-.19, .82, -.08),
       'deer': (D, 0, 0), 'deerHead': (D, .90, .47), 'nose': (D, .90, .47),
       'foreA': (F, .60, 0), 'foreB': (F, .33, 0), 'hindA': (H, .62, 0), 'hindB': (H, .34, -.05),
       'giftA': (P, 0, 0), 'giftB': (P + 1, 0, 0), 'giftC': (P + 2, 0, 0), 'chute': (P + 4, 0, 0)},
      {'cloth': (.85, 0, 0), 'fur': (.9, 0, 0), 'paint': (.32, .1, 0), 'gold': (.28, .55, 0), 'wood': (.7, 0, 0),
       'skin': (.6, 0, 0), 'eye': (.2, 0, 0), 'lamp': (.4, 0, 1), 'nose': (.3, 0, 1), 'silk': (.7, 0, 0)})

# ======== 썰매: 뒤가 높고 앞이 말려 올라간 옆판 두 장
side = [np.array(q) for q in curve([(-.62, .30), (-.70, .62), (-.66, .92), (-.52, .97), (-.40, .80), (-.22, .64), (.10, .58),
                                    (.34, .62), (.52, .80), (.66, .90), (.78, .84), (.76, .70), (.64, .52), (.44, .30), (.1, .22), (-.35, .22), (-.62, .30)], 5)][:-1]
for s in (-1, 1):
    slab('sleigh', 'paint', RED, side, s * .30, s * .335, 'x', bevel=.008)
    edge = [(s * .335, y, z) for z, y in side]
    tube('sleigh', 'gold', GOLD, edge + edge[:1], .017, 7)
    swirl = [(s * .342, .60 + (.020 + .012 * a) * math.sin(a) * 1.4, -.47 + (.020 + .012 * a) * math.cos(a) * 1.4) for a in np.linspace(0, 3.3 * math.pi, 34)]
    tube('sleigh', 'gold', GOLD, swirl, .010, 6)
    tube('sleigh', 'gold', GOLD, curve([(s * .342, .46, -.38), (s * .342, .37, -.12), (s * .342, .44, .14), (s * .342, .38, .36), (s * .342, .52, .54)], 7), .010, 6)
    swirl = [(s * .342, .73 + (.016 + .009 * a) * math.sin(a), .63 + (.016 + .009 * a) * math.cos(a)) for a in np.linspace(0, 3 * math.pi, 28)]
    tube('sleigh', 'gold', GOLD, swirl, .009, 6)
    # 날과 버팀대
    tube('sleigh', 'gold', GOLD, curve([(s * .29, .03, -.82), (s * .29, .022, -.3), (s * .29, .022, .4), (s * .29, .06, .78), (s * .29, .22, 1.02), (s * .29, .40, 1.03), (s * .29, .46, .90), (s * .29, .39, .84)], 9), .021, 8)
    for z in (-.42, -.02, .36):
        tube('sleigh', 'gold', GOLD, curve([(s * .29, .03, z - .06), (s * .27, .13, z), (s * .27, .25, z + .02)], 5), .014, 6)
        tube('sleigh', 'gold', GOLD, curve([(s * .29, .03, z + .12), (s * .27, .13, z + .04), (s * .27, .25, z + .02)], 5), .014, 6)
for z in (-.42, -.02, .36):
    block('sleigh', 'wood', BROWN, (.60, .03, .04), (0, .235, z + .02), bevel=.005)
slab('sleigh', 'paint', DEEP, [(-.60, .27), (-.35, .235), (.1, .235), (.42, .31), (.62, .53), (.74, .71), (.72, .76), (.58, .57), (.40, .35), (.1, .275), (-.35, .275), (-.60, .31)], -.31, .31, 'x', bevel=.004)
slab('sleigh', 'paint', DEEP, [(-.60, .28), (-.68, .62), (-.63, .90), (-.58, .90), (-.62, .62), (-.55, .28)], -.31, .31, 'x', bevel=.004)
block('sleigh', 'cloth', '#7a2a2e', (.58, .10, .34), (0, .36, -.10), bevel=.03)                               # 앉는 자리
block('sleigh', 'cloth', '#7a2a2e', (.58, .32, .08), (0, .55, -.29), bevel=.03, rot=(-.12, 0, 0))
tube('sleigh', 'gold', GOLD, [(-.31, .895, .665), (.31, .895, .665)], .016, 8)
for s in (-1, 1):                                                                                             # 앞등
    lathe('sleigh', 'gold', GOLD, [(.012, 0), (.012, .04), (.040, .05), (.040, .062)], (s * .29, .895, .665), n=10)
    ball('sleigh', 'lamp', '#ffd98a', (s * .29, .992, .665), (.032, .040, .032), 8, 12)
    lathe('sleigh', 'gold', GOLD, [(.040, 0), (.028, .022), (.006, .040)], (s * .29, 1.022, .665), n=10)

# 선물 자루
sack = lambda p: smin(ellipsoid(p, (0, .66, -.46), (.27, .30, .17)), ellipsoid(p, (0, .96, -.47), (.17, .13, .13)), .12)
sculpt('sleigh', 'cloth', sack, (-.32, .32, -.68), (.32, 1.14, -.24), .013, lambda p, n: mix(rgb('#7b5a34'), rgb('#a67d4c'), smooth(p[:, 1], .5, 1.0)), 1500,
       lambda p, n: .010 * np.sin(np.arctan2(p[:, 2] + .46, p[:, 0]) * 9 + p[:, 1] * 3) * smooth(p[:, 1], .55, 1.0))
lathe('sleigh', 'cloth', '#c39a63', [(.150, 0), (.172, .03), (.166, .065), (.120, .05)], (0, 1.045, -.47), n=18)


def gift(joint, size, at, paper, ribbon, turn=0):
    w, h, d = size
    x, y, z = at
    block(joint, 'paint', paper, size, at, bevel=.008, rot=(0, turn, 0))
    k = min(w, d) * .17
    for q in ((w * 1.02, h * 1.02, k), (k, h * 1.02, d * 1.02)):
        block(joint, 'cloth', ribbon, q, at, bevel=.003, rot=(0, turn, 0))
    for s in (-1, 1):
        loop = [(x + s * (.5 - .5 * math.cos(a)) * w * .34, y + h * .52 + abs(math.sin(a)) * h * .10 + (.5 - .5 * math.cos(a)) * h * .20, z + math.sin(a) * d * .11) for a in np.linspace(0, math.tau, 13)]
        tube(joint, 'cloth', ribbon, loop, k * .30, 6)
    ball(joint, 'cloth', ribbon, (x, y + h * .55, z), k * .5, 6, 8)


gift('sleigh', (.17, .16, .15), (-.07, 1.13, -.45), '#2f7d57', '#f0d27a', .3)
gift('sleigh', (.13, .20, .12), (.09, 1.14, -.50), '#2f5f9f', WHITE, -.4)
gift('sleigh', (.12, .11, .12), (.03, 1.11, -.36), '#d9a640', RED, .8)
tube('sleigh', 'paint', WHITE, curve([(-.12, 1.02, -.55), (-.14, 1.28, -.57), (-.19, 1.34, -.57), (-.24, 1.29, -.57)], 7), .016, 7)      # 지팡이 사탕
gift('giftA', (.30, .26, .30), (P, .13, 0), RED, '#f0d27a')
gift('giftB', (.25, .32, .25), (P + 1, .16, 0), '#2f7d57', WHITE)
gift('giftC', (.36, .20, .28), (P + 2, .10, 0), '#2f5f9f', '#f0d27a')

# 낙하산: 여덟 폭의 천과 줄. 선물 윗면(y 0)에서 줄이 모인다
C = P + 4
for i in range(8):
    a0, a1 = i / 8 * math.tau, (i + 1) / 8 * math.tau
    v, f = [], []
    for j in range(7):
        q = j / 6 * 1.35
        for k in range(5):
            a = a0 + (a1 - a0) * k / 4
            r = .40 * math.sin(q) / math.sin(1.35) * (1 - .035 * math.sin(k / 4 * math.pi) * q)
            v.append((C + r * math.cos(a), .52 + .30 * math.cos(q) + .012 * math.sin(k / 4 * math.pi) * q, r * math.sin(a)))
    f = [(j * 5 + k, j * 5 + k + 1, j * 5 + k + 6, j * 5 + k + 5) for j in range(6) for k in range(4)]
    hard('chute', 'silk', RED if i % 2 else WHITE, v, f, sharp=60)
    tube('chute', 'silk', '#e9e2d2', [(C + .398 * math.cos(a0), .585, .398 * math.sin(a0)), (C, .02, 0)], .0045, 4)

# ======== 산타
body = lambda p: smin(smin(ellipsoid(p, (0, .60, -.07), (.215, .235, .195)), ellipsoid(p, (0, .79, -.09), (.185, .13, .145)), .10),
                      smin(limb(p, (-.10, .47, 0), (-.13, .46, .23), .098, .082), limb(p, (.10, .47, 0), (.13, .46, .23), .098, .082), .04), .06)


def coat(p, n):
    c = np.tile(rgb(RED), (len(p), 1)) * (.92 + .10 * smooth(p[:, 1], .45, .85))[:, None]
    c = mix(c, rgb(WHITE), (np.abs(p[:, 0] - .0) < .032) & (p[:, 2] > .02) & (p[:, 1] > .60))                     # 앞섶 털
    return mix(c, rgb(DARK), (np.abs(p[:, 1] - .585 + (p[:, 2] + .07) * .10) < .030) & (p[:, 1] > .5) & (p[:, 2] < .16))


sculpt('santa', 'cloth', body, (-.30, .33, -.32), (.30, .97, .36), .0085, coat, 3000,
       lambda p, n: .004 * np.sin(p[:, 1] * 52 + np.abs(p[:, 0]) * 16) * smooth(p[:, 2], -.05, .12) * (p[:, 1] < .56))
block('santa', 'gold', GOLD, (.085, .070, .02), (0, .572, .128), bevel=.008, rot=(-.1, 0, 0))
block('santa', 'cloth', DARK, (.050, .036, .022), (0, .572, .131), bevel=.003, rot=(-.1, 0, 0))
for s in (-1, 1):
    sculpt('santa', 'skin', lambda p: smin(limb(p, (s * .13, .46, .22), (s * .135, .39, .25), .066, .052), ellipsoid(p, (s * .14, .375, .30), (.052, .044, .088)), .04),
           (s * .14 - .1, .29, .12), (s * .14 + .1, .56, .44), .009, DARK, 420)
    lathe('santa', 'fur', WHITE, [(.060, -.028), (.084, -.018), (.088, .010), (.066, .028)], (s * .131, .455, .235), 'z', 14)
# 왼손은 고삐를 잡고, 오른손은 흔든다
sculpt('santa', 'cloth', lambda p: smin(limb(p, (.17, .82, -.09), (.255, .66, .0), .078, .066), limb(p, (.255, .66, .0), (.16, .655, .20), .066, .055), .03),
       (.04, .54, -.2), (.36, .94, .28), .009, lambda p, n: np.tile(rgb(RED), (len(p), 1)), 620)
ball('santa', 'fur', WHITE, (.155, .655, .205), (.070, .068, .036), 8, 14)
sculpt('santa', 'skin', lambda p: smin(ellipsoid(p, (.145, .655, .262), (.046, .052, .050)), limb(p, (.12, .68, .25), (.105, .705, .275), .020, .016), .02),
       (.06, .57, .18), (.22, .75, .34), .006, DARK, 320)
sculpt('arm', 'cloth', lambda p: smin(limb(p, (-.17, .82, -.09), (-.315, .90, -.05), .078, .066), limb(p, (-.315, .90, -.05), (-.36, 1.10, -.02), .066, .055), .03),
       (-.46, .70, -.2), (-.06, 1.18, .08), .009, lambda p, n: np.tile(rgb(RED), (len(p), 1)), 620)
ball('arm', 'fur', WHITE, (-.362, 1.11, -.018), (.068, .036, .068), 8, 14)
sculpt('arm', 'skin', lambda p: smin(ellipsoid(p, (-.368, 1.18, -.015), (.046, .062, .034)), limb(p, (-.335, 1.17, -.01), (-.295, 1.20, 0), .020, .016), .02),
       (-.45, 1.10, -.08), (-.25, 1.27, .05), .006, DARK, 320)

# 머리: 얼굴, 수염, 모자
sculpt('head', 'skin', lambda p: smin(ellipsoid(p, (0, 1.03, -.05), (.112, .125, .115)), smin(ellipsoid(p, (0, 1.018, .074), (.024, .022, .024)),
       smin(ellipsoid(p, (-.058, 1.00, .036), (.036, .030, .030)), ellipsoid(p, (.058, 1.00, .036), (.036, .030, .030)), .01), .015), .02),
       (-.15, .88, -.2), (.15, 1.18, .12), .0065,
       lambda p, n: mix(np.tile(rgb(SKIN), (len(p), 1)), rgb('#dd7f6c'), .65 * np.exp(-((np.abs(p[:, 0]) - .058) ** 2 + (p[:, 1] - 1.0) ** 2) / .0011) * (p[:, 2] > 0) + .5 * np.exp(-(p[:, 0] ** 2 + (p[:, 1] - 1.018) ** 2) / .0006) * (p[:, 2] > .06)), 1100)
beard = lambda p: np.maximum(smin(ellipsoid(p, (0, .935, .035), (.128, .115, .085)), ellipsoid(p, (0, .845, .060), (.080, .105, .052)), .06), -ellipsoid(p, (0, 1.045, .085), (.088, .072, .075)))
sculpt('head', 'fur', beard, (-.17, .72, -.08), (.17, 1.08, .16), .0065, lambda p, n: np.tile(rgb(WHITE), (len(p), 1)), 1300,
       lambda p, n: .0055 * np.sin(p[:, 0] * 130 + np.sin(p[:, 1] * 38) * 1.5) * smooth(p[:, 1], 1.03, .95))
for s in (-1, 1):
    tube('head', 'fur', WHITE, curve([(s * .004, .990, .098), (s * .045, .982, .100), (s * .088, .962, .078), (s * .118, .985, .050)], 5), lambda u: .021 * (1 - u) ** .6 + .004, 7)     # 콧수염
    ball('head', 'eye', '#1c1a1c', (s * .042, 1.055, .060), (.0125, .016, .010), 7, 10)
    tube('head', 'fur', WHITE, curve([(s * .022, 1.090, .066), (s * .046, 1.100, .062), (s * .074, 1.079, .044)], 4), lambda u: .0085 - .003 * u, 6)
    ball('head', 'fur', WHITE, (s * .108, 1.03, -.055), (.030, .075, .060), 8, 10)
ball('head', 'skin', '#b5403d', (0, .957, .108), (.026, .011, .010), 6, 10)                                  # 웃는 입
ball('head', 'fur', WHITE, (0, 1.03, -.135), (.095, .085, .050), 8, 14)
lathe('head', 'fur', WHITE, [(.108, -.026), (.134, -.016), (.138, .012), (.112, .030)], (0, 1.118, -.052), n=22)
tube('head', 'cloth', RED, curve([(0, 1.12, -.055), (0, 1.18, -.070), (.004, 1.235, -.115), (.02, 1.245, -.185), (.04, 1.20, -.25), (.05, 1.125, -.285)], 6), lambda u: .118 * (1 - u) ** 1.05 + .018, 16)
ball('head', 'fur', WHITE, (.052, 1.095, -.293), .042, 9, 12)

# ======== 사슴. 발굽 바닥이 y 0
trunk = lambda p: smin(smin(limb(p, (D, .655, -.24), (D, .665, .20), .125, .140), ellipsoid(p, (D, .64, -.27), (.120, .135, .135)), .08),
                       smin(limb(p, (D, .70, .26), (D, .90, .45), .100, .066), ellipsoid(p, (D, .62, .24), (.115, .145, .125)), .08), .06)


def hide(p, n):
    c = np.tile(rgb(FUR), (len(p), 1))
    c = mix(c, rgb(BELLY), .85 * smooth(p[:, 1], .60, .52))
    c = mix(c, rgb('#d9bd98'), .8 * smooth(p[:, 2], .28, .40) * smooth(.95 - p[:, 1] + (p[:, 2] - .38) * .9, .02, .14))     # 목 앞의 흰 털
    c = mix(c, rgb(BELLY), .9 * smooth(p[:, 2], -.35, -.40))
    return c * (.94 + .10 * np.sin(p[:, 0] * 70 + p[:, 1] * 41) * np.sin(p[:, 2] * 53))[:, None]


sculpt('deer', 'fur', trunk, (D - .2, .42, -.46), (D + .2, 1.02, .58), .0105, hide, 1500)
tube('deer', 'fur', BELLY, curve([(D, .72, -.38), (D, .76, -.45), (D, .71, -.49)], 5), lambda u: .036 * (1 - u) ** .6 + .006, 7)
# 가슴띠와 방울
ring = lambda y, z, ry, rx, tilt: [(D + rx * math.cos(a), y + ry * math.sin(a), z + tilt * math.sin(a)) for a in np.linspace(0, math.tau, 25)]
tube('deer', 'cloth', RED, ring(.655, .06, .152, .150, .0), .016, 6, flat=1)
tube('deer', 'cloth', RED, ring(.735, .315, .135, .118, -.075), .021, 6)
for a in np.linspace(math.pi * 1.12, math.pi * 1.88, 6):
    ball('deer', 'gold', GOLD, (D + .134 * math.cos(a), .735 + .150 * math.sin(a), .315 - .080 * math.sin(a) + .016), .021, 7, 9)
for s in (-1, 1):
    tube('deer', 'cloth', RED, curve([(D + s * .125, .70, .26), (D + s * .150, .68, .06), (D + s * .128, .68, -.25)], 5), .011, 5)

skull = lambda p: smin(smin(ellipsoid(p, (D, .955, .505), (.072, .078, .088)), limb(p, (D, .935, .56), (D, .900, .665), .050, .036), .05), limb(p, (D, .86, .44), (D, .94, .49), .060, .058), .03)
sculpt('deerHead', 'fur', skull, (D - .12, .78, .36), (D + .12, 1.06, .73), .0065,
       lambda p, n: mix(np.tile(rgb(FUR), (len(p), 1)), rgb('#d9bd98'), .75 * smooth(p[:, 2], .60, .66) + .6 * smooth(.90 - p[:, 1], -.02, .03) * (p[:, 2] > .5)), 760)
ball('deerHead', 'eye', '#2b1a12', (D, .918, .700), (.021, .017, .014), 7, 10)
for s in (-1, 1):
    ball('deerHead', 'eye', '#140f0d', (D + s * .060, .970, .553), (.013, .017, .017), 7, 10)
    ball('deerHead', 'fur', FUR, (D + s * .105, .995, .455), (.062, .024, .015), 7, 10, rot=(0, 0, s * .45))
    beam = curve([(D + s * .034, 1.020, .485), (D + s * .075, 1.120, .425), (D + s * .165, 1.215, .385), (D + s * .195, 1.330, .420), (D + s * .165, 1.425, .485)], 5)
    tube('deerHead', 'wood', HORN, beam, lambda u: .0165 * (1 - u) + .0055, 7)
    for i, tip in ((4, (.05, 1.150, .545)), (9, (.255, 1.285, .330)), (13, (.105, 1.375, .400)), (16, (.270, 1.400, .445))):
        a = beam[i]
        b = np.array((D + s * tip[0], tip[1], tip[2]))
        tube('deerHead', 'wood', HORN, curve([a, a + (b - a) * .5 + (0, -.012, .012), b], 4), lambda u: .012 * (1 - u) + .004, 6)
tube('deerHead', 'cloth', RED, [(D + .064 * math.cos(a), .915 + .058 * math.sin(a), .612 + .018 * math.sin(a)) for a in np.linspace(0, math.tau, 19)], .008, 5)
ball('nose', 'nose', '#ff3a2a', (D, .920, .712), .037, 10, 14)

# 다리: 한쪽만 만들어 좌우에 놓는다
leg = lambda p, n: np.tile(rgb(FUR), (len(p), 1))
sock = lambda p, n: mix(np.tile(rgb(FUR), (len(p), 1)), rgb(BELLY), .7 * smooth(p[:, 1], .30, .16))
sculpt('foreA', 'fur', lambda p: limb(p, (F, .60, 0), (F, .33, .005), .058, .031), (F - .09, .27, -.09), (F + .09, .69, .09), .009, leg, 220)
sculpt('foreB', 'fur', lambda p: limb(p, (F, .33, 0), (F, .07, 0), .031, .021), (F - .06, .02, -.06), (F + .06, .39, .06), .008, sock, 180)
sculpt('hindA', 'fur', lambda p: smin(limb(p, (H, .62, 0), (H, .46, .035), .085, .055), limb(p, (H, .46, .035), (H, .34, -.05), .050, .030), .04), (H - .12, .27, -.12), (H + .12, .74, .12), .010, leg, 280)
sculpt('hindB', 'fur', lambda p: limb(p, (H, .34, -.05), (H, .07, -.02), .030, .021), (H - .06, .02, -.12), (H + .06, .40, .05), .008, sock, 180)
for x, joint, z in ((F, 'foreB', 0), (H, 'hindB', -.02)):
    lathe(joint, 'eye', '#2b211b', [(.027, 0), (.024, .035), (.021, .072)], (x, 0, z + .006), n=10)

export('santa.glb', reach=.22, dark=.5, compress=True)
