# Puts pictures together for the game.   python3 atlas.py leaves <sprays folder>   |   python3 atlas.py ship <sprays> <bark> <cards> <game's vegetation folder>
#   leaves: the 16 leaf pictures of sprays.py on one sheet, leaf colour spread into the empty space (small copies of the sheet, seen
#   from afar, mix a leaf's edge with what is beside it)       ship: every sheet as webp, where the game reads it
import sys, json, glob, os, numpy as np
from PIL import Image
def spread(rgb, a, n=9):                         # fill what is empty from what is near: averaged down, then back up where nothing was
    lv = [(rgb * a[..., None], a.copy())]
    while min(lv[-1][1].shape) > 1 and len(lv) < n + 2: c, w = lv[-1]; f = lambda z: (z[0::2, 0::2] + z[1::2, 0::2] + z[0::2, 1::2] + z[1::2, 1::2]) / 4; lv.append((f(c), f(w)))
    out = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
    for c, w in lv[-2::-1]: up = out.repeat(2, 0).repeat(2, 1); k = np.clip(w * 4, 0, 1)[..., None]; out = up * (1 - k) + k * c / np.maximum(w, 1e-6)[..., None]
    return out
def read(f):                                      # 16 bits a channel, as Blender wrote it, halved
    import subprocess
    try: import bpy
    except ImportError: bpy = None
    im = Image.open(f); return np.asarray(im.convert('RGBA')).astype(np.float32) / 255
def half(x): return (x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]) / 4
CARD_LIFT = .9
def lift(c, a, k=.75, n=3):                       # further off a sunny leaf and the dark gap under it share one point of the picture and turn into even green: so for boughs that difference is drawn stronger
    f = lambda z: (z[0::2, 0::2] + z[1::2, 0::2] + z[0::2, 1::2] + z[1::2, 1::2]) / 4
    m, w = c * a[..., None], a
    for _ in range(n): m, w = f(m), f(w)
    m = m / np.maximum(w, 1e-4)[..., None]; m = np.dstack([np.asarray(Image.fromarray(m[..., i].astype('f4')).resize(a.shape[::-1], Image.BILINEAR)) for i in range(3)]); L = c.mean(-1, keepdims=True); M = m.mean(-1, keepdims=True); return np.clip(c * np.clip(1 + k * (L - M) / np.maximum(L, .02), .35, 1.7), 0, 1)
def u8(x): return (np.clip(x, 0, 1) * 255 + .5).astype('u1')
if sys.argv[1] == 'leaves':
    S = sys.argv[2]; info = json.load(open(S + '/sprays.json')); L0 = [s for L in info['sprays'].values() for s in L]; N = round(read(f"{S}/tiles/{L0[0]['name']}_col.png").shape[0] / 2 / L0[0]['at'][2]); C, M = np.zeros((N, N, 4), 'f4'), np.zeros((N, N, 3), 'f4')
    for nm, L in info['sprays'].items():
        for s in L:
            c, n = read(f"{S}/tiles/{s['name']}_col.png"), read(f"{S}/tiles/{s['name']}_nrm.png"); a = half(c[..., 3]); w = np.maximum(a, 1e-6)[..., None]; col = half(c[..., :3] * c[..., 3:]) / w; nn = half(n[..., :3] * n[..., 3:]) / w
            x, y, t0 = (round(q * N) for q in s['at']); col = lift(col, a) if s.get('far') else col; col = spread(col, a); v = spread(nn, a) * 2 - 1; v /= np.linalg.norm(v, axis=-1, keepdims=True) + 1e-6; C[y:y + t0, x:x + t0] = np.dstack([col, a]); M[y:y + t0, x:x + t0] = v * .5 + .5; m = a > .5
            print(s['name'], s['view'], 'covers %.0f %%' % (100 * m.mean()), 'colour', (255 * col[m].mean(0)).round())
    Image.fromarray(u8(C), 'RGBA').save(S + '/leaves_col.png'); Image.fromarray(u8(M), 'RGB').save(S + '/leaves_nrm.png')
elif sys.argv[1] == 'cards':                      # the raw pictures of cards.mjs, their empty space filled from the tree beside it
    K = sys.argv[2]; c = np.fromfile(K + '/cards_col.raw', 'u1').reshape(2048, 2048, 4).astype('f4') / 255; n = np.fromfile(K + '/cards_nrm.raw', 'u1').reshape(2048, 2048, 4).astype('f4') / 255; a = c[..., 3]
    for r in range(8):
        for v in range(8):
            q = np.s_[r * 256:(r + 1) * 256, v * 256:(v + 1) * 256]; c[q + (np.s_[:3],)] = spread(lift(c[q][..., :3], a[q], CARD_LIFT, 3), a[q]); n[q + (np.s_[:3],)] = spread(n[q][..., :3], a[q])
    m = n[..., :3] * 2 - 1; m /= np.linalg.norm(m, axis=-1, keepdims=True) + 1e-6; Image.fromarray(u8(c), 'RGBA').save(K + '/cards_col.png'); Image.fromarray(u8(m * .5 + .5), 'RGB').save(K + '/cards_nrm.png')
else:
    S, B, K, OUT = sys.argv[2:6]
    for src, nm in ((S, 'leaves'), (B, 'bark_pine'), (B, 'bark_broad'), (B, 'bark_sal'), (K, 'cards')):
        for w in ('col', 'nrm'):
            f = f'{src}/{nm}_{w}.png'
            if not os.path.exists(f): print('no', f); continue
            im = Image.open(f)
            if w == 'col' and not nm.startswith('bark'): im.getchannel('A').convert('L').save(f'{OUT}/{nm}_cut.webp', quality=92, method=6); print(nm, 'cut', os.path.getsize(f'{OUT}/{nm}_cut.webp') // 1024, 'KB')      # (bcworker.js: why the cut-out is a file of its own)
            im = im.convert('RGB')
            im.save(f'{OUT}/{nm}_{w}.webp', quality=88 if w == 'col' else 90, alpha_quality=95, method=6, exact=True); print(nm, w, im.size, os.path.getsize(f'{OUT}/{nm}_{w}.webp') // 1024, 'KB')
