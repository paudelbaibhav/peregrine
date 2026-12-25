"""The land with no more points than its shape asks for: right-angled triangles, halved where the ground needs it (Evans, Kirkpatrick and Townsend 2001; "RTIN").
The grid is filled again from those triangles, so every grid point lies on the land as it is drawn, and the car drives on exactly what is seen.
unpacked by landgrid.js, step for step the same sums."""
import numpy as np, zlib, struct
def halves(ny, nx, top):
    """from the big triangles to the small ones: (points j, i ; the two ends whose middle each is) as slices"""
    s = top
    while s >= 2:
        h = s // 2
        yield s, 'mid'; yield s, 'edge'
        s = h
def ends(H, s, kind):   # the mean of the two ends for every point of this kind, with where they stand
    h = s // 2
    if kind == 'mid':
        a, b, c, d = H[:-1:s, :-1:s], H[:-1:s, s::s], H[s::s, :-1:s], H[s::s, s::s]; J, I = np.indices(a.shape); return [((slice(h, None, s), slice(h, None, s)), np.where((J + I) % 2 == 0, (a + d) / 2, (b + c) / 2))]
    return [((slice(0, None, s), slice(h, None, s)), (H[::s, :-1:s] + H[::s, s::s]) / 2), ((slice(h, None, s), slice(0, None, s)), (H[:-1:s, ::s] + H[s::s, ::s]) / 2)]
def closure(on, top):
    """a point needs the points of the bigger triangles it halves"""
    ny, nx = on.shape; s = 2
    while s <= top:
        h = s // 2
        # an edge's middle asks for the middles of the squares on both sides
        ex, ey = on[::s, h::s], on[h::s, ::s]; m = on[h::s, h::s]; m |= ex[:-1] | ex[1:] | ey[:, :-1] | ey[:, 1:]
        # a square's middle asks for the two corners its cut does not run through: they are the middles of the bigger edges
        if s < top:
            J, I = np.indices(m.shape); A = m & ((J + I) % 2 == 0); B = m & ~((J + I) % 2 == 0); c = on[::s, ::s]
            c[:-1, 1:] |= A; c[1:, :-1] |= A; c[:-1, :-1] |= B; c[1:, 1:] |= B
        s *= 2
    on[::top, ::top] = True; return on
def simplify(H, tol, must, never, top=64):
    """tol: metres the land may be off, a number for every point; must: points that stay; never: points nobody sees"""
    on = must.copy()
    for s, kind in halves(*H.shape, top):
        for (sl, m) in ends(H, s, kind): on[sl] |= (np.abs(H[sl] - m) > tol[sl]) & ~never[sl]
    return closure(on, top)
def pack(H, on, lo, top=64):
    """-> bytes, and the land as it comes out of them"""
    G = np.zeros(H.shape); q = np.round((H[::top, ::top] - lo) * 100); G[::top, ::top] = lo + q / 100; res = [q.ravel()]
    for s, kind in halves(*H.shape, top):
        for (sl, m) in ends(G, s, kind): a = on[sl]; r = np.where(a, np.round((H[sl] - m) * 100), 0); G[sl] = m + r / 100; res.append(r[a])
    r = np.concatenate(res).astype('<i4'); assert np.abs(r).max() < 32768, np.abs(r).max(); r = r.astype('<i2'); bits = np.packbits(on.ravel(), bitorder='little')
    raw = struct.pack('<4i', H.shape[1], H.shape[0], top, len(r)) + r.view('u1').reshape(-1, 2).T.tobytes() + bits.tobytes(); return zlib.compress(raw, 9), G
