"""한강 다리 여섯 개. 다리마다 무너지는 가운데 구간(main)과 남는 구간(rest)을 따로 만든다.

좌표는 src/hangang.js의 다리 그룹과 같다(x 폭, y 위, z 길이). 상판 높이, 가운데 구간 길이,
진입로 끝은 src/hangang.js의 계산과 같아야 기자단·괴수·거북선 동작이 맞는다.
거북선은 가운데에서 남쪽으로 .02~.95 사이, 높이 .30 아래로 지난다. 그 자리에는 기둥을 세우지 않는다.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import add, box, column

TONES = {
    'concrete': '#c3c5bc', 'pale': '#d9d8cd', 'pier': '#aeb1a8', 'road': '#515a60', 'line': '#f1ede2',
    'yellow': '#e2b94c', 'walk': '#a9aaa2', 'rail': '#8d9a9c', 'cable': '#e9ebe6', 'post': '#5b6a70',
    'ballast': '#7f7a70', 'tie': '#5d554b', 'track': '#c9cccb', 'dark': '#39444a', 'torch': '#c9a24a',
}
# 이름, 폭, 물길 길이, 상판 높이, 대표색 (src/hangang.js와 index.html의 강 윤곽에서)
BRIDGES = {
    'seongsan': (1.5, 3.309, .51, '#c4573c'), 'dangsan': (.78, 2.901, .51, '#4b8570'),
    'seogang': (1.5, 2.548, .51, '#cb3f2c'), 'mapo': (1.7, 3.026, .51, '#5d8b95'),
    'banpo': (1.6, 4.317, .83, '#6c8c88'), 'olympic': (1.5, 4.126, .51, '#dfdccd'),
}
colors = {}
for name, spec in BRIDGES.items():
    for section in ('main', 'rest'):
        for tone, value in {**TONES, 'paint': spec[3]}.items():
            colors[f'{name}-{section}|{tone}'] = value
        colors[f'{name}-{section}-lamp|glow'] = '#f4f0dd'
kit.begin(colors)

target = ''
tone = lambda name: f'{target}|{name}'


def loft(name, outline, path, smooth=False):
    """(x, 높이) 단면을 (z, 높이) 길을 따라 민다. 단면이 함수면 z마다 모양이 달라진다."""
    shapes = [outline(z) if callable(outline) else outline for z, _ in path]
    m = len(shapes[0])
    v = [(x, y + dy, z) for (z, y), shape in zip(path, shapes) for x, dy in shape]
    f, core = [], []
    mid = lambda i: [sum(q[k] for q in v[m * i:m * i + 2 * m]) / (2 * m) for k in range(3)]
    for i in range(len(path) - 1):
        for k in range(m):
            f.append((m * i + k, m * i + (k + 1) % m, m * i + m + (k + 1) % m, m * i + m + k))
            core.append(mid(i))
    f += [tuple(range(m)), tuple(m * (len(path) - 1) + k for k in range(m))]
    core += [mid(0), mid(len(path) - 2)]
    add(tone(name), v, f, smooth=smooth, core=core)


def bar(name, points, w, h, side=(1, 0, 0), smooth=False):
    """사각 단면 부재. side 방향의 폭이 w, 나머지 방향의 두께가 h다."""
    v = []
    for i, p in enumerate(points):
        a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        t = [b[k] - a[k] for k in range(3)]
        n = math.sqrt(sum(q * q for q in t)); t = [q / n for q in t]
        dot = sum(side[k] * t[k] for k in range(3))
        s = [side[k] - dot * t[k] for k in range(3)]
        n = math.sqrt(sum(q * q for q in s)); s = [q / n for q in s]
        u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]
        for c, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            v.append(tuple(p[k] + c * s[k] * w / 2 + d * u[k] * h / 2 for k in range(3)))
    m = len(points)
    f, core = [], []
    for i in range(m - 1):
        mid = [(points[i][k] + points[i + 1][k]) / 2 for k in range(3)]
        for k in range(4):
            f.append((4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k)); core.append(mid)
    f += [(0, 1, 2, 3), tuple(4 * m - 4 + k for k in range(4))]
    core += [points[1], points[-2]]
    add(tone(name), v, f, core=core)


def rod(name, a, b, r, n=5):
    t = [b[k] - a[k] for k in range(3)]
    q = math.sqrt(sum(c * c for c in t)); t = [c / q for c in t]
    s = (1, 0, 0) if abs(t[0]) < .8 else (0, 1, 0)
    u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]
    q = math.sqrt(sum(c * c for c in u)); u = [c / q for c in u]
    w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
    v = [tuple(p[k] + r * (math.cos(i / n * math.tau) * u[k] + math.sin(i / n * math.tau) * w[k]) for k in range(3))
         for p in (a, b) for i in range(n)]
    add(tone(name), v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], smooth=True,
        core=tuple((a[k] + b[k]) / 2 for k in range(3)))


def cuts(z0, z1, step=.3):
    n = max(1, round(abs(z1 - z0) / step))
    return [z0 + (z1 - z0) * i / n for i in range(n + 1)]


def lamp(x, y, z, side):
    """난간 옆 가로등. 등은 밤에 켜지므로 따로 모은다."""
    global target
    rod('post', (x, y, z), (x, y + .40, z), .0095)
    rod('post', (x, y + .395, z), (x - side * .11, y + .425, z), .008)
    box(tone('post'), .075, .012, .034, x - side * .125, y + .432, z)
    keep, target = target, target + '-lamp'
    box(tone('glow'), .062, .012, .026, x - side * .125, y + .420, z)
    target = keep


def deck(width, path, lanes=2, thick=.075, rails=True, rail_tone='rail', curb=.10):
    """path는 노면 높이의 길. 아래로 좁아지는 상자, 보도, 차선, 난간을 얹는다."""
    a = width / 2
    under = [(z, y) for z, y in path]
    loft('concrete', [(-a, -.004), (a, -.004), (a, -.036), (a - .05, -thick), (-a + .05, -thick), (-a, -.036)], under)
    road = a - curb
    loft('road', [(-road, -.012), (road, -.012), (road, 0), (-road, 0)], under)
    for s in (-1, 1):
        loft('walk', sorted([(s * road, -.01), (s * (a - .012), -.01)]) + sorted([(s * road, .012), (s * (a - .012), .012)], reverse=True), under)
        loft('line', [(s * (road - .03) - .006, .0005), (s * (road - .03) + .006, .0005), (s * (road - .03) + .006, .003), (s * (road - .03) - .006, .003)], under)
    marks(path, road, lanes)
    if rails:
        for s in (-1, 1):
            railing(s * (a - .022), path, rail_tone)


def at(path, z):
    for (z0, y0), (z1, y1) in zip(path, path[1:]):
        if min(z0, z1) - 1e-6 <= z <= max(z0, z1) + 1e-6:
            return y0 + (y1 - y0) * (z - z0) / (z1 - z0)


def marks(path, road, lanes):
    z0, z1 = path[0][0], path[-1][0]
    for s in (-.011, .011):
        loft('yellow', [(s - .005, .0005), (s + .005, .0005), (s + .005, .003), (s - .005, .003)], path)
    if lanes < 4:
        return
    n = max(1, round(abs(z1 - z0) / .24))
    for x in (-road / 2, road / 2):
        for i in range(n):
            m = z0 + (z1 - z0) * (i + .5) / n
            pts = [(m - .055, at(path, m - .055)), (m + .055, at(path, m + .055))]
            loft('line', [(x - .006, .0005), (x + .006, .0005), (x + .006, .003), (x - .006, .003)], pts)


def railing(x, path, name):
    z0, z1 = path[0][0], path[-1][0]
    for h in (.095, .058):
        bar(name, [(x, y + h, z) for z, y in path], .012, .010 if h < .09 else .014)
    n = max(1, round(abs(z1 - z0) / .15))
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        box(tone(name), .011, .092, .011, x, at(path, z) + .05, z)


def pier(z, top, width, round_=False, legs=2, base=-.25):
    """머리보를 얹은 교각. 물에 닿는 자리에 넓은 우물통 기초를 둔다."""
    cap = .085
    loft_z = [(z - .085, 0), (z + .085, 0)]
    a = width / 2
    loft('pier', [(-a, top), (a, top), (a, top - cap * .5), (a * .72, top - cap), (-a * .72, top - cap), (-a, top - cap * .5)], loft_z)
    for i in range(legs):
        x = 0 if legs == 1 else (i / (legs - 1) - .5) * width * .62
        if round_:
            column(tone('pier'), .062, .055, top - cap - base, x, base, z, 12)
        else:
            loft('pier', [(x - .06, base), (x + .06, base), (x + .055, top - cap), (x - .055, top - cap)], [(z - .055, 0), (z + .055, 0)])
    if base < 0:
        column(tone('concrete'), width * .40, width * .40, .06, 0, -.02, z, 16) if legs == 1 else \
            loft('concrete', [(-width * .42, -.05), (width * .42, -.05), (width * .42, .05), (-width * .42, .05)], [(z - .12, 0), (z + .12, 0)])


def ends(height):
    """src/hangang.js와 같은 진입로 치수."""
    slope = math.atan2(height, 1.24)
    return .62 + .725 * math.cos(slope)


def bank(sign, width, approach, height):
    """땅으로 내려오는 비탈길: 돌 옹벽 위에 상판을 얹는다."""
    reach = ends(height)
    path = [(sign * (approach + reach * t), height + .018 - (height - .012) * t) for t in (0, .25, .5, .75, 1)]
    a = width / 2 - .02
    path = path if sign > 0 else path[::-1]
    v = [(x, y, z) for z, top in path for x, y in ((-a, -.03), (a, -.03), (a, top - .03), (-a, top - .03))]
    f = [(4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k) for i in range(4) for k in range(4)] + [(0, 1, 2, 3), (16, 17, 18, 19)]
    add(tone('pier'), v, f, core=(0, height * .15, sign * (approach + reach * .35)))
    return path


def tracks(path, width):
    """당산철교 복선: 자갈, 침목, 레일."""
    a = width / 2
    loft('concrete', [(-a, -.004), (a, -.004), (a, -.036), (a - .05, -.075), (-a + .05, -.075), (-a, -.036)], path)
    z0, z1 = path[0][0], path[-1][0]
    n = round(abs(z1 - z0) / .075)
    for c in (-.195, .195):
        loft('ballast', [(c - .15, -.006), (c + .15, -.006), (c + .125, .006), (c - .125, .006)], path)
        for i in range(n):
            z = z0 + (z1 - z0) * (i + .5) / n
            pts = [(z - .013, at(path, z - .013)), (z + .013, at(path, z + .013))]
            loft('tie', [(c - .1, .004), (c + .1, .004), (c + .1, .014), (c - .1, .014)], pts)
        for s in (-.066, .066):
            loft('track', [(c + s - .008, .012), (c + s + .008, .012), (c + s + .008, .03), (c + s - .008, .03)], path)
    for s in (-1, 1):
        railing(s * (a - .02), path, 'rail')


def flat(z0, z1, y):
    return [(z, y) for z in cuts(z0, z1)]


def crescent(x, y, z0, z1, rise, side):
    """성산대교의 반달 트러스: 굽은 윗현과 아랫현 사이를 세로재와 빗재로 잇는다."""
    n = 10
    top = [(x, y + .035 + rise * 4 * (i / 40) * (1 - i / 40), z0 + (z1 - z0) * i / 40) for i in range(41)]
    bar('paint', top, .05, .046)
    bar('paint', [(x, y + .012, z0), (x, y + .012, z1)], .05, .04)
    node = lambda i: top[i * 4]
    for i in range(1, n):
        p = node(i)
        bar('paint', [(x, y, p[2]), p], .026, .022)
        q = node(i - 1 if i <= n // 2 else i + 1)
        if 1 < i < n - 1:
            bar('paint', [p, (x, y + .02, q[2])], .018, .016)
    for i in range(2, n - 1):                    # 이음판
        box(tone('paint'), .056, .05, .062, x, node(i)[1] - .006, node(i)[2])


for name, (width, water, height, _) in BRIDGES.items():
    span, approach, y = water * .73, water / 2 + 1.05, height + .018
    half = span / 2
    rail = name == 'dangsan'
    lay = (lambda path: tracks(path, width)) if rail else \
        (lambda path: deck(width, path, 2, rail_tone='paint' if name == 'mapo' else 'pale' if name == 'olympic' else 'rail'))
    for section in ('main', 'rest'):
        target = f'{name}-{section}'
        if section == 'main':
            lay(flat(-half, half, y))
        else:
            for sign in (-1, 1):
                a, b = sorted((sign * half, sign * approach))
                lay(flat(a, b, y))
                lay(bank(sign, width, approach, height))
                pier(sign * half, y - .072, width * .9, round_=name in ('banpo', 'olympic'), legs=3 if width > 1.4 else 2)
                pier(sign * (water / 2 + .42), y - .072, width * .9, round_=name in ('banpo', 'olympic'), legs=3 if width > 1.4 else 2, base=-.02)
                box(tone('concrete'), width, .1, .09, 0, y - .12, sign * (approach + .03))
        if not rail:                             # 가로등은 양쪽에 엇갈려 세운다
            spots = [-.33, 0, .33] if section == 'main' else [-1, 1]
            for i, k in enumerate(spots):
                for side in (-1, 1):
                    z = k * span + side * .12 if section == 'main' else k * (water / 2 + .42) + side * .2
                    if name == 'seogang' and section == 'main':
                        continue
                    lamp(side * (width / 2 - .05), y + .01, z, side)

    target = f'{name}-main'
    if name == 'seongsan':
        for side in (-1, 1):
            for s in (-1, 1):
                a, b = sorted((s * .02, s * (half - .01)))
                crescent(side * (width / 2 - .005), y - .01, a, b, .47, side)
        for z in cuts(-half + .1, half - .1, .22):
            box(tone('paint'), width * .9, .05, .022, 0, y - .092, z)
    elif rail:
        # 상판 옆 트러스: 위·아래현과 빗재, 양 끝 문형
        for side in (-1, 1):
            x = side * (width / 2 + .005)
            top, low = y + .235, y - .05
            n = 8
            zs = [-half + span * i / n for i in range(n + 1)]
            bar('paint', [(x, top, zs[1] - .03), (x, top, zs[-2] + .03)], .042, .04)
            bar('paint', [(x, low, -half), (x, low, half)], .042, .05)
            for i in range(n):
                up = i % 2 == 0
                bar('paint', [(x, low if up else top, zs[i]), (x, top if up else low, zs[i + 1])], .034, .032)
            for i in range(1, n):
                if i % 2 == 0:
                    bar('paint', [(x, low, zs[i]), (x, top, zs[i])], .02, .018)
                box(tone('paint'), .047, .07, .085, x, (top if i % 2 else low), zs[i])
        for z in cuts(-half + .12, half - .12, .26):
            box(tone('paint'), width * .94, .045, .024, 0, y - .09, z)
        for z in (-span * .25, span * .25):      # 전차선 문형 기둥
            for side in (-1, 1):
                rod('post', (side * (width / 2 - .05), y, z), (side * (width / 2 - .05), y + .52, z), .011)
            box(tone('post'), width - .08, .018, .018, 0, y + .515, z)
            for c in (-.195, .195):
                rod('post', (c, y + .515, z), (c, y + .465, z), .006)
        for c in (-.195, .195):
            rod('dark', (c, y + .465, -half + .03), (c, y + .465, half - .03), .0035, 4)
    elif name == 'seogang':
        # 닐센 아치: 두 아치가 위로 갈수록 안쪽으로 기울고 행어가 서로 엇갈린다
        rise, lean = 1.55, .24                 # 가로보 밑으로 취재차량(높이 1)이 지난다
        def arch(side, t):
            k = 4 * t * (1 - t)
            return side * (width / 2 - .015 - lean * k), y + .03 + rise * k, (t - .5) * (span - .06)
        for side in (-1, 1):
            tilt = (math.cos(math.atan(lean / rise)), side * math.sin(math.atan(lean / rise)), 0)
            bar('paint', [arch(side, i / 36) for i in range(37)], .062, .078, tilt)
            foot = lambda z: (side * (width / 2 - .015), y + .02, z)
            for i in range(2, 11):
                p = arch(side, i / 12)
                for shift in (-.17, .17):
                    z = p[2] + shift
                    if abs(z) < half - .05:
                        rod('cable', p, foot(z), .0065, 4)
            bar('paint', [foot(-half), foot(half)], .05, .06)
        for t in (.32, .41, .5, .59, .68):       # 두 아치를 잡아 주는 가로보
            bar('paint', [arch(-1, t), arch(1, t)], .05, .045, (0, 0, 1))
        for t0, t1 in ((.32, .41), (.59, .68)):
            for s in (-1, 1):
                bar('paint', [arch(s, t0), arch(-s, t1)], .022, .02, (0, 0, 1))
    elif name == 'mapo':
        # 교각 쪽이 두꺼운 강철 거더. 실제처럼 나란한 두 다리로 보이게 가운데를 띄운다
        depth = lambda z: .075 + .085 * (abs(z) / half) ** 2
        for x in (-.56, -.27, .27, .56):
            path = [(z, y - .07) for z in cuts(-half, half, .14)]
            loft('paint', lambda z, x=x: [(x - .05, 0), (x + .05, 0), (x + .04, -depth(z)), (x - .04, -depth(z))], path)
        for z in cuts(-half + .08, half - .08, .18):
            for x in (-.415, .415):
                box(tone('paint'), .24, .04, .016, x, y - .098, z)
        box(tone('pale'), .05, .045, span, 0, y + .012, 0)
    elif name == 'banpo':
        for x in (-.42, 0, .42):
            box(tone('paint'), .10, .075, span, x, y - .108, 0)
        for z in cuts(-half + .1, half - .1, .25):
            box(tone('paint'), .84, .05, .02, 0, y - .1, z)
        for side in (-1, 1):                     # 달빛무지개분수 노즐 관
            rod('dark', (side * (width / 2 + .012), y - .035, -half), (side * (width / 2 + .012), y - .035, half), .013, 6)
            for z in cuts(-half + .06, half - .06, .12):
                rod('track', (side * (width / 2 + .012), y - .035, z), (side * (width / 2 + .05), y - .022, z), .007, 4)
        for z in (-half + .5, -.12, half - .28):
            pier(z, y - .14, width * .86, round_=True)
    elif name == 'olympic':
        # 네 다리가 위에서 하나로 모이는 주탑과 성화 조형물
        joint, crown = 3.2, 3.9                   # 다리 사이로 취재차량이 지날 만큼 높다
        for sx in (-1, 1):
            for sz in (-1, 1):
                foot, head = (sx * 1.15, -.25, sz * 1.38), (sx * .075, joint, sz * .085)
                for part, w0, w1 in (('concrete', .085, .066),):
                    v = [(p[0] + a * w, p[1], p[2] + b * w) for p, w in ((foot, w0), (head, w1)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                    add(tone('paint'), v, [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], core=[tuple((foot[k] + head[k]) / 2 for k in range(3))] * 4)
                box(tone('concrete'), .30, .09, .30, sx * 1.1, 0, sz * 1.33)
        for level in (y - .13,):                 # 상판을 받치는 가로보
            t = (level + .25) / (joint + .25)
            x, z = 1.15 + (.075 - 1.15) * t, 1.38 + (.085 - 1.38) * t
            for sz in (-1, 1):
                box(tone('paint'), 2 * x, .085, .10, 0, level, sz * z)
        kit.lathe(tone('paint'), [(.165, joint - .06), (.155, joint + .06), (.115, joint + .16), (.105, crown - .08), (.135, crown - .05), (.135, crown), (.05, crown)], 0, 0, 12, smooth=False)
        for i in range(12):                      # 24개 케이블: 앞뒤로 부채꼴
            k = i % 6
            sz = -1 if i < 6 else 1
            tip = sz * (half - .06) * (k + 2) / 7.2
            top = joint + .17 + (crown - .1 - joint - .17) * k / 5
            for sx in (-1, 1):
                rod('cable', (sx * .07, top, sz * .07), (sx * (width / 2 - .05), y + .02, tip), .0075, 4)
        for i in range(8):                       # 성화: 바깥으로 벌어졌다 모이는 불꽃살
            a = i / 8 * math.tau
            pts = [(r * math.cos(a + tw), crown + h, r * math.sin(a + tw)) for r, h, tw in ((.05, 0, 0), (.1, .07, .2), (.088, .15, .5), (.03, .25, .9))]
            bar('torch', pts, .02, .012, (-math.sin(a), 0, math.cos(a)))
        column(tone('torch'), .115, .115, .016, 0, crown + .07, 0, 16)

    if name == 'banpo':                          # 아래층 잠수교
        low = .378
        for section, spans in (('main', [(-half, half)]), ('rest', [(-approach, -half), (half, approach)])):
            target = f'{name}-{section}'
            for a, b in spans:
                deck(width * .72, flat(a, b, low), 2, thick=.06, curb=.13)

print(kit.export_painted('bridges.glb', .35, plain=('road', 'line', 'yellow', 'cable', 'glow')))
