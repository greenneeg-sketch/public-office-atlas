"""거북선(turtleship.glb)과 적선(raider.glb). 뱃머리 +z.

실행: Blender --background --python scripts/blender/turtleship.py
한강 다리 밑(가장 낮은 곳 .30)을 지나므로 거북선 몸체는 .28을 넘기지 않는다.
돛대·장군은 src/river-cruise.js가 바다에서 세우고 다리 밑에서 눕히거나 내린다. 노는 한 자루를 여러 번 놓는다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import Batch, ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, mix, rgb, sculpt, slab, smin, smooth, tube

WOOD, PALE, DARK, IRON, RED, GREEN, GOLD = '#8a5a35', '#b98550', '#4a2f1f', '#39474a', '#b23a2b', '#2f7a63', '#e0ae4c'
SAIL, BATTEN = '#e8d6a8', '#8b6238'


def hull(joint, stations, levels, colors, deck):
    """stations: (z, 반너비, 바닥 들림), levels: (y, 너비 비율). 앞뒤가 널빤지로 막힌 배 몸통."""
    m, v = len(levels), []
    for z, w, lift in stations:
        for s in (-1, 1):
            for y, k in levels:
                v.append((s * w * k, y + lift * (levels[-1][0] - y) / (levels[-1][0] - levels[0][0]), z))
    for i in range(len(stations) - 1):
        a, b = i * 2 * m, (i + 1) * 2 * m
        for k in range(m - 1):
            q = [(a + k, b + k, b + k + 1, a + k + 1), (a + m + k, a + m + k + 1, b + m + k + 1, b + m + k)]
            use = sorted({j for f in q for j in f})
            hard(joint, 'wood', colors[k], [v[j] for j in use], [[use.index(j) for j in f] for f in q], sharp=50)
    e = (len(stations) - 1) * 2 * m
    base = [(*range(m), *range(2 * m - 1, m - 1, -1)), (*range(e, e + m), *range(e + 2 * m - 1, e + m - 1, -1))[::-1]]
    for f in base:
        hard(joint, 'wood', colors[1], [v[j] for j in f], [tuple(range(len(f)))[::-1]])
    low = [i * 2 * m for i in range(len(stations))]
    hard(joint, 'wood', colors[0], [v[j] for j in low] + [v[j + m] for j in low],
         [(i, len(low) + i, len(low) + i + 1, i + 1) for i in range(len(low) - 1)])
    slab(joint, 'wood', deck, [(w * levels[-1][1] * .99, z) for z, w, _ in stations] + [(-w * levels[-1][1] * .99, z) for z, w, _ in stations[::-1]],
         levels[-1][0] - .01, levels[-1][0] + .003, 'y', bevel=0)


# ======== 거북선
begin({'boat': (0, 0, 0), 'mastA': (0, .222, .44), 'mastB': (0, .222, -.10), 'sailA': (0, .222, .44), 'sailB': (0, .222, -.10),
       'admiral': (0, .20, -.50), 'oar': (0, 0, 0)},
      {'wood': (.75, 0, 0), 'iron': (.42, .45, 0), 'paint': (.55, .05, 0), 'glass': (.3, 0, 0), 'cloth': (.85, 0, 0), 'eye': (.25, 0, 1)})
B = 'boat'
# 몸통: 바닥이 평평하고 뱃머리가 널빤지로 넓게 막힌 판옥선 모양
hull(B, [(-.86, .22, .075), (-.72, .27, .03), (-.4, .30, 0), (.1, .305, 0), (.5, .29, .01), (.74, .25, .045), (.88, .20, .085)],
     [(-.08, .72), (-.03, .84), (.005, .91), (.035, .96), (.068, 1)], [DARK, '#7a4d2c', '#8f5f38', '#7f5230'], PALE)
for y, k in ((-.008, .905), (.036, .975)):                                              # 뱃전을 두른 띠나무
    for s in (-1, 1):
        tube(B, 'wood', DARK, curve([(s * w * k, y, z) for z, w in ((-.80, .243), (-.4, .302), (.1, .307), (.5, .292), (.74, .252), (.86, .208))], 5), .007, 6)

# 방패 벽과 포구멍
wall = [(-.80, .285), (-.4, .335), (.1, .34), (.5, .325), (.74, .275)]
at_wall = lambda z: float(np.interp(z, [q[0] for q in wall], [q[1] for q in wall]))
ring = [(w, z) for z, w in wall] + [(-w, z) for z, w in wall[::-1]]
slab(B, 'wood', PALE, ring, .062, .076, 'y', bevel=.003)
slab(B, 'wood', '#a06d40', [(x * .965, z * .985) for x, z in ring], .076, .138, 'y', bevel=0)
slab(B, 'wood', DARK, [(x * 1.01, z * 1.008) for x, z in ring], .134, .146, 'y', bevel=.003)
ports = [-.62, -.43, -.24, -.05, .14, .33, .52]
for i, z in enumerate(ports):
    w = at_wall(z) * .965
    lean = math.atan2(at_wall(z + .05) - at_wall(z - .05), .1)
    for s in (-1, 1):
        block(B, 'glass', '#241812', (.006, .034, .048), (s * (w + .001), .108, z), bevel=0, rot=(0, s * lean, 0))
        for dz in (-.029, .029):
            block(B, 'wood', DARK, (.012, .046, .007), (s * (w + .003), .107, z + dz), bevel=0, rot=(0, s * lean, 0))
        block(B, 'paint', RED, (.006, .03, .062), (s * (w + .016), .136, z), bevel=.002, rot=(0, s * lean, s * .75))    # 들어 올린 포문
        lathe(B, 'iron', IRON, [(.011, 0), (.012, .05), (.0155, .052), (.0155, .062), (.007, .062), (.006, .04)] if s > 0 else
              [(.011, 0), (.012, -.05), (.0155, -.052), (.0155, -.062), (.007, -.062), (.006, -.04)], (s * (w - .005), .106, z), 'x', 9)
    if i < len(ports) - 1:
        for s in (-1, 1):
            z2 = z + .095
            ball(B, 'paint', (GREEN, GOLD)[i % 2], (s * (at_wall(z2) * .965 + .002), .108, z2), (.004, .019, .019), 6, 12)      # 방패 무늬
            ball(B, 'paint', RED, (s * (at_wall(z2) * .965 + .005), .108, z2), (.003, .009, .009), 5, 10)

# 등딱지: 거북 등무늬 철갑과 쇠못
ZB, ZF, EAVE = -.83, .77, .143
span = lambda z: at_wall(min(max(z, -.8), .74)) * 1.03
rise = lambda z: .096 * (1 - .42 * max(0, (z - .40) / (ZF - .40)) ** 2 - .42 * max(0, (-.50 - z) / (-.50 - ZB)) ** 2)
def shell(u, z, up=0):
    x, y = u * span(z), EAVE + rise(z) * (1 - abs(u) ** 2.1)
    n = np.array([2.1 * abs(u) ** 1.1 * np.sign(u) * rise(z) / span(z), 1, 0]); n = n / np.linalg.norm(n)
    return (x + n[0] * up, y + n[1] * up, z)
zs, us = np.linspace(ZB, ZF, 25), np.linspace(-1, 1, 19)
v = [shell(u, z) for z in zs for u in us]
k = len(us)
hard(B, 'iron', '#1d2729', v, [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j)[::-1] for i in range(len(zs) - 1) for j in range(k - 1)], sharp=80)
for row, turn in ((0, 1), (len(zs) - 1, -1)):                                            # 앞뒤 막음판
    edge = [shell(u, zs[row]) for u in us]
    hard(B, 'wood', RED, edge, [tuple(range(k))[::turn]])
plates, spikes = Batch(), Batch()
rng = np.random.default_rng(1592)
R, DZ = .066, .066 * 1.5
length = lambda z: sum(math.dist(shell(a, z)[:2], shell(b, z)[:2]) for a, b in zip(np.linspace(0, 1, 13), np.linspace(0, 1, 13)[1:]))
def place(d, z, up):
    """등마루에서 d만큼 옆으로 내려간 자리"""
    L = length(z)
    if abs(d) > L or not ZB <= z <= ZF: return None
    lo, hi = 0, 1
    fine = np.linspace(0, 1, 25)
    run = np.concatenate([[0], np.cumsum([math.dist(shell(a, z)[:2], shell(b, z)[:2]) for a, b in zip(fine, fine[1:])])])
    return shell(math.copysign(float(np.interp(abs(d), run, fine)), d), z, up)
for i in range(-9, 10):
    for j in range(-5, 6):
        z0, d0 = -.03 + i * DZ, (j + .5 * (i % 2)) * R * math.sqrt(3)
        clampz = lambda z: min(max(z, ZB), ZF)
        def corner(a, r, up):
            z = clampz(z0 + r * math.cos(a)); L = length(z)
            return place(min(max(d0 + r * math.sin(a), -L), L), z, up)
        if abs(d0) > length(clampz(z0)) + R * .3 or not ZB - .02 < z0 < ZF + .02: continue
        A = [t / 6 * math.tau for t in range(6)]
        outer, inner = [corner(a, R * .955, .001) for a in A], [corner(a, R * .76, .0075) for a in A]
        tone = rgb('#3f5a55') * rng.uniform(.78, 1.18) if (i + j) % 3 else rgb('#4d6a5c') * rng.uniform(.8, 1.15)
        c = np.mean(outer, 0) - (0, .05, 0)
        plates.add(outer + inner, [(t, (t + 1) % 6, 6 + (t + 1) % 6, 6 + t) for t in range(6)], tone * .72, core=c)
        plates.add(inner, [tuple(range(6))], tone, core=c)
        if abs(d0) < length(clampz(z0)) - .03 and abs(d0) > .03 and ZB + .04 < z0 < ZF - .04:   # 가운데 줄은 돛대를 눕히는 길
            p, q = np.array(place(d0, z0, .006)), np.array(place(d0, z0, .034))
            q[1] = min(q[1], .268)
            side = [p + .0085 * np.array([math.cos(t / 5 * math.tau), 0, math.sin(t / 5 * math.tau)]) for t in range(5)]
            spikes.add([*side, q], [(t, (t + 1) % 5, 5) for t in range(5)], '#aeb9b6')
plates.emit(B, 'iron'); spikes.emit(B, 'iron')
for s in (-1, 1):                                                                       # 처마를 두른 금띠
    tube(B, 'paint', GOLD, [shell(s * 1.0, z, .003) for z in np.linspace(ZB, ZF, 18)], .006, 6)
for z in (ZB, ZF):
    tube(B, 'paint', GOLD, [shell(u, z, .002) for u in np.linspace(-1, 1, 17)], .007, 6)

# 뱃머리: 귀신 얼굴
F = lambda x, y: (x, y, .885)
ball(B, 'paint', RED, F(0, .02), (.066, .046, .016), 9, 18)
for s in (-1, 1):
    ball(B, 'paint', '#f6efd8', F(s * .027, .034), (.015, .013, .022), 7, 10)
    ball(B, 'paint', '#15191a', (s * .027, .034, .905), (.006, .006, .006), 5, 8)
    tube(B, 'paint', GOLD, curve([F(s * .035, .055), (s * .06, .068, .89), (s * .062, .09, .892)], 4), .007, 6, tip=True)
    tube(B, 'paint', '#f6efd8', [(s * .026, .004, .898), (s * .028, -.016, .902)], .005, 5, tip=True)
    tube(B, 'paint', DARK, curve([(s * .012, .046, .902), (s * .03, .055, .902), (s * .048, .046, .896)], 4), .004, 5)
ball(B, 'paint', GOLD, (0, .018, .902), (.011, .009, .009), 6, 10)
block(B, 'paint', '#40120e', (.05, .008, .006), (0, .001, .899), bevel=.002)

# 용머리
def dragon(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = limb(p, (0, .125, .72), (0, .160, .86), .050, .046)
    d = smin(d, limb(p, (0, .160, .86), (0, .195, .96), .046, .048), .03)
    d = smin(d, ellipsoid(p, (0, .204, .985), (.058, .046, .070)), .03)
    d = smin(d, ellipsoid(p, (0, .204, 1.085), (.042, .024, .078)), .03)
    d = smin(d, ellipsoid(q, (.021, .220, 1.143), (.017, .015, .018)), .014)
    d = smin(d, ellipsoid(q, (.036, .236, 1.018), (.019, .013, .034)), .014)
    d = smin(d, ellipsoid(q, (.050, .185, .985), (.020, .026, .034)), .02)
    jaw = ellipsoid(p, (0, .146, 1.060), (.034, .014, .078), .30)
    d = np.maximum(d, -ellipsoid(p, (0, .172, 1.115), (.09, .0155, .085), .12))
    return smin(d, jaw, .012)
def dragon_color(p, n):
    c = mix(rgb(GREEN), rgb('#1c5a4c'), smooth(p[:, 1], .19, .235))
    c = mix(c, rgb(GOLD), smooth(-p[:, 1], -.150, -.128) * .9)
    row = np.sin((p[:, 2] - p[:, 1] * .5) * 260) * np.sin(np.arctan2(p[:, 0], p[:, 1] - .18) * 9)
    c = c * (1 - .20 * np.clip(row, 0, 1) * smooth(-p[:, 2], -.98, -.92))[:, None]
    red = np.exp(-(ellipsoid(p, (0, .172, 1.115), (.09, .0155, .085), .12) / .004) ** 2) * (p[:, 2] < 1.15)
    return mix(c, rgb(RED), np.clip(red, 0, 1))
sculpt(B, 'paint', dragon, (-.09, .06, .70), (.09, .27, 1.18), .0034, dragon_color, 5200)
for s in (-1, 1):
    ball(B, 'eye', '#ffd257', (s * .047, .222, 1.030), (.011, .011, .014), 7, 10)
    ball(B, 'paint', '#10181a', (s * .0555, .222, 1.036), (.004, .007, .006), 5, 8)
    tube(B, 'paint', GOLD, curve([(s * .026, .238, .985), (s * .042, .262, .945), (s * .062, .272, .90)], 5), lambda u: .0085 * (1 - u) ** .6 + .0015, 7)
    tube(B, 'paint', GOLD, curve([(s * .040, .258, .95), (s * .058, .262, .955), (s * .068, .272, .945)], 4), lambda u: .0055 * (1 - u) ** .6 + .001, 6)
    tube(B, 'paint', GOLD, curve([(s * .03, .205, 1.14), (s * .068, .198, 1.16), (s * .098, .218, 1.12), (s * .118, .205, 1.07)], 6), lambda u: .0045 * (1 - u) ** .7 + .001, 6)
    for i in range(4):                                                                  # 갈기
        a = .35 + i * .55
        x, y = math.sin(a), math.cos(a)
        tube(B, 'paint', (RED, GOLD)[i % 2], curve([(s * x * .045, .197 + y * .040, .965), (s * x * .075, .197 + y * .052, .925), (s * x * .085, .200 + y * .060, .875 - .01 * i)], 5),
             lambda u: .013 * math.sin(math.pi * min(1, .3 + .7 * u)) ** .8 + .001, 6, flat=.5)
    for z, w in ((1.14, .020), (1.115, .027), (1.085, .031)):
        tube(B, 'paint', '#f8f2df', [(s * w, .192, z), (s * w, .174, z + .002)], .0045, 5, tip=True)
        tube(B, 'paint', '#f8f2df', [(s * .025, .150 - (z - 1.085) * .25, z - .012), (s * .026, .165 - (z - 1.085) * .25, z - .010)], .004, 5, tip=True)
tube(B, 'paint', '#d9584a', curve([(0, .160, 1.03), (0, .160, 1.10), (0, .152, 1.16)], 5), lambda u: .014 * (1 - u * .8), 7, flat=1)

# 꼬리와 뒤쪽 깃발
tube(B, 'paint', GREEN, curve([(0, .12, -.80), (0, .15, -.90), (0, .215, -.97), (0, .245, -1.05)], 7), lambda u: .036 * (1 - u) ** .7 + .003, 9)
for i in range(4):
    tube(B, 'paint', (RED, GOLD)[i % 2], curve([(0, .15 + .03 * i, -.90 - .035 * i), (0, .185 + .027 * i, -.91 - .04 * i), (0, .20 + .02 * i, -.945 - .045 * i)], 4), lambda u: .012 * (1 - u) ** .6 + .001, 6, flat=.4)
block(B, 'wood', DARK, (.016, .19, .075), (0, -.01, -.885), bevel=.004, rot=(-.12, 0, 0))     # 키

# 돛대와 대나무 활대를 댄 돛. 돛은 말아 올릴 수 있게 따로 둔다
def rig(n, x, z, tall, wide):
    mast, sail, y0 = 'mast' + n, 'sail' + n, .222
    tube(mast, 'wood', WOOD, [(x, y0, z), (x, y0 + tall, z)], lambda u: .0145 - .005 * u, 9)
    ball(mast, 'paint', GOLD, (x, y0 + tall + .008, z), .014, 6, 10)
    lathe(mast, 'iron', IRON, [(.019, .01), (.019, .03)], (x, y0, z), n=10)
    for i, c in enumerate((RED, GOLD)):                                                  # 꼭대기 깃발
        L = .20 - .05 * i
        v = [(x + s * .0015 + .014 * math.sin(t * 5), y0 + tall - .02 - .035 * i - h * .032 * (1 - t * .8), z - t * L)
             for s in (-1, 1) for t in np.linspace(0, 1, 7) for h in (0, 1)]
        f = [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(6)] + [(14 + j * 2, 14 + j * 2 + 2, 14 + j * 2 + 3, 14 + j * 2 + 1) for j in range(6)]
        hard(mast, 'cloth', c, v, f, sharp=180)
    lo, hi, rows, cols = y0 + .10, y0 + tall * .93, 9, 10
    puff = lambda a, b: z + .026 + .060 * math.cos(a * math.pi / 2) * math.sin(math.pi * min(1, .12 + .85 * b)) 
    edge = lambda b: wide * (.96 + .08 * math.sin(b * math.pi))
    pt = lambda a, b, d=0: (x + a * edge(b) + .02, lo + (hi - lo) * b + .035 * a * b, puff(a, b) + d)
    v = [pt(-1 + 2 * i / cols, j / rows, d) for d in (0, .004) for j in range(rows + 1) for i in range(cols + 1)]
    q, half = cols + 1, (cols + 1) * (rows + 1)
    f = [(j * q + i, j * q + q + i, j * q + q + i + 1, j * q + i + 1) for j in range(rows) for i in range(cols)]
    f += [tuple(half + e for e in g[::-1]) for g in f]
    o = hard(sail, 'cloth', SAIL, v, f, sharp=180)
    for j in range(rows + 1):
        tube(sail, 'wood', BATTEN, [pt(a, j / rows, .008) for a in np.linspace(-1.02, 1.02, 7)], .0075 if j in (0, rows) else .0048, 5)
rig('A', -.012, .44, .78, .235)
rig('B', .012, -.10, 1.02, .30)

# 장군: 붉은 술을 단 투구, 두정갑, 짚고 선 긴 칼
G, gx, gz, gy = 'admiral', 0, -.50, .236
P = lambda x, y, z: (gx + x, gy + y, gz + z)
lathe(G, 'cloth', '#26406e', [(.036, 0), (.034, .05), (.026, .085), (.029, .118), (.016, .134)], P(0, 0, 0), n=14)
lathe(G, 'cloth', RED, [(.038, .0), (.037, .012)], P(0, 0, 0), n=14)
lathe(G, 'paint', GOLD, [(.0275, .078), (.0275, .088)], P(0, 0, 0), n=14)
for a in range(10):
    for h in (.03, .055, .104):
        t = a / 10 * math.tau + h * 9
        r = float(np.interp(h, (0, .05, .085, .118), (.036, .034, .026, .029)))
        ball(G, 'paint', GOLD, P(r * math.sin(t), h, r * math.cos(t)), .0028, 4, 6)
ball(G, 'cloth', '#e6b48c', P(0, .150, .002), (.0195, .021, .0195), 9, 12)
tube(G, 'cloth', '#1c1714', curve([P(-.006, .143, .020), P(0, .138, .022), P(.006, .143, .020)], 3), .0022, 5)
tube(G, 'cloth', '#1c1714', [P(0, .138, .019), P(0, .122, .021)], .006, 6, tip=True)
for s in (-1, 1):
    ball(G, 'cloth', '#15110f', P(s * .0075, .152, .0195), (.0022, .0028, .002), 4, 6)
lathe(G, 'iron', '#2c3638', [(.0265, .157), (.0225, .160), (.021, .172), (.013, .186), (.004, .193), (.003, .204)], P(0, 0, 0), n=14)
lathe(G, 'cloth', '#26406e', [(.0245, .128), (.0225, .158)], P(0, 0, -.004), n=14)
ball(G, 'cloth', RED, P(0, .210, 0), (.008, .011, .008), 6, 8)
for s in (-1, 1):
    tube(G, 'cloth', '#26406e', curve([P(s * .026, .118, 0), P(s * .043, .092, .012), P(s * .014, .076, .036)], 5), lambda u: .0125 - .004 * u, 7)
    ball(G, 'paint', GOLD, P(s * .029, .119, 0), (.013, .008, .013), 6, 9)
tube(G, 'cloth', RED, curve([P(-.022, .115, -.012), P(-.030, .06, -.036), P(-.034, .008, -.044)], 4), .012, 6, flat=2.0)
tube(G, 'cloth', RED, curve([P(.022, .115, -.012), P(.030, .06, -.036), P(.034, .008, -.044)], 4), .012, 6, flat=2.0)
tube(G, 'iron', '#cfd8d8', [P(0, .066, .040), P(0, .001, .040)], .0042, 6)
tube(G, 'paint', '#40211a', [P(0, .092, .040), P(0, .070, .040)], .0048, 6)
lathe(G, 'paint', GOLD, [(.010, .067), (.010, .071)], P(0, 0, .040), n=10)

# 노: 뱃전을 축으로 +x쪽으로 뻗은 한 자루
tube('oar', 'wood', PALE, [(-.03, .012, 0), (.17, -.075, 0)], .0062, 6)
slab('oar', 'wood', PALE, [(.14, -.055), (.26, -.108), (.255, -.122), (.135, -.070)], -.017, .017, 'z', bevel=.003)
export('turtleship.glb', reach=.12, compress=True)

# ======== 적선: 낮고 긴 몸통에 상자 모양 다락과 네모돛
begin({'foe': (0, 0, 0)}, {'wood': (.8, 0, 0), 'paint': (.6, .05, 0), 'glass': (.3, 0, 0), 'cloth': (.85, 0, 0), 'iron': (.45, .4, 0)})
E = 'foe'
hull(E, [(-.92, .20, .10), (-.7, .27, .04), (-.2, .31, 0), (.35, .28, 0), (.72, .17, .05), (.98, .05, .13), (1.12, .012, .17)],
     [(-.09, .5), (-.03, .8), (.02, .93), (.08, 1)], ['#2b211d', '#4b382d', '#5a4435'], '#8f745a')
tube(E, 'wood', '#2b211d', curve([(0, .02, 1.02), (0, .10, 1.13), (0, .22, 1.22)], 5), .017, 7)
slab(E, 'wood', '#6e5643', [(-.30, -.74), (.30, -.74), (.33, -.1), (.30, .40), (-.30, .40), (-.33, -.1)], .08, .21, 'y', bevel=.004)
slab(E, 'wood', '#2b211d', [(-.315, -.76), (.315, -.76), (.345, -.1), (.315, .42), (-.315, .42), (-.345, -.1)], .205, .222, 'y', bevel=.003)
for z in np.arange(-.64, .34, .12):
    w = float(np.interp(z, (-.74, -.1, .4), (.30, .33, .30)))
    for s in (-1, 1):
        block(E, 'glass', '#1a1210', (.008, .035, .035), (s * w, .15, z), bevel=0)
        block(E, 'wood', '#2b211d', (.012, .125, .010), (s * (w + .001), .145, z + .06), bevel=0)
for x in (-.18, 0, .18):
    block(E, 'glass', '#1a1210', (.06, .035, .008), (x, .15, .402), bevel=0)
block(E, 'wood', '#7a6049', (.30, .15, .30), (0, .295, -.46), bevel=.006)
slab(E, 'paint', '#33383c', [(-.19, .37), (.19, .37), (0, .47)], -.68, -.24, 'z', bevel=.004)
for s in (-1, 1):
    for z in (-.55, -.37):
        block(E, 'glass', '#1a1210', (.008, .06, .07), (s * .151, .30, z), bevel=0)
    for z in np.arange(-.7, .36, .21):                                                   # 뱃전에 세운 방패
        block(E, 'paint', ('#5a2230', '#3a3f49')[int(round((z + .7) / .21)) % 2], (.012, .07, .15), (s * float(np.interp(z, (-.74, -.1, .4), (.31, .34, .31))), .255, z), bevel=.004)
tube(E, 'wood', '#4b382d', [(0, .2, .08), (0, 1.22, .08)], lambda u: .019 - .006 * u, 8)
rows, cols = 8, 8
pt = lambda a, b, d=0: (a * .36, .36 + .76 * b, .10 + .09 * math.cos(a * 1.4) * math.sin(math.pi * (.1 + .85 * b)) + d)
for c in range(cols):                                                                  # 세로 줄무늬 돛
    v = [pt(-1 + 2 * (c + i) / cols, j / rows, d) for d in (0, .005) for j in range(rows + 1) for i in (0, 1)]
    n = (rows + 1) * 2
    f = [(j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1) for j in range(rows)]
    f += [tuple(n + e for e in g[::-1]) for g in f]
    hard(E, 'cloth', '#d8cfc0' if c % 2 else '#54303a', v, f, sharp=180)
for b in (0, 1):
    tube(E, 'wood', '#2b211d', [pt(a, b, .006) for a in np.linspace(-1.08, 1.08, 5)], .012, 6)
for s in (-1, 1):
    tube(E, 'wood', '#c7b592', [(s * .02, 1.19, .08), (s * .29, .22, -.05)], .003, 4)
    tube(E, 'cloth', '#54303a', [(s * .22, .22, -.70), (s * .22, .56, -.70)], .006, 5)
    slab(E, 'cloth', '#d8cfc0' if s > 0 else '#54303a', [(s * .22, .54), (s * .22 - s * .10, .54), (s * .22 - s * .10, .34), (s * .22, .34)], -.703, -.698, 'z', bevel=0)
export('raider.glb', reach=.15, compress=True)
