# The barks (Dec 25): photo scans of real bark from Poly Haven (CC0), in place of the drawn ones, whose even cobbles read as paving up a stem.
#   sal: deep upright cracks with flaking ridges, warm grey brown       broad: fine shallow cracks, grey       pine: chir pine's red brown plates
# Colour, and facing (R, G) + height (B). The colour is pulled to TARGET so that a scan from elsewhere sits in this light; its own light and dark stay.
#   python3 barks.py <outdir> <folder for the raw scans, outside the repo> [size, 1024]
import sys, os, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(H, '..', '..')]
from polyhaven import fetch; from texpack import Source, to_lin, to_srgb, height_from_normal, normalise
OUT, RAW = sys.argv[1:3]; S = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
SETS = {'sal': ('bark_willow_02', (.170, .132, .102), .85, 1.15), 'broad': ('japanese_camphor_bark', (.150, .128, .104), .92, 1.35), 'pine': ('pine_bark', (.150, .098, .070), .75, 1.1)}      # (its scan; mean colour, linear; how far it is pulled there; contrast)
for nm, (ph, target, pull, con) in SETS.items():
    s = Source(ph, fetch(ph, RAW)); c = to_lin(s.map('diff', S)); n = s.map('nor_gl', S); m = c.reshape(-1, 3).mean(0); g = c.mean(-1, keepdims=True) / m.mean(); c = c * (1 - pull + pull * np.array(target) / m)
    b = c.mean(-1); lo = np.asarray(Image.fromarray(np.pad(b, S // 4, mode='wrap').astype('f4')).resize((24, 24), Image.BOX).resize((S * 3 // 2,) * 2, Image.BICUBIC))[S // 4:-(S // 4), S // 4:-(S // 4)]; c = c * (b.mean() / np.maximum(lo, 1e-3))[..., None] ** .5      # (its broad light and dark patches halved: they would repeat up the stem)
    c = c * np.clip(g, .05, 4) ** (con - 1); d = s.map('disp', S); d = height_from_normal(n) if d is None else normalise(d.mean(-1) if d.ndim == 3 else d)
    ao = s.map('ao', S); c = c * (1 if ao is None else np.clip(ao if ao.ndim == 3 else ao[..., None], .3, 1) ** .6)
    os.makedirs(OUT, exist_ok=True); Image.fromarray((to_srgb(c) * 255 + .5).astype('u1')).save(f'{OUT}/bark_{nm}_col.png'); Image.fromarray((np.dstack([n[..., 0], n[..., 1], d]) * 255 + .5).clip(0, 255).astype('u1')).save(f'{OUT}/bark_{nm}_nrm.png'); print(nm, 'mean', (to_srgb(c.reshape(-1, 3).mean(0)) * 255).round())
