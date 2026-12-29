"""Lays photos taken while driving beside pictures of the game from the same spots. Its output holds photos: only to look at, never into the repository.
  PHOTOS=folder of <id>.jpg with photos.csv (id, sequence, captured_at, lon, lat, compass_angle)   INDEX=index.json   PICS=folder of the game's pictures: <run>-<name>.webp
  python3 beside.py index                        photos.csv -> INDEX: where each photo stands on the lap; across.py reads it too
  python3 beside.py job id [run=high]            views.json -> a job for the strong PC (printed; goes into ../pc/jobs.json)
  python3 beside.py pairs out.jpg from to [n]    whole pictures, photo left, game right, n of the places between the metres from and to
  python3 beside.py fronts out.jpg from to       every house of street.txt between from and to cut out of both; yellow marks: where its front should begin and end
views.json: the camera at each photo's place, [name, x, y, z, x, y, z looked at, angle of view] for a lens of .87 picture widths."""
import csv, glob, json, math, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/..']; E = os.environ; PICS = E.get('PICS', ''); RUN = E.get('RUN', 'high'); near = lambda a, b: 30 * abs(math.sin((a - b) / 2))

def photos(): return {os.path.basename(p)[:-4]: p for p in glob.glob(E['PHOTOS'] + '/**/*.jpg', recursive=True)}
def index():
    import common; L = np.array([p[:2] for p in json.load(open(HERE + '/lap.json'))], float); g = np.roll(L, -1, 0) - np.roll(L, 1, 0); way = np.arctan2(g[:, 1], g[:, 0]); F = photos(); O = []
    for r in csv.DictReader(open(glob.glob(E['PHOTOS'] + '/**/photos.csv', recursive=True)[0], encoding='utf-8-sig')):
        if r['id'] not in F: continue
        x, y = common.to_local(np.array([[float(r['lon']), float(r['lat'])]]))[0]; a = math.radians(90 - float(r['compass_angle'])); d = np.hypot(L[:, 0] - x, L[:, 1] - y); d[np.cos(a - way) < .5] = 1e9; i = int(d.argmin()); ok = d[i] < 40
        O.append(dict(id=r['id'], seq=r['sequence'], t=int(r['captured_at']), x=round(float(x), 1), y=round(float(y), 1), a=round(a, 3), s=i * 8 if ok else None, d=round(float(d[i]), 1) if ok else None))
    json.dump(O, open(E['INDEX'], 'w')); print(len(O), 'photos,', sum(o['s'] is not None for o in O), 'on the lap')
def views(a, b): return [v for v in json.load(open(HERE + '/views.json')) if a <= int(v[0][1:]) <= b and os.path.exists(f'{PICS}/{RUN}-{v[0]}.webp')]
def photo(O, v): t = math.atan2(v[5] - v[2], v[4] - v[1]); return min(O, key=lambda o: math.hypot(o['x'] - v[1], o['y'] - v[2]) + near(o['a'], t))
def ray(v, p, W, H):
    e, f = np.array(v[1:4]), np.array(v[4:7]) - np.array(v[1:4]); f /= np.linalg.norm(f); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); d = np.array([p[0], p[1], p[2]]) - [e[0], e[1], 0]; d[2] = p[2] - e[2]; z = d @ f; k = H / 2 / math.tan(math.radians(v[7] / 2))
    return None if z < 3 else (W / 2 + k * (d @ r) / z, H / 2 - k * (d @ np.cross(r, f)) / z, z)

def pairs(out, a, b, n=12):
    from PIL import Image, ImageDraw; O = json.load(open(E['INDEX'])); F = photos(); V = views(a, b); V = V[::max(1, -(-len(V) // n))]; I = []
    for v in V:
        t = Image.new('RGB', (904, 253)); [t.paste(Image.open(p).convert('RGB').resize((450, 337)).crop((0, 84, 450, 337)), (j * 452, 0)) for j, p in enumerate((F[photo(O, v)['id']], f'{PICS}/{RUN}-{v[0]}.webp'))]; ImageDraw.Draw(t).text((4, 4), v[0], fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0)); I.append(t)
    S = Image.new('RGB', (1816, 258 * -(-len(I) // 2))); [S.paste(i, (k % 2 * 911, k // 2 * 258)) for k, i in enumerate(I)]; S.save(out, quality=84); print([v[0] for v in V])
def fronts(out, a, b):
    from PIL import Image, ImageDraw; import street; O = json.load(open(E['INDEX'])); F = photos(); W, H, C = 300, 190, []; V = views(a - 60, b)
    for h in sorted((h for h in street.read()[0] if h['side'] > 0 and a <= h['s'] <= b), key=lambda h: h['s']):
        best = None
        for v in V:
            if not 12 < h['s'] - int(v[0][1:]) < 46: continue
            q = [ray(v, (*street.at(h['s'] + t * h['w'] / 2, h['v'])[:2], 0), 1600, 1200) for t in (-1, 1)]
            if None in q: continue
            x0, x1 = sorted(p[0] for p in q); c = (min(x1, 1600) - max(x0, 0)) / (x1 - x0 + 1) * min(1, (x1 - x0) / 160)
            if best is None or c > best[0]: best = (c, v, q, x0, x1)
        if not best or best[0] < .25: print('no view of', h['s']); continue
        _, v, q, x0, x1 = best; k = 600 / math.tan(math.radians(v[7] / 2)) * 2 / (q[0][2] + q[1][2]); yb = min(1200, max(p[1] for p in q) + 10); yt = max(0, min(p[1] for p in q) - k * (h['floors'] * 3.2 + 2.5) if h['kind'] != 5 else yb - k * 7); X0, X1 = max(0, x0 - k * 6), min(1600, x1 + k * 4)
        if (X1 - X0) / (yb - yt) < W / H: X0 = max(0, X0 - ((yb - yt) * W / H - X1 + X0) / 2); X1 = min(1600, X0 + (yb - yt) * W / H)
        else: yt = max(0, yb - (X1 - X0) * H / W)
        t = Image.new('RGB', (608, 208))
        for j, p in enumerate((F[photo(O, v)['id']], f'{PICS}/{RUN}-{v[0]}.webp')):
            i = Image.open(p).convert('RGB').resize((1600, 1200)).crop((int(X0), int(yt), int(X1), int(yb))).resize((W, H)); d = ImageDraw.Draw(i); [d.line(((x - X0) / (X1 - X0) * W, H - 8, (x - X0) / (X1 - X0) * W, H), fill=(255, 255, 0), width=3) for x in (x0, x1)]; t.paste(i, (j * 302, 18))
        ImageDraw.Draw(t).text((4, 3), f"{h['s']} w{h['w']} floors {h['floors']} [{v[0]}]", fill=(255, 255, 0)); C.append(t)
    S = Image.new('RGB', (1824, 208 * -(-len(C) // 3))); [S.paste(i, (k % 3 * 608, k // 3 * 208)) for k, i in enumerate(C)]; S.save(out, quality=88); print(len(C), 'houses')

if __name__ == '__main__':
    A = sys.argv[1:]
    if A[:1] == ['index']: index()
    elif A[:1] == ['job']: r = A[2] if len(A) > 2 else 'high'; print(json.dumps({'jobs': [{'id': A[1], 'runs': [{'name': r, 'query': 'q=' + r, 'views': [{'name': v[0], 'cam': v[1:]} for v in json.load(open(HERE + '/views.json'))]}]}]}))
    elif A[:1] == ['pairs']: pairs(A[1], float(A[2]), float(A[3]), *map(int, A[4:5]))
    elif A[:1] == ['fronts']: fronts(A[1], float(A[2]), float(A[3]))
    else: print(__doc__)
