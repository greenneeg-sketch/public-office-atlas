"""청사 섬들의 소재 무늬(assets/gov-surfaces.webp). 512칸짜리 열세 장을 위에서부터 세로로 잇는다.

실행: blender -b --factory-startup -P scripts/blender/gov_surfaces.py
빨강은 밝고 어두움(.5가 그대로), 초록과 파랑은 요철의 기울기(.5가 평평함)다. 단청 한 장만 그대로 색이다. 모두 이어 붙여도 이음매가 없다.
기와·비늘·풀·잎은 블렌더 안에 진짜 모양을 세우고 위에서 광선을 쏘아 높이를 잰다.
순서(src/gov-island.js의 SKIN과 같다): 0 화강암, 1 다듬은 돌쌓기, 2 기와, 3 청동, 4 비늘갑옷, 5 옻칠한 나무, 6 석재 판과 빗물 자국, 7 바위, 8 풀, 9 돌 포장, 10 널판, 11 나뭇잎, 12 단청
"""
import math, os
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

N = 512
rng = np.random.default_rng(28)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
y, x = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij')      # y는 그림 아래로 내려갈수록 크다


def grain(low, high, fall=1.0, wide=1.0, tall=1.0):
    r = np.hypot(fx * wide, fy * tall); keep = np.where((r >= low) & (r <= high), 1 / np.maximum(r, 1) ** fall, 0)
    a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * keep).real
    return a / a.std()


def step(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def blur(a, wide): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-(fx ** 2 + fy ** 2) * (math.pi * wide / N) ** 2 * 2)).real
def hollow(h, wide): return h - blur(h, wide)                      # 둘레보다 낮은 곳은 어둡고 솟은 곳은 밝다
def tile(tone, height, bump):
    gx, gy = np.roll(height, -1, 1) - np.roll(height, 1, 1), np.roll(height, -1, 0) - np.roll(height, 1, 0)
    return np.stack([np.clip(.5 + tone, 0, 1), np.clip(.5 - gx * bump, 0, 1), np.clip(.5 - gy * bump, 0, 1)], -1)
def level(a): return (a - a.min()) / (a.max() - a.min())


def cast(V, F, shade):
    """모양을 위에서 내려다본 높이와, 맞은 면의 밝기. 가장자리를 넘은 것은 반대쪽에서 이어진다."""
    P, Q, S = [], [], []
    P0 = np.array(V)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            keep = [f for f in range(len(F)) if -.15 < P0[F[f][0]][0] + dx < 1.15 and -.15 < P0[F[f][0]][1] + dy < 1.15]
            for f in keep: base = len(P); P.extend((V[i][0] + dx, V[i][1] + dy, V[i][2]) for i in F[f]); Q.append(tuple(range(base, len(P)))); S.append(shade[f])
    tree = BVHTree.FromPolygons(P, Q); down = Vector((0, 0, -1)); H, T = np.zeros((N, N)), np.zeros((N, N))
    for j in range(N):
        for i in range(N):
            at, _, face, _ = tree.ray_cast(Vector(((i + .5) / N, (j + .5) / N, 9)), down)
            if at: H[j, i], T[j, i] = at.z, S[face]
    return H, T


out = []
# 0 화강암: 검은 운모, 흰 석영, 옅은 분홍 장석이 박힌 거친 겉
h = grain(24, 200, .8)
out.append(tile(.035 * grain(2, 9, 1.3) - .26 * step(grain(40, 200, .5), 1.1, 1.7) + .16 * step(grain(40, 200, .5), 1.1, 1.8) + .035 * h, h, .13))

# 1 다듬은 돌쌓기: 네 단, 단마다 이음이 어긋나고 귀가 닳았다. 겉에는 정 자국이 남았다
rows = 4; tone, height = np.zeros((N, N)), np.zeros((N, N)); row = np.floor(y * rows); v = y * rows - row
for r in range(rows):
    cuts = np.sort((np.array([0, .47, 1]) + .27 * r + rng.uniform(-.04, .04)) % 1)[:3]; cuts = np.unique(np.round(cuts, 3)); cuts = cuts if len(cuts) > 1 else np.array([cuts[0], (cuts[0] + .5) % 1])
    for k in range(len(cuts)):
        a, w = cuts[k], (cuts[(k + 1) % len(cuts)] - cuts[k]) % 1
        if w < .1: continue
        u = (x - a) % 1; here = (row == r) & (u < w)
        edge = np.minimum(np.minimum(u, w - u) * 1.25, np.minimum(v, 1 - v) / rows) + .0022 * grain(8, 60, .9)
        body = step(edge, .002, .016); lean = rng.uniform(-.25, .25)
        tone = np.where(here, rng.uniform(-.085, .085) - .30 * (1 - step(edge, .001, .008)) + .05 * step(edge, .006, .012) * (1 - step(edge, .012, .03)), tone); height = np.where(here, body * 1.5 + lean * (u / w - .5) * .6, height)
pick = step(grain(34, 120, .3, 1, .55), .7, 1.7)
out.append(tile(tone - .10 * pick + .05 * grain(3, 16, 1.2) - .05 * step(grain(3, 30, 1.0, 1, 5), .6, 2.2) + .03 * grain(80, 250, .2), height + .10 * grain(12, 90, .7) - .30 * pick, .24))

# 2 기와: 골 넷, 겹침 넷. 볼록한 수키와와 그 사이의 오목한 암키와가 아래로 내려가며 겹친다
V, F, S = [], [], []
def shell(cx, y0, y1, r, z0, z1, arch, s, n=10):
    base = len(V)
    for yy, zz, k in ((y0, z0, 1), (y1, z1, .94)):
        for i in range(n + 1): a = math.pi * i / n; V.append((cx - r * k * math.cos(a), yy, zz + arch * r * k * math.sin(a)))
    for i in range(n): F.append((base + i, base + i + 1, base + n + 2 + i, base + n + 1 + i)); S.append(s)
for c in range(4):
    for r in range(8): shell((c + .5) / 4 + .125, r / 8, r / 8 + .19, .088, .055, .02, -.55, rng.uniform(-.06, .06))
    for r in range(4): shell((c + .5) / 4, r / 4, r / 4 + .285, .056, .115, .085, 1.0, rng.uniform(-.07, .07))
h, t = cast(V, F, S); h += .0010 * grain(20, 120, .8)
out.append(tile(t + np.clip(hollow(h, 14) * 4.2, -.36, .16) - .05 * step(grain(4, 40, 1.0), .8, 2.0) + .03 * grain(3, 14, 1.2), h, 9))

# 3 청동: 주물의 잔 기포와 빗물이 흘러 생긴 푸른 녹 줄
run = step(grain(3, 60, .9, 1, 7), .3, 1.9); pit = step(grain(50, 200, .5), 1.7, 2.6); h = grain(5, 60, 1.1)
out.append(tile(.23 * run - .09 * step(grain(3, 24, 1.1), .2, 1.8) - .12 * pit + .035 * grain(30, 160, .5), h - 1.6 * pit, .045))

# 4 비늘갑옷: 물고기 비늘처럼 겹친 쇳조각 여덟 줄. 조각마다 못이 하나씩 박혔다
V, F, S = [], [], []
for r in range(9):
    for c in range(8):
        cx, cy, s = (c + .5 + .5 * (r % 2)) / 8, r / 8, rng.uniform(-.05, .05); base = len(V); n = 14
        V.append((cx, cy - .02, .030)); ring = [(cx + .066 * math.sin(a), cy + (.072 if math.cos(a) > 0 else .10) * math.cos(a)) for a in [k * math.tau / n for k in range(n)]]
        for px, py in ring: V.append((px, py, .020 + .16 * (py - cy)))
        V[base] = (cx, cy - .01, .046)
        for k in range(n): F.append((base, base + 1 + k, base + 1 + (k + 1) % n)); S.append(s)
        base = len(V); V.append((cx, cy + .018, .064))
        for k in range(8): V.append((cx + .010 * math.sin(k * math.tau / 8), cy + .018 + .010 * math.cos(k * math.tau / 8), .040))
        for k in range(8): F.append((base, base + 1 + k, base + 1 + (k + 1) % 8)); S.append(.12)
h, t = cast(V, F, S)
out.append(tile(t + np.clip(hollow(h, 12) * 11, -.40, .22) + .025 * grain(30, 160, .5), h, 13))

# 5 옻칠한 나무: 길이로 난 결과 가는 갈라짐
crack = step(grain(14, 200, .5, 1, 30), 1.9, 2.8); h = grain(12, 200, .7, 1, 18)
out.append(tile(.045 * h - .24 * crack + .03 * grain(2, 10, 1.3), .5 * h - 3 * crack, .07))

# 6 석재 판: 고운 겉, 옅은 구름무늬, 위에서 흘러내린 빗물 자국
stain = step(grain(2, 50, 1.0, 1, 9), .5, 2.3); h = grain(50, 230, .4)
out.append(tile(.022 * grain(2, 12, 1.3) - .10 * stain + .04 * step(grain(3, 60, .9, 1, 10), 1.0, 2.4) + .016 * h - .10 * step(grain(60, 220, .4), 2.1, 2.9), h, .035))

# 7 바위: 모난 결로 쪼개진 화강암. 가까운 점의 거리로 면을 나눈다
wx, wy = x + .030 * grain(2, 22, 1.5), y + .030 * grain(2, 22, 1.5); hair = step(grain(2, 7, 1.2), -.5, 1.1)          # 금이 곧지 않게 휘고, 군데군데 끊긴다
def cells(count, seed):
    r = np.random.default_rng(seed); at = r.random((count, 2)); d1, d2, who = np.full((N, N), 9.), np.full((N, N), 9.), np.zeros((N, N), int)
    for k, (px, py) in enumerate(at):
        d = np.hypot((wx - px + .5) % 1 - .5, ((wy - py + .5) % 1 - .5) * 1.7); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, k, who); d1 = np.where(near, d, d1)
    return d1, d2 - d1, who, at, r
h = np.zeros((N, N)); tone = np.zeros((N, N))
for count, amount, seed in ((9, 1.0, 1), (34, .42, 2), (130, .16, 3)):
    _, rim, who, at, r = cells(count, seed); lean = r.uniform(-1, 1, (count, 2)); lift = r.uniform(0, 1, count)
    dx, dy = (x - at[who, 0] + .5) % 1 - .5, (y - at[who, 1] + .5) % 1 - .5
    h += amount * (lift[who] * .8 + (lean[who, 0] * dx + lean[who, 1] * dy) * 2.4 * math.sqrt(count) / 3 - .7 * hair * (1 - step(rim, 0, .07 / math.sqrt(count)))); tone += amount * .10 * (lift[who] - .5) - amount * .15 * hair * (1 - step(rim, 0, .06 / math.sqrt(count)))
h = blur(h, 1.2) + .05 * grain(20, 160, .8)
out.append(tile(tone + .05 * grain(2, 12, 1.2) + np.clip(hollow(h, 10) * .16, -.14, .14) - .10 * step(grain(40, 200, .5), 1.3, 2.0) + .05 * grain(40, 220, .3), h, .32))

# 8 풀: 가는 잎 구천 장
V, F, S = [], [], []
for _ in range(9000):
    px, py, a, long, wide = *rng.random(2), rng.uniform(0, math.tau), rng.uniform(.02, .055), rng.uniform(.0018, .0034); dx, dy = math.cos(a), math.sin(a); z = rng.uniform(0, .03); base = len(V)
    V += [(px - dy * wide, py + dx * wide, z), (px + dy * wide, py - dx * wide, z), (px + dx * long, py + dy * long, z + rng.uniform(.01, .06))]; F.append((base, base + 1, base + 2)); S.append(rng.normal() * .07)
h, t = cast(V, F, S)
out.append(tile(t + np.clip(hollow(h, 9) * 7, -.34, .24) + .05 * grain(2, 9, 1.2), h, 5))

# 9 돌 포장: 어긋나게 놓은 화강석 판 다섯 줄
rows = 5; row = np.floor(y * rows); u = (x * 3 + (row * 2 % 5) / 5 * 1.0) ; edge = np.minimum(np.minimum(u % 1, 1 - u % 1) / 3, np.minimum(y * rows % 1, 1 - y * rows % 1) / rows)
stone = rng.uniform(-.075, .075, (rows, 3))[row.astype(int), (np.floor(u) % 3).astype(int)]; slab = step(edge, .002, .007)
out.append(tile(stone - .30 * (1 - slab) - .10 * step(grain(60, 220, .5), 1.2, 1.9) + .07 * step(grain(60, 220, .5), 1.2, 1.9) + .04 * grain(2, 14, 1.2), slab * 1.4 + .10 * grain(30, 180, .7), .20))

# 10 널판: 틈이 벌어진 여섯 장, 못 자국
u = x * 6; plank = np.floor(u); gap = step(np.minimum(u % 1, 1 - u % 1), .02, .06); shift = rng.integers(0, N, 6)
h = grain(16, 220, .7, 1, 22); rolled = np.zeros_like(h)
for k in range(6): rolled = np.where(plank == k, np.roll(h, shift[k], 0), rolled)
nail = sum(1 - step(np.hypot((u % 1 - c) / 6, (y - d + .5) % 1 - .5), .004, .008) for c in (.25, .75) for d in (.08, .58))
out.append(tile(rng.uniform(-.08, .08, 6)[plank.astype(int)] + .05 * rolled - .40 * (1 - gap) - .30 * nail - .12 * step(grain(10, 200, .5, 1, 26), 1.7, 2.6), gap * 1.6 + .28 * rolled - .6 * nail, .15))

# 11 나뭇잎: 겹겹이 포갠 잎 이천 장
V, F, S = [], [], []
for _ in range(2000):
    px, py, a, long, z = *rng.random(2), rng.uniform(0, math.tau), rng.uniform(.030, .052), rng.uniform(0, .10); wide = long * .30; dx, dy = math.cos(a), math.sin(a); tip = rng.uniform(-.018, .012); base = len(V); s = rng.normal() * .055
    P = lambda along, side, up: (px + dx * along - dy * side, py + dy * along + dx * side, z + up)
    V += [P(-long, 0, 0), P(-.1 * long, wide, .010), P(long, 0, tip), P(-.1 * long, -wide, .010), P(-.1 * long, 0, 0)]; F += [(base, base + 4, base + 1), (base + 4, base + 2, base + 1), (base, base + 3, base + 4), (base + 4, base + 3, base + 2)]; S += [s + .02, s + .02, s - .03, s - .03]
h, t = cast(V, F, S)
out.append(tile(t + np.clip(hollow(h, 16) * 5.5, -.42, .24), h, 4))

# 12 단청: 윗절반은 도리와 창방에 두르는 머리초(양 끝의 연꽃, 색띠, 가운데 뇌록 바탕), 아랫절반은 부재 끝의 꽃
ink = {k: np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for k, c in dict(green='3f7d68', leaf='6fa98a', red='a8372a', orange='d8743c', blue='2b4f86', sky='7ea6c4', white='efe9da', black='1c1b1a', gold='d9ab4a').items()}
paint = np.zeros((N, N, 3)) + ink['green']
def lay(mask, name): paint[mask] = ink[name]
half = y < .5; u = np.minimum(x, 1 - x) * 4; v = y / .5 - .5                          # 띠의 폭을 1로 본 거리. 끝(이음)에서 안쪽으로
r = np.hypot(u, v); turn = np.arctan2(v, u + 1e-9)
for far, name in ((1.62, 'black'), (1.58, 'white'), (1.52, 'blue'), (1.38, 'sky'), (1.30, 'white'), (1.26, 'red'), (1.12, 'orange'), (1.04, 'white'), (1.00, 'green'), (.86, 'leaf'), (.78, 'white')): lay(half & (u + .32 * np.abs(np.cos(v * math.pi * 2)) < far), name)
petal = .43 + .055 * np.abs(np.cos(turn * 4))
for k, name in ((1.10, 'black'), (1.04, 'white'), (.94, 'red'), (.74, 'orange'), (.58, 'white')): lay(half & (r < petal * k), name)
for far, name in ((.21, 'blue'), (.15, 'sky'), (.10, 'gold')): lay(half & (r < far), name)
for a, b, name in ((.46, .51, 'black'), (.42, .46, 'white')): lay(half & (np.abs(v) >= a) & (np.abs(v) < b), name)
lay(half & (u > 1.72) & (np.abs(np.abs(v) - .20) < .018), 'white'); lay(half & (u > 1.76) & (np.abs(v) < .10), 'red'); lay(half & (u > 1.80) & (np.abs(v) < .035), 'gold')
low = ~half; u, v = x - .5, (y - .5) / .5 - .5; r = np.hypot(u, v); turn = np.arctan2(v, u); edge = np.maximum(np.abs(u), np.abs(v))
lay(low & (edge > .44), 'white'); lay(low & (edge > .475), 'black'); petal = .33 + .05 * np.cos(turn * 8)
for k, name in ((1.07, 'black'), (1.0, 'white'), (.88, 'red'), (.66, 'orange'), (.46, 'white'), (.38, 'blue'), (.20, 'gold')): lay(low & (r < petal * k), name)
paint = np.stack([blur(paint[..., k], .8) for k in range(3)], -1) * (1 + .035 * grain(3, 40, .9) - .10 * step(grain(30, 200, .5), 1.7, 2.6))[..., None]
out.append(np.clip(paint, 0, 1))

sheet = np.concatenate(out)[::-1]                                  # 블렌더 그림은 아래 줄이 먼저다
image = bpy.data.images.new('surfaces', N, N * len(out), alpha=False, is_data=True)
image.pixels.foreach_set(np.dstack([sheet, np.ones(sheet.shape[:2])]).astype('f').ravel())
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/gov-surfaces.webp')
image.filepath_raw, image.file_format = path, 'WEBP'
image.save(quality=80)
print('gov-surfaces.webp', sheet.shape, os.path.getsize(path))
