"""바닥: 대법원 앞길의 연석·차선, 판석 산책로, 청사 앞마당, 잔디 둔덕, 풀·들꽃·낙엽·잔돌, 해변 소품.

실행: Blender --background --python scripts/blender/ground.py -- ground (ground-extras, ground-warm도 차례로)
다음: npx @gltf-transform/cli@4.2.1 meshopt --level medium --quantize-position 16 assets/models/ground.glb assets/models/ground.glb
      ground-extras.glb와 ground-warm.glb(4~10월에만 받는다)는 --level high로 줄인다.
      (export의 compress와 level high는 좌표를 1/64로 반올림해 차선·판석·바탕의 높이가 같아지고 화면이 깨진다)
길의 곡선·건물 자리·빈 잔디(mask)·모래 높이는 화면에서 뽑은 ground-layout.json에 있다. index.html에서 길이나
건물·공원 배치를 바꾸면 이 파일도 다시 뽑아야 한다. 좌표는 지도와 같고, 둔덕(mound-*)만 건물 그룹 좌표다.
"""
import base64
import json
import math
import os
import random
import sys
import zlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
from figure import JOINTS, Batch, ball, begin, block, export, hard, lathe, objects, rgb, slab, tube
from texture import noise

L = json.load(open(os.path.join(HERE, 'ground-layout.json')))
MASK = np.frombuffer(zlib.decompress(base64.b64decode(L['mask'])), 'u1').reshape(550, 550)   # 1 빈 잔디, 2 물체
cell = lambda x, z: MASK[min(549, max(0, int((z + 27.5) * 10))), min(549, max(0, int((x + 27.5) * 10)))]
begin({n: (0, 0, 0) for n in ('paving', 'road', 'mound-prosecution', 'mound-supreme', 'meadow', 'flowers', 'fallen', 'pebble', 'beach', 'summer')},
      {'stone': (.9, 0, 0), 'bed': (.94, 0, 0), 'leaf': (.95, 0, 0), 'solid': (.8, 0, 0)})
R = random.Random(33)
tone = lambda c, a=.05: (rgb(c) if isinstance(c, str) else c) * (1 + R.uniform(-a, a))
stone = Batch()


class Line:
    """길의 가운데 선과 반너비."""

    def __init__(self, points, half):
        self.p, self.half = np.array(points, float), half
        self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))]
        self.long = self.s[-1]

    def at(self, s):
        return np.array([np.interp(s, self.s, self.p[:, k]) for k in (0, 1)])

    def side(self, s):
        d = self.at(min(s + .06, self.long)) - self.at(max(s - .06, 0))
        return np.array((-d[1], d[0])) / np.linalg.norm(d)

    def holds(self, q, margin=0):
        a, b = self.p[:-1], self.p[1:]
        d = b - a
        t = np.clip(((q - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
        return np.linalg.norm(a + d * t[:, None] - q, axis=1).min() < self.half - margin


class Disc:
    def __init__(self, at, r):
        self.c, self.r = np.array(at, float), r

    def holds(self, q, margin=0):
        return np.linalg.norm(q - self.c) < self.r - margin


def quad(points, y, color):
    stone.add([(p[0], y, p[1]) for p in points], [(0, 1, 2, 3)], color, up=True)


# ==== 대법원 앞길: 둥근 모퉁이의 바깥 선. 중계차 바퀴가 연석을 밟지 않는 너비다(index.html의 vanRoad)
def rounded(corners):
    out = []
    c = [np.array(q[:2], float) for q in corners]
    for i, (_, _, r) in enumerate(corners):
        u, v = c[i - 1] - c[i], c[(i + 1) % len(c)] - c[i]
        a, b = c[i] + u / np.linalg.norm(u) * min(r, np.linalg.norm(u) / 2), c[i] + v / np.linalg.norm(v) * min(r, np.linalg.norm(v) / 2)
        out += [(1 - t) ** 2 * a + 2 * t * (1 - t) * c[i] + t * t * b for t in np.linspace(0, 1, 9 if r > .4 else 4)]
    return np.array(out)


# 양 끝에서 바다 다리 어귀까지 이어지는 길(src/bridge-plan.js의 coastRoads). 옆으로 half만큼 비킨 선
def aside(line, half):
    p = np.array(line); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    return [(x, z, .02) for x, z in p + np.stack([-d[:, 1], d[:, 0]], 1) * half]


WEST, EAST = json.load(open(os.path.join(HERE, 'coast-roads.json')))
HALF = .86
clip = lambda line, x0: [q for q in line if abs(q[0]) > x0]
TREES_OFF = lambda x, z, room=.55: all(np.linalg.norm(np.array(c) - (x, z), axis=1).min() > HALF + room for c in (WEST, EAST))
L['trees'] = [t for t in L['trees'] if TREES_OFF(t[0], t[1])]
ROAD = rounded([*clip(aside(WEST, HALF), 7.1)[::-1], (-6.6, 8.535, .3), (-4.9, 8.535, .15), (-4.6, 8.74, .15), (8.7, 8.74, .15), (8.95, 8.535, .15), (10.2, 8.535, .3), *clip(aside(EAST, -HALF), 10.8),
                *clip(aside(EAST, HALF), 10.8)[::-1], (10.2, 10.665, .3), (8.95, 10.665, .15), (8.7, 10.46, .15), (7.0, 10.46, .1), (6.76, 10.895, .15), (4.02, 10.895, .15),
                (3.78, 10.46, .1), (-4.6, 10.46, .15), (-4.9, 10.665, .15), (-6.6, 10.665, .3), *clip(aside(WEST, -HALF), 7.1)])


def within(poly, q):
    a, b = poly, np.roll(poly, -1, 0)
    cross = (a[:, 1] > q[1]) != (b[:, 1] > q[1])
    with np.errstate(divide='ignore', invalid='ignore'):
        x = (b[:, 0] - a[:, 0]) * (q[1] - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
    return bool((cross & (q[0] < x)).sum() % 2)


def edge_gap(poly, q):
    a, d = poly, np.roll(poly, -1, 0) - poly
    t = np.clip(((q - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
    return np.linalg.norm(a + d * t[:, None] - q, axis=1).min()


on_road = lambda q, grow=0: within(ROAD, q) or edge_gap(ROAD, q) < grow
beds = [Disc(c, .80) for c in ((2.9, 6.3), (-3.15, 6.3), (3.6, -4.6), (-3.3, -4.75), (-2.3, 14.2), (-2.3, 18.2), (5.0, 18.2))]
trunks = [Disc(t[:2], .16 * t[2]) for t in L['trees']]
paths = [Line(r['pts'], r['half']) for r in L['routes']]
coast, link = Line(L['coastal'], .64), Line(L['link'], .54)
pads = [Disc(coast.p[0], .85), Disc(coast.p[-1], .85), Disc(link.p[-1], .78)]
walks = [*paths, coast, link, *pads]

# ==== 청사 앞마당: 건물 좌표의 윤곽, 판석 크기와 색
SPOT = {b['id']: b for b in L['buildings']}


def world(b, x, z):
    k, s = math.cos(b['a']), math.sin(b['a'])
    return np.array((b['x'] + x * k + z * s, b['z'] - x * s + z * k))


def rect(x0, x1, z0, z1):
    return rounded([(x0, z0, .12), (x1, z0, .12), (x1, z1, .22), (x0, z1, .22)])


drive = np.array([(3.05, -2.35), (3.65, -2.2), (3.75, 1.15), *[(2.75 * math.cos(t), 1.15 + 1.62 * math.sin(t)) for t in np.linspace(.0, math.pi, 25)], (-3.75, 1.15), (-3.65, -2.2), (-3.05, -2.35)])
gate = lambda w, z0, z1, x=0: [(x + w, z0), (x + w, z1), (x - w, z1), (x - w, z0)]
YARDS = {   # 윤곽, 안쪽(건물에 가려 만들지 않는 자리), 판석 크기, 색, 경계석 색
    'bluehouse': (np.array([(-4.0, -2.2), (4.0, -2.2), (4.0, 2.08), *gate(1.12, 2.08, 3.38), (-4.0, 2.08)]), (3.5, -1.9, 1.5), .37, ('#d8d2c3', '#cdc6b6', '#e0dbce'), '#bfb8a8'),
    'whitehouse': (drive, (2.5, -1.9, .9), .33, ('#d2cabb', '#c7beae', '#dad4c7'), '#a8745f'),
    'nkcabinet': (rect(-3.05, 3.05, -1.75, 2.55), (2.35, -1.0, 1.1), .46, ('#b4b4ae', '#a7a8a3', '#bfbeb7'), '#8d8f8c'),
    'constitutional': (rect(-3.62, 3.62, -2.15, 2.86), (3.2, -1.8, 2.4), .34, ('#c6c3ba', '#bab7ae', '#d0cdc5'), '#a4a198'),
    'police': (rect(-3.66, 3.66, -1.85, 2.98), (3.2, -1.8, 2.3), .38, ('#b9b6ac', '#adaaa1', '#c4c1b8'), '#969389'),
    'prosecution': (rect(-3.66, 3.66, -1.85, 3.10), (3.2, -1.8, 2.4), .38, ('#c6baa6', '#bbae99', '#d1c7b5'), '#a1937e'),
    'supreme': (np.array([(-3.85, -2.1), (3.85, -2.1), (3.85, 2.98), *gate(1.35, 2.98, 3.22), (-3.85, 2.98)]), (3.5, -2.0, 2.6), .34, ('#c8c1b1', '#bcb4a3', '#d3cdbf'), '#a59c8a'),
    'assembly': (rect(-3.62, 3.62, -1.75, 4.46), (3.2, -1.5, 1.5), .40, ('#cfc8b7', '#c3bba9', '#d9d3c5'), '#aaa18e'),
}
yard_shapes = {}
for name, (outline, _, _, _, _) in YARDS.items():
    yard_shapes[name] = np.array([world(SPOT[name], *q) for q in outline])
in_yard = lambda q, grow=0: any(within(s, q) or grow and edge_gap(s, q) < grow for s in yard_shapes.values())
BASES = {'bluehouse': (3.6, -2.0, 1.6), 'constitutional': (3.28, -1.89, 2.47), 'police': (3.25, -1.9, 2.4), 'prosecution': (3.25, -1.9, 2.5), 'supreme': (3.58, -2.15, 2.75), 'assembly': (3.3, -1.6, 1.6)}


def in_base(q):
    for name, (w, z0, z1) in BASES.items():
        b = SPOT[name]
        dx, dz = q[0] - b['x'], q[1] - b['z']
        x, z = dx * math.cos(b['a']) - dz * math.sin(b['a']), dx * math.sin(b['a']) + dz * math.cos(b['a'])
        if abs(x) < w and z0 < z < z1:
            return True
    return False


riverside = lambda q: -3.55 < q[1] < 4.35 and cell(*q) == 2                  # 강가 산책로와 다리 위
blocked = lambda q: any(d.holds(q) for d in beds) or any(d.holds(q) for d in trunks)


def kerb(poly, y, width, color, skip, closed=True, step=.30, height=.06, inside=0):
    """윤곽을 따라 놓는 경계석. skip(가운데)이 참이면 비우고, 숫자면 그 높이로 낮춘다."""
    ring = Line(np.vstack([poly, poly[:1]]) if closed else poly, 0)
    n = max(1, round(ring.long / step))
    for i in range(n):
        s0, s1 = i / n * ring.long, (i + 1) / n * ring.long
        a, b = ring.at(s0 + .004), ring.at(s1 - .004)
        m, long = (a + b) / 2, np.linalg.norm(b - a)
        if long < .03:
            continue
        side = np.array((-(b - a)[1], (b - a)[0])) / long
        m = m + side * inside
        no = skip(m)
        if isinstance(no, (bool, np.bool_)) and no:
            continue
        top = float(no) or y
        stone.box(tone(color, .045), (long, height, width), (m[0], top - height / 2, m[1]), turn=-math.atan2((b - a)[1], (b - a)[0]), skip=(2,))


for name, (outline, (hw, hz0, hz1), size, colors, rim) in YARDS.items():
    b, shape = SPOT[name], yard_shapes[name]
    lo, hi = outline.min(0), outline.max(0)
    nx, nz = max(1, round((hi[0] - lo[0]) / (size * 1.35))), max(1, round((hi[1] - lo[1]) / size))
    dx, dz = (hi[0] - lo[0]) / nx, (hi[1] - lo[1]) / nz
    for j in range(nz):
        for i in range(-1, nx):
            x0, z0 = lo[0] + (i + (.5 if j % 2 else 0)) * dx, lo[1] + j * dz
            x0, x1, z1 = max(x0, lo[0]), min(x0 + dx, hi[0]), z0 + dz
            if x1 - x0 < .05 or abs((x0 + x1) / 2) < hw - .3 and hz0 + .3 < (z0 + z1) / 2 < hz1 - .3:
                continue
            c = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
            inside = [within(outline, np.array(q) * .9999) for q in c]
            if not any(inside):
                continue
            mid = world(b, (x0 + x1) / 2, (z0 + z1) / 2)
            if riverside(mid) or blocked(mid) or on_road(mid, .02):
                continue
            if not all(inside):                                              # 굽은 둘레에 걸친 판석은 안쪽으로 당긴다
                center = np.array((0, (lo[1] + hi[1]) / 2 - .4))
                fixed = []
                for q, ok in zip(c, inside):
                    q = np.array(q, float)
                    for _ in range(0 if ok else 40):
                        if within(outline, q):
                            break
                        q += (center - q) * .02
                    fixed.append(q)
                c = fixed
            m = np.mean(c, 0)
            c = [m + (np.array(q) - m) * (1 - .012 / max(.05, np.linalg.norm(np.array(q) - m))) for q in c]
            quad([world(b, *q) for q in c], .0475, tone(colors[(i * 5 + j * 3) % 3], .035))
    ring = [(q[0], .036, q[1]) for q in shape]
    m = shape.mean(0) if name != 'whitehouse' else world(b, 0, -.4)
    stone.add([(m[0], .036, m[1]), *ring], [(0, k + 1, (k + 1) % len(ring) + 1) for k in range(len(ring))], rgb(rim) * .82, up=True)
    kerb(shape, .062, .075, rim, lambda q: riverside(q) or blocked(q) or on_road(q, .05) or in_base(q) or any(w.holds(q, -.02) for w in walks) or False)

# ==== 판석 산책로
CITY = ('#cbbfa8', '#c0b39b', '#d5cab6')
SEA = ('#c9c2b1', '#bdb6a5', '#d3cdbf')


def off_way(c):
    """국회 앞에서 새 길을 건너는 자리: 판석을 차도 가장자리에서 자른다. 온통 차도 안이면 놓지 않는다"""
    if c[0][0] > -5 or not any(on_road(p) for p in c):
        return c
    if all(on_road(p) for p in c):
        return None
    a, d = ROAD, np.roll(ROAD, -1, 0) - ROAD
    def pull(q):
        t = np.clip(((q - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
        near = a + d * t[:, None]
        return near[np.linalg.norm(near - q, axis=1).argmin()]
    return [pull(p) if on_road(p) else p for p in c]


def pave(line, y, colors, border, earlier, lanes, band=None, row=.27):
    n = max(2, round(line.long / row))
    h = line.half - .07
    for r in range(n):
        s0, s1 = r / n * line.long + .006, (r + 1) / n * line.long - .006
        cuts = np.linspace(-h, h, lanes + 1)
        if r % 2:
            cuts = np.r_[-h, (cuts[:-1] + cuts[1:]) / 2, h]
        for q, (u, v) in enumerate(zip(cuts, cuts[1:])):
            c = [line.at(s0) + line.side(s0) * (u + .006), line.at(s0) + line.side(s0) * (v - .006), line.at(s1) + line.side(s1) * (v - .006), line.at(s1) + line.side(s1) * (u + .006)]
            if any(all(e.holds(p, .05) for p in c) for e in earlier) or all(in_yard(p) for p in c):   # 앞마당 안은 앞마당 판석이 잇는다
                continue
            c = off_way(c)
            if c is None:
                continue
            stripe = band and r % band == 0
            quad(c, y, tone('#a08d78' if stripe else colors[(r * 2 + q) % 3]))
        a, b_, sa, sb = line.at(s0 - .006), line.at(s1 + .006), line.side(s0), line.side(s1)
        base = [a - sa * line.half, a + sa * line.half, b_ + sb * line.half, b_ - sb * line.half]
        if not any(all(e.holds(p) for p in base) for e in earlier) and not all(in_yard(p) for p in base):
            base = off_way(base)
            if base is not None:
                quad(base, y - .010, rgb('#978d7a'))
    others = [w for w in walks if w is not line]
    for sign in (-1, 1):
        edge = np.array([line.at(s) + line.side(s) * sign * (line.half - .033) for s in np.linspace(0, line.long, n * 2)])
        kerb(edge, y + .009, .066, border, lambda q: on_road(q, .17) or in_yard(q) or riverside(q) or any(w.holds(q, .01) for w in others) or False, closed=False, step=.27, height=.055)


done = []                                                                    # 뒤에 놓는 길일수록 낮아, 만나는 자리에서는 앞의 길 밑으로 들어간다
for k, line in enumerate(paths):
    pave(line, .060 - .002 * k, CITY, '#b3aa97', done, 3, band=9)
    done.append(line)
pave(coast, .056, SEA, '#a5a295', pads[:2], 4, band=12)
pave(link, .0455, SEA, '#a5a295', [coast, paths[3], paths[0]], 3, band=12)
for disc, y in ((pads[0], .060), (pads[1], .060)):                            # 산책로 양 끝의 둥근 쉼터
    for r0, r1 in zip(np.linspace(0, .76, 5), np.linspace(0, .76, 5)[1:]):
        n = max(6, round(math.tau * r1 / .27))
        for i in range(n):
            a0, a1 = (i + .03) / n * math.tau, (i + .97) / n * math.tau
            quad([disc.c + r * np.array((math.cos(a), math.sin(a))) for r, a in ((r0 + .006, a0), (r1 - .006, a0), (r1 - .006, a1), (r0 + .006, a1))], y, tone(SEA[(i + round(r1 * 9)) % 3]))
    circle = np.array([disc.c + .815 * np.array((math.cos(t), math.sin(t))) for t in np.arange(40) / 40 * math.tau])
    stone.add([(p[0], y - .012, p[1]) for p in circle], [tuple(range(40))], '#978d7a', up=True)
    kerb(circle, y + .009, .07, '#a5a295', lambda q: coast.holds(q, .01) or False)

# ==== 찻길: 연석, 측구, 배수구, 맨홀, 차선, 점자블록, 보도블록 띠
bed = Batch()
top = .0375
bed.add([(p[0], top, p[1]) for p in ROAD], [tuple(range(len(ROAD)))], '#ffffff', up=True)
bed.emit('road', 'bed')
CROSS, WALK = 7.45, -6.95                                                     # 횡단보도 두 곳
boulevard = lambda q, grow=0: -1.15 - grow < q[0] < .55 + grow and q[1] < 9.2


def road_kerb(q):
    if q[0] < WEST[-1][0] + .05 or q[0] > EAST[-1][0] - .05:                      # 다리 어귀와 맞닿는 끝
        return True
    if abs(q[0] - WALK) < .56:
        return .046
    if boulevard(q, .03) or in_base(q) or any(w.holds(q, .04) for w in (*paths[:2], paths[3], link) if abs(q[0] - CROSS) > .7 and q[0] > -5):
        return True
    return .046 if abs(q[0] - CROSS) < .56 and abs(q[1] - 9.6) < 1 else False


area = np.sum(ROAD[:, 0] * np.roll(ROAD[:, 1], -1) - np.roll(ROAD[:, 0], -1) * ROAD[:, 1])
out = -1 if area > 0 else 1
kerb(ROAD, .088, .078, '#c9c5ba', road_kerb, height=.10, inside=out * .036, step=.33)
ring = Line(np.vstack([ROAD, ROAD[:1]]), 0)
n = round(ring.long / .33)
for i in range(n):                                                            # 측구와 보도블록 띠
    s0, s1 = i / n * ring.long, (i + 1) / n * ring.long
    a, b_, u, v = ring.at(s0 + .003), ring.at(s1 - .003), ring.side(s0) * out, ring.side(s1) * out
    m, w = (a + b_) / 2, (u + v) / 2
    if not boulevard(m, .02) and not in_base(m):
        quad([a - u * .004, b_ - v * .004, b_ - v * .085, a - u * .085], .0392, tone('#8f8d86', .03))
        if i % 9 == 4 and abs(m[0] - CROSS) > .8:                             # 빗물받이
            quad([a - u * .010, b_ - v * .010, b_ - v * .080, a - u * .080], .0404, rgb('#3c3f40'))
            for k in np.linspace(.1, .9, 7):
                p = a + (b_ - a) * k
                quad([p - u * .012 - (b_ - a) * .02, p - u * .012 + (b_ - a) * .02, p - u * .078 + (b_ - a) * .02, p - u * .078 - (b_ - a) * .02], .0412, rgb('#8a8d8c'))
    for k in range(2):
        c = [a + u * (.080 + .125 * k), b_ + v * (.080 + .125 * k), b_ + v * (.200 + .125 * k), a + u * (.200 + .125 * k)]
        far = np.mean(c, 0)
        if boulevard(far, .55) or in_yard(far) or in_base(far) or blocked(far) or any(q.holds(far, .02) for q in walks) or cell(*far) == 2 and abs(far[0] - CROSS) > .9:
            continue
        tactile = abs(m[0] - CROSS) < .5
        quad(c, .046, tone('#d9b24a' if tactile and k == 0 else ('#c4a08c', '#b9b1a1', '#c9c1b1')[(i + k) % 3]))
line = lambda w, d, x, z, c='#f0ecdd', y=.0412: quad([(x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2)], y, tone(c, .03))
for x in np.arange(-5.12, 8.9, 1.05):
    if abs(x - CROSS) > .95 and abs(x + .3) > .75:
        line(.57, .034, x, 9.6, '#e5bb55')
for c in (WEST, EAST):                                                       # 새 길의 노란 가운데 선과 흰 가장자리 선
    way = Line(c, HALF)
    for s in np.arange(1.9 if c is WEST else 2.2, way.long - .05, .3):
        e = min(s + .3, way.long)
        a, b_, u, v = way.at(s), way.at(e), way.side(s), way.side(e)
        if abs(a[0] - WALK) < 1.1: continue
        for m in (-.022, .022): quad([a + u * (m - .008), b_ + v * (m - .008), b_ + v * (m + .008), a + u * (m + .008)], .0412, rgb('#e5bb55'))
        for m in (-.76, .76): quad([a + u * (m - .011), b_ + v * (m - .011), b_ + v * (m + .011), a + u * (m + .011)], .0412, rgb('#efece0'))
for i in range(9):
    line(.074, 1.42, CROSS - .52 + i * .13, 9.6)
    line(.074, 1.42, WALK - .52 + i * .13, 9.8)
for x, z0, z1 in ((CROSS - .74, 9.64, 10.36), (CROSS + .74, 8.84, 9.56)):
    line(.055, z1 - z0, x, (z0 + z1) / 2)
line(2.44, .035, 5.39, 10.78)                                                 # 중계차 자리
for x in (4.19, 6.59):
    line(.035, .36, x, 10.60)
for x, z, s in ((3.0, 9.17, -1), (-3.2, 10.03, 1)):                           # 진행 방향 화살표
    line(.42, .036, x - s * .06, z)
    stone.add([(x + s * .32, .0412, z), (x + s * .13, .0412, z - .085), (x + s * .13, .0412, z + .085)], [(0, 1, 2)], '#f0ecdd', up=True)
for x, z in ((-2.1, 9.28), (5.0, 9.95), (9.35, 9.35)):                        # 맨홀
    for r, c, y in ((.115, '#54585a', .0400), (.090, '#777b7b', .0408)):
        stone.add([(x + r * math.cos(t), y, z + r * math.sin(t)) for t in np.arange(18) / 18 * math.tau], [tuple(range(18))], c, up=True)
    for k in (-1, 0, 1):
        line(.11, .010, x, z + k * .035, '#4c5052', .0416)
stone.emit('paving', 'stone')

# ==== 조형물 둔덕
def mound(joint, cx, cz, rx, rz, foot, crown, flat, posts, seed):
    rows, n = 9, 44
    v, f = [], []
    for j in range(rows):
        k = j / (rows - 1)
        for i in range(n):
            a = i / n * math.tau
            x, z = cx + rx * k * math.cos(a), cz + rz * k * math.sin(a)
            y = crown - (crown - foot) * max(0, (k - flat) / (1 - flat)) ** 1.6
            v.append((x, y, z))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(rows - 1) for i in range(n)]
    grass = Batch()
    p = np.array(v)
    shade = noise(p + seed, .22, 5, 2)
    for q in f:
        t = float(np.mean(shade[list(q)]))
        grass.add(p[list(q)], [(0, 1, 2, 3)], rgb('#7f9b66') * (1 + .16 * t), up=True)
    r = random.Random(seed)
    for _ in range(170):                                                     # 짧은 풀
        a, k = r.uniform(0, math.tau), r.uniform(.72, .97)
        x, z = cx + rx * k * math.cos(a), cz + rz * k * math.sin(a)
        y = crown - (crown - foot) * max(0, (k - flat) / (1 - flat)) ** 1.6
        for _ in range(3):
            t, h = r.uniform(0, math.tau), r.uniform(.03, .06)
            d = np.array((math.cos(t), 0, math.sin(t))) * .008
            o = np.array((x + r.uniform(-.02, .02), y - .004, z + r.uniform(-.02, .02)))
            grass.add([o - d, o + d, o + (r.uniform(-.02, .02), h, r.uniform(-.02, .02))], [(0, 1, 2)], rgb('#84a266') * r.uniform(.8, 1.15), up=True)
    grass.emit(joint, 'leaf')
    rim, bloom = Batch(), Batch()
    long = math.pi * (3 * (rx + rz) - math.sqrt((3 * rx + rz) * (rx + 3 * rz)))
    m = round(long / .15)
    for i in range(m):                                                       # 자연석 둘레
        a = (i + r.uniform(-.1, .1)) / m * math.tau
        x, z = cx + (rx + .03) * math.cos(a), cz + (rz + .03) * math.sin(a)
        turn = -math.atan2(rz * math.cos(a), -rx * math.sin(a))
        h = foot + r.uniform(.030, .055)
        lowest = -.01 if posts else .15
        rim.box(rgb(r.choice(('#b3ad9f', '#a39d8f', '#c0bbad', '#979184'))) * r.uniform(.94, 1.05), (long / m * r.uniform(.86, .96), h - lowest, r.uniform(.075, .10)), (x, (h + lowest) / 2, z), turn=turn + r.uniform(-.06, .06), skip=(2,))
    rim.emit(joint, 'stone')
    for i in range(round(long / .10)):                                        # 낮은 꽃
        a = r.uniform(0, math.tau)
        k = r.uniform(.80, .92)
        x, z = cx + rx * k * math.cos(a), cz + rz * k * math.sin(a)
        if joint == 'mound-prosecution' and z > cz + .30 and abs(x - .78) < .85:
            continue                                                         # 글판 앞은 비운다
        y = crown - (crown - foot) * ((k - flat) / (1 - flat)) ** 1.6
        color = r.choice(('#efe7f2', '#d8a5cf', '#f0c851', '#f4f1e6'))
        for _ in range(5):
            o = np.array((x + r.uniform(-.05, .05), y + r.uniform(.035, .06), z + r.uniform(-.05, .05)))
            t, s = r.uniform(0, 2), r.uniform(.016, .024)
            bloom.add([o + (s * math.cos(t + q), .006 * (q % 2), s * math.sin(t + q)) for q in np.arange(6) / 6 * math.tau], [tuple(range(6))], rgb(color) * r.uniform(.9, 1.05), up=True)
        for _ in range(7):
            t = r.uniform(0, math.tau)
            o = np.array((x, y, z)) + np.array((math.cos(t), 0, math.sin(t))) * r.uniform(.0, .05)
            e = o + np.array((math.cos(t) * .045, r.uniform(.015, .04), math.sin(t) * .045))
            d = np.array((-math.sin(t), 0, math.cos(t))) * .013
            bloom.add([o, (o + e) / 2 + d, e, (o + e) / 2 - d], [(0, 1, 2, 3)], rgb('#5e8247') * r.uniform(.85, 1.15), up=True)
    bloom.emit(joint, 'solid')


mound('mound-prosecution', .76, 2.10, 1.34, .80, .165, .252, .60, True, 3)
mound('mound-supreme', 0, 1.91, .72, .53, .20, .297, .45, False, 4)

# ==== 잔디밭: 풀포기, 들꽃, 낙엽, 잔돌. 빈 잔디에만 놓는다
GROUND = -.02
shore_k = lambda a: 1 + .045 * math.sin(a * 3 + .5) + .025 * math.sin(a * 7 - .8)


def lawn(q, room=.10):
    x, z = q
    if -3.45 < z < 4.3 or z < -10.8 and abs(x) < 17:
        return False
    a = math.atan2(z / 25.5, x / 25.7)
    if math.hypot(x / 25.7, z / 25.5) > .965 * shore_k(a):
        return False
    if any(cell(x + dx, z + dz) == 2 for dx in (-room, 0, room) for dz in (-room, 0, room)):
        return False
    q = np.array(q)
    return not (on_road(q, .40) or in_yard(q, .08) or blocked(q) or any(w.holds(q, -.05) for w in walks))


def wild(x, z):
    return float(noise(np.array([[x, 0, z]]), 3.2, 51, 2)[0])


def spot():
    while True:
        x, z = R.uniform(-24.5, 24.5), R.uniform(-16, 24)
        if lawn((x, z)):
            return x, z


def blades(batch, x, z, count, tall, color, spread=.045):
    for _ in range(count):
        t, lean = R.uniform(0, math.tau), R.uniform(.1, .5)
        o = np.array((x + R.uniform(-spread, spread), GROUND, z + R.uniform(-spread, spread)))
        h = tall * R.uniform(.6, 1.1)
        d = np.array((math.cos(t), 0, math.sin(t))) * R.uniform(.004, .0075)
        e = o + np.array((-math.sin(t) * lean * h, h, math.cos(t) * lean * h))
        batch.add([o - d, o + d, e], [(0, 1, 2)], tone(color, .14), up=True)


tufts, flowers, fallen, pebbles = Batch(), Batch(), Batch(), Batch()
GREENS = ('#71895a', '#667f4f', '#7f9463', '#8d9a66')
count = 0
while count < 900:
    x, z = spot()
    if R.random() > .35 + .9 * max(0, wild(x, z) + .1):
        continue
    for _ in range(R.randint(1, 3)):
        blades(tufts, x + R.uniform(-.12, .12), z + R.uniform(-.12, .12), 9, R.uniform(.05, .10), R.choice(GREENS))
    count += 1
for q in walks[:8]:                                                          # 길섶의 풀
    for s in np.arange(.3, q.long, .55):
        for sign in (-1, 1):
            p = q.at(s) + q.side(s) * sign * (q.half + R.uniform(.04, .10))
            if R.random() < .6 and lawn(p, .06) or cell(*p) == 1 and R.random() < .3 and not (on_road(p, .4) or in_yard(p, .06) or any(w.holds(p, -.02) for w in walks)) and not -3.45 < p[1] < 4.3:
                blades(tufts, *p, 7, .06, R.choice(GREENS))
petals = {'daisy': ('#f7f4ea', '#eabf3d'), 'butter': ('#f2cd45', '#d79a2b'), 'clover': ('#c79ad0', '#a675b4'), 'poppy': ('#e07a5a', '#5b3a34')}
for _ in range(64):
    x0, z0 = spot()
    kind = R.choice(('daisy', 'daisy', 'butter', 'clover', 'poppy'))
    outer, heart = petals[kind]
    for _ in range(R.randint(7, 15)):
        x, z = x0 + R.gauss(0, .17), z0 + R.gauss(0, .17)
        if not lawn((x, z), .06):
            continue
        h, r, t = R.uniform(.05, .10), R.uniform(.017, .026), R.uniform(0, 2)
        c = np.array((x, GROUND + h, z))
        flowers.add([c + (r * math.cos(t + q) * (1 if k % 2 else .62), .004 * (k % 2), r * math.sin(t + q) * (1 if k % 2 else .62)) for k, q in enumerate(np.arange(10) / 10 * math.tau)], [tuple(range(10))], tone(outer), up=True)
        flowers.add([c + (r * .34 * math.cos(q), .007, r * .34 * math.sin(q)) for q in np.arange(5) / 5 * math.tau], [tuple(range(5))], tone(heart), up=True)
        flowers.add([(x - .004, GROUND, z), (x + .004, GROUND, z), c], [(0, 1, 2)], tone('#6f8f4e'), up=True)
        if R.random() < .4:
            blades(flowers, x, z, 3, .06, '#7f9d5e')
for x, z, k, kind in L['trees']:                                              # 넓은잎나무 아래 낙엽, 침엽수 아래 솔방울
    for _ in range(round((26 if kind == 'zelkova' else 7) * k)):
        t, r = R.uniform(0, math.tau), (.12 + .62 * math.sqrt(R.random())) * k
        q = np.array((x + r * math.cos(t), z + r * math.sin(t)))
        if on_road(q, .1) or in_yard(q, .05) or any(w.holds(q, -.03) for w in walks) or -3.45 < q[1] < 4.3:
            continue
        t, s = R.uniform(0, math.tau), R.uniform(.020, .034)
        u, v = np.array((math.cos(t), R.uniform(-.15, .25), math.sin(t))) * s, np.array((-math.sin(t), R.uniform(-.2, .2), math.cos(t))) * s * .55
        o = np.array((q[0], GROUND + .014, q[1]))
        fallen.add([o - u, o + v, o + u, o - v], [(0, 1, 2, 3)], tone(R.choice(('#c08a45', '#a96d3a', '#cda456', '#8f7a45') if kind == 'zelkova' else ('#8a6a48', '#77603f')), .1), up=True)


def rock(batch, x, y, z, s, color, r=R):
    n = 6
    rings = [(1, 0), (.86, .45), (.42, .72)]
    v = [(x + s * k * math.cos(i / n * math.tau) * r.uniform(.8, 1.15), y + s * h * r.uniform(.9, 1.1), z + s * k * math.sin(i / n * math.tau) * r.uniform(.7, 1.05)) for k, h in rings for i in range(n)]
    f = [(m * n + i, m * n + (i + 1) % n, (m + 1) * n + (i + 1) % n, (m + 1) * n + i) for m in range(2) for i in range(n)] + [tuple(range(2 * n, 3 * n))]
    batch.add(v, f, tone(color, .08), core=(x, y, z))


for _ in range(46):
    x, z = spot()
    for _ in range(R.randint(1, 4)):
        q = (x + R.gauss(0, .10), z + R.gauss(0, .10))
        if lawn(q, .06):
            rock(pebbles, q[0], GROUND - .004, q[1], R.uniform(.022, .060), R.choice(('#9b978b', '#87847a', '#aaa598')))
            if R.random() < .6:
                blades(tufts, q[0] + .05, q[1] + .03, 4, .08, R.choice(GREENS))
tufts.emit('meadow', 'leaf'); flowers.emit('flowers', 'leaf'); fallen.emit('fallen', 'leaf'); pebbles.emit('pebble', 'stone')

# ==== 해변: 조개·불가사리·떠밀려 온 나무·해초·갈매기는 늘, 파라솔과 모래성은 여름에만
sand = np.array(L['sand'])
sand = sand[(np.abs(sand[:, 2]) < 21.5) | (sand[:, 4] > 4.2) | (sand[:, 4] < -3)]
dry, tide = sand[(sand[:, 1] > 1.0) & (sand[:, 1] < 1.03)], sand[(sand[:, 1] > 1.025) & (sand[:, 3] > -.33)]
grid = {(round(s[0], 4), round(s[1], 3)): s[3] for s in sand}
ANG = sorted({round(s[0], 4) for s in sand})


def height(a, w):
    """해안 각도와 거리에서 모래 높이. 모래가 아니면 None."""
    a0 = min(ANG, key=lambda q: abs(q - a))
    ws = sorted(k[1] for k in grid if k[0] == a0)
    if len(ws) < 3 or not ws[0] - .002 <= w <= ws[-1] + .002:
        return None
    return float(np.interp(w, ws, [grid[a0, q] for q in ws]))


def beach_at(a, w):
    y = height(a, w)
    k = shore_k(a)
    return None if y is None else np.array((25.7 * k * math.cos(a) * w, y, 25.5 * k * math.sin(a) * w))


shells = Batch()
pick = lambda pool: pool[R.randrange(len(pool))]
for _ in range(210):
    s = pick(tide) if R.random() < .6 else pick(dry)
    p = beach_at(s[0] + R.uniform(-.006, .006), s[1] + R.uniform(-.004, .004))
    if p is None:
        continue
    kind, t, r = R.random(), R.uniform(0, math.tau), R.uniform(.022, .042)
    o = p + (0, .006, 0)
    if kind < .55:                                                            # 부채 모양 조개
        color = R.choice(('#f2e6d6', '#e9c9b2', '#d9a58c', '#f6f1e6', '#c9a58e'))
        fan = [o + (r * math.cos(t + q), .004 + .004 * (i % 2), r * math.sin(t + q)) for i, q in enumerate(np.linspace(-.95, .95, 7))]
        shells.add([o - np.array((math.cos(t), 0, math.sin(t))) * r * .5, *fan, o + (0, r * .42, 0)], [(8, i, i + 1) for i in range(0, 7)] + [(8, 7, 0)], tone(color), core=o - (0, .05, 0))
    elif kind < .68:                                                          # 불가사리
        r *= 1.35
        star = [o + (r * (1 if i % 2 == 0 else .38) * math.cos(t + i * math.pi / 5), 0, r * (1 if i % 2 == 0 else .38) * math.sin(t + i * math.pi / 5)) for i in range(10)]
        shells.add([*star, o + (0, r * .30, 0)], [(10, i, (i + 1) % 10) for i in range(10)], tone(R.choice(('#d8744a', '#c9563f', '#e0a050'))), core=o - (0, .05, 0))
    else:
        rock(shells, *(p - (0, .004, 0)), r * R.uniform(.7, 1.3), R.choice(('#8f8a7e', '#b8b2a4', '#6f7270', '#a78f78')))
for _ in range(90):                                                          # 물가의 해초 뭉치
    s = pick(tide)
    p = beach_at(s[0] + R.uniform(-.007, .007), s[1])
    if p is None:
        continue
    for _ in range(4):
        t, r = R.uniform(0, math.tau), R.uniform(.04, .09)
        u, v = np.array((math.cos(t), 0, math.sin(t))) * r, np.array((-math.sin(t), 0, math.cos(t))) * .010
        o = p + (R.uniform(-.03, .03), .008 + R.uniform(0, .006), R.uniform(-.03, .03))
        shells.add([o - u - v, o - u + v, o + u + v * .4 + (0, .004, 0), o + u - v * .4 + (0, .004, 0)], [(0, 1, 2, 3)], tone(R.choice(('#5c5a35', '#4c5a3c', '#74633b')), .1), up=True)
shells.emit('beach', 'solid')
spots, tries = [], 0
free = lambda p, gap: all(np.linalg.norm(p - q) > gap for q in spots)


def flat_spot(lo, hi, wlo, whi, gap):
    for _ in range(900):
        a, w = R.uniform(lo, hi), R.uniform(wlo, whi)
        p = beach_at(a, w)
        round_ = [beach_at(a + da, w + dw) for da in (-.012, .012) for dw in (-.006, .006)]
        if p is None or any(q is None for q in round_) or max(abs(q[1] - p[1]) for q in round_) > .07 or not free(p, gap):
            continue
        spots.append(p)
        return a, p
    return None


SOUTH = (.35, 2.85)
for _ in range(7):                                                            # 떠밀려 온 나무
    got = flat_spot(*SOUTH, 1.012, 1.028, .9)
    if not got:
        continue
    a, p = got
    t = a + math.pi / 2 + R.uniform(-.5, .5)
    d, n_ = np.array((math.cos(t), 0, math.sin(t))), np.array((-math.sin(t), 0, math.cos(t)))
    long, r = R.uniform(.34, .62), R.uniform(.026, .040)
    tube('beach', 'solid', R.choice(('#b0a390', '#9c8d78', '#bdb19e')), [p - d * long / 2 + (0, r * .5, 0), p + n_ * .03 + (0, r * .7, 0), p + d * long / 2 + (0, r * 1.1, 0)], lambda u, r=r: r * (1 - .45 * u), 7)
    tube('beach', 'solid', '#a39681', [p + d * long * .12 + (0, r * .7, 0), p + d * long * .25 + n_ * .09 + (0, .06, 0), p + d * long * .30 + n_ * .14 + (0, .11, 0)], lambda u, r=r: r * .5 * (1 - .6 * u), 6)


def gull(p, t, fly=False):
    """모래 위에 선 갈매기."""
    turn = lambda x, y, z: p + (x * math.cos(t) - z * math.sin(t), y, x * math.sin(t) + z * math.cos(t))
    o = np.array(p)
    k, s = math.cos(t), math.sin(t)
    ball('beach', 'solid', '#f4f3ee', turn(0, .083, 0), (.058, .031, .031), 7, 10, rot=(0, -t, .22), at_=None) if False else None
    body = [turn(x, y, 0) for x, y in ((-.075, .080), (-.040, .083), (.0, .080), (.035, .092), (.052, .118), (.062, .134))]
    tube('beach', 'solid', '#f4f3ee', body, lambda u: (.006 + .030 * math.sin(math.pi * min(1, u * 1.35 + .10)) ** .8 if u < .62 else .0175), 9)
    ball('beach', 'solid', '#f7f6f1', turn(.066, .138, 0), .0195, 6, 9)
    tube('beach', 'solid', '#e8b23c', [turn(.080, .136, 0), turn(.108, .131, 0)], .0062, 5, tip=True)
    for z in (-1, 1):
        wing = [turn(x, y, z * w) for x, y, w in ((.030, .094, .026), (-.010, .103, .031), (-.055, .096, .026), (-.105, .084, .008), (-.050, .075, .029), (.005, .076, .033))]
        hard('beach', 'solid', '#a9b2b8', wing, [tuple(range(6))])
        tip = [turn(x, y, z * w) for x, y, w in ((-.070, .0945, .023), (-.118, .083, .007), (-.075, .081, .025))]
        hard('beach', 'solid', '#33383b', tip, [(0, 1, 2)])
        tube('beach', 'solid', '#e0a23a', [turn(-.002, .058, z * .013), turn(.0, .0, z * .014), turn(.018, .002, z * .014)], .0034, 4)
        ball('beach', 'solid', '#22282a', turn(.074, .143, z * .0165), .0036, 4, 6)


for _ in range(5):
    got = flat_spot(*SOUTH, 1.010, 1.034, .8)
    if got:
        a, p = got
        t = R.uniform(0, math.tau)
        for i in range(R.randint(1, 3)):
            q = p + (R.uniform(-.24, .24) if i else 0, 0, R.uniform(-.24, .24) if i else 0)
            b_ = beach_at(math.atan2(q[2] / 25.5, q[0] / 25.7) % math.tau, math.hypot(q[0] / 25.7, q[2] / 25.5) / shore_k(math.atan2(q[2] / 25.5, q[0] / 25.7)))
            if b_ is not None:
                gull(b_, t + R.uniform(-.7, .7))

SETS = (('#d9574a', '#f4efe2'), ('#3f86a8', '#f4efe2'), ('#e0a63c', '#f6f0e0'), ('#4f9a83', '#f4efe2'), ('#c9617f', '#f4efe2'), ('#3f86a8', '#f0d9a0'))
for n, (c1, c2) in enumerate(SETS):
    got = flat_spot(.55 + n * .36, .95 + n * .36, 1.010, 1.020, 1.3)
    if not got:
        continue
    a, p = got
    d = np.array((math.cos(a), 0, math.sin(a)))                               # 바다 쪽
    e = np.array((-math.sin(a), 0, math.cos(a)))
    lean = d * -.05 + e * .03
    tube('summer', 'solid', '#e6e2d8', [p - (0, .03, 0), p + lean + (0, .62, 0)], .0105, 7)
    canopy, m = Batch(), 16
    hub = p + lean + (0, .63, 0)
    rows = [(0, 0), (.16, -.022), (.31, -.080), (.40, -.150)]
    for i in range(m):
        t0, t1 = i / m * math.tau, (i + 1) / m * math.tau
        for (r0, y0), (r1, y1) in zip(rows, rows[1:]):
            q = [hub + (r * math.cos(t), y, r * math.sin(t)) for r, y, t in ((r0, y0, t0), (r1, y1, t0), (r1, y1, t1), (r0, y0, t1))]
            canopy.add(q if r0 else [q[0], q[1], q[2]], [(0, 1, 2, 3) if r0 else (0, 1, 2)], tone(c1 if i // 2 % 2 else c2, .02), up=True)
        q = [hub + (.40 * math.cos(t), y, .40 * math.sin(t)) for t, y in ((t0, -.150), (t1, -.150), (t1, -.178), (t0, -.178))]
        canopy.add(q, [(0, 1, 2, 3)], tone(c1 if i // 2 % 2 else c2, .02), core=hub - (0, .15, 0))
    canopy.emit('summer', 'solid')
    ball('summer', 'solid', c1, hub + (0, .012, 0), .016, 5, 8)
    heading = -math.atan2(d[2], d[0])
    for s in (-1, 1):                                                         # 긴 의자와 수건
        o = p + e * s * .20 + d * .06
        if s > 0 or n % 2:
            frame, cloth = '#c79a63', c1
            for off, w in ((-.17, .02), (.17, .02)):
                block('summer', 'solid', frame, (.03, .055, .15), o + d * off + (0, .030, 0), bevel=0, rot=(0, heading, 0))
            block('summer', 'solid', cloth, (.34, .016, .155), o + d * .04 + (0, .064, 0), bevel=.004, rot=(0, heading, 0))
            block('summer', 'solid', cloth, (.17, .016, .155), o - d * .185 + (0, .110, 0), bevel=.004, rot=(0, heading, -.62))
        else:
            block('summer', 'solid', c2, (.40, .008, .17), o + (0, .012, 0), bevel=0, rot=(0, heading, 0))
            for q in (-.12, 0, .12):
                block('summer', 'solid', c1, (.035, .009, .171), o + d * q + (0, .0125, 0), bevel=0, rot=(0, heading, 0))
    if n == 1:                                                                # 물놀이 공
        for i in range(6):
            b_ = Batch()
            at = p + d * .32 + e * .42 + (0, .075, 0)
            for u in range(6):
                for w in range(2):
                    q = [at + .075 * np.array((math.sin(f_) * math.cos(g), math.cos(f_), math.sin(f_) * math.sin(g))) for f_, g in
                         ((u / 6 * math.pi, (i * 2 + w) / 12 * math.tau), ((u + 1) / 6 * math.pi, (i * 2 + w) / 12 * math.tau), ((u + 1) / 6 * math.pi, (i * 2 + w + 1) / 12 * math.tau), (u / 6 * math.pi, (i * 2 + w + 1) / 12 * math.tau))]
                    b_.add(q, [(0, 1, 2, 3)], ('#e2574b', '#f6f3ea', '#3f86a8', '#f6f3ea', '#efc048', '#f6f3ea')[i], core=at)
            b_.emit('summer', 'solid')
castle = flat_spot(1.2, 2.2, 1.020, 1.032, .8)
if castle:                                                                   # 모래성과 양동이
    a, p = castle
    SAND = '#cdb684'
    lathe('summer', 'solid', SAND, [(.21, -.03), (.17, .035), (.0, .04)], p, n=18)
    for x, z, r, h in ((-.09, -.09, .035, .12), (.09, -.09, .035, .12), (-.09, .09, .035, .12), (.09, .09, .035, .12), (0, 0, .050, .19)):
        lathe('summer', 'solid', SAND, [(r * 1.12, .02), (r, h), (r * 1.18, h + .006), (r * 1.18, h + .028), (0, h + .028)], p + (x, 0, z), n=10)
        for i in range(5):
            t = i / 5 * math.tau
            block('summer', 'solid', SAND, (.014, .016, .014), p + (x + r * math.cos(t), h + .034, z + r * math.sin(t)), bevel=0)
    for x, z, w, d_ in ((0, -.09, .13, .022), (0, .09, .13, .022), (-.09, 0, .022, .13), (.09, 0, .022, .13)):
        block('summer', 'solid', SAND, (w, .07, d_), p + (x, .065, z), bevel=.004)
    tube('summer', 'solid', '#8c6b47', [p + (0, .20, 0), p + (0, .30, 0)], .004, 5)
    hard('summer', 'solid', '#d9574a', [p + (0, .30, 0), p + (.07, .278, 0), p + (0, .256, 0)], [(0, 1, 2)])
    lathe('summer', 'solid', '#3f86a8', [(.034, 0), (.046, .075), (.040, .075), (.030, .01)], p + (.30, .0, .08), n=12)
print('해변 자리', len(spots), '모래성', bool(castle))
# 한 번 실행할 때 파일 하나만 내보낸다. 놓이는 자리는 늘 같다.
name = sys.argv[-1]
wanted = {'ground': ('paving', 'road', 'mound'), 'ground-extras': ('meadow', 'fallen', 'pebble', 'beach'), 'ground-warm': ('flowers', 'summer')}[name]
for o in list(objects):
    if not o['joint'].startswith(wanted):
        objects.remove(o)
        bpy.data.objects.remove(o)
for joint in [n for n in JOINTS if not n.startswith(wanted)]:
    del JOINTS[joint]
export(name + '.glb', reach=.16, dark=.5, apart=True)
