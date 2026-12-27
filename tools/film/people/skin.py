"""Reads a person of the films and bends them by their bones (numpy)."""
import numpy as np, struct
REST = np.array([[0, 0, .95], [-.005, 0, 1.07], [-.012, 0, 1.24], [-.012, 0, 1.475], [.004, 0, 1.56], [-.012, .178, 1.415], [-.022, .338, 1.18], [0, .478, .975], [-.012, -.178, 1.415], [-.022, -.338, 1.18], [0, -.478, .975], [0, .092, .915], [.012, .1, .495], [-.018, .104, .088], [0, -.092, .915], [.012, -.1, .495], [-.018, -.104, .088]], np.float32)
class Person:
    def __init__(s, path):
        b = open(path, 'rb').read(); n, t, s.size = struct.unpack('<IIf', b[4:16]); R = np.frombuffer(b, dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('c', 'u1', 3), ('b', 'u1', 4), ('w', 'u1', 4)], count=n, offset=16); s.P = R['p'].copy(); s.C = (R['c'] / 255.) ** 2; s.B = R['b'].astype(int); s.W = (R['w'] / 255.).astype(np.float32); s.T = np.frombuffer(b, '<u4', offset=16 + 26 * n).reshape(-1, 3).astype(np.int32)
    def at(s, bones):      # bones: 17 x 7 -> the points
        A = np.asarray(bones, np.float32).reshape(17, 7); x, y, z, w = A[:, 3:].T; M = np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], 1); o = A[:, :3] - np.einsum('bij,bj->bi', M, REST)
        G = np.einsum('vk,vkij->vij', s.W, M[s.B]); t = np.einsum('vk,vki->vi', s.W, o[s.B]); return (np.einsum('vij,vj->vi', G, s.P) + t) * s.size
