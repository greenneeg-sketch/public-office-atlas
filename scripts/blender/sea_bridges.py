"""섬과 섬을 잇는 다리 넷: 광안대교, 금문교, 타워브리지, 하버브리지.

blender --background --python scripts/blender/sea_bridges.py -- far gwangan golden tower harbour
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 <파일> <같은 파일> (다섯 파일 모두), node scripts/model-versions.js
길은 src/bridge-plan.js에서 정하고 scripts/bridge-layout.js가 sea-bridges-layout.json으로 옮긴다.
본 다리는 (옆 a, 위 y, 길 방향 t) 좌표로 짓는다. t는 다리 한가운데가 0이다.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit
from kit import add

PLAN = {b['id']: b for b in json.load(open(os.path.join(HERE, 'sea-bridges-layout.json')))}
INK = {
    'tar': '#72777b', 'line': '#efece0', 'yellow': '#d9a93a', 'walk': '#a7a69c', 'concrete': '#c6c5ba', 'pier': '#a9a89c', 'wet': '#6f7264',
    'white': '#e9edee', 'silver': '#b9c3c8', 'orange': '#cd4a28', 'rust': '#ab3a20', 'blue': '#4b93c0', 'navy': '#2b4f78', 'red': '#a5322b',
    'cream': '#e6dbc4', 'granite': '#bdb2a4', 'trim': '#e6dcc6', 'slate': '#6d7985', 'gold': '#c9a043', 'grey': '#a3afb5', 'dark': '#7b868c', 'sand': '#dcc8a4',
    'glass': '#27343c', 'lamp': '#f6eed8', 'bulb': '#ffffff',
}
KINDS = ('steel', 'stone', 'road', 'glow', 'window', 'led')
FLAT = ('line', 'yellow', 'lamp', 'bulb', 'glass')
SEA = -.38
BED = -20
fine, prefix, B, AX, AZ = True, '', None, 1, 0


def ink(kind, color): return f'{prefix}{kind}|{color}'
def put(p): a, y, t = p; return AX * t - AZ * a, y, AZ * t + AX * a


def solid(kind, color, verts, faces, core=None, smooth=False):
    v = [put(p) for p in verts]
    if core is None: core = tuple(sum(p[k] for p in verts) / len(verts) for k in range(3))
    core = [put(c) for c in core] if isinstance(core, list) else put(core)
    add(ink(kind, color), v, faces, core=core, smooth=smooth)


HEX = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
def box(kind, color, a, y, t, w, h, d): taper(kind, color, a, t, y - h / 2, y + h / 2, (w, d), (w, d))
def taper(kind, color, a, t, y0, y1, low, high, a1=None, t1=None):
    """아래 (폭, 길이)와 위 (폭, 길이)가 다른 상자. a1·t1은 윗면의 가운데."""
    a1, t1 = a if a1 is None else a1, t if t1 is None else t1
    v = [(c + i * s[0] / 2, y, m + j * s[1] / 2) for y, s, c, m in ((y0, low, a, t), (y1, high, a1, t1)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    solid(kind, color, v, HEX)


def bar(kind, color, points, w, h, closed=True):
    """길 방향과 높이로 휘는 네모 부재. w는 옆 폭, h는 두께."""
    v = []
    for i, p in enumerate(points):
        q, r = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        d = [r[k] - q[k] for k in range(3)]; n = math.sqrt(sum(c * c for c in d)); d = [c / n for c in d]
        s = (1, 0, 0) if abs(d[0]) < .9 else (0, 0, 1)
        dot = sum(s[k] * d[k] for k in range(3)); s = [s[k] - dot * d[k] for k in range(3)]; n = math.sqrt(sum(c * c for c in s)); s = [c / n for c in s]
        u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]
        v += [tuple(p[k] + i1 * s[k] * w / 2 + j * u[k] * h / 2 for k in range(3)) for i1, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f, core = [], []
    for i in range(len(points) - 1):
        m = tuple((points[i][k] + points[i + 1][k]) / 2 for k in range(3))
        for k in range(4): f.append((4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k)); core.append(m)
    if closed and fine: f += [(0, 1, 2, 3), tuple(4 * len(points) - 4 + k for k in range(4))]; core += [points[1], points[-2]]
    solid(kind, color, v, f, core)


def rod(kind, color, points, r, n=6):
    """둥근 줄."""
    v = []
    for i, p in enumerate(points):
        q, e = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        d = [e[k] - q[k] for k in range(3)]; m = math.sqrt(sum(c * c for c in d)) or 1; d = [c / m for c in d]
        s = (1, 0, 0) if abs(d[0]) < .8 else (0, 1, 0)
        u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]; m = math.sqrt(sum(c * c for c in u)); u = [c / m for c in u]
        w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
        v += [tuple(p[k] + r * (math.cos(j / n * math.tau) * u[k] + math.sin(j / n * math.tau) * w[k]) for k in range(3)) for j in range(n)]
    f, core = [], []
    for i in range(len(points) - 1):
        m = tuple((points[i][k] + points[i + 1][k]) / 2 for k in range(3))
        for k in range(n): f.append((n * i + k, n * i + (k + 1) % n, n * i + n + (k + 1) % n, n * i + n + k)); core.append(m)
    solid(kind, color, v, f, core, smooth=True)


def turned(kind, color, rings, a, t, n=8, smooth=False, spin=0):
    """(반지름, 높이) 목록을 돌려 만든 기둥과 뾰족지붕."""
    v = [(a + r * math.sin((i + spin) / n * math.tau), y, t + r * math.cos((i + spin) / n * math.tau)) for r, y in rings for i in range(n)]
    f = [(n * j + i, n * j + (i + 1) % n, n * j + n + (i + 1) % n, n * j + n + i) for j in range(len(rings) - 1) for i in range(n)]
    core = [(a, (rings[j][1] + rings[j + 1][1]) / 2 - (.3 if rings[j + 1][0] < rings[j][0] else 0), t) for j in range(len(rings) - 1) for _ in range(n)]
    solid(kind, color, v, f, core, smooth)


# ---- 길을 따라 놓는 것
def where(s):
    P = B['points']; i = min(len(P) - 2, max(0, int(s / B['length'] * (len(P) - 1)))); a, b = P[i], P[i + 1]; k = (s - a[0]) / (b[0] - a[0])
    return [a[j] + (b[j] - a[j]) * k for j in range(6)]
def beside(s, a, dy): _, x, y, z, tx, tz = where(s); return x - tz * a, y + dy, z + tx * a
def level(t): return where(B['centre'] + t)[2]                      # 본 다리의 노면 높이


def sweep(kind, color, s0, s1, outline, step=1.0):
    """(옆, 노면에서의 높이) 단면을 길을 따라 민다. 단면이 함수면 자리마다 모양이 다르다."""
    n = max(1, round((s1 - s0) / (step if fine else step * 5))); v, f, core = [], [], []
    for i in range(n + 1):
        s = s0 + (s1 - s0) * i / n; shape = outline(s) if callable(outline) else outline; m = len(shape)
        v += [beside(s, a, dy) for a, dy in shape]
    mid = lambda i: tuple(sum(p[k] for p in v[m * i:m * i + 2 * m]) / (2 * m) for k in range(3))
    for i in range(n):
        for k in range(m): f.append((m * i + k, m * i + (k + 1) % m, m * i + m + (k + 1) % m, m * i + m + k)); core.append(mid(i))
    f += [tuple(range(m)), tuple(m * n + k for k in range(m))]; core += [mid(0), mid(n - 1)]
    add(ink(kind, color), v, f, core=core)


def strip(kind, color, s0, s1, a, w, y0, y1, step=1.0): sweep(kind, color, s0, s1, [(a - w / 2, y0), (a + w / 2, y0), (a + w / 2, y1), (a - w / 2, y1)], step)


def block_at(kind, color, s, a, y0, y1, w, d):
    """길가의 상자. y는 노면에서 잰다."""
    _, x, y, z, tx, tz = where(s)
    v = [(x + tx * j * d / 2 - tz * (a + i * w / 2), h, z + tz * j * d / 2 + tx * (a + i * w / 2)) for h in (y + y0, y + y1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    add(ink(kind, color), v, HEX, core=tuple(sum(p[k] for p in v) / 8 for k in range(3)))


def roadway(body, edge, rail, post, lamp, gap=.5):
    """상판, 차로, 보도, 난간, 가로등과 이어지는 다리의 기둥."""
    L = B['length']
    sweep('stone' if body in ('concrete', 'granite') else 'steel', body, 0, L, [(-1.1, -.015), (1.1, -.015), (1.1, -.13), (.78, -.36), (-.78, -.36), (-1.1, -.13)])
    strip('road', 'tar', 0, L, 0, 1.72, -.02, .004)
    for side in (-1, 1):
        strip('stone', 'walk', 0, L, side * .975, .23, -.02, .034)
        strip('steel', edge, 0, L, side * 1.105, .05, -.17, .05)
        if fine:
            strip('road', 'line', 0, L, side * .80, .022, 0, .008); strip('road', 'yellow', 0, L, side * .022, .016, 0, .008)
            for h, thick in ((.30, .032), (.20, .016), (.12, .016)): strip('steel', rail, 2.6, L - 2.6, side * 1.06, thick, h - thick / 2, h + thick / 2)
            n = round((L - 5.2) / gap)
            for i in range(n + 1): block_at('steel', post, 2.6 + (L - 5.2) * i / n, side * 1.06, 0, .30 if i % 4 else .335, .026 if i % 4 else .045, .026 if i % 4 else .045)
        else: strip('steel', rail, 2.6, L - 2.6, side * 1.06, .02, .02, .28)
    # 땅에 닿는 끝은 돌로 쌓은 옹벽 위에 놓인다
    ends = [i for i, p in enumerate(B['points']) if p[2] < 1.32 and p[0] < L / 2][-1] * L / (len(B['points']) - 1)
    stone = 'cream' if B['id'] == 'tower' else 'sand' if B['id'] == 'harbour' else 'concrete'
    for s0, s1 in ((0, ends), (L - ends, L)):
        sweep('stone', stone, s0, s1, lambda s: [(-1.06, -.10), (1.06, -.10), (1.14, -where(s)[2] - 1.1), (-1.14, -where(s)[2] - 1.1)], .7)
    for end, inward in ((0, 1), (L, -1)):                                # 어귀의 돌기둥
        for side in (-1, 1):
            s = end + inward * 2.45
            block_at('stone', stone, s, side * 1.10, -.4, .52, .26, .30); block_at('stone', 'trim' if stone == 'cream' else stone, s, side * 1.10, .52, .60, .33, .37)
            if fine: block_at('glow', 'lamp', s, side * 1.10, .60, .74, .12, .12)
    for s, top in B['props']:
        x = where(s); y = x[2]
        block_at('stone', stone, s, 0, -.62, -.34, 1.56, .36); block_at('stone', 'pier' if stone == 'concrete' else stone, s, 0, -.74, -.62, 1.36, .28)
        for side in (-1, 1) if fine else (0,): block_at('stone', stone, s, side * .46, SEA + .16 - y, -.7, .30 if fine else 1.1, .26)
        for side in (-1, 1) if fine else (): block_at('stone', 'wet', s, side * .46, BED - y, SEA + .16 - y, .40, .36)
        block_at('stone', 'wet', s, 0, SEA - .35 - y, SEA + .18 - y, 1.56, .5)
    if fine:
        n = round((L - 9) / 4.6)
        for i in range(n + 1):
            s, side = 4.5 + (L - 9) * i / n, -1 if i % 2 else 1
            if any(abs(s - B['centre'] - t) < 1.7 for t, *_ in B['piers']) and B['id'] in ('tower', 'harbour'): continue
            streetlight(s, side, post, lamp)


def streetlight(s, side, post, style):
    block_at('steel', post, s, side * 1.0, 0, .10, .07, .07); block_at('steel', post, s, side * 1.0, .10, 1.02, .03, .03)
    if style == 'globe':
        for a in (-.09, 0, .09): block_at('glow', 'lamp', s, side * 1.0 + a, 1.02 if a else 1.10, 1.09 if a else 1.18, .06, .06)
        block_at('steel', post, s, side * 1.0, .98, 1.02, .24, .03)
    else:
        block_at('steel', post, s, side * .86, 1.0, 1.03, .30, .028); block_at('steel', post, s, side * .73, 1.0, 1.045, .15, .06); block_at('glow', 'lamp', s, side * .73, .985, 1.0, .12, .045)


def cables(main, side, crown, sag, color, gap, a=1.16, r=.05, thread='white', low=.30, led=False):
    """주케이블과 행어. 가운데는 노면 위 sag까지 늘어지고, 바깥은 닻으로 내려간다."""
    def height(t):
        u = abs(t) / main
        if u <= 1: base = level(0) + sag; return base + (crown - base) * u * u
        k = (abs(t) - main) / side; foot = level(math.copysign(main + side, t)) + .02
        return crown + (foot - crown) * k - .9 * k * (1 - k) * (crown - foot) * .28
    n = 28 if fine else 10
    for s in (-1, 1):
        for t0, t1, m in ((-main - side, -main, n // 2), (-main, main, n), (main, main + side, n // 2)):
            line = [(s * a, height(t0 + (t1 - t0) * i / m), t0 + (t1 - t0) * i / m) for i in range(m + 1)]
            rod('steel', color, line, r if fine else r * 1.5, 7 if fine else 4)
            if led and fine: rod('led', 'bulb', [(p[0] * 1.045, p[1] + .02, p[2]) for p in line], .034, 4)
        count = int((main + side) / gap)
        for i in range(-count, count + 1):
            t = i * gap
            if not fine and i % 4 or min(abs(abs(t) - main), abs(abs(t) - main - side)) < gap * .6: continue
            y = level(t)
            if height(t) - y < .35: continue
            for d in ((-.045, .045) if fine else (0,)): rod('steel', thread, [(s * a, y + .02, t + d), (s * a, height(t) - .01, t + d)], .008 if fine else .02, 4 if fine else 3)
            if fine: box('steel', color, s * a, height(t), t, .13, .10, .13)
    return height


def lattice(kind, color, a, t0, t1, top, low, n, chord=.07, web=.045, uprights=True, shift=0):
    """위아래 현과 지그재그 살. top·low는 t에서의 높이를 주는 함수."""
    if not fine: n = 6
    T = [t0 + (t1 - t0) * i / n for i in range(n + 1)]
    bar(kind, color, [(a, top(t), t) for t in T], chord, chord); bar(kind, color, [(a, low(t), t) for t in T], chord, chord)
    if not fine: return                                              # 먼 모습에서는 살이 보이지 않는다
    for i in range(n):
        up = (i + shift) % 2 == 0
        bar(kind, color, [(a, (low if up else top)(T[i]), T[i]), (a, (top if up else low)(T[i + 1]), T[i + 1])], web, web)
        if uprights and 0 < i: bar(kind, color, [(a, low(T[i]), T[i]), (a, top(T[i]), T[i])], web * .8, web * .8)


# ---- 광안대교: 두 겹 상판의 흰 현수교. 밤에는 줄과 상판에 불빛이 흐른다
def gwangan():
    roadway('silver', 'white', 'silver', 'white', 'arm')
    crown = 11.2
    for t in (-20, 20):
        for s in (-1, 1):
            taper('stone', 'pier', s * 1.55, t, BED, SEA + .2, (1.1, 1.5), (1.0, 1.4)); taper('stone', 'concrete', s * 1.55, t, SEA + .2, .75, (.86, 1.2), (.80, 1.1))
            taper('steel', 'white', s * 1.55, t, .75, crown, (.44, .66), (.34, .50), a1=s * 1.24)
            if fine:
                for j in (-1, 1): taper('steel', 'silver', s * 1.55, t + j * .20, .9, crown - .3, (.47, .07), (.37, .06), a1=s * 1.24)
                taper('led', 'bulb', s * 1.80, t, 4.4, crown - .5, (.02, .05), (.02, .05), a1=s * 1.45)
            box('steel', 'white', s * 1.24, crown + .08, t, .46, .18, .62); box('steel', 'silver', s * 1.24, crown + .24, t, .26, .16, .40); box('glow', 'lamp', s * 1.24, crown + .37, t, .06, .10, .06)
        box('stone', 'concrete', 0, .35, t, 3.5, .5, .95)
        at = lambda y: 1.55 - .31 * (y - .75) / (crown - .75)
        for y, h in ((2.2, .34), (6.2, .40), (10.4, .52)):
            box('steel', 'white', 0, y, t, 2 * at(y), h, .42)
            if fine:
                for s in (-1, 1): solid('steel', 'white', [(s * (at(y) - .14), y - h / 2 - .42 * (y > 3), t + j * .18) for j in (-1, 1)] + [(s * (at(y) - .70), y - h / 2, t + j * .18) for j in (-1, 1)] + [(s * (at(y) - .14), y - h / 2 + .02, t + j * .18) for j in (-1, 1)], [(0, 1, 3, 2), (2, 3, 5, 4), (0, 1, 5, 4), (0, 2, 4), (1, 3, 5)])
    cables(20, 8.6, crown + .1, .75, 'white', .8, a=1.17, r=.052, led=True)
    low = lambda t: level(t) - 1.05
    for s in (-1, 1):
        lattice('steel', 'white', s * 1.0, -28.6, 28.6, lambda t: level(t) - .20, low, 72 if fine else 26, .075, .042, uprights=fine)
        if fine: bar('led', 'bulb', [(s * 1.05, low(t) + .01, t) for t in (-28.4, -14, 0, 14, 28.4)], .02, .06)
    bar('road', 'tar', [(0, low(t), t) for t in (-28.6, 0, 28.6)], 1.9, .10)                    # 아래층 도로
    for t in (-29.4, 29.4):
        taper('stone', 'wet', 0, t, BED, SEA + .18, (3.2, 3.0), (3.0, 2.8)); taper('stone', 'concrete', 0, t, SEA + .18, 3.24, (2.76, 2.4), (2.5, 1.9))
        if fine:
            for y in (.7, 1.5, 2.3): box('stone', 'pier', 0, y, t, 2.80 - .05 * y, .05, 2.42 - .16 * y)


# ---- 금문교: 위로 갈수록 가늘어지는 주탑과 아르데코 가로보
def golden():
    roadway('rust', 'orange', 'orange', 'orange', 'globe')
    crown = 12.3
    steps = [(.7, 5.35, .54, .74), (5.35, 8.05, .47, .65), (8.05, 10.45, .40, .57), (10.45, crown, .34, .49)]
    for t in (-14, 14):
        taper('stone', 'wet', 0, t, BED, SEA + .2, (4.5, 2.1), (4.3, 1.9)); taper('stone', 'concrete', 0, t, SEA + .2, .72, (4.0, 1.6), (3.9, 1.5))
        for s in (-1, 1):
            for y0, y1, w, d in steps:
                box('steel', 'orange', s * 1.46, (y0 + y1) / 2, t, w, y1 - y0, d)
                if fine:
                    for j in (-.30, 0, .30): box('steel', 'orange', s * 1.46, (y0 + y1) / 2 - .06, t + j * d, w + .06, y1 - y0 - .16, d * .13)
                    for j in (-.28, .28): box('steel', 'orange', s * 1.46 + j * w, (y0 + y1) / 2 - .06, t, w * .17, y1 - y0 - .16, d + .06)
                    box('steel', 'rust', s * 1.46, y1 - .02, t, w + .09, .05, d + .09)
            box('steel', 'orange', s * 1.46, crown + .10, t, .40, .16, .60); box('steel', 'rust', s * 1.46, crown + .23, t, .22, .12, .34); box('glow', 'lamp', s * 1.46, crown + .34, t, .06, .10, .06)
        for y, h, k in ((5.45, .58, .47), (8.05, .52, .40), (10.40, .46, .34), (12.0, .40, .30)):            # 계단처럼 깎인 가로보
            half = 1.46 - k / 2
            box('steel', 'orange', 0, y, t, 2 * half, h, .34)
            if fine:
                box('steel', 'rust', 0, y, t, 2 * half, h * .5, .37)
                for n in range(9): box('steel', 'orange', (n - 4) * half * .22, y, t, .05, h * .86, .42)
                for s in (-1, 1):
                    for q in range(3): box('steel', 'orange', s * (half - .07 - .075 * q), y - h / 2 - .20 + .06 * q, t, .15, .40 - .12 * q, .30)
        for y0, y1 in ((.75, 2.0), (2.0, level(t) - .5)):                                                  # 노면 밑의 가새
            for s in (-1, 1): bar('steel', 'orange', [(s * 1.3, y0, t), (-s * 1.3, y1, t)], .10, .12)
            box('steel', 'orange', 0, y1, t, 2.7, .13, .2)
    cables(14, 8, crown + .05, .62, 'orange', .7, a=1.20, r=.055, thread='orange')
    for s in (-1, 1): lattice('steel', 'orange', s * 1.02, -21.6, 21.6, lambda t: level(t) - .14, lambda t: level(t) - .58, 62 if fine else 22, .07, .04, uprights=fine)
    if fine:
        for i in range(31): t = -21 + 1.4 * i; bar('steel', 'rust', [(-1.0, level(t) - .56, t), (1.0, level(t) - .56, t + (.7 if i % 2 else -.7))], .04, .04)
    for t in (-22, 22):
        top = level(t)
        taper('stone', 'concrete', 0, t, BED, top - .36, (3.1, 1.3), (2.8, 1.0))
        for s in (-1, 1):                                                                                   # 어귀의 콘크리트 탑
            taper('stone', 'concrete', s * 1.46, t, top - 1.2, top + 1.35, (.50, .80), (.42, .66)); box('stone', 'concrete', s * 1.46, top + 1.42, t, .34, .16, .52)
            if fine:
                for j in (-.2, 0, .2): box('stone', 'pier', s * 1.46, top + .5, t + j, .52, 1.3, .05)


# ---- 타워브리지: 고딕 탑 둘, 높은 통로, 파란 사슬
def lancet(a, y, t, face, w=.16, h=.46):
    """뾰족한 창. face는 ('a', ±1)이나 ('t', ±1) 쪽을 본다."""
    way, s = face
    def at(u, v, out): return (a + s * out, y + v, t + u) if way == 'a' else (a + u, y + v, t + s * out)
    shape = lambda k: [(-w / 2 - k, -k), (w / 2 + k, -k), (w / 2 + k, h * .68), (0, h + k * 1.4), (-w / 2 - k, h * .68)]
    for color, kind, k, out in (('trim', 'stone', .035, .022), ('glass', 'window', 0, .034)):
        v = [at(u, q, o) for o in (-.05, out) for u, q in shape(k)]
        solid(kind, color, v, [(5, 6, 7, 8, 9)] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)])


def arch(t, deep, inner, outer, spring, tip, top, color):
    """뾰족한 무지개문이 난 벽. 문 양옆의 벽은 따로 세운다."""
    n = 7 if fine else 3; curve = [(inner * (1 - (i / n) ** 1.8), spring + (tip - spring) * math.sin(i / n * math.pi / 2) ** .9) for i in range(n + 1)]
    for s in (-1, 1):
        for (a0, y0), (a1, y1) in zip(curve, curve[1:]):
            v = [(s * a, y, t + d) for d in (-deep, deep) for a, y in ((a0, y0), (a1, y1), (a1, top), (a0, top))]
            solid('stone', color, v, HEX)
        if fine:
            for d in (-1, 1): bar('stone', 'trim', [(s * a, y - .02, t + d * (deep + .02)) for a, y in curve], .10, .10)


def spire(a, t, r, y, tall, gold=True):
    turned('stone', 'slate', [(r * 1.18, y), (r * .62, y + tall * .42), (.012, y + tall)], a, t, 8, spin=.5)
    if gold and fine: turned('steel', 'gold', [(.012, y + tall - .05), (.045, y + tall + .05), (.012, y + tall + .12), (.006, y + tall + .34)], a, t, 6)


def tower():
    roadway('navy', 'blue', 'white', 'blue', 'globe')
    for t in (-5.6, 5.6):
        way = 1 if t > 0 else -1
        for y0, y1, k, color in ((BED, SEA + .25, 1.06, 'wet'), (SEA + .25, 2.62, 1, 'granite')):              # 배 모양의 화강암 기초
            ring = [(3.35, 0), (2.7, 1.62), (-2.7, 1.62), (-3.35, 0), (-2.7, -1.62), (2.7, -1.62)]
            solid('stone', color, [(a * k, y, t + d * k) for y in (y0, y1) for a, d in ring], [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)])
        box('stone', 'trim', 0, 2.64, t, 5.6, .10, 3.36)
        for s in (-1, 1): box('stone', 'cream', s * 1.90, 4.15, t, 1.36, 3.1, 2.5)
        arch(t, 1.25, 1.22, 2.58, 4.55, 5.55, 5.72, 'cream')
        box('stone', 'cream', 0, 7.45, t, 5.16, 3.5, 2.5)
        for y in (5.75, 7.02, 8.22, 9.18): box('stone', 'trim', 0, y, t, 5.30, .09, 2.64)
        for s in (-1, 1):
            for d in (-1, 1):                                                                              # 네 귀의 팔각 탑
                turned('stone', 'cream', [(.40, 2.62), (.36, 3.2), (.33, 9.9)], s * 2.52, t + d * 1.2, 8, spin=.5)
                for y in (3.2, 5.75, 7.02, 8.22, 9.3, 9.92) if fine else (): turned('stone', 'trim', [(.34, y - .05), (.41, y - .02), (.41, y + .04), (.34, y + .07)], s * 2.52, t + d * 1.2, 8, spin=.5)
                spire(s * 2.52, t + d * 1.2, .36, 9.95, 1.55)
        # 벽 사이의 박공과 가파른 지붕
        for way1, sign in (('a', -1), ('a', 1), ('t', -1), ('t', 1)):
            half, reach = (.55, 2.58) if way1 == 'a' else (.80, 1.25)
            v = [((sign * (reach + o), y, t + u) if way1 == 'a' else (u, y, t + sign * (reach + o))) for o in (-.35, .05) for u, y in ((-half, 9.1), (half, 9.1), (half, 9.55), (0, 10.55), (-half, 9.55))]
            solid('stone', 'cream', v, [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9)] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)])
            if fine: lancet(sign * 2.63 if way1 == 'a' else 0, 9.35, t if way1 == 'a' else t + sign * 1.30, (way1, sign), .2, .62)
        solid('stone', 'slate', [(-2.2, 9.2, t - 1.05), (2.2, 9.2, t - 1.05), (2.2, 9.2, t + 1.05), (-2.2, 9.2, t + 1.05), (-.75, 11.75, t), (.75, 11.75, t)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5)])
        box('steel', 'gold', 0, 11.78, t, 1.5, .06, .06); turned('stone', 'cream', [(.17, 11.55), (.17, 12.1)], 0, t, 8, spin=.5); spire(0, t, .17, 12.1, .85)
        if fine:
            for y in (6.0, 7.25, 8.40):
                for a in (-1.45, -.95, -.25, .25, .95, 1.45):
                    for sign in (-1, 1): lancet(a, y, t + sign * 1.25, ('t', sign), .20, .70 if y < 8 else .5)
                for d in (-.55, 0, .55):
                    for sign in (-1, 1): lancet(sign * 2.58, y, t + d, ('a', sign), .20, .70 if y < 8 else .5)
            for y in (3.5, 4.6):
                for d in (-.5, .5):
                    for sign in (-1, 1): lancet(sign * 2.58, y, t + d, ('a', sign), .20, .62)
            for i in range(11):
                for sign in (-1, 1): box('stone', 'trim', -2.0 + .4 * i, 9.30, t + sign * 1.26, .18, .18, .10)
        # 높은 통로로 나가는 받침
        for s in (-1, 1): box('stone', 'trim', s * 1.55, 7.86, t - way * 1.35, .70, .16, .3)
    for s in (-1, 1):                                                                                       # 두 탑을 잇는 높은 통로
        a = s * 1.55
        box('steel', 'navy', a, 7.98, 0, .58, .08, 8.6); box('steel', 'white', a, 8.80, 0, .62, .07, 8.6); box('stone', 'slate', a, 8.88, 0, .5, .09, 8.5)
        for d in (-.27, .27):
            lattice('steel', 'white', a + d, -4.3, 4.3, lambda t: 8.74, lambda t: 8.06, 14 if fine else 6, .05, .035)
            if fine: lattice('steel', 'blue', a + d * 1.06, -4.3, 4.3, lambda t: 8.40, lambda t: 8.06, 28, .035, .022, uprights=False, shift=1)
        box('window', 'glass', a, 8.42, 0, .40, .55, 8.4)
        # 열리는 상판을 받치는 휜 들보
        for way in (-1, 1):
            T = [way * 4.3 * (1 - i / 10) for i in range(11)]; low = lambda t: level(t) - .30 - .75 * (abs(t) / 4.3) ** 2
            v = [(s * (.98 + o), y, t) for o in (-.05, .05) for t in T for y in (level(t) - .12, low(t))]
            f, core = [], []
            for i in range(10):
                p, q = 2 * i, 22 + 2 * i
                f += [(p, p + 1, p + 3, p + 2), (q, q + 1, q + 3, q + 2), (p + 1, p + 3, q + 3, q + 1), (p, p + 2, q + 2, q)]; core += [(s * .98, level(0) - .3, (T[i] + T[i + 1]) / 2)] * 4
            solid('steel', 'blue', v, f, core)
            if fine:
                bar('steel', 'white', [(s * .98, low(t), t) for t in T], .16, .05)
                for t in T[1:-1]: box('steel', 'white', s * 1.04, (level(t) + low(t)) / 2 - .08, t, .03, level(t) - low(t) - .16, .04)
        # 바깥 마디의 사슬: 가운데가 부푼 초승달 두 줄을 살로 잇는다
        for way in (-1, 1):
            def chain(k, lift):
                t = 6.85 + 11.1 * k; dip = .66
                y = 7.55 + (3.95 - 7.55) * (1 - (1 - k / dip) ** 2) if k < dip else 3.95 + 1.45 * ((k - dip) / (1 - dip)) ** 1.5
                bulge = math.sin(math.pi * min(1, k / dip)) if k < dip else math.sin(math.pi * (k - dip) / (1 - dip)) * .55
                return s * 1.24, y + lift * .34 * bulge, way * t
            n = 24 if fine else 10
            for lift in (-1, 1): bar('steel', 'blue', [chain(i / n, lift) for i in range(n + 1)], .10, .10)
            if fine:
                for i in range(1, n): bar('steel', 'white', [chain(i / n, -1 if i % 2 else 1), chain((i + 1) / n, 1 if i % 2 else -1)], .04, .04)
            for i in range(1, 14 if fine else 5):
                p = chain(i / (14 if fine else 5), -1)
                if p[1] - level(p[2]) > .3: rod('steel', 'white', [(p[0], level(p[2]), p[2]), p], .016 if fine else .03, 5)
    for t in (-18, 18):                                                                                     # 어귀의 작은 탑
        y = level(t)
        taper('stone', 'granite', 0, t, BED, y - .36, (4.7, 1.5), (4.4, 1.3))
        for s in (-1, 1): box('stone', 'cream', s * 1.70, (y + 5.4) / 2 - .4, t, .84, 5.4 - y + .8, 1.1)
        arch(t, .55, 1.28, 2.12, y + 1.75, y + 2.45, 5.45, 'cream')
        box('stone', 'cream', 0, 5.75, t, 4.24, .62, 1.1)
        for h in (5.45, 6.08): box('stone', 'trim', 0, h, t, 4.36, .08, 1.22)
        for s in (-1, 1):
            for d in (-1, 1) if fine else (): turned('stone', 'cream', [(.17, y - .3), (.15, 6.3)], s * 2.08, t + d * .5, 8, spin=.5); spire(s * 2.08, t + d * .5, .16, 6.3, .62, fine)
            if fine:
                for sign in (-1, 1): lancet(s * 1.70, y + .75, t + sign * .55, ('t', sign), .2, .62); lancet(s * .85, 5.52, t + sign * .55, ('t', sign), .16, .40)
        solid('stone', 'slate', [(-1.9, 6.1, t - .5), (1.9, 6.1, t - .5), (1.9, 6.1, t + .5), (-1.9, 6.1, t + .5), (-1.2, 7.1, t), (1.2, 7.1, t)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5)])


# ---- 하버브리지: 상판을 매단 강철 아치와 화강암 탑
def harbour():
    roadway('dark', 'grey', 'grey', 'grey', 'arm')
    H = 22.0; A = 1.36; n = 28 if fine else 12
    low = lambda t: 1.0 + 9.1 * (1 - (t / H) ** 2)
    top = lambda t: 11.95 - 6.9 * (t / H) ** 2 + 1.5 * (t / H) ** 6
    T = [-H + 2 * H * i / n for i in range(n + 1)]
    for s in (-1, 1):
        bar('steel', 'grey', [(s * A, low(t), t) for t in T], .24, .24); bar('steel', 'grey', [(s * A, top(t), t) for t in T], .20, .20)
        for i, t in enumerate(T):
            bar('steel', 'grey', [(s * A, low(t), t), (s * A, top(t), t)], .11, .11)
            if i < n:
                u = T[i + 1]; down = t < 0
                bar('steel', 'grey', [(s * A, (top if down else low)(t), t), (s * A, (low if down else top)(u), u)], .10, .10)
            y = level(t)
            if 0 < i < n and abs(low(t) - y) > .3:                                                         # 상판을 매달거나 떠받치는 기둥
                bar('steel', 'grey', [(s * A, y - .1, t), (s * A, low(t), t)], .085, .10)
            if fine:
                for y1 in (low(t), top(t)): box('steel', 'dark', s * A, y1, t, .27, .27, .34)
        if fine:                                                                                            # 오르는 사람들의 난간
            for h in (.16, .28): bar('steel', 'dark', [(s * (A + .09), top(t) + h, t) for t in T], .012, .012)
            for i in range(2 * n + 1): t = -H + H * i / n; box('steel', 'dark', s * (A + .09), top(t) + .19, t, .014, .2, .014)
    for i, t in enumerate(T):
        y = level(t)
        bar('steel', 'dark', [(-A, y - .30, t), (A, y - .30, t)], .16, .24)
        for f, w in ((top, .12), (low, .14)):
            if f(t) > y + 1.75: bar('steel', 'grey', [(-A, f(t), t), (A, f(t), t)], w, w)
        if i < n:
            u = T[i + 1]
            for f in (top, low):
                if min(f(t), f(u)) > y + 1.9:
                    for s in (-1, 1): bar('steel', 'grey', [(-s * A, f(t), t), (s * A, f(u), u)], .07, .07)
    for t in (-23.6, 23.6):
        way = 1 if t > 0 else -1
        taper('stone', 'wet', 0, t, BED, SEA + .25, (7.0, 3.4), (6.7, 3.1)); taper('stone', 'sand', 0, t, SEA + .25, 3.24, (6.3, 2.7), (6.0, 2.4))
        for s in (-1, 1):
            a = s * 2.1
            box('stone', 'sand', a, 3.35, t, 1.72, .26, 2.26)
            taper('stone', 'sand', a, t, 3.4, 7.1, (1.50, 2.04), (1.26, 1.74)); box('stone', 'cream', a, 7.16, t, 1.44, .15, 1.92); box('stone', 'sand', a, 7.40, t, 1.22, .36, 1.66); box('stone', 'cream', a, 7.62, t, 1.30, .09, 1.74); taper('stone', 'sand', a, t, 7.66, 7.98, (1.0, 1.4), (.6, .95))
            if fine:
                for d in (-.42, .42):                                                                       # 길게 파인 창
                    for k in (-1, 1): box('stone', 'dark', a + k * .665, 5.4, t + d, .12, 1.9, .16)
                    box('stone', 'dark', a + d * .8, 5.4, t + way * .91, .15, 1.9, .14); box('stone', 'dark', a + d * .8, 5.4, t - way * .91, .15, 1.9, .14)
                for y in (4.1, 6.65): box('stone', 'cream', a, y, t, 1.56 - .065 * (y - 3.4), .07, 2.10 - .08 * (y - 3.4))
            box('steel', 'dark', s * A, 1.0, way * 22.15, .5, .5, .6)                                          # 아치의 뿌리
    for s in (-1, 1): rod('steel', 'white', [(s * .5, top(0), 0), (s * .5, top(0) + 1.25, 0)], .022, 5); box('glow', 'lamp', s * .5, top(0) + 1.28, 0, .06, .06, .06)
    if fine: box('steel', 'red', .5, top(0) + 1.02, .26, .012, .34, .5); box('steel', 'navy', -.5, top(0) + 1.02, .26, .012, .34, .5)


MAKE = {'gwangan': gwangan, 'golden': golden, 'tower': tower, 'harbour': harbour}
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['far', *MAKE]
for name in args:
    far = name == 'far'
    kit.begin({f'{p}{kind}|{color}': value for p in ([f'{i}-' for i in MAKE] if far else ['']) for kind in KINDS for color, value in INK.items()})
    for key in (MAKE if far else [name]):
        fine, prefix, B = not far, f'{key}-' if far else '', PLAN[key]; AX, AZ = B['axis']; MAKE[key]()
    print(name, kit.export_painted('sea-bridges-far.glb' if far else f'bridge-{name}.glb', .6, plain=FLAT))
