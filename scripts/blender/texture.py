"""겉면 무늬: 매끄러운 잡음과 비늘·갑판처럼 나뉜 칸."""
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree


def _hash(i, seed):
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 1440670441 + seed * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff


def noise(p, size=1, seed=0, octaves=1):
    """-1~1 사이의 잡음. size는 무늬 하나의 크기."""
    total, weight, amp = 0, 0, 1
    for k in range(octaves):
        q = np.asarray(p, 'd') / size * 2 ** k
        i = np.floor(q).astype('i8')
        f = q - i
        f = f * f * (3 - 2 * f)
        value = 0
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
            value = value + np.prod(np.where(o, f, 1 - f), -1) * _hash(i + o, seed + k * 17)
        total, weight, amp = total + amp * (value * 2 - 1), weight + amp, amp / 2
    return total / weight


_centers = {}


def cells(p, name, spacing, seed=1):
    """겉면을 고른 칸으로 나눈다. (칸 번호, 칸 가장자리까지 거리/칸 크기, 칸마다 다른 0~1 값)을 돌려준다.
    spacing은 숫자나 점마다의 크기. 칸의 중심은 name으로 기억해 두어, 면을 줄인 뒤 색을 칠해도 같은 칸이 나온다."""
    q = np.asarray(p, 'd')
    rng = np.random.default_rng(seed)
    if name not in _centers:
        size = np.broadcast_to(spacing, len(q)).astype('d')
        points, sizes = np.empty((0, 3)), np.empty(0)
        for i in rng.permutation(len(q))[:20000]:
            if len(points) and (np.linalg.norm(points - q[i], axis=1) < (sizes + size[i]) / 2).any():
                continue
            points, sizes = np.vstack([points, q[i]]), np.append(sizes, size[i])
        _centers[name] = points, sizes, rng.random(len(points))
    points, sizes, values = _centers[name]
    tree = KDTree(len(points))
    for i, c in enumerate(points):
        tree.insert(Vector(c), i)
    tree.balance()
    cell, edge = np.empty(len(q), int), np.empty(len(q))
    for i, c in enumerate(q):
        (_, a, da), (_, b, db) = tree.find_n(Vector(c), 2)
        gap = np.linalg.norm(points[a] - points[b])
        cell[i], edge[i] = a, (db * db - da * da) / (2 * gap) / sizes[a]
    return cell, edge, values[cell]
