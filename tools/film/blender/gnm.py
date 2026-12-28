"""People on Google's GNM body (Apache 2.0, github.com/google/GNM; the model file is not in this repository: set GNM=/path/gnm_body.npz). Only the shape, the skeleton and its weights come from there; skin, hair and clothes are ours.
Axes here as everywhere in the films: x forward, y left, z up, the feet at 0."""
import os, numpy as np
SW = [2, 0, 1]; sm = lambda x, a=0., b=1.: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def about(ax, deg):
    x, y, z = unit(ax); a = np.radians(deg); c, s = np.cos(a), np.sin(a); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def frame(d, n):      # columns: along d, n made square to it, the third
    d = unit(d); n = np.asarray(n, float); n = unit(n - d * (d @ n)); return np.stack([d, n, np.cross(d, n)], 1)
def quat(M): w = np.sqrt(max(0, 1 + np.trace(M))) / 2; return (np.r_[w, (M[2, 1] - M[1, 2]) / (4 * w), (M[0, 2] - M[2, 0]) / (4 * w), (M[1, 0] - M[0, 1]) / (4 * w)] if w > 1e-3 else np.r_[0, unit(np.sqrt(np.maximum(0, (np.diag(M) + 1) / 2)) + 1e-9)])
def twist_of(M, ax):      # how far M turns round ax, in degrees
    q = quat(M); a = 2 * np.degrees(np.arctan2(q[1:] @ unit(ax), q[0])); return (a + 180) % 360 - 180
class Folk:
    D = None
    def __init__(s, path=None, body=None, face=None, skel=None, expr=None, scale=1.):
        path = path or os.environ.get('GNM', '/home/user/gnm/gnm_body.npz')
        if Folk.D is None: d = np.load(path); Folk.D = {k: d[k] for k in d.files}
        D = Folk.D; s.names = [str(n) for n in D['joint_names']]; s.id = {n: i for i, n in enumerate(s.names)}; s.par = D['joint_parent_indices']; idn = [str(n) for n in D['identity_names']]; b = np.zeros(352); b[61:161][:len(body or [])] = body or []; b[161:261][:len(face if face is not None else [])] = face if face is not None else []
        for k, v in (skel or {}).items(): b[idn.index('skel_' + k)] = v
        s.b = b; V = D['template_vertex_positions'] + np.tensordot(b, D['vertex_identity_basis'], 1); J = D['template_joint_positions'] + np.tensordot(b, D['joint_identity_basis'], 1); s.low = V[:, 1].min(); up = [0, s.low, 0]; s.V = ((V - up) * scale)[:, SW].astype(float); s.J = ((J - up) * scale)[:, SW].astype(float); s.scale = scale; s.E = D['expression_basis']; s.enames = [str(n) for n in D['expression_names']]; s.base = s.V.copy(); s.face(expr); s.F = D['quads'].astype(int); s.group = {str(n): D['vertex_groups'][i] for i, n in enumerate(D['vertex_group_names'])}
        s.W = D['deformation_rig/skinning_weights'].T; s.ctrl = D['deformation_rig/control_joint_indices']; s.drv = D['deformation_rig/twist_driver_indices']; s.fr = D['deformation_rig/twist_fractions']; s.top = np.argsort(-s.W, 1)[:, :8]; s.w = np.take_along_axis(s.W, s.top, 1); s.w = s.w / s.w.sum(1, keepdims=True); s.kid = {}
        for i, p in enumerate(s.par):
            if p >= 0: s.kid.setdefault(p, i)
        s.skin = s.group['skin_exterior'] > .5; s.wrist = abs(s.J[s.id['left_hand'], 1]); A = np.sort(np.vstack([s.F[:, [i, (i + 1) % 4]] for i in range(4)]), 1); s.edges = np.unique(A, axis=0)
    def face(s, expr):
        """expr: numbers of the expression basis (383)"""
        s.V = s.base.copy() if expr is None else s.base + (np.tensordot(np.asarray(expr, float), s.E, 1) * s.scale)[:, SW]
    def pose(s, G, root=(0, 0, 0)):
        """G: joint name -> how it is turned in the world against the standing figure; what is not named goes with its parent. root: where the hips go -> points, places of joints"""
        n = len(s.names); R = np.zeros((n, 3, 3)); O = np.zeros((n, 3)); R[0] = G.get('hips', np.eye(3)); O[0] = s.J[0] + root
        for i in range(1, n): p = s.par[i]; R[i] = G[s.names[i]] if s.names[i] in G else R[p]; O[i] = O[p] + R[p] @ (s.J[i] - s.J[p])
        T = np.zeros((88, 3, 3)); C = np.zeros((88, 3))
        for k in range(88):
            c, d, f = s.ctrl[k], s.drv[k], s.fr[k]; T[k] = R[c]
            if d >= 0:
                ax = s.J[s.kid[c]] - s.J[c]; p = s.par[c]
                if d == c: L = R[p].T @ R[c]; T[k] = R[c] @ about(ax, -(1 - f) * twist_of(L, ax)) if p >= 0 else R[c]
                else: e = s.J[d] - s.J[c]; T[k] = R[c] @ about(e, f * twist_of(R[c].T @ R[d], e))
            C[k] = O[c] - T[k] @ s.J[c]
        M = np.einsum('vk,vkij->vij', s.w, T[s.top]); t = np.einsum('vk,vki->vi', s.w, C[s.top]); s.R, s.O, s.M = R, O, M; return np.einsum('vij,vj->vi', M, s.V) + t
    def arm(s, G, side, wrist, elbow, hand):
        """side: 'left'/'right'; wrist: where it is to be; elbow: the way it points; hand: (the way the fingers point, the way the back of the hand looks). Needs the chest in G"""
        i = s.id; a, e, h = i[side + '_arm'], i[side + '_elbow'], i[side + '_hand']; Ch = G['spine_3']; sh = s.at_joint(G, side + '_arm'); w = np.asarray(wrist, float); l1, l2 = np.linalg.norm(s.J[e] - s.J[a]), np.linalg.norm(s.J[h] - s.J[e]); d = w - sh; D = np.linalg.norm(d); D = min(D, (l1 + l2) * .998); d = unit(d); w = sh + d * D; c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D); pe = np.asarray(elbow, float); pe = unit(pe - d * (d @ pe)); el = sh + d * l1 * c + pe * l1 * np.sqrt(max(0, 1 - c * c)); r0 = np.cross(s.J[e] - s.J[a], s.J[h] - s.J[e]); n1 = np.cross(el - sh, w - el); G[side + '_arm'] = frame(el - sh, n1) @ frame(s.J[e] - s.J[a], r0).T; G[side + '_elbow'] = frame(w - el, n1) @ frame(s.J[h] - s.J[e], r0).T; m = s.J[i[side + '_hand_middle_1']]; b0 = np.cross(m - s.J[h], s.J[i[side + '_hand_index_1']] - s.J[i[side + '_hand_pinky_1']]) * (-1 if side == 'left' else 1); s.back0 = b0; G[side + '_hand'] = frame(hand[0], hand[1]) @ frame(m - s.J[h], b0).T; return el, w
    def fingers(s, G, side, curl, spread=0., thumb=(20, 10, 15, 0)):
        """curl: per finger (index..pinky) the bend of its three joints in degrees; thumb: across the palm, in, bend, turn"""
        i = s.id; H = G[side + '_hand']; h = s.J[i[side + '_hand']]; m = s.J[i[side + '_hand_middle_1']]; al = unit(m - h); lat = unit(s.J[i[side + '_hand_index_1']] - s.J[i[side + '_hand_pinky_1']]); up = unit(np.cross(al, lat)) * (-1 if side == 'left' else 1); sg = 1 if side == 'left' else -1
        for f, (n, c) in enumerate(zip(('index', 'middle', 'ring', 'pinky'), curl)):
            R = H.copy(); sp = (1.5 - f) * spread
            for q in range(3):
                j = f'{side}_hand_{n}_{q + 1}'; nx = s.J[i[f'{side}_hand_{n}_{q + 2}']] - s.J[i[j]]; ax = unit(np.cross(up, nx)); R = R @ about(up, sg * sp if q == 0 else 0) @ about(ax, c[q]); G[j] = R
            G[f'{side}_hand_{n}_4'] = R
        a, b, c, d = thumb; t = [s.J[i[f'{side}_hand_thumb_{k}']] for k in (1, 2, 3, 4)]; R = H @ about(al, sg * a) @ about(up, sg * b) @ about(t[1] - t[0], sg * d); G[f'{side}_hand_thumb_1'] = R; bend = unit(np.cross(t[2] - t[1], np.cross(up, al) * -sg)); R = R @ about(bend, c * .5); G[f'{side}_hand_thumb_2'] = R; R = R @ about(bend, c); G[f'{side}_hand_thumb_3'] = R; G[f'{side}_hand_thumb_4'] = R
    def at_joint(s, G, name, root=None):
        i = s.id[name]; chain = [i]
        while s.par[chain[-1]] >= 0: chain.append(s.par[chain[-1]])
        chain = chain[::-1]; O = s.J[0] + (s.root if root is None else root); R = G.get('hips', np.eye(3))
        for a, b in zip(chain, chain[1:]): O = O + R @ (s.J[b] - s.J[a]); R = G.get(s.names[b], R)
        return O
    def leg(s, G, side, ankle, knee, foot=(1, 0, 0)):
        i = s.id; a, e, h = i[side + '_leg'], i[side + '_knee'], i[side + '_foot']; hp = s.at_joint(G, side + '_leg'); w = np.asarray(ankle, float); l1, l2 = np.linalg.norm(s.J[e] - s.J[a]), np.linalg.norm(s.J[h] - s.J[e]); d = w - hp; D = min(np.linalg.norm(d), (l1 + l2) * .998); d = unit(d); w = hp + d * D; c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D); pe = np.asarray(knee, float); pe = unit(pe - d * (d @ pe)); el = hp + d * l1 * c + pe * l1 * np.sqrt(max(0, 1 - c * c)); f = [1., 0, 0]; G[side + '_leg'] = frame(el - hp, pe) @ frame(s.J[e] - s.J[a], f).T; q = frame(w - el, pe) if abs(unit(w - el) @ pe) < .97 else frame(w - el, [0, 0, 1]); G[side + '_knee'] = frame(w - el, pe + unit(el - hp) * .8) @ frame(s.J[h] - s.J[e], f).T; G[side + '_foot'] = frame(foot, (0, 0, 1)) @ frame((1, 0, 0), (0, 0, 1)).T
