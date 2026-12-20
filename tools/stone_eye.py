"""Stone eye: scores the stones and pebbles (layer 4c) in game snapshots, against the same view without them (?rocks=off).

  python3 tools/stone_eye.py shots/ norocks/

checks (each 0-100)
- colour:  stones read as grey-brown rock: the changed pixels' median colour saturation (max-min of RGB) under 0.12,
           and not red or white (median brightness 0.12-0.6).
- match:   stones belong to the land they lie on: their mean brightness is 60-140 % of the same pixels without them
           (much paler or darker than the ground reads as stuck on).
- spread:  scattered, not a rubble field: 0.05-4 % of land pixels changed (land = not sky, not the light grey road).
- road:    nothing on the road: under 0.2 % of light grey road pixels in the lower third changed.
Views with no stones in sight are listed and left out of the mean. Needs numpy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image

def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255.0
def band(x, lo, hi, soft):
    if lo <= x <= hi: return 100.0
    d = lo - x if x < lo else x - hi
    return max(0.0, 100.0 * (1 - d / soft))
L = np.array([0.2126, 0.7152, 0.0722])

def score(a, b):
    H, W, _ = a.shape
    m = np.abs(a - b).max(-1) > 0.04
    if m.mean() < 0.0002: return None, {}, {'changed': round(float(m.mean()), 5)}
    out = {}
    s = a[m]; sat = float(np.median(s.max(-1) - s.min(-1))); lum = float(np.median(s @ L))
    out['colour'] = min(band(sat, 0, 0.12, 0.12), band(lum, 0.12, 0.6, 0.25))
    ratio = float((s @ L).mean() / max(1e-4, (b[m] @ L).mean()))
    out['match'] = band(ratio, 0.6, 1.4, 0.4)
    grey = (np.abs(b - b.mean(-1, keepdims=True)).max(-1) < 0.02) & ((b @ L) > 0.35)
    sky = (b[..., 2] > b[..., 1] + 0.04) & (b[..., 2] > b[..., 0] + 0.08)
    land = ~grey & ~sky
    spread = float(m[land].mean()) if land.any() else 0.0
    out['spread'] = band(spread * 100, 0.05, 4, 4)
    low = slice(2 * H // 3, H); r = grey[low]
    onroad = float(m[low][r].mean()) if r.any() else 0.0
    out['road'] = band(onroad * 100, 0, 0.2, 1)
    info = {'saturation': round(sat, 3), 'brightness': round(lum, 3), 'vs_ground': round(ratio, 2), 'land_changed': round(spread, 4), 'on_road': round(onroad, 4)}
    return float(np.mean(list(out.values()))), {k: round(v, 1) for k, v in out.items()}, info

if __name__ == '__main__':
    A, B = sys.argv[1], sys.argv[2]; res = []
    for f in sorted(os.listdir(B)):
        if not f.endswith('.png') or f.count('.') > 1 or not os.path.exists(os.path.join(A, f)): continue
        t, parts, info = score(load(os.path.join(A, f)), load(os.path.join(B, f)))
        if t is None: print(f[:-4], 'no stones in view', json.dumps(info)); continue
        res.append(t); print(f[:-4], round(t, 1), json.dumps(parts), json.dumps(info))
    if res: print('stone eye mean', round(float(np.mean(res)), 1))
