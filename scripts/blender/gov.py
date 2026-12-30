"""정부청사 섬 셋(세종·과천·서울). 건물 윤곽은 OpenStreetMap(ODbL)의 실제 윤곽을 1/20로 줄인 <섬>-layout.json이다.
한 칸은 20m, x는 동쪽, z는 남쪽. <섬>-far.glb는 멀리서 보는 모습, <섬>-island.glb는 다가갔을 때의 모습.
실행: blender -b -P scripts/blender/gov.py -- sejong|gwacheon|seoul
재질 이름은 src/gov-island.js가 알아본다: wall(uv=둘레, 높이) · tower · panel · fins · grid · plan(위에서 본 그림) · trim · deck · sand · book · tree · pine · shrub · hill · gold …"""
import json, math, os, sys
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import gov_parts as detail, gov_sculpt as sculpt
ISLE = sys.argv[sys.argv.index('--') + 1]
D = json.load(open(os.path.join(HERE, ISLE + '-layout.json')))
SPAN = D.get('span', 80); FLAT = D.get('flat', ('gym', 'center', '16', '17', 'smes'))        # FLAT: 사람이 오르지 않는 지붕
parts = {}


def beam(q):
    """단청의 uv. 긴 부재에는 머리초 무늬를 알맞은 횟수로 되풀이하고, 짧은 부재 끝에는 꽃을 하나 둔다(gov_surfaces.py의 마지막 장)."""
    if len(q) != 4: return None
    a, b = math.dist(q[0], q[1]), math.dist(q[1], q[2]); long, short = max(a, b), max(min(a, b), 1e-6)
    times, low, high = (max(1, round(long / short / 4)), .004, .496) if long > short * 2 else (1, .504, .996)
    u, v = (0, times), (1 - low, 1 - high)
    return [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])] if a >= b else [(u[0], v[0]), (u[0], v[1]), (u[1], v[1]), (u[1], v[0])]


def put(kind, verts, face, uv=None):
    V, F, U = parts.setdefault(kind, ([], [], []))
    base = len(V); V.extend(verts)
    if kind == 'dancheong' and not uv: uv = beam(verts)
    F.append([base + i for i in range(len(verts))]); U.append(uv or [(0, 0)] * len(verts))


dab = detail.brush(put)


def plan(p): return (p[0] / SPAN + .5, .5 - p[1] / SPAN)       # Blender의 v는 아래에서 위로


def offset(poly, d):
    """바깥(+)이나 안(-)으로 옮긴 윤곽. 둘레는 시계 방향이든 반대든 넓이로 가린다."""
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); s = 1 if area > 0 else -1
    out = []
    for i in range(n):
        a, b, c = poly[i - 1], poly[i], poly[(i + 1) % n]
        e = []
        for p, q in ((a, b), (b, c)):
            dx, dz = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dz) or 1; e.append((dz / L * s, -dx / L * s))
        mx, mz = e[0][0] + e[1][0], e[0][1] + e[1][1]; k = max(.45, (mx * mx + mz * mz) / 2)
        out.append((b[0] + mx / k * d, b[1] + mz / k * d))
    return out


def cap(kind, poly, y, up=True):
    pts = [(p[0], y, p[1]) for p in poly]
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    if (area > 0) == up: pts.reverse(); poly = poly[::-1]
    put(kind, pts, None, [plan(p) for p in poly])


def skirt(kind, low, high, y0, y1, start=0):
    """두 윤곽을 잇는 옆면. uv는 (둘레 길이, 높이)"""
    n = len(low); area = sum(low[i][0] * low[(i + 1) % n][1] - low[(i + 1) % n][0] * low[i][1] for i in range(n)); along = start
    for i in range(n):
        j = (i + 1) % n; L = math.dist(low[i], low[j])
        q = [(low[i][0], y0, low[i][1]), (low[j][0], y0, low[j][1]), (high[j][0], y1, high[j][1]), (high[i][0], y1, high[i][1])]
        uv = [(along, y0), (along + L, y0), (along + L, y1), (along, y1)]
        if area > 0: q.reverse(); uv.reverse()
        put(kind, q, None, uv); along += L


def slab(kind, poly, y0, y1, out, back=.0):
    a, b = offset(poly, out), offset(poly, back)
    skirt(kind, a, a, y0, y1)
    for low, high, y in ((b, a, y0), (a, b, y1)): skirt(kind, low, high, y, y + 1e-4)


def inside(poly, p):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c


def far(poly, p):
    best = 1e9
    for i in range(len(poly)):
        a, b = poly[i - 1], poly[i]; dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
        best = min(best, math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz))
    return 0 if inside(poly, p) else best


def frame(at, out): return lambda a, d, y: (at[0] + out[1] * a + out[0] * d, y, at[1] - out[0] * a + out[1] * d)


def crate(kind, put_at, a0, a1, d0, d1, y0, y1, flat=False):
    c = [put_at(a, d, y) for y in (y0, y1) for a, d in ((a0, d0), (a1, d0), (a1, d1), (a0, d1))]
    for q in ((4, 7, 6, 5), (0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        v = [c[i] for i in q]; put(kind, v, None, [plan((p[0], p[2])) for p in v] if flat else None)


ROOFS = [b for b in D['buildings'] if b['id'] not in FLAT]
OPEN = [b['poly'] for b in D['bridges']]
for st in D['stairs']:
    f = frame(st['at'], st['out']); OPEN.append([(p[0], p[2]) for p in (f(-st['half'], -.3, 0), f(st['half'], -.3, 0), f(st['half'], .3, 0), f(-st['half'], .3, 0))])


def parapet(b, h, rim):
    """옥상 난간벽. 구름다리와 계단이 닿는 곳, 이웃 청사와 붙은 곳은 터 둔다."""
    poly = b['poly']; n = len(poly); inner, outer = offset(poly, -.07), offset(poly, .035)
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    gaps = OPEN + [o['poly'] for o in ROOFS if o is not b] if b in ROOFS else []
    for i in range(n):
        j = (i + 1) % n; count = max(1, math.ceil(math.dist(poly[i], poly[j]) / .16)) if gaps else 1
        mix = lambda q, t: (q[i][0] + (q[j][0] - q[i][0]) * t, q[i][1] + (q[j][1] - q[i][1]) * t)
        for k in range(count):
            t0, t1 = k / count, (k + 1) / count
            if any(far(g, mix(poly, (t0 + t1) / 2)) < .12 for g in gaps): continue
            o0, o1, i0, i1 = mix(outer, t0), mix(outer, t1), mix(inner, t0), mix(inner, t1); lo, hi = h - .10, h + rim
            P = lambda q, y: (q[0], y, q[1])
            for q in ([P(o0, lo), P(o1, lo), P(o1, hi), P(o0, hi)], [P(o0, hi), P(o1, hi), P(i1, hi), P(i0, hi)], [P(i0, hi), P(i1, hi), P(i1, h), P(i0, h)],
                      [P(o0, lo), P(o0, hi), P(i0, hi), P(i0, lo)], [P(o1, hi), P(o1, lo), P(i1, lo), P(i1, hi)]):
                put('trim', q[::-1] if area > 0 else q, None)


def fins(poly, y0, y1, pitch, wide, deep, twin=0):
    """벽에 붙어 선 세로 기둥. twin이 있으면 두 개씩 짝을 짓는다."""
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); s = 1 if area > 0 else -1
    for i in range(n):
        a, c = poly[i], poly[(i + 1) % n]; L = math.dist(a, c)
        if L < .3: continue
        t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L); o = (t[1] * s, -t[0] * s); count = max(1, round(L / pitch))
        for k in range(count + 1):
            for shift in ((-twin, twin) if twin else (0,)):
                d = min(L - wide, max(wide, k * L / count + shift)); at = (a[0] + t[0] * d, a[1] + t[1] * d)
                quad = [(at[0] + t[0] * p - o[0] * .02 * q + o[0] * deep * (1 - q), at[1] + t[1] * p - o[1] * .02 * q + o[1] * deep * (1 - q)) for p, q in ((-wide, 1), (wide, 1), (wide, 0), (-wide, 0))]
                skirt('trim', quad, quad, y0, y1); cap('trim', quad, y1)


def styled(b, fine):
    """과천·서울 청사. 모습은 실제 사진을 보고 맞췄다. 가까이서는 창을 실제로 파고, 멀리서는 그림으로 대신한다."""
    poly, h, style = b['poly'], b['height'], b['style']; f = h / b['floors']; near = [(d['x'], d['z'], 1.0) for d in D['doors']]
    top = lambda y: cap('plan', poly, y); gear = lambda q, y, count: detail.kit(dab, frame, inside, far, q, y, len(b['id']) * 7 + b['floors'], count)
    front = lambda kind, y, storeys, unit, wins, sill, head, deep: detail.facade(dab, kind, poly, y, f, storeys, unit, wins, sill, head, deep, near)
    if style == 'panel':                                        # 과천: 분홍빛 석재 판에 작은 창, 맨 아래층은 기둥 사이 유리
        attic = offset(poly, -.75); top(h); skirt('stone', attic, attic, h, h + .30); cap('plan', attic, h + .30)
        if not fine: skirt('panel', poly, poly, 0, h); return
        front('pink', f, b['floors'] - 1, .30, ((.12, .42), (.58, .88)), .30, .78, .040); front('pink', 0, 1, .62, ((.10, .90),), .06, .94, .16)
        slab('pink', poly, h - .02, h + .12, .03, -.10); slab('stone', poly, f - .03, f + .03, .035); slab('stone', poly, 0, .05, .04); gear(attic, h + .30, 7)
        corner = offset(poly, -.40)
        for p in corner[:2]: detail.tube(dab, 'steel', frame(p, (0, 1)), 0, 0, .012, .006, h, h + .9, 5)
    elif style == 'fins':                                       # 서울 본관: 검은 유리벽 위로 흰 기둥이 짝지어 솟는다
        attic = offset(poly, -.55); top(h); lobby = f * 1.9
        skirt('fins', poly, poly, lobby if fine else 0, h); fins(poly, lobby if fine else .02, h + .30, .52, .035 if fine else .06, .17, .062 if fine else 0)
        skirt('deck', attic, attic, h, h + .34); cap('deck', attic, h + .34)
        if not fine: return
        back = offset(poly, -.10); detail.facade(dab, 'stone', back, 0, lobby, 1, .52, ((.08, .92),), .05, .95, .05, near); fins(poly, 0, lobby, 1.04, .055, .02)       # 필로티 로비
        for k in range(3, b['floors']): slab('deck', poly, f * k - .022, f * k + .022, .045)
        slab('trim', poly, h - .06, h + .06, .19); slab('trim', poly, lobby - .03, lobby + .10, .21); under = offset(poly, .21); slab('trim', poly, h + .24, h + .32, .19, -.06)
        gear(attic, h + .34, 9); p = attic[0]; q = attic[len(attic) // 2]; m = ((p[0] * 2 + q[0]) / 3, (p[1] * 2 + q[1]) / 3)
        g = frame(m, (0, 1)); crate('stone', g, -.35, .35, -.3, .3, h + .34, h + .62); detail.tube(dab, 'mast', g, 0, 0, .03, .012, h + .62, h + 1.75, 6); [detail.tube(dab, 'red', g, 0, 0, .034 - .005 * k, .034 - .005 * k, h + .85 + k * .3, h + .92 + k * .3, 6) for k in range(3)]
    elif style == 'grid':                                       # 별관(외교부): 흰 격자벽에 네모 창, 꼭대기는 바깥으로 비스듬히 벌어진다
        lift = h - f * 1.7; inner = offset(poly, -.10)
        if fine: front('white', 0, b['floors'] - 2, .27, ((.17, .83),), .20, .82, .055); skirt('white', poly, poly, f * (b['floors'] - 2), lift)
        else: skirt('grid', poly, poly, 0, lift)
        skirt('fins', inner, inner, lift, h); cap('trim', poly, lift); fins(inner, lift, h, .36, .05, .10)
        crown = offset(poly, .20); skirt('trim', poly, crown, h - .06, h + .12); skirt('trim', crown, crown, h + .12, h + .20); rim = offset(poly, .06); skirt('trim', crown, rim, h + .20, h + .201); skirt('trim', rim[::-1], rim[::-1], h + .02, h + .20); cap('plan', rim, h + .02)
        if fine: slab('trim', poly, f * 2 - .03, f * 2 + .04, .05); gear(poly, h + .02, 5)
    elif style == 'hall':                                       # 세종문화회관: 굵은 기둥이 위로 갈수록 넓어지는 처마를 받친다
        eave, wide = offset(poly, .16), offset(poly, .42); attic = offset(poly, -.9)
        if fine: front('stone', 0, b['floors'] - 1, .78, ((.16, .84),), .10, .90, .05); skirt('stone', poly, poly, f * (b['floors'] - 1), h)
        else: skirt('stone', poly, poly, 0, h)
        skirt('trim', eave, wide, h - .30, h - .04); skirt('trim', wide, wide, h - .04, h + .22); cap('trim', eave, h - .30, False); cap('plan', wide, h + .22)
        skirt('stone', attic, attic, h + .2, h + .62); cap('trim', attic, h + .62)
        if not fine: return
        fins(poly, 0, h - .30, .78, .075, .17); slab('trim', wide, h + .02, h + .06, .015); slab('trim', wide, h + .18, h + .25, .02, -.06); slab('trim', attic, h + .58, h + .66, .06); fins(attic, h + .24, h + .58, .36, .03, .04); gear(attic, h + .62, 6)
        slab('stone', poly, 0, .04, .34); slab('stone', poly, .04, .08, .24)
    elif style == 'tower':                                      # 유리벽 건물: 층띠와 세로 살을 실제로 붙인다
        skirt('tower', poly, poly, 0, h); top(h); slab('trim', poly, h - .05, h + .12, .05, -.10)
        if fine:
            for k in range(1, b['floors']): slab('trim', poly, f * k - .03, f * k + .025, .05)
            fins(poly, .05, h - .05, .60, .016, .045); gear(offset(poly, -.35), h, 8)
    else:
        if fine: front('white', 0, b['floors'], .34, ((.16, .84),), .26, .80, .045)
        else: skirt('wall', poly, poly, 0, h)
        top(h); slab('trim', poly, h - .05, h + .12, .05, -.10)
        if fine:
            for k in range(1, b['floors']): slab('trim', poly, f * k - .02, f * k + .02, .025)
            gear(poly, h, 4)


def tiled(cx, cz, half, deep, y, rise, over, lift, fine=True):
    """기와지붕 한 채. 처마 끝이 들리고 용마루로 모인다."""
    N, R = 16, 5; ridge = half - deep * .55
    def at(side, i, r):                                         # r 0 처마 → 1 용마루
        t = i / N * 2 - 1; k = r / R; sag = k ** 1.35
        x = t * ((half + over) * (1 - k) + ridge * k); z = side * (deep + over) * (1 - k); return (cx + x, y + rise * sag + lift * abs(t) ** 3.5 * (1 - k) ** 2, cz + z)
    for side in (-1, 1):
        for i in range(N):
            for r in range(R):
                q = [at(side, i, r), at(side, i + 1, r), at(side, i + 1, r + 1), at(side, i, r + 1)]; q = q if side > 0 else q[::-1]
                run = [(p[0] - cx, r + j) for p, j in zip(q, (0, 0, 1, 1) if side > 0 else (1, 1, 0, 0))]; put('tile', q, None, run)
                if r == 0: v = [(p[0], p[1] - .07, p[2]) for p in q]; put('dancheong', v[::-1], None)
            a, b = at(side, i, 0), at(side, i + 1, 0); q = [(a[0], a[1] - .07, a[2]), (b[0], b[1] - .07, b[2]), b, a]; put('dancheong', q if side > 0 else q[::-1], None)
    for t in (0, N):                                            # 옆 지붕(합각)
        for r in range(R):
            q = [at(1, t, r), at(-1, t, r), at(-1, t, r + 1), at(1, t, r + 1)]; put('tile', q if t else q[::-1], None, [(p[2] - cz, r + j) for p, j in zip(q if t else q[::-1], (0, 0, 1, 1) if t else (1, 1, 0, 0))])
    if fine:
        big = half > 1
        for side in (-1, 1):
            for i in (0, N):                                    # 추녀마루와 그 위의 잡상
                line = [at(side, i, r) for r in range(R + 1)]; detail.solid(dab, 'ridge', sculpt.limb([(p[0], p[1] + .02, p[2]) for p in line], [.030 if big else .015] * len(line), 6), lambda x, z, y: (x, y, z))
                if big:
                    for k in range(5):
                        t = .12 + k * .13; r = int(t); p, q = line[r], line[r + 1]; m = [p[j] + (q[j] - p[j]) * (t - r) for j in range(3)]
                        detail.solid(dab, 'black', sculpt.rings([(m[0], m[1] + .03, m[2], .011, .011), (m[0], m[1] + .058, m[2], .012, .012), (m[0], m[1] + .070, m[2], .006, .006), (m[0], m[1] + .082, m[2], .010, .010), (m[0], m[1] + .098, m[2], .001, .001)], 6))
            if big:
                count = round((half + over) * 2 / .085)
                for i in range(count):                          # 서까래 끝: 초록 바탕에 흰 점
                    t = (i + .5) / count * N; k = int(t); p, q = at(side, k, 0), at(side, k + 1, 0); x, y1, z = [p[j] + (q[j] - p[j]) * (t - k) for j in range(3)]; g = frame((x, z), (0, side))
                    if abs(x - cx) > half + .10: continue
                    crate('dancheong', g, -.018, .018, -.34, .012, y1 - .125, y1 - .085); dab('white', [g(-.010, .0125, y1 - .115), g(.010, .0125, y1 - .115), g(.010, .0125, y1 - .095), g(-.010, .0125, y1 - .095)], None)
    f = frame((cx, cz), (0, 1)); crate('ridge', f, -ridge - .05, ridge + .05, -.05, .05, y + rise - .03, y + rise + .10)
    for s in (-1, 1): crate('ridge', f, min(s * ridge, s * (ridge + .12)), max(s * ridge, s * (ridge + .12)), -.06, .06, y + rise, y + rise + .24)


def letters(x0, y0, x1, y1):
    """글씨판(src/gov-island.js의 512칸 그림)에서 쓸 자리"""
    return [(x0 / 512, 1 - y1 / 512), (x1 / 512, 1 - y1 / 512), (x1 / 512, 1 - y0 / 512), (x0 / 512, 1 - y0 / 512)]


def palace(fine):
    """광화문: 무지개문 셋이 뚫린 돌 축대 위에 두 층 문루. 문은 사람 크기에 맞춰 실제보다 크게 지었다."""
    G = D['gate']; cx, cz = G['at']; f = frame((cx, cz), (0, 1)); half, deep, base = G['half'], G['deep'], G['base']
    # frame에서 a는 +x, d는 +z
    holes = sorted((a - w, a + w) for a, w in G['arches']); edges = [-half] + [v for h in holes for v in h] + [half]
    for a0, a1 in zip(edges[::2], edges[1::2]): crate('ashlar', f, a0, a1, -deep, deep, 0, base)
    for a, w in G['arches']:
        spring = G['arch'] - w * .8; N = 10; arc = [(a - w * math.cos(k / N * math.pi), spring + w * .8 * math.sin(k / N * math.pi)) for k in range(N + 1)]
        for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
            for d, turn in ((deep, 1), (-deep, -1)): put('ashlar', [f(x0, d, y0), f(x1, d, y1), f(x1, d, base), f(x0, d, base)][::turn], None)
            put('ashlar', [f(x0, deep, y0), f(x0, -deep, y0), f(x1, -deep, y1), f(x1, deep, y1)], None)
        put('ashlar', [f(a - w, deep, base), f(a + w, deep, base), f(a + w, -deep, base), f(a - w, -deep, base)], None)
    crate('ashlar', f, -half - .04, half + .04, -deep - .04, deep + .04, base, base + .07)
    for d in (deep, -deep):                                     # 여장: 검은 벽돌에 흰 무늬판
        lo, hi = min(d, d * .93), max(d, d * .93); detail.box(dab, 'grey', f, -half, half, lo, hi, base + .07, base + .24); crate('ridge', f, -half - .02, half + .02, lo - .015, hi + .015, base + .24, base + .27)
        if fine:
            for k in range(9): a = -half + .28 + k * (2 * half - .56) / 8; crate('ridge', f, a - .13, a + .13, lo - .01, hi + .01, base + .10, base + .21); detail.box(dab, 'grey', f, a - .035, a + .035, lo - .014, hi + .014, base + .13, base + .18)
    if fine:
        for a, w in G['arches']:                                # 무지개문 둘레의 홍예돌과 열어 둔 붉은 문짝
            spring = G['arch'] - w * .8; N = 14; ring = lambda k, r: (a - (w + r) * math.cos(k / N * math.pi), spring + (w * .8 + r) * math.sin(k / N * math.pi))
            for side in (-1, 1):
                d = side * (deep + .03)
                for k in range(N):
                    e = .06; q = [ring(k + e, 0), ring(k + 1 - e, 0), ring(k + 1 - e, .11), ring(k + e, .11)]; v = [f(p[0], d, p[1]) for p in q]; put('trim', v if side > 0 else v[::-1], None)
                    for i, j_ in ((2, 3), (1, 2), (3, 0), (0, 1)): c = [f(q[i][0], d, q[i][1]), f(q[j_][0], d, q[j_][1]), f(q[j_][0], side * deep, q[j_][1]), f(q[i][0], side * deep, q[i][1])]; put('trim', c[::-1] if side > 0 else c, None)
            for k in (-1, 1):
                x0, x1 = sorted((a + k * (w - .005), a + k * (w - .045))); detail.box(dab, 'crimson', f, x0, x1, -deep * .75, -deep * .05, 0, spring + .1)
                for y in (.18, .45, .72): detail.box(dab, 'black', f, x0 - .004, x1 + .004, -deep * .75, -deep * .05, y, y + .035)
        for k in (-1, 1):                                       # 모서리의 돌짐승과 물 빼는 이무깃돌
            detail.solid(dab, 'granite', sculpt.ball((cx + k * (half - .1), base + .34, cz + deep - .08), (.07, .09, .09))); detail.solid(dab, 'granite', sculpt.ball((cx + k * (half - .1), base + .43, cz + deep - .02), .055))
        for a in (-1.9, -.73, .73, 1.9): crate('stone', f, a - .045, a + .045, deep, deep + .15, base - .13, base - .04)
    y = base + .07
    for k, (w, d, tall, rise, over) in enumerate(((half * .80, deep * .66, .52, .50, .34), (half * .70, deep * .50, .36, .62, .34))):
        crate('pillar', f, -w + .06, w - .06, -d + .06, d - .06, y, y + tall)
        n = 7
        for i in range(n):
            a = -w + .05 + (2 * w - .1) * i / (n - 1)
            for side in (-1, 1): detail.tube(dab, 'pillar', f, a, side * d, .036, .034, y, y + tall, 10 if fine else 4, False)
        crate('dancheong', f, -w - .05, w + .05, -d - .05, d + .05, y + tall - .09, y + tall)
        if fine:
            for i in range(n - 1):                              # 기둥 사이의 창호와 난간
                a0, a1 = [-w + .05 + (2 * w - .1) * (i + e) / (n - 1) for e in (0, 1)]
                for side in (-1, 1):
                    for m in range(3):
                        b0 = a0 + .05 + (a1 - a0 - .1) * m / 3; b1 = b0 + (a1 - a0 - .1) / 3 - .02; lo, hi = sorted((side * (d - .06), side * (d - .045))); detail.box(dab, 'green', f, b0, b1, lo, hi, y + .10, y + tall - .11); lo, hi = sorted((side * (d - .05), side * (d - .038)))
                        for e in range(1, 4): x = b0 + (b1 - b0) * e / 4; detail.box(dab, 'timber', f, x - .004, x + .004, lo, hi, y + .13, y + tall - .13)
                    lo, hi = sorted((side * (d + .055), side * (d + .07))); detail.box(dab, 'crimson', f, a0, a1, lo, hi, y + .11, y + .125)
            wide = round(2 * w / .17); side_n = round(2 * d / .17)      # 공포: 처마를 받치는 짜임
            for g, span_, count in ((frame((cx, cz + d), (0, 1)), w, wide), (frame((cx, cz - d), (0, -1)), w, wide), (frame((cx + w, cz), (1, 0)), d, side_n), (frame((cx - w, cz), (-1, 0)), d, side_n)):
                for i in range(count + 1):
                    a = -span_ + 2 * span_ * i / count
                    for k_, (reach, up) in enumerate(((.07, .0), (.13, .05), (.19, .10))): crate('dancheong', g, a - .022, a + .022, 0, reach, y + tall - .10 + up, y + tall - .055 + up)
                    detail.box(dab, 'azure' if i % 2 else 'crimson', g, a - .012, a + .012, .19, .205, y + tall, y + tall + .035)
        tiled(cx, cz, w, d, y + tall, rise, over, .16, fine); y += tall + rise * .62
    front = deep * .50 + .30; v = [f(-.30, front, base + .98), f(.30, front, base + .98), f(.30, front + .08, base + 1.22), f(-.30, front + .08, base + 1.22)]; put('plaque', v, None, letters(0, 0, 384, 154))
    for (x0, z0), (x1, z1), a in ((G['wall'][0], (cx - half, cz), 0), ((cx + half, cz), G['wall'][1], 1)):       # 양쪽으로 이어지는 궁궐 담
        g = frame(((x0 + x1) / 2, cz), (0, 1)); L = (x1 - x0) / 2; crate('ashlar', g, -L, L, -.10, .10, 0, G['wallHeight'])
        q = [(-L, -.20, G['wallHeight']), (L, -.20, G['wallHeight']), (L, 0, G['wallHeight'] + .16), (-L, 0, G['wallHeight'] + .16)]
        put('tile', [g(a, d, y) for a, d, y in q][::-1], None, [(a, y) for a, d, y in q][::-1]); q = [(a, -d, y) for a, d, y in q]; put('tile', [g(a, d, y) for a, d, y in q], None, [(a, y) for a, d, y in q])


def statue(who, kind):
    """멀리서 보는 동상. 가까운 모습은 statues.py가 만든 statues.glb다"""
    shape = json.load(open(os.path.join(HERE, 'statues-far.json')))[who]
    for f in shape['f']: put(kind, [shape['v'][i] for i in f], None)


def landmarks(fine):
    if 'gate' in D: palace(fine)
    if 'statue' in D:                                           # 세종대왕 동상: 비스듬한 돌 대좌에 앉아 책을 펴고 한 손을 들었다
        x, z = D['statue']['at']; f = frame((x, z), (0, 1)); sq = lambda a, d: [(x - a, z - d), (x + a, z - d), (x + a, z + d), (x - a, z + d)]
        skirt('stone', sq(.74, .74), sq(.74, .74), 0, .06); cap('stone', sq(.74, .74), .06); skirt('trim', sq(.68, .68), sq(.52, .52), .06, .66); cap('trim', sq(.52, .52), .66); skirt('stone', sq(.48, .48), sq(.48, .48), .66, .80); cap('stone', sq(.48, .48), .80)
        lean = lambda a, y: f(a, .68 - .16 * (y - .06) / .60 + .006, y); put('plaque', [lean(-.42, .24), lean(.42, .24), lean(.42, .46), lean(-.42, .46)], None, letters(0, 160, 384, 260))
        if not fine: statue('king', 'gold')
        if fine:                                                # 앞에 놓인 앙부일구와 혼천의
            for k in (-1, 1): detail.tube(dab, 'stone', f, k * .6, 1.7, .17, .14, 0, .26, 12)
            detail.solid(dab, 'bronze', sculpt.rings([(x - .6, .26, z + 1.7, .05, .05), (x - .6, .30, z + 1.7, .11, .11), (x - .6, .37, z + 1.7, .145, .145), (x - .6, .385, z + 1.7, .15, .15), (x - .6, .385, z + 1.7, .125, .125), (x - .6, .33, z + 1.7, .08, .08)], 16))
            for turn in range(3):
                hoop = []
                for a in range(17): c, s_ = .15 * math.cos(a * math.tau / 16), .15 * math.sin(a * math.tau / 16); hoop.append((x + .6 + (c if turn != 1 else s_ * .3), .46 + (s_ if turn != 2 else c * .35), z + 1.7 + (0 if turn == 0 else c if turn == 1 else s_)))
                detail.solid(dab, 'bronze', sculpt.limb(hoop, [.010] * 17, 5))
            detail.solid(dab, 'bronze', sculpt.ball((x + .6, .46, z + 1.7), .035)); detail.tube(dab, 'bronze', f, .6, 1.7, .05, .02, .26, .33)
    if 'admiral' in D:                                          # 충무공 이순신 장군상: 앞자락이 휘어 내려온 높은 돌 대좌, 거북선과 북 한 쌍
        x, z = D['admiral']; f = frame((x, z), (0, 1)); P = lambda a, d, y: f(a, d, y); H = 2.10
        crate('stone', f, -.80, .80, -.80, 1.28, 0, .05); crate('stone', f, -.70, .70, -.70, 1.18, .05, .10)
        side = [(-.42, .10), (-.36, H - .04), (-.36, H), (.36, H), (.36, H - .04), (.40, 1.10), (.45, .78), (.56, .60), (.74, .52), (1.02, .50), (1.02, .10)]
        for (d0, y0), (d1, y1) in zip(side, side[1:]): put('ashlar', [P(-.42, d0, y0), P(-.42, d1, y1), P(.42, d1, y1), P(.42, d0, y0)], None)
        back = side[:6]; foot = [(-.42, .10), (.40, 1.10), (.45, .78), (.56, .60), (.74, .52), (1.02, .50), (1.02, .10)]
        for k in (-1, 1): put('ashlar', [P(k * .42, d, y) for d, y in back][::k], None); put('ashlar', [P(k * .42, d, y) for d, y in foot][::k], None)
        crate('stone', f, -.40, .40, -.38, .38, H, H + .035)
        put('plaque', [P(-.11, .407, 1.12), P(.11, .407, 1.12), P(.11, .3697, 2.02), P(-.11, .3697, 2.02)], None, letters(396, 0, 508, 512))
        sculpt.turtle_ship(put, (x, .50, z + .74), .56, fine)
        if not fine: statue('admiral', 'bronze')
        if fine:
            for k in (-1, 1):                                   # 옆면의 해전 부조와 앞의 북
                crate('bronze', f, min(k * .42, k * .435), max(k * .42, k * .435), -.28, .26, .72, 1.12)
                for i in range(5): detail.solid(dab, 'bronze', sculpt.ball((x + k * .44, .80 + .07 * (i % 3), z - .20 + i * .095), (.012, .035, .045)))
                detail.solid(dab, 'timber', sculpt.rings([(0, -.15, 0, .13, .13), (0, -.08, 0, .165, .165), (0, .08, 0, .165, .165), (0, .15, 0, .13, .13)], 14), lambda a, b, c: f(k * 1.0 + a, .55 + c, .26 + b))
                for d in (-.151, .151): detail.solid(dab, 'white', sculpt.rings([(0, d - .002, 0, .122, .122), (0, d + .002, 0, .122, .122)], 14), lambda a, b, c: f(k * 1.0 + a, .55 + c, .26 + b))
                crate('stone', f, k * 1.0 - .15, k * 1.0 + .15, .43, .67, 0, .10)
    for i, (x, z) in enumerate(D.get('guards', [])):            # 광화문 앞의 해태 한 쌍
        f = frame((x, z), (0, 1)); crate('ashlar', f, -.30, .30, -.40, .40, 0, .10); crate('ashlar', f, -.26, .26, -.36, .36, .10, .34); sculpt.haetae(put, (x, .34, z), .66, fine)
    if fine:
        for x, z, yaw, coat in D.get('soldiers', []): sculpt.soldier(dab, (x, 0, z), yaw, 'azure' if coat else 'crimson', .74)
        for x, z0, z1 in D.get('fences', []):                   # 월대의 돌난간
            f = frame((x, 0), (0, 1))
            for k in range(4): z = z0 + (z1 - z0) * k / 3; crate('trim', f, -.045, .045, z - .045, z + .045, 0, .24); detail.solid(dab, 'trim', sculpt.ball((x, .265, z), (.045, .04, .045)))
            crate('trim', f, -.028, .028, z0, z1, .15, .19); crate('trim', f, -.02, .02, z0, z1, .03, .10)
        for x, z, yaw, paint in D.get('cars', []): detail.car(dab, frame((x, z), (math.sin(yaw), math.cos(yaw))), ('white', 'black', 'silver', 'grey', 'navy', 'red')[paint])
        for x, z, yaw in D.get('benches', []):
            f = frame((x, z), (math.sin(yaw), math.cos(yaw))); [crate('stone', f, a - .04, a + .04, -.08, .08, 0, .14) for a in (-.24, .24)]; [detail.box(dab, 'timber', f, -.33, .33, d - .03, d + .03, .14, .165) for d in (-.07, 0, .07)]
        for x, z in D.get('planters', []):
            f = frame((x, z), (0, 1)); detail.tube(dab, 'stone', f, 0, 0, .14, .20, 0, .22, 14); detail.tube(dab, 'timber', f, 0, 0, .18, .18, .20, .205, 14); [blob('hedge', (x + a, .29, z + d), .10, .10, 7, 5, .1, n) for n, (a, d) in enumerate(((0, .06), (-.08, -.04), (.08, -.04)))]
        for x, z, yaw, tall, _ in D.get('flags', []):           # 깃대. 천은 자바스크립트가 단다
            f = frame((x, z), (math.sin(yaw), math.cos(yaw))); crate('stone', f, -.10, .10, -.10, .10, 0, .10); detail.tube(dab, 'steel', f, 0, 0, .018, .010, .10, tall, 8); detail.solid(dab, 'yellow', sculpt.ball((x, tall + .02, z), .028))
        for x, z, yaw in D.get('stones', []):                   # 청사 이름을 새긴 표지석
            f = frame((x, z), (math.sin(yaw), math.cos(yaw))); crate('stone', f, -.62, .62, -.14, .14, 0, .06); crate('deck', f, -.55, .55, -.07, .07, .06, .40); put('plaque', [f(-.48, .073, .11), f(.48, .073, .11), f(.48, .073, .35), f(-.48, .073, .35)], None, letters(0, 270, 384, 366))
    if 'hill' in D:                                             # 관악산: 자바스크립트와 같은 높이표를 그대로 세운다
        H = D['hill']; c, r, h, step = H['cols'], H['rows'], H['h'], H['step'] ; jump = 1 if fine else 2
        V = lambda i, j: (H['x0'] + i * step, h[j * c + i], H['z0'] + j * step)
        for j in range(0, r - jump, jump):
            for i in range(0, c - jump, jump):
                q = [V(i, j), V(i, j + jump), V(i + jump, j + jump), V(i + jump, j)]
                if max(p[1] for p in q) < .03: continue
                q = [(x, y if y > 0 else -.03, z) for x, y, z in q]; put('hill', q[:3], None); put('hill', [q[0], q[2], q[3]], None)
        S = D['summit']
        if fine:
            detail.summit(dab, frame, lambda *a: tiled(*a, True), S)
            for n, (x, z, y, r_, _) in enumerate(D['rocks']): detail.boulder(dab, (x, y + r_ * .12, z), r_, n)
        else:
            x, z, y = S['mast']; g = frame((x, z), (0, 1)); crate('stone', g, -.42, .42, -.22, .22, y - .5, y + .4); [crate('mast', g, a - .03, a + .03, -.03, .03, y, y + tall) for a, tall in ((-.22, 2.2), (.16, 1.9))]
            x, z, y = S['dome']; detail.solid(dab, 'dome', sculpt.ball((x, y + .6, z), .30)); x, z, low, y = S['shrine']; g = frame((x, z), (0, 1)); crate('ashlar', g, -.55, .55, -.42, .42, low - .1, y); crate('dancheong', g, -.32, .32, -.2, .2, y, y + .36); tiled(x, z, .32, .22, y + .36, .28, .16, .07, False)


def building(b, fine):
    if 'style' in b: return styled(b, fine)
    poly, h, floors, name = b['poly'], b['height'], b['floors'], b['id']
    tall = name in ('center', '16', '17', 'smes'); f = h / floors; rim = .13
    if name == 'gym':
        skirt('trim', poly, poly, 0, h * .8); cap('plan', poly, h * .8); return
    kind = 'tower' if tall else 'wall'
    skirt(kind, poly, poly, 0, h)
    if fine:                                                    # 난간벽 안쪽에 옥상정원이 한 단 내려앉는다
        parapet(b, h, rim)
        cap('plan', poly, h)
        if name == 'center':                                    # 중앙동: 세로 살이 촘촘한 15층
            n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); s = 1 if area > 0 else -1
            for i in range(n):
                a, c = poly[i], poly[(i + 1) % n]; L = math.dist(a, c)
                t = ((c[0] - a[0]) / L, (c[1] - a[1]) / L); o = (t[1] * s, -t[0] * s)
                for k in range(int(L / .3)):
                    d = (k + .5) * L / int(L / .3); at = (a[0] + t[0] * d, a[1] + t[1] * d); w, g = .018, .085
                    quad = [(at[0] - t[0] * w, at[1] - t[1] * w), (at[0] + t[0] * w, at[1] + t[1] * w), (at[0] + t[0] * w + o[0] * g, at[1] + t[1] * w + o[1] * g), (at[0] - t[0] * w + o[0] * g, at[1] - t[1] * w + o[1] * g)]
                    skirt('trim', quad, quad, .62, h - .1)
        if tall:
            for k in [k for k in (2, 5, 8, 12) if k < floors - 1]: slab('trim', poly, f * k - .05, f * k + .04, .10)
        else:
            for k in range(1, floors): slab('trim', poly, f * k - .045, f * k + .03, .075 if k > 1 else .13)
    else:
        cap('plan', poly, h + .05); skirt('trim', poly, poly, h, h + .05)


def blob(kind, at, r, tall, sides, rings, wobble=0, seed=0):
    x, y, z = at; pts = []
    for j in range(rings + 1):
        t = j / rings * math.pi
        for i in range(sides):
            a = i / sides * math.tau + j * .4
            k = 1 + wobble * math.sin(i / sides * math.tau * 2 + j * 1.7 + seed)
            pts.append((x + math.cos(a) * math.sin(t) * r * k, y - math.cos(t) * tall * k, z + math.sin(a) * math.sin(t) * r * k))
    for j in range(rings):
        for i in range(sides):
            q = [pts[j * sides + i], pts[(j + 1) * sides + i], pts[(j + 1) * sides + (i + 1) % sides], pts[j * sides + (i + 1) % sides]]
            if j == 0: q = [q[0], q[1], q[2]]
            elif j == rings - 1: q = [q[0], q[1], q[3]]
            put(kind, q, None, [(p[1], 0) for p in q])


def island(fine):
    parts.clear()
    shore = D['shore']
    cap('plan', shore, 0)
    grow = lambda k: [(x * k, z * k) for x, z in shore]
    last, y = shore, 0
    for k, low in ((1.012, -.05), (1.04, -.20), (1.075, -.50), (1.10, -.9), (1.22, -4), (1.42, -10), (1.72, -21)):
        ring = grow(k); n = len(ring)
        for i in range(n):
            j = (i + 1) % n
            q = [last[i], last[j], ring[j], ring[i]]; p = [(q[0][0], y, q[0][1]), (q[1][0], y, q[1][1]), (q[2][0], low, q[2][1]), (q[3][0], low, q[3][1])]
            put('sand' if low > -2 else 'rock', p, None, [plan(v) for v in q])
        last, y = ring, low
    for b in D['buildings']: building(b, fine)
    for b in D['bridges']:                                      # 양쪽 옥상 높이를 잇는 구름다리
        q, (fx, fz), (tx, tz) = b['poly'], b['from'], b['to']; L2 = (tx - fx) ** 2 + (tz - fz) ** 2; L = math.sqrt(L2)
        up = lambda p: b['y0'] + (b['y1'] - b['y0']) * max(0, min(1, ((p[0] - fx) * (tx - fx) + (p[1] - fz) * (tz - fz)) / L2))
        n = len(q); area = sum(q[i][0] * q[(i + 1) % n][1] - q[(i + 1) % n][0] * q[i][1] for i in range(n)); turn = -1 if area > 0 else 1
        put('plan', [(p[0], up(p) + .004, p[1]) for p in q][::turn], None, [plan(p) for p in q][::turn])
        put('deck', [(p[0], up(p) - .36, p[1]) for p in q][::-turn], None)
        for i in range(n):
            c, d = q[i], q[(i + 1) % n]; put('deck', [(c[0], up(c) - .36, c[1]), (d[0], up(d) - .36, d[1]), (d[0], up(d), d[1]), (c[0], up(c), c[1])][::turn], None)
            if not fine: continue
            count = max(1, math.ceil(math.dist(c, d) / .2)); at = lambda t: (c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t)
            for k in range(count):
                u, v = at(k / count), at((k + 1) / count); m = at((k + .5) / count)
                if any(far(o['poly'], m) < .08 for o in ROOFS) or any(o is not b and far(o['poly'], m) < .08 for o in D['bridges']): continue
                put('rail', [(u[0], up(u), u[1]), (v[0], up(v), v[1]), (v[0], up(v) + .2, v[1]), (u[0], up(u) + .2, u[1])], None)
                w = .012
                put('trim', [(u[0] - w, up(u) + .2, u[1] - w), (v[0] - w, up(v) + .2, v[1] - w), (v[0] + w, up(v) + .222, v[1] + w), (u[0] + w, up(u) + .222, u[1] + w)], None)
                put('trim', [(u[0] + w, up(u) + .222, u[1] + w), (v[0] + w, up(v) + .222, v[1] + w), (v[0] - w, up(v) + .2, v[1] - w), (u[0] - w, up(u) + .2, u[1] - w)], None)
        if fine:
            for k in range(1, int(L / 2.6) + 1):
                t = k / (int(L / 2.6) + 1); c = (fx + (tx - fx) * t, fz + (tz - fz) * t); c = min((c, (sum(p[0] for p in q) / n, sum(p[1] for p in q) / n)), key=lambda p: 0 if inside(q, p) else 1)
                ring = [(c[0] + .09 * math.cos(a * math.tau / 8), c[1] + .09 * math.sin(a * math.tau / 8)) for a in range(8)]; skirt('trim', ring, ring, 0, up(c) - .36)
    pier = D['pier']; f = frame(pier['at'], pier['out']); w, h, top = pier['half'], pier['head']['half'], pier['height']
    crate('wood', f, -w, w, -1.6, pier['head']['from'], top - .10, top, True); crate('wood', f, -h, h, pier['head']['from'], pier['long'], top - .10, top, True)
    if fine:
        for d in [k * 1.05 for k in range(1, 6)] + [5.75, 7.25]:
            for side in (-1, 1):
                a = side * ((h if d > 5.6 else w) - .07); crate('pile', f, a - .055, a + .055, d - .055, d + .055, -1.6, top + (.30 if d > 5.6 else .0))
        for st in D['stairs']:                                  # 옥상정원으로 오르는 바깥 계단
            f = frame(st['at'], st['out']); wide, long, rise, land = st['half'], st['long'], st['height'], st['landing']; n = round(rise / .105); tread = (long - land) / n
            crate('trim', f, -wide, wide, -.02, land, rise - .22, rise)
            for k in range(n):
                y = rise * (n - k - 1) / n; d = land + k * tread
                if y > 0: crate('stone', f, -wide + .05, wide - .05, d, d + tread, max(0, y - .3), y)
            for side in (-1, 1):
                a0, a1 = sorted((side * wide, side * (wide - .06)))
                lo = [f(a, d, y) for a in (a0, a1) for d, y in ((0, rise - .3), (land, rise - .3), (long, 0), (long, .16), (land, rise + .16), (0, rise + .16))]
                put('trim', lo[:6], None); put('trim', lo[:5:-1], None); put('trim', lo[5::-1], None); put('trim', lo[6:], None)
                for i, j in ((4, 5), (3, 4), (2, 3)):
                    v = [lo[i], lo[j], lo[j + 6], lo[i + 6]]; put('trim', v, None); put('trim', v[::-1], None)
            crate('trim', f, -.06, .06, land - .12, land, 0, rise - .22)
        for i, door in enumerate(D['doors']):                   # 부처마다 하나씩 있는 현관과 현판
            f = frame((door['x'], door['z']), (math.sin(door['yaw']), math.cos(door['yaw'])))
            front, base = detail.entrance(dab, f, ISLE == 'gwacheon')
            v0, v1 = 1 - (i + 1) / 24, 1 - i / 24
            put('sign', [f(-.72, front, base + .01), f(.72, front, base + .01), f(.72, front, base + .17 if ISLE == 'gwacheon' else base + .23), f(-.72, front, base + .17 if ISLE == 'gwacheon' else base + .23)], None, [(0, v0), (1, v0), (1, v1), (0, v1)])
    landmarks(fine)
    if 'library' in D: library()
    if fine: samples()


def library():
    # 국립세종도서관: 책장을 펼쳐 놓은 듯 휜 지붕
    q = D['library']
    q = q[:4]; (ax, az), (bx, bz), (cx, cz), (dx, dz) = q
    if math.dist(q[0], q[1]) < math.dist(q[1], q[2]): q = q[1:] + q[:1]; (ax, az), (bx, bz), (cx, cz), (dx, dz) = q
    N = 16; rows = []
    for i in range(N + 1):
        t = i / N; high = .75 + 1.15 * abs(2 * t - 1) ** 1.6
        rows.append(((ax + (bx - ax) * t, az + (bz - az) * t), (dx + (cx - dx) * t, dz + (cz - dz) * t), high))
    for (p0, q0, h0), (p1, q1, h1) in zip(rows, rows[1:]):
        top = [(p0[0], h0, p0[1]), (p1[0], h1, p1[1]), (q1[0], h1, q1[1]), (q0[0], h0, q0[1])]; put('book', top, None); put('book', [(x, y - .12, z) for x, y, z in reversed(top)], None)
        for a, b, flip in ((p0, p1, False), (q0, q1, True)):
            v = [(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], h1, b[1]), (a[0], h0, a[1])]; uv = [(p[0] + p[2], p[1]) for p in v]
            put('wall', v[::-1] if flip else v, None, uv[::-1] if flip else uv)
    for (p, q_, h), flip in ((rows[0], True), (rows[-1], False)):
        v = [(p[0], 0, p[1]), (q_[0], 0, q_[1]), (q_[0], h, q_[1]), (p[0], h, p[1])]; uv = [(a[2], a[1]) for a in v]; put('wall', v[::-1] if flip else v, None, uv[::-1] if flip else uv)


def samples():
    if True:                                                    # 나무 본보기. 자리는 자바스크립트가 배치표에서 읽는다
        ring = [(.045 * math.cos(a * math.tau / 5), .045 * math.sin(a * math.tau / 5)) for a in range(5)]
        for kind in ('tree', 'pine'): skirt(kind, ring, ring, 0, .5)
        for x, y, z, r, s in ((0, .82, 0, .36, 1), (.17, .68, .12, .24, 2), (-.18, .72, -.08, .25, 3), (.02, .70, -.2, .22, 4)): blob('tree', (x, y, z), r, r * .9, 8, 6, .10, s)
        for y, r, t in ((.42, .34, .5), (.72, .27, .46), (1.0, .18, .42)):
            for i in range(7):
                a, b = i / 7 * math.tau, (i + 1) / 7 * math.tau
                put('pine', [(math.cos(a) * r, y, math.sin(a) * r), (0, y + t, 0), (math.cos(b) * r, y, math.sin(b) * r)], None, [(y, 0), (y + t, 0), (y, 0)])
        P = lambda a, d, y: (a, y, d)                           # 가로등 본보기: 팔이 +z(길 쪽)로 뻗는다
        for r0, r1, y0, y1 in ((.035, .035, 0, .12), (.018, .013, .12, 1.45)):
            low, high = [[(k * math.cos(a * math.tau / 6), k * math.sin(a * math.tau / 6)) for a in range(6)] for k in (r0, r1)]; skirt('lamp', low, high, y0, y1)
        crate('lamp', P, -.012, .012, 0, .34, 1.43, 1.455); crate('lamp', P, -.035, .035, .2, .42, 1.455, 1.48)
        crate('glow', P, -.03, .03, .19, .43, 1.405, 1.456)
        blob('shrub', (0, .5, 0), .9, .62, 7, 5, .10, 5)


BARE = ('plan', 'hill', 'tree', 'pine', 'shrub', 'hedge', 'lamp', 'glow', 'rail', 'sign', 'plaque')          # 그늘을 굽지 않는 것
SMOOTH = ('tree', 'shrub', 'hedge', 'book', 'sand', 'rock', 'hill', 'gold', 'bronze', 'dome', *(['granite'] if ISLE == 'seoul' else []))          # 서울의 granite는 해태, 과천은 모난 바위다
RAYS = []
for k in range(28):                                             # 반구에 고르게 편 광선. 위쪽일수록 많다
    t = (k + .5) / 28; a = k * 2.39996; RAYS.append((math.sqrt(t) * math.cos(a), math.sqrt(t) * math.sin(a), math.sqrt(1 - t)))


def solids():
    P, Q = [], []
    for kind, (V, F, _) in parts.items():
        if kind in BARE[2:]: continue
        base = len(P); P.extend(V); Q.extend(tuple(base + i for i in f) for f in F)
    return BVHTree.FromPolygons(P, Q)


def open_sky(tree, at, n, reach):
    """그 자리에서 트인 정도. 1이면 가린 것이 없고, 가까이 가린 것이 많을수록 0에 가깝다."""
    side = n.cross(Vector((0, 1, 0)) if abs(n.y) < .9 else Vector((1, 0, 0))).normalized(); other = n.cross(side); shut = buried = 0
    for a, b, c in RAYS:
        way = side * a + other * b + n * c; _, turn, _, hit = tree.ray_cast(at, way, reach)
        if hit is None: continue
        if turn.dot(way) > 0: buried += 1                       # 면의 뒤쪽이 보이면 다른 부재 속에 묻힌 자리다
        else: shut += 1 - (hit / reach) ** 1.5
    return None if buried > len(RAYS) * .3 else 1 - shut / len(RAYS)


def nooks(tree):
    """모서리마다 트인 정도를 재어 색(그늘)으로 남긴다. 처마 밑, 창틀 안, 갑옷 주름이 어두워진다."""
    out = {}
    for kind, (V, F, _) in parts.items():
        if kind in BARE: continue
        P = [Vector(v) for v in V]; turn = []; soft = {}; key = lambda p: (round(p.x, 3), round(p.y, 3), round(p.z, 3))
        for f in F:
            n = Vector((0, 0, 0))
            for i in range(1, len(f) - 1): n += (P[f[i]] - P[f[0]]).cross(P[f[i + 1]] - P[f[0]])
            turn.append(n.normalized() if n.length > 1e-12 else Vector((0, 1, 0)))
            if kind in SMOOTH:
                for i in f: soft[key(P[i])] = soft.get(key(P[i]), Vector((0, 0, 0))) + n
        shade, known = [], {}
        for f, n in zip(F, turn):
            mid = sum((P[i] for i in f), Vector((0, 0, 0))) / len(f)
            for i in f:
                m = soft[key(P[i])].normalized() if kind in SMOOTH and soft[key(P[i])].length > 1e-12 else n
                into = mid - P[i]; at = P[i] + into * min(.12, .02 / max(into.length, 1e-6)) + m * .006; k = (*key(at), round(m.x, 1), round(m.y, 1), round(m.z, 1))
                if k not in known:
                    reach = .55 if kind in ('bronze', 'gold', 'paint') else 1.1; core = (*key(mid), 0)
                    if core not in known: known[core] = open_sky(tree, mid + n * .006, n, reach)
                    found = next((v for v in (open_sky(tree, q, m, reach) for q in (at, P[i] + into * .25 + m * .006, P[i] + into * .6 + m * .006)) if v is not None), None)
                    both = [v for v in (found, known[core]) if v is not None]; known[k] = max(.25, sum(both) / len(both)) if both else 1
                shade.append(known[k])
        if kind in SMOOTH:                                      # 매끈한 면은 꼭짓점마다 하나로 모은다
            sums = {}
            for i, v in zip((i for f in F for i in f), shade): sums.setdefault(key(P[i]), []).append(v)
            shade = [sum(sums[key(P[i])]) / len(sums[key(P[i])]) for f in F for i in f]
        out[kind] = [round(v * 20) / 20 for v in shade]
    return out


def footing(tree):
    """땅과 옥상을 위에서 내려다본 그늘(assets/<섬>-shade.webp). 건물 발치와 나무 밑이 어둡다."""
    import numpy as np
    n = 384; shade = np.ones((n, n)); down = Vector((0, -1, 0))
    trees = [(t[0], t[1], t[2] * .42) for t in D['trees']] + [(t[0], t[1], t[2] * .7) for t in D['shrubs']]
    for j in range(n):
        for i in range(n):
            at, turn, _, _ = tree.ray_cast(Vector((((i + .5) / n - .5) * SPAN, 40, ((j + .5) / n - .5) * SPAN)), down)
            if at and at.y > -.5 and turn.y > .3: shade[j, i] = open_sky(tree, at + turn * .02, turn, 2.2) or 1
    zz, xx = np.meshgrid(((np.arange(n) + .5) / n - .5) * SPAN, ((np.arange(n) + .5) / n - .5) * SPAN, indexing='ij')
    for x, z, r in trees:
        i0, i1, j0, j1 = [int(max(0, min(n, ((v / SPAN) + .5) * n))) for v in (x - 3 * r, x + 3 * r + 1, z - 3 * r, z + 3 * r + 1)]; shade[j0:j1, i0:i1] *= 1 - .42 * np.exp(-((xx[j0:j1, i0:i1] - x) ** 2 + (zz[j0:j1, i0:i1] - z) ** 2) / (r * r + 1e-6))
    image = bpy.data.images.new('shade', n, n, alpha=False, is_data=True); flat = shade[::-1]
    image.pixels.foreach_set(np.dstack([flat, flat, flat, np.ones_like(flat)]).astype('f').ravel()); image.filepath_raw, image.file_format = os.path.join(ROOT, 'assets', ISLE + '-shade.webp'), 'WEBP'; image.save(quality=72)


def save(name, shades=None):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for old in [*bpy.data.meshes, *bpy.data.materials]: bpy.data.batch_remove([old])
    tris = 0
    for kind, (V, F, U) in parts.items():
        mesh = bpy.data.meshes.new(kind); mesh.from_pydata([(x, -z, y) for x, y, z in V], [], F)
        uv = mesh.uv_layers.new(name='UVMap')
        for i, c in enumerate(c for face in U for c in face): uv.data[i].uv = c
        if shades and kind in shades:
            tone = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
            tone.data.foreach_set('color', [c for v in shades[kind] for c in (v, v, v, 1)]); mesh.color_attributes.active_color = tone
        if kind in SMOOTH:
            bm = bmesh.new(); bm.from_mesh(mesh); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(mesh); bm.free(); mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        mat = bpy.data.materials.new(kind); mesh.materials.append(mat); mesh.update()
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(kind, mesh)); tris += sum(len(p.vertices) - 2 for p in mesh.polygons)
    out = os.path.join(ROOT, 'assets/models', name)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False, export_vertex_color='ACTIVE')
    print(name, 'tris', tris, 'bytes', os.path.getsize(out))


island(False); save(ISLE + '-far.glb')
island(True); air = solids(); footing(air); save(ISLE + '-island.glb', nooks(air))
