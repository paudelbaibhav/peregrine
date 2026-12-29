"""The front rows as the photos show them: street.txt, written down by eye from the driver's seat, one line per house, laid over the houses of the survey.
S side v w kind+floors paint trim flags: S the metre along the lap where its middle is, v how far its front stands from the lap line, w how wide it is.
kinds: s shop below, h home, o1 blue glass between bands, o2 rows of windows, o3 glass in a painted frame, w hall under tin, f posts and slabs, p petrol station
flags: b balconies, v canopies of tiles, t a tin shade on the roof, r rods for the next floor, k bare sides, K sides in the second color, a a big board on the roof, M the painted wall of the chowk, x closed, n hung with building net, ! as wide as written, whatever the survey has there, D deep (18 m), p its sides painted like the front, seen so
g its gable to the road; x a b side: no house stands there; marks: G gate, L pylon, K phone tower, B big board, V wall, E clipped hedge, D dead tree, U transformer between two poles, S road sign, Z the new bridge's deck, O silos, A welcome, N place name; T S side v size: a tall tree, P a palm, C a conifer, F a b side v0 v1 size thin: a thick row of trees (thin: this share of it)"""
import json, os, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); STEP = 8
P = np.array(json.load(open(f'{HERE}/lap.json')))
W, GREY = [1.30, 1.28, 1.22], [.70, .69, .66]
PAINT = dict(W=W, C=GREY, CR=[1.36, 1.24, .94], Y=[1.36, 1.10, .50], O=[1.36, .58, .24], PE=[1.40, 1.00, .76], SA=[1.36, .68, .48], PK=[1.36, .82, .86], R=[1.14, .24, .20], DR=[.70, .24, .20], BR=[1.02, .50, .36], T=[.42, 1.10, .98], G=[.24, .74, .46], LG=[.68, 1.22, .94], B=[.26, .50, 1.06], LB=[.60, .98, 1.26], V=[1.04, .84, 1.12], GB=[.34, .37, .43], BL=[.16, .16, .18], OL=[.70, .82, .38])
def deep(p): l = .3 * p[0] + .59 * p[1] + .11 * p[2]; return [round(min(1.42, max(.04, (l + (v - l) * 1.7) * .92)), 3) for v in p]      # (strong colours under dust, as in the photos)
PAINT = {k: v if v in (W, GREY) or k in ('BL', 'GB', 'DR', 'Y', 'SA') else deep(v) for k, v in PAINT.items()}
WIDER = 2.5      # on the highway the rows stand so much farther out than they were read: the road there is 13 m a side, not the 10.5 it was read by (across.py)
KIND = dict(d=0, u=1, s=2, h=3, o=4, w=5, f=6, p=8)
def at(s, v):      # the spot v metres to the left (right: less than 0) of the lap at metre s, and the way the lap goes there
    n = len(P); f = (s / STEP) % n; i = int(f); a, b = P[i], P[(i + 1) % n]; t = f - i; d = P[(i + 2) % n] - P[(i - 1) % n]; A = math.atan2(d[1], d[0]); return a[0] + (b[0] - a[0]) * t - math.sin(A) * v, a[1] + (b[1] - a[1]) * t + math.cos(A) * v, A
def read():
    houses, empty, trees, marks = [], [], [], []
    for q in open(f'{HERE}/street.txt'):
        q = q.split()
        if not q or q[0] == '#': continue
        side = lambda c: 1 if c == 'L' else -1
        if q[0] == 'x': empty.append((float(q[1]), float(q[2]), side(q[3])))
        elif q[0] in 'TPC': trees.append((q[0], *at(float(q[1]), side(q[2]) * float(q[3]))[:2], float(q[4]) if len(q) > 4 else 1.))
        elif q[0] == 'F':
            r = np.random.default_rng(int(float(q[1]))); a, b = float(q[1]), float(q[2])
            big = float(q[6]) if len(q) > 6 else 1; tall = big > .85      # (a real wood by the road stands 15 to 20 m high: sal and broad trees; a small size is a thicket of young ones)
            for k in range(int((b - a) / (7.5 if tall else 5.5) * max(1, (float(q[5]) - float(q[4])) / (8.5 if tall else 7)) * (float(q[7]) if len(q) > 7 else 1))): t, u, w = r.random(3); trees.append(('S' if tall and r.random() < .45 else 'W' if tall else 'T', *at(a + (b - a) * t, side(q[3]) * (float(q[4]) + (float(q[5]) - float(q[4])) * u))[:2], (.80 + .50 * w if tall else .55 + .5 * w) * big))
        elif q[0] == 'E': trees += [('C', *at(s, side(q[3]) * float(q[4]))[:2], float(q[6])) for s in np.arange(float(q[1]), float(q[2]), float(q[5]))]      # a clipped hedge of conifers
        elif q[0] in 'VZ':      # a wall along the road (its height, its colour, the posts'), or the deck of the bridge that is being built (from, to): piece by piece
            a, b, sd = float(q[1]), float(q[2]), side(q[3]); n = max(1, round((b - a) / 6)); many = ['B', 'G', 'O', 'W', 'LB', 'CR']
            for k in range(n):
                s, e = a + (b - a) * k / n, a + (b - a) * (k + 1) / n; p0, p1 = at(s, sd * float(q[4])), at(e, sd * float(q[4])); marks.append([q[0], *(round(float(t), 3) for t in ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, math.atan2(p1[1] - p0[1], p1[0] - p0[0]))), sd, round(math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 2), float(q[5]), *([PAINT[many[k // 2 % 6] if q[6] == 'many' else q[6]], PAINT.get(q[7], 0)] if q[0] == 'V' else [])])
        elif q[0] in 'GLOKBDUS': marks.append([q[0], *(round(float(t), 3) for t in at(float(q[1]), side(q[2]) * float(q[3]))), side(q[2]), *(float(t) if t.replace('.', '').isdigit() else PAINT.get(t, t) for t in q[4:])])
        elif q[0] in 'ANH': marks.append([q[0], *(round(float(t), 3) for t in at(float(q[1]), 0)), *q[2:]])
        else:
            f = ''.join(q[7:]).replace('.', ''); k = q[4]; o = k[0] == 'o'
            houses.append(dict(s=float(q[0]), side=side(q[1]), v=float(q[2]) + (WIDER if 16150 < float(q[0]) < 28260 else 0), w=float(q[3]), kind=KIND[k[0]], floors=int(k[1]), paint=PAINT[q[5]], trim=PAINT.get(q[6]), f=f))
    return houses, empty, trees, marks
def looks(e):      # -> the two bytes of kit.js
    f = e['f']; l = (1 if 'b' in f else 2) if e['kind'] in (2, 3) else (3 if e['trim'] is None else 1) if e['kind'] == 4 else 0
    return l | 4 * ('t' in f) | 8 * ('r' in f) | 16 * ('x' in f) | 32 * ('k' in f) | 64 * ('K' in f) | 128 * ('a' in f), 1 | 2 * ('v' in f) | 4 * ('M' in f) | 8 * ('n' in f) | 16 * ('p' in f)
def lay(homes, paint, look, more, trim, free, locked, clear):
    """homes: x y a w d floors kind room front dens. free(x, y): metres from a spot to the paving and its footpath. locked: rows set by hand that stay as they are"""
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    H, empty, trees, marks = read(); n0 = len(homes); fa = np.stack([np.cos(homes[:, 2]), np.sin(homes[:, 2])], 1); front = homes[:, :2] + fa * homes[:, 4:5] / 2
    # every house near the lap by its place on it: s, v (left more than 0), and which side it stands on
    from scipy.spatial import cKDTree
    M = np.array([at(s, 0) for s in range(0, len(P) * STEP, 2)]); T = cKDTree(M[:, :2]); d, k = T.query(front); near = d < 45; S = k * 2.; dx, dy = front[:, 0] - M[k, 0], front[:, 1] - M[k, 1]; V = -np.sin(M[k, 2]) * dx + np.cos(M[k, 2]) * dy; faces = -(fa[:, 0] * -np.sin(M[k, 2]) + fa[:, 1] * np.cos(M[k, 2])) * np.sign(V) > .55
    rect = lambda x, y, a, w, dd, g=0.: Polygon([(x + math.cos(a) * i * (dd / 2 - g) - math.sin(a) * j * (w / 2 - g), y + math.sin(a) * i * (dd / 2 - g) + math.cos(a) * j * (w / 2 - g)) for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
    gone, used, new = np.zeros(n0, bool), set(np.where(locked)[0]), []; stats = dict(told=0, added=0, gone=0, held=0)
    R = {int(i): rect(*homes[i, [0, 1, 2, 3, 4]]) for i in np.where(d < 75)[0]}; ids = list(R); tree = STRtree([R[i] for i in ids])
    def put(i, e): homes[i, 5], homes[i, 6], homes[i, 8] = e['floors'], e['kind'], 1; paint[i] = e['paint']; look[i], more[i] = looks(e); trim[i] = e['trim'] or [0, 0, 0]
    rows, why = [], []
    for side in (1, -1):
        E = sorted([e for e in H if e['side'] == side], key=lambda e: e['s']); row = [int(i) for i in np.where(near & faces & (np.sign(V) == side) & (homes[:, 3] > 3))[0]]
        for e in E:
            line = [abs(V[i]) for i in row if abs(S[i] - e['s']) < 70 and abs(V[i]) < e['v'] + 10]; v0 = np.quantile(line, .3) if len(line) > 2 else e['v']; e['v1'] = max((max(v0, 17.) if side > 0 and e['v'] > 16 else v0) + max(0, e['v'] - (18 if side > 0 and e['v'] > 12 else 11 if side > 0 else 30)), 5)
            best = None
            for i in row:
                if i in used or gone[i]: continue
                if '!' in e['f']: break
                off = abs(S[i] - e['s'])
                if off > (homes[i, 3] + e['w']) / 2 * .8 + 2 or abs(abs(V[i]) - e['v1']) > 9: continue
                c = off + abs(abs(V[i]) - e['v1']) * .7 + abs(homes[i, 3] - e['w']) * .3
                if best is None or c < best[0]: best = (c, i)
            e['i'] = best[1] if best else None
            if best: used.add(best[1])
        rows.append((E, row))
    for E, row in rows:
        for e in E:
            if e['i'] is None: continue
            i = e['i']; put(i, e); stats['told'] += 1
            others = [q for q in E if q is not e and q['i'] is None and abs(q['s'] - S[i]) < (homes[i, 3] + q['w']) / 2 - 1]      # one outline of the survey, two houses in the photo: it shrinks to its own
            if others:
                x, y, A = at(e['s'], e['side'] * abs(V[i])); dep = homes[i, 4]; n = (-math.sin(A) * e['side'], math.cos(A) * e['side']); r = rect(x + n[0] * dep / 2, y + n[1] * dep / 2, math.atan2(-n[1], -n[0]), e['w'], dep)
                if clear(r) and min(free(x + math.cos(A) * e['w'] * u, y + math.sin(A) * e['w'] * u) for u in (-.5, 0, .5)) > .3 and not any(R[ids[q]].intersection(r).area > .6 for q in tree.query(r) if ids[q] != i and ids[q] in used): homes[i, :4] = [x + n[0] * dep / 2, y + n[1] * dep / 2, math.atan2(-n[1], -n[0]) % (2 * math.pi), e['w']]; R[i] = r; stats['parted'] = stats.get('parted', 0) + 1; continue
            if not .7 < homes[i, 3] / e["w"] < 1.35:
                w = e['w']; r = rect(homes[i, 0], homes[i, 1], homes[i, 2], w, homes[i, 4]); fx, fy = front[i]
                if all(free(fx - math.sin(homes[i, 2]) * w * u, fy + math.cos(homes[i, 2]) * w * u) > .3 for u in (-.5, 0, .5)): homes[i, 3] = w; R[i] = r
        for e in E:
            if e['i'] is not None: continue
            for push in (0, 1, 2, 3.5, 5, 7):
                v = e['v1'] + push; x, y, A = at(e['s'], e['side'] * v); n = (-math.sin(A) * e['side'], math.cos(A) * e['side'])
                if min(free(x + math.cos(A) * e['w'] * u, y + math.sin(A) * e['w'] * u) for u in (-.5, -.25, 0, .25, .5)) > (.4 if e['kind'] != 8 else 1.): break
            else: stats['held'] += 1; why.append((e['s'], e['side'], 'road')); continue
            dep = 1.4 * e['w'] if 'g' in e['f'] else 45. if e['kind'] == 6 and e['floors'] == 5 else 18. if 'D' in e['f'] else 30. if e['kind'] == 4 and 'K' in e['f'] and e['w'] > 18 else 11. if e['kind'] != 5 else 16.; w = e['w']; a = math.atan2(-n[1], -n[0])
            for _ in range(5):
                r = rect(x + n[0] * dep / 2, y + n[1] * dep / 2, a, w, dep, .15); hit = [ids[q] for q in tree.query(r)] if len(ids) else []; hard = [i for i in hit if not gone[i] and (i in used) and R[i].intersection(r).area > .6] + [1 for q in new if q[1].intersection(r).area > .6]
                if not hard and clear(r): break
                w *= .82; dep *= .92
            else: stats['held'] += 1; why.append((e['s'], e['side'], 'taken')); continue
            if w < 3.6: stats['held'] += 1; why.append((e['s'], e['side'], 'narrow')); continue
            for i in hit:
                if i not in used and not gone[i] and R[i].intersection(r).area > .22 * R[i].area: gone[i] = True; stats['gone'] += 1
                elif i not in used and not gone[i] and R[i].intersection(r).area > .6: gone[i] = True; stats['gone'] += 1
            new.append((dict(e, x=x + n[0] * dep / 2, y=y + n[1] * dep / 2, a=a, w=w, d=dep), r)); stats['added'] += 1
        # what the survey has where the photos show another house, or none
        for i in row:
            if i in used or gone[i]: continue
            if any(a < S[i] < b and s == np.sign(V[i]) for a, b, s in empty) or any(e['i'] is not None and R[e['i']].intersection(R[i]).area > .25 * R[i].area for e in E if abs(e['s'] - S[i]) < 40): gone[i] = True; stats['gone'] += 1
    add = np.array([[e['x'], e['y'], e['a'], e['w'], e['d'], e['floors'], e['kind'], 2.5, 1, 40] for e, _ in new]).reshape(-1, homes.shape[1]); homes = np.vstack([homes, add]); m = len(new); paint, trim = np.vstack([paint, np.zeros((m, 3))]), np.vstack([trim, np.zeros((m, 3))]); look, more = np.append(look, np.zeros(m, int)), np.append(more, np.zeros(m, int))
    for k, (e, _) in enumerate(new): put(n0 + k, e)
    keep = np.append(~gone, np.ones(m, bool)); print('the street off the photos', stats, 'held', why, 'trees', len(trees))
    return [q[keep] for q in (homes, paint, look, more, trim)], [[t, round(float(x), 1), round(float(y), 1), round(float(k), 2)] for t, x, y, k in trees], marks
