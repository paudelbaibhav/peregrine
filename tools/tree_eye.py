"""Tree eye: scores the trees (layer 4) in game snapshots. Open Blend Eye has no check for plants in a game view, so
this one compares each snapshot with the same view without trees (index.html?trees=off) to find the tree pixels.

  shots/NAME.png        the snapshot           (node tools/shoot.mjs shots)
  notrees/NAME.png      the same, no trees     (node tools/shoot.mjs notrees '' trees=off)

checks (each 0-100)
- palette:   tree pixels sit where a Kathmandu valley dry season puts foliage: olive to dark green, never
             toy-bright (hue 50-150 degrees, mean saturation under 0.45, few pixels brighter than the sky's lower half).
- cover:     trees take a believable share of the land in view: some woods, not empty (under 3 %) and not a wall
             (over 55 %, except views that look into a forest on purpose).
- variety:   tree pixels are not one flat colour: brightness spread inside the crowns (light and shade, several kinds).
- clumps:    trees come in groups with gaps (rally and open-world practice), not an even sprinkle: tree pixels per
             column of the picture vary a lot (coefficient of variation over 0.6).

  python3 tools/tree_eye.py shots/ notrees/
Needs numpy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image


def load(p):
    return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255.0


def band(x, lo, hi, soft):
    if lo <= x <= hi: return 100.0
    d = lo - x if x < lo else x - hi
    return max(0.0, 100.0 * (1 - d / soft))


def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def score(a, b):
    diff = np.abs(a - b).max(-1)
    mask = diff > 0.06                                  # where the trees changed the picture
    # ...but a tree's SHADOW on the land also changes it: same colour as without trees, only darker. Leave those out.
    ca = a / (a.sum(-1, keepdims=True) + 1e-4); cb = b / (b.sum(-1, keepdims=True) + 1e-4)
    # shade lit only by the blue sky is also a little bluer (light eye's shade_cool), never greener; foliage is greener
    shadow = (a.sum(-1) < b.sum(-1)) & (ca[..., 1] - cb[..., 1] < 0.012) & (ca[..., 2] >= cb[..., 2] - 0.01)
    mask &= ~shadow
    # the car's own shadow and small shimmer also differ; keep blobs of some size only (open by 1 px)
    m = mask.copy()
    m[1:-1, 1:-1] = mask[1:-1, 1:-1] & mask[:-2, 1:-1] & mask[2:, 1:-1] & mask[1:-1, :-2] & mask[1:-1, 2:]
    H, W = m.shape
    share = m.mean()
    out = {}
    if m.sum() < 50:
        return 0.0, {'cover': 0.0}, {'tree_share': float(share)}
    px = a[m]
    h, s, v = hsv(px)
    hue = float(np.median(h)); sat = float(s.mean())
    sky_v = float(np.percentile(hsv(b[: H // 3].reshape(-1, 3))[2], 50))
    bright = float((v > sky_v).mean())
    out['palette'] = float(np.mean([band(hue, 50, 150, 40), band(sat, 0.0, 0.45, 0.25), band(bright, 0, 0.05, 0.2)]))
    out['cover'] = band(share * 100, 3, 55, 25)
    lum = px @ np.array([0.2126, 0.7152, 0.0722])
    out['variety'] = band(float(lum.std() / (lum.mean() + 1e-6)), 0.25, 2.0, 0.2)
    col = m.mean(0)
    cv = float(col.std() / (col.mean() + 1e-6))
    out['clumps'] = band(cv, 0.6, 5.0, 0.5)
    info = {'tree_share': round(float(share), 3), 'hue': round(hue, 1), 'sat': round(sat, 3), 'brighter_than_sky': round(bright, 3),
            'column_cv': round(cv, 2)}
    return float(np.mean(list(out.values()))), {k: round(x, 1) for k, x in out.items()}, info


def main():
    shots, notrees = sys.argv[1], sys.argv[2]
    res = []
    for f in sorted(os.listdir(notrees)):
        if not f.endswith('.png') or f.count('.') > 1: continue
        if not os.path.exists(os.path.join(shots, f)): continue
        t, parts, info = score(load(os.path.join(shots, f)), load(os.path.join(notrees, f)))
        res.append(t)
        print(f[:-4], round(t, 1), json.dumps(parts), json.dumps(info))
    if res: print('tree eye mean', round(float(np.mean(res)), 1))


if __name__ == '__main__':
    main()
