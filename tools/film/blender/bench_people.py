"""Kaji and the baby on the bench (bench.py): skin, eyes, clothes and hair, from the points worked out before: bench_act.py -> dress.py (DRESS), swaddle.py -> baby.py (HELD)."""
import os, math, numpy as np, bpy; from stage import *; import stage, hair, flesh, baby; from bench_act import *; from scipy.spatial import cKDTree
E_ = os.environ.get; D = np.load(E_('DRESS', '/tmp/dressF.npz')); D = {k: D[k] for k in D.files}; BW = np.load(E_('HELD', '/tmp/held.npz')); K = Kaji(); f = K.f; DARK = E_('CLAY')
def sub(o, n=1): u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = n; return o
def fabric(name, a, b, weave=900, rough=.9, sheen=.25, depth=.0005, uv=False, twill=0., wear=.35, stain=0.):
    """threads crossing (twill: laid diagonally), the colour a little uneven, paler where it is rubbed"""
    m, N, L, p = nodes(name); co = N.new('ShaderNodeTexCoord'); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'cut'; base = co.outputs['UV'] if uv else at.outputs['Vector']; n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 7; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .65; L.new(base, n.inputs['Vector']); rr = N.new('ShaderNodeMapRange'); rr.inputs[1].default_value, rr.inputs[2].default_value = .3, .7; L.new(n.outputs[0], rr.inputs[0]); r = N.new('ShaderNodeMix'); r.data_type = 'RGBA'; r.inputs[6].default_value, r.inputs[7].default_value = lin(a), lin(b); L.new(rr.outputs[0], r.inputs['Factor']); w = []
    for rot in ((0, 0, .02 + twill), (0, 0, math.pi / 2 + .02)):
        q = N.new('ShaderNodeMapping'); q.inputs['Rotation'].default_value = rot if uv else (rot[2], 0, 0); L.new(base, q.inputs['Vector']); x = N.new('ShaderNodeTexWave'); x.bands_direction = 'X' if uv else 'Z'; x.inputs['Scale'].default_value = weave; x.inputs['Distortion'].default_value = .8; x.inputs['Detail'].default_value = 1; x.inputs['Detail Scale'].default_value = 2; L.new(q.outputs[0], x.inputs['Vector']); w.append(x.outputs['Fac'])
    k = N.new('ShaderNodeMath'); k.operation = 'MAXIMUM'; L.new(w[0], k.inputs[0]); L.new(w[1], k.inputs[1]); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .45; bp.inputs['Distance'].default_value = depth; L.new(k.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], p.inputs['Normal']); hs = N.new('ShaderNodeMix'); hs.data_type = 'RGBA'; hs.blend_type = 'MULTIPLY'; hs.inputs['Factor'].default_value = wear; L.new(r.outputs[2], hs.inputs[6]); L.new(k.outputs[0], hs.inputs[7]); L.new(hs.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = sheen; p.inputs['Sheen Roughness'].default_value = .35; p.inputs['Specular IOR Level'].default_value = .25; return m
def cloth(name, tr, F, cut, m, thick):
    o = mesh(name, tr[0], F, m); a = o.data.attributes.new('cut', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.asarray(cut, np.float32).ravel()); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 1; return sub(o)
jk = cloth('jacket', D['jacket'], D['jf'], D['jr'], fabric('canvas', '#5f6147', '#4c4e38', 760, .88, .18, .0004, twill=.6), .0020); tr = cloth('trousers', D['trousers'], D['tf'], D['trousers'][0], fabric('twill', '#3f3c38', '#4c4741', 900, .85, .2, .0003), .0014); st = cloth('shirt', D['shirt'], D['sf'], D['shirt'][0], fabric('jersey', '#a39b8c', '#8f8779', 1200, .9, .25, .00025), .0008)
wrap = mesh('wrap', BW['V'], BW['F'], fabric('blanket', '#d9ccb2', '#c6b798', 420, .95, .5, .0008, uv=True), True, np.c_[BW['Q'] * .5, BW['A'] * .085]); s = wrap.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0016; sub(wrap)
# ---------- Kaji: skin, eyes, hair
KH = kaji_head(f, K.L); skin = flesh.skin('kaji', '#9c6b4a'); body = mesh('body', f.V, K.F, skin); flesh.keep(body, f.V, **KH['marks']); sub(body); ext, inn = f.group['eye_exteriors'] > .5, f.group['eye_interiors'] > .5
def eyeball():
    m, N, L, p = nodes('eyeball'); fac = lambda n: (lambda a: (setattr(a, 'attribute_name', n), a.outputs['Fac'])[1])(N.new('ShaderNodeAttribute')); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'polar'; no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9; no.inputs['Detail'].default_value = 5; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (5.5, .7, 1); L.new(at.outputs['Vector'], mp.inputs['Vector']); L.new(mp.outputs[0], no.inputs['Vector']); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .32, .72; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = lin('#2c180c'), lin('#7a4a26'); L.new(no.outputs[0], r.inputs[0])
    def mix(f_, a, b):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(f_, x.inputs['Factor'])
        for q, v in ((x.inputs[6], a), (x.inputs[7], b)): L.new(v, q) if hasattr(v, 'links') else setattr(q, 'default_value', v)
        return x.outputs[2]
    L.new(mix(fac('pupil'), mix(fac('limb'), mix(fac('iris'), lin('#d3c5b8'), r.outputs[0]), lin('#1a0f0a')), (.002, .002, .002, 1)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = .4; p.inputs['Subsurface Weight'].default_value = .25; p.inputs['Subsurface Scale'].default_value = .0015; return m
eyes = mesh('eyes', f.V, f.F[inn[f.F].all(1)], eyeball()); ir, pu = f.group['irises'], f.group['pupils']; pol = np.zeros((len(f.V), 3), np.float32); limb = np.zeros(len(f.V))
for q in ('left', 'right'):
    i = np.where(inn & (np.linalg.norm(f.V - f.J[f.id[q + '_eye']], axis=1) < .02))[0]; c = f.V[i][pu[i] > .5].mean(0); d = f.V[i] - c; r = np.hypot(d[:, 1], d[:, 2]); R = r[ir[i] > .5].max(); pol[i, 0] = np.arctan2(d[:, 2], d[:, 1]); pol[i, 1] = r / R; limb[i] = np.exp(-((r / R - 1) / .10) ** 2) * .8
for n, v in (('iris', ir), ('pupil', pu), ('limb', limb)): a = eyes.data.attributes.new(n, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(v, np.float32))
a = eyes.data.attributes.new('polar', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', pol.ravel()); sub(eyes)
cm, N_, L_, _ = nodes('cornea'); T = N_.new('ShaderNodeBsdfTransparent'); G = N_.new('ShaderNodeBsdfGlossy'); G.inputs['Roughness'].default_value = .02; fr = N_.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.42; mx = N_.new('ShaderNodeMixShader'); L_.new(fr.outputs[0], mx.inputs[0]); L_.new(T.outputs[0], mx.inputs[1]); L_.new(G.outputs[0], mx.inputs[2]); L_.new(mx.outputs[0], N_['Material Output'].inputs['Surface']); cornea = sub(mesh('cornea', f.V, f.F[ext[f.F].all(1)], cm)); cornea.visible_shadow = False
black = hair.paint('black', 1., .12, .30); lashm = nodes('lash'); lashm[3].inputs['Base Color'].default_value = (.004, .003, .003, 1); lashm[3].inputs['Roughness'].default_value = .5; HAIR = []; head = f.id['head']; rest = f.V.copy()
for n in ('hair', 'brow', 'beard', 'lash'): P, R = KH[n]; o = hair.strands(n, P, R, lashm[0] if n == 'lash' else black); HAIR.append((o, P, n))
tree = cKDTree(rest[K.keep]); NEAR = {}
for o, P, n in HAIR:
    if n != 'hair': d, i = tree.query(P[:, 0], k=4); w = 1 / (d + 1e-4); NEAR[n] = K.keep[i], (w / w.sum(1, keepdims=True))[..., None]
# ---------- the baby
P, F, C, CF, marks, bf = baby.head(); bs = flesh.skin('babyskin', '#b67f5d', .8, pores=.3); bh = mesh('babyhead', baby.place(P), F, bs); flesh.keep(bh, P, **marks); sub(bh); knit = fabric('knit', '#a8392f', '#8f3029', 85, .95, .6, .0016); cap = mesh('cap', baby.place(C), CF, knit); a = cap.data.attributes.new('cut', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.stack([0 * C[:, 0], np.arctan2(C[:, 1], C[:, 0] + .03) * .07, C[:, 2]], 1).astype(np.float32).ravel()); s = cap.modifiers.new('s', 'SOLIDIFY'); s.thickness = .0022; s.offset = 1; sub(cap); BABYP = [(bh, baby.place(P)), (cap, baby.place(C)), (wrap, BW['V'])]
# ---------- the man who came for his money: only his shadow lies on them, until he goes
bk = Folk(body=[.9, -1.2], scale=1.03); bv = bk.V + normals(bk.V, bk.F) * .018; yaw = np.arctan2(-BIK[1], -BIK[0]); arms = {}; [arms.update({q + '_arm': about((1, 0, 0), a)}) for q, a in (('left', -38), ('right', 38))]; bv = bk.pose(arms) + normals(bk.V, bk.F) * .016; bv = bv @ about((0, 0, 1), np.degrees(yaw)).T; man = mesh('man', bv, bk.F, nodes('man')[0]); man.visible_camera = False; man.visible_glossy = False
def eyes_at(t): _, G = K.pose(t); return (f.O[f.id['left_eye']] + f.O[f.id['right_eye']]) / 2, f.R[head]
def at(t):
    i = min(len(D['jacket']) - 1, int(round(t * 24))); V, G = K.pose(i / 24); rows(jk, D['jacket'][i]); rows(tr, D['trousers'][i]); rows(st, D['shirt'][i]); [rows(o, V) for o in (body, eyes, cornea)]; R, O = f.R[head], f.O[head]; sh = f.base + K.last
    for o, P, n in HAIR:
        Q = P if n == 'hair' else P + ((K.last[NEAR[n][0]]) * NEAR[n][1]).sum(1)[:, None]; Q = (Q - f.J[head]) @ R.T + O; o.data.position_data.foreach_set('vector', Q.astype(np.float32).ravel()); o.data.update_tag()
    go = max(0, t - 6.75); d = .55 * go * go if go < 1 else .55 + 1.1 * (go - 1); man.location = (BIK[0] - d * .75, BIK[1] + d * .95, .012 * abs(math.sin(go * 5.2)))
    br = .004 * math.sin(t * 2 * math.pi / 3.6) + .0012 * math.sin(t * 5.1)
    for o, q in BABYP: o.location = (0, 0, br)
