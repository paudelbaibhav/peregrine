"""The people's pictures (drawn for the story by its maker): square, 288 px, small. A new one drops in by its name.
    python tools/story/faces.py <folder with kirti.png, kancha.png, ...> [name ...]     writes story/faces/<name>.webp, about 12 KB each"""
import os, sys
from PIL import Image
src, names = sys.argv[1], sys.argv[2:]
who = ['kirti', 'kancha', 'phulmaya', 'aama', 'bikram', 'tara', 'prakash', 'nirmala', 'mangal', 'dawa', 'pema', 'binu']
os.makedirs('story/faces', exist_ok=True)
for n in names or who:
    f = next((os.path.join(src, n + e) for e in ('.png', '.webp', '.jpg', '.jpeg') if os.path.exists(os.path.join(src, n + e))), None)
    if not f: print(n, 'is not there'); continue
    im = Image.open(f).convert('RGB'); w, h = im.size; s = min(w, h); x = (w - s) // 2; y = 0 if h > w else (h - s) // 2
    im.crop((x, y, x + s, y + s)).resize((288, 288), Image.LANCZOS).save(f'story/faces/{n}.webp', quality=84, method=6)
    print(n, os.path.getsize(f'story/faces/{n}.webp'))
