# The hill grass of the wide land (Dec 25, 2026, the realism pass): four stands of dry December grass drawn blade by blade, added above the four tufts of grass_cards.png (2 x 4 tiles now). A tuft from the
# generator is a round dome on a point: a slope of them read as a field of balls. A stand has a wide foot, blades of every height, bent stems with seed heads (photos of khar grass on Nepali hill roads).
#   python3 tools/vegetation/make_hillgrass.py
import os, json, math, random
import numpy as np
from PIL import Image, ImageDraw
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); V = os.path.join(root, 'vegetation'); T, K = 512, 3
# name, blades, foot (share of the tile's width), tallest (share of its height), share of stems with a seed head, how far blades bend, share still green, the tile's side in the world (m)
KINDS = [('khar', 150, 0.78, 0.95, 0.16, 0.20, 0.12, 0.62), ('mixed', 190, 0.84, 0.66, 0.05, 0.30, 0.42, 0.52), ('stems', 60, 0.60, 0.98, 0.55, 0.16, 0.05, 0.80), ('mat', 230, 0.90, 0.42, 0.02, 0.46, 0.25, 0.60)]
STRAW, GREEN, RUST = (0.235, 0.180, 0.088), (0.098, 0.112, 0.036), (0.180, 0.105, 0.048)
srgb = lambda c: tuple(int(255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) + 0.5) for x in (min(1, max(0, v)) for v in c))
def stand(seed, blades, foot, tall, heads, bend, green):
    R = random.Random(seed); S = T * K; im = Image.new('RGBA', (S, S), srgb([0.8 * c for c in STRAW]) + (0,)); d = ImageDraw.Draw(im)
    for i in range(blades):
        back = i / blades; x = S * (0.5 + foot * 0.5 * (2 * R.random() - 1) * (0.55 + 0.45 * R.random())); edge = 1 - 0.45 * abs(2 * x / S - 1) ** 2; h = S * tall * edge * (0.30 + 0.70 * R.random() ** 0.8); lean = (2 * x / S - 1) * 0.30 + bend * R.gauss(0, 0.9)
        c = GREEN if R.random() < green else RUST if R.random() < 0.12 else STRAW; b = (0.62 + 0.38 * back) * (0.78 + 0.44 * R.random()); w0 = S * (0.0042 + 0.0040 * R.random()); head = R.random() < heads; n = 14; pts = []
        for k in range(n + 1):
            t = k / n; px = x + lean * h * (0.35 * t + 0.65 * t ** 2.2); py = S - 2 - h * (t - 0.18 * abs(lean) * t ** 3); pts.append((min(S - 8, max(8, px)), max(6, py), w0 * ((1 - 0.35 * t) if head else (1 - t) ** 0.7 + 0.12)))
        if min(p[0] for p in pts) <= S * 0.02 or max(p[0] for p in pts) >= S * 0.98: continue      # (a blade that would leave its tile is left out)
        for k in range(n):
            (ax, ay, aw), (bx, by, bw) = pts[k], pts[k + 1]; t = k / n; col = srgb([v * b * (0.52 + 0.62 * t) for v in c]) + (255,); d.polygon([(ax - aw, ay), (ax + aw, ay), (bx + bw, by), (bx - bw, by)], fill=col)
        if head:
            for k in range(26): t = 0.80 + 0.20 * k / 26; j = min(n - 1, int(t * n)); f = t * n - j; hx = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f; hy = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f; r = S * 0.0052 * math.sin(math.pi * (k + 3) / 32); o = R.gauss(0, S * 0.0036); d.ellipse([hx + o - r, hy - 1.7 * r, hx + o + r, hy + 1.7 * r], fill=srgb([v * b * 1.25 for v in (0.25, 0.185, 0.105)]) + (255,))
    a = np.asarray(im, np.float32); al = a[..., 3:] / 255; q = lambda m: m.reshape(T, K, T, K, -1).mean((1, 3)); A = q(al); C = q(a[..., :3] * al) / np.maximum(A, 1e-4); C = np.where(A > 1e-3, C, np.array(srgb([0.7 * v for v in STRAW]), np.float32)); return np.dstack([C, A * 255]).round().astype(np.uint8)
old = Image.open(os.path.join(V, 'grass_cards.png')).convert('RGBA'); old = old.crop((0, old.height - 2 * T, 2 * T, old.height)); out = Image.new('RGBA', (2 * T, 4 * T), (0, 0, 0, 0)); out.paste(old, (0, 2 * T))
info = json.load(open(os.path.join(V, 'grass.json'))); info['tiles'] = info['tiles'][:4]; info['note'] = 'Grass card tiles (2 wide, 4 high), tile k at column k % 2, row k // 2 from the bottom. tint: colour multiplier pulling each tuft to the terrain grass colour. Tiles 4 to 7: tools/vegetation/make_hillgrass.py, for the land past the lap.'
for k, (name, *a, side) in enumerate(KINDS): out.paste(Image.fromarray(stand(11 + k, *a), 'RGBA'), ((k % 2) * T, (1 - k // 2) * T)); info['tiles'].append({'factory': 'hillgrass ' + name, 'tile_m': side, 'tint': [0.72, 0.71, 0.56]})
out.save(os.path.join(V, 'grass_cards.png'), optimize=True); json.dump(info, open(os.path.join(V, 'grass.json'), 'w'), indent=1)
