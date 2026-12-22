#!/usr/bin/env python3
"""Step 2 of the river's baked current (step 1: river_grid.mjs, the shallow-water simulation). Needs numpy, scipy.

  python3 tools/water/bake_river.py FOLDER [OUT]       (FOLDER: what river_grid.mjs wrote) -> water/river.bin

The standing waves. Fast water over a rough bed makes waves that run upstream exactly as fast as the river carries them
down, so they stand still: their length is 2 pi v^2 / g (1.4 m at 1.5 m/s, 5.8 m at 3 m/s), and a stone trails a V of
them. Here: linear water waves (Airy, with the real tanh(kh) speed) riding on the current of step 1, pushed by the stones
and the rough bed, run until they stand. Kept as two parts a quarter wave apart, so the game can make them surge.
Then where the white water starts: under the falls, on breaking waves, where water piles on a stone, drops or shears.

What the file holds, 10 half floats a cell (channel by channel; row by row, X downstream):
  0, 1  the current, east and north (m/s)
  2     how much white water starts here a second
  3     how stirred the water is, 0..1
  4, 5  the slope (east, north) of the still part of the surface: the standing waves and the piles and dips
  6, 7  the slope of the waves' second part
  8, 9  the height (m, over waterway.js' flat surface) of the two parts
"""
import json, sys, os, time
import numpy as np
from scipy import ndimage as nd, fft as sf

src = sys.argv[1]; g = json.load(open(src + '/grid.json')); nx, ny, dx = g['nx'], g['ny'], g['step']
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, 'water', 'river.bin')
rd = lambda n: np.fromfile(f'{src}/{n}.f32', '<f4').reshape(ny, nx)
S, real, rock, U, Dl, D, h, vx, vy, stir, shore, land = [rd(n) for n in ('surf', 'depth', 'rock', 'u', 'd', 'D', 'h', 'vx', 'vy', 'stir', 'shore', 'land')]; solid = rd('solid') > .5
QUICK = 1.3          # shown a little quicker than it runs (his 'fast, high-flowing river', Dec 21)
G = 9.81; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
t0 = time.time(); wet = (~solid).astype('f4'); W4 = sf.next_fast_len

def fill(q, r=2.0):                    # the river's values carried a little way under the stones and banks
    w = nd.gaussian_filter(wet, r); return np.where(solid, nd.gaussian_filter(q * wet, r) / np.maximum(w, 1e-3), q) * sm(0.0, .02, w + wet)
u, v, H = fill(vx), fill(vy), np.maximum(fill(h), .1); sp = np.hypot(u, v)

# ---- the waves
py, px = 288, 720; pad = lambda q, e=0.0: np.pad(q, ((0, py - ny), (0, px - nx)), constant_values=e).astype('f4')
kx = 2 * np.pi * np.fft.rfftfreq(px, dx)[None, :]; ky = 2 * np.pi * np.fft.fftfreq(py, dx)[:, None]; k = np.hypot(kx, ky); cut = np.exp(-(k / 7.0) ** 8)
hs = [0.25, 0.7, 2.0]; Kh = [(k * np.tanh(k * q) * cut).astype('f4') for q in hs]
lh = np.interp(np.log(H), np.log(hs), [0, 1, 2]); mixw = [pad(np.clip(1 - np.abs(lh - i), 0, 1)) for i in range(3)]
F = lambda q: sf.rfft2(q, workers=4); I = lambda q: sf.irfft2(q, s=(py, px), workers=4)
slow = np.minimum(1, 3.4 / np.maximum(nd.gaussian_filter(sp, 1), .1)); us, vs = pad(nd.gaussian_filter(u, 1) * slow), pad(nd.gaussian_filter(v, 1) * slow)
edge = pad(sm(0.0, 1.2, shore), 0.0)
damp = 0.22 + 5.0 * (1 - edge) + 2.0 * pad(sm(62, 80, U), 1.0)
rng = np.random.default_rng(4); rough = np.zeros((ny, nx), 'f4')       # drowned cobbles all over the bed
n = 420; jy, ix = rng.integers(4, ny - 4, n), rng.integers(4, nx - 4, n); np.add.at(rough, (jy, ix), rng.uniform(.4, 1.0, n)); rough = nd.gaussian_filter(rough, 1.3) * 2 * np.pi * 1.3 ** 2
stones = nd.gaussian_filter(np.where(solid & (rock > -.05) & (real > -.3), 1.0, 0.0) + .6 * ((rock > -.7) & ~solid), 1.6)
shallow = np.clip(.5 / H, .3, 1.4)
P = pad((stones * 1.6 + rough * 1.3 * shallow) * .5 * sp ** 2 / G * sm(.7, 1.6, sp) * (1 - sm(56, 66, U)) * sm(-37, -31, U))   # as a head of water, m
def rate(e, p):
    eh, ph = F(e) * cut, F(p) * cut
    ex, ey, qx, qy = I(1j * kx * eh), I(1j * ky * eh), I(1j * kx * ph), I(1j * ky * ph)
    lift = sum(w * I(K * ph) for w, K in zip(mixw, Kh))
    return -us * ex - vs * ey + lift - damp * e, -us * qx - vs * qy - G * (e + P) - damp * p
e = np.zeros((py, px), 'f4'); p = np.zeros((py, px), 'f4'); dt = .045; steps = int(float(os.environ.get('SECONDS', 14)) / dt); hold = []
for s in range(steps):
    a = rate(e, p); b = rate(e + .5 * dt * a[0], p + .5 * dt * a[1]); c = rate(e + .5 * dt * b[0], p + .5 * dt * b[1]); d = rate(e + dt * c[0], p + dt * c[1])
    e = (e + dt / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0])).astype('f4'); p = (p + dt / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1])).astype('f4')
    if s % 4 == 0: e, p = I(F(e) * cut), I(F(p) * cut)
    if s > steps * .7: hold.append((e.copy(), p.copy()))
still = np.mean([q[0] for q in hold], 0); pm = np.mean([q[1] for q in hold], 0); swing = np.std([q[0] for q in hold], 0)
ph = F(pm); second = sum(w * I(np.sqrt(K / G) * ph) for w, K in zip(mixw, Kh))
still, second = still[:ny, :nx], second[:ny, :nx]
print(f'waves: {steps} steps, {time.time() - t0:.0f} s, still {np.abs(still).max():.2f} m at most (rms on the ford {np.sqrt((still[np.abs(U) < 12] ** 2).mean()):.3f}), swinging {swing[:ny, :nx].max():.3f}')

# ---- the surface: the simulation's own piles and dips (without its long slopes), and the waves on it
level = np.where(solid, 0, h - D); mean = nd.gaussian_filter(level * wet, 14) / np.maximum(nd.gaussian_filter(wet, 14), .05); piles = fill(level - mean, 1.5) * sm(0, .5, shore + .25)
piles = np.clip(nd.gaussian_filter(piles, 1.2), -.22, .3) * (1 - .8 * sm(56, 70, U))
lim = lambda q, m: m * np.tanh(q / m)
height = lim(piles * .8 + still, .34); second = lim(second, .28)
near = sm(0, .7, shore)
# ---- white water
gx = lambda q: np.gradient(q, dx, axis=1); gy = lambda q: np.gradient(q, dx, axis=0)
ux, uy = u / np.maximum(sp, .1), v / np.maximum(sp, .1); up = lambda q: -(ux * gx(q) + uy * gy(q))      # how steeply it falls downstream ... and rises (negative)
steep = np.hypot(gx(still), gy(still)); crest = sm(.015, .07, still)
breaking = sm(.22, .5, steep) * crest * sm(.9, 2.0, sp)
div = nd.gaussian_filter(gx(u) + gy(v), 1); shear = nd.gaussian_filter(np.hypot(gx(v) + gy(u), gx(u) - gy(v)), 1)
jump = sm(.5, 1.8, -div) * sm(.6, 1.6, sp)
fr = sp / np.sqrt(G * H); wake = nd.gaussian_filter(np.where(solid & (rock > -.05), 1.0, 0.0), 2.5) * sm(.5, 1.6, nd.maximum_filter(sp, 7))
lines = sm(1.0, 2.6, shear) * sm(.4, 1.2, sp)
plunge = land / land.max(); boil = np.exp(-((U - (g['fallU'] + 6.5)) / 4.0) ** 2) * sm(g['fallWidth'] / 2 + 3, g['fallWidth'] / 2 - 1, np.abs(Dl))
start = 6.0 * np.sqrt(plunge) + 1.5 * boil + 1.6 * breaking + 1.1 * jump + 1.2 * wake + .5 * lines + .25 * sm(.8, 1.6, fr) * sm(1.0, 2.2, sp)
# a riffle: over the shallow bar each drowned cobble turns the water over behind it
start = start + 1.0 * sm(.35, 1.0, nd.shift(rough, (0, 2), order=1)) * sm(1.0, 2.0, sp) * (1 - sm(.35, .8, H))
start = nd.gaussian_filter(start, .8) * (1 - sm(62, 76, U))
stirred = np.clip(stir / .5 + .8 * sm(.6, 2.4, shear) + boil + .6 * jump + .35 * sm(.8, 2.4, sp), 0, 1) * (1 - .85 * sm(60, 80, U))

ex, ey = g['ex'], g['ey']; east = lambda a, b: a * ex[0] + b * ey[0]; north = lambda a, b: a * ex[1] + b * ey[1]
hx, hy, sx, sy = gx(height), gy(height), gx(second), gy(second)
# (the current itself a touch softened: a jump half a metre long would comb the foam into stripes)
su, sv = nd.gaussian_filter(u, 2) * QUICK, nd.gaussian_filter(v, 2) * QUICK
rim = np.minimum.outer(np.minimum(np.arange(ny), np.arange(ny)[::-1]), np.full(nx, 99)) * dx; su, sv = su * sm(0, 2.5, rim), sv * sm(0, 2.5, rim)      # nothing runs out over the grid's sides
data = np.stack([east(su, sv), north(su, sv), start, stirred, east(hx, hy), north(hx, hy), east(sx, sy), north(sx, sy), height, second]).astype('<f2')
assert np.isfinite(data).all(); head = np.array([0x52495631, nx, ny, 10, g['mark']], '<u4')        # 'RIV1', the size, the river it belongs to
with open(out, 'wb') as f: f.write(head.tobytes()); f.write(data.tobytes())
print(f'{out}: {os.path.getsize(out) / 1e6:.1f} MB, {time.time() - t0:.0f} s')
if os.environ.get('PICS'):
    from PIL import Image
    def pic(q, a, b, name): Image.fromarray((np.clip((np.where(solid, a, q)[::-1] - a) / (b - a), 0, 1) * 255).astype('u1')).resize((nx * 2, ny * 2)).save(f"{os.environ['PICS']}/{name}.png")
    pic(sp, 0, 4, 'speed'); pic(height, -.25, .25, 'height'); pic(start, 0, 2, 'start'); pic(stirred, 0, 1, 'stir')
