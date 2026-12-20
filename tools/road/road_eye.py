"""Road eye: scores the road surface (layer 5) in game snapshots. Open Blend Eye's study listed "no road checks"
(gap 6); this is the look side of it. The physics side (surface matches grip, barriers on the wall line, no gaps) is
in the physics bundle, test/road.mjs.

  NAME.png and NAME.road.png from tools/shoot.mjs (PASSES=road: the painted road white, everything else black)
  python3 tools/road/road_eye.py shots/

checks (each 0-100, the view's score is their average)
- tone:     the road is neither black nor glaring: road brightness (sRGB luminance) mean 0.18-0.55 is 100
- detail:   the near road has real texture (stones, joints, grain), not plastic: fine-detail energy like a photo's
- shimmer:  the far road is not noisier than the near road (sparkling lines and patterns at distance are the
            classic browser-game road fault: missing mipmaps or filtering). Far/near detail ratio 1.0 or less is 100.
- seams:    no dark gap or bright crack where the road meets its shoulders and the land: the pixels along the road
            mask's border are not much darker than the road next to them
- lines:    (asphalt views only) the yellow lines show: 0.4-8 % of the road pixels are line yellow
Needs numpy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image

ASPHALT_VIEWS = ('04_ridge', '06_the_drop', '07_valley', '12_rail')


def img(p): return np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
def band(x, lo, hi, soft):
    if lo <= x <= hi: return 100.0
    d = lo - x if x < lo else x - hi
    return float(max(0.0, 100.0 * (1 - d / soft)))
def lum(c): return c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
def hf(L):    # fine detail: difference from a 3x3 blur
    b = (np.roll(L, 1, 0) + np.roll(L, -1, 0) + np.roll(L, 1, 1) + np.roll(L, -1, 1) + L) / 5
    return np.abs(L - b)


def check(base):
    c = img(base + '.png'); m = img(base + '.road.png')[..., 1] > 0.5
    h, w = m.shape
    if m.sum() < 500: return {'score': None, 'note': 'no road in view'}
    L = lum(c)
    # erode the mask 2 px so edges don't count as detail
    core = m & np.roll(m, 2, 0) & np.roll(m, -2, 0) & np.roll(m, 2, 1) & np.roll(m, -2, 1)
    rows = np.where(core.any(1))[0]
    top, bot = rows.min(), rows.max()
    near = core.copy(); near[: top + (bot - top) * 2 // 3] = False
    far = core.copy(); far[top + (bot - top) // 3:] = False
    H = hf(L)
    res = {}
    res['tone'] = band(float(L[core].mean()), 0.18, 0.55, 0.15)
    dn = float(H[near].mean()) if near.sum() > 200 else 0.0
    res['detail'] = band(dn, 0.012, 0.08, 0.01)
    if far.sum() > 200 and dn > 0:
        res['shimmer'] = band(float(H[far].mean()) / dn, 0.0, 1.0, 0.8)
    # seams: border = mask pixels with a non-mask neighbour; compare with road 3 px inside
    border = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    gap = float((L[border] < 0.5 * L[core].mean()).mean()) if border.sum() else 0.0
    res['seams'] = band(gap, 0.0, 0.08, 0.2)
    if any(k in os.path.basename(base) for k in ASPHALT_VIEWS):
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        mx = c.max(-1); sat = (mx - c.min(-1)) / np.maximum(mx, 1e-6)
        yellow = (sat > 0.22) & (r >= g) & (g > b) & ((g - b) > (r - g) * 0.5)    # yellow to amber, clearly coloured
        res['lines'] = band(float((yellow & m).sum() / m.sum()) * 100, 0.4, 8.0, 0.4)
    res['score'] = round(float(np.mean([v for v in res.values()])), 1)
    res = {k: (round(v, 1) if isinstance(v, float) else v) for k, v in res.items()}
    return res


if __name__ == '__main__':
    d = sys.argv[1]
    out = {}
    for f in sorted(os.listdir(d)):
        if f.endswith('.road.png'):
            base = os.path.join(d, f[:-len('.road.png')])
            if os.path.exists(base + '.png'): out[os.path.basename(base)] = check(base)
    scores = [v['score'] for v in out.values() if v.get('score') is not None]
    for k, v in out.items(): print(k, json.dumps(v))
    if scores: print('mean', round(float(np.mean(scores)), 1))
