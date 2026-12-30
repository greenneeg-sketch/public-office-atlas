"""섬 해안(모래사장·갯바위·층진 절벽), 산책로 바위, 남쪽 전망 데크와 거북선 나루.

실행: Blender --background --python scripts/blender/shore.py
해안은 섬 좌표이고 src/map-island.js의 해안선을 따른다. 한강 하구는 지도 코드가 잘라 낸다.
선착장은 index.html의 overlook 그룹 좌표다(z가 바다 쪽). 배를 대는 끝은 z 7.545, 데크 윗면은 y .176이고
난간 높이와 등 자리는 index.html의 cruisePier와 같다. '거북선 나루' 간판은 지도 코드가 단다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
from mathutils import Euler
from figure import V3, _object, ball, begin, block, curve, export, from_blender, hard, lathe, mix, rgb, slab, smooth, soften, tube
from texture import noise

begin({n: (0, 0, 0) for n in ('shore', 'boulder1', 'boulder2', 'pier')}, {'rock': (.95, 0, 0), 'wood': (.85, 0, 0), 'glow': (.5, 0, 1)})
SEA = -.38
rng = np.random.default_rng(12)


# ==== 해안
def outline(a):
    k = 1 + .045 * np.sin(a * 3 + .5) + .025 * np.sin(a * 7 - .8)
    return 25.7 * k * np.cos(a), 25.5 * k * np.sin(a)


ring = np.stack([*outline(np.arange(112) / 112 * math.tau)], 1)
PIER_AT = math.atan2(ring[23][1], ring[23][0])                       # 산책로 .36 지점(선착장) 부근의 각도
turn = lambda a, b: np.abs((a - b + math.pi) % math.tau - math.pi)


def rocky(a):
    """0은 모래사장, 1은 갯바위"""
    q = np.stack([np.cos(a), np.sin(a), 0 * a], -1)
    r = smooth(noise(q, .42, 4, 2), -.10, .16)
    return r * smooth(turn(a, PIER_AT), .13, .24)


ramp = lambda a: smooth(turn(a, 2.764), .085, .13)                     # 광안대교로 가는 길이 지나는 자리에는 갯바위를 두지 않는다
COUNT, ROWS = 1500, 30
A, W = np.meshgrid(np.arange(COUNT) / COUNT * math.tau, np.linspace(.972, 1.088, ROWS))
X, Z = outline(A)
# 해안선은 지도의 112각형과 만나야 하므로 같은 꺾은선을 따른다
f = A / math.tau * 112
i0 = np.floor(f).astype(int) % 112
X, Z = (ring[i0, k] * (1 - f % 1) + ring[(i0 + 1) % 112, k] * (f % 1) for k in (0, 1))
P = np.stack([X * W, 0 * X, Z * W], -1)
ROCK = rocky(A) * ramp(A)
wander = .006 * noise(P, 1.6, 3, 2) + .004 * noise(P, .5, 9)
w = W + wander * smooth(W, .985, 1.0)

sand = np.interp(w, [.972, .990, 1.002, 1.018, 1.036, 1.052, 1.066, 1.09], [-.10, -.035, .012, -.045, -.17, -.385, -.56, -.75])
sand += .010 * noise(P, .35, 6, 2) * smooth(w, .995, 1.01)

crag = noise(P, 1.1, 21, 3)
edge = 1.030 + .010 * noise(P, 2.1, 31) + .008 * noise(P, .55, 33)            # 절벽이 떨어지는 자리
top = .03 + .17 * smooth(crag, -.25, .55) + .12 * np.maximum(noise(P, 2.8, 41), 0)
cliff = np.interp(w - edge, [-.058, -.040, -.030, -.018, -.004, .010, .030, .06], [-.25, -.05, .3, -.3, -.9, -1.2, -1.45, -1.7])
rock = np.where(cliff > 0, cliff * top * .45 + .008, cliff * .42)
bed = .062                                                                   # 지층 두께
tilt = rock + .05 * noise(P, 3.5, 8)
stepped = np.floor(tilt / bed) * bed + bed * smooth(tilt / bed % 1, .30, .62)
rock = rock * .35 + (stepped - (tilt - rock)) * .65 + .030 * noise(P, .28, 13, 2) * smooth(W, .99, 1.005)
P[..., 1] = sand * (1 - ROCK) + rock * ROCK
P[0, :, 1] = -.10                                                            # 안쪽 끝은 풀밭 아래로 숨긴다
faces = [(j * COUNT + i, j * COUNT + (i + 1) % COUNT, (j + 1) * COUNT + (i + 1) % COUNT, (j + 1) * COUNT + i) for j in range(ROWS - 1) for i in range(COUNT)]


def strata(p, seed=0):
    """층마다 다른 바위색. 물에 닿는 아래는 젖어 어둡고 이끼가 낀다."""
    y = p[:, 1] + .05 * noise(p, 3.5, 8) + .012 * noise(p, .3, 5)
    layer = np.floor(y / bed)
    tone = np.sin(layer * 12.9898 + seed) * 43758.5
    tone = tone - np.floor(tone)
    c = np.array([rgb(h) for h in ('#8f8b7c', '#a39c88', '#7b7a70', '#98907a')])[(tone * 3.99).astype(int)]
    c = c * (.86 + .16 * noise(p, .22, 7, 2))[:, None]
    return mix(c, rgb('#43463f'), smooth(-.24 - p[:, 1], 0, .13) * .8)


def shore_color(p, n):
    a = np.arctan2(p[:, 2] / 25.5, p[:, 0] / 25.7) % math.tau
    s = np.tile(rgb('#d8c69c'), (len(p), 1)) * (1 + .07 * noise(p, .3, 3, 2))[:, None]
    s = mix(s, rgb('#b9a67d'), smooth(noise(p, 1.4, 19, 2), .1, .6) * .5)
    reach = -.135 + .045 * noise(p, 1.3, 61, 2)                                                    # 파도가 닿은 자리까지 젖은 모래
    s = mix(s, rgb('#b39d70'), smooth(reach - p[:, 1], 0, .012) * .75)
    s = mix(s, rgb('#8d7c5b'), smooth(-.20 - p[:, 1], 0, .12) * .85)
    s = mix(s, rgb('#efe6cd'), np.exp(-((p[:, 1] - reach) / .006) ** 2) * .45)
    s = mix(s, rgb('#6c5f45'), np.exp(-((p[:, 1] + .185 + .02 * noise(p, .7, 23)) / .014) ** 2) * smooth(noise(p, .16, 29), -.1, .4) * .6)   # 해초 띠
    grass = smooth(noise(p, .45, 37, 2) + 2.2 * (1.0 - np.hypot(p[:, 0], p[:, 2]) / np.hypot(*outline(a))) * 25, .0, .5)
    c = mix(s, np.zeros((len(p), 3)), 0 * a)
    c = c + (strata(p) - c) * smooth(rocky(a) * ramp(a) + .25 * noise(p, .3, 43), .30, .55)[:, None]
    return mix(c, rgb('#7c9455'), grass * smooth(n[:, 1], .55, .9) * .8)


soften(_object('shore', 'rock', P.reshape(-1, 3), faces), shore_color, 17000)


LAYERS = [rgb(c) for c in ('#aca89c', '#918e85', '#b9b3a4', '#85847d', '#a09c90', '#8d897e')]


def crag(joint, at, size, yaw=0, lean=(0, 0), seed=0, bed=.10, corners=13):
    """각진 바위 하나. 지층을 따라 색이 바뀌고, 윗면에는 이끼, 물 닿는 곳은 어둡다."""
    r = np.random.default_rng(seed)
    d = r.normal(size=(corners, 3))
    d /= np.abs(d).max(1)[:, None] ** .75 * np.linalg.norm(d, axis=1)[:, None] ** .25      # 공보다 상자에 가깝게
    d *= r.uniform(.80, 1.0, (corners, 1))
    b = bmesh.new()
    for q in d:
        b.verts.new(q * np.array(size) / 2)
    hull = bmesh.ops.convex_hull(b, input=b.verts)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    bmesh.ops.dissolve_limit(b, angle_limit=.16, verts=b.verts, edges=b.edges)
    levels = np.arange(-size[1] / 2, size[1] / 2, bed) + r.uniform(0, bed)
    for y in levels:
        bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=(0, float(y), 0), plane_no=(0, 1, 0))
    if joint == 'shore':                                              # 물속 깊은 쪽은 보이지 않는다
        bmesh.ops.delete(b, geom=[g for g in b.faces if max(q.co.y for q in g.verts) + at[1] < -.50], context='FACES')
    b.verts.index_update()
    v = np.array([q.co[:] for q in b.verts])
    layer = np.floor((v[:, 1] - levels[0]) / bed + 1e-4)
    v[:, [0, 2]] *= (1 + .035 * np.sin(layer * 7.1 + seed))[:, None]                          # 단단한 층은 튀어나온다
    faces = [[q.index for q in g.verts] for g in b.faces]
    b.free()
    local = v[:, 1].copy()
    turn_ = np.array(Euler((lean[0], yaw, lean[1])).to_matrix())
    obj = hard(joint, 'rock', '#ffffff', v @ turn_.T + np.array(at), faces, sharp=18)
    mesh = obj.data
    colors = mesh.color_attributes['Color'].data
    back = turn_
    for g in mesh.polygons:
        c, n = from_blender(np.array([g.center[:]]))[0], from_blender(np.array([g.normal[:]]))[0]
        y = float(((c - np.array(at)) @ back)[1])
        k = int(math.floor((y - levels[0]) / bed + 1e-4))
        tone = LAYERS[(k * 5 + seed) % len(LAYERS)] * r.uniform(.90, 1.10)
        for i in g.loop_indices:
            p = from_blender(np.array([mesh.vertices[mesh.loops[i].vertex_index].co[:]]))
            q = tone
            if joint == 'shore':
                q = q * (1 - .52 * float(smooth(-.20 - p[0, 1], 0, .14)))
            moss = float(smooth(n[1], .6, .95) * smooth(noise(p, .5, 5)[0] + .25, 0, .5)) * (.6 if joint != 'shore' or p[0, 1] > -.05 else .15)
            q = q + (rgb('#75874d') - q) * moss
            colors[i].color = (*np.clip(q, 0, 1), 1)


def along(a):
    x0, z0 = outline(a - .01); x1, z1 = outline(a + .01)
    return math.atan2(-(z1 - z0), x1 - x0)


estuary = lambda x, z: abs(x) > 21 and abs(z - (.73 if x > 0 else 1.13)) < 3.9              # 거북선이 드나드는 하구
seed = 0
# 절벽 윗줄, 가운데 줄, 물가의 낮은 바위, 바다에 흩어진 바위
for k0, gap, wide, top0, top1, chance in ((1.012, .66, 1.12, .10, .42, 1), (1.032, .62, .98, -.14, .16, 1), (1.050, .72, .72, -.32, -.12, .85), (1.072, 1.5, .50, -.36, -.18, .55)):
    step_ = gap / 26
    for a in np.arange(0, math.tau, step_):
        seed += 1
        a = a + rng.uniform(-.25, .25) * step_
        x, z = outline(a)
        strong = float(rocky(np.array(a)))
        if estuary(x, z) or strong < .35 or rng.uniform() > chance * min(1, strong * 1.4) or ramp(np.array(a)) < .9:
            continue
        k = k0 + rng.uniform(-.006, .007)
        top_ = rng.uniform(top0, top1) * (.4 + .6 * strong if top1 > 0 else 1)
        w_ = wide * rng.uniform(.75, 1.45)
        tall = top_ + rng.uniform(.52, .62)
        crag('shore', (x * k, top_ - tall / 2, z * k), (w_, tall, wide * rng.uniform(.75, 1.15)), along(a) + rng.uniform(-.35, .35),
             (rng.uniform(-.10, .10), .10 + rng.uniform(-.08, .08)), seed, *((.11, 12) if k0 < 1.02 else (.14, 11) if k0 < 1.04 else (.20, 10)))
crag('boulder1', (0, 0, 0), (2.2, 1.5, 1.9), .4, (.1, .05), 7, .26, 20)
crag('boulder2', (0, 0, 0), (2.1, 1.35, 2.0), 1.2, (-.08, .1), 31, .24, 20)

# ==== 전망 데크와 선착장
D = 'pier'
WOOD = ['#9b7b58', '#8f6d4c', '#a6815e', '#9f8062', '#87694b', '#ad8c69']
BEAM, POST, ROPE, IRON = '#6e553b', '#5b4733', '#c9b48a', '#3d4a50'


def plank(x, z, width, y=.146, deep=.166, tall=.06, color=None):
    """끝이 조금씩 어긋나고 나뭇결이 보이는 널판. 못 자국까지 넣는다."""
    width += rng.uniform(-.018, .018)
    n = max(2, round(width / .42))
    xs = np.linspace(-width / 2, width / 2, n + 1) + rng.uniform(-.006, .006)
    tone = rgb(color or WOOD[rng.integers(len(WOOD))]) * rng.uniform(.88, 1.1)
    tip = rng.uniform(-.004, .004)
    rows = [(-deep / 2, -tall / 2), (deep / 2, -tall / 2), (deep / 2, tall / 2 - .008), (deep / 2 - .010, tall / 2), (.012, tall / 2 - .003), (-deep / 2 + .010, tall / 2), (-deep / 2, tall / 2 - .008)]
    v = [(x + u, y + h + tip * u / width, z + d) for u in xs for d, h in rows]
    m = len(rows)
    f = [(i * m + k, i * m + (k + 1) % m, i * m + m + (k + 1) % m, i * m + m + k) for i in range(n) for k in range(m)]
    f += [tuple(range(m)), tuple(n * m + k for k in range(m))]
    obj = hard(D, 'wood', '#ffffff', v, f, sharp=30)
    layer = obj.data.color_attributes['Color']
    grain = {}
    for loop, item in zip(obj.data.loops, layer.data):
        q = obj.data.vertices[loop.vertex_index].co
        key = (round(q.x, 3), round(q.y, 3))
        if key not in grain:
            grain[key] = 1 + .16 * float(noise(np.array([[q.x * .25, z * 7, q.y * 6]]), .12, 3, 2)[0])
        item.color = (*np.clip(tone * grain[key], 0, 1), 1)
    for side in (-1, 1):
        block(D, 'wood', '#3c332a', (.012, .003, .012), (x + side * (width / 2 - .07), y + tall / 2 + .0005, z), bevel=0)


def log(x, z, y0, y1, r=.062, color=POST, cap=True):
    """물속에 박은 통나무 말뚝. 물에 닿는 곳은 이끼로 어둡다."""
    lathe(D, 'wood', color, [(r * 1.04, SEA + .14), (r, y1 - .012), (r * .82, y1)], (x, 0, z), n=12)
    lathe(D, 'wood', '#3c4433', [(r * 1.08, y0), (r * 1.09, SEA + .10), (r * 1.04, SEA + .14)], (x, 0, z), n=12)
    if cap:
        lathe(D, 'wood', '#a58a66', [(r * .8, y1 - .004), (r * .8, y1 + .003)], (x, 0, z), n=12)


def rope(a, b, sag, r=.013, n=10):
    a, b = np.array(a), np.array(b)
    tube(D, 'wood', ROPE, [a + (b - a) * t - V3(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, n)], lambda u: r * (1 + .12 * math.sin(u * 90)), 6)


def lashing(x, y, z, r):
    for k in range(3):
        lathe(D, 'wood', ROPE, [(r + .002, -.012), (r + .014, 0), (r + .002, .012)], (x, y + (k - 1) * .022, z), n=12)


def railing(points, top, sag=.045):
    """둥근 말뚝 사이로 두 줄의 밧줄"""
    for x, z in points:
        lathe(D, 'wood', '#7a6248', [(.042, .17), (.040, top - .02), (.030, top)], (x, 0, z), n=10)
        lashing(x, top - .07, z, .040); lashing(x, top - .25, z, .040)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        for y in (top - .07, top - .25):
            rope((x0, y, z0), (x1, y, z1), sag)


# 데크
for x in (-1.45, 0, 1.45):
    block(D, 'wood', BEAM, (.10, .085, 3.0), (x, .073, 2.16), bevel=.008)
for i in range(17):
    plank(0, .72 + i * .179, 3.32)
block(D, 'wood', '#826849', (3.32, .06, .30), (0, .072, .47), bevel=.012)
for i in range(3):
    block(D, 'wood', WOOD[i + 1], (3.30, .010, .085), (0, .106, .37 + i * .10), bevel=.003)
block(D, 'wood', '#554b39', (3.42, .13, .09), (0, .072, 3.735), bevel=.012)
for x in (-1.57, 1.57):
    log(x, 3.59, -.62, .115)
    railing([(x, z) for z in (.98, 1.87, 2.76, 3.63)], .70)
    side = math.copysign(1, x)
    railing([(x, 3.63), (side * .80, 3.63)], .70, .03)
for z in (0, .085, .17):                                             # 등받이 벤치
    block(D, 'wood', WOOD[2], (.74, .030, .072), (1.10, .392, 2.80 + z), bevel=.006)
for y in (.52, .60):
    block(D, 'wood', WOOD[0], (.74, .060, .024), (1.10, y, 3.035 + (y - .5) * .2), bevel=.006, rot=(.18, 0, 0))
for x in (.80, 1.40):
    block(D, 'wood', IRON, (.030, .21, .030), (x, .28, 2.81), bevel=.005)
    block(D, 'wood', IRON, (.030, .48, .026), (x, .41, 3.03), bevel=.005, rot=(.10, 0, 0))
    block(D, 'wood', IRON, (.028, .024, .25), (x, .372, 2.91), bevel=.004)
lathe(D, 'wood', '#64727a', [(.012, .17), (.012, .56)], (-1.18, 0, 3.30), n=8)                                    # 망원경
lathe(D, 'wood', '#3f5560', [(.032, -.12), (.034, -.02), (.045, 0), (.047, .12), (.040, .125), (.038, .11)], (-1.18, .59, 3.30), 'z', 14)
lathe(D, 'wood', IRON, [(.09, .170), (.085, .185), (.02, .19)], (-1.18, 0, 3.30), n=14)

# 선착장: 좁은 다리와 넓은 끝
for i in range(21):
    z = 3.79 + i * .17
    if i >= 19:
        plank(-1.49, z, 1.70, .151, .158, .07); plank(1.49, z, 1.70, .151, .158, .07)
    else:
        plank(0, z, 1.52 if z < 5.84 else 4.68, .151, .158, .07)
for x in (-.62, .62):
    block(D, 'wood', BEAM, (.09, .09, 2.2), (x, .070, 4.80), bevel=.008)
for z in (5.92, 6.55):
    block(D, 'wood', BEAM, (4.55, .09, .09), (0, .070, z), bevel=.008)
for s in (-1, 1):
    block(D, 'wood', BEAM, (1.66, .09, .08), (s * 1.49, .070, 7.13), bevel=.008)
    block(D, 'wood', '#6b543b', (.045, .11, 1.46), (s * 2.355, .135, 6.54), bevel=.008)                               # 옆막이
    railing([(s * .72, z) for z in (3.95, 4.55, 5.15, 5.70)], .62)
    for z in (4.10, 5.33):
        log(s * .70, z, -.90, .105, .052, cap=False)
    for z in (6.05, 7.12):
        log(s * 2.20, z, -.90, .36, .066)
        lashing(s * 2.20, .27, z, .066)
    log(s * 1.05, 6.60, -.90, .105, .055, cap=False)
    rope((s * 2.20, .27, 6.05), (s * 2.20, .27, 7.12), .05, .015, 12)
    # 배를 묶는 쇠말뚝과 감아 둔 밧줄
    x = s * 1.61
    lathe(D, 'wood', IRON, [(.075, .186), (.072, .200), (.040, .212), (.036, .275), (.062, .292), (.062, .312), (.040, .322), (.001, .324)], (x, 0, 7.10), n=16)
    for k in range(3):
        lathe(D, 'wood', ROPE, [(.036, -.012), (.052, 0), (.036, .012)], (x, .222 + k * .021, 7.10), n=14)
    coil = [(x - s * .33 + (.045 + .0145 * t) * math.cos(t * 6.2), .196 + .004 * math.sin(t * 5), 6.93 + (.045 + .0145 * t) * math.sin(t * 6.2)) for t in np.linspace(0, 6, 90)]
    tube(D, 'wood', ROPE, coil, .0125, 5)
    # 뱃전이 부딪는 고무 방충재
    for u in (1.02, 1.72, 2.10):
        tube(D, 'wood', '#1d2326', [(s * u + .105 * math.cos(t), .02 + .105 * math.sin(t), 7.262) for t in np.linspace(0, math.tau, 19)], .034, 8)
        rope((s * u, .12, 7.262), (s * u, .185, 7.20), 0, .008, 3)
    # 등: 유리 상자 네 면과 지붕. 등불은 지도 코드가 밤에 켠다
    X_, Z_ = s * 2.0, 6.87
    lathe(D, 'wood', IRON, [(.055, .186), (.050, .205), (.024, .215), (.020, .575), (.034, .585), (.040, .600)], (X_, 0, Z_), n=12)
    block(D, 'glow', '#fff3cf', (.082, .092, .082), (X_, .652, Z_), bevel=.006)
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        block(D, 'wood', IRON, (.012, .100, .012), (X_ + a * .053, .652, Z_ + b * .053), bevel=0)
    block(D, 'wood', IRON, (.140, .014, .140), (X_, .607, Z_), bevel=.004)
    block(D, 'wood', IRON, (.160, .052, .160), (X_, .728, Z_), top=(.25, .25), bevel=.005)
    ball(D, 'wood', IRON, (X_, .764, Z_), .013, 6, 8)
# 구명튜브
t = np.linspace(0, math.tau, 33)
for k in range(8):
    seg = t[k * 4:k * 4 + 5]
    tube(D, 'wood', '#e4532f' if k % 2 else '#f1eee4', [(.80, .40 + .105 * math.sin(a), 4.85 + .105 * math.cos(a)) for a in seg], .031, 9)
tube(D, 'wood', ROPE, [(.838, .40 + .137 * math.sin(a), 4.85 + .137 * math.cos(a)) for a in t], .006, 5)
# 배로 내려가는 낮은 단
for z, y, wide in ((6.97, .064, 1.18), (7.16, -.057, 1.18)):
    for k in (-1, 1):
        plank(0, z + k * .0475, wide, y, .088, .06)
for k in range(3):
    plank(0, 7.305 + k * .0975, 2.66, -.148, .090, .07)
for s in (-1, 1):
    block(D, 'wood', BEAM, (.05, .30, .46), (s * .57, -.10, 7.16), bevel=.006, rot=(.45, 0, 0))
    log(s * 1.23, 7.43, -.85, -.12, .052, cap=False)
export('shore.glb', reach=.35, dark=.45, apart=True)
