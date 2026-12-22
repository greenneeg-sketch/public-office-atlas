"""사람 얼굴과 머리카락의 공용 모양. 실제 인물을 닮지 않은 가상의 얼굴이다."""
import math
import numpy as np
from figure import ellipsoid, limb, mix, smin

side = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
smax = lambda a, b, k: -smin(-a, -b, k)


# ---- 머리: 가운데가 (0, .01, 0), 턱 -.113, 정수리 .13
def skull(p):
    q = side(p)
    d = ellipsoid(p, (0, .042, -.012), (.083, .088, .093))
    d = smin(d, ellipsoid(p, (0, -.03, .012), (.067, .068, .062)), .05)
    d = smin(d, ellipsoid(p, (0, -.088, .038), (.026, .02, .024)), .035)
    return smin(d, ellipsoid(q, (.05, -.015, .038), (.025, .024, .026)), .03)


def face(p):
    q = side(p)
    d = skull(p)
    d = smin(d, ellipsoid(q, (.033, .04, .062), (.024, .006, .012)), .014)
    d = smax(d, -ellipsoid(q, (.034, .018, .084), (.019, .0095, .013)), .012)
    d = smin(d, limb(p, (0, .022, .072), (0, -.022, .09), .0055, .009), .014)
    d = smin(d, ellipsoid(q, (.011, -.027, .08), (.008, .0065, .009)), .008)
    d = smin(d, ellipsoid(p, (0, -.0535, .0685), (.021, .0042, .01)), .006)
    return smin(d, ellipsoid(p, (0, -.065, .068), (.018, .0055, .01)), .006)


def face_color(p, n):
    c = np.ones((len(p), 3))
    lips = np.exp(-(p[:, 0] / .021) ** 4 - ((p[:, 1] + .0605 - p[:, 0] ** 2 * 16) / .0085) ** 4) * (p[:, 2] > .05)
    c = mix(c, np.array([.66, .3, .3]), lips * .8)
    blush = np.exp(-((np.abs(p[:, 0]) - .047) / .02) ** 2 - ((p[:, 1] + .018) / .018) ** 2) * (p[:, 2] > .02)
    return mix(c, np.array([1, .74, .7]), blush * .5)


strand = lambda p: .0009 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .02) * 26 + p[:, 2] * 40)
shade = lambda p, n: np.repeat((.92 + .08 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .02) * 26 + p[:, 2] * 40))[:, None], 3, 1)
line = lambda p, front, nape: ((p[..., 2] - .055) * (front - nape) - (p[..., 1] - front) * .115) / math.hypot(front - nape, .115)
