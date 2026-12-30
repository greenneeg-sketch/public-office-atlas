"""청사 섬의 세부: 실제로 파인 창, 옥상 설비, 현관, 광화문의 공포와 잡상, 차와 바위. gov.py가 부른다.
색만 다른 작은 것들은 모두 paint 재질 하나로 칠한다(uv.x가 물감 번호, src/gov-island.js의 paints와 같은 차례)."""
import math, random
import gov_sculpt as sculpt

PAINT = ['crimson', 'azure', 'black', 'skin', 'timber', 'steel', 'white', 'silver', 'grey', 'yellow', 'green', 'glass', 'red', 'navy', 'orange', 'jade']


def brush(put):
    """물감 이름으로 부르면 paint 재질로 바꿔 넣는다"""
    def dab(kind, verts, face, uv=None):
        if kind in PAINT: put('paint', verts, None, [((PAINT.index(kind) + .5) / 16, .5)] * len(verts))
        else: put(kind, verts, None, uv)
    return dab


def box(put, kind, f, a0, a1, d0, d1, y0, y1):
    c = [f(a, d, y) for y in (y0, y1) for a, d in ((a0, d0), (a1, d0), (a1, d1), (a0, d1))]
    for q in ((4, 7, 6, 5), (0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)): put(kind, [c[i] for i in q], None)


def solid(put, kind, shape, f=lambda x, z, y: (x, y, z)):
    V, F = shape
    for face in F: put(kind, [f(V[i][0], V[i][2], V[i][1]) for i in face], None)


def tube(put, kind, f, a, d, r0, r1, y0, y1, n=8, cap=True):
    low, high = [[f(a + r * math.sin(k * math.tau / n), d + r * math.cos(k * math.tau / n), y) for k in range(n)] for r, y in ((r0, y0), (r1, y1))]
    for i in range(n): j = (i + 1) % n; put(kind, [low[i], low[j], high[j], high[i]], None)
    if cap: put(kind, high, None)


def facade(put, kind, poly, y0, f, floors, unit, wins, sill, head, deep, doors=(), pane='pane'):
    """벽에 창을 실제로 파 넣는다. wins는 한 칸(unit) 안에서 창이 시작하고 끝나는 비율들. uv는 (둘레, 높이), 창유리의 uv는 방 번호다."""
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); s = 1 if area > 0 else -1; along = 0; room = 0; made = 0
    for i in range(n):
        a, c = poly[i], poly[(i + 1) % n]; L = math.dist(a, c)
        if L < 1e-6: continue
        t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L); o = (t[1] * s, -t[0] * s); count = int(L / unit + .15); u = L / count if count else L
        P = lambda d, y, back=0: (a[0] + t[0] * d - o[0] * back, y, a[1] + t[1] * d - o[1] * back)
        def face(k, pts, uv=None): put(k, pts[::-1] if s > 0 else pts, None, (uv[::-1] if s > 0 else uv) if uv else None)
        wall = lambda d0, d1, l, h: face(kind, [P(d0, l), P(d1, l), P(d1, h), P(d0, h)], [(along + d0, l), (along + d1, l), (along + d1, h), (along + d0, h)])
        spots = [((k + w0) * u, (k + w1) * u) for k in range(count) for w0, w1 in wins] if count else []
        if not spots: wall(0, L, y0, y0 + f * floors); along += L; continue
        shut = lambda d, y: any(math.hypot(P(d, 0)[0] - q[0], P(d, 0)[2] - q[1]) < q[2] for q in doors) and y < 1.3
        edge = y0
        for k in range(floors):
            lo, hi = y0 + f * (k + sill), y0 + f * (k + head); wall(0, L, edge, lo); edge = hi; last = 0
            for j, (d0, d1) in enumerate(spots):
                if shut((d0 + d1) / 2, lo): continue
                wall(last, d0, lo, hi); last = d1; made += 1
                face(pane, [P(d0, lo, deep), P(d1, lo, deep), P(d1, hi, deep), P(d0, hi, deep)], [((room + j) % 97, k), ((room + j) % 97 + 1, k), ((room + j) % 97 + 1, k + 1), ((room + j) % 97, k + 1)])
                face('reveal', [P(d0, lo), P(d1, lo), P(d1, lo, deep), P(d0, lo, deep)]); face('reveal', [P(d0, hi, deep), P(d1, hi, deep), P(d1, hi), P(d0, hi)])
                face('reveal', [P(d0, lo, deep), P(d0, hi, deep), P(d0, hi), P(d0, lo)]); face('reveal', [P(d1, lo), P(d1, hi), P(d1, hi, deep), P(d1, lo, deep)])
            wall(last, L, lo, hi)
        wall(0, L, edge, y0 + f * floors); along += L; room += len(spots)
    return made


def kit(put, frame, inside, far, poly, y, seed, count):
    """옥상 설비: 실외기, 냉각탑, 환기통, 배관"""
    rng = random.Random(seed); xs, zs = [p[0] for p in poly], [p[1] for p in poly]; longest = max(range(len(poly)), key=lambda i: math.dist(poly[i], poly[(i + 1) % len(poly)])); a, b = poly[longest], poly[(longest + 1) % len(poly)]
    L = math.dist(a, b); out = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); taken = []
    for _ in range(900):
        if len(taken) >= count: break
        p = (rng.uniform(min(xs), max(xs)), rng.uniform(min(zs), max(zs))); rim = min(math.dist(p, (q[0] + (poly[(i + 1) % len(poly)][0] - q[0]) * t / 12, q[1] + (poly[(i + 1) % len(poly)][1] - q[1]) * t / 12)) for i, q in enumerate(poly) for t in range(13))
        if not inside(poly, p) or rim < .30 or any(math.dist(p, q) < .52 for q in taken): continue
        taken.append(p); f = frame(p, out); kind = len(taken) % 4
        if kind == 0: tube(put, 'silver', f, 0, 0, .15, .17, y, y + .22, 10); tube(put, 'grey', f, 0, 0, .13, .13, y + .22, y + .24, 10)
        elif kind == 3: tube(put, 'silver', f, 0, 0, .05, .05, y, y + .20); tube(put, 'silver', f, 0, 0, .085, .02, y + .20, y + .26)
        else:
            box(put, 'silver', f, -.21, .21, -.13, .13, y + .03, y + .22); box(put, 'grey', f, -.19, .19, -.11, .11, y, y + .03)
            for k in (-.1, .1): tube(put, 'grey', f, k, 0, .075, .075, y + .22, y + .235)
            for k in range(3): box(put, 'grey', f, -.18, .18, .13, .134, y + .07 + k * .045, y + .085 + k * .045)
    for p, q in zip(taken, taken[1:]):                          # 배관은 직각으로 꺾어 잇는다
        f = frame(p, out); da, dd = (q[0] - p[0]) * out[1] - (q[1] - p[1]) * out[0], (q[0] - p[0]) * out[0] + (q[1] - p[1]) * out[1]
        if math.hypot(da, dd) > 1.5: continue
        box(put, 'steel', f, min(0, da), max(0, da), -.012, .012, y + .02, y + .045); box(put, 'steel', f, da - .012, da + .012, min(0, dd), max(0, dd), y + .02, y + .045)


def entrance(put, f, grand=False):
    """현관: 유리문과 옆 유리, 손잡이, 처마등이 달린 캐노피와 두 단 바닥"""
    box(put, 'stone', f, -.86, .86, -.05, .78, 0, .022)
    for a in (-.80, -.58, .58, .80): box(put, 'trim', f, a - .025, a + .025, -.08, .09, 0, 1.10)
    box(put, 'trim', f, -.825, .825, -.08, .09, .98, 1.12)
    for a0, a1 in ((-.775, -.605), (.605, .775)): put('pane', [f(a0, .04, .06), f(a1, .04, .06), f(a1, .04, .98), f(a0, .04, .98)], None, [(3, 1), (4, 1), (4, 2), (3, 2)]); box(put, 'trim', f, a0, a1, -.02, .07, 0, .06)
    put('door', [f(-.555, .05, 0), f(.555, .05, 0), f(.555, .05, .98), f(-.555, .05, .98)], None, [(-.54, 0), (.54, 0), (.54, .98), (-.54, .98)])
    for a in (-.05, .05): box(put, 'steel', f, a - .008, a + .008, .06, .085, .30, .62)
    if grand:                                                   # 과천: 배 밑처럼 비스듬히 깎인 청록빛 큰 처마
        lo = [f(a, d, y) for a, d, y in ((-.60, .02, 1.14), (.60, .02, 1.14), (.60, .62, 1.14), (-.60, .62, 1.14))]; hi = [f(a, d, y) for a, d, y in ((-.86, .02, 1.26), (.86, .02, 1.26), (.86, .92, 1.26), (-.86, .92, 1.26))]
        put('grey', lo, None); [put('timber', [lo[i], lo[j], hi[j], hi[i]][::-1], None) for i, j in ((0, 1), (1, 2), (2, 3), (3, 0))]
        box(put, 'jade', f, -.86, .86, .0, .92, 1.26, 1.44); [box(put, 'steel', f, a - .006, a + .006, .92, .926, 1.26, 1.44) for a in (-.82, .82)]; front, base = .93, 1.26
        for a in (-.66, .66): box(put, 'pink', f, a - .06, a + .06, .50, .62, 0, 1.2)
    else:
        box(put, 'trim', f, -.84, .84, -.05, .66, 1.12, 1.17); box(put, 'steel', f, -.85, .85, .655, .67, 1.11, 1.18); front, base = .612, 1.18
        box(put, 'trim', f, -.80, .80, .50, .60, 1.17, 1.42)
        for a in (-.72, .72): tube(put, 'steel', f, a, .56, .022, .022, 0, 1.12)
    for a in (-.42, 0, .42): put('lume', [f(a - .06, .28, 1.108 if not grand else 1.137), f(a - .06, .40, 1.108 if not grand else 1.137), f(a + .06, .40, 1.108 if not grand else 1.137), f(a + .06, .28, 1.108 if not grand else 1.137)][::-1], None)
    return front, base


def car(put, f, paint):
    """세워 둔 승용차"""
    body = [(-.54, .11), (-.54, .24), (-.40, .275), (.10, .285), (.42, .245), (.55, .20), (.55, .11)]; W = .225
    for k in (-1, 1): put(paint, [f(k * W, d, y) for d, y in body][::k], None)
    for (d0, y0), (d1, y1) in zip(body, body[1:]): put(paint, [f(-W, d0, y0), f(-W, d1, y1), f(W, d1, y1), f(W, d0, y0)], None)
    low, high = [(-.42, .275), (.16, .28)], [(-.26, .41), (.02, .415)]; N, M = W - .015, W - .06
    put(paint, [f(-M, -.26, .41), f(-M, .02, .415), f(M, .02, .415), f(M, -.26, .41)], None)
    put('glass', [f(-N, .16, .28), f(N, .16, .28), f(M, .02, .415), f(-M, .02, .415)], None); put('glass', [f(N, -.42, .275), f(-N, -.42, .275), f(-M, -.26, .41), f(M, -.26, .41)], None)
    for k in (-1, 1): put('glass', [f(k * N, -.42, .275), f(k * N, .16, .28), f(k * M, .02, .415), f(k * M, -.26, .41)][::-k], None)
    for d in (-.33, .34):
        for k in (-1, 1):
            ring = [f(k * (W + .008), d + .085 * math.sin(i * math.tau / 10), .085 + .085 * math.cos(i * math.tau / 10)) for i in range(10)]; put('black', ring[::k], None); hub = [f(k * (W + .012), d + .045 * math.sin(i * math.tau / 6), .085 + .045 * math.cos(i * math.tau / 6)) for i in range(6)]; put('silver', hub[::k], None)
            inner = [f(k * (W - .07), d + .085 * math.sin(i * math.tau / 10), .085 + .085 * math.cos(i * math.tau / 10)) for i in range(10)]; [put('black', [ring[i], ring[(i + 1) % 10], inner[(i + 1) % 10], inner[i]][::-k], None) for i in range(10)]
    for k in (-1, 1): box(put, 'white', f, k * .16 - .045, k * .16 + .045, .548, .556, .16, .20); box(put, 'red', f, k * .17 - .04, k * .17 + .04, -.547, -.541, .18, .22)
    box(put, 'white', f, -.07, .07, -.547, -.541, .125, .155)


def boulder(put, at, r, seed):
    """화강암 바위: 모난 덩어리를 여러 평면으로 깎는다"""
    rng = random.Random(seed); cuts = [(rng.uniform(0, math.tau), rng.uniform(-.5, 1.1), rng.uniform(.62, .92)) for _ in range(11)]; n, m = 12, 7; P = []
    for j in range(m + 1):
        e = -math.pi / 2 + j / m * math.pi
        for i in range(n):
            a = i / n * math.tau; v = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); k = 1
            for ca, ce, far in cuts: dot = v[0] * math.cos(ca) * math.cos(ce) + v[1] * math.sin(ce) + v[2] * math.sin(ca) * math.cos(ce); k = min(k, far / dot) if dot > .1 else k
            P.append((at[0] + v[0] * r * k * 1.1, at[1] + v[1] * r * k * .95, at[2] + v[2] * r * k))
    for j in range(m):
        for i in range(n):
            q = [P[j * n + i], P[(j + 1) * n + i], P[(j + 1) * n + (i + 1) % n], P[j * n + (i + 1) % n]]; put('granite', q[:2] + q[2:3] if j == 0 else q[:2] + q[3:] if j == m - 1 else q, None)


def summit(put, frame, tiled, S):
    """관악산 꼭대기: 송신탑 둘, 기상 레이더의 둥근 지붕, 벼랑 위 연주대"""
    x, z, y = S['mast']; f = frame((x, z), (0, 1)); box(put, 'stone', f, -.42, .42, -.22, .22, y - .5, y + .16); box(put, 'silver', f, .0, .36, -.16, .16, y + .16, y + .40)
    for a, tall, w in ((-.22, 1.75, .085), (.16, 1.25, .06)):   # 네 기둥에 가새를 엮은 철탑
        b = y + (.16 if a < 0 else .40); N = 7
        leg = lambda k, t: (a + (1 if k in (0, 1) else -1) * w * (1 - .72 * t), (1 if k in (1, 2) else -1) * w * (1 - .72 * t), b + tall * t)
        for k in range(4):
            solid(put, 'mast', sculpt.limb([(leg(k, 0)[0], leg(k, 0)[2], leg(k, 0)[1]), (leg(k, 1)[0], leg(k, 1)[2], leg(k, 1)[1])], [.009, .006], 4), f)
            for j in range(N): p, q = leg(k, j / N), leg((k + 1) % 4, (j + 1) / N); solid(put, 'mast' if j % 2 else 'red', sculpt.limb([(p[0], p[2], p[1]), (q[0], q[2], q[1])], [.005, .005], 3), f)
        tube(put, 'white', f, a, 0, .012, .008, b + tall, b + tall + .42, 5)
        for t, side in ((.55, 1), (.72, -1), (.86, 1)): tube(put, 'white', f, a + side * w * .6, w * .8, .045, .045, b + tall * t, b + tall * t + .07, 8)
    x, z, y = S['dome']; f = frame((x, z), (0, 1)); tube(put, 'stone', f, 0, 0, .30, .28, y - .5, y + .30, 12); tube(put, 'white', f, 0, 0, .20, .20, y + .30, y + .42, 12); solid(put, 'dome', sculpt.ball((0, y + .64, 0), .29), f)
    x, z, low, top = S['shrine']; f = frame((x, z), (0, 1))
    for k in range(5): e = .10 * (1 - k / 5); box(put, 'ashlar', f, -.52 - e, .52 + e, -.40 - e, .40 + e, low - .1 + (top + .1 - low) * k / 5, low - .1 + (top + .1 - low) * (k + 1) / 5)
    for a in (-.32, -.11, .11, .32):
        for d in (-.20, .20): tube(put, 'pillar', f, a, d, .022, .022, top, top + .36, 6, False)
    box(put, 'dancheong', f, -.30, .30, -.17, .17, top, top + .33); [box(put, 'timber', f, a - .07, a + .07, .17, .176, top + .02, top + .26) for a in (-.2, 0, .2)]; box(put, 'dancheong', f, -.35, .35, -.23, .23, top + .30, top + .36); tiled(x, z, .32, .22, top + .36, .28, .16, .07)
    for a in range(9): tube(put, 'steel', f, -.5 + a * .125, .38, .006, .006, top, top + .14, 4, False)
    box(put, 'steel', f, -.5, .5, .376, .384, top + .13, top + .142)
