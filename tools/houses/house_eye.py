"""House eye: scores the city's houses (layer 6) in game snapshots, the way the road and ground eyes score theirs.

  NAME.png and NAME.houses.png from tools/shoot.mjs (PASSES=houses: the houses white, everything else black)
  python3 tools/houses/house_eye.py shots/

checks (each 0-100, the view's score is their average)
- palette:  the street keeps Bhaktapur's colours (references C1-C5: brick red, dark brick, dark carved wood, cream
            plaster, terracotta): share of house pixels in those warm or neutral colours. Green, blue or purple
            house pixels are a fault (a texture or tint gone wrong). 98 % or more warm/neutral is 100.
- openings: a Newari front is full of dark openings (lattice windows, doors, shops): 6-30 % of the house pixels
            very dark is 100. Fewer reads as blank walls, more as a black hole.
- detail:   the fronts have real texture (brick, carving, grain), not flat plastic: fine-detail energy
- skyline:  the roofline steps up and down along the street (no wall of identical houses): the top edge of the
            houses changes by 3 px or more at least once per 60 px of street
- tone:     neither black nor washed out: house brightness (sRGB luminance) mean 0.12-0.5 is 100
Needs numpy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image


def img(p): return np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
def band(x, lo, hi, soft):
    if lo <= x <= hi: return 100.0
    d = lo - x if x < lo else x - hi
    return float(max(0.0, 100.0 * (1 - d / soft)))
def lum(c): return c @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def check(base):
    c = img(base + '.png'); m = img(base + '.houses.png')[..., 1] > 0.5
    if m.sum() < 2000: return {'score': None, 'note': 'no houses in view'}
    # keep off the mask's edges (anti-aliasing mixes in sky and road)
    e = m.copy()
    for _ in range(2): e = e & np.roll(e, 1, 0) & np.roll(e, -1, 0) & np.roll(e, 1, 1) & np.roll(e, -1, 1)
    px = c[e]; L = lum(px)
    mx, mn = px.max(1), px.min(1); sat = (mx - mn) / np.maximum(mx, 1e-4)
    r, g, b = px[:, 0], px[:, 1], px[:, 2]
    # hue in degrees
    d = np.maximum(mx - mn, 1e-4)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    warm = (h < 55) | (h > 330)
    neutral = (sat < 0.18) | (L < 0.05)
    res = {}
    res['palette'] = band(float(np.mean(warm | neutral)) * 100, 98, 100, 12)
    res['openings'] = band(float(np.mean(L < 0.035)) * 100, 6, 30, 10)
    Lf = lum(c); bl = (np.roll(Lf, 1, 0) + np.roll(Lf, -1, 0) + np.roll(Lf, 1, 1) + np.roll(Lf, -1, 1) + Lf) / 5
    hf = float(np.mean(np.abs(Lf - bl)[e]))
    res['detail'] = band(hf * 1000, 9, 60, 7)
    # skyline: per column the highest house pixel, over the columns that have houses
    cols = np.where(m.any(0))[0]
    if len(cols) > 60 and 'above' not in os.path.basename(base):   # (a street-level check)
        top = np.array([np.argmax(m[:, x]) for x in cols], np.float32)
        steps = int(np.sum(np.abs(np.diff(top)) >= 3))
        res['skyline'] = band(steps / (len(cols) / 60), 1.0, 99, 1.0)
    res['tone'] = band(float(np.mean(L)), 0.12, 0.5, 0.1)
    res['score'] = round(float(np.mean([v for v in res.values()])), 1)
    res.update({'pixels': int(e.sum()), 'dark %': round(float(np.mean(L < 0.035)) * 100, 1),
                'warm or neutral %': round(float(np.mean(warm | neutral)) * 100, 1), 'detail energy': round(hf * 1000, 1)})
    return res


if __name__ == '__main__':
    d = sys.argv[1]
    out = {}
    for f in sorted(os.listdir(d)):
        if f.endswith('.houses.png'):
            base = os.path.join(d, f[:-len('.houses.png')])
            if os.path.exists(base + '.png'): out[os.path.basename(base)] = check(base)
    for k, v in out.items(): print(k, json.dumps(v))
    scores = [v['score'] for v in out.values() if v.get('score') is not None]
    if scores: print('mean', round(float(np.mean(scores)), 1))
