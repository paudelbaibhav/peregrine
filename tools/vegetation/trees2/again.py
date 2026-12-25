# The work folder again without Blender, from the pictures the game holds (Dec 25): enough for grow.py and cards.mjs to grow one more tree with a leaf that is already on the sheet.
#   python3 again.py <work folder>      writes sp/leaves_col.png, sp/leaves_nrm.png, sp/sprays.json, bk/bark_*.png
import sys, os
from PIL import Image
W = sys.argv[1]; V = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'vegetation')
for d in ('sp', 'bk', 'grown', 'cards'): os.makedirs(f'{W}/{d}', exist_ok=True)
c = Image.open(V + '/leaves_col.webp').convert('RGB'); a = Image.open(V + '/leaves_cut.webp').convert('L'); c.putalpha(a); c.save(W + '/sp/leaves_col.png'); Image.open(V + '/leaves_nrm.webp').convert('RGB').save(W + '/sp/leaves_nrm.png')
for b in ('pine', 'broad', 'sal'):
    for w in ('col', 'nrm'): Image.open(f'{V}/bark_{b}_{w}.webp').convert('RGB').save(f'{W}/bk/bark_{b}_{w}.png')
import shutil; shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprays.json'), W + '/sp/sprays.json')      # (where each picture lies on the sheet and its size: written by sprays.py, kept here by make.sh)
