"""하늘섬 사옥의 소재 무늬(assets/sky-surfaces.webp). 위에서부터 512칸짜리 일곱 장을 세로로 잇는다.

실행: Blender --background --python scripts/blender/sky_surfaces.py
빨강은 밝고 어두움(.5가 그대로), 초록과 파랑은 요철의 기울기(.5가 평평함)다. 모두 이어 붙여도 이음매가 없다.
순서: 0 도장·회벽, 1 윤을 낸 화강석, 2 버너구이 화강석, 3 나무, 4 결이 난 금속, 5 노출 콘크리트, 6 천·카펫
"""
import os
import bpy
import numpy as np

N = 512
rng = np.random.default_rng(12)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')


def grain(low, high, fall=1.0, wide=1.0, tall=1.0):
    """low~high 번 되풀이되는 결만 남긴 잡음. 푸리에로 걸러 저절로 이어진다."""
    r = np.hypot(fx * wide, fy * tall)
    keep = np.where((r >= low) & (r <= high), 1 / np.maximum(r, 1) ** fall, 0)
    a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * keep).real
    return a / a.std()


def step(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def tile(tone, height, bump):
    gx, gy = np.roll(height, -1, 1) - np.roll(height, 1, 1), np.roll(height, -1, 0) - np.roll(height, 1, 0)
    return np.stack([np.clip(.5 + tone, 0, 1), np.clip(.5 - gx * bump, 0, 1), np.clip(.5 - gy * bump, 0, 1)], -1)


def bend(a, dx, dy):
    y, x = np.meshgrid(np.arange(N), np.arange(N), indexing='ij')
    return a[(y + dy.astype(int)) % N, (x + dx.astype(int)) % N]


out = []
# 0 도장·회벽: 고운 귤껍질과 옅은 얼룩
h = grain(30, 160, .6)
out.append(tile(.018 * grain(2, 12, 1.4) + .008 * h, h, .05))
# 1 윤을 낸 화강석: 크고 작은 알갱이가 박힌 매끈한 겉
chip = lambda lo, hi, at: step(grain(lo, hi, .3), at, at + .35)
out.append(tile(.022 * grain(2, 14, 1.3) - .13 * chip(30, 90, 1.5) + .10 * chip(26, 80, 1.5) - .16 * chip(70, 200, 1.9) + .07 * chip(70, 200, 1.7), grain(3, 20, 1.2), .012))
# 2 버너구이 화강석: 검은 운모, 흰 석영, 거친 겉
speck, quartz, h = grain(40, 200, .5), grain(40, 200, .5), grain(24, 180, .8)
out.append(tile(.03 * grain(2, 10, 1.3) - .24 * step(speck, 1.1, 1.7) + .15 * step(quartz, 1.2, 1.9) + .03 * h, h, .13))
# 3 나무: 세로로 긴 결과 나이테
ring = bend(grain(5, 26, .8, 1, 9), grain(2, 6, 1.5, 1, 3) * 10, np.zeros((N, N)))
pore = step(grain(40, 230, .4, 1, 16), 1.0, 2.0)
out.append(tile(.06 * ring - .16 * pore + .02 * grain(60, 250, .3, 1, 12), -pore + .25 * ring, .10))
# 4 결이 난 금속: 세로 머리카락 결
h = grain(20, 250, .3, 1, 26)
out.append(tile(.05 * h + .02 * grain(2, 8, 1.4), h, .05))
# 5 노출 콘크리트: 물 자국, 기포, 거푸집 이음과 구멍
y, x = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')
hole = lambda cx, cy, r: 1 - step(np.hypot((x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5), r * .7, r)
ties = sum(hole(a, b, .013) for a in (.25, .75) for b in (.25, .75))
seam = np.exp(-(((x + .5) % 1 - .5) * N / 1.3) ** 2) + np.exp(-(((y + .5) % 1 - .5) * N / 1.3) ** 2)
pits = step(grain(30, 150, .6), 2.2, 2.9)
out.append(tile(.05 * grain(2, 18, 1.5) + .035 * grain(2, 40, 1.2, 1, 5) + .015 * grain(80, 250, .2) - .20 * pits - .26 * ties - .16 * seam, -pits - 2.5 * ties - 1.5 * seam + .12 * grain(20, 120, .8), .10))
# 6 천·카펫: 올이 엇갈린 고리
k = 32
loop = np.abs(np.sin(np.pi * k * x)) * np.abs(np.sin(np.pi * k * y + (np.floor(k * x) % 2) * np.pi / 2))
out.append(tile(.16 * (loop - .45) + .05 * grain(20, 200, .5) + .025 * grain(2, 8, 1), loop + .08 * grain(60, 220, .4), .5))

sheet = np.concatenate(out)[::-1]                                                    # 블렌더 그림은 아래 줄이 먼저다
image = bpy.data.images.new('surfaces', N, N * len(out), alpha=False, is_data=True)
image.pixels.foreach_set(np.dstack([sheet, np.ones(sheet.shape[:2])]).astype('f').ravel())
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/sky-surfaces.webp')
image.filepath_raw, image.file_format = path, 'WEBP'
image.save(quality=88)
print('sky-surfaces.webp', sheet.shape, os.path.getsize(path))
