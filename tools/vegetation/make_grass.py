# The grass (Dec 25, 2026, "real trees, clouds and grass"): eight stands drawn blade by blade, from photos of Nepal's hill grass (khar), the Terai's elephant grass and the floor of a sal forest.
# Before, half of them came from a generator: round domes on a point, and a field of those read as a field of balls. A stand has a wide foot, thin blades of every height, some broken over, some still green.
#   python3 tools/vegetation/make_grass.py            writes vegetation/grass_cards.png (2 x 4 tiles) and grass.json (about 40 s)
import os, json, math, random, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
V = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'vegetation'); T, K = 512, 4
# blades, foot (share of the tile's width), tallest (share of its height), share of stems with a seed head, how far blades bend, share still green, blade width (m), the tile's side in the world (m)
KINDS = [
 ('meadow', dict(n=420, foot=.86, tall=.60, heads=.03, bend=.34, green=.72, wide=.0042, side=.60)),
 ('dry mat', dict(n=430, foot=.90, tall=.46, heads=.02, bend=.50, green=.22, wide=.0040, side=.62)),
 ('elephant', dict(n=270, foot=.80, tall=.92, heads=.10, bend=.17, green=.55, wide=.0105, side=1.00, plume=True)),
 ('elephant, leaning', dict(n=290, foot=.84, tall=.80, heads=.05, bend=.27, green=.68, wide=.0105, side=1.00, plume=True)),
 ('khar', dict(n=300, foot=.80, tall=.90, heads=.14, bend=.21, green=.16, wide=.0045, side=.72)),
 ('mixed', dict(n=360, foot=.86, tall=.70, heads=.06, bend=.30, green=.42, wide=.0043, side=.60)),
 ('stems', dict(n=110, foot=.66, tall=.93, heads=.50, bend=.17, green=.10, wide=.0042, side=.86)),
 ('weeds', dict(n=70, foot=.80, tall=.55, heads=0, bend=.36, green=.80, wide=.0042, side=.62, weeds=19))]
STRAW, GREEN, RUST, OLIVE = np.array((.225, .176, .090)), np.array((.078, .108, .034)), np.array((.165, .100, .050)), np.array((.135, .142, .052))
srgb = lambda c: tuple(int(255 * (12.92 * x if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055) + .5) for x in (min(1, max(0, v)) for v in c))
def ribbon(d, pts, col, dark, tip):
    for k in range(len(pts) - 1):
        (ax, ay, aw), (bx, by, bw) = pts[k], pts[k + 1]; t = k / (len(pts) - 1); dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) + 1e-6; nx, ny = -dy / L, dx / L; c = col * (dark + (1.12 - dark) * min(1, t * 1.7)) * (1 + tip * max(0, t - .6))
        d.polygon([(ax - nx * aw, ay - ny * aw), (bx - nx * bw, by - ny * bw), (bx, by), (ax, ay)], fill=srgb(c * .86) + (255,)); d.polygon([(ax, ay), (bx, by), (bx + nx * bw, by + ny * bw), (ax + nx * aw, ay + ny * aw)], fill=srgb(c * 1.14) + (255,))      # (folded along its middle: one half catches more light)
def stand(k):
    name, a = KINDS[k]; R = random.Random(41 + k); S = T * K; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); px = S / a['side']; todo = [('blade', i / a['n']) for i in range(a['n'])] + [('weed', (i + .5) / a['weeds']) for i in range(a.get('weeds', 0))]; todo.sort(key=lambda q: q[1]); clumps = [(R.gauss(0, .5), R.uniform(.75, 1.1), R.gauss(0, .16)) for _ in range(7)]
    for what, back in todo:
        light = (.58 + .42 * back) * R.uniform(.80, 1.22)
        if what == 'weed':          # a forest floor's herbs and seedlings: a few broad leaves in pairs up a thin stem, seen a little from above
            x = S * (.5 + a['foot'] * .44 * R.uniform(-1, 1)); h = S * a['tall'] * R.uniform(.45, 1.0); lean = R.gauss(0, .16); n = R.randint(4, 8); col = (GREEN * R.uniform(.9, 1.5) + np.array((.02, .012, 0)) * R.random()) * light; ribbon(d, [(x + lean * h * t, S - 2 - h * t, S * .0022) for t in (0, .5, 1)], OLIVE * light * .6, .5, 0)
            for j in range(n):
                t = (j + 1.2) / (n + .2); cx, cy = x + lean * h * t, S - 2 - h * t; L0 = px * R.uniform(.026, .062) * (1.15 - .4 * t)
                for sd in ((-1, 1) if R.random() < .55 else (R.choice((-1, 1)),)):
                    ang = R.uniform(-.45, .75) if t < .95 else R.uniform(.5, 1.2); L = L0 * R.uniform(.8, 1.15); W = L * R.uniform(.20, .30); ux, uy = sd * math.cos(ang), -math.sin(ang) * .75; q = np.linspace(0, 1, 11); wd = W * np.sin(np.pi * q ** .8) ** .9; droop = L * .28 * q ** 2; P = [(cx + ux * L * f, cy + uy * L * f + g) for f, g in zip(q, droop)]; c = col * R.uniform(.75, 1.3)
                    d.polygon([(p[0], p[1] - w) for p, w in zip(P, wd)] + P[::-1], fill=srgb(c * 1.22) + (255,)); d.polygon([(p[0], p[1] + w * .8) for p, w in zip(P, wd)] + P[::-1], fill=srgb(c * .82) + (255,))
            continue
        g, gh, gl = R.choice(clumps); x = S * (.5 + a['foot'] * .5 * max(-1, min(1, g * .75 + R.gauss(0, .34)))); edge = 1 - .42 * abs(2 * x / S - 1) ** 2; h = S * a['tall'] * edge * gh * (.22 + .78 * R.random() ** .85) / 1.1; head = R.random() < a['heads']; h *= 1.12 if head else 1; h = min(h, S * .925)
        lean = (2 * x / S - 1) * .26 + gl + a['bend'] * R.gauss(0, .85) * (.5 if head else 1); u = R.random(); col = (GREEN * R.uniform(.85, 1.5) if u < a['green'] * .7 else OLIVE * R.uniform(.8, 1.25) if u < a['green'] else RUST * R.uniform(.8, 1.2) if R.random() < .12 else STRAW * R.uniform(.75, 1.18)) * light
        w0 = px * a['wide'] * .5 * R.uniform(.7, 1.35) * (.6 if head else 1); n = 16; pts = []; snap = R.uniform(.45, .8) if R.random() < .10 and not head else 2; dirx = 0; X, Y = x, S - 2.; st = h / n
        for i in range(n + 1):
            t = i / n; pts.append((X, Y, w0 * ((1 - .4 * t) if head else (1 - t ** 1.6) ** .8 + .10))); ang = lean * (.45 + 1.9 * t ** 1.5) + (1.9 * (1 if lean > 0 else -1) if t > snap else 0); X += math.sin(ang) * st; Y -= math.cos(ang) * st
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        if min(xs) <= S * .02 or max(xs) >= S * .98 or min(ys) < S * .065: continue           # (a blade that would leave its tile is left out)
        ribbon(d, pts, col, .42, .25 if u >= a['green'] else -.1)
        if head and a.get('plume'):          # the silver plumes of kans and elephant grass
            for i in range(170): t = R.uniform(.74, 1); j = min(n - 1, int(t * n)); f = t * n - j; hx = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f; hy = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f; L = px * .024 * math.sin(math.pi * (t - .70) / .33) * R.uniform(.5, 1.2); an = R.gauss(0, .5) + lean * 1.6; d.line([(hx, hy), (hx + math.sin(an) * L, hy - math.cos(an) * L)], fill=srgb(np.array((.40, .34, .25)) * light * R.uniform(.8, 1.2)) + (255,), width=3)
        elif head:
            for i in range(60): t = R.uniform(.80, 1); j = min(n - 1, int(t * n)); f = t * n - j; hx = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f; hy = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f; L = px * .011 * math.sin(math.pi * (t - .77) / .26); an = R.gauss(0, .55) + lean * 1.6; d.line([(hx, hy), (hx + math.sin(an) * L, hy - math.cos(an) * L)], fill=srgb(np.array((.26, .19, .105)) * light * R.uniform(.8, 1.25)) + (255,), width=4)
    b = np.asarray(im, np.float32); al = b[..., 3:] / 255; q = lambda m: m.reshape(T, K, T, K, -1).mean((1, 3)); A = q(al); C = q(b[..., :3] * al) / np.maximum(A, 1e-4); C = np.where(A > 1e-3, C, C[A[..., 0] > .5].mean(0)); return np.dstack([C, A * 255]).round().astype(np.uint8)
if __name__ == '__main__':
    out = Image.new('RGBA', (2 * T, 4 * T)); tiles = []
    with Pool(4) as p:
        for k, m in enumerate(p.map(stand, range(8), 1)): out.paste(Image.fromarray(m, 'RGBA'), ((k % 2) * T, (3 - k // 2) * T)); tiles.append(dict(factory=KINDS[k][0], tile_m=KINDS[k][1]['side'], tint=[1, 1, 1])); print(KINDS[k][0], 'covers', round(100 * float((m[..., 3] > 115).mean())), '%')
    out.save(os.path.join(V, 'grass_cards.png'), optimize=True)
    json.dump(dict(note='Grass card tiles (2 wide, 4 high), tile k at column k % 2, row k // 2 from the bottom, drawn by tools/vegetation/make_grass.py. tile_m: the side in the world; tint: a colour multiplier.', tiles=tiles), open(os.path.join(V, 'grass.json'), 'w'), indent=1)
