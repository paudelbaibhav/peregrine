"""The people's pictures (drawn for the story by its maker): square, 288 px, about 12 KB each. The drawings were made for the first story, so three of them are changed a little here: Kaji and Hari get some grey,
Riya other clothes and no mark on her forehead.
    python tools/story/faces.py <folder with the drawings> [name ...]     writes story/faces/<name>.webp"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
src, names = sys.argv[1], sys.argv[2:]
FROM = {'kaji': 'mangal', 'kriti': 'binu', 'riya': 'aama', 'hari': 'kancha', 'bikram': 'bikram', 'phulmaya': 'phulmaya', 'nirmala': 'nirmala', 'tara': 'tara', 'prashant': 'prakash', 'pema': 'pema', 'samundra': 'dawa', 'oldman': 'kirti'}
os.makedirs('story/faces', exist_ok=True)
soft = lambda m, r: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
def hsv(a): x = a.max(2); n = a.min(2); return x, (x - n) / np.maximum(x, 1e-3)
# hair that goes grey: strands of the dark hair above the ears (rows y0 to y1 of the picture's height), more at the sides than on top
def grey(a, much, y1, seed):
    h, w, _ = a.shape; v, s = hsv(a); yy, xx = np.mgrid[0:h, 0:w] / h; hair = (v < .36) & (yy < y1); hair = soft(hair.astype(np.float32), 1.2) * (yy < y1 + .02); rng = np.random.default_rng(seed)
    n = np.asarray(Image.fromarray((rng.random((h // 9, w)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255; n = np.clip((n - .5) * 5 + .5, 0, 1)
    side = np.clip((np.abs(xx - .5) - .10) / .16, .12, 1) * np.clip((yy - .05) / .16, .25, 1); k = (hair * n * side * much)[..., None]; return a * (1 - k) + (np.array([.72, .72, .74]) * (.55 + 1.3 * v[..., None])) * k
def dye(a, mask, to):      # another colour for a piece of clothing: its light and shade stay
    l = a @ np.array([.3, .59, .11]); m = soft(mask.astype(np.float32), 1)[..., None]; mean = l[mask].mean(); return a * (1 - m) + np.clip(np.array(to) * (l / mean)[..., None], 0, 1) * m
def riya(a):
    h, w, _ = a.shape; yy, xx = np.mgrid[0:h, 0:w] / h; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dot = (r > g * 1.75) & (r > .5) & (yy > .24) & (yy < .34) & (abs(xx - .505) < .04); d = soft(dot.astype(np.float32), 2.2); d = np.clip(d * 3, 0, 1)[..., None]; skin = a[int(.335 * h), int(.505 * w)]; a = a * (1 - d) + skin * d
    teal = (b > r * 1.6) & (g > r * 1.35) & (yy > .745) & (abs(xx - .5) < .24); a = dye(a, teal, [.95, .80, .30]); v, s = hsv(a); jacket = (yy > .70) & (s < .2) & (v < .75) & (v > .12); return dye(a, jacket, [.78, .33, .36])
EDIT = {'kaji': lambda a: grey(a, .55, .40, 3), 'hari': lambda a: grey(a, .8, .36, 5), 'riya': riya}
for n in names or FROM:
    f = next((os.path.join(src, FROM[n] + e) for e in ('.png', '.webp', '.jpg', '.jpeg') if os.path.exists(os.path.join(src, FROM[n] + e))), None)
    if not f: print(n, 'is not there'); continue
    im = Image.open(f).convert('RGB'); w, h = im.size; s = min(w, h); x = (w - s) // 2; y = 0 if h > w else (h - s) // 2; im = im.crop((x, y, x + s, y + s))
    if n in EDIT: im = Image.fromarray((np.clip(EDIT[n](np.asarray(im, np.float32) / 255), 0, 1) * 255).astype(np.uint8))
    im.resize((288, 288), Image.LANCZOS).save(f'story/faces/{n}.webp', quality=84, method=6); print(n, os.path.getsize(f'story/faces/{n}.webp'))
