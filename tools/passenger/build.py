"""python tools/passenger/build.py [names] : story/people/<name>.bin (shape) and <name>.webp (colour left, the way its points face right). Needs numpy, scipy, scikit-image, Pillow and bpy (Blender as a Python module)."""
import os, sys, time; import numpy as np; from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(__file__)); import body as B; from people import PEOPLE, SKIN
F = np.float32; LO, HI = np.array([-.52, -.34, .22], F), np.array([.62, .34, 1.36], F); ORDER = {'phones': .0012, 'beads': .001, 'garland': .001, 'tie': .0008, 'belt': .0007, 'over': .0006, 'hat': .0008, 'hair': .0005, 'bag': .0002}
def lin(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], F) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def field(P, o): f = B.Fig(P); B.head(f, o); B.hair(f, o); a = B.limbs(f, o); B.wear(f, o, *a); return f.part
def sample(P, o, n=200000):
    L = [field(P[i:i + n], o) for i in range(0, len(P), n)]; return {k: np.concatenate([q[k] for q in L]) for k in L[0]}
def least(P, o): return np.min(np.stack(list(sample(P, o).values())), 0)
def mesh(o, step):
    A = [np.arange(LO[k], HI[k], step, F) for k in range(3)]; D = np.empty([len(a) for a in A], F)
    for i in range(0, len(A[0]), 24): G = np.stack(np.meshgrid(A[0][i:i + 24], A[1], A[2], indexing='ij'), -1); D[i:i + 24] = np.min(np.stack(list(field(G, o).values())), 0)
    V, T, _, _ = marching_cubes(D, 0, spacing=(step,) * 3); return V.astype(F) + LO, T[:, ::-1]
def steep(P, o, e=.0011): return np.stack([least(P + np.eye(3, dtype=F)[k] * e, o) - least(P - np.eye(3, dtype=F)[k] * e, o) for k in range(3)], -1)      # which way the surface faces
def onto(P, o, N): # from the light mesh onto the real surface
    for _ in range(3): d = least(P, o); g = steep(P, o); g /= np.maximum(1e-6, np.linalg.norm(g, axis=1, keepdims=True)); P = P - g * np.clip(d, -.008, .008)[:, None] * .9
    return P.astype(F)
def look(V, N, o):      # the colour of every point, with the shade in it
    part = sample(V, o); names = list(part); M = np.stack([part[k] for k in names]); who = np.argmin(M - np.array([ORDER.get(k, 0) for k in names], F)[:, None], 0); C = np.zeros((len(V), 3), F); x, y, z = B.SKULL; X, Y, Z = np.where((V[:, 2] > B.NECK[2] - .01)[:, None], B.small(V), V).T; aY = np.abs(Y); is_ = lambda k: who == names.index(k) if k in names else np.zeros(len(V), bool)
    weave = 1 + .06 * np.sin(X * 2600 + Z * 900) * np.sin(Y * 2600) + .05 * B.noise(V, 420, 61) + .06 * B.noise(V, 30, 62)
    for k, key in (('legs', 'legsc'), ('top', 'topc'), ('over', 'overc'), ('hat', 'hatc'), ('hair', 'hairc'), ('shoes', 'shoes'), ('bag', 'bagc'), ('phones', 'phones'), ('tie', 'tie')):
        if k in names and o.get(key): m = is_(k); C[m] = lin(o[key]) * weave[m, None]
    C[is_('belt')] = lin('#2b2c2e')
    if o.get('moustache'): m = is_('hair') & (X > x + .06) & (Z < z); C[m] = lin(o['moustache'])
    m = is_('hair'); C[m] *= (1 + .25 * np.sin(Y[m] * 900 + 5 * np.sin(Z[m] * 40)) + .12 * np.sin(Y[m] * 2300 + X[m] * 700))[:, None]
    if 'hat' in names and o.get('hat2'):
        m = is_('hat'); a = np.arctan2(Y, X - x)
        if o['hat'] == 'topi': u, w = (a * 5.1) % 1 - .5, (Z * 44) % 1 - .5; q = (np.abs(u) + np.abs(w) < .36) & (np.abs(u) + np.abs(w) > .13)
        else: q = ((X * 38) % 1 - .5) ** 2 + ((Y * 38) % 1 - .5) ** 2 + ((Z * 38) % 1 - .5) ** 2 < .075
        C[m & q] = lin(o['hat2'])
    if o.get('over2'):
        m = is_('over'); h = Z + .3 * aY - .5 * X
        if o['over'] == 'shawl': q = (np.abs((h * 19) % 1 - .5) < .10) | (np.abs((h * 19) % 1 - .5) > .46) | (np.abs((Y * 17) % 1 - .5) < .07)
        else: t = (Y - .055) * .78 - (Z - .86) * .62; q = (np.abs(np.abs(t) - .066) < .008) | ((((t * 45) % 1 - .5) ** 2 + (((Y * .62 + Z * .78) * 45) % 1 - .5) ** 2) < .02)
        C[m & q] = lin(o['over2']) * weave[m & q, None]
    if 'beads' in names: m = is_('beads'); q = (np.arctan2(Y, X - B.NECK[0] - .02) * 17 / np.pi).round() % 3 == 0; C[m] = lin(o['beads'][0]); C[m & q] = lin(o['beads'][1])
    if 'garland' in names: m = is_('garland'); t = np.clip(.5 + .8 * B.noise(V, 230, 63), 0, 1)[:, None]; C[m] = (lin(o['garland'][0]) * t + lin(o['garland'][1]) * (1 - t))[m]
    s = lin(SKIN[o['skin']]); m = is_('skin'); C[m] = s * (1 + .05 * B.noise(V, 260, 64) + .05 * B.noise(V, 45, 65))[m, None]; h = m & (Z > z - .10) & (X > x)
    if h.any():
        red = .8 * np.exp(-(((X - x - .10) / .03) ** 2 + (Y / .018) ** 2 + ((Z - z + .015) / .02) ** 2)) + .6 * np.exp(-((aY - .045) ** 2 / .018 ** 2 + (Z - z + .018) ** 2 / .018 ** 2)); C[h] = (C * (1 + red[:, None] * np.array([.08, -.10, -.12])))[h]; f = lambda a: np.clip(a, 0, 1)[:, None]
        old = .55 if o.get('old') else 1; lips = f(1.35 - 1.35 * ((Y / .0230) ** 2 + ((Z - z + .049 - 8 * Y ** 2) / .0102) ** 2) ** 2) * (h & (X > x + .076))[:, None]; C += (s * np.array([.82, .50, .47]) - C) * lips * .85 * old
        line = f(1 - np.abs(Z - z + .049 - 9 * Y ** 2) / .0011) * (h & (aY < .0215) & (X > x + .07))[:, None]; C += (s * .16 - C) * line * .8
        e = o.get('wide', 1) * .0315; u, w = (aY - e) / .0140, (Z - z - .0068 - .0009 * (aY - e) / .014) / .0050; edge = np.sqrt(np.maximum(0, 1 - np.minimum(1, np.abs(u)) ** 2.2)); eye = h & (np.abs(u) < 1) & (w < edge * .92) & (w > -edge * .75); ri = np.hypot(aY - e + .0004, Z - z - .0072); C[eye] = np.array([.46, .42, .38]); C[eye & (ri < .0057)] = np.array([.050, .026, .014]); C[eye & (ri < .0026)] = .006; C[eye & (np.hypot(aY - e - .0014, Z - z - .0092) < .0009)] = .75; C[eye & (w > edge * .55)] *= .55
        lid = f(1.6 - np.abs(w - edge * .98) / .16) * (h & (np.abs(u) < 1.10) & (w > -.1))[:, None]; C += (s * .10 - C) * lid; low = f(1 - np.abs(w + edge * .82) / .14) * (h & (np.abs(u) < 1))[:, None]; C += (s * .35 - C) * low * .6; shade = f(1 - np.hypot(u / 1.9, (Z - z - .012) / .014)) * h[:, None]; C *= 1 - .30 * shade
        th = np.where(aY < .036, .0036, .0036 - (aY - .036) * .16) * (.78 if o.get('bust') else 1.1); b = f(1.5 - np.abs(Z - z - .0290 + .05 * (aY - .012) + 9 * np.maximum(0, aY - .034) ** 2) / th) * (h & (aY > .011) & (aY < .051))[:, None] * (.82 + .18 * np.sin(aY * 3600 + Z * 1500))[:, None]; hc = lin(o['hairc']); C += (np.minimum(hc, .16) * .9 - C) * b * .85
        if o.get('bindi'): C[h & (((Y / .0042) ** 2 + ((Z - z - .040) / .0042) ** 2) < 1)] = lin(o['bindi'])
        if not o.get('bust') and not o.get('old'): t = f((z - .026 - Z) / .012) * f((.062 - aY) / .01) * h[:, None] * (1 - lips); C *= 1 - .16 * t
        if o.get('old'): wr = np.sin(Z * 900 + 2.5 * np.sin(Y * 60)) * np.exp(-((Z - z - .058) / .014) ** 2) + np.sin((aY + Z * .5) * 1500) * np.exp(-((aY - .053) ** 2 + (Z - z - .006) ** 2) / .009 ** 2); C *= 1 - .10 * np.clip(wr, 0, 1)[:, None] * h[:, None]
    nails = is_('skin') & (X > .02) & (Z < .80); C[nails] *= .97; ao = np.zeros(len(V), F)
    for d in (.010, .026, .060): ao += np.clip(least(V + N * d, o) / d, 0, 1) / 3
    return np.clip(C * np.clip(.34 + .66 * ao, 0, 1)[:, None], 0, 1)
if __name__ == '__main__':
    import thin; os.makedirs('story/people', exist_ok=True)
    for name in (sys.argv[1].split(',') if len(sys.argv) > 1 else PEOPLE): t = time.time(); o = PEOPLE[name]; V, T = mesh(o, .0045); thin.make(name, o, V, T, sys.modules['__main__'], B); print(name, round(time.time() - t), 's', flush=True)
