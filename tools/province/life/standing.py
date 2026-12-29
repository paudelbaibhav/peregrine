"""People who stand along the streets: the figures of tools/passenger, on their feet. Nobody real, and no photo: soft shapes, their own clothes, coloured point by point. life.py puts them into life.bin.
Same axes as there (x forward, y left, z up, metres); ground() moves them so that their soles stand at z = 0."""
import os, sys
import numpy as np, bpy
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'passenger'))
import body as B, build as M
from skimage.measure import marching_cubes
F = np.float32; su, cap, ell, v, ln, noise = B.su, B.cap, B.ell, B.v, B.ln, B.noise
B.HIP, B.BELLY, B.CHEST, B.NECK, B.SKULL = (-.300, 0, .535), (-.292, 0, .700), (-.312, 0, .880), (-.318, 0, 1.030), (-.262, 0, 1.166); FLOOR = -.352
W = dict
WHO = {
  'man_shirt': W(hair='short', hairc='#17120f', skin='mid', moustache='#1c1613', belly=1.08, collar=1, topc='#c9d6e2', legsc='#3a3d46', shoes='#2a211b', arms='down'),
  'man_young': W(hair='curly', hairc='#17120f', skin='brown', topc='#a8322b', short=1, legsc='#33486b', shoes='#d2cfc8', arms='pocket', wide=.97),
  'man_topi': W(hair='short', hairc='#6f6b68', skin='brown', old=1, moustache='#8a8581', hat='topi', hatc='#8a3f47', hat2='#e7dcc6', over='vest', overc='#4a3a30', topc='#d9d3c4', legsc='#a59c8a', shoes='#2a211b', arms='back'),
  'man_vest': W(hair='short', hairc='#15110f', skin='brown', belly=1.12, topc='#e4e2da', short=1, legsc='#5b6a4c', shoes='#4a3a2c', arms='hips'),
  'youth': W(hair='short', hairc='#17120f', skin='mid', wide=.93, topc='#22252b', short=1, legsc='#55585f', shoes='#c23a2c', arms='phone'),
  'woman_sari': W(hair='bun', hairc='#1a1412', skin='mid', wide=.94, bust=1, bindi='#8e1f1c', over='sari', overc='#b3352f', over2='#d9a441', topc='#7c1f2b', legs='skirt', legsc='#b3352f', shoes='#4a3428', arms='front'),
  'woman_sari2': W(hair='bun', hairc='#3a322e', skin='brown', wide=.99, bust=1, bindi='#8e1f1c', over='sari', overc='#1f7a5c', over2='#e0c25a', topc='#c9a227', legs='skirt', legsc='#1f7a5c', shoes='#4a3428', arms='bag', bagc='#3d5a9c'),
  'woman_kurta': W(hair='long', hairc='#201612', skin='mid', wide=.92, bust=1, topc='#d0467a', kurta=1, legsc='#e6ddcc', shoes='#7a5a3a', arms='front'),
  'granny': W(hair='bun', hairc='#8d8884', skin='old', old=1, wide=.98, bust=1, hat='scarf', hatc='#8c2f36', hat2='#d9a441', over='shawl', overc='#8a7a66', over2='#6a4a3a', topc='#5b2a34', legs='skirt', legsc='#3b2f4c', shoes='#3a2c25', arms='front'),
}
POSE = {'down': ((-.318, .232, .690), (-.262, .238, .462)), 'pocket': ((-.350, .248, .705), (-.262, .196, .520)), 'back': ((-.375, .238, .705), (-.430, .060, .560)), 'hips': ((-.372, .330, .745), (-.262, .188, .625)), 'front': ((-.300, .226, .700), (-.128, .050, .610)), 'phone': ((-.285, .222, .705), (-.110, .070, .820)), 'bag': ((-.318, .232, .690), (-.262, .238, .462))}
def limbs(f, o):
    P = f.P; ax = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); w = o.get('wide', 1.0) * o.get('big', 1.0); fold = lambda a, k, s: a * noise(P, k, s); ride = o.get('ride'); lean = ride[4] if ride else 0; E0, WRI = ride[:2] if ride else POSE[o['arms']]; S = (-.312 + lean * .75, .166 * w, .940); E = (E0[0], E0[1] * (.4 + .6 * w), E0[2])
    # hands: a palm and closed fingers, following the lower arm
    d = np.array(WRI, F) - np.array(E, F); d /= np.linalg.norm(d); p1 = tuple(np.array(WRI) + d * .045); p2 = tuple(np.array(WRI) + d * .105); h = su(cap(ax, tuple(np.array(E) * .25 + np.array(WRI) * .75), WRI, .032, .025), cap(ax, WRI, p1, .025, .030), .012); h = su(h, cap(ax, p1, p2, .027, .017), .012); h = su(h, cap(ax, tuple(np.array(p1) + [.018, -.008, 0]), tuple(np.array(p2) + [.018, -.010, .030]), .011, .008), .01)
    if o.get('short'): h = su(h, cap(ax, E, WRI, .040, .026), .02); h = su(h, cap(ax, tuple(np.array(S) * .35 + np.array(E) * .65), E, .046, .040), .02)
    f.add('skin', h); low = o.get('legs', 'trousers'); stand = .118 if low == 'trousers' else .085
    # legs, the weight a little more on one
    hip, kne, ank = (-.300, .088, .520), (-.284, .104, .110), (-.312, stand, FLOOR + .085); r = 1.0; sole = FLOOR
    if ride: kne, ank = ride[2], (ride[3][0] - .02, ride[3][1], ride[3][2] + .075); sole = ride[3][2]
    d = su(cap(ax, hip, kne, .094 * r, .066), cap(ax, kne, ank, .064, .050), .04); d = su(d, ell(P, (-.302, 0, .545), (.120, .170 * w, .110)), .05); cr = 0 if ride else .0045 * np.sin(P[..., 2] * 62 + 2.5 * noise(P, 9, 2)) * (np.exp(-((P[..., 2] - .10) / .10) ** 2) + np.exp(-((P[..., 2] - FLOOR - .12) / .07) ** 2))
    if ride and low == 'skirt': q = np.stack([P[..., 0], np.maximum(np.abs(P[..., 1]) - .09, 0), P[..., 2]], -1); d = su(d, cap(q, (-.28, 0, .53), (kne[0], 0, kne[2]), .095, .075), .04); d = su(d, cap(q, (kne[0], 0, kne[2]), (ank[0], 0, ank[2] + .06), .075, .09), .04)
    elif low == 'skirt': q = P * v(1, .80, 1); d = su(d, cap(np.stack([q[..., 0], np.maximum(np.abs(P[..., 1]) - .055, 0) * .85, q[..., 2]], -1), (-.302, 0, .500), (-.296, 0, FLOOR + .13), .118, .135), .06); d = np.maximum(d, FLOOR + .045 - P[..., 2]); a = np.arctan2(P[..., 1], P[..., 0] + .30); cr = .0065 * np.sin(a * 17 + 1.6 * noise(P, 5, 4)) * np.clip((.50 - P[..., 2]) / .3, 0, 1) * np.clip(1.2 - np.abs(a) * .3, .4, 1)
    elif not ride: d = np.maximum(d, FLOOR + .030 - P[..., 2])
    f.add('legs', d + cr + fold(.0024, 26, 1)); s = su(cap(ax, (ank[0] - .010, ank[1], sole + .040), (ank[0] + .110, ank[1] + .016, sole + .030), .042, .036), ell(ax, (ank[0] + .135, ank[1] + .020, sole + .030), (.062, .043, .030)), .02); f.add('shoes', np.maximum(s, sole - P[..., 2]))
    # the body in its shirt
    C, Y, H, N = B.CHEST, B.BELLY, B.HIP, B.NECK; t = ell(P, Y, (.108 * w * o.get('belly', 1), .146 * w, .160)); t = su(t, ell(P, C, (.108 * w, .160 * w, .145)), .07); t = su(t, cap(ax, (N[0] - .010, .03, N[2] - .045), (S[0], S[1] - .014, S[2] + .012), .052, .058), .05); t = su(t, ell(P, (H[0], 0, H[2] + .030), (.120 * w, .164 * w, .110)), .06)
    if o.get('bust'): t = su(t, ell(ax, (C[0] + .078, .066, C[2] - .020), (.050, .058, .058)), .05)
    if o.get('kurta'): k = cap(np.stack([P[..., 0], P[..., 1] * .82, P[..., 2]], -1), (-.302, 0, .56), (-.298, 0, .16), .122, .145); t = np.maximum(su(t, k, .05), .115 - P[..., 2]) + .005 * np.sin(np.arctan2(P[..., 1], P[..., 0] + .3) * 13 + noise(P, 6, 3)) * np.clip((.5 - P[..., 2]) / .3, 0, 1)
    else: t = np.maximum(t, .470 - P[..., 2])
    end = np.array(E) + (np.array(WRI) - np.array(E)) * .92; arm = su(cap(ax, S, E, .058, .050), cap(ax, E, tuple(end), .050, .037), .025)
    if o.get('short'): m = np.array(S) * .38 + np.array(E) * .62; arm = np.maximum(cap(ax, S, tuple(m), .062, .060), (ax - v(*m)) @ v(*((np.array(E) - np.array(S)) / np.linalg.norm(np.array(E) - np.array(S)))))
    arm = arm + np.exp(-(ln(ax - v(*E)) / .08) ** 2) * .004 * np.sin(P[..., 2] * 130 + 2 * noise(P, 25, 7)); t = su(t, arm, .035); b = np.exp(-((P[..., 2] - .60) / .10) ** 2); t = t + b * .005 * np.sin(P[..., 2] * 85 + 4 * noise(P, 10, 11)) + fold(.003, 22, 12); f.add('top', np.maximum(t, P[..., 2] - (N[2] - .012 + .10 * (N[0] + .02 - P[..., 0]))))
    if o['arms'] == 'bag': f.add('bag', B.box(P, (-.250, .262, .215), (.120, .030, .125), .02) - .003 * noise(P, 30, 51)); f.add('bag', np.abs(ln(np.stack([P[..., 0] + .250, (P[..., 1] - .250), (P[..., 2] - .34) * .55], -1)) - .075) * 1.0 + np.maximum(0, np.abs(P[..., 1] - .250) - .006) + np.maximum(0, .33 - P[..., 2]) - .006)
    if o['arms'] == 'phone': f.add('phones', B.box(P, (-.060, 0, .905), (.006, .036, .072), .005, -35))
    if o.get('hat') == 'helmet':      # a full helmet with its visor
        x, y, z = B.SKULL; q = ell(P, (x - .004, 0, z + .022), (.142, .122, .146)); f.add('hat', np.maximum(q, (z - .095) - P[..., 2])); f.add('phones', np.maximum(ell(P, (x + .006, 0, z + .022), (.143, .118, .138)), np.maximum(np.abs(P[..., 2] - z - .008) - .042, x + .03 - P[..., 0])))
    return ax, w, S, E, WRI
B.limbs = limbs; M.LO, M.HI = np.array([-.60, -.42, FLOOR - .02], F), np.array([.06, .42, 1.40], F)
def thin(V, T, n):
    me = bpy.data.meshes.new('p'); me.from_pydata(V.tolist(), [], T.tolist()); ob = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, n / len(T)); d.use_collapse_triangulate = True; out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    v_ = np.empty(len(out.vertices) * 3, F); out.vertices.foreach_get('co', v_); t = np.array([list(p.vertices) for p in out.polygons if len(p.vertices) == 3]); return v_.reshape(-1, 3), t
class Person:
    """ready made: three shapes, each its corners, faces, normals, colours (as seen) and shade"""
    def __init__(s, name, o, want=(5200, 1500, 340), off=None):
        o = {'belt': 0, 'phones': '#101114', 'bagc': '#444444', **o}; s.name = name; s.lean = 0; s.ready = []; ride = o.get('ride'); keep = B.CHEST, B.NECK, B.SKULL, M.HI, M.LO
        if ride: e = ride[4]; B.CHEST, B.NECK, B.SKULL = (keep[0][0] + e * .6, 0, keep[0][2]), (keep[1][0] + e, 0, keep[1][2]), (keep[2][0] + e, 0, keep[2][2]); M.LO, M.HI = np.array([-.60, -.46, min(FLOOR, ride[3][2]) - .02], F), np.array([.60, .46, 1.40], F)
        V, T = M.mesh(o, .0085 if not ride else .0105); flag = lambda v_: np.full(len(v_), 32)
        for k, n in enumerate(want):
            v_, t = thin(V, T, n)
            if k < 2: v_ = M.onto(v_, o, None)
            N = M.steep(v_, o, .004 if k < 2 else .012); N /= np.maximum(1e-6, np.linalg.norm(N, axis=1, keepdims=True)); f = np.cross(v_[t[:, 1]] - v_[t[:, 0]], v_[t[:, 2]] - v_[t[:, 0]]); t = t[:, ::-1] if ((f * N[t[:, 0]]).sum(1) > 0).mean() < .5 else t
            c = M.look(v_ if k < 2 else v_ - N * .002, N, o); c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); g = flag(v_)
            if not ride:      # what swings when they walk (life.js): 64 and 96 the legs, 110 and 118 the arms
                y, z = v_[:, 1], v_[:, 2]; low = z < (.13 if o.get('kurta') else .50 if o.get('legs') != 'skirt' else FLOOR + .05); g[low & (y >= 0)] = 64; g[low & (y < 0)] = 96
                if o['arms'] == 'down': a_ = (np.abs(y) > .175 * o.get('wide', 1)) & (z > .30) & (z < .84); g[a_ & (y > 0)] = 110; g[a_ & (y < 0)] = 118
            s.ready.append((v_ + off if off is not None else v_ - np.array([-.30, 0, FLOOR], F), t, N, c, g))
        B.CHEST, B.NECK, B.SKULL, M.HI, M.LO = keep
ALL = [(lambda n=n, o=o: Person(n, o)) for n, o in WHO.items()]
