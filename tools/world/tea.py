"""The tea gardens: hedges in rows along the hillside, as at Kanyam. Reads /tmp/land.npz and /tmp/net.json (make_land.py, roadpts.mjs), writes worlds/bhaktapur/tea.bin.
Each row is a line where a smooth field u passes a whole number: u rises by one every ROW metres straight up the slope, so the rows follow the contour, close round a hilltop and merge in a hollow.
In the file: the garden's cloth (a point every 4 m: u, and how many metres inside the garden's edge it lies) and every hedge as pieces of about 2 m; the heights come from the land itself in the game."""
import sys, os, json, zlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, contourpy
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from plan import KNOLLS, FLAG, TEAWAY, REPO
X0, Y0, S, ROW, PIECE, SQ = -2082.1245724692603, -2182., 4., 1.52, 2.3, 64
BOX = (-1980, -260, 1190, 2060)      # west, east, south, north
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def paths(net):
    """the footpaths: straight up each hill from the road, a wide worn one to the flag"""
    r = np.vstack([np.array(q['p'], float)[:, :2] for q in net if q['name'] in TEAWAY]); out = []; g = np.random.default_rng(5)
    for x, y, h, w in [FLAG] + KNOLLS:
        d = np.hypot(r[:, 0] - x, r[:, 1] - y); i = d.argmin(); a = r[i]; t = np.linspace(0, 1, 40)[:, None]; n = np.array([-(y - a[1]), x - a[0]]); n = n / np.hypot(*n); b = np.array([x, y])
        out.append((a + (b - a) * t + n * (np.sin(t * 7 + g.uniform(0, 6)) - np.sin(g.uniform(0, 6))) * (1.2 if h == FLAG[2] else 3) * np.sin(t * np.pi), 1.7 if h == FLAG[2] else .8))
    return out
def inside(X, Y, garden, slope, net, noise):
    """metres inside the tea (negative: outside)"""
    P = np.c_[X.ravel(), Y.ravel()]; m = (garden - .62) * 60 + 7 * noise; m = np.minimum(m, (.78 - slope) * 40); far = 55 + 34 * np.sin(Y / 47.) + 20 * np.sin(Y / 19. + 1); low = 38 + 22 * np.sin(X / 61.) + 13 * np.sin(X / 23. + 2); m = np.minimum(m, np.minimum(BOX[1] - X - far, Y - BOX[2] - low) + 5 * noise)      # (its east and south edges run in and out)
    for q in net:
        p = np.array(q['p'], float)[::2]; d, i = cKDTree(p[:, :2]).query(P, distance_upper_bound=40, workers=-1); ok = np.isfinite(d); e = np.where(ok, d - p[np.minimum(i, len(p) - 1), 5] - 3.4, 99.).reshape(X.shape); m = np.minimum(m, e)      # (a verge of 3.4 m)
    for l, half in paths(net): l = np.vstack([l[:-1] + (l[1:] - l[:-1]) * k for k in (0, .33, .66)]); d, _ = cKDTree(l).query(P, distance_upper_bound=30, workers=-1); m = np.minimum(m, np.where(np.isfinite(d), d - half, 99.).reshape(X.shape))
    top = np.hypot(X - FLAG[0], Y - FLAG[1]); return np.minimum(m, top - 13)      # (bare ground round the flag)
def wave(shape, k, seed): n = gaussian_filter(np.random.default_rng(seed).normal(size=shape), k); return n / n.std()

if __name__ == '__main__':
    L = np.load('/tmp/land.npz'); net = json.load(open('/tmp/net.json')); i0, i1, j0, j1 = int((BOX[0] - X0) / S), int((BOX[1] - X0) / S), int((BOX[2] - Y0) / S), int((BOX[3] - Y0) / S); Z, G = L['F'][j0:j1, i0:i1], L['garden'][j0:j1, i0:i1]; ny, nx = Z.shape
    ax, ay = X0 + i0 * S, Y0 + j0 * S; X, Y = np.meshgrid(ax + np.arange(nx) * S, ay + np.arange(ny) * S); gy, gx = np.gradient(gaussian_filter(Z, 1.2), S); slope = np.hypot(gx, gy)
    # ---- u: its slope is the uphill direction, one row every ROW m (the nearest such field there is: a sheet of equations, one for each step of the grid)
    gy, gx = np.gradient(gaussian_filter(Z, 4.5), S); g = np.hypot(gx, gy); fx, fy = [v / np.maximum(g, .035) / ROW * S for v in (gx, gy)]; idx = np.arange(nx * ny).reshape(ny, nx); w = .05 + sm(.01, .08, g); n = nx * ny
    a, b = np.r_[idx[:, :-1].ravel(), idx[:-1].ravel()], np.r_[idx[:, 1:].ravel(), idx[1:].ravel()]; v = np.r_[(fx[:, :-1] + fx[:, 1:]).ravel() / 2, (fy[:-1] + fy[1:]).ravel() / 2]; k = np.r_[(w[:, :-1] + w[:, 1:]).ravel() / 2, (w[:-1] + w[1:]).ravel() / 2]
    e = np.arange(len(a)); D = coo_matrix((np.r_[-np.ones(len(a)), np.ones(len(a))], (np.r_[e, e], np.r_[a, b])), shape=(len(a), n)).tocsr(); W = coo_matrix((k, (e, e))).tocsr(); A = (D.T @ W @ D).tolil(); A[0, 0] += 1; u = spsolve(A.tocsc(), D.T @ (k * v)).reshape(ny, nx); u -= u.min() - 1
    gy, gx = np.gradient(u, S); print('rows', round(u.max()), 'm between two rows', np.percentile(1 / np.hypot(gx, gy)[G > .7], [5, 25, 50, 75, 95]).round(2))
    m = inside(X, Y, G, slope, net, wave(Z.shape, 5, 8)); print('tea: %.1f ha' % ((m > 0).sum() * S * S / 1e4))
    # ---- the hedges, traced on a grid of 1 m
    f = 4; yy, xx = np.meshgrid(np.arange((ny - 1) * f + 1) / f, np.arange((nx - 1) * f + 1) / f, indexing='ij'); up = lambda q, o=3: map_coordinates(q, [yy, xx], order=o); U = up(u); XF, YF = ax + xx * S, ay + yy * S; M = inside(XF, YF, up(G, 1), up(slope, 1), net, up(wave(Z.shape, 5, 8), 1))
    gy, gx = np.gradient(U); wide = 1 / np.maximum(np.hypot(gx, gy), 1e-3) > 2.45      # (m between two rows: where they part, a short row stands between)
    C = contourpy.contour_generator(xx[0] * S, yy[:, 0] * S, np.where(M > -3, U, np.nan)); out = []; rng = np.random.default_rng(3)
    for lv in np.arange(2, int(U.max()), .5):
        if lv % 26 < 1: continue      # (a picker's path along the hill)
        for l in C.lines(lv + .5):
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(l, axis=0).T))]
            if d[-1] < 3: continue
            c = max(1, round(d[-1] / PIECE)); t = np.linspace(0, d[-1], c + 1); q = np.c_[np.interp(t, d, l[:, 0]), np.interp(t, d, l[:, 1])]; mid = (q[1:] + q[:-1]) / 2; ms = map_coordinates(M, [mid[:, 1], mid[:, 0]], order=1); ok = (ms > .55) & (rng.random(len(mid)) > .012); ok &= True if lv % 1 == 0 else map_coordinates(wide.astype('f4'), [mid[:, 1], mid[:, 0]], order=1) > .8; out.append(np.c_[mid, q[1:] - q[:-1]][ok])
    H = np.vstack(out); L_ = np.hypot(H[:, 2], H[:, 3]); an = np.arctan2(H[:, 3], H[:, 2]) % np.pi; sx, sy = (H[:, 0] // SQ).astype(int), (H[:, 1] // SQ).astype(int); nsx, nsy = int(nx * S // SQ + 1), int(ny * S // SQ + 1); o = np.lexsort((np.arange(len(H)), sy * nsx + sx)); H, L_, an, sx, sy = H[o], L_[o], an[o], sx[o], sy[o]
    count = np.bincount(sy * nsx + sx, minlength=nsx * nsy).astype('<u2'); px, py = np.round((H[:, 0] - sx * SQ) / SQ * 4095).astype(int), np.round((H[:, 1] - sy * SQ) / SQ * 4095).astype(int); print(len(H), 'pieces of hedge,', round(L_.sum() / 1000), 'km; most in a square', count.max())
    # ---- the cloth: u and m where the garden is, and one point round it
    near = m > -7; du = np.clip(np.round(u * 100), 0, 65535).astype('<u2'); mb = np.clip(np.round(m * 8) + 64, 0, 255).astype('u1'); mb[~near] = 0
    d2 = lambda q: np.diff(q.astype(int), prepend=0) & 0xffff
    b16 = lambda q: (lambda q: np.r_[(q & 255).astype('u1'), (q >> 8).astype('u1')].tobytes())(d2(q)); body = b''.join([mb.tobytes(), b16(np.where(near, du, 0).ravel()), count.tobytes(), b16(px), b16(py), (np.round(an / np.pi * 256).astype(int) % 256).astype('u1').tobytes(), np.clip(np.round(L_ * 50), 0, 255).astype('u1').tobytes()])
    head = json.dumps(dict(x=ax, y=ay, step=S, nx=nx, ny=ny, sq=SQ, nsx=nsx, nsy=nsy, n=len(H), row=ROW, flag=[FLAG[0], FLAG[1]])).encode(); head += b' ' * (-len(head) % 4)
    open(os.path.join(REPO, 'worlds/bhaktapur/tea.bin'), 'wb').write(len(head).to_bytes(4, 'little') + head + zlib.compress(body, 9)); print('tea.bin', os.path.getsize(os.path.join(REPO, 'worlds/bhaktapur/tea.bin')) // 1000, 'kB'); np.savez('/tmp/tea.npz', H=H, m=m, u=u, ax=ax, ay=ay, U=U, M=M)
