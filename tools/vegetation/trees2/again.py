# The work folder again without Blender, from the pictures the game holds (Dec 25): enough for grow.py and cards.mjs to grow one more tree with a leaf that is already on the sheet.
#   python3 again.py <work folder>      writes sp/leaves_col.png, sp/leaves_nrm.png, sp/sprays.json, bk/bark_*.png
# A spray's half size and foot: from its size in sprays.py (the picture is cut to the spray, 3 % round it)
import sys, os, json, numpy as np
from PIL import Image
W = sys.argv[1]; V = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'vegetation')
for d in ('sp', 'bk', 'grown', 'cards'): os.makedirs(f'{W}/{d}', exist_ok=True)
c = Image.open(V + '/leaves_col.webp').convert('RGB'); a = Image.open(V + '/leaves_cut.webp').convert('L'); c.putalpha(a); c.save(W + '/sp/leaves_col.png'); Image.open(V + '/leaves_nrm.webp').convert('RGB').save(W + '/sp/leaves_nrm.png')
for b in ('pine', 'broad'):
    for w in ('col', 'nrm'): Image.open(f'{V}/bark_{b}_{w}.webp').convert('RGB').save(f'{W}/bk/bark_{b}_{w}.png')
A = np.asarray(a) > 100; T = A.shape[0] // 4; out = {}; slot = 0
for nm, size, n in (('broad_a', .86, 4), ('broad_b', .80, 4), ('pine', .80, 4), ('bush_a', .44, 2), ('bush_b', .48, 2)):
    out[nm] = []
    for k in range(n):
        x, y = slot % 4 * T, slot // 4 * T; q = A[y:y + T, x:x + T]; ys, xs = np.nonzero(q); long = (ys.max() - ys.min() + 1) / T; low = q[int(T * .93):].any(0).nonzero()[0]
        out[nm].append(dict(tile=slot, view='side' if k == n - 1 else 'top', half=round(size * 1.08 / 2 / long, 4), base=[round(float(low.mean() / T), 4) if len(low) else .5, .015])); slot += 1
json.dump(dict(grid=4, sprays=out), open(W + '/sp/sprays.json', 'w'), indent=1); print(json.dumps(out))
