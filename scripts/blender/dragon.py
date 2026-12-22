"""북악산 청룡. 머리·발·몸통을 빚는다. 몸통은 곧게 만들고 src/blue-dragon.js가 마디(SECTION_COUNT)에 묶는다.

실행: Blender --background --python scripts/blender/dragon.py
머리와 발은 +z가 정면, 몸통은 머리가 z=0이고 꼬리가 z=-LENGTH.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import ball, begin, curve, ellipsoid, export, hard, limb, mix, rgb, sculpt, slab, smin, smooth, tube

LENGTH = 5.6
JADE, DEEP, BELLY, GOLD, MANE, BONE = '#2b98a0', '#175082', '#c9e6dc', '#e8bd62', '#1d5fa3', '#f6efd8'
begin({'head': (0, 0, 0), 'pawR': (0, 0, 0), 'pawL': (0, 0, 0), 'body': (0, 0, 0)},
      {'skin': (.42, .15, 0), 'horn': (.4, .3, 0), 'eye': (.25, 0, 1), 'mouth': (.5, 0, 0)})
side = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)


# ---- 머리
def head(p):
    q = side(p)
    d = ellipsoid(p, (0, .03, -.02), (.22, .19, .26))
    d = smin(d, limb(p, (0, -.01, -.1), (0, 0, -.42), .185, .19), .12)                 # 목
    d = smin(d, ellipsoid(p, (0, .015, .34), (.155, .085, .3), .08), .1)                # 주둥이
    d = smin(d, ellipsoid(q, (.075, .075, .585), (.065, .06, .07)), .05)                # 코
    d = smin(d, ellipsoid(p, (0, .1, .36), (.045, .04, .26)), .06)                      # 콧등
    d = smin(d, ellipsoid(q, (.155, .16, .16), (.065, .045, .16), -.25), .05)           # 눈두덩
    d = smin(d, ellipsoid(q, (.19, -.03, .02), (.07, .1, .13)), .08)                    # 볼
    jaw = smin(ellipsoid(p, (0, -.2, .24), (.12, .05, .29), .3), ellipsoid(q, (.14, -.1, .02), (.06, .09, .12)), .08)
    d = np.maximum(d, -ellipsoid(p, (0, -.115, .47), (.3, .05, .37), .16))              # 벌린 입
    d = smin(d, jaw, .035)
    d = smin(d, ellipsoid(p, (0, -.3, .47), (.05, .045, .05)), .05)                     # 턱 끝
    d = np.maximum(d, -ellipsoid(q, (.085, .1, .655), (.026, .03, .035)))               # 콧구멍
    return smax(d, -ellipsoid(q, (.2, .085, .2), (.05, .05, .075)), .02)                # 눈구멍


def smax(a, b, k):
    return -smin(-a, -b, k)


def scales(u, v):
    """기와처럼 겹친 비늘: 0(틈)~1(끝)"""
    row = np.floor(v)
    f = v - row
    x = (u + .5 * (row % 2)) % 1 - .5
    edge = 1 - np.sqrt(np.clip(1 - (2 * x) ** 2, 0, 1)) * .55
    inside = f > edge * .6
    return np.where(inside, 1 - (f - edge * .6) * .75, .3 + f * .2)


def head_color(p, n):
    c = mix(rgb(JADE), rgb(DEEP), smooth(p[:, 1], .06, .2) * .85)
    c = mix(c, rgb(BELLY), smooth(-p[:, 1], .16, .23) * .9)
    c = mix(c, rgb(BELLY), smooth(-p[:, 1], .035, .07) * smooth(p[:, 2], .1, .25) * .55)
    a = np.arctan2(p[:, 0], p[:, 1])
    s = scales(a * 3.2, p[:, 2] * 14)
    c = c * (1 - .28 * (1 - s) * smooth(-p[:, 2], -.12, .04))[:, None]
    mouth = np.exp(-(ellipsoid(p, (0, -.115, .4), (.12, .045, .3), .16) / .02) ** 2) * (np.abs(p[:, 0]) < .115)
    return mix(c, rgb('#8c2f3b'), np.clip(mouth, 0, 1) * (p[:, 2] < .58))


def head_relief(p, n):
    a = np.arctan2(p[:, 0], p[:, 1])
    return .012 * (scales(a * 3.2, p[:, 2] * 14) - .4) * smooth(-p[:, 2], -.12, .04)


sculpt('head', 'skin', head, (-.32, -.42, -.44), (.32, .36, .76), .0085, head_color, 9000, head_relief)
for s in (-1, 1):
    ball('head', 'eye', '#ffd257', (s * .178, .082, .2), (.05, .046, .066), 9, 14)
    ball('head', 'mouth', '#10202b', (s * .216, .084, .222), (.016, .036, .02), 7, 10)
    for a, r in (((.17, .15, .27), .03), ((.2, .155, .16), .036), ((.215, .175, .03), .03)):                              # 눈썹
        ball('head', 'skin', DEEP, (s * a[0], a[1], a[2]), (r, r * .85, .085), 7, 10, rot=(-.12, 0, 0))
    # 사슴뿔
    main = curve([(s * .1, .17, -.03), (s * .16, .3, -.12), (s * .2, .41, -.28), (s * .29, .5, -.42), (s * .3, .6, -.52)], 7)
    tube('head', 'horn', GOLD, main, lambda u: .036 * (1 - u) ** .6 + .004, 9)
    tube('head', 'horn', GOLD, curve([(s * .16, .3, -.12), (s * .12, .4, -.08), (s * .13, .49, -.1)], 6), lambda u: .024 * (1 - u) ** .7 + .003, 8)
    tube('head', 'horn', GOLD, curve([(s * .21, .42, -.29), (s * .16, .53, -.29), (s * .18, .61, -.34)], 6), lambda u: .02 * (1 - u) ** .7 + .003, 8)
    # 긴 수염
    tube('head', 'horn', GOLD, curve([(s * .12, .02, .56), (s * .28, .0, .66), (s * .45, .1, .56), (s * .58, .05, .32), (s * .74, .16, .12)], 9),
         lambda u: .017 * (1 - u) ** .8 + .002, 7)
    # 이빨
    for z, l in ((.6, .085), (.52, .045), (.45, .055), (.37, .045), (.29, .04)):
        w = .1 if z > .55 else .125
        tube('head', 'mouth', BONE, [(s * w * .92, .0 - (.6 - z) * .1, z - .01), (s * w * .95, -.045 - (.6 - z) * .1 - l, z + .01)], .016, 6, tip=True)
    for z, l in ((.47, .07), (.38, .04), (.3, .04)):
        w = .085 if z > .45 else .1
        tube('head', 'mouth', BONE, [(s * w, -.235 + (.47 - z) * .22, z), (s * w, -.2 + (.47 - z) * .22 + l, z + .008)], .013, 6, tip=True)
    # 귀와 갈기
    slab('head', 'skin', JADE, [(-.05, .02), (-.02, .13), (-.3, .23), (-.17, .06)], s * .2, s * .24, 'x', bevel=.012, rot=(0, s * -.5, 0), at=(s * .2, .06, -.05))
    for i in range(7):
        a = .25 + i * .36
        x, y = math.sin(a) * .2, math.cos(a) * .19
        l = .42 - .03 * i
        tube('head', 'skin', MANE if i % 2 else '#2f86c4', curve([(s * x, y, -.06 - .02 * (i % 2)), (s * x * 1.65, y * 1.5 + .03, -.24), (s * x * 1.75, y * 1.45 + .06, -.24 - l * .55), (s * x * 2.0, y * 1.7 + .12, -.24 - l)], 5),
             lambda u: .055 * math.sin(math.pi * min(1, .25 + .75 * u)) ** .8 + .002, 7, flat=.55)
    for i in range(3):
        tube('head', 'skin', '#a9d8d6', curve([(s * (.03 + .035 * i), -.24 + .02 * i, .42 - .14 * i), (s * (.05 + .055 * i), -.4, .36 - .16 * i), (s * (.04 + .06 * i), -.5 + .03 * i, .22 - .18 * i)], 5),
             lambda u: .024 * (1 - u) ** .7 + .002, 6)
tube('head', 'mouth', '#d8596a', curve([(0, -.17, .1), (0, -.155, .3), (0, -.15, .47), (0, -.2, .6)], 5), lambda u: .045 * (1 - u * .75), 8, flat=1)
for i in range(4):
    tube('head', 'skin', MANE, curve([(0, .19 - .01 * i, .02 - .09 * i), (0, .31, -.08 - .1 * i), (0, .36, -.24 - .1 * i)], 5), lambda u: .045 * (1 - u) ** .7 + .002, 7, flat=.4)


# ---- 발
def paw(p):
    d = limb(p, (.06, 0, .02), (.26, -.17, -.07), .085, .058)
    d = smin(d, limb(p, (.26, -.17, -.07), (.31, -.29, .11), .058, .038), .05)
    d = smin(d, ellipsoid(p, (.31, -.305, .15), (.065, .036, .075)), .04)
    for t in (-1, 0, 1):
        d = smin(d, limb(p, (.31 + t * .035, -.305, .17), (.31 + t * .075, -.29, .26), .025, .022), .02)
    return smin(d, limb(p, (.31, -.3, .1), (.3, -.31, .03), .024, .02), .02)


for s, joint in ((1, 'pawR'), (-1, 'pawL')):
    flip = np.array([s, 1, 1], 'f')
    sculpt(joint, 'skin', lambda p: paw(p * flip), (min(0, s * .44), -.38, -.18), (max(0, s * .44), .12, .32), .008,
           lambda p, n: mix(rgb(JADE), rgb(DEEP), smooth(n[:, 1], .1, .9) * .7) * (.8 + .2 * scales(p[:, 0] * 14, (p[:, 1] - p[:, 2]) * 13))[:, None], 1500)
    for t in (-1, 0, 1):
        x = .31 + t * .075
        tube(joint, 'horn', BONE, curve([(s * x, -.285, .265), (s * (x + t * .012), -.29, .31), (s * (x + t * .016), -.34, .345)], 4), .019, 7, tip=True)
    tube(joint, 'horn', BONE, curve([(s * .3, -.31, .03), (s * .3, -.32, -.01), (s * .3, -.36, -.03)], 4), .016, 7, tip=True)
    for i in range(3):
        tube(joint, 'skin', MANE, curve([(s * .25, -.15 - .03 * i, -.1), (s * .29, -.12 - .05 * i, -.21), (s * .3, -.03 - .07 * i, -.3)], 4), lambda u: .032 * (1 - u) ** .7 + .002, 6, flat=.5)

# ---- 몸통: blue-dragon.js의 굵기 곡선과 같다
radius = lambda s: .029 + .17 * (1 - s) ** .55 + .023 * math.sin(s * math.pi)
ROWS, SIDES = 330, 36
verts, colors = [], []
for i in range(ROWS + 1):
    s = i / ROWS
    r = radius(min(s, .9999))
    for j in range(SIDES):
        a = j / SIDES * math.tau                       # 0이 등, π가 배
        belly = float(smooth(np.array(abs(a - math.pi)), .95, .72))
        z = s * LENGTH
        k = scales(np.array(a / math.tau * 12), np.array(z / .115))
        plate = (z / .095) % 1
        h = (.028 * (float(k) - .45)) * (1 - belly) + .016 * (math.sin(min(1, plate * 1.25) * math.pi) ** .5 - .5) * belly
        q = r * (1 + h * 3.4) * (.97 + .03 * math.cos(2 * a))
        verts.append((q * math.sin(a), q * math.cos(a), -z))
        back = float(smooth(np.array(math.cos(a)), -.1, .85))
        c = rgb(JADE) * (1 - back) + rgb(DEEP) * back
        c = c * (.5 + .62 * float(k)) * (1 - belly) + rgb(BELLY) * (.62 + .38 * min(1, math.sin(min(1, plate * 1.25) * math.pi) * 1.6)) * belly
        colors.append(c)
faces = [(i * SIDES + j, i * SIDES + (j + 1) % SIDES, (i + 1) * SIDES + (j + 1) % SIDES, (i + 1) * SIDES + j) for i in range(ROWS) for j in range(SIDES)]
faces += [tuple(range(SIDES)), tuple(ROWS * SIDES + j for j in range(SIDES))]
body = hard('body', 'skin', JADE, verts, faces, sharp=180)
layer = body.data.color_attributes['Color']
index = np.empty(len(body.data.loops), int)
body.data.loops.foreach_get('vertex_index', index)
layer.data.foreach_set('color', np.concatenate([np.array(colors)[index], np.ones((len(index), 1))], 1).astype('f').ravel())
# 등줄기 갈기: 뒤로 누운 불꽃 모양
for i in range(38):
    s = .012 + i / 38 * .93
    r, z = radius(s), -s * LENGTH
    h = (.085 + .13 * (1 - s)) * (1 if i % 2 else .82)
    tube('body', 'skin', MANE if i % 2 else '#2f86c4', curve([(0, r * .8, z + .03), (0, r + h * .45, z - .05), (0, r + h * .75, z - .15), (0, r + h * 1.1, z - .24)], 4),
         lambda u: (.05 + .035 * (1 - s)) * (1 - u) ** .65 + .002, 6, flat=.34)
# 꼬리 불꽃 (몸통 끝을 조금 넘는다)
for i in range(9):
    a = i / 9 * math.tau
    w = .1 + .05 * (i % 3)
    z = -LENGTH + .22
    tube('body', 'skin', MANE if i % 2 else '#4aa3cf', curve([(0, 0, z), (math.sin(a) * w * .7, math.cos(a) * w, z - .16), (math.sin(a) * w * .75, math.cos(a) * w * 1.3, z - .34), (math.sin(a) * w * .3, math.cos(a) * w * 1.3 + .05, z - .52 - .06 * (i % 3))], 4),
         lambda u: .05 * math.sin(math.pi * min(1, .2 + .8 * u)) ** .8 + .002, 6, flat=.5)
export('dragon.glb', reach=.12, dark=.4)
