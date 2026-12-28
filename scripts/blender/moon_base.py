"""달 표면과 떡방아 찧는 옥토끼, 계수나무(moon-base.glb).

실행: Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/moon_base.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/moon-base.glb assets/models/moon-base.glb
우주선은 (0, 0, 0)에 내린다. 절구는 (3.4, 0, 2.2)에 있고 토끼 둘이 마주 본다. 공이를 들었다 내리치는 일은 src/moon-land.js가 한다.
동요 「반달」의 계수나무와, 달의 무늬를 떡방아 찧는 토끼로 본 옛이야기에서 가져왔다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, _object, ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, rgb, sculpt, slab, smin, soften, tube

FUR, PINK, JADE, JADE2, RED, GOLD, WOOD, DARKWOOD, CAKE = '#f4f1ea', '#e8b0ac', '#2f9c86', '#1d6f63', '#c8403c', '#e3b04b', '#a9774a', '#6d472b', '#fbf8f1'
M = (3.4, 0, 2.2)                                      # 절구
SHOULDER = (0, .84, .10)
# 토끼는 절구를 +z로 보고 선 한 마리를 만들어 두 마리로 쓴다
begin({'ground': (0, 0, 0), 'mortar': (0, 0, 0), 'rabbit': (0, 0, 0), 'head': (0, 1.02, .04), 'earR': (.075, 1.36, 0), 'earL': (-.075, 1.36, 0), 'arms': SHOULDER, 'pestle': (0, .72, .585),
       'vestJade': (0, 0, 0), 'vestRed': (0, 0, 0), 'tree': (0, 0, 0), 'leaves': (0, 0, 0)},
      {'dust': (1, 0, 0), 'fur': (.92, 0, 0), 'cloth': (.8, 0, 0), 'wood': (.75, 0, 0), 'stone': (.85, 0, 0), 'cake': (.45, 0, 0), 'leaf': (.7, 0, 0), 'eye': (.15, 0, 0)})
rng = np.random.default_rng(7)

# ---- 달 표면: 크고 작은 분화구. 가운데는 내려앉을 수 있게 고르고, 멀어질수록 언덕이 높다
craters = [(-9, 6, 4.2, .9), (12, -8, 5.4, 1.2), (-6, -13, 3.4, .75), (16, 12, 3.8, .8), (3, 15, 3.2, .6), (-19, -4, 5.5, 1.3), (24, 2, 6, 1.4), (-14, 20, 6.5, 1.3), (8, -23, 7, 1.5)]
for _ in range(170):
    a, far = rng.uniform(0, math.tau), 4.5 + 34 * rng.uniform(0, 1) ** .8
    r = .28 + 1.5 * rng.uniform(0, 1) ** 3
    x, z = far * math.sin(a), far * math.cos(a)
    if math.hypot(x - M[0], z - M[2]) < 3.6 + r: continue
    craters.append((x, z, r, r * .20))
waves = [(rng.uniform(.12, .55), rng.uniform(0, math.tau), rng.uniform(0, math.tau)) for _ in range(12)]


def ground(x, z):
    far = np.hypot(x, z)
    calm = np.clip((far - 3) / 14, 0, 1)
    y = sum(.22 / (k * 5) ** 1.1 * np.sin((x * math.cos(a) + z * math.sin(a)) * k * 2 + p) for k, a, p in waves) * (.25 + 1.6 * calm)
    for cx, cz, r, deep in craters:
        d = np.hypot(x - cx, z - cz) / r
        bowl = np.where(d < 1, (d * d - 1) * deep + deep * .28, deep * .28 * np.exp(-((d - 1) / .32) ** 1.4 * 1.6) if np.isscalar(d) else deep * .28 * np.exp(-(np.maximum(d - 1, 0) / .32) ** 1.4 * 1.6))
        y = y + np.where(d < 3, bowl, 0)
    ring = np.clip((far - 24) / 16, 0, 1)
    ang = np.arctan2(x, z)
    hills = 2.6 + 1.5 * np.sin(ang * 3 + 1) + 1.1 * np.sin(ang * 7 + 2) + .6 * np.sin(ang * 13)
    y = y + ring ** 1.6 * np.maximum(hills, .3) - np.clip((far - 40) / 12, 0, 1) ** 1.5 * 9
    flat = np.clip((far - 1.6) / 2.2, 0, 1), np.clip((np.hypot(x - M[0], z - M[2]) - 1.9) / 1.8, 0, 1)
    return y * flat[0] * flat[1]


rows, seg = 92, 132
radii = [0.0] + [52 * (i / rows) ** 1.75 for i in range(3, rows + 1)]
verts, faces = [(0.0, 0.0)], []
for r in radii[1:]:
    verts += [(r * math.sin(i / seg * math.tau), r * math.cos(i / seg * math.tau)) for i in range(seg)]
flat = np.array(verts)
P = np.stack([flat[:, 0], ground(flat[:, 0], flat[:, 1]), flat[:, 1]], 1)
faces += [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
faces += [(1 + j * seg + i, 1 + (j + 1) * seg + i, 1 + (j + 1) * seg + (i + 1) % seg, 1 + j * seg + (i + 1) % seg) for j in range(len(radii) - 2) for i in range(seg)]


def dusty(p, n):
    k = .5 + .25 * np.sin(p[:, 0] * .31 + 1.3 * np.sin(p[:, 2] * .17)) + .2 * np.sin(p[:, 2] * .43 + p[:, 0] * .2)
    c = rgb('#8f8d8a')[None] * (1 - k[:, None]) + rgb('#b9b6b0')[None] * k[:, None]
    for cx, cz, r, deep in craters[:9]:                # 새로 패인 자리는 밝은 돌가루가 번져 있다
        d = np.hypot(p[:, 0] - cx, p[:, 2] - cz) / r
        c = c + (np.exp(-((d - 1) / .55) ** 2) * .10)[:, None]
    return np.clip(c, 0, 1)


land = _object('ground', 'dust', P, faces)
soften(land, dusty)

for _ in range(80):                                    # 돌
    a, far = rng.uniform(0, math.tau), 2.6 + 24 * rng.uniform(0, 1) ** 1.3
    x, z = far * math.sin(a), far * math.cos(a)
    if math.hypot(x - M[0], z - M[2]) < 2.6: continue
    s = .05 + .32 * rng.uniform(0, 1) ** 3
    y = float(ground(np.array([x]), np.array([z]))[0])
    v = [(math.sin(p) * math.cos(t), math.cos(p), math.sin(p) * math.sin(t)) for p in (.35, 1.0, 1.7, 2.5) for t in np.arange(7) / 7 * math.tau]
    v = [(x + s * q[0] * rng.uniform(.75, 1.25), y + s * .7 * q[1] * rng.uniform(.7, 1.2) + s * .2, z + s * q[2] * rng.uniform(.75, 1.25)) for q in v]
    f = [(i * 7 + j, i * 7 + (j + 1) % 7, (i + 1) * 7 + (j + 1) % 7, (i + 1) * 7 + j) for i in range(3) for j in range(7)] + [tuple(range(7)), tuple(range(21, 28))]
    hard('ground', 'dust', '#a5a29c' if rng.random() > .4 else '#85827e', v, f, sharp=25)

# ---- 절구: 통나무를 파낸 나무 절구와 그 안의 떡, 곁의 떡판
P = 'mortar'
lathe(P, 'wood', WOOD, [(.001, 0), (.30, 0), (.325, .03), (.31, .10), (.225, .20), (.205, .27), (.24, .36), (.335, .47), (.365, .58), (.365, .655), (.345, .67), (.30, .66), (.27, .56), (.20, .46), (.001, .43)], (0, 0, 0), n=32, sharp=35)
for y, r in ((.06, .327), (.60, .371)):
    lathe(P, 'wood', DARKWOOD, [(r - .01, y - .022), (r, y - .016), (r, y + .016), (r - .01, y + .022)], (0, 0, 0), n=32)
ball(P, 'cake', CAKE, (0, .50, 0), (.225, .075, .225), 9, 20)
ball(P, 'cake', CAKE, (.05, .545, .03), (.11, .045, .10), 7, 14)
T = (.95, 0, -.55)                                    # 떡판
block(P, 'wood', '#8d5f3a', (.88, .055, .52), (T[0], .235, T[2]), bevel=.014)
for sx in (-1, 1):
    for sz in (-1, 1):
        block(P, 'wood', DARKWOOD, (.06, .21, .06), (T[0] + sx * .36, .105, T[2] + sz * .19), bevel=.01)
for i in range(11):                                   # 절편과 송편
    x, z = T[0] - .32 + (i % 4) * .21, T[2] - .15 + (i // 4) * .15
    c = [CAKE, '#a9c98b', '#f0c3c6'][(i + i // 4) % 3]
    if i < 8: lathe(P, 'cake', c, [(.001, .262), (.066, .262), (.076, .275), (.076, .295), (.066, .308), (.026, .312), (.022, .304), (.001, .304)], (x, 0, z), n=16)
    else: ball(P, 'cake', c, (x, .29, z), (.075, .036, .045), 7, 12)
ball(P, 'cake', CAKE, (T[0] - .28, .295, T[2] + .17), (.09, .05, .07), 7, 12)
B2 = (-.92, 0, .62)                                   # 물 담은 놋그릇
lathe(P, 'stone', '#c79a45', [(.10, 0), (.115, .02), (.16, .08), (.185, .15), (.192, .152), (.186, .16), (.17, .155), (.14, .085), (.001, .06)], B2, n=24)
lathe(P, 'cake', '#a7cbd2', [(.172, .13), (.001, .131)], B2, n=20)

# ---- 토끼: 통통한 몸, 서 있는 뒷발. 앞발로 공이를 쥔다
body = lambda p: smin(smin(ellipsoid(p, (0, .44, -.03), (.255, .33, .235)), ellipsoid(p, (0, .76, .0), (.185, .215, .165)), .12), np.minimum(
    ellipsoid(p, (.15, .25, .04), (.13, .19, .17)), ellipsoid(p, (-.15, .25, .04), (.13, .19, .17))), .07)


def fur(p, n):
    k = np.clip(1 - np.hypot(p[:, 0] / .16, (p[:, 1] - .46) / .24), 0, 1) * (n[:, 2] > .2)
    return rgb('#e9e5dd')[None] * (1 - k[:, None]) + rgb('#fffdf8')[None] * k[:, None]


sculpt('rabbit', 'fur', body, (-.32, .02, -.32), (.32, 1.02, .28), .012, fur, 2400)
for s in (-1, 1):
    sculpt('rabbit', 'fur', lambda p, s=s: smin(limb(p, (s * .14, .055, -.10), (s * .155, .060, .22), .062, .068), ellipsoid(p, (s * .155, .065, .20), (.078, .062, .095)), .04),
           (s * .15 - .12, -.02, -.20), (s * .15 + .12, .16, .33), .010, lambda p, n: np.tile(rgb(FUR), (len(p), 1)), 420)
    for d in (-.028, .028):
        tube('rabbit', 'fur', '#c9c2b6', [(s * .155 + d, .085, .283), (s * .155 + d, .055, .292)], .006, 5)
ball('rabbit', 'fur', '#ffffff', (0, .34, -.275), (.088, .088, .080), 9, 14)

# 조끼 두 벌: 옥색과 다홍. 깃과 단추, 옆트임
for joint, main, trim in (('vestJade', JADE, '#f3ead2'), ('vestRed', RED, '#f3d58a')):
    vest = lambda p: np.maximum(np.maximum(body(p) - .020, -(body(p) - .004)), np.maximum(p[..., 1] - .90, .46 - p[..., 1]))
    cut = lambda p: np.maximum(np.maximum(vest(p), -limb(p, (0, .40, .3), (0, .74, .3), .040, .018)), -np.minimum(limb(p, (.12, .80, 0), (.40, .80, .06), .085, .10), limb(p, (-.12, .80, 0), (-.40, .80, .06), .085, .10)))
    cut = (lambda c: lambda p: np.maximum(c(p), -ellipsoid(p, (0, .98, .05), (.125, .13, .16))))(cut)
    def dye(p, n, main=main, trim=trim):
        edge = (p[:, 1] < .487) | (np.abs(p[:, 0]) < .062) & (p[:, 2] > 0)
        return np.where(edge[:, None], rgb(trim)[None], rgb(main)[None])
    sculpt(joint, 'cloth', cut, (-.34, .42, -.30), (.34, .95, .28), .0075, dye, 4200)
    for y in (.56, .66):
        ball(joint, 'cloth', GOLD, (.045, y, float(.232 - (y - .56) * .42)), .017, 6, 9)

# 머리: 볼이 통통하고 코가 낮다
skull = lambda p: smin(smin(ellipsoid(p, (0, 1.18, .02), (.188, .180, .178)), np.minimum(ellipsoid(p, (.075, 1.12, .12), (.090, .076, .085)), ellipsoid(p, (-.075, 1.12, .12), (.090, .076, .085))), .06), ellipsoid(p, (0, 1.145, .165), (.060, .050, .050)), .04)


def face(p, n):
    c = np.tile(rgb(FUR), (len(p), 1))
    for s in (-1, 1):
        k = np.clip(1 - np.linalg.norm((p - np.array([s * .128, 1.105, .135])) / .062, axis=1), 0, 1)[:, None]
        c = c * (1 - k * .8) + rgb('#efaaa6')[None] * k * .8
    return c


sculpt('head', 'fur', skull, (-.24, .96, -.20), (.24, 1.40, .26), .0095, face, 2000)
for s in (-1, 1):
    ball('head', 'eye', '#7a1f28', (s * .088, 1.205, .172), (.026, .033, .020), 9, 14, rot=(0, s * .42, 0))
    ball('head', 'cake', '#ffffff', (s * .082, 1.219, .191), .0085, 5, 8)
    for d in (-.02, .012):
        tube('head', 'cake', '#d8d2c8', [(s * .055, 1.135 + d, .195), (s * .19, 1.140 + d * 2.6, .165)], .0028, 4)
    tube('head', 'fur', '#8d5a55', curve([(0, 1.128, .216), (s * .018, 1.114, .213), (s * .036, 1.121, .205)], 4), .0045, 5)
ball('head', 'fur', PINK, (0, 1.152, .217), (.019, .014, .012), 6, 10)

for joint, s in (('earR', 1), ('earL', -1)):          # 귀: 안쪽이 분홍, 끝이 조금 뒤로 눕는다
    path = curve([(s * .075, 1.33, -.005), (s * .088, 1.47, -.012), (s * .108, 1.62, -.035), (s * .120, 1.75, -.075)], 6)
    wide = lambda u: (.036 + .030 * math.sin(min(1, u * 1.25) * math.pi * .72)) * (1 - max(0, u - .72) ** 2 * 9) + .002
    tube(joint, 'fur', FUR, path, wide, 12, flat=1)
    tube(joint, 'fur', PINK, [np.array(q) + (0, 0, .034 * (1 - .4 * i / len(path))) for i, q in enumerate(path[2:-3])], lambda u: .024 * math.sin((.15 + .85 * (1 - abs(2 * u - 1))) * math.pi / 2) + .002, 8)

# 팔은 어깨를 축으로 돌고, 공이는 쥔 손을 따라 곧게 오르내린다. 지금 자세는 내리친 때다
GRIP = (0, .72, .56)
for s in (-1, 1):
    arm = lambda p, s=s: smin(smin(ellipsoid(p, (s * .150, .825, .045), (.092, .098, .100)), limb(p, (s * .165, .82, .07), (s * .155, .70, .30), .074, .054), .05), limb(p, (s * .155, .70, .30), (s * .030, .72 + s * .06, .535), .050, .046), .03)
    sculpt('arms', 'fur', arm, (min(s * .24, 0) - .05, .55, -.09), (max(s * .24, 0) + .05, .96, .62), .010, lambda p, n: np.tile(rgb(FUR), (len(p), 1)), 620)
    ball('arms', 'fur', '#ffffff', (s * .022, .72 + s * .06, .552), (.050, .046, .050), 8, 12)
gz = .585                                              # 공이: 양 끝이 굵고 가운데가 잘록하다
lathe('pestle', 'wood', '#c39a68', [(.001, .485), (.060, .492), (.082, .52), (.084, .60), (.060, .665), (.030, .72), (.026, .80), (.030, .88), (.060, .965), (.084, 1.04), (.082, 1.16), (.055, 1.20), (.001, 1.205)], (0, 0, gz), n=20, sharp=45)
lathe('pestle', 'cake', CAKE, [(.001, .474), (.055, .480), (.086, .515), (.087, .545), (.080, .556)], (0, 0, gz), n=18)

# ---- 계수나무: 굽은 줄기와 둥글게 뭉친 하트 모양 잎
trunk = [curve([(0, -.1, 0), (.10, .7, .04), (-.06, 1.5, .10), (.12, 2.3, .02)], 9), curve([(0, 1.25, .08), (-.42, 1.85, .22), (-.86, 2.25, .28)], 7), curve([(.02, 1.65, .09), (.50, 2.12, -.10), (.92, 2.50, -.16)], 7), curve([(.05, 1.95, .06), (.02, 2.5, .40), (-.05, 2.85, .62)], 6)]
for i, path in enumerate(trunk):
    base = .19 if i == 0 else .085
    tube('tree', 'wood', '#7d6350', path, lambda u, base=base: base * (1 - .66 * u) + (.10 * max(0, 1 - u * 7) if base > .1 else 0), 12 if i == 0 else 9)
for k in range(5):
    a = k / 5 * math.tau
    tube('tree', 'wood', '#6d5544', curve([(.08 * math.sin(a), .16, .08 * math.cos(a)), (.30 * math.sin(a), .04, .30 * math.cos(a)), (.55 * math.sin(a + .3), -.05, .55 * math.cos(a + .3))], 5), lambda u: .07 * (1 - u) + .012, 7)
clumps = [((.10, 2.90, .02), .78), ((-.92, 2.52, .30), .60), ((.98, 2.78, -.16), .62), ((-.05, 3.05, .70), .56), ((-.45, 3.15, -.30), .55), ((.50, 3.35, .22), .50), ((.35, 2.60, -.62), .48)]
leaves = Batch()
greens = ['#9cc05a', '#b9cf62', '#d9c957', '#7fae55', '#ecd66b']
for c, r in clumps:
    ball('leaves', 'leaf', '#6f9a4a', c, r * .80, 9, 14)
    for _ in range(int(330 * r)):
        d = rng.normal(size=3); d /= np.linalg.norm(d)
        q = np.array(c) + d * r * rng.uniform(.80, 1.04)
        u = np.cross(d, rng.normal(size=3)); u /= np.linalg.norm(u)
        w = np.cross(d, u) + d * rng.uniform(-.2, .7); w /= np.linalg.norm(w)
        s = rng.uniform(.062, .105)
        leaves.add([q - w * s, q + u * s * .85 + w * s * .25, q + u * s * .45 + w * s * .95, q + w * s * .62, q - u * s * .45 + w * s * .95, q - u * s * .85 + w * s * .25], [(0, 1, 2, 3, 4, 5)], greens[int(rng.integers(5))], core=c)
leaves.emit('leaves', 'leaf')

if __name__ == '__main__':
    print('triangles', sum(sum(len(q.vertices) - 2 for q in o.data.polygons) for o in __import__('figure').objects))
    export('moon-base.glb', reach=.9, dark=.42, samples=20, apart=True, compress=True)
