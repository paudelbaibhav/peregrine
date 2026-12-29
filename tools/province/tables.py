"""From the traced lines to the road's own measures: its middle, how far apart and how wide the two carriageways are, its height, the room up to the houses on each side.
Writes OUT/tables.pkl: name -> dict(c, t, r, g, w, h, room (2 x n), built (2 x n), bridge)."""
from common import *
from corridors import *

ROUND = np.array([-1041.8, 5321.0])      # the middle of the roundabout at Attariya, and how far from it the line of the ring runs
RING = 25.4
def fill(v, most):
    """short gaps are bridged; where it is missing for longer the road is one"""
    v = v.copy(); bad = np.isnan(v); i = 0; n = len(v)
    while i < n:
        if not bad[i]: i += 1; continue
        j = i
        while j < n and bad[j]: j += 1
        if ((j - i) * DS <= most or i > 0 and j < n and min(v[i - 1], v[j]) > 6 and (j - i) * DS <= 200) and i > 0 and j < n: v[i:j] = np.linspace(v[i - 1], v[j], j - i + 2)[1:-1]      # (wide apart on both sides of the gap: the map only lost the line, the photos show the road straight)
        elif (j - i) * DS <= most: v[i:j] = v[i - 1] if i else v[j]
        else: v[i:j] = 0
        i = j
    return v
def frame(c):
    t = np.gradient(c, axis=0); t /= np.hypot(*t.T)[:, None]; return t, np.column_stack([t[:, 1], -t[:, 0]])      # t: along, r: to the right

def facts_far(c):
    """how far along from where the road is one (street/road.json 'one'), m"""
    import facts; d = np.full(len(c), 1e9)
    for a_, b_, half, ramp in facts.J['one']:
        q = [np.array(facts.street.at(m, 0)[:2]) for m in (a_, b_)]; e = [np.hypot(*(c - z).T) for z in q]
        if max(z.min() for z in e) > 14: continue
        i, j = sorted(int(z.argmin()) for z in e); k = np.arange(len(c)); d = np.minimum(d, np.maximum(np.maximum(i - k, k - j), 0) * DS - ramp)
    return np.maximum(d, 0)

if __name__ == '__main__':
    tr = kept('traced'); _, B = read('bld'); B = shapely.make_valid(B); out = {}; tree = shapely.STRtree(B)
    for name, R in tr.items():
        p = R['p']; t, r = frame(smooth_line(p, 8)); gap = fill(R['gap'], 90.) if R['dual'] else np.zeros(len(p))
        if R['dual']:      # where the map runs both halves into one line and nothing says that the road does: straight on, as wide as before and after (street/road.json)
            import facts
            for a_, b_ in facts.J['straight']:
                ii = [int(np.hypot(*(p - np.array(facts.street.at(m, 0)[:2])).T).argmin()) for m in (a_, b_)]; i, j = sorted(ii)
                if np.hypot(*(p[i] - np.array(facts.street.at(b_ if ii[0] > ii[1] else a_, 0)[:2]))) > 20 or j - i < 5: continue
                f = np.linspace(0, 1, j - i + 1)[:, None]; L_ = (j - i) * DS; h0, h1 = 2 * f ** 3 - 3 * f ** 2 + 1, f ** 3 - 2 * f ** 2 + f; k0, k1 = -2 * f ** 3 + 3 * f ** 2, f ** 3 - f ** 2; t0, t1 = [(p[m + 8] - p[m - 8]) / np.hypot(*(p[m + 8] - p[m - 8])) for m in (i - 10, j + 10)]
                was = p[i:j + 1].copy(); p = p.copy(); p[i:j + 1] = h0 * p[i] + h1 * L_ * t0 + k0 * p[j] + k1 * L_ * t1; gap[i:j + 1] = np.linspace(gap[i], gap[j], j - i + 1); print('straight on', name, a_, b_, 'moved up to', np.hypot(*(p[i:j + 1] - was).T).max().round(1), 'm')
            t, r = frame(smooth_line(p, 8))
        c = smooth_line(p + r * gap[:, None] / 2, 14 if name != 'north' else 6); c = even(c); n = len(c); gap = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(gap)), smooth1(median_filter(gap, 9), 10, mode='nearest')); t, r = frame(c)
        def rooms(start):      # free ground from the middle out to the first house on each side
            o = np.full((2, n), 60.)
            for q in (0, 1):
                d = (r if q else -r); rays = shapely.linestrings(np.stack([c + d * start[:, None], c + d * 60], 1)); i, k = tree.query(rays, predicate='intersects'); np.minimum.at(o[q], i, shapely.distance(shapely.points(c[i]), shapely.intersection(rays[i], B[k])))
            return o
        if R['dual']: # the middle strip: 1.6 m in the town, wider where there is room; it closes where the carriageways run together (the bridge)
            w = np.clip(gap - np.interp(gap, [3, 6, 9, 12, 14, 18], [0, 1.0, 1.6, 2.2, 3.4, 6.0]), 3.9, 7.0 if name == 'main' else 10.5); w = smooth1(w, 6, mode='nearest'); g = np.maximum(gap / 2, w / 2)
        if name == 'main' and R['dual']:      # the photos: two lanes of 3.2 m and a cycle lane of 1.7 m on each side of the strip, wherever the houses leave a footpath beside them
            free = minimum_filter1d(np.percentile(np.stack([np.roll(rooms(g * .6).min(0), k) for k in range(-6, 7)]), 25, axis=0), 5); full = np.interp(gap, [5, 7.5], [0, 1]); strip = np.maximum(gap - w, 1.7); w2 = smooth1(np.clip(np.minimum(8.4, free - 1.9 - strip / 2), w, 8.4), 8, mode='nearest'); w = w + (w2 - w) * full; g = np.maximum(g, (strip / 2 + w / 2) * full + g * (1 - full)); print('main: a carriageway', w[full > .9].mean().round(1), 'm, narrowest', w[full > .9].min().round(1))
        if name == 'highway':      # measured from rows of photos (street/across.py): from the lamps in the strip to the kerb 14.6 to 16.9 m, so three lanes of 3.2 m, the edge and the lane for bicycles: 13 m a side. The map's own two lines lie nearer together than the road is
            y_ = c[:, 1]; full = np.interp(gap, [7, 10], [0, 1]) * np.interp(np.hypot(*(c - ROUND).T), [70, 150], [0, 1]) * np.interp(y_, [-6590, -6500], [0, 1]) * np.interp(facts_far(c), [0, 90], [0, 1]); w = w + (13.0 - w) * full; g = np.maximum(g, (1.8 + w / 2) * full + g * (1 - full)); print('highway: a carriageway', w[full > .9].mean().round(1), 'm on', round((full > .9).sum() * DS), 'm')
        if not R['dual']: w = np.full(n, 3.6 if name in ('east', 'mahendra west', 'mahendra east') else 3.3); g = w / 2
        if R['dual']:      # where the photos show one road with no strip: the two halves side by side, so wide (street/road.json)
            import facts
            for a_, b_, half, ramp in facts.J['one']:
                xy = [np.array(facts.street.at(m, 0)[:2]) for m in (a_, b_)]; dd = [np.hypot(*(c - q).T) for q in xy]
                if min(q.min() for q in dd) > 14: continue
                i, j = sorted(int(q.argmin()) for q in dd); i, j = (0, max(i, j)) if name == 'main' and b_ > 31700 else (i, j); k = np.arange(n); e = np.maximum(np.maximum(i - k, k - j), 0) * DS / ramp; f = np.clip(1 - e, 0, 1); f = f * f * (3 - 2 * f); w = w + (half - w) * f; g = g + (half / 2 - g) * f; print('one road', name, i, j, half)
        # the land's own height along it, smoothed, the road a little over the fields
        s = along(c); raw = ground(c); hilly = map_coordinates(G['hill'], [(c[:, 1] - G['y0']) / 16, (c[:, 0] - G['x0']) / 16], order=1); a, b = smooth1(raw, 90 / DS, mode='nearest'), smooth1(raw, 45 / DS, mode='nearest'); h = a * (1 - hilly) + b * hilly + .35
        room, built = np.full((2, n), 60.), np.zeros((2, n))
        for q in (0, 1):
            d = (r if q else -r); rays = shapely.linestrings(np.stack([c + d * (g[:, None] * .6), c + d * 60], 1)); i, k = tree.query(rays, predicate='intersects'); m = shapely.distance(shapely.points(c[i]), shapely.intersection(rays[i], B[k])); np.minimum.at(room[q], i, m)
            built[q] = smooth1((room[q] < 30).astype(float), 60 / DS, mode='nearest')
        out[name] = dict(c=c, t=t, r=r, g=g, w=w, h=h, s=s, room=room, built=built, title=R['title'], dual=R['dual'], hilly=hilly)
        off = np.hypot(*(smooth_line(p + shapely_r(p, gap, r) if 0 else p, 1) - p).T).max() if 0 else 0
        print(name, round(s[-1]), 'h', h.min().round(1), h.max().round(1), 'steepest', np.abs(np.gradient(h, s)).max().round(3), 'tightest', (1 / np.abs(np.gradient(np.unwrap(np.arctan2(t[:, 1], t[:, 0])), s)).max()).round(0))
        for k in range(0, n, 250): 0 and print('  %.1f km gap %.1f w %.1f room L %s R %s built %.2f %.2f' % (s[k] / 1e3, 2 * g[k:k + 250].mean(), w[k:k + 250].mean(), np.percentile(room[0, k:k + 250] - (g + w / 2)[k:k + 250], [2, 10, 25, 50]).round(1), np.percentile(room[1, k:k + 250] - (g + w / 2)[k:k + 250], [2, 10, 25, 50]).round(1), built[0, k:k + 250].mean(), built[1, k:k + 250].mean())) if name in ('highway', 'main') else None
    keep('tables', out)
