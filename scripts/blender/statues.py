"""광화문광장의 두 동상: 충무공 이순신 장군상과 세종대왕상. 실물 사진을 보고 비례와 옷 무늬를 맞췄다.
고운 모형을 빚어 굴곡과 그늘을 assets/statues.webp 한 장에 옮기고, 가벼운 모형만 assets/models/statues.glb로 내보낸다.
그림의 위 2/3은 겉면이 향하는 쪽(왼쪽 장군, 오른쪽 세종), 아래 1/3의 왼쪽 절반은 그늘이다. 멀리서 보는 모습은 statues-far.json에 적어 gov.py가 쓴다.
실행: blender -b -P scripts/blender/statues.py -- admiral|king [볼 그림의 자리]   그다음  -- join"""
import json, math, os, sys
import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from clay import A, Clay, along, block, curve, dragon, ell, framed, lathe, limb, rod, scales, smooth, stroke
ARGS = sys.argv[sys.argv.index('--') + 1:]; WHO = ARGS[0]; WORK = os.environ.get('CLAY', '/tmp'); SIZE = 1024
LOOK = ARGS[1] if len(ARGS) > 1 else None
bump = lambda d, r: np.exp(-(d / r) ** 2)
line = lambda d, r: bump(d, r)
MIRROR = (-1, 1)


def head(at, s, step, full=1., gaunt=0., beard=1., tilt=0., smile=0.):
    """얼굴. s는 눈에서 턱까지. full은 볼살, gaunt는 광대와 눈썹의 힘"""
    brow0, brow1, up = .175 - .05 * gaunt + .045 * smile, .165 + .05 * gaunt - .050 * smile, .040 * smile
    W = lambda x, y, z: (at[0] + x * s, at[1] + y * s, at[2] + (z - y * tilt) * s); C = Clay(W(-1.05, -2.3 * beard - .15, -1.15), W(1.05, 1.1, 1.35), step); E = lambda x, y, z, a, b, c, t=None: ell(W(x, y, z), (a * s, b * s, c * s), t)
    L = lambda P, R, bend=True, flat=(1, 1, 1): limb([W(*p) for p in P], [r * s for r in R], bend, flat); f = full
    C.add(E(0, .30, -.10, .72, .72, .84), E(0, -.30, .10, .58 * f, .66, .62), E(0, -.74, .44, .25 * f, .20, .22), k=.22 * s)
    C.add(*(E(k * .40, -.20 - .04 * gaunt, .44, .22 * f, .18, .22) for k in MIRROR), *(E(k * .31, -.50, .28, .23 * f, .24, .26) for k in MIRROR), k=.16 * s)
    C.add(L([(-.46, .16, .52), (-.22, .20, .70), (0, .15, .73), (.22, .20, .70), (.46, .16, .52)], [.08, .11, .09, .11, .08]), k=.12 * s)
    C.cut(*(E(k * .29, -.005, .80, .20, .095, .13) for k in MIRROR), k=.10 * s)
    for k in MIRROR:
        C.add(E(k * .29, -.01, .585, .19, .13, .145), k=.03 * s)
        C.add(L([(k * .115, -.050, .705), (k * .20, .035, .742), (k * .31, .055, .735), (k * .44, .005, .640), (k * .50, -.03, .57)], [.018, .030, .034, .030, .014]), L([(k * .13, -.065, .705), (k * .22, -.095, .728), (k * .33, -.085, .712), (k * .44, -.035, .630)], [.012, .020, .022, .012]), k=.02 * s)
        C.cut(L([(k * .15, -.030, .755), (k * .28, -.012, .770), (k * .42, -.018, .680)], [.007, .020, .007]), k=.012 * s); C.cut(E(k * .285, -.012, .765, .042, .042, .045), k=.008 * s)
        C.add(L([(k * .10, brow0, .80), (k * .28, .225 + .02 * gaunt, .775), (k * .50, brow1, .56)], [.030, .042, .018]), k=.03 * s)                                       # 눈썹
    C.add(L([(0, .14, .73), (0, -.06, .84), (0, -.25, .95)], [.075, .080, .098]), k=.10 * s); C.add(*(E(k * .105, -.275, .865, .075, .068, .095) for k in MIRROR), k=.045 * s); C.cut(*(E(k * .062, -.345, .895, .030, .024, .040) for k in MIRROR), k=.015 * s)
    C.cut(*(L([(k * .19, -.28, .82), (k * .29, -.45, .735), (k * .33, -.58, .63)], [.016, .022, .010]) for k in MIRROR), k=.07 * s)
    C.add(L([(-.22, -.535 + up, .705), (-.08, -.500, .805), (0, -.512, .818), (.08, -.500, .805), (.22, -.535 + up, .705)], [.016, .030, .028, .030, .016]), L([(-.18, -.580 + up * .7, .705), (0, -.600, .795), (.18, -.580 + up * .7, .705)], [.018, .038, .018]), k=.03 * s)
    C.cut(L([(-.25, -.545 + up * 1.4, .72), (-.07, -.547, .848), (.07, -.547, .848), (.25, -.545 + up * 1.4, .72)], [.010, .013, .013, .010]), k=.02 * s)
    for k in MIRROR:                                            # 귀와 콧수염
        C.add(E(k * .70, -.06, -.06, .070, .235, .145, (0, k * .35, 0)), E(k * .69, -.27, .0, .055, .080, .070), k=.03 * s); C.cut(E(k * .765, -.03, -.01, .040, .130, .070, (0, k * .35, 0)), k=.02 * s)
        C.add(L([(k * .03, -.425, .87), (k * .15, -.450 + up * .4, .825), (k * .28, -.570 + up, .71), (k * .335, -.74 + up * 2, .61)], [.034 - up * .3, .046 - up * .5, .036 - up * .4, .010]), k=.02 * s)
    C.add(L([(0, -.80, .60), (0, -1.02, .62), (0, -1.30 * beard, .60), (0, -1.62 * beard, .54)], [.130, .185, .135, .020], flat=(1, 1, .62)), k=.06 * s)
    C.add(L([(0, -.55, -.12), (0, -1.45, -.20)], [.42, .47], False), k=.10 * s)
    def hair(P, N):
        x, y, z = ((P - np.array(at)) / s).T; z = z + y * tilt; out = np.zeros(len(P)); chin = smooth(-.70, -.86, y) * smooth(.34, .20, np.abs(x)) * smooth(.30, .45, z); out += chin * (.012 * np.sin(x * 118 / (1 + .2 * np.maximum(0, -y - 1)) + 1.8 * np.sin(y * 5)) + .008 * np.sin(x * 47 + 2 * np.sin(y * 4)))
        lip = np.zeros(len(P))
        for k in MIRROR: h, w = stroke(x, y, [(k * .03, -.425), (k * .15, -.450 + up * .4), (k * .28, -.570 + up), (k * .335, -.74 + up * 2)], [.06, .06, .05, .03]); lip = np.maximum(lip, h * np.sin((y + k * x * .6) * 80))
        brow = np.zeros(len(P))
        for k in MIRROR: h, w = stroke(x, y, [(k * .10, brow0), (k * .28, .225 + .02 * gaunt), (k * .50, brow1)], [.05]); brow = np.maximum(brow, h * np.sin((x * k * 1.2 + y * .8) * 75))
        return s * (out + (z > .35) * (.011 * lip + .009 * brow))
    return C.mesh('head', hair)


def fingers(C, roots, radii, k=.003):
    for P, r in zip(roots, radii): C.add(limb(P, [r, r * .98, r * .92, r * .72]), k=k)


def admiral():
    out = []; B = Clay((-.42, -.005, -.30), (.42, .86, .30), .0026)
    # 두루마기: 두 다리 사이로 깊은 주름이 모이고 자락 끝이 물결친다
    robe = [(.012, .012, .0, .258, .182), (.08, .010, .0, .238, .172), (.20, .006, .0, .208, .155), (.34, .004, .0, .178, .138), (.46, .003, .0, .154, .122), (.54, .004, .0, .143, .114), (.60, .006, .0, .140, .110), (.66, .008, .0, .150, .114), (.72, .008, -.002, .158, .112), (.758, .006, -.006, .140, .096), (.785, .004, -.006, .098, .074), (.825, .0, .0, .052, .054)]
    def folds(a, y):
        low = smooth(.50, .02, y); c = a + .10 * np.sin(y * 9); deep = np.exp(-(a / .62) ** 2)
        return low * (.016 * deep * (np.abs(np.sin(c * 6.2 + .3)) ** .7 - .55) + .0085 * (1 - deep) * np.sin(c * 11 + 1.1 * np.sin(a * 2)) + .012 * np.sin(a * 5 + .6) * smooth(.16, .0, y))
    B.add(lathe(robe, folds)); B.add(limb([(-.075, .50, .02), (-.108, .28, .076), (-.135, .09, .098)], [.076, .074, .076]), limb([(.085, .50, .0), (.128, .28, .034), (.160, .09, .040)], [.076, .074, .076]), k=.05)
    B.cut(ell((.0, .015, .175), (.10, .05, .07)), k=.03)
    B.add(*(ell((k * .165, .738, -.006), (.075, .058, .068)) for k in MIRROR), k=.03)
    # 갑옷 자락 두 폭과 뒷자락. 앞이 벌어지며 뒤로 돌아간다
    RA, RY = np.radians([0, 5, 15, 33, 55, 80, 102, 122]), [.505, .430, .300, .200, .152, .160, .190, .30]; LA, LY = np.radians([0, 8, 26, 48, 72, 98, 122]), [.505, .445, .330, .225, .168, .170, .30]
    coat = [(y, x, z, a + .004, b + .004) for y, x, z, a, b in robe if .08 <= y <= .60]
    def edge(a, y, far):                                        # 자락 테두리까지의 거리(안쪽이 +)
        low = np.where(a > 0, along(np.abs(a), RA, RY), along(np.abs(a), LA, LY)); e = .02; slope = (np.where(a > 0, along(np.abs(a) + e, RA, RY), along(np.abs(a) + e, LA, LY)) - low) / e / np.maximum(far, .05); side = np.radians(119) - np.abs(a)
        return np.minimum((y - low) / np.sqrt(1 + slope ** 2), side * far)
    legs = lambda a, y: .016 * smooth(.48, .25, y) * (np.exp(-((a + .62) / .45) ** 2) + .6 * np.exp(-((a - .72) / .5) ** 2))
    B.add(lathe(coat, legs, shell=(.013, .0065), mask=edge), k=.004)
    B.add(lathe(coat, lambda a, y: legs(a, y) + .0050 * (.75 + .25 * np.sin((y * 1.1 + a * .16) * 330)), shell=(.0165, .0105), mask=lambda a, y, far: np.minimum(edge(a, y, far), .0125 - edge(a, y, far))), k=.003)       # 술을 꼬아 두른 테두리
    back = lambda a, y, far: np.minimum((np.abs(a) - np.radians(128)) * far, y - .165 - .02 * np.cos(a * 2)); B.add(lathe(coat, None, shell=(.010, .0065), mask=back), k=.004); B.add(lathe(coat, None, shell=(.0115, .0080), mask=lambda a, y, far: np.minimum(back(a, y, far), .011 - back(a, y, far))), k=.003)
    hip = lambda a, y: .438 + .055 * np.exp(-(a / .16) ** 2) - .020 * np.cos(a * 2.2) * smooth(.1, .5, np.abs(a)); over = lambda a, y, far: np.minimum(np.minimum(y - hip(a, y), .532 - y), (np.radians(150) - np.abs(a)) * far)
    B.add(lathe(coat, None, shell=(.0225, .0065), mask=lambda a, y, far: np.minimum(over(a, y, far), (np.abs(a) - .10) * far)), k=.004)
    B.add(lathe(coat, lambda a, y: .004 * np.sin((y + a * .16) * 330) * .5, shell=(.024, .0085), mask=lambda a, y, far: np.minimum(np.minimum(np.minimum(y - hip(a, y), .532 - y), .0125 - y + hip(a, y)), np.minimum(np.radians(150) - np.abs(a), np.abs(a) - .10) * far)), k=.003)
    plate = lambda a, y, far: np.minimum(np.minimum(y - .490, .572 - y), (.70 - np.abs(a + .03)) * far) - .018 * smooth(.030, .0, np.minimum(y - .490, 1)) * smooth(.45, .70, np.abs(a + .03))
    B.add(lathe(coat, None, shell=(.0215, .0085), mask=plate), k=.004)
    # 띠 셋: 가슴 밑, 허리, 비스듬히 늘어진 전대
    girdle = [(y, x, z, a, b) for y, x, z, a, b in robe if .46 <= y <= .72]
    ringed = lambda y0, y1, off, thick, wave=None: lathe(girdle, wave, shell=(off, thick), mask=lambda a, y, far: np.minimum(y - y0, y1 - y))
    B.add(ringed(.638, .652, .006, .0045), ringed(.603, .628, .007, .0055), k=.003)
    slant = lambda a: .612 - .052 * smooth(.05, 1.15, np.abs(a + .10)) - .004 * np.cos(a * 3)
    for j, w in ((0, .0125), (1, .010)): B.add(lathe(girdle, lambda a, y, j=j: .0035 * np.sin((y - slant(a)) * 420), shell=(.0195 - .003 * j, .0075), mask=lambda a, y, far, j=j, w=w: w - np.abs(y - slant(a) + .023 * j)), k=.004)
    # 팔: 오른손은 칼집을 쥐고 왼손은 허리를 짚는다
    B.add(limb([(-.165, .735, -.004), (-.222, .640, .010), (-.246, .545, .035)], [.052, .050, .044]), limb([(-.246, .545, .035), (-.292, .568, .092), (-.327, .600, .138)], [.044, .036, .027]), limb([(.165, .735, -.004), (.255, .665, -.030), (.302, .592, -.040)], [.052, .050, .043]), limb([(.302, .592, -.040), (.262, .535, .024), (.200, .500, .082)], [.043, .037, .027]), k=.012)
    for path, r in (([(.150, .765, -.006), (.232, .728, -.014), (.292, .655, -.030)], (.058, .066, .061)), ([(-.150, .765, -.006), (-.205, .715, .002), (-.232, .640, .014)], (.057, .062, .058))): 
        B.add(limb(path, r), k=.006); q0, q1 = A(path[1]), A(path[2]); d = (q1 - q0) / np.linalg.norm(q1 - q0); e = np.cross(d, (0, 0, 1)); e /= np.linalg.norm(e); g = np.cross(d, e)        # 어깨 갑옷과 그 테두리
        B.add(limb([q1 + d * r[2] * .50 + (e * math.cos(t) + g * math.sin(t)) * r[2] * .94 for t in np.linspace(0, math.tau, 19)], [.0068]), k=.003)
    # 목도리: 세 겹으로 감긴 천
    for j in range(4): B.add(limb([(math.sin(a) * (.122 - .019 * j), .768 + .012 * j - (.030 - .003 * j) * math.cos(a) + (.012 - .004 * j) * math.sin(a), -.004 + math.cos(a) * (.108 - .014 * j)) for a in np.radians(range(-150, 151, 25))], [.0115]), k=.0025)
    for x, z, yaw in ((-.216, .138, -.62), (.262, .062, .81)):    # 코가 살짝 들린 목화
        u, w = math.sin(yaw), math.cos(yaw); B.add(ell((x, .030, z), (.041, .040, .088), (0, yaw, 0)), ell((x - u * .045, .062, z - w * .045), (.046, .060, .050)), limb([(x + u * .062, .030, z + w * .062), (x + u * .084, .040, z + w * .084), (x + u * .094, .054, z + w * .094)], [.024, .018, .011]), k=.02); B.add(ell((x, .006, z), (.045, .010, .094), (0, yaw, 0)), k=.002)
    B.cut(block((-.5, -.1, -.5), (.5, 0, .5), 0), k=0)
    def relief(P, N):
        x, y, z = P.T; r = np.hypot(x, z); a = np.arctan2(x, z); o = np.zeros(len(P)); low = np.where(a > 0, along(np.abs(a), RA, RY), along(np.abs(a), LA, LY)); arc = a * .175; body = np.abs(x) < np.interp(y, [.1, .5, .6, .75], [.30, .19, .17, .165])
        tass = along(y, [q[0] for q in coat], [q[3] for q in coat]); skirt = body & (y > low + .020) & (y < .452) & (np.abs(a) < np.radians(115)) & (np.hypot(x / (tass + .006), z / (tass * .78 + .006)) > 1)
        o += np.where(skirt, .0062 * (scales(arc, y, .032, .021) - .5), 0); disc = np.hypot(arc - .118, y - .335); o += np.where(skirt & (disc < .030), .004 + .003 * np.cos(disc * 420), 0)
        o += np.where(body & (y > .450) & (y < .500) & (np.abs(a) > .42) & (np.abs(a) < 2.5), .0040 * (scales(arc, y, .026, .017) - .5), 0)
        front = body & (y > .655) & (y < .752) & (N[:, 2] > .1); band = np.abs(x - .004); link = np.abs(np.sin((x + y * .58) * 215)) * np.abs(np.sin((x - y * .58) * 215)); o += np.where(front & (band > .034), .0032 * (link - .4) * smooth(.655, .663, y), 0)       # 가슴의 엮은 미늘
        o += np.where(front, .0034 * (line(band - .018, .0020) + line(band - .028, .0020)), 0); d = np.hypot(x - .004, y - .708); o += np.where(front & (d < .022), .0022 + .0026 * line(d - .018, .0022) + .0030 * line(np.abs(x - .004) - .006 * np.sin((y - .708) * 200), .0022), 0)       # 가운데 띠와 둥근 표
        q = (a + .03) * .135; e = np.minimum(np.minimum(y - .490, .572 - y), .105 - np.abs(q)); apron = (y > .490) & (y < .572) & (np.abs(q) < .105) & (z > .06); o += np.where(apron, .0030 * line(e - .010, .0024) + .0026 * (line(np.abs(q) - .016, .0018) + line(np.abs(q) - .045, .0018)) * (e > .012), 0)
        for k, ends in ((1, ((.150, .765, -.006), (.292, .655, -.030))), (-1, ((-.150, .765, -.006), (-.232, .640, .014)))):      # 어깨의 큰 비늘과 테
            p0, p1 = np.array(ends[0]), np.array(ends[1]); d = p1 - p0; L = np.linalg.norm(d); d = d / L; t = (P - p0) @ d; side = np.cross(d, (0, 0, 1)); side /= np.linalg.norm(side); w = np.cross(d, side); q = P - p0; turn = np.arctan2(q @ w, q @ side * -k); near = np.linalg.norm(q - t[:, None] * d, axis=1); on = (near > .046) & (near < .090) & (t > -.03) & (k * x > .13) & (y > .60) & (N @ np.array((k * .6, .75, .25)) > -.35)
            o += np.where(on & (t < L + .024), .0056 * (scales(turn * .072, -t, .034, .023) - .45), 0) + np.where(on, .0050 * line(t - L - .036, .0045) * (.8 + .2 * np.sin(turn * 40)), 0)
        fore = (x > .19) & (y > .46) & (y < .60) & (z > -.02) | (x < -.262) & (y < .64) & (y > .5) & (z > .05); o += np.where(fore, .0009 * np.sin((x * .8 - y * .5 - z) * 150), 0)
        sleeve = (np.abs(x) > .20) & (y > .50) & (y < .67) & ~fore; o += np.where(sleeve, .0022 * np.sin((y * 1.2 + np.abs(x) * .9 + .3 * z) * 120 + 2 * np.sin(z * 40)), 0); return o
    out.append((B.mesh('body', relief), 11200, 1))
    # 투구와 드림
    H = Clay((-.18, .73, -.17), (.18, 1.10, .14), .0017); brim = .928
    H.add(ell((0, brim - .004, .008), (.0665, .078, .0770))); H.cut(block((-.2, .7, -.2), (.2, brim - .006, .2), 0), k=.002)
    ringing = lambda y, off, r: limb([(math.sin(a) * (.0665 + off), y - .006 * max(0, math.cos(a)), .008 + math.cos(a) * (.0770 + off)) for a in np.linspace(0, math.tau, 25)], [r]); H.add(ringing(brim, .001, .0050), ringing(brim + .016, -.0025, .0022), k=.002)
    H.add(limb([(-.055, brim - .004, .058), (0, brim - .010, .094), (.055, brim - .004, .058)], [.004, .006, .004], flat=(1, .6, 1)), k=.004)
    veil = [(.750, 0, -.030, .165, .132), (.785, 0, -.024, .142, .118), (.830, 0, -.012, .111, .100), (.880, 0, -.002, .083, .084), (.925, 0, .006, .067, .076)]; gap = lambda y: along(y, [.75, .80, .86, .925], [1.05, .93, .82, .72]); foot = lambda a: .775 + .020 * np.cos(a) ; veiled = lambda a, y, far: np.minimum((np.abs(a) - gap(y)) * far, y - foot(a))
    H.add(lathe(veil, lambda a, y: .0030 * smooth(.92, .78, y) * np.sin(a * 9), shell=(.0, .0055), mask=veiled, thin=True), k=.003); H.add(lathe(veil, None, shell=(.0006, .0082), mask=lambda a, y, far: np.minimum(veiled(a, y, far), .0085 - veiled(a, y, far)), thin=True), k=.002)
    H.add(rod((0, .995, .008), (0, 1.012, .008), .011), rod((0, 1.010, .008), (0, 1.014, .008), .016), ell((0, 1.028, .008), (.0135, .016, .0135)), rod((0, 1.040, .008), (0, 1.050, .008), .0065), rod((0, 1.049, .008), (0, 1.053, .008), .012), limb([(0, 1.05, .008), (0, 1.092, .008)], [.0040, .0022]), k=.004)
    for k in MIRROR: H.add(limb([(0, 1.056, .008), (k * .013, 1.060, .008), (k * .0165, 1.072, .008), (k * .0145, 1.090, .008)], [.0040, .0040, .0036, .0020]), k=.002)
    def studs(P, N):
        x, y, z = P.T; a = np.arctan2(x, z - .008); r = np.hypot(x, z + .01); o = np.zeros(len(P)); cloth = (y < brim - .012) & (np.abs(a) > .75); u = a * .105; du, dv = (u / .024) % 1 - .5, ((y - .02 * np.cos(a)) / .024) % 1 - .5; o += np.where(cloth & (y > .795), .0042 * np.sqrt(np.clip(1 - (np.hypot(du, dv) / .19) ** 2, 0, 1)), 0)
        dome = (y > brim + .012) & (y < .992); o += np.where(dome, .0022 * line((np.abs(np.sin(a * 2)) * .06), .0045) + .0013 * line(y - .972, .002), 0); return o
    out.append((H.mesh('helmet', studs), 2600, 1.35)); out.append((head((0, .884, .012), .080, .0010, .94, 1., .86, .04), 3400, 1.9))
    # 긴 칼: 끈을 엇감은 자루, 둥근 날밑, 마디가 있는 칼집, 늘어진 끈
    S = Clay((-.42, .0, .06), (-.20, .93, .24), .0017); a, b = np.array((-.236, .022, .150)), np.array((-.368, .912, .152)); way = (b - a) / np.linalg.norm(b - a); on = lambda t: tuple(a + (b - a) * t)
    S.add(limb([on(0), on(.35), on(.722)], [.0185, .0205, .0225]), rod(on(.722), on(.735), .040, .003), rod(on(.735), on(.750), .024), limb([on(.745), on(.985)], [.0185, .0175], False), rod(on(.972), on(1.0), .0225, .004), k=.002)
    for t in (.03, .20, .455, .475, .60, .705): S.add(rod(on(t - .007), on(t + .007), .0215 + .003 * t), k=.002)
    for j, (dx, dz) in enumerate(((.018, .016), (.026, .004))): S.add(limb([np.array(on(.465)) + (.014, 0, dz), np.array(on(.40)) + (.036 + dx * .4, 0, dz), np.array(on(.31)) + (.030 + dx, 0, dz + .004), np.array(on(.21)) + (.022 + dx * .7, 0, dz), np.array(on(.13)) + (.036 + dx * .5, 0, dz)], [.0042, .0042, .0042, .0042, .0052]), k=.003)
    S.add(*(ell(np.array(on(.612)) + v, (.007, .016, .007)) for v in ((.020, 0, .010),)), k=.003)
    def wrap(P, N):
        q = P - a; t = q @ way / np.linalg.norm(b - a); side = np.cross(way, (0, 0, 1)); side /= np.linalg.norm(side); up = np.cross(way, side); turn = np.arctan2(q @ up, q @ side); grip = (t > .757) & (t < .968); o = np.where(grip, .0034 * np.maximum(np.abs(np.sin(turn + t * 150)), np.abs(np.sin(turn - t * 150))) - .0020, 0); o += np.where((t > .720) & (t < .737), .0016 * np.cos(turn * 8), 0); return o
    out.append((S.mesh('sword', wrap), 1500, 1))
    G = Clay((-.40, .50, .05), (-.27, .70, .23), .0014); axis = np.array(on(.645)); G.add(ell(axis + (.022, -.004, -.012), (.022, .036, .026)), limb([(-.300, .578, .108), axis + (.022, -.002, -.012)], [.027, .024], False), k=.010)
    ring = lambda h, t0, r, n=5: [axis + way * h + np.array((math.cos(t) * r, 0, math.sin(t) * r)) for t in np.linspace(t0[0], t0[1], n)]
    for j in range(4): G.add(limb(ring(.026 - .0165 * j, (5.6, 1.6 + .10 * j), .031, 7), [.0095, .0100, .0098, .0094, .0084]), k=.0018)      # 칼집을 감아쥔 손가락
    G.add(limb(ring(.034, (-.9, 1.05), .032), [.011, .011, .010, .008]), k=.004); out.append((G.mesh('grip'), 1100, 1.5))
    F = Clay((.11, .41, .01), (.27, .56, .16), .0014); F.add(limb([(.222, .515, .058), (.190, .492, .090)], [.028, .028], False), ell((.176, .487, .098), (.030, .033, .020), (0, -.5, 0)), k=.010)
    for j in range(4): F.add(limb([(.166, .506 - .0155 * j, .112), (.146, .505 - .0165 * j, .126), (.129, .502 - .0160 * j, .120), (.124, .500 - .0155 * j, .106)], [.0100, .0100, .0094, .0080]), k=.0018)
    F.add(limb([(.196, .512, .096), (.180, .528, .112), (.158, .531, .124)], [.012, .0105, .0085]), k=.004); out.append((F.mesh('fist'), 900, 1.5))
    T = Clay((-.36, -.075, -.26), (.36, .004, .26), .004); T.add(block((-.315, -.07, -.215), (.335, 0, .225), .006)); 
    for sx in MIRROR:
        for sz in MIRROR: T.cut((np.array((-.5, -.1, -.5)), np.array((.5, .1, .5)), lambda x, y, z, sx=sx, sz=sz: (.455 - (x - .01) * sx - (z - .005) * sz) * .707 + 0 * y), k=.004)
    out.append((T.mesh('plinth'), 220, .6)); return out


def king():
    out = []; R = Clay((-.40, .115, -.30), (.40, .90, .36), .0026)
    torso = [(.46, 0, -.075, .190, .150), (.52, 0, -.080, .166, .142), (.57, 0, -.083, .153, .134), (.63, 0, -.088, .164, .137), (.70, 0, -.094, .176, .132), (.765, 0, -.098, .166, .114), (.815, 0, -.100, .122, .086), (.852, 0, -.098, .074, .068), (.880, 0, -.094, .058, .060)]
    hem = lambda x: .136 + .050 * np.exp(-((np.abs(x) - .185) / .060) ** 2)
    lower = [(.120, 0, .075, .318, .222), (.20, 0, .068, .302, .214), (.32, 0, .055, .270, .204), (.41, 0, .035, .245, .192), (.47, 0, .000, .222, .172), (.515, 0, -.040, .190, .140)]
    def drape(a, y):                                            # 무릎에서 쏟아지는 주름과 두 무릎 사이의 처진 골
        s = smooth(.50, .16, y); side = smooth(.75, 1.25, np.abs(a)); return s * (.0120 * np.sin(a * 9 + 1.5 * np.sin(y * 8 + a)) * (.55 + .45 * smooth(.2, .7, np.abs(a))) + .013 * side * np.sin(a * 21 + 4 * y)) - .038 * smooth(.16, .36, y) * smooth(.52, .42, y) * np.exp(-(a / .36) ** 2)
    R.add(lathe(torso)); R.add(lathe(lower, drape, 2.15), k=.02)
    R.add(*(limb([(k * .105, .455, -.06), (k * .172, .462, .100), (k * .186, .440, .165)], [.078, .076, .070]) for k in MIRROR), *(limb([(k * .186, .440, .165), (k * .192, .20, .215)], [.064, .050], False) for k in MIRROR), k=.06)
    R.cut((np.array((-.40, .10, -.10)), np.array((.40, .20, .36)), lambda x, y, z: (y - hem(x)) * .8 + 0 * z), k=.004)
    R.cut(ell((0, .36, .350), (.085, .110, .080)), k=.08)
    R.add(*(ell((k * .165, .755, -.100), (.082, .070, .078)) for k in MIRROR), k=.03)
    # 넓은 소매. 펴 든 오른팔은 소매 끝이 벌어지고, 책을 받친 왼팔은 소매가 무릎까지 늘어진다
    R.add(limb([(-.170, .750, -.100), (-.232, .670, -.050), (-.262, .625, .010)], [.076, .082, .084]), limb([(-.262, .625, .010), (-.272, .690, .072), (-.276, .765, .122)], [.082, .076, .058]), ell((-.258, .600, .035), (.070, .078, .082)), limb([(.170, .750, -.100), (.238, .670, -.060), (.272, .610, .000)], [.076, .082, .082]), limb([(.272, .610, .000), (.290, .575, .090), (.292, .570, .160)], [.080, .070, .052]), ell((.300, .530, .060), (.055, .088, .092)), limb([(.300, .56, .09), (.318, .47, .11), (.312, .40, .12)], [.050, .036, .014]), k=.022)
    R.cut(limb([(-.275, .745, .108), (-.281, .812, .152)], [.040, .050], False), limb([(.293, .572, .135), (.294, .566, .215)], [.034, .042], False), k=.004)
    R.add(lathe([(y, x, z, a, b) for y, x, z, a, b in torso if .46 <= y <= .63], None, shell=(.0075, .0060), mask=lambda a, y, far: np.minimum(y - .553, .588 - y)), k=.002)
    ringing = lambda y, rx, rz, z, r, lift=0: limb([(math.sin(t) * rx, y - lift * math.cos(t), z + math.cos(t) * rz) for t in np.linspace(0, math.tau, 25)], [r]); R.add(ringing(.838, .083, .076, -.098, .0062, .010), ringing(.853, .070, .068, -.096, .0052, .008), k=.003)
    R.add(*(ell((k * .292, .300, .055), (.050, .185, .105), (0, 0, k * .16)) for k in MIRROR), *(limb([(k * .270, .44, .11), (k * .312, .32, .150), (k * .328, .150, .160)], [.030, .030, .020]) for k in MIRROR), k=.03)       # 옥좌 위로 흘러내린 자락
    def cloth(P, N):
        x, y, z = P.T; o = np.zeros(len(P)); r = np.hypot(x, y - .690); front = N[:, 2] > .25
        o += np.where(front & (r < .088) & (z > -.05), .0062 * dragon(x / .080, (y - .690) / .080) * smooth(.088, .080, r) + .0022 * line(r - .084, .0020), 0)                                    # 가슴의 용보
        for k in MIRROR: d = np.array((k * .68, .62, .40)); d = d / np.linalg.norm(d); c = np.array((k * .178, .762, -.090)); s = np.cross((0, 1, 0), d); s /= np.linalg.norm(s); t = np.cross(d, s); q = P - c; u, v = q @ s, q @ t; r = np.hypot(u, v); o += np.where((r < .066) & (N @ d > .2) & (k * x > .10), .0050 * dragon(k * u / .060, v / .060) * smooth(.066, .058, r) + .002 * line(r - .062, .002), 0)       # 어깨의 용보
        a = np.arctan2(x, z + .083); on = (y > .553) & (y < .588) & (np.abs(a) < 1.35) & (np.abs(x) < .175) & (np.hypot(x, z + .083) > .130); cell = (a / .27 + .5) % 1 - .5; box = np.maximum(np.abs(cell) * .040 - .0145, np.abs(y - .5705) - .0115); o += np.where(on, np.where(box < 0, .0034, 0) - .0020 * line(box, .0012) + .0012 * np.cos(np.hypot(cell * .040, y - .5705) * 700) * (box < -.003), 0)       # 옥대의 옥판
        lap = (y < .50) & (y > .15) & (z > .04); o += np.where(lap & (np.abs(x) < .19), .0050 * smooth(.45, .37, y) * np.sin((y - 2.4 * x * x - .10 * np.abs(x)) * 62) * smooth(.19, .09, np.abs(x)) * smooth(.17, .30, y), 0); o += np.where(lap & (z > .10), -.0014 * line(x, .0016) * smooth(.46, .40, y), 0)
        o += np.where((y < hem(x) + .016) & (z > .1), .0016 * line(y - hem(x) - .010, .002), 0); arm = (np.abs(x) > .205) & (y > .45) & (y < .735); o += np.where(arm, .0032 * smooth(.205, .235, np.abs(x)) * smooth(.735, .69, y) * np.sin((y * .9 + np.abs(x) * 1.3 - z * .5) * 72 + 1.6 * np.sin(z * 26 + y * 12)), 0); return o
    out.append((R.mesh('robe', cloth), 8200, 1.1)); out.append((head((0, .932, -.068), .073, .0009, 1.08, 0., .95, 0., 1.), 3400, 1.9))
    # 익선관: 앞이 낮고 뒤가 높은 두 단, 매미 날개 한 쌍
    H = Clay((-.08, .955, -.18), (.08, 1.12, .01), .0014); H.add(lathe([(.966, 0, -.074, .0555, .0665), (.985, 0, -.076, .0575, .0685), (1.010, 0, -.079, .0580, .0680), (1.032, 0, -.084, .0530, .0600), (1.048, 0, -.090, .0400, .0440), (1.054, 0, -.094, .020, .022)])); H.add(lathe([(1.00, 0, -.106, .0500, .0420), (1.040, 0, -.110, .0485, .0390), (1.066, 0, -.114, .0440, .0340), (1.084, 0, -.118, .0300, .0230), (1.090, 0, -.119, .010, .008)]), k=.003); H.add(limb([(math.sin(t) * .0560, .969, -.074 + math.cos(t) * .0672) for t in np.linspace(0, math.tau, 25)], [.0030]), k=.002)
    for k in MIRROR: H.add(ell((k * .0215, 1.084, -.146), (.0145, .036, .0050), (-.15, k * .25, -k * .08)), k=.002)
    def gauze(P, N): x, y, z = P.T; wing = z < -.137; return np.where(wing & (y > 1.05), .0004 * np.sin(y * 420) - .0012 * line(np.abs(x) - .0215, .0012), .00012 * np.sin(np.arctan2(x, z + .08) * 60) * np.sin(y * 800))
    out.append((H.mesh('crown', gauze), 1300, 1.4))
    # 펴 든 오른손과 책을 받친 왼손
    G = Clay((-.35, .74, .06), (-.20, .93, .24), .0013); G.add(limb([(-.278, .775, .130), (-.281, .815, .152)], [.0225, .0235], False), ell((-.280, .832, .160), (.0285, .032, .0175), (-.25, 0, .06)), k=.012)
    for j, (dx, up) in enumerate(((-.0235, .047), (-.0085, .054), (.0065, .052), (.0205, .044))): x = -.280 + dx; G.add(limb([(x, .852, .164), (x + dx * .10 - .003, .870, .172), (x + dx * .12 - .007, .852 + up * .70, .187), (x + dx * .10 - .010, .852 + up * .84, .206)], [.0100, .0098, .0092, .0076]), k=.0022)
    G.add(limb([(-.258, .820, .168), (-.241, .838, .186), (-.236, .858, .196)], [.0135, .0112, .0088]), k=.006); out.append((G.mesh('palm'), 1100, 1.5))
    F = Clay((.20, .50, .10), (.37, .66, .33), .0014); F.add(limb([(.293, .572, .150), (.296, .574, .205)], [.023, .025], False), ell((.297, .583, .232), (.030, .019, .031)), k=.010)
    for j in range(4): x = .276 + .014 * j; F.add(limb([(x, .587, .255), (x + .001, .592, .278), (x + .002, .606, .296), (x + .002, .620, .300)], [.0100, .0098, .0090, .0074]), k=.002)
    F.add(limb([(.268, .585, .222), (.248, .597, .240), (.240, .612, .252)], [.0115, .0100, .0080]), k=.004); out.append((F.mesh('hand'), 800, 1.3))
    # 펼친 책: 훈민정음 해례본
    K = Clay((.03, .47, .05), (.47, .72, .36), .0016); mid = .292; page = lambda x: np.where(x < mid, .648 + .020 * np.sin(np.clip((mid - x) / .10, 0, 1) * np.pi) - .125 * smooth(.03, .25, mid - x) * (mid - x) / .235, .648 + .020 * np.sin(np.clip((x - mid) / .08, 0, 1) * np.pi) - .030 * smooth(.02, .16, x - mid)); lean = lambda x, z: page(x) - .16 * (z - .20)
    def leaf(x, y, z): d = np.maximum(np.abs(y - lean(x, z) + .012) * .86 - .0115, np.maximum(np.maximum(.058 - x, x - .440), np.abs(z - .205) - .108)); return d
    K.add((np.array((.05, .48, .09)), np.array((.45, .72, .32)), leaf), k=.002); K.cut(limb([(mid, .660, .08), (mid, .628, .33)], [.004], False), k=.012)
    def print_(P, N):
        x, y, z = P.T; top = N[:, 1] > .45; o = np.zeros(len(P)); side = np.where(x < mid, mid - x, x - mid); u, v = side - .018, z - .115; col, row = u / .0205, v / .0165; inked = (u > 0) & (side < np.where(x < mid, .215, .135)) & (v > 0) & (v < .182); i, j = np.floor(col), np.floor(row); p, q = col - i - .5, row - j - .5
        pick = np.abs(np.sin(i * 12.9 + j * 78.2 + (x < mid) * 3.1) * 43758.5) % 1; glyph = np.maximum(np.maximum(line(np.abs(p) - .20, .07) * (np.abs(q) < .28), line(q - .22, .07) * (np.abs(p) < .30)), np.where(pick > .5, line(np.hypot(p, q + .12) - .14, .06), line(q + .24, .07) * (np.abs(p) < .24))); o += np.where(top & inked, -.0022 * glyph - .0012 * line(np.abs(p) - .5, .05), 0)
        edge = ~top & (np.abs(N[:, 1]) < .5); o += np.where(edge, .0010 * np.sin((y - lean(x, z)) * 1500), 0); return o
    out.append((K.mesh('book', print_), 900, 1.2))
    # 옥좌: 용 부조판을 두른 몸, 용머리를 낸 팔걸이와 등받이
    T = Clay((-.52, -.005, -.40), (.52, .80, .42), .0033); T.add(block((-.290, 0, .15), (.290, .128, .385)), block((-.300, .120, .15), (.300, .136, .395), .003), block((-.425, 0, -.37), (.425, .360, .185)), block((-.436, .356, -.38), (.436, .376, .196), .003), block((-.436, 0, -.38), (.436, .014, .196), .003), k=.002)
    T.add(block((-.415, .37, -.372), (.415, .600, -.325)), block((-.405, .59, -.374), (.405, .612, -.322), .003), k=.002)
    T.add((np.array((-.33, .58, -.37)), np.array((.33, .77, -.32)), lambda x, y, z: np.maximum(np.maximum(y - (.735 - .125 * smooth(.20, .33, np.abs(x))), .59 - y) * .8, np.abs(z + .3475) - .0225)), k=.003)
    T.add(limb([(math.copysign(min(.33, abs(x)), x), .742 - .125 * float(smooth(.20, .33, abs(x))), -.347) for x in np.linspace(-.33, .33, 23)], [.0125], False), k=.003)
    for k in MIRROR:
        T.add(block((min(k * .385, k * .425), .37, .140), (max(k * .385, k * .425), .590, .180), .003), block((min(k * .395, k * .418), .37, -.33), (max(k * .395, k * .418), .575, .15), .003), limb([(k * .405, .600, -.33), (k * .405, .600, .162)], [.0175], False), limb([(k * .400, .600, .162), (k * .440, .610, .165), (k * .468, .622, .167)], [.019, .018, .017]), k=.004)
        for c, d, y in (((k * .478, .622, .167), k, 0), ((k * .345, .625, -.347), k, 0), ((k * .272, .752, -.347), k, 0)):       # 용머리: 주둥이, 벌린 입, 뿔, 갈기
            c = np.array(c); v = lambda a, b, e: c + np.array((a * d, b, e)); T.add(ell(c, (.024, .020, .020)), limb([v(.010, .006, 0), v(.032, .010, 0), v(.044, .016, 0)], [.014, .011, .009]), limb([v(.008, -.010, 0), v(.030, -.013, 0)], [.010, .006]), *(limb([v(-.004, .014, e * .010), v(-.020, .030, e * .013), v(-.034, .034, e * .014)], [.006, .005, .002]) for e in MIRROR), *(ell(v(.010, .016, e * .012), .0062) for e in MIRROR), *(limb([v(-.010, -.004 + j * .006, e * .016), v(-.032, -.006 + j * .010, e * .022)], [.007, .002]) for e in MIRROR for j in range(2)), k=.004)
    def carve(P, N):
        x, y, z = P.T; o = np.zeros(len(P)); F, S, K, U = N[:, 2] > .7, np.abs(N[:, 0]) > .7, N[:, 2] < -.7, N[:, 1] > .7
        def panel(on, u, v, cu, cv, w, h, art=True, flip=1): near = on & (np.abs(u - cu) < w + .004) & (np.abs(v - cv) < h + .004); o[near] += framed((u[near] - cu) * flip, v[near] - cv, w, h, dragon if art else None)
        for i in range(4): panel(F & (z > .3), x, y, -.2145 + i * .143, .066, .064, .048, True, 1 if i < 2 else -1)
        for k in MIRROR:
            for cv, h in ((.055, .034), (.225, .118)): panel(F & (z > .12) & (z < .25), x, y, k * .3575, cv, .054, h, True, k)
            panel(F & (z < -.28), x, y, k * .325, .490, .060, .088, True, k); panel(F & (z < -.28), x, y, k * .150, .665, .085, .046, True, k)
            for i in range(3): on = S & (k * x > .40); c = -.285 + i * .188; panel(on, z, y, c, .055, .084, .032, False); panel(on, z, y, c, .225, .084, .118, True, k)
            for i in range(3): panel(S & (np.abs(x) > .39) & (np.abs(x) < .43), z, y, -.245 + i * .150, .478, .064, .080, True, k)
        panel(K, x, y, 0, .668, .170, .050, True)
        for i in range(3): c = -.272 + i * .272; panel(K, x, y, c, .190, .118, .150, True); panel(K, x, y, c, .490, .118, .090, True)
        rim = (np.abs(y - .366) < .008) | (np.abs(y - .128) < .006) & (z > .3); o += np.where(rim & (F | S | K), .0016 * np.sin((x + z) * 330), 0); return o
    out.append((T.mesh('throne', carve), 4200, .95))
    W = Clay((-.26, .115, .10), (.26, .21, .40), .0022); W.add(*(limb([(k * .186, .160, .210), (k * .188, .160, .285), (k * .190, .152, .335)], [.036, .040, .030], flat=(1, .8, 1)) for k in MIRROR), k=.01); W.add(*(block((k * .188 - .043, .133, .20), (k * .188 + .043, .143, .372), .004) for k in MIRROR), k=.006); out.append((W.mesh('shoes', lambda P, N: np.where(P[:, 1] > .146, -.0014 * line(np.abs(P[:, 0]) - .188, .0016), 0)), 500, .8)); return out


def active(o, also=()):
    bpy.ops.object.select_all(action='DESELECT')
    for q in (*also, o): q.select_set(True)
    bpy.context.view_layer.objects.active = o


def few(o, tris, name):
    new = o.copy(); new.data = o.data.copy(); new.name = name; bpy.context.scene.collection.objects.link(new); count = sum(len(p.vertices) - 2 for p in new.data.polygons)
    m = new.modifiers.new('few', 'DECIMATE'); m.ratio = min(1, tris / count); active(new); bpy.ops.object.modifier_apply(modifier='few'); return new


def open_air(objects):
    """다른 덩어리에 묻혀 어디서도 안 보이는 면을 걷어 내는 함수"""
    V, F = [], []
    for o in objects: base = len(V); V += [v.co[:] for v in o.data.vertices]; F += [[base + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V, F); ways = []
    for i in range(48): z = 1 - (i + .5) / 24; a = i * 2.39996; r = math.sqrt(1 - z * z); ways.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    def sweep(o):
        bm = bmesh.new(); bm.from_mesh(o.data)
        def shown(f):                                           # 면을 촘촘히 짚어 한 점이라도 밖이 보이면 보이는 면이다
            a, b, c = [v.co for v in f.verts][:3]; n = max(2, min(14, int(max(e.calc_length() for e in f.edges) / .010))); up = f.normal * .009; views = [w for w in ways if w.dot(f.normal) > .05]
            return any(tree.ray_cast(a + (b - a) * (i / n) + (c - a) * (j / n) + up, w, 2)[0] is None for i in range(n + 1) for j in range(n + 1 - i) for w in views)
        bmesh.ops.triangulate(bm, faces=bm.faces); keep = {f for f in bm.faces if shown(f)}; keep |= {g for f in keep for v in f.verts for g in v.link_faces}; shut = [f for f in bm.faces if f not in keep]      # 이웃한 면도 남겨 틈이 벌어지지 않게 한다
        print(o.name, 'hidden', len(shut), 'of', len(bm.faces)); bmesh.ops.delete(bm, geom=shut, context='FACES'); bm.to_mesh(o.data); bm.free()
    return sweep


def show(objects, name, spots, normal=None):
    """확인용 그림"""
    s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE' if normal else 'BLENDER_WORKBENCH'; d = s.display.shading; d.light, d.studio_light, d.color_type, d.single_color, d.show_cavity, d.cavity_type, d.show_shadows = 'STUDIO', 'Default', 'SINGLE', (.55, .43, .27), True, 'BOTH', True; s.view_settings.view_transform = 'Standard'
    for o in bpy.data.objects: o.hide_render = o not in objects
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; s.render.resolution_x = s.render.resolution_y = 1000; cam.data.clip_end = 20
    for i, ((dx, dy, dz), (x, y, z), wide) in enumerate(spots):
        d = Vector((dx, -dz, dy)); cam.location = Vector((x, -z, y)) + d.normalized() * 5; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.ortho_scale = wide; s.render.filepath = os.path.join(WORK, f'{name}{i}.png'); bpy.ops.render.render(write_still=True)


VIEWS = {'admiral': [((0, -.15, 1), (0, .52, 0), 1.22), ((-.7, .05, 1), (0, .52, 0), 1.22), ((.25, .1, -1), (0, .52, 0), 1.22), ((.05, -.05, 1), (0, .87, 0), .30)], 'king': [((0, -.12, 1), (0, .55, 0), 1.2), ((-.8, .12, 1), (0, .55, 0), 1.2), ((.5, .25, -1), (0, .55, 0), 1.2), ((.05, 0, 1), (0, .94, 0), .30)]}


def bake():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.world = bpy.data.worlds.new('w'); pieces = admiral() if WHO == 'admiral' else king(); print(WHO, 'fine', [(o.name, len(o.data.polygons)) for o, *_ in pieces])
    if LOOK == 'clay': show([o for o, *_ in pieces], WHO + '-clay', VIEWS[WHO]); return
    lows, weight = [], []
    seen = open_air([o for o, *_ in pieces])
    for o, tris, k in pieces: low = few(o, tris, 'low-' + o.name); seen(low); lows.append(low); weight.append((k, len(low.data.polygons)))
    active(lows[0], lows[1:]); bpy.ops.object.join(); low = lows[0]; far = few(low, 900, 'far'); active(low); low.data.polygons.foreach_set('use_smooth', [True] * len(low.data.polygons))
    # 펴서 한 장에 담는다. 얼굴과 손은 크게 담는다
    while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.002, area_weight=.4); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    uv = low.data.uv_layers[0].data; at = 0; flat = np.empty(len(uv) * 2, 'f'); uv.foreach_get('uv', flat); flat = flat.reshape(-1, 2); starts = np.empty(len(low.data.polygons), 'i'); low.data.polygons.foreach_get('loop_start', starts); starts = list(starts) + [len(uv)]
    for k, n in weight: flat[starts[at]:starts[at + n]] *= k; at += n
    uv.foreach_set('uv', flat.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    fine = [o for o, *_ in pieces]; active(fine[0], fine[1:]); bpy.ops.object.join(); high = fine[0]
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = False; s.world.light_settings.distance = .20; prefs = bpy.context.preferences.addons['cycles'].preferences
    try: prefs.compute_device_type = 'METAL'; prefs.get_devices(); [setattr(d, 'use', True) for d in prefs.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('CPU', e)
    mat = bpy.data.materials.new('statue'); mat.use_nodes = True; low.data.materials.clear(); low.data.materials.append(mat); node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node; active(low, [high]); far.hide_render = True; pictures = {}
    for kind, size in (('NORMAL', SIZE), ('AO', SIZE)):
        image = bpy.data.images.new(kind, size, size, alpha=False, float_buffer=True, is_data=True); node.image = image; s.cycles.samples = 4 if kind == 'NORMAL' else 48
        bpy.ops.object.bake(type=kind, normal_space='OBJECT', use_selected_to_active=True, cage_extrusion=.008, max_ray_distance=.020, margin=12, margin_type='EXTEND', use_clear=True) if kind == 'NORMAL' else bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.008, max_ray_distance=.020, margin=12, margin_type='EXTEND', use_clear=True)
        pictures[kind] = np.array(image.pixels[:], 'f').reshape(size, size, 4)[..., :3]
    n = pictures['NORMAL'] * 2 - 1; n = np.dstack([n[..., 0], n[..., 2], -n[..., 1]]); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-4)
    mesh = low.data; mesh.calc_loop_triangles(); co = np.array([v.co[:] for v in mesh.vertices]); tri = np.array([t.vertices[:] for t in mesh.loop_triangles]); loops = np.array([t.loops[:] for t in mesh.loop_triangles]); uv = np.array([d.uv[:] for d in mesh.uv_layers[0].data])
    np.savez_compressed(os.path.join(WORK, WHO + '.npz'), normal=(n * .5 + .5).astype('f'), shade=pictures['AO'][..., 0].astype('f'), co=np.c_[co[:, 0], co[:, 2], -co[:, 1]], tri=tri, uv=uv[loops], far=np.array([(v.co.x, v.co.z, -v.co.y) for v in far.data.vertices]), fartri=np.array([p.vertices[:] for p in far.data.polygons if len(p.vertices) == 3]))
    print(WHO, 'low', len(tri), 'uv filled', round(float((pictures['AO'][..., 0] > 0).mean()), 3))


def join():
    """두 동상을 한 파일로 모은다. 자리와 크기는 gov.py의 대좌에 맞춘다"""
    bpy.ops.wm.read_factory_settings(use_empty=True); D = json.load(open(os.path.join(HERE, 'seoul-layout.json'))); sheet = np.ones((1536, 2048, 3), 'f') * .5; far = {}
    for i, (who, at, size, lift) in enumerate((('admiral', D['admiral'], 1.19, 2.135 + .07 * 1.19), ('king', D['statue']['at'], 1.05, .80))):
        d = np.load(os.path.join(WORK, who + '.npz')); sheet[512:, i * 1024:(i + 1) * 1024] = d['normal']; a = d['shade']; a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4; sheet[:512, i * 512:(i + 1) * 512] = a[..., None]
        put = lambda P: P * size + np.array((at[0], lift, at[1])); P = put(d['co']); mesh = bpy.data.meshes.new(who); mesh.from_pydata(np.c_[P[:, 0], -P[:, 2], P[:, 1]], [], d['tri']); uv = mesh.uv_layers.new(name='UVMap'); u = d['uv'].reshape(-1, 2); u = np.c_[(u[:, 0] + i) / 2, (u[:, 1] * 1024 + 512) / 1536]; uv.data.foreach_set('uv', u.astype('f').ravel()); mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons)); mesh.materials.append(bpy.data.materials.new(who)); mesh.validate(); mesh.update(); bpy.context.scene.collection.objects.link(bpy.data.objects.new(who, mesh)); print(who, len(mesh.polygons))
        far[who] = {'v': [[round(float(c), 3) for c in v] for v in put(d['far'])], 'f': d['fartri'].tolist()}
    json.dump(far, open(os.path.join(HERE, 'statues-far.json'), 'w'), separators=(',', ':'))
    image = bpy.data.images.new('sheet', 2048, 1536, alpha=False, is_data=True); image.pixels.foreach_set(np.dstack([sheet, np.ones((1536, 2048))]).astype('f').ravel()); image.filepath_raw, image.file_format = os.path.join(ROOT, 'assets', 'statues.webp'), 'WEBP'; image.save(quality=88)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets/models/statues.glb'), export_format='GLB', export_yup=True, export_animations=False); print('webp', os.path.getsize(image.filepath_raw), 'glb', os.path.getsize(os.path.join(ROOT, 'assets/models/statues.glb')))


join() if WHO == 'join' else bake()
