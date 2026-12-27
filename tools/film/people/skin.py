"""Reads a person of the films and bends them by their bones (numpy)."""
import numpy as np, struct
REST = np.array([[0, 0, .95], [-.005, 0, 1.07], [-.012, 0, 1.24], [-.012, 0, 1.475], [.004, 0, 1.56], [-.012, .178, 1.415], [-.022, .338, 1.18], [0, .478, .975], [-.012, -.178, 1.415], [-.022, -.338, 1.18], [0, -.478, .975], [0, .092, .915], [.012, .1, .495], [-.018, .104, .088], [0, -.092, .915], [.012, -.1, .495], [-.018, -.104, .088]], np.float32)
class Person:
    def __init__(s, path):
        b = open(path, 'rb').read(); n, t, s.size = struct.unpack('<IIf', b[4:16]); R = np.frombuffer(b, dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('c', 'u1', 3), ('b', 'u1', 4), ('w', 'u1', 4)], count=n, offset=16); s.P = R['p'].copy(); s.C = (R['c'] / 255.) ** 2; s.B = R['b'].astype(int); s.W = (R['w'] / 255.).astype(np.float32); s.T = np.frombuffer(b, '<u4', offset=16 + 26 * n).reshape(-1, 3).astype(np.int32)
    def at(s, bones):      # bones: 17 x 7 -> the points
        A = np.asarray(bones, np.float32).reshape(17, 7); x, y, z, w = A[:, 3:].T; M = np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], 1); o = A[:, :3] - np.einsum('bij,bj->bi', M, REST)
        G = np.einsum('vk,vkij->vij', s.W, M[s.B]); t = np.einsum('vk,vki->vi', s.W, o[s.B]); return (np.einsum('vij,vj->vi', G, s.P) + t) * s.size
def shoulders(p, lo=-.075, hi=.105, rounds=14):
    """The round of the shoulder stays on the body when the arm comes down (it went out into a corner before): a longer change from chest to arm, smoothed over the cloth."""
    sm = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); body = (p.W * np.isin(p.B, (2, 3, 5, 6, 8, 9))).sum(1); y = np.abs(p.P[:, 1]); k = sm(p.P[:, 2], 1.28, 1.43) * np.clip(body * 1.5, 0, 1); p.P[:, 2] -= .050 * sm(y, .055, .215) * k; p.P[:, 1] -= np.sign(p.P[:, 1]) * .014 * sm(y, .13, .23) * k      # (shoulders slope)
    n = len(p.P); W = np.zeros((n, 17), np.float32); np.add.at(W, (np.repeat(np.arange(n), 4), p.B.ravel()), p.W.ravel()); E = np.unique(np.sort(np.concatenate([p.T[:, [0, 1]], p.T[:, [1, 2]], p.T[:, [0, 2]]]), 1), axis=0); key = np.round(p.P * 4000).astype(int); _, ix, same = np.unique(key, axis=0, return_index=True, return_inverse=True); same = same.ravel()
    for a in (5, 8):
        S = REST[a]; d = REST[a + 1] - S; d = d / np.linalg.norm(d); q = (p.P - S) @ d; f = np.clip((q - lo) / (hi - lo), 0, 1); f = f * f * (3 - 2 * f); near = (np.linalg.norm(p.P - S, axis=1) < .26) & (W[:, a] > 0); move = np.where(near, W[:, a] * (1 - f), 0); W[:, a] -= move; W[:, 2] += move
    m = len(ix); e = same[E]; e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]; V = W[ix].copy(); deg = np.bincount(e.ravel(), minlength=m)[:, None] + 1e-6; k = np.zeros(m, np.float32); Q = p.P[ix]
    for a in (5, 8): k = np.maximum(k, np.clip((.21 - np.linalg.norm(Q - REST[a], axis=1)) / .07, 0, 1))
    for _ in range(rounds):
        s = np.zeros_like(V); np.add.at(s, e[:, 0], V[e[:, 1]]); np.add.at(s, e[:, 1], V[e[:, 0]]); V += (s / deg - V) * (.6 * k * (deg[:, 0] > 1))[:, None]
    W = V[same]; p.B = np.argsort(-W, 1)[:, :4]; p.W = np.take_along_axis(W, p.B, 1); p.W /= p.W.sum(1, keepdims=True); return p
def write_weights(p, path):
    """puts the weights of p back into its file"""
    b = bytearray(open(path, 'rb').read()); n = len(p.P); R = np.frombuffer(b, dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('c', 'u1', 3), ('b', 'u1', 4), ('w', 'u1', 4)], count=n, offset=16).copy(); w = np.round(p.W * 255).astype(int); w[:, 0] += 255 - w.sum(1); R['b'] = p.B; R['w'] = w; far = np.abs(R['p'] - p.P).max(1) > 1e-5; R['p'] = p.P
    _, ix, same = np.unique(np.round(p.P * 4000).astype(int), axis=0, return_index=True, return_inverse=True); T = same.ravel()[p.T]; Q = p.P[ix]; m = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); N = np.zeros_like(Q); [np.add.at(N, T[:, i], m) for i in range(3)]; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12; N = N[same.ravel()]; ok = far & ((N * R['n']).sum(1) > 60); R['n'][ok] = np.round(N[ok] * 127)
    b[16:16 + 26 * n] = R.tobytes(); open(path, 'wb').write(b)
