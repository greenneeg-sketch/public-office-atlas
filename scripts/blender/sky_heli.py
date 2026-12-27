"""하늘섬 옥상 헬리포트의 SBS 취재헬기(sky-heli.glb).

실행: Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/sky_heli.py
다음: npx @gltf-transform/cli@4.2.1 meshopt --level high --quantize-position 16 assets/models/sky-heli.glb assets/models/sky-heli.glb
실제 SBS 헬기의 기종과 도색은 공개 자료로 확인하지 못해, 꼬리날개를 테로 감싼 경쌍발 헬기에 SBS 로고 색을 입혀 새로 그렸다.
바닥(스키드 밑)이 y=0, 앞이 +z. 날개와 꼬리날개를 돌리고 기체를 기울이는 일은 src/sky-heli.js가 한다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, ball, begin, block, curve, export, hard, lathe, limb, sculpt, slab, smin, tube

WHITE, NAVY, SKY, AMBER, DARK, STEEL, BLACK = '#f3f5f3', '#005293', '#0086ce', '#f6ac00', '#222b31', '#97a3aa', '#0f1417'
MAST, TAIL = (0, 1.40, .10), (0, 1.0, -2.02)
begin({'body': (0, 0, 0), 'rotor': MAST, 'tail': TAIL, 'pilot': (0, 0, 0), 'badge': (0, 0, 0), 'gimbal': (0, .27, .86)},
      {'paint': (.28, .1, 0), 'glass': (.06, .1, 0), 'steel': (.38, .55, 0), 'rubber': (.75, 0, 0), 'cloth': (.9, 0, 0), 'glow': (.5, 0, 1), 'badge': (.4, 0, 0)})

# ---- 몸통: 앞뒤 자리마다 (z, 가운데 높이, 반높이, 반너비)
KEYS = np.array([(-1.02, .86, .02, .02), (-.98, .86, .10, .10), (-.86, .83, .17, .17), (-.70, .78, .26, .27), (-.45, .72, .37, .37), (-.1, .69, .425, .415), (.35, .685, .43, .42),
                 (.62, .665, .40, .405), (.85, .615, .325, .36), (1.02, .56, .235, .285), (1.14, .515, .15, .195), (1.20, .49, .07, .09), (1.215, .485, .01, .01)])


def flowing(keys, m=10):
    """자리 사이를 매끄럽게 잇는다(z는 늘 커진다)."""
    z, rows = keys[:, 0], []
    slope = np.gradient(keys[:, 1:], z, axis=0)
    for i in range(len(z) - 1):
        d = z[i + 1] - z[i]
        for t in np.linspace(0, 1, m, endpoint=False):
            h = (2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, 3 * t ** 2 - 2 * t ** 3, t ** 3 - t ** 2)
            rows.append([z[i] + t * d, *(h[0] * keys[i, 1:] + h[1] * d * slope[i] + h[2] * keys[i + 1, 1:] + h[3] * d * slope[i + 1])])
    rows = np.array([*rows, keys[-1]])
    rows[:, 2:] = np.maximum(rows[:, 2:], .008)
    return rows


KEYS = flowing(KEYS)


def hull(p, grow=0.0):
    z = np.clip(p[..., 2], KEYS[0, 0], KEYS[-1, 0])
    cy, hh, hw = (np.interp(z, KEYS[:, 0], KEYS[:, i]) for i in (1, 2, 3))
    n = 2.5
    q = (np.abs(p[..., 0] / hw) ** n + np.abs((p[..., 1] - cy) / hh) ** n) ** (1 / n)
    d = (q - 1) * np.minimum(hh, hw) * .92
    return np.maximum(d, np.maximum(p[..., 2] - KEYS[-1, 0], KEYS[0, 0] - p[..., 2])) - grow


def rounded(u, v, cu, cv, hu, hv, r=.05, slant=0.0):
    """모서리가 둥근 네모(옆에서 본 z, y). slant는 높이에 따라 앞뒤로 밀리는 정도."""
    a = np.abs(u - cu - slant * (v - cv)) - hu + r
    b = np.abs(v - cv) - hv + r
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r


def windows(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    side = np.minimum(rounded(z, y, .475, .815, .160, .150, .06, -.22), rounded(z, y, -.02, .815, .235, .150, .06))
    side = np.minimum(side, rounded(z, y, -.44, .83, .10, .11, .05, .15))
    side = np.maximum(side, .22 - np.abs(x))
    # 앞유리: 가운데 기둥을 남기고 이마부터 코까지, 발밑 창
    front = np.maximum(np.maximum(.650 + .10 * np.abs(x) - z - .22 * (y - .815), .60 - y + .12 * (z - .9)), .018 - np.abs(x))
    front = np.maximum(front, y - 1.045)
    chin = np.maximum(np.maximum(.80 - z, y - .432), np.maximum(.35 - y, np.maximum(.05 - np.abs(x), np.abs(x) - .24)))
    return np.minimum(np.minimum(side, front), chin)


LO, HI = (-.46, .22, -1.04), (.46, 1.16, 1.24)
shell = lambda p: np.maximum(np.maximum(hull(p), -np.maximum(hull(p, -.024), -.72 - p[..., 2])), -windows(p))
sculpt('body', 'paint', shell, LO, HI, .0085, WHITE, 16000)
sculpt('body', 'glass', lambda p: np.maximum(np.maximum(hull(p, -.005), -hull(p, -.026)), windows(p) - .008), LO, HI, .0068, '#16303f', 9000)


def overlay(look, color, region, lift, voxel, tris, lo=LO, hi=HI):
    """몸통 겉면을 따라 얇게 덧댄 칠과 문틈"""
    sculpt('body', look, lambda p: np.maximum(np.maximum(hull(p, lift), -hull(p, -.008)), np.maximum(np.maximum(region(p), -windows(p) + .004), p[..., 2] - .30 * (p[..., 1] - .44) - 1.03)), lo, hi, voxel, color, tris)


# 아래를 감싸며 뒤로 갈수록 치켜 올라가는 남색과, 그 위의 하늘색·노란색 띠
sweep = lambda p: .405 + .30 * np.clip((-p[..., 2] - .22) / .74, 0, 1) ** 1.5 + .06 * np.clip(p[..., 2] - .30, 0, 1)
overlay('paint', NAVY, lambda p: p[..., 1] - sweep(p), .003, .008, 6000)
overlay('paint', SKY, lambda p: np.abs(p[..., 1] - sweep(p) - .026) - .016, .003, .007, 3600)
overlay('paint', AMBER, lambda p: np.abs(p[..., 1] - sweep(p) - .053) - .006, .003, .006, 3000)
line = lambda d: np.abs(d) - .0035
doors = lambda p: np.maximum(np.minimum(line(rounded(p[..., 2], p[..., 1], .50, .70, .235, .315, .08, -.12)), line(rounded(p[..., 2], p[..., 1], -.02, .70, .275, .315, .06))), .2 - np.abs(p[..., 0]))
for s in (-1, 1):
    overlay('rubber', '#3a464d', doors, .0045, .0052, 2600, (.24 if s > 0 else -.45, .34, -.34), (.45 if s > 0 else -.24, 1.06, .82))
    for z in (.30, -.24):                                                              # 손잡이
        block('body', 'steel', STEEL, (.012, .016, .07), (s * .424, .655, z), bevel=.004)

# ---- 지붕 위 엔진 덮개와 배기구
cowl = lambda p: smin(np.maximum(limb(p, (0, 1.10, .42), (0, 1.07, -.62), .13, .15), -(p[..., 1] - .98)), np.minimum(limb(p, (.13, 1.09, .05), (.13, 1.06, -.60), .10, .12), limb(p, (-.13, 1.09, .05), (-.13, 1.06, -.60), .10, .12)), .06)
sculpt('body', 'paint', cowl, (-.32, .93, -.84), (.32, 1.30, .62), .0095, lambda p, n: np.where((p[:, 1] < 1.075)[:, None], np.array([.0, .083, .29]), np.array([.90, .91, .90])), 4200)
for s in (-1, 1):
    lathe('body', 'steel', '#5d676d', [(.052, -.06), (.060, .0), (.064, .10), (.052, .11), (.046, .02)], (s * .135, 1.10, -.80), 'z', 18, rot=(.22, -s * .28, 0))
    lathe('body', 'rubber', BLACK, [(.050, 0), (.001, 0)], (s * .135, 1.10, -.775), 'z', 18)
    block('body', 'rubber', BLACK, (.012, .062, .15), (s * .222, 1.115, .02), bevel=.004, rot=(0, 0, -s * .25))     # 공기 흡입구
    for i in range(5):
        block('body', 'steel', STEEL, (.016, .006, .15), (s * .226, 1.092 + i * .012, .02), bevel=0, rot=(0, 0, -s * .25))

# ---- 꼬리 붐, 수평 꼬리날개, 테로 감싼 꼬리날개
sculpt('body', 'paint', lambda p: limb(p, (0, .885, -.62), (0, .985, -1.84), .150, .062), (-.18, .70, -1.92), (.18, 1.07, -.55), .009,
       lambda p, n: np.where((p[:, 1] < .885 + (-.62 - p[:, 2]) * .082 - .008)[:, None], np.array([.0, .083, .29]), np.array([.90, .91, .90])), 2600)
RING = [(.236, -.045), (.252, -.055), (.290, -.034), (.300, 0), (.290, .034), (.252, .055), (.236, .045), (.232, 0), (.236, -.045)]
lathe('body', 'paint', NAVY, RING, TAIL, 'x', 40)
for a in np.arange(3) / 3 * math.tau + .5:
    tube('body', 'steel', STEEL, [(.03, TAIL[1], TAIL[2]), (.03, TAIL[1] + .24 * math.sin(a), TAIL[2] + .24 * math.cos(a))], .009, 8)
lathe('body', 'steel', STEEL, [(.040, .012), (.046, .02), (.040, .055), (.001, .062)], TAIL, 'x', 18)
fin = [(-2.06, 1.27), (-1.86, 1.21), (-2.14, 1.62), (-2.27, 1.62), (-2.20, 1.24)]
slab('body', 'paint', WHITE, fin, -.020, .020, 'x', bevel=.007)
slab('body', 'paint', SKY, [(-2.145, 1.40), (-1.985, 1.40), (-2.05, 1.495), (-2.178, 1.495)], -.0215, .0215, 'x', bevel=0)
slab('body', 'paint', AMBER, [(-2.182, 1.507), (-2.058, 1.507), (-2.075, 1.532), (-2.19, 1.532)], -.0215, .0215, 'x', bevel=0)
slab('body', 'paint', NAVY, [(-2.12, .72), (-1.95, .74), (-2.06, .56), (-2.16, .56)], -.016, .016, 'x', bevel=.005)
tube('body', 'rubber', DARK, curve([(0, .57, -2.13), (0, .53, -2.18), (0, .54, -2.27)]), .011, 8)                  # 꼬리를 지키는 받침
slab('body', 'paint', WHITE, [(-.46, -1.60), (.46, -1.60), (.46, -1.46), (-.46, -1.44)], .948, .968, 'y', bevel=.006)
for s in (-1, 1):
    slab('body', 'paint', NAVY, [(-1.68, .90), (-1.45, .90), (-1.52, 1.09), (-1.66, 1.09)], s * .452, s * .470, 'x', bevel=.004)
    ball('body', 'glow', '#ff4a3a' if s > 0 else '#4dff9a', (s * .474, .96, -1.50), .013, 6, 10)
ball('body', 'glow', '#ff5140', (0, 1.635, -2.20), (.013, .018, .02), 6, 10)

# ---- 스키드
for s in (-1, 1):
    tube('body', 'steel', '#c9d0d2', curve([(s * .40, .13, 1.06), (s * .40, .055, .96), (s * .40, .026, .80), (s * .40, .026, 0), (s * .40, .026, -.72)]), .026, 10)
    block('body', 'rubber', DARK, (.075, .010, .30), (s * .40, .055, .42), bevel=.003)                                 # 발판
for z in (.46, -.40):
    tube('body', 'steel', '#c9d0d2', curve([(-.40, .03, z), (-.36, .13, z), (-.22, .265, z), (0, .285, z), (.22, .265, z), (.36, .13, z), (.40, .03, z)]), .020, 10)

# ---- 취재 장비: 코밑 카메라, 탐조등, 와이어 커터, 안테나
lathe('body', 'steel', DARK, [(.050, .29), (.056, .31), (.05, .36)], (0, 0, .86), 'y', 18)
ball('gimbal', 'steel', '#2d383f', (0, .215, .86), .075, 14, 24)
for x, y, r in ((-.024, .225, .024), (.028, .205, .017), (.024, .245, .012)):
    lathe('gimbal', 'steel', STEEL, [(r + .004, .058), (r + .004, .074), (r, .074)], (x, y, .86), 'z', 16)
    lathe('gimbal', 'glass', '#0d2b3c', [(r, .071), (.001, .073)], (x, y, .86), 'z', 16)
lathe('body', 'steel', DARK, [(.020, -.06), (.045, -.05), (.050, .04), (.044, .045)], (.20, .235, .52), 'z', 18)
lathe('body', 'glow', '#fff3cf', [(.043, .040), (.001, .042)], (.20, .235, .52), 'z', 18)
block('body', 'steel', DARK, (.02, .05, .03), (.20, .285, .50), bevel=.004)
slab('body', 'steel', DARK, [(.66, 1.05), (.74, 1.03), (.76, 1.15), (.73, 1.16)], -.006, .006, 'x', bevel=.002)
tube('body', 'steel', DARK, [(0, .93, -1.05), (0, 1.13, -1.13)], .006, 6)
ball('body', 'glow', '#ff5140', (0, .245, -.10), (.018, .014, .018), 6, 10)

# ---- 조종실: 바닥, 의자, 계기판
block('body', 'cloth', '#39434a', (.50, .02, 1.05), (0, .42, .17), bevel=0)
block('body', 'cloth', '#4b565d', (.46, .40, .02), (0, .72, -.50), bevel=0)
for x, z in ((-.17, .36), (.17, .36), (-.18, -.22), (0, -.22), (.18, -.22)):
    wide = .23 if z > 0 else .16
    block('body', 'cloth', '#2f4a5e', (wide, .07, .22), (x, .47, z), bevel=.02)
    block('body', 'cloth', '#2f4a5e', (wide, .34, .06), (x, .65, z - .13), bevel=.02, rot=(-.14, 0, 0))
    block('body', 'cloth', '#3d5a70', (wide * .55, .09, .05), (x, .86, z - .16), bevel=.018, rot=(-.14, 0, 0))
    block('body', 'cloth', '#262e33', (wide * .7, .08, .16), (x, .41, z), bevel=0)
slab('body', 'rubber', '#1b2328', [(.70, .42), (.92, .42), (.88, .60), (.76, .655), (.70, .64)], -.24, .24, 'x', bevel=.012)
for x in (-.15, -.05, .05, .15):
    block('body', 'glow', '#5fb9d8', (.075, .06, .004), (x, .59, .698), bevel=0)
block('body', 'rubber', '#1b2328', (.10, .12, .28), (0, .44, .56), bevel=.01)
for x in (-.17, .17):
    tube('body', 'steel', DARK, curve([(x, .38, .62), (x, .50, .56), (x, .56, .55)]), .008, 8)

# ---- 조종사(탔을 때만 보인다)
P = 'pilot'
for part, at, r in (('#24557f', (.17, .62, .325), (.085, .125, .062)), ('#24557f', (.17, .72, .32), (.098, .05, .055))):
    ball(P, 'cloth', part, at, r, 10, 16)
ball(P, 'cloth', '#e6b893', (.17, .845, .345), (.050, .060, .054), 12, 18)
ball(P, 'paint', WHITE, (.17, .868, .330), (.062, .060, .066), 12, 20)
block(P, 'glass', '#101d26', (.092, .030, .03), (.17, .858, .388), bevel=.010)
tube(P, 'rubber', DARK, curve([(.225, .84, .35), (.225, .81, .39), (.185, .806, .405)]), .005, 6)
for s in (-1, 1):
    tube(P, 'cloth', '#24557f', curve([(.17 + s * .085, .72, .33), (.17 + s * .11, .61, .39), (.17 + s * .02, .565, .52)]), lambda u: .032 - .010 * u, 10)
    tube(P, 'cloth', '#27323a', curve([(.17 + s * .045, .515, .34), (.17 + s * .055, .53, .52), (.17 + s * .05, .41, .64)]), lambda u: .040 - .012 * u, 10)

# ---- 주날개: 네 장, 허브와 피치 링크
R = 'rotor'
lathe('body', 'steel', STEEL, [(.055, 1.20), (.040, 1.25), (.028, 1.29), (.028, 1.37)], (0, 0, MAST[2]), 'y', 18)
lathe(R, 'steel', '#7b878e', [(.045, -.05), (.075, -.03), (.080, .015), (.050, .04), (.001, .055)], MAST, 'y', 20)
for i in range(4):
    a = i * math.pi / 2
    k, s = math.cos(a), math.sin(a)
    put = lambda r, c, h: (MAST[0] + r * k - c * s, MAST[1] + h, MAST[2] + r * s + c * k)
    sag = lambda r: .018 - .050 * (r / 1.6) ** 2                                       # 서 있을 때 끝이 조금 처진다
    tube(R, 'steel', DARK, [put(.05, 0, .0), put(.26, 0, .012)], .022, 8)
    sections = [(.22, .035, .030), (.32, .060, .018), (1.45, .058, .012), (1.55, .052, .010), (1.60, .024, .006)]
    for colour, span in (('#2a3338', sections[:3]), (AMBER, sections[2:])):
        v, f = [], []
        for r, half, thick in span:
            v += [put(r, half, sag(r) - .004), put(r, half * .35, sag(r) + thick / 2), put(r, -half, sag(r)), put(r, half * .35, sag(r) - thick / 2)]
        for j in range(len(span) - 1):
            f += [(j * 4 + q, j * 4 + (q + 1) % 4, j * 4 + 4 + (q + 1) % 4, j * 4 + 4 + q) for q in range(4)]
        f += [(0, 1, 2, 3), tuple(len(v) - 4 + q for q in (3, 2, 1, 0))]
        hard(R, 'paint', colour, v, f, sharp=50)
    tube(R, 'steel', STEEL, [put(.11, .06, -.10), put(.13, .055, .012)], .007, 6)

# ---- 꼬리날개(가로축으로 돈다)
T = 'tail'
lathe(T, 'steel', '#7b878e', [(.001, -.045), (.040, -.035), (.044, .010), (.001, .012)], TAIL, 'x', 16)
for i in range(9):
    a = i / 9 * math.tau
    at = lambda r, d, x: (TAIL[0] + x, TAIL[1] + r * math.sin(a + d), TAIL[2] + r * math.cos(a + d))
    hard(T, 'steel', '#d7dcdd', [at(.035, -.20, -.028), at(.035, .20, .002), at(.222, .055, -.002), at(.222, -.075, -.022)], [(0, 1, 2, 3), (3, 2, 1, 0)])

# ---- 로고 자리: 뒷문 아래와 꼬리 붐 위쪽, 몸통 겉면을 따라 휜다. 그림은 sky-heli.js가 입힌다.
def patch(z0, z1, y0, y1, surface, side, n=16, m=6):
    zs, ys = np.linspace(z0, z1, n + 1), np.linspace(y0, y1, m + 1)
    v = [(side * surface(y, z), y, z) for z in zs for y in ys]
    f = [(i * (m + 1) + j, (i + 1) * (m + 1) + j, (i + 1) * (m + 1) + j + 1, i * (m + 1) + j + 1) for i in range(n) for j in range(m)]
    hard('badge', 'badge', '#ffffff', v, [q if side < 0 else q[::-1] for q in f])


def skin(y, z, grow=.007):
    xs = np.linspace(0, .6, 1500)
    d = hull(np.stack([xs, np.full(1500, y), np.full(1500, z)], -1))
    return xs[np.argmin(np.abs(d))] + grow


if __name__ == '__main__':
    for s in (-1, 1):
        patch(-.235, .195, .474, .655, skin, s)
    export('sky-heli.glb', reach=.35, dark=.5, samples=24, compress=True)
