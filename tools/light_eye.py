"""Light eye: scores the base light (layer 2) of a game snapshot. Two checks Open Blend Eye listed as ideas
but never built (its study gap 5), made for the game: they need the extra passes tools/shoot.mjs saves.

  NAME.png        the snapshot
  NAME.depth.png  distance to every pixel (PASSES=depth)
  NAME.nosun.png  the same view with the sun switched off (PASSES=nosun)

checks (each 0-100)
- haze_depth:  aerial perspective. Going further away, contrast falls and colour moves towards the sky
               (Open Blend Eye realism rule 5: distance haze in every outdoor view), and the furthest land
               (the Himalayas) still stands out from the sky instead of vanishing.
- sun_ratio:   key to fill, within 300 m. Where the sun reaches, (sun + sky) / sky light, read pixel by pixel from the
               two pictures, so it doesn't depend on how bright each surface is. A clear afternoon
               outdoors is about 3:1 to 7:1 (photographers' sun to open shade); flat light is under 2.
- shade_cool:  shadows lit only by blue sky are cooler than sunlit parts (warm/cool split).
- exposure:    mid-tones of the land where a photographer puts them, few blown or crushed pixels.

  python3 tools/light_eye.py shots/              (every NAME.png that has its passes)
Needs numpy and Pillow.
"""
import json
import os
import sys

import numpy as np
from PIL import Image


def ramp(v, lo, hi):
    return float(np.clip((v - lo) / (hi - lo), 0, 1)) * 100


def band(v, lo0, lo1, hi1, hi0):
    return ramp(v, lo0, lo1) if v < lo1 else (100 - ramp(v, hi1, hi0) if v > hi1 else 100.0)


def img(path):
    return np.asarray(Image.open(path).convert('RGB'), np.float32) / 255.0


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def depth(path):
    d = np.asarray(Image.open(path).convert('RGB'), np.float64)
    v = d[..., 0] * 65536 + d[..., 1] * 256 + d[..., 2]
    t = v / 16777215.0
    m = np.exp(t * np.log(1 + 80000.0)) - 1
    m[v >= 16777214] = np.inf          # white = sky
    return m


def lum(c):
    return c @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def check(base):
    im = img(base + '.png')
    D = depth(base + '.depth.png')
    sky = ~np.isfinite(D)
    land = ~sky
    L = lum(im)
    out, raw = {}, {}

    # exposure of the land (the sky is allowed to be bright)
    m = float(L[land].mean()) if land.any() else float(L.mean())
    blown = float((L > 0.985).mean()); crushed = float((L < 0.015).mean())
    out['exposure'] = 0.5 * band(m, 0.12, 0.25, 0.55, 0.75) + 0.5 * (100 - ramp(blown + crushed, 0.01, 0.08))
    raw['land_mean'] = round(m, 3); raw['clipped'] = round(blown + crushed, 4)

    # haze with depth: distance bins, contrast and distance-to-sky colour in each
    if sky.any():
        rows = np.where(sky.any(axis=1))[0]
        # the sky just above the land: the colour far land should fade towards
        hz = np.zeros_like(sky)
        for x in range(sky.shape[1]):
            ys = np.where(sky[:, x])[0]
            if len(ys):
                y0 = ys.max(); hz[max(0, y0 - 6):y0 + 1, x] = True
        skycol = im[hz & sky].mean(axis=0)
    else:
        skycol = None
    edges = [0, 60, 250, 1000, 4000, 20000, 1e9]
    bins = []
    for a, b in zip(edges, edges[1:]):
        sel = land & (D >= a) & (D < b)
        if sel.mean() < 0.004:
            continue
        lv = L[sel]
        contrast = float(lv.std() / max(lv.mean(), 1e-3))
        dist = float(np.linalg.norm(im[sel].mean(axis=0) - skycol)) if skycol is not None else None
        bins.append({'from_m': a, 'share': round(float(sel.mean()), 3), 'contrast': round(contrast, 3),
                     'to_sky': None if dist is None else round(dist, 3)})
    raw['haze_bins'] = bins
    if skycol is not None and len(bins) >= 2:
        pairs = list(zip(bins, bins[1:]))
        fall = np.mean([1.0 if b2['to_sky'] <= b1['to_sky'] + 0.01 else 0.0 for b1, b2 in pairs])
        far = bins[-1]['to_sky']
        # far land should be well on its way to the sky colour but still visible
        out['haze_depth'] = 0.6 * fall * 100 + 0.4 * band(far, 0.015, 0.04, 0.25, 0.4)
    elif skycol is None:
        out['haze_depth'] = None       # no sky in view: can't judge
    else:
        out['haze_depth'] = None

    # sun ratio and shadow colour, from the no-sun pass
    if os.path.exists(base + '.nosun.png'):
        ns = img(base + '.nosun.png')
        a, b = lum(to_linear(im)), lum(to_linear(ns))
        # near the camera only (under 300 m): further off, haze adds the same light to both pictures
        ok = land & (b > 0.004) & (D < 300)
        ratio = np.where(ok, a / np.maximum(b, 1e-4), 1.0)
        lit = ok & (ratio > 1.25)
        shade = ok & (ratio < 1.08)
        if lit.mean() > 0.01:
            k = float(np.median(ratio[lit]))
            out['sun_ratio'] = band(k, 1.8, 3.0, 7.0, 12.0)
            raw['sun_to_sky'] = round(k, 2)
        raw['lit_share'] = round(float(lit.mean()), 3); raw['shade_share'] = round(float(shade.mean()), 3)
        if lit.mean() > 0.01 and shade.mean() > 0.01:
            warm = im[..., 0] - im[..., 2]
            split = float(warm[lit].mean() - warm[shade].mean())
            out['shade_cool'] = ramp(split, 0.0, 0.08)
            raw['warm_split'] = round(split, 3)
    vals = [v for v in out.values() if v is not None]
    return round(sum(vals) / len(vals), 1), {k: (None if v is None else round(v, 1)) for k, v in out.items()}, raw


if __name__ == '__main__':
    folder = sys.argv[1]
    names = sorted(f[:-4] for f in os.listdir(folder) if f.endswith('.png') and f.count('.') == 1
                   and os.path.exists(os.path.join(folder, f[:-4] + '.depth.png')))
    scores = []
    for n in names:
        s, out, raw = check(os.path.join(folder, n))
        scores.append(s)
        print(n, s, json.dumps(out), json.dumps(raw))
    if scores:
        print('light eye mean', round(sum(scores) / len(scores), 1))
