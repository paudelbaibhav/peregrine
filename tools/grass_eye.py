"""Grass eye: scores the grass (layer 4b) in game snapshots, against the same view without grass (?grass=off).

  python3 tools/grass_eye.py shots/ nograss/

checks (each 0-100)
- match:  grass and the ground under it read as one field: the grass pixels' mean brightness is 80-115 % of the
          same pixels without grass (spots much darker or paler than the ground are the giveaway of card grass).
- hue:    the grass keeps the ground's colour family: mean hue of grass pixels within 25 degrees of the same pixels bare.
- cover:  grass changes a fair share of the land in view (not sky, not the grey road): a field, not a few dots
          (10 % or more of land pixels). Views with no grass at all (town) are listed and left out of the mean.
- road:   nothing on the road: in the bottom-centre strip of the picture (the road ahead in chase views) under 0.5 %
          of pixels changed.
Needs numpy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image

def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255.0
def band(x, lo, hi, soft):
    if lo <= x <= hi: return 100.0
    d = lo - x if x < lo else x - hi
    return max(0.0, 100.0 * (1 - d / soft))
def hue(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn + 1e-6; r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h
L = np.array([0.2126, 0.7152, 0.0722])

def score(a, b):
    H, W, _ = a.shape
    m = np.abs(a - b).max(-1) > 0.03
    out, info = {}, {}
    if m.mean() < 0.002: return None, {}, {'changed': round(float(m.mean()), 4)}
    ratio = float((a[m] @ L).mean() / max(1e-4, (b[m] @ L).mean()))
    out['match'] = band(ratio, 0.8, 1.15, 0.35)
    dh = abs(float(np.median(hue(a[m]))) - float(np.median(hue(b[m])))); dh = min(dh, 360 - dh)
    out['hue'] = band(dh, 0, 25, 40)
    low = slice(2 * H // 3, H)
    grey = (np.abs(b - b.mean(-1, keepdims=True)).max(-1) < 0.02)              # the grey road and walls have no colour
    sky = (b[..., 2] > b[..., 1] + 0.04) & (b[..., 2] > b[..., 0] + 0.08)
    landmask = ~grey & ~sky
    cover = float(m[landmask].mean()) if landmask.any() else 0.0
    out['cover'] = band(cover * 100, 10, 100, 10)
    road = grey[low] & ((b[low] @ L) > 0.35); bl = b[low]        # the road is a LIGHT grey; dull dry ground is darker
    strip = m[low][:, W // 3: 2 * W // 3][road[:, W // 3: 2 * W // 3]]
    onroad = float(strip.mean()) if strip.size else 0.0
    out['road'] = band(onroad * 100, 0, 0.5, 2)
    info = {'brightness_ratio': round(ratio, 2), 'hue_shift': round(dh, 1), 'near_cover': round(cover, 3), 'on_road': round(onroad, 4)}
    return float(np.mean(list(out.values()))), {k: round(v, 1) for k, v in out.items()}, info

if __name__ == '__main__':
    A, B = sys.argv[1], sys.argv[2]; res = []
    for f in sorted(os.listdir(B)):
        if not f.endswith('.png') or f.count('.') > 1 or not os.path.exists(os.path.join(A, f)): continue
        t, parts, info = score(load(os.path.join(A, f)), load(os.path.join(B, f)))
        if t is None: print(f[:-4], 'no grass in view', json.dumps(info)); continue
        res.append(t); print(f[:-4], round(t, 1), json.dumps(parts), json.dumps(info))
    if res: print('grass eye mean', round(float(np.mean(res)), 1))
