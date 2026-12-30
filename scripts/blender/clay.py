"""거리장으로 빚는 찰흙. 덩어리를 매끈하게 이어 붙이거나 파내고, 겉면에 무늬를 돋운다(statues.py가 쓴다).
좌표는 gov.py와 같다: x는 보는 사람의 오른쪽, y는 위, z는 앞."""
import math
import bpy
import numpy as np
import openvdb

A = lambda v: np.asarray(v, 'f')
FAR = .05


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def along(x, xs, ys):
    """점들을 지나는 매끈한 곡선(단조 3차)"""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float); d = np.diff(ys) / np.diff(xs); m = np.concatenate([[d[0]], np.where(d[1:] * d[:-1] > 0, 2 * d[1:] * d[:-1] / np.where(d[1:] + d[:-1] == 0, 1, d[1:] + d[:-1]), 0), [d[-1]]])
    x = np.clip(x, xs[0], xs[-1]); i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2); h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h
    return ((1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h * m[i + 1]).astype('f')


# 덩어리: (낮은 구석, 높은 구석, 거리 함수)
def ell(c, r, turn=None):
    c, r = A(c), A(r if hasattr(r, '__len__') else (r,) * 3); R = None if turn is None else spin(*turn); reach = r if R is None else np.full(3, r.max())
    def f(x, y, z):
        p = [x - c[0], y - c[1], z - c[2]]
        if R is not None: p = [sum(R[j][i] * p[j] for j in range(3)) for i in range(3)]
        a = np.sqrt(sum((p[i] / r[i]) ** 2 for i in range(3))); b = np.sqrt(sum((p[i] / r[i] ** 2) ** 2 for i in range(3))); return a * (a - 1) / np.maximum(b, 1e-6)
    return c - reach, c + reach, f


def spin(ax, ay, az):
    c, s = np.cos, np.sin
    X = np.array([[1, 0, 0], [0, c(ax), -s(ax)], [0, s(ax), c(ax)]]); Y = np.array([[c(ay), 0, s(ay)], [0, 1, 0], [-s(ay), 0, c(ay)]]); Z = np.array([[c(az), -s(az), 0], [s(az), c(az), 0], [0, 0, 1]])
    return (Y @ X @ Z).astype('f')


def curve(points, n=6):
    """점들을 지나는 부드러운 길"""
    P = [A(p) for p in points]; out = []
    if len(P) < 3: return P
    P = [2 * P[0] - P[1], *P, 2 * P[-1] - P[-2]]
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for k in range(n): t = k / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def limb(points, radii, bend=True, flat=(1, 1, 1)):
    """길을 따라가는 살. 굵기는 점마다, flat은 축마다 눌린 정도"""
    n = 6 if bend and len(points) > 2 else 1; P = curve(points, n) if n > 1 else [A(p) for p in points]; R = np.interp(np.linspace(0, len(radii) - 1, len(P)), range(len(radii)), radii); w = 1 / A(flat)
    def f(x, y, z):
        best = None
        for a, b, r0, r1 in zip(P, P[1:], R, R[1:]):
            d = (b - a) * w; L = float(d @ d) + 1e-12; q = [(v - a[i]) * w[i] for i, v in enumerate((x, y, z))]; t = np.clip((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L, 0, 1)
            e = np.sqrt(sum((q[i] - d[i] * t) ** 2 for i in range(3))) - (r0 + (r1 - r0) * t); best = e if best is None else np.minimum(best, e)
        return best * min(flat)
    m = max(radii); return np.min(P, 0) - m, np.max(P, 0) + m, f


def rod(a, b, r, round_=.002):
    """곧은 원기둥"""
    a, b = A(a), A(b); d = b - a; L = float(np.linalg.norm(d)); d = d / L
    def f(x, y, z):
        q = (x - a[0], y - a[1], z - a[2]); t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; s = np.sqrt(np.maximum(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - t * t)); u, v = s - r + round_, np.abs(t - L / 2) - L / 2 + round_
        return np.hypot(np.maximum(u, 0), np.maximum(v, 0)) + np.minimum(np.maximum(u, v), 0) - round_
    return np.minimum(a, b) - r, np.maximum(a, b) + r, f


def block(lo, hi, round_=.004):
    lo, hi = A(lo), A(hi); c, h = (lo + hi) / 2, (hi - lo) / 2 - round_
    def f(x, y, z):
        q = [np.abs(v - c[i]) - h[i] for i, v in enumerate((x, y, z))]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - round_
    return lo, hi, f


def lathe(rows, wave=None, power=2, shell=None, mask=None, cap=.004, thin=False):
    """타원 고리를 쌓은 몸. rows는 (y, x, z, 반너비, 반두께), wave(각, y)는 겉을 미는 양, shell은 겉에 덧댄 껍질의 (안쪽 거리, 두께), thin이면 몸과 떨어진 얇은 막, mask(각, y, 반지름)는 양수인 자리만 남긴다. 각은 앞이 0, 보는 사람의 오른쪽이 +"""
    rows = sorted(rows); Y = [r[0] for r in rows]; wide = max(max(r[3], r[4]) for r in rows) + .05 + (sum(shell) if shell else 0); cx, cz = np.mean([r[1] for r in rows]), np.mean([r[2] for r in rows])
    def f(x, y, z):
        X, Z, U, V = (along(y, Y, [r[k] for r in rows]) for k in (1, 2, 3, 4)); u, v = x - X, z - Z; g = ((np.abs(u) / U) ** power + (np.abs(v) / V) ** power) ** (1 / power); far = np.hypot(u, v); d = far * (1 - 1 / np.maximum(g, 1e-4)); d = np.maximum(d, -np.minimum(U, V)); a = np.arctan2(u, v)
        if wave: d = d - wave(a, y)
        if shell: d = np.abs(d - shell[0]) - shell[1] if thin else np.maximum(d - shell[0] - shell[1], -d - .03)      # 틈이 있으면 가벼운 모형에서 안팎이 엇갈린다
        if mask: d = smax(d, -mask(a, y, far), .004)
        return smax(d, np.maximum(Y[0] - y, y - Y[-1]), cap)
    return A((cx - wide, Y[0], cz - wide)), A((cx + wide, Y[-1], cz + wide)), f


def smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * k / 4


class Clay:
    def __init__(self, lo, hi, step):
        self.lo, self.step = A(lo), step; self.n = [int(math.ceil(v / step)) + 1 for v in A(hi) - self.lo]; self.f = np.full(self.n, FAR, 'f'); self.axes = [self.lo[i] + step * np.arange(self.n[i], dtype='f') for i in range(3)]

    def _box(self, solid, k):
        lo, hi, f = solid; s = []
        for i in range(3): s.append(slice(max(0, int((lo[i] - k - .012 - self.lo[i]) / self.step)), min(self.n[i], int((hi[i] + k + .012 - self.lo[i]) / self.step) + 2)))
        if any(v.stop <= v.start for v in s): return None, None
        x, y, z = [self.axes[i][s[i]] for i in range(3)]; return tuple(s), f(x[:, None, None], y[None, :, None], z[None, None, :]).astype('f')

    def add(self, *solids, k=.01):
        for solid in solids:
            s, d = self._box(solid, k)
            if s: a = self.f[s]; h = np.maximum(k - np.abs(a - d), 0) / max(k, 1e-6); self.f[s] = np.minimum(np.minimum(a, d) - h * h * k / 4, FAR)
        return self

    def cut(self, *solids, k=.004):
        for solid in solids:
            s, d = self._box(solid, k)
            if s: self.f[s] = np.minimum(smax(self.f[s], -d, max(k, 1e-6)), FAR)
        return self

    def mesh(self, name, relief=None, tidy=1):
        """겉면을 뽑아 무늬를 돋운 고운 모형. 좌표는 블렌더(z가 위)로 바꾼다."""
        self.f[0], self.f[-1], self.f[:, 0], self.f[:, -1], self.f[:, :, 0], self.f[:, :, -1] = (FAR,) * 6
        g = openvdb.FloatGrid(FAR); g.copyFromArray(self.f.astype('f')); P, Q = g.convertToQuads(isovalue=0); P = P * self.step + self.lo
        m = bpy.data.meshes.new(name); m.from_pydata(np.c_[P[:, 0], -P[:, 2], P[:, 1]], [], Q[:, ::-1]); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
        n = len(m.vertices); N = np.empty(n * 3, 'f'); m.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); N = np.c_[N[:, 0], N[:, 2], -N[:, 1]]
        flip = np.sum(N * self._up(P), 1).mean() < 0
        if flip: m.flip_normals(); N = -N
        if relief: P = P + N * relief(P, N)[:, None]; m.vertices.foreach_set('co', np.c_[P[:, 0], -P[:, 2], P[:, 1]].astype('f').ravel())
        m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); m.update(); return o

    def _up(self, P):
        i = np.clip(((P - self.lo) / self.step).round().astype(int), 1, np.array(self.n) - 2); f = self.f; a, b, c = i.T
        return np.c_[f[a + 1, b, c] - f[a - 1, b, c], f[a, b + 1, c] - f[a, b - 1, c], f[a, b, c + 1] - f[a, b, c - 1]]


# 무늬
def scales(u, v, wide, tall):
    """어긋매낀 비늘. 윗줄이 아랫줄을 덮는다. 0(틈)~1(들린 끝)"""
    out = np.zeros_like(u); left = np.ones(u.shape, bool); R = .5 * wide / tall; long = 1 + R
    for k in (2, 1):
        row = np.floor(v / tall) + k; b = row - v / tall; a = ((u / wide + .5 * (row % 2)) % 1 - .5) * 2 * R; e = np.where(b < long - R, np.abs(a), np.hypot(a, b - long + R)) / R; inside = left & (e < 1) & (b < long)
        out = np.where(inside, (.30 + .70 * b / long) * smooth(1, .86, e), out); left &= ~inside
    return out


def stroke(u, v, points, widths, n=8):
    """길을 따라 도드라진 줄. (높이, 길 위의 자리)를 준다"""
    P = np.array(curve([(a, b, 0) for a, b in points], n))[:, :2]; W = np.interp(np.linspace(0, len(widths) - 1, len(P)), range(len(widths)), widths); best = np.zeros_like(u); where = np.zeros_like(u); run = 0
    for a, b, w0, w1 in zip(P, P[1:], W, W[1:]):
        d = b - a; L = float(d @ d) + 1e-9; t = np.clip(((u - a[0]) * d[0] + (v - a[1]) * d[1]) / L, 0, 1); e = np.hypot(u - a[0] - d[0] * t, v - a[1] - d[1] * t); h = np.sqrt(np.clip(1 - (e / (w0 + (w1 - w0) * t)) ** 2, 0, 1)); new = h > best; best = np.where(new, h, best); where = np.where(new, run + t * math.sqrt(L), where); run += math.sqrt(L)
    return best, where


def dragon(u, v):
    """둥근 용무늬(-1~1). 몸을 감은 용과 다리, 여의주, 구름"""
    body, s = stroke(u, v, [(-.10, .28), (.16, .46), (.44, .36), (.50, .06), (.24, -.12), (-.10, -.10), (-.42, -.02), (-.62, -.26), (-.44, -.58), (-.06, -.66), (.34, -.58), (.66, -.40), (.78, -.10)], [.10, .13, .14, .15, .15, .15, .15, .14, .13, .11, .09, .06, .02])
    out = body * (.80 + .20 * np.cos(s * 46)); fin, _ = stroke(u, v, [(.02, .52), (.30, .64), (.62, .46), (.68, .06), (.34, -.30), (-.08, -.28), (-.36, -.20), (-.44, -.30), (-.32, -.42), (.0, -.48)], [.05]); out = np.maximum(out, fin * .55 * (.6 + .4 * np.cos(s * 30)))
    put = lambda pts, w, k=1.: np.maximum(out, stroke(u, v, pts, w, 5)[0] * k)
    for pts, w in (([(-.10, .28), (-.30, .26), (-.44, .16)], [.15, .13, .08]), ([(-.12, .36), (-.02, .56), (.02, .74)], [.05, .04, .015]), ([(-.22, .38), (-.20, .58), (-.28, .76)], [.05, .04, .015]), ([(-.40, .22), (-.60, .34), (-.74, .24)], [.025, .02, .01]), ([(-.40, .10), (-.56, .04), (-.72, .10)], [.025, .02, .01]),
                   ([(.46, .10), (.70, .22), (.80, .42)], [.07, .06, .04]), ([(.10, -.12), (.18, .06), (.06, .16)], [.07, .05, .04]), ([(-.52, -.10), (-.74, .0), (-.86, -.10)], [.07, .05, .04]), ([(-.10, -.66), (-.02, -.84), (.12, -.88)], [.07, .05, .04])): out = put(pts, w)
    for x, y in ((.80, .42), (.06, .16), (-.86, -.10), (.12, -.88)):
        for a in (-.9, -.3, .3, .9): t = math.atan2(y, x) + a; out = put([(x, y), (x + .11 * math.cos(t), y + .11 * math.sin(t))], [.022, .010])
    out = np.maximum(out, np.sqrt(np.clip(1 - ((u + .68) ** 2 + (v - .42) ** 2) / .0065, 0, 1)))
    for x, y in ((-.62, .62), (.52, .80), (.80, -.62), (-.78, -.56), (.30, .10), (-.18, -.36)): r = np.hypot(u - x, v - y); out = np.maximum(out, .45 * np.clip(np.cos(r * 58 - np.arctan2(v - y, u - x)), 0, 1) * smooth(.17, .10, r))
    return out


def framed(u, v, wide, tall, picture=None, edge=.010):
    """테두리를 두르고 안을 판 부조판. u,v는 판 가운데에서 잰 실제 길이"""
    d = np.maximum(np.abs(u) - wide, np.abs(v) - tall); out = np.where(d < 0, -.0045 * smooth(0, -.003, d), 0); out += .0050 * np.exp(-((d + edge) / .0028) ** 2)
    if picture is not None: m, n = min(wide, tall * 1.5) - edge * 1.3, min(tall, wide * 1.5) - edge * 1.3; out += np.where(d < -edge * 1.1, .0085 * picture(u / m, v / n), 0)
    return out
