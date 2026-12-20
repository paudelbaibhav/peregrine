"""Ground eye: scores the ground surfaces (layer 3) in game snapshots. Open Blend Eye's study listed "no tiling-repetition
check" as a gap (gap 4, the most common terrain giveaway); this is that check, plus three more for terrain.

  NAME.png, NAME.depth.png and NAME.ground.png from tools/shoot.mjs (PASSES=depth,ground)

checks (each 0-100)
- repeat:   (only on 10_ground_from_above, straight down) the ground's pattern must not come back on a grid.
            Autocorrelation of the fine detail: its strongest peak away from the centre, 0.15 or less is 100.
- detail:   ground within 60 m has visible fine texture (not plastic): high-frequency energy like a photo's.
- variety:  big areas are not one flat colour: brightness varies across the land 100 m - 2 km away
            (Forza-style "global tint" so no two hills look the same).
- palette:  the land's colour sits where a Kathmandu valley afternoon in late November does: dry olive greens,
            brown soil, grey rock; never bright green, never blue or purple (hue 25-95 degrees, low to middle saturation).

  python3 tools/ground_eye.py shots/
  python3 tools/ground_eye.py --textures terrain/     the baked ground textures themselves (cells check)

- cells:    (textures) a ground that should be natural (rock, grass) must not be cut up by closed outlines: cracks
            that join into cells read as drawn tiles (the Dec 20 review of the old Voronoi rock). Dark thin lines are
            found (black top-hat), short specks dropped, gaps along a crack bridged, then the closed cells counted
            per texture tile: 0-1 is 100, 6 or more is 0. Gravel, soil and city ground are made of stones, clods and
            setts, so they are listed but not scored.
Needs numpy, Pillow, OpenCV.
"""
import json, os, sys
import numpy as np
import cv2
sys.path.insert(0, os.path.dirname(__file__))
from light_eye import img, depth, ramp, band  # same picture reading as the light eye


def lum(c): return c @ np.array([0.2126, 0.7152, 0.0722])


def check(base):
    c = img(base + '.png'); d = depth(base + '.depth.png')
    L = lum(c); h, w = L.shape
    land = np.isfinite(d) & (d < 30000)
    if os.path.exists(base + '.ground.png'):          # the land alone (not road, walls, car, river), from PASSES=ground
        land &= img(base + '.ground.png')[..., 1] > 0.5
    out, raw = {}, {}
    hf = np.abs(L - cv2.GaussianBlur(L.astype(np.float32), (0, 0), 1.2))
    near = land & (d < 60)
    if near.mean() > 0.03:
        t = float(hf[near].mean()); raw['near_hf'] = round(t, 4); out['detail'] = ramp(t, 0.004, 0.014)
    mid = land & (d > 100) & (d < 2000)
    if mid.mean() > 0.05:
        big = cv2.GaussianBlur(L.astype(np.float32), (0, 0), 6)
        cv_ = float(big[mid].std() / max(big[mid].mean(), 1e-6)); raw['mid_cv'] = round(cv_, 3)
        out['variety'] = ramp(cv_, 0.04, 0.15)
    if land.mean() > 0.05:
        hsv = cv2.cvtColor((np.clip(c, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
        hue = float(np.median(hsv[..., 0][land & (d < 1500)])) * 2; sat = float(np.median(hsv[..., 1][land & (d < 1500)])) / 255
        raw['hue'] = round(hue, 1); raw['sat'] = round(sat, 3)
        out['palette'] = min(band(hue, 15, 25, 95, 120), band(sat, 0.05, 0.12, 0.5, 0.7))
    if os.path.basename(base).startswith('10_ground_from_above'):
        g = np.where(land, L, L[land].mean())[h // 6:5 * h // 6, w // 6:5 * w // 6].astype(np.float32)
        g = g - cv2.GaussianBlur(g, (0, 0), 8); g = (g - g.mean()) / max(g.std(), 1e-6)
        F = np.fft.fft2(g); ac = np.real(np.fft.ifft2(F * np.conj(F))) / g.size; ac = np.fft.fftshift(ac)
        cy, cx = np.array(ac.shape) // 2; yy, xx = np.ogrid[:ac.shape[0], :ac.shape[1]]
        far = (yy - cy) ** 2 + (xx - cx) ** 2 > 12 ** 2
        peak = float(ac[far].max()); raw['repeat_peak'] = round(peak, 3)
        out['repeat'] = 100 - ramp(peak, 0.15, 0.5)
    return out, raw


def cells(path):
    """closed cells per tile in a ground texture (albedo PNG), and the share of it that is crack lines"""
    from PIL import Image
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    L = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    n = L.shape[0]; k = max(5, n // 110) | 1
    T = np.tile(L, (2, 2))                                   # the texture tiles: look across its edges too
    hat = cv2.morphologyEx(T, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    line = (hat > max(0.02, hat.mean() + 2.5 * hat.std())).astype(np.uint8)
    num, lab, st, _ = cv2.connectedComponentsWithStats(line, connectivity=8)
    keep = np.zeros(num, np.uint8); keep[1:] = st[1:, 4] > n * 0.03; line = keep[lab]
    line = cv2.dilate(line, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3 * k, 3 * k)))
    num, lab, st, _ = cv2.connectedComponentsWithStats((1 - line).astype(np.uint8), connectivity=4)
    c = sum(1 for i in range(1, num) if st[i, 0] > 0 and st[i, 1] > 0 and st[i, 0] + st[i, 2] < 2 * n
            and st[i, 1] + st[i, 3] < 2 * n and 0.002 * n * n < st[i, 4] < 0.3 * n * n)
    return c / 4, float(line.mean())


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == '--textures':
    folder = sys.argv[2] if len(sys.argv) > 2 else 'terrain'
    tot = []
    for g in ['grass', 'soil', 'rock', 'gravel', 'city']:
        f = os.path.join(folder, g + '_albedo.png')
        if not os.path.exists(f): continue
        c, cover = cells(f)
        scored = g in ('rock', 'grass')
        s = 100 - ramp(c, 1, 6)
        if scored: tot.append(s)
        print(g, round(s) if scored else '(not scored)', {'cells_per_tile': c, 'line_cover': round(cover, 3)})
    print('texture cells mean', round(sum(tot) / max(len(tot), 1), 1))
    sys.exit(0)

if __name__ == '__main__':
    folder = sys.argv[1] if len(sys.argv) > 1 else 'shots'
    tot = []
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.png') or f.count('.') > 1 or not os.path.exists(os.path.join(folder, f[:-4] + '.depth.png')): continue
        o, r = check(os.path.join(folder, f[:-4]))
        if not o: continue
        s = round(sum(o.values()) / len(o), 1); tot.append(s)
        print(f[:-4], s, json.dumps({k: round(v) for k, v in o.items()}), r)
    print('ground eye mean', round(sum(tot) / max(len(tot), 1), 1))
