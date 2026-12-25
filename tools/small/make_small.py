#!/usr/bin/env python3
"""The smaller pictures and shapes that Low and Lite load instead of the full ones (scenery.js, smallfiles.js), Dec 23.

    python3 tools/small/make_small.py            (needs Pillow, numpy and fast-simplification; about a minute on four cores)

Every texture set is packed at 2048 (tools/texpack.py). Low and Lite never show more than 1024 or 512 of that, but had to download all of it, unpack
it and squeeze it anew at every start: about 330 MB and minutes of processor time on a slow laptop. This writes them ready made:
    small/1024/<same path>    Low        small/512/<same path>    Lite        small/far/    a lighter mesh of the Himalaya for both
and small/index.js, the list of what is there (smallfiles.js looks a file up in it, so a picture that has no small copy simply loads in full).
Run it again after any picture it lists has changed. Each channel is scaled on its own: the fourth one is roughness or shade here, not see-through.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'small')
# what Lite never paints with (the `skip` lists in terrain.js, roadmat.js, edgekitmat.js, housemat.js); the picture shelf starts with them (engine/library.js)
LITE_SKIPS = {'terrain/furrows', 'terrain/soil', 'road/gravel', 'road/asphalt_04', 'road/worn_asphalt', 'road/setts', 'road/slate', 'road/gravel_ground', 'edges/tex/mossy', 'houses/tex/rooms', 'edges/tex/retain'}
ALWAYS_SKIP = {'terrain/soil', 'edges/tex/retain'}        # packed, but nothing loads them

def scaled(im, w, h):
    bands = [b.resize((w, h), Image.LANCZOS if w * 4 > im.width else Image.BOX) for b in im.split()]
    return Image.merge(im.mode, bands)

def save(im, rel, size, q=82, aq=86):
    p = os.path.join(OUT, str(size), rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, alpha_quality=aq, method=6, exact=True); return os.path.getsize(p)

def picture(rel, size, w, h=None, q=82):
    im = Image.open(os.path.join(ROOT, rel)); im.load()
    if im.mode not in ('RGB', 'RGBA', 'L'): im = im.convert('RGBA')
    h = h or w
    if im.width <= w: return None
    im = scaled(im, w, h)
    if im.mode == 'L': im = im.convert('RGB')
    return save(im, rel, size, q)

def glb(rel, size, most, q=80):
    """the same model with its own pictures at `most` pixels, as WebP"""
    b = open(os.path.join(ROOT, rel), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n + 8; views = j['bufferViews']
    if not j.get('images'): return None
    own = {i['bufferView']: i for i in j['images']}; body = bytearray()
    for k, v in enumerate(views):
        d = b[o + v.get('byteOffset', 0):][:v['byteLength']]
        if k in own:
            im = Image.open(io.BytesIO(d)); im.load(); im = im.convert('RGBA' if 'A' in im.mode else 'RGB'); s = min(1, most / max(im.size)); im = scaled(im, max(1, round(im.width * s)), max(1, round(im.height * s)))
            f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6, exact=True); d = f.getvalue(); own[k]['mimeType'] = 'image/webp'
        while len(body) % 4: body.append(0)
        v['byteOffset'] = len(body); v['byteLength'] = len(d); body += d
    for t in j.get('textures', []):
        if 'source' in t: t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, []) + ['EXT_texture_webp']))
    while len(body) % 4: body.append(0)
    j['buffers'][0]['byteLength'] = len(body); s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4)
    p = os.path.join(OUT, str(size), rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(s) + 8 + len(body)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(body), 0x004E4942) + bytes(body)); return os.path.getsize(p)

def himalaya(keep=52000):
    """the range with an eighth of its triangles: thinned by how little each one changes the shape, then stored far to near again (it is drawn in that order)"""
    import fast_simplification
    info = json.load(open(os.path.join(ROOT, 'far/hima.json'))); raw = open(os.path.join(ROOT, 'far/hima.bin'), 'rb').read(); n, t = info['points'], info['triangles']
    pos = np.frombuffer(raw, np.float32, n * 3, 0).reshape(-1, 3); uv = np.frombuffer(raw, np.uint16, n * 2, n * 12).reshape(-1, 2); idx = np.frombuffer(raw, np.uint32, t * 3, n * 16).reshape(-1, 3)
    # a far mountain is seen as small as its distance makes it: thin the range as it is seen (every point drawn in to 1/distance^0.8 of its size), then put it back
    d = np.hypot(pos[:, 0], pos[:, 2]); k = (d ** -0.8)[:, None]; flat = np.c_[np.arctan2(pos[:, 0], -pos[:, 2]) * 100, pos[:, 1] / d * 260, np.log(d) * 24]
    p2, f2 = fast_simplification.simplify(flat.astype(np.float32), idx.astype(np.int64), target_count=keep)
    from scipy.spatial import cKDTree
    at = cKDTree(flat).query(p2)[1]                                   # each kept point takes the place and the picture's spot of the nearest true one
    tri = at[f2]; tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    # keep every triangle facing the way it did
    def up(P, T): a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; return np.cross(b - a, c - a)[:, 1]
    s0 = np.sign(np.median(up(pos, idx))); flip = np.sign(up(pos, tri)) == -s0; tri[flip] = tri[flip][:, ::-1]
    used, tri = np.unique(tri, return_inverse=True); tri = tri.reshape(-1, 3); p, u = pos[used], uv[used]
    order = np.argsort(-np.hypot(p[tri][:, :, 0].mean(1), p[tri][:, :, 2].mean(1))); tri = tri[order]
    os.makedirs(os.path.join(OUT, 'far'), exist_ok=True)
    with open(os.path.join(OUT, 'far/hima.bin'), 'wb') as f: f.write(p.astype('<f4').tobytes() + u.astype('<u2').tobytes() + tri.astype('<u4').tobytes())
    info.update(points=len(p), triangles=len(tri)); info['note'] += ' Thinned by tools/small/make_small.py.'; json.dump(info, open(os.path.join(OUT, 'far/hima.json'), 'w'))
    return len(tri)

def job(a): return (a[0], (glb if a[1] == 'glb' else picture)(*a[2:]) or 0)

def main():
    todo = []                                    # (size, what, arguments)
    for d in ('terrain', 'road', 'edges/tex', 'fill/tex', 'houses/tex'):
        for f in sorted(os.listdir(os.path.join(ROOT, d))):
            if not f.endswith(('_albedo.webp', '_normal.webp')): continue
            rel, base, q = f'{d}/{f}', f'{d}/{f}'.rsplit('_', 1)[0], 70 if f.endswith('_normal.webp') else 76
            if base in ALWAYS_SKIP: continue
            todo.append((1024, 'picture', rel, 1024, 1024, None, q))
            todo.append((512, 'picture', rel, 512, 512, None, q + 6))
    for size in (1024, 512):
        lite = size == 512
        for f in ('albedo', 'normal'): todo.append((size, 'picture', f'driver/{f}.webp', size, size, None, 80))
        for n in ('leaves', 'cards', 'bark_pine', 'bark_broad', 'bark_sal'):
            to = {'leaves': 512, 'cards': 1024}.get(n, 256) if lite else {'leaves': 1024, 'cards': 1024}.get(n, 512)
            for part in ('col', 'nrm', 'cut'):
                if os.path.exists(os.path.join(ROOT, f'vegetation/{n}_{part}.webp')): todo.append((size, 'picture', f'vegetation/{n}_{part}.webp', size, to, None, 86))
        a, b = ((1536, 460), (2048, 342)) if lite else ((2560, 768), (3072, 512))
        for part in ('color', 'shape'): todo += [(size, 'picture', f'far/hima_{part}.webp', size, *a, 86), (size, 'picture', f'far/hills_{part}.webp', size, *b, 86)]
        todo.append((size, 'picture', 'far/hima_sky.webp', size, *((768, 230) if lite else (1280, 384)), 86))
        todo += [(size, 'glb', f'vegetation/boulder_{k}.glb', size, 256 if lite else 512) for k in range(1, 7)] + [(size, 'glb', f'fill/plants/{p}.glb', size, 256 if lite else 512) for p in ('branches', 'fern', 'shrub')]
    only = sys.argv[1] if len(sys.argv) > 1 else ''      # (a folder: just its pictures, a few seconds: make_small.py vegetation)
    if only: todo = [t for t in todo if t[2].startswith(only + '/')]
    from multiprocessing import Pool
    total = {512: 0, 1024: 0}
    with Pool() as pool:
        for size, n in pool.imap_unordered(job, todo, 2): total[size] += n
    if not only: print('Himalaya:', himalaya(), 'triangles')
    have = sorted(os.path.relpath(os.path.join(d, f), OUT).replace(os.sep, '/') for d, _, L in os.walk(OUT) for f in L if f != 'index.js')
    with open(os.path.join(OUT, 'index.js'), 'w') as f: f.write('// what lies in this folder (written by tools/small/make_small.py; smallfiles.js reads it)\nexport const HAVE = new Set(' + json.dumps(have, separators=(',', ':')).replace('",', '",\n') + ');\n')
    print({k: f'{v / 1e6:.1f} MB' for k, v in total.items()}, len(have), 'files')

if __name__ == '__main__': main()
