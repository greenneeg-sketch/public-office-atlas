"""UFO와 취재 드론.

실행: Blender --background --python scripts/blender/aircraft.py
UFO는 index.html의 ufo 그룹, 드론은 src/map-drone.js의 model·rotor 그룹 좌표와 같다.
UFO 테두리의 깜박이는 등 12개와 빔, 투명한 돔은 지도 코드가 그린다. 드론 카메라는 앞(+z)을 본다.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import V3, ball, begin, block, curve, ellipsoid, export, hard, lathe, limb, sculpt, slab, smin, tube
from people import side, smax

begin({'ufo': (0, 0, 0), 'drone': (0, 0, 0), 'rotor': (0, 0, 0)},
      {'metal': (.34, .42, 0), 'matte': (.7, 0, 0), 'gloss': (.18, .1, 0), 'window': (.4, 0, 1), 'emitter': (.4, 0, 1),
       'front-light': (.5, 0, 1), 'rear-light': (.5, 0, 1), 'blade': (.5, 0, 1), 'blur': (.5, 0, 1)})
U = 'ufo'


# ==== UFO: 어두운 뼈대 위에 금속판을 틈을 두고 덮는다
def plates(profile, count, tones, gap=.010, thick=.014, turn=0, steps=4):
    for i in range(count):
        a0 = (i + turn) / count * math.tau
        a1 = a0 + math.tau / count
        for j, ring in enumerate(profile):
            r0, y0 = ring[0]; r1, y1 = ring[-1]
            n = math.hypot(r1 - r0, y1 - y0)
            v, m = [], steps + 1
            for lift in (0, thick):
                for k, (r, y) in enumerate(ring):
                    s = gap * (1 if k == 0 else -1 if k == len(ring) - 1 else 0) / n
                    r_, y_ = r + (r1 - r0) * s, y + (y1 - y0) * s
                    nr, ny = -(y1 - y0) / n, (r1 - r0) / n
                    flip = 1 if ny * (1 if y0 + y1 > -.1 else -1) > 0 else -1
                    r_, y_ = r_ + nr * lift * flip, y_ + ny * lift * flip
                    pad = gap / max(r_, .1)
                    v += [(r_ * math.cos(a), y_, r_ * math.sin(a)) for a in np.linspace(a0 + pad, a1 - pad, m)]
            q = len(ring)
            top = q * m
            f = []
            for base in (0, top):
                f += [(base + k * m + c, base + k * m + c + 1, base + (k + 1) * m + c + 1, base + (k + 1) * m + c) for k in range(q - 1) for c in range(steps)]
            edge = [c for c in range(m)] + [k * m + steps for k in range(1, q)] + [(q - 1) * m + c for c in range(steps - 1, -1, -1)] + [k * m for k in range(q - 2, 0, -1)]
            f += [(edge[k], edge[(k + 1) % len(edge)], top + edge[(k + 1) % len(edge)], top + edge[k]) for k in range(len(edge))]
            hard(U, 'metal', tones[(i * 3 + j * 5 + i // 4) % len(tones)], v, f, sharp=40)


lathe(U, 'matte', '#27333c', [(.001, -.30), (.42, -.285), (.80, -.215), (1.10, -.11), (1.13, -.04), (1.08, .03), (.80, .150), (.55, .215), (.001, .22)], (0, 0, 0), n=56)
SILVER = ['#c3ced5', '#b2bfc8', '#cdd7dc', '#a7b5bf']
plates([[(1.085, .035), (.95, .098), (.815, .150)], [(.815, .150), (.70, .188), (.600, .212)]], 16, SILVER)
plates([[(.47, -.275), (.64, -.250), (.80, -.212)], [(.80, -.212), (.95, -.168), (1.075, -.118)]], 16, ['#8d9ba6', '#9caab3', '#83919c'], turn=.5)
lathe(U, 'metal', '#8b99a3', [(1.09, -.135), (1.165, -.125), (1.20, -.065), (1.165, -.005), (1.09, .02)], (0, 0, 0), n=56)      # 테두리
lathe(U, 'metal', '#dbe3e6', [(1.188, -.080), (1.212, -.065), (1.188, -.050)], (0, 0, 0), n=56)
for i in range(12):                                                                                                                # 깜박이는 등의 받침
    a = i / 12 * math.tau
    c = (1.19 * math.cos(a), -.145, 1.19 * math.sin(a))
    lathe(U, 'metal', '#7d8c97', [(.080, .062), (.098, .030), (.098, .016), (.086, .012)], c, n=16)
for i in range(16):                                                                                                                # 돔 아래 창
    a = (i + .5) / 16 * math.tau
    for look, color, w, h_, out in (('metal', '#5d6c77', .150, .082, 0), ('window', '#ffe7a6', .112, .050, .012)):
        block(U, look, color, (w, h_, .05), (0, .235, .552 + out), bevel=.012, rot=(-.42, 0, 0), at_=(0, .235, .552))
        from figure import objects, read, to_blender
        o = objects[-1]
        p = read(o.data, 'co')
        s, k = math.sin(a), math.cos(a)
        o.data.vertices.foreach_set('co', to_blender(np.stack([p[:, 0] * k + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * k], 1)).astype('f').ravel())
        o.data.update()
lathe(U, 'metal', '#74838e', [(.575, .215), (.560, .275), (.535, .285), (.520, .270)], (0, 0, 0), n=48)                            # 돔 테
for i in range(3):                                                                                                                 # 돔 살
    a = i / 3 * math.pi
    tube(U, 'metal', '#93a2ac', [(.526 * math.cos(t) * math.cos(a), .18 + .526 * math.sin(t), .526 * math.cos(t) * math.sin(a)) for t in np.linspace(.17, math.pi - .17, 25)], .011, 6)
lathe(U, 'metal', '#74838e', [(.07, .700), (.055, .722), (.001, .728)], (0, 0, 0), n=16)
# 아래쪽 빔 발사구와 착륙 다리 덮개
lathe(U, 'metal', '#55646f', [(.46, -.28), (.45, -.335), (.36, -.345), (.34, -.30)], (0, 0, 0), n=40)
lathe(U, 'emitter', '#bff5e2', [(.335, -.322), (.27, -.328), (.265, -.318)], (0, 0, 0), n=40)
lathe(U, 'metal', '#3f4d57', [(.265, -.30), (.255, -.345), (.185, -.350), (.17, -.315)], (0, 0, 0), n=32)
ball(U, 'emitter', '#e9fff7', (0, -.312, 0), (.165, .050, .165), 8, 24)
for i in range(3):
    a = (i + .25) / 3 * math.tau
    lathe(U, 'metal', '#6b7a85', [(.085, .03), (.088, -.012), (.06, -.030), (.001, -.032)], (.66 * math.cos(a), -.262, .66 * math.sin(a)), n=16)
# 조종사와 조종대
def pilot(p):
    q = side(p)
    d = ellipsoid(p, (0, .535, .0), (.118, .100, .112))
    d = smin(d, ellipsoid(p, (0, .445, .030), (.055, .060, .050)), .08)
    d = smin(d, limb(p, (0, .44, 0), (0, .33, -.01), .024, .028), .03)
    d = smin(d, limb(q, (0, .325, -.01), (.105, .305, -.005), .042, .036), .05)
    d = smin(d, limb(q, (.115, .30, 0), (.135, .235, .12), .026, .020), .03)
    return smin(d, ellipsoid(p, (0, .25, -.01), (.085, .11, .065)), .05)


sculpt(U, 'matte', pilot, (-.2, .16, -.14), (.2, .67, .2), .011, '#6d9a7d', 1300)
for s in (-1, 1):
    ball(U, 'gloss', '#0b1210', (s * .052, .505, .088), (.043, .025, .022), 8, 14, rot=(0, s * .5, s * .5))
    ball(U, 'window', '#d8f3e6', (s * .043, .514, .110), (.006, .004, .002), 4, 6)
block(U, 'matte', '#33424d', (.34, .07, .12), (0, .235, .245), top=(.9, .5), bevel=.012)
for i, c in enumerate(('#ff7d5a', '#ffe28a', '#7ff0c8', '#ffe28a')):
    ball(U, 'window', c, (-.105 + i * .07, .274, .235), (.014, .008, .014), 5, 8)

# ==== 취재 드론
D, WHITE, DARK, ORANGE = 'drone', '#e7edec', '#22323c', '#e0812b'
slab(D, 'matte', WHITE, [(-.10, .43), (.10, .43), (.20, .33), (.265, .10), (.265, -.14), (.17, -.40), (-.17, -.40), (-.265, -.14), (-.265, .10), (-.20, .33)],
     .0, .125, 'y', bevel=.034, inset=.78, segments=3)
slab(D, 'matte', DARK, [(-.09, .40), (.09, .40), (.19, .31), (.25, .10), (.25, -.13), (.16, -.38), (-.16, -.38), (-.25, -.13), (-.25, .10), (-.19, .31)],
     .012, -.085, 'y', bevel=.022, inset=.84)
slab(D, 'matte', ORANGE, [(-.115, .06), (.115, .06), (.10, -.25), (-.10, -.25)], .115, .150, 'y', bevel=.010, inset=.94)              # 배터리 덮개
for i in range(4):
    block(D, 'front-light' if i < 3 else 'matte', '#8dffc6' if i < 3 else '#6b4a2e', (.018, .006, .010), (-.036 + i * .024, .151, -.215), bevel=0)
block(D, 'matte', '#a85d1d', (.13, .006, .012), (0, .151, .03), bevel=0)
for i in range(4):                                                                                                                      # 뒤 방열구
    block(D, 'matte', DARK, (.19 - i * .012, .010, .02), (0, .035 + i * .019, -.392 + i * .012), bevel=0)
for s in (-1, 1):
    ball(D, 'gloss', '#111a20', (s * .085, .052, .405), (.025, .020, .018), 6, 12, rot=(0, s * .3, 0))                              # 앞 충돌 감지기
    tube(D, 'matte', DARK, curve([(s * .17, -.06, .13), (s * .235, -.15, .13), (s * .25, -.215, .13)], 5), .014, 7)                  # 착륙 다리
    tube(D, 'matte', DARK, curve([(s * .17, -.06, -.20), (s * .235, -.15, -.20), (s * .25, -.215, -.20)], 5), .014, 7)
    tube(D, 'matte', DARK, curve([(s * .25, -.200, .235), (s * .25, -.222, .19), (s * .25, -.222, -.26), (s * .25, -.200, -.305)], 5), .016, 8)
    tube(D, 'matte', DARK, [(s * .10, .10, -.33), (s * .125, .27, -.36)], .008, 6)                                                   # 안테나
    ball(D, 'matte', ORANGE, (s * .125, .275, -.361), .012, 6, 8)
    for z in (-1, 1):
        root, end = V3(s * .19, .045, z * .19), V3(s * .65, .040, z * .42)
        way = (end - root) / np.linalg.norm(end - root)
        a = math.atan2(way[0], way[2])
        c = (root + end) / 2
        block(D, 'matte', WHITE, (.088, .058, .50), tuple(c), bevel=.020, rot=(0, a, 0))
        block(D, 'matte', DARK, (.050, .030, .46), (c[0], .012, c[2]), bevel=.008, rot=(0, a, 0))
        block(D, 'matte', ORANGE, (.092, .062, .040), tuple(root + way * .36), bevel=.012, rot=(0, a, 0))
        o = (end[0], 0, end[2])
        lathe(D, 'matte', DARK, [(.060, -.022), (.078, -.005), (.080, .060), (.070, .072)], o, n=20)
        lathe(D, 'metal', '#b9c3c7', [(.066, .070), (.069, .080), (.069, .112), (.052, .124), (.016, .126), (.016, .140)], o, n=20)
        for k in range(6):
            t = k / 6 * math.tau
            block(D, 'matte', '#5a3a20', (.012, .026, .010), (o[0] + .069 * math.cos(t), .096, o[2] + .069 * math.sin(t)), bevel=0, rot=(0, -t, 0))
        ball(D, 'front-light' if z == 1 else 'rear-light', '#75ffb9' if z == 1 else '#ff7d4a', (o[0], -.024, o[2] + .005), (.043, .020, .043), 6, 14)
# 짐벌 카메라: 렌즈 끝 z .44
tube(D, 'matte', DARK, curve([(0, -.075, .235), (0, -.125, .215), (.095, -.14, .235), (.098, -.14, .31)], 6), .014, 8)
lathe(D, 'matte', '#33454f', [(.055, 0), (.055, -.026), (.04, -.034)], (0, -.066, .23), n=18)
block(D, 'matte', DARK, (.165, .130, .145), (0, -.142, .315), bevel=.028, segments=3)
lathe(D, 'matte', '#15222a', [(.058, .37), (.062, .385), (.062, .428), (.052, .432), (.048, .405), (.001, .405)], (0, -.142, 0), 'z', 24)
lathe(D, 'metal', '#8c9aa1', [(.0625, .396), (.0645, .399), (.0645, .406), (.0625, .409)], (0, -.142, 0), 'z', 24)
ball(D, 'gloss', '#2f6f8c', (0, -.142, .404), (.046, .046, .018), 8, 20)
ball(D, 'gloss', '#d6f1f7', (-.016, -.126, .419), (.010, .008, .003), 5, 8)
ball(D, 'rear-light', '#ff4a35', (.058, -.092, .384), (.007, .007, .004), 5, 8)
# 날개: 비틀린 두 날
for turn in (0, math.pi):
    v, m = [], 11
    for r in np.linspace(.03, .282, m):
        u = (r - .03) / .252
        chord = .019 + .030 * math.sin(math.pi * min(1, u * 1.35 + .12)) * (1 - .55 * u)
        pitch = .48 - .30 * u
        for e, y in ((-1, 0), (0, .006), (1, 0), (0, -.003)):
            z, y_ = e * chord * math.cos(pitch), y - e * chord * math.sin(pitch)
            v.append((r * math.cos(turn) - z * math.sin(turn), y_, r * math.sin(turn) + z * math.cos(turn)))
    f = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(m - 1) for k in range(4)] + [(0, 1, 2, 3), tuple((m - 1) * 4 + k for k in range(4))]
    hard('rotor', 'blade', '#20313b', v, f, sharp=60)
lathe('rotor', 'blade', '#20313b', [(.034, -.014), (.038, .008), (.024, .020), (.001, .023)], (0, 0, 0), n=16)
lathe('rotor', 'blur', '#5d7480', [(.06, .001), (.285, .001)], (0, 0, 0), n=32)
export('aircraft.glb', reach=.16, dark=.5, apart=True)
