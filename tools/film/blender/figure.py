"""Draws a Person (person.py) in Blender: skin with what age and work did to it, eyes, teeth, hair, nails, clothes, and the small things they wear."""
import math, os, numpy as np, bpy; from stage import *; import stage, hair, flesh, wardrobe; from person import *; from scipy.interpolate import griddata; from scipy.ndimage import gaussian_filter
MAT = {}
def once(k, make):
    if k not in MAT: MAT[k] = make()
    return MAT[k]
LIGHT = [False]      # (far figures: no finer mesh)
def sub(o, n=1):
    if LIGHT[0]: return o
    u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = n; u.use_limit_surface = not any(m.type == 'SOLIDIFY' for m in o.modifiers); return o      # (clothes: the exact surface would take a gigabyte a garment)
def M(N, L, op, a, b=0., c=None):
    x = N.new('ShaderNodeMath'); x.operation = op; [L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v) for i, v in enumerate((a, b) if c is None else (a, b, c))]; return x.outputs[0]
def mixc(N, L, f, a, b, mode='MIX'):
    x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
    for q, v in ((x.inputs['Factor'], f), (x.inputs[6], a), (x.inputs[7], b)): L.new(v, q) if hasattr(v, 'links') else setattr(q, 'default_value', v)
    return x.outputs[2]
def fac(N, n, out='Fac'): a = N.new('ShaderNodeAttribute'); a.attribute_name = n; return a.outputs[out]
def noise(N, L, v, s, d=3, r=.5, dist=0.): n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = s; n.inputs['Detail'].default_value = d; n.inputs['Roughness'].default_value = r; n.inputs['Distortion'].default_value = dist; L.new(v, n.inputs['Vector']); return n.outputs[0]
# ---------- cloth
KNOWN = dict(twill=(900, .85, .2, .0003, .5), canvas=(760, .88, .18, .0004, .6), jersey=(1200, .9, .25, .00025, 0), poplin=(1500, .75, .12, .00015, 0), wool=(620, .93, .5, .0005, .7), velvet=(1500, .85, .35, .0002, 0), cotton=(1100, .85, .25, .0003, 0), weave=(700, .7, .3, .0004, 0), plaid=(420, .95, .5, .0008, .75), check=(900, .88, .2, .0003, 0), nomex=(820, .72, .15, .0003, .7), leather=(300, .5, .05, .0008, 0))
def stuff(kind, a, b, *more):
    """threads crossing, the colour uneven and paler where it is rubbed, small creases that stay in the cloth; checks and woven borders where the kind has them"""
    if kind == 'knit': return knit(a, b)
    weave, rough, sheen, depth, twill = KNOWN[kind]; m, N, L, p = nodes(kind); q = lambda *a_: M(N, L, *a_); at = fac(N, 'cut', 'Vector'); se = N.new('ShaderNodeSeparateXYZ'); L.new(at, se.inputs[0]); X, Y, Z = se.outputs; around = q('ADD', Y, q('MULTIPLY', X, 0. if kind in ('plaid', 'weave') else .6)); un = noise(N, L, at, 7, 9, .65); rr = N.new('ShaderNodeMapRange'); rr.inputs[1].default_value, rr.inputs[2].default_value = .3, .7; L.new(un, rr.inputs[0]); col = mixc(N, L, rr.outputs[0], lin(a), lin(b))
    if kind in ('plaid', 'check'):
        s = .058 if kind == 'plaid' else .021; b1 = lambda c, w, o: q('LESS_THAN', q('FRACT', q('ADD', q('DIVIDE', c, s), o)), w); col = mixc(N, L, q('MULTIPLY', b1(around, .42, 0), .55), col, lin(more[0] if kind == 'check' else b)); col = mixc(N, L, q('MULTIPLY', b1(Z, .42, .1), .55), col, lin(more[0] if kind == 'check' else b)); col = mixc(N, L, q('MULTIPLY', q('MAXIMUM', b1(around, .045, .3), b1(Z, .045, .4)), .75), col, lin(more[-1]))
    if kind == 'weave': col = mixc(N, L, q('MULTIPLY', fac(N, 'rim'), q('GREATER_THAN', q('SINE', q('MULTIPLY', q('ADD', around, Z), 700.)), -.35)), col, lin(more[0]))
    if kind == 'nomex':      # a red band across the chest and round the arms, and one down each side of the collar
        d_ = q('ADD', Z, q('MULTIPLY', q('MAXIMUM', q('SUBTRACT', q('ABSOLUTE', Y), .19), 0.), .2)); col = mixc(N, L, q('LESS_THAN', q('ABSOLUTE', q('SUBTRACT', d_, 1.235)), .032), col, lin(more[0])); col = mixc(N, L, q('LESS_THAN', q('ABSOLUTE', q('SUBTRACT', d_, 1.187)), .005), col, lin('#26262a'))
    w = []
    for co, k in ((around, 0), (Z, 1)): f = q('ADD', q('MULTIPLY', co, weave * 6.283), q('MULTIPLY', (Z, around)[k], weave * 6.283 * twill)); w.append(q('ABSOLUTE', q('SINE', q('ADD', q('MULTIPLY', f, .5), q('MULTIPLY', noise(N, L, at, 90, 2), 2.)))))
    h = q('MAXIMUM', *w) if kind != 'leather' else q('SUBTRACT', 1., q('MULTIPLY', q('ABSOLUTE', q('SUBTRACT', noise(N, L, at, 240, 6, .7), .5)), 3.)); cr = q('ABSOLUTE', q('SUBTRACT', noise(N, L, at, 21, 6, .6, 1.2), .5)); b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .5 if kind not in ('wool', 'velvet') else .25; b2.inputs['Distance'].default_value = .0035; L.new(cr, b2.inputs['Height']); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .45; bp.inputs['Distance'].default_value = depth; L.new(h, bp.inputs['Height']); L.new(b2.outputs[0], bp.inputs['Normal']); L.new(bp.outputs[0], p.inputs['Normal'])
    dirt = q('MULTIPLY', q('GREATER_THAN', noise(N, L, at, 11, 8, .7), .60), .16); col = mixc(N, L, dirt, col, lin('#3a3128')) if kind in ('canvas',) else col; col = mixc(N, L, .22, col, h, 'MULTIPLY'); L.new(col, p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = sheen; p.inputs['Sheen Roughness'].default_value = .35; p.inputs['Specular IOR Level'].default_value = .25 if kind != 'leather' else .5; return m
def knit(col, dark, wide=.0038, tall=.0030, rib=0.):
    m, N, L, p = nodes('knit'); at = fac(N, 'cut', 'Vector'); se = N.new('ShaderNodeSeparateXYZ'); L.new(at, se.inputs[0]); q = lambda *a: M(N, L, *a); rnd = q('ADD', se.outputs[1], q('MULTIPLY', se.outputs[0], .55)); wob = q('MULTIPLY', q('SUBTRACT', noise(N, L, at, 60), .5), .35); f = q('MULTIPLY', q('ABSOLUTE', q('SUBTRACT', q('FRACT', q('ADD', q('DIVIDE', rnd, wide), wob)), .5)), 2.); ph = q('ADD', q('ADD', q('DIVIDE', se.outputs[2], tall), q('MULTIPLY', f, -.62)), wob); s_ = q('POWER', q('ABSOLUTE', q('SINE', q('MULTIPLY', ph, math.pi))), .7); leg = q('SUBTRACT', 1., q('POWER', q('ABSOLUTE', q('SUBTRACT', q('MULTIPLY', f, 2.), 1.)), 2.5)); h = q('MULTIPLY', s_, q('ADD', q('MULTIPLY', leg, .75), .25)); fz = noise(N, L, at, 1500, 3); h2 = q('ADD', h, q('MULTIPLY', fz, .45)); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .8; bp.inputs['Distance'].default_value = .0011; L.new(h2, bp.inputs['Height']); L.new(bp.outputs[0], p.inputs['Normal']); L.new(mixc(N, L, q('MINIMUM', q('ADD', q('ADD', q('MULTIPLY', h, .7), .15), q('MULTIPLY', fz, .4)), 1.), lin(dark), lin(col)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = .95; p.inputs['Sheen Weight'].default_value = .5; p.inputs['Sheen Roughness'].default_value = .4; p.inputs['Specular IOR Level'].default_value = .12; return m
def plain(name, col, rough=.4, metal=0., spec=.5, trans=0.): m, N, L, p = nodes(name); p.inputs['Base Color'].default_value = lin(col); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Specular IOR Level'].default_value = spec; p.inputs['Transmission Weight'].default_value = trans; return m
# ---------- eyes, mouth
def eyeball():
    m, N, L, p = nodes('eyeball'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (5.5, .7, 1); L.new(fac(N, 'polar', 'Vector'), mp.inputs['Vector']); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .32, .72; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = lin('#1f1008'), lin('#6a3c1c'); L.new(noise(N, L, mp.outputs[0], 9, 5), r.inputs[0]); L.new(mixc(N, L, fac(N, 'pupil'), mixc(N, L, fac(N, 'limb'), mixc(N, L, fac(N, 'iris'), lin('#c4bab0'), r.outputs[0]), lin('#1a0f0a')), (.002, .002, .002, 1)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = .4; p.inputs['Subsurface Weight'].default_value = .12; p.inputs['Subsurface Scale'].default_value = .001; p.inputs['Specular IOR Level'].default_value = .08; return m
def corneam():
    m, N, L, _ = nodes('cornea'); T = N.new('ShaderNodeBsdfTransparent'); G = N.new('ShaderNodeBsdfGlossy'); G.inputs['Roughness'].default_value = .02; fr = N.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.42; x = N.new('ShaderNodeMixShader'); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 1.9; mu.use_clamp = True; L.new(fr.outputs[0], mu.inputs[0]); L.new(mu.outputs[0], x.inputs[0]); L.new(T.outputs[0], x.inputs[1]); L.new(G.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs['Surface']); return m
def wetm(name, col, col2, rough, sss):
    m, N, L, p = nodes(name); co = fac(N, 'rest', 'Vector'); L.new(mixc(N, L, noise(N, L, co, 160, 4), lin(col), lin(col2)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Subsurface Weight'].default_value = .5; p.inputs['Subsurface Scale'].default_value = sss; p.inputs['Coat Weight'].default_value = .4; p.inputs['Coat Roughness'].default_value = .12; return m
# ---------- lines of a face, painted as seen from the front (y across, z up)
def lines_image(p, age, n=1536):
    f, L = p.f, p.L; ez, ex = L.ez, L.ex; mz = p.lipz + .004; s = .24; y0, z0 = -s / 2, ez - .15; H = np.zeros((n, n), np.float32); g = lambda y, z: ((y - y0) / s * n, (z - z0) / s * n); rng = np.random.default_rng(p.spec.get('seed', 1)); lip = np.abs(p.base[(f.group['upper_lip'] > .5), 1]).max()
    def stroke(pts, deep, wide):      # pts: (y, z) knots
        pts = np.array(pts, float); t = np.linspace(0, 1, 260); k = np.linspace(0, 1, len(pts)); from_ = np.stack([np.interp(t, k, pts[:, 0]), np.interp(t, k, pts[:, 1])], 1); from_ = np.stack([gaussian_filter(np.pad(from_[:, i], 30, 'reflect', reflect_type='odd'), 14)[30:-30] for i in (0, 1)], 1); fr = np.sin(np.pi * np.clip(t * .94 + .03, 0, 1)) ** .6; w = wide / s * n; r = int(w * 3.2) + 2
        for (y, z), a in zip(from_, fr):
            u, v = g(y, z); i, j = int(u), int(v)
            if not (r < i < n - r and r < j < n - r): continue
            Y, Z = np.meshgrid(np.arange(i - r, i + r + 1), np.arange(j - r, j + r + 1), indexing='ij'); d = np.exp(-((Y - u) ** 2 + (Z - v) ** 2) / (2 * w * w)) * deep * a; H[i - r:i + r + 1, j - r:j + r + 1] = np.maximum(H[i - r:i + r + 1, j - r:j + r + 1], d)
    A = age
    for k in range(4): z = ez + .040 + .0085 * k; stroke([(y, z + .0025 * math.cos(y * 45) + rng.normal(0, .0006)) for y in np.linspace(-.044 + .004 * k, .044 - .004 * k, 7)], .75 * A * (1 - .1 * k), .0008)
    for q in (1, -1):
        for k in range(4): a = (-28, -8, 12, 32)[k]; stroke([(q * (.049 + .003 * (k % 2)), ez + .003 * (1.5 - k)), (q * (.058), ez + .003 * (1.5 - k) - .010 * math.sin(math.radians(a))), (q * .066, ez + .003 * (1.5 - k) - .020 * math.sin(math.radians(a)))], .65 * A, .0006)
        stroke([(q * .017, ez - .012), (q * .030, ez - .0165), (q * .043, ez - .011)], .7 * A + .12 * (A > .02), .0009); stroke([(q * .018, ez - .017), (q * .031, ez - .023), (q * .046, ez - .016)], .4 * A, .0011)
        stroke([(q * .0175, mz + .029), (q * .026, mz + .020), (q * (lip + .006), mz + .004), (q * (lip + .009), mz - .009)], .95 * A + .20 * (A > .02), .0014); stroke([(q * (lip + .001), mz - .003), (q * (lip + .006), mz - .014), (q * (lip + .006), mz - .026)], .75 * A, .0011); stroke([(q * .0065, ez + .014), (q * .0075, ez + .024), (q * .006, ez + .033)], .8 * A, .0008)
        for k in range(3): stroke([(q * (.050 + .006 * k), mz + .026 - .006 * k), (q * (.055 + .006 * k), mz + .008 - .008 * k), (q * (.054 + .005 * k), mz - .010 - .008 * k)], .45 * max(0, A - .35), .0008)
    for k in range(7): stroke([(-.018 + .006 * k, mz + .0085), (-.0175 + .0058 * k, mz + .0035)], .40 * max(0, A - .4), .0005)
    H += .10 * A * np.maximum(0, gaussian_filter(rng.normal(0, 1, (n, n)).astype(np.float32), (1.2, 5)) * 6); im = bpy.data.images.new('lines', n, n, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; a = np.ones((n, n, 4), np.float32); a[..., :3] = np.clip(H.T, 0, 1)[..., None]; im.pixels.foreach_set(a.ravel()); im.pack(); return im, y0, z0, s, H
def skinof(p):
    sp = p.spec; m = flesh.skin('skin ' + p.name, sp['skin'], sp.get('scale', 1.) ** .5, red=sp.get('lipcol', '#9a4633'), pores=sp.get('pores', 1. if not sp.get('female') else .55)); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; old = b.inputs['Normal'].links[0].from_node; q = lambda *a: M(N, L, *a); age = sp.get('age', .12 if not sp.get('female') else .03); rest = fac(N, 'rest', 'Vector'); se = N.new('ShaderNodeSeparateXYZ'); L.new(rest, se.inputs[0]); im, y0, z0, s, H = lines_image(p, age); co = N.new('ShaderNodeCombineXYZ'); L.new(q('DIVIDE', q('SUBTRACT', se.outputs[1], y0), s), co.inputs[0]); L.new(q('DIVIDE', q('SUBTRACT', se.outputs[2], z0), s), co.inputs[1]); ti = N.new('ShaderNodeTexImage'); ti.image = im; ti.extension = 'CLIP'; ti.interpolation = 'Cubic'; L.new(co.outputs[0], ti.inputs[0]); front = q('GREATER_THAN', se.outputs[0], p.L.earx + .03); ln = q('MULTIPLY', ti.outputs[0], front)
    b1 = N.new('ShaderNodeBump'); b1.invert = True; b1.inputs['Strength'].default_value = 1.; b1.inputs['Distance'].default_value = .0016; L.new(ln, b1.inputs['Height']); w = q('POWER', q('ABSOLUTE', q('SINE', q('ADD', q('MULTIPLY', fac(N, 'along'), math.pi / .0021), q('MULTIPLY', noise(N, L, rest, 190), 5.)))), .5); b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .8; b2.inputs['Distance'].default_value = .0007; L.new(q('MULTIPLY', w, fac(N, 'joint')), b2.inputs['Height']); L.new(b1.outputs[0], b2.inputs['Normal']); L.new(b2.outputs[0], old.inputs['Normal'])
    src = b.inputs['Base Color'].links[0].from_socket; c = lin(sp['skin']); col = mixc(N, L, q('MULTIPLY', ln, .30), src, tuple(v * .45 for v in c[:3]) + (1,)); col = mixc(N, L, q('MULTIPLY', fac(N, 'sock'), 1.), col, lin('#7a2a24'))
    if sp.get('female'): col = mixc(N, L, q('MULTIPLY', fac(N, 'lip'), .62), col, lin(sp.get('lipcol', '#9a4a42')))
    if sp.get('shoes', '#2b2622'): st = q('LESS_THAN', se.outputs[2], .108); col = mixc(N, L, st, col, lin(sp.get('shoes', '#2b2622'))); col = mixc(N, L, q('MULTIPLY', st, q('LESS_THAN', se.outputs[2], .022)), col, lin('#d6d0c4'))
    if sp.get('soot'): col = mixc(N, L, q('MULTIPLY', fac(N, 'soot'), q('ADD', .35, q('MULTIPLY', noise(N, L, rest, 90, 7, .7), .9))), col, (.012, .011, .010, 1))
    if sp.get('tika'): col = mixc(N, L, fac(N, 'tika'), col, lin('#a8141a'))
    L.new(col, b.inputs['Base Color']); return m, H, y0, z0, s
# ---------- a person on the stage
class Figure:
    def __init__(s, p, t0, tag='', far=False, bare=False, thin=1):
        """t0: when in the shot their clothes are put on (the pose they mostly have); far: seen small or out of focus"""
        LIGHT[0] = far; s.p, s.far = p, far; f, sp = p.f, p.spec; s.k = p.k; s.H, marks = p.headed(); V = p.base; n = len(V); s.worn = None if bare else wardrobe.wear(p, t0, tag); eyes = f.group['eyes'] > .5; inner = eyes | p.mouth; s.parts = []; sk, H, y0, z0, sz = skinof(p); ez, ex, earx = p.L.ez, p.L.ex, p.L.earx
        # deep lines are in the shape too
        Nn = normals(V, f.F); i = np.clip(((V[:, 1] - y0) / sz * H.shape[0]).astype(int), 0, H.shape[0] - 1); j = np.clip(((V[:, 2] - z0) / sz * H.shape[1]).astype(int), 0, H.shape[1] - 1); hs = gaussian_filter(H, 5)[i, j] * (V[:, 0] > earx + .03) * f.skin * (V[:, 2] > z0) * (V[:, 2] < z0 + sz); s.dent = -Nn * (hs * .0011)[:, None]; s.Nrest = Nn; s.dent += Nn * (.0075 * (V[:, 2] < .112) * (np.abs(V[:, 1]) < .4))[:, None]
        shown = np.ones(n, bool); hand = f.W[:, [f.id[q] for q in f.names if '_hand' in q]].sum(1); fore = hand + f.W[:, [f.id['left_elbow'], f.id['right_elbow']]].sum(1)      # (a palm that looks at the trousers is not under them)
        if s.worn:      # what lies well under cloth is not drawn
            for it in s.worn.items:
                P, F = it['P'], it['F']; F = F[~it['sewn'][F].any(1)]; R = np.vstack([F[:, [a, (a + 1) % 4]] for a in range(4)]); u, c = np.unique(np.sort(R, 1), axis=0, return_counts=True); e = np.unique(u[c == 1]); de = cKDTree(P[e]).query(P)[0]; N_ = normals(s.worn.V0, f.F); V_ = s.worn.V0; from mathutils.bvhtree import BVHTree; bt_ = BVHTree.FromPolygons(P.tolist(), F.tolist()); lay = np.where(f.skin & (V[:, 2] < p.L.ez - .10) & (V_[:, 2] > P[:, 2].min() - .02) & (hand < .25))[0]
                for v_ in lay:      # straight out from the skin: cloth there, and not near its edge
                    if not shown[v_]: continue
                    h_ = bt_.ray_cast(Vector(V_[v_] - N_[v_] * .012), Vector(N_[v_]), .16 if V[v_, 2] < p.L.ez - .30 and fore[v_] < .3 else .034)
                    if h_[0] is not None and de[F[h_[2]]].min() > .026: shown[v_] = False
            for it in s.worn.items:      # and never the arm in a sleeve, however it is lifted
                sv = it['spec'][1].get('sleeve', 1.)
                if it['spec'][0] == 'top':
                    B_ = s.worn.B; t_, r_ = wardrobe.sleeve_of(B_, B_.stand()); shown[B_.k[(t_ > .10) & (t_ < .86 * min(1, sv)) & (r_ < .085) & (sv > 0)]] = False
                    if not it['spec'][1].get('open_'): z_ = B_.stand()[:, 2]; up_ = min(1.28, it['spec'][1].get('slit') or 9, (it['spec'][1].get('vee') or (9,))[0]) - .02; shown[B_.k[(z_ > it['spec'][1].get('hem', .82) + .05) & (z_ < up_) & (r_ > .075) & (np.abs(B_.stand()[:, 1]) < .24)]] = False
            # (a few points alone that a collar happens to stand in front of are no hole in the neck)
            from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
            E_ = np.vstack([f.F[:, [a, (a + 1) % f.F.shape[1]]] for a in range(f.F.shape[1])]); E_ = E_[~shown[E_].any(1)]; lab = connected_components(coo_matrix((np.ones(len(E_)), (E_[:, 0], E_[:, 1])), shape=(n, n)), directed=False)[1]; few = np.bincount(lab, minlength=n)[lab] < 90; few &= V[:, 2] > p.L.ez - .34; shown[few] = True
        s.shown = shown; body = ~inner[f.F].any(1) & shown[f.F].any(1); s.body = mesh(p.name + ' body', V, f.F[body], sk); wr = np.minimum.reduce([np.linalg.norm(V - f.J[f.id[q + '_hand']], axis=1) for q in ('left', 'right')]); s.nails_(marks, V, Nn); flesh.keep(s.body, V, **marks)
        sock = (f.group['mouth_sock'] > .5).astype(float); y, z = V[:, 1], V[:, 2]; fr = V[:, 0] > ex - .01; soot = np.exp(-(((y + .046) / .016) ** 2 + ((z - (p.lipz + .030)) / .012) ** 2)) * fr + .5 * np.exp(-(((y - .058) / .012) ** 2 + ((z - (ez - .025)) / .008) ** 2)); tika = np.clip(1.6 - np.hypot(y, z - (ez + .022)) / .0034, 0, 1) * fr * sp.get('tika', 0)
        for a, v in (('sock', sock), ('lip', marks.get('lip', sock * 0)), ('soot', soot), ('tika', tika), ('along', s.along), ('joint', s.joint)): q = s.body.data.attributes.new(a, 'FLOAT', 'POINT'); q.data.foreach_set('value', v.astype(np.float32))
        sub(s.body); inn, ext = f.group['eye_interiors'] > .5, f.group['eye_exteriors'] > .5; s.eyes = mesh('eyes', V, f.F[inn[f.F].all(1)], once('eyeball', eyeball)); ir, pu = f.group['irises'], f.group['pupils']; pol = np.zeros((n, 3), np.float32); limb = np.zeros(n)
        for q in ('left', 'right'): i = np.where(inn & (np.linalg.norm(V - f.J[f.id[q + '_eye']], axis=1) < .030))[0]; c = V[i][pu[i] > .5].mean(0); d = V[i] - c; r = np.hypot(d[:, 1], d[:, 2]); R = r[ir[i] > .5].max(); pol[i, 0] = np.arctan2(d[:, 2], d[:, 1]); pol[i, 1] = r / R; limb[i] = np.exp(-((r / R - 1) / .10) ** 2) * .8
        for a, v in (('iris', ir), ('pupil', pu), ('limb', limb)): q = s.eyes.data.attributes.new(a, 'FLOAT', 'POINT'); q.data.foreach_set('value', np.asarray(v, np.float32))
        q = s.eyes.data.attributes.new('polar', 'FLOAT_VECTOR', 'POINT'); q.data.foreach_set('vector', pol.ravel()); sub(s.eyes); s.cornea = sub(mesh('cornea', V, f.F[ext[f.F].all(1)], once('cornea', corneam))); s.cornea.visible_shadow = False; s.moving = [s.body, s.eyes, s.cornea]
        for a, mt in (('teeth', ('#e9e2d4', '#ddd3bf', .22, .001)), ('gums', ('#8c3a38', '#7a2e2e', .3, .002)), ('tongue', ('#9a4a48', '#87403f', .38, .003))): g = f.group[a] > .5; o = mesh(a, V, f.F[g[f.F].all(1)], once(a, lambda: wetm(a, *mt))); flesh.keep(o, V); sub(o); s.moving.append(o)
        mats = dict(brown=once('brown', lambda: hair.paint('brown', .87, .55, .30)), dark=once('dark', lambda: hair.paint('dark', .97, .30, .36)), white=once('white', lambda: hair.paint('white', .06, .3, .34, tint='#b9b9bd')), lash=once('lash', lambda: plain('lash', '#0b0807', .6, 0, .03))); s.strands = []; tree = cKDTree(V[f.skin]); ks = np.where(f.skin)[0]
        for kind, P, R, mt in s.H:
            if far and kind in ('hair', 'beard'): P, R = P[::7], R[::7] * 2.4
            if far and kind == 'lash': continue
            if thin > 1 and not far and kind == 'hair': q_ = np.unique(np.r_[np.arange(0, P.shape[1], 2), P.shape[1] - 1]) if P.shape[1] > 9 else np.arange(P.shape[1]); P, R = P[::thin][:, q_], np.asarray(R)[::thin] * thin ** .5 * 1.05 if np.ndim(R) else R      # (seen from further away: fewer hairs, a little thicker)
            o = hair.strands(kind, P, R * s.k, mats[mt]); nb = None
            if kind != 'hair': d, i = tree.query(P[:, 0], k=4); w = 1 / (d + 1e-4); nb = ks[i], (w / w.sum(1, keepdims=True))[..., None]
            s.strands.append((o, P, nb, np.clip((f.J[f.id['head'], 2] + .012 - P[..., 2]) / .10, 0, 1)[..., None] if kind == 'hair' and (sp.get('hair') == 'loosehair' or (isinstance(sp.get('hair'), tuple) and (sp['hair'][0] in ('loose', 'waves') or sp['hair'][1].get('braid')))) else None))
        s.cloth = []
        W_ = s.worn.items if s.worn else []
        for i_, it in enumerate(W_):      # (what lies well under another garment is not drawn either)
            hid = np.zeros(len(it['P']), bool); hidc = hid.copy()
            for o_ in W_[i_ + 1:]:
                if o_['spec'][0] == 'band': continue
                P, F = o_['P'], o_['F'][~o_['sewn'][o_['F']].any(1)]; R = np.vstack([F[:, [a, (a + 1) % 4]] for a in range(4)]); u, c = np.unique(np.sort(R, 1), axis=0, return_counts=True); de = cKDTree(P[np.unique(u[c == 1])]).query(P)[0]; P2 = np.where(o_['sewn'][:, None], 9., P); d, q = cKDTree(P2).query(it['P']); N_ = normals(P, F); g_ = P2[q] - it['P']; h_ = (g_ * N_[q]).sum(1); dc_, qc_ = cKDTree(np.where(o_['sewn'][:, None], 9., o_['C'])).query(it['C']); hidc = hidc | ((dc_ < .022) & (d < .022) & (de[qc_] > (.080 if o_["spec"][1].get("open_") else .024)) & (de[q] > (.080 if o_["spec"][1].get("open_") else .024)) & ~it['sewn']) if o_['spec'][0] == 'top' and it['spec'][0] == 'top' else hidc; hid |= (d < .02) & (de[q] > (.080 if o_["spec"][1].get("open_") else .045)) & (np.linalg.norm(g_ - N_[q] * h_[:, None], axis=1) < .008)
            hid &= ~it['sl']; hid |= it['sl'] if any(q_['spec'][0] == 'top' and q_['spec'][1].get('sleeve', 1.) >= it['spec'][1].get('sleeve', 1.) for q_ in W_[i_ + 1:]) and it['spec'][0] == 'top' and it['spec'][1].get('sleeve', 1.) < .7 else hidc; hid |= hidc      # (a sleeve comes out from under it)
            if hid.any():      # (a few points left over in the middle of what is covered are no window in the jacket)
                from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
                E_ = it['E'][~hid[it['E']].any(1)]; nn_ = len(hid); lab = connected_components(coo_matrix((np.ones(len(E_)), (E_[:, 0], E_[:, 1])), shape=(nn_, nn_)), directed=False)[1]; hid = hid | (np.bincount(lab, minlength=nn_)[lab] < 70) & ~it['sewn']
            s.piece(it, hide=hid)
        s.rigid = []; s.things()
    def piece(s, it, thick=None, hide=None):
        kind = it['spec'][2]; m = once(kind, lambda: stuff(*kind)); o = mesh(s.p.name + ' ' + it['spec'][0], it['P'], it['F'] if hide is None else it['F'][~hide[it['F']].all(1)], m); a = o.data.attributes.new('cut', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', it['C'].astype(np.float32).ravel()); R = np.vstack([it['F'][:, [a, (a + 1) % 4]] for a in range(4)]); u, c = np.unique(np.sort(R, 1), axis=0, return_counts=True); e = np.unique(u[c == 1]); it['edge'] = u[c == 1]; d = cKDTree(it['C'][e]).query(it['C'])[0]; q = o.data.attributes.new('rim', 'FLOAT', 'POINT'); q.data.foreach_set('value', (d < .030).astype(np.float32)); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = thick or {'knit': .0024, 'wool': .0016, 'plaid': .0022, 'leather': .0016, 'canvas': .0014}.get(kind[0], .0010); x.offset = 1; sub(o); s.cloth.append((o, it)); eb = it['edge']; ue = np.unique(eb); mp = np.full(len(it['P']), -1); mp[ue] = np.arange(len(ue)); q_ = mp[eb]; dg = np.bincount(q_.ravel(), minlength=len(ue)) + 1e-9; from scipy.sparse import csr_matrix; it['ed'] = csr_matrix((np.r_[1 / dg[q_[:, 0]], 1 / dg[q_[:, 1]]], (np.r_[q_[:, 0], q_[:, 1]], np.r_[q_[:, 1], q_[:, 0]])), (len(ue), len(ue))), ue; return o
    def nails_(s, marks, rest, N0):
        f = s.p.f; n = len(rest); s.along, s.joint = np.zeros(n), np.zeros(n); red, dk = marks['red'], marks['dark']; s.nails = []; s.nailo = None
        if s.far: return
        for sd in ('left', 'right'):
            J = lambda n_: f.J[f.id[f'{sd}_hand{n_}']]; al = unit(J('_middle_1') - J('')); lat = unit(J('_index_1') - J('_pinky_1')); up = unit(np.cross(al, lat)) * (-1 if sd == 'left' else 1); hs = np.where(f.group[sd + '_hand'] > .3)[0]
            for n_, wd in (('thumb', .0076), ('index', .0062), ('middle', .0066), ('ring', .0061), ('pinky', .0051)):
                a_, b_ = J(f'_{n_}_3'), J(f'_{n_}_4'); d = unit(b_ - a_); bk = up if n_ != 'thumb' else unit(.35 * up + .94 * lat); bk = unit(bk - d * (bk @ d)); la = np.cross(d, bk); q = rest[hs] - a_; loc = np.c_[q @ la, q @ d, q @ bk]; ok = (np.abs(loc[:, 0]) < .012) & (loc[:, 1] > -.006) & (loc[:, 1] < .05) & (N0[hs] @ bk > .15); end = loc[(np.abs(loc[:, 0]) < .012) & (np.abs(loc[:, 2]) < .02) & (loc[:, 1] < .05)][:, 1].max(); u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 9), indexing='ij'); x = u * wd * (1 - .25 * np.clip(.3 - v, 0, 1) - .10 * np.clip(v - .8, 0, 1)); y = end - .0135 * (wd / .0062) ** .7 + v * .0132 * (wd / .0062) ** .7 - .0016 * u ** 2 * (v > .8) + .0022 * u ** 2 * np.clip(.25 - v, 0, 1) * 4
                try: h = griddata(loc[ok][:, :2], loc[ok][:, 2], (x, np.minimum(y, end - .003)), 'linear'); h0 = np.nanmean(h[3:6], 0); h0 = np.interp(np.arange(9), np.where(~np.isnan(h0))[0], h0[~np.isnan(h0)]); z = np.polyval(np.polyfit(v[0], h0, 2), v) + .0005 - .30 * wd * np.abs(u) ** 2.4; pts = a_ + x[..., None] * la + y[..., None] * d + z[..., None] * bk; s.nails.append((f.id[f'{sd}_hand_{n_}_3'], pts.reshape(-1, 3) - a_, v.ravel()))
                except Exception as e: print('no nail', n_, e)
                for k_ in (1, 2, 3): c_ = J(f'_{n_}_{k_}') + bk * .008; e = np.exp(-(np.linalg.norm(rest - c_, axis=1) / (.012 if k_ == 1 else .009)) ** 2); o_ = rest - J(f'_{n_}_{k_}'); dd = unit(J(f'_{n_}_{min(4, k_ + 1)}') - J(f'_{n_}_{k_}')); e2 = np.exp(-((o_ @ dd) / .0055) ** 2) * (np.linalg.norm(o_ - np.outer(o_ @ dd, dd), axis=1) < .014) * np.clip(N0 @ bk, 0, 1) * (1. if k_ > 1 else .35); bt = e2 > s.joint; s.joint[bt] = e2[bt]; nr = np.linalg.norm(o_, axis=1) < .02; s.along[nr] = (o_ @ dd)[nr]; red[:] = np.maximum(red, .6 * e); dk[:] = np.maximum(dk, .25 * e * (1 - .6 * bool(s.p.spec.get('female'))))
        if s.p.spec.get('female'): s.joint *= .5
        if not s.nails: return
        def nm(): m, N, L, p = nodes('nail'); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = lin('#b07f66'); r.color_ramp.elements[1].color = lin('#c4a78f'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .90, .95; L.new(fac(N, 'tip'), r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .34; p.inputs['Subsurface Weight'].default_value = .4; p.inputs['Subsurface Scale'].default_value = .001; return m
        i = np.arange(81).reshape(9, 9); q = np.c_[i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()]; s.nailo = mesh('nails', np.zeros((81 * len(s.nails), 3)), np.vstack([q + 81 * k for k in range(len(s.nails))]), once('nail', nm)); a = s.nailo.data.attributes.new('tip', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.concatenate([n_[2] for n_ in s.nails]).astype(np.float32)); x = s.nailo.modifiers.new('s', 'SOLIDIFY'); x.thickness = .0006; x.offset = -1; sub(s.nailo)
    # ---------- the small things they wear: they go with the head
    def fix(s, name, V, F, m, joint='head', smooth=True, sb=0):
        o = mesh(s.p.name + ' ' + name, V, F, m, smooth); sb and sub(o, sb); s.rigid.append((o, np.asarray(V, float), s.p.f.id[joint])); return o
    def tube(s, P, r, n=10, close=False):
        P = np.asarray(P, float); r = np.broadcast_to(r, (len(P),)); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if close else np.gradient(P, axis=0); T = unit(T); u = np.cross(T[0], [0, 0, 1.]); u = np.cross(T[0], [0, 1., 0]) if np.linalg.norm(u) < .1 else u; U = []
        for t in T: u = unit(u - t * (u @ t)); U.append(u)
        U = np.array(U); W = np.cross(T, U); a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = (P[:, None] + (U[:, None] * np.cos(a)[None, :, None] + W[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3); i = np.arange(len(V)).reshape(-1, n); A, B = (i, np.roll(i, -1, 0)) if close else (i[:-1], i[1:]); return V, np.c_[A.ravel(), np.roll(A, -1, 1).ravel(), np.roll(B, -1, 1).ravel(), B.ravel()]
    def things(s):
        p, sp = s.p, s.p.spec; f, L, V = p.f, p.L, p.base; gold = lambda: once('gold', lambda: plain('gold', '#d9a441', .24, 1.)); ez, ex, earx = L.ez, L.ex, L.earx; a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        if sp.get('earring'):
            for q, g in (('left', 1), ('right', -1)):
                E = L.ear[q]; lob = E[E[:, 2] < E[:, 2].min() + .008].mean(0) + [.002, g * .0035, 0]; R = .0115 if sp['earring'] == 'hoop' else .0040; c = lob + [0, 0, -R * .86]; P = c + np.stack([np.cos(a) * R, 0 * a, np.sin(a) * R], 1); s.fix('ring', *s.tube(P, .0011 if R > .005 else .0020, 10, True), gold())
                if R < .005: s.ball(lob + [0, g * .002, -.004], .0042, gold())
        if sp.get('glasses'):
            wire = once('wire', lambda: plain('wire', '#3a3430', .3, 1.)); zc = ez - .004; bx = V[f.skin & (np.abs(V[:, 1]) < .004) & (np.abs(V[:, 2] - ez) < .006)][:, 0].max(); gx = max(bx + .003, ex + .014)
            for g in (1, -1):
                P = np.stack([gx - .004 * np.abs(np.cos(a)) * (np.cos(a) * g > 0) + 0 * a, g * .0325 + .0235 * np.cos(a), zc + .0205 * np.sin(a)], 1); s.fix('rim', *s.tube(P, .00075, 8, True), wire); E = L.ear['left' if g > 0 else 'right']; tp = E[np.argmax(E[:, 2])]; s.fix('arm', *s.tube([P[np.argmax(P[:, 1] * g)], [gx - .02, g * .066, zc + .004], [earx + .01, g * (abs(tp[1]) - .003), zc + .008], [earx - .012, g * (abs(tp[1]) - .006), zc - .004]], .0008, 8), wire); gl = once('glass', corneam); c = P.mean(0); vv = np.vstack([c, P]); s.fix('lens', vv, np.array([[0, k + 1, (k + 1) % 40 + 1, 0] for k in range(40)])[:, :3], gl).visible_shadow = False
            s.fix('bridge', *s.tube([[gx, .009, zc + .003], [bx + .003, 0, zc + .006], [gx, -.009, zc + .003]], .0009, 8), wire)
        if sp.get('topi'): s.topi(sp['topi'])
        if sp.get('helmet'): s.helmet(*sp['helmet'])
        if sp.get('nosestud'): k = np.where(f.skin & (f.group['nose_region'] > .3) & (np.abs(V[:, 2] - ez + .040) < .008))[0]; k = k[V[k, 1].argmax()]; s.ball(V[k] + s.Nrest[k] * .0008 + [.003, 0, .002], .0014, once('gold', lambda: plain('gold', '#d9a441', .22, 1.)))
        if sp.get('tie') and s.worn: s.tie(sp['tie'])
        if s.worn: s.buttons()
        if sp.get('headphones'): s.headphones()
    def ball(s, c, r, m, joint='head'): a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 16, endpoint=False), np.linspace(0, np.pi, 9), indexing='ij'); P = np.asarray(c) + r * np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), np.cos(b)], -1).reshape(-1, 3); i = np.arange(len(P)).reshape(16, 9); s.fix('ball', P, np.c_[i[:, :-1].ravel(), np.roll(i, -1, 0)[:, :-1].ravel(), np.roll(i, -1, 0)[:, 1:].ravel(), i[:, 1:].ravel()], m, joint)
    def helmet(s, col, band):
        """open in front: a painted shell, a stripe over the top, padding inside, a strap under the chin"""
        p = s.p; L, V = p.L, p.base; c = np.array([L.earx + .012, 0, L.ez + .012]); th = np.linspace(-np.pi, np.pi, 97)[:-1]; ph = np.linspace(-1.05, np.pi / 2, 40); R = np.array([.134, .108, .137]); n, m = len(th), len(ph); T, H = np.meshgrid(th, ph)
        X = np.stack([np.cos(H) * np.cos(T), np.cos(H) * np.sin(T), np.sin(H)], -1); X[..., 0] *= 1 + .10 * (X[..., 0] < 0); Q = c + X * R; i = np.arange(m * n).reshape(m, n); F = np.c_[i[:-1].ravel(), np.roll(i[:-1], -1, 1).ravel(), np.roll(i[1:], -1, 1).ravel(), i[1:].ravel()]; mid = Q.reshape(-1, 3)[F].mean(1) - c; front = (mid[:, 0] > .012) & (mid[:, 2] < .048 - .25 * np.maximum(0, np.abs(mid[:, 1]) - .05)) & (np.abs(mid[:, 1]) < .098); F = F[~front]
        def paintm(): m_, N, L_, b = nodes('shell'); q = lambda *a_: M(N, L_, *a_); se = N.new('ShaderNodeSeparateXYZ'); L_.new(fac(N, 'cut', 'Vector'), se.inputs[0]); y = q('ABSOLUTE', se.outputs[1]); L_.new(mixc(N, L_, q('MULTIPLY', q('LESS_THAN', y, .030), q('GREATER_THAN', y, .012)), lin(col), lin(band)), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .22; b.inputs['Coat Weight'].default_value = .8; b.inputs['Coat Roughness'].default_value = .06; return m_
        for nm, k, mt, th_ in (('helmet', 1., once('shell' + col, paintm), .003), ('padding', .955, once('padding', lambda: plain('padding', '#17171a', .9)), .010)):
            P = c + (Q.reshape(-1, 3) - c) * k; u, G = np.unique(F, return_inverse=True); G = G.reshape(-1, 4); X_ = P[u]; e_ = np.vstack([G[:, [a_, (a_ + 1) % 4]] for a_ in range(4)]); ue, ce = np.unique(np.sort(e_, 1), axis=0, return_counts=True); ue = ue[ce == 1]; be = np.unique(ue); dg = np.bincount(ue.ravel(), minlength=len(X_))[:, None] + 1e-9
            for _ in range(14): m__ = np.zeros_like(X_); np.add.at(m__, ue[:, 0], X_[ue[:, 1]]); np.add.at(m__, ue[:, 1], X_[ue[:, 0]]); X_[be] = X_[be] * .5 + (m__ / dg)[be] * .5; d_ = (X_[be] - c) / (R * k); d_[:, 0] /= np.where(d_[:, 0] < 0, 1.10, 1); X_[be] = c + (X_[be] - c) / np.linalg.norm(d_, axis=1)[:, None]
            P = P.copy(); P[u] = X_; o = s.fix(nm, X_, G, mt, sb=1); at = o.data.attributes.new('cut', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', (P[u] - c).astype(np.float32).ravel()); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = th_; x.offset = -1
        chin = V[p.f.skin & (np.abs(V[:, 1]) < .01) & (V[:, 2] < L.ez - .09) & (V[:, 2] > L.ez - .135) & (V[:, 0] > L.earx + .02)]; ch = chin[chin[:, 2].argmin()] - [.012, 0, .004]; s.fix('strap', *s.tube([c + [.0, .098, -.050], ch + [-.018, .045, .018], ch, ch + [-.018, -.045, .018], c + [.0, -.098, -.050]], .0045, 8), once('strap', lambda: plain('strap', '#1c1c1f', .8)))
    def topi(s, kind):
        """a Nepali cap: high at one side, stiff cotton with a woven pattern"""
        p = s.p; L, V = p.L, p.base; sk = V[p.f.skin & (V[:, 2] > L.ez)]; n = 120; a = np.linspace(0, 2 * np.pi, n, endpoint=False); d = np.stack([np.cos(a), np.sin(a)], 1); c = np.array([L.earx - .012, 0.]); base = L.ez + .044 + .006 * np.cos(a); R0 = np.array([((sk[np.abs(sk[:, 2] - b) < .012][:, :2] - c) @ q).max() for q, b in zip(d, base)]); R0 = gaussian_filter(R0, 3, mode='wrap') + .0045; rows_ = []; up = np.linspace(0, 1, 14); top_ = .098 + .016 * np.cos(a - .5) + .012 * np.sin(a)
        for u in up: r = R0 * (1 - .16 * u) * (1 + .010 * np.sin(a * 3 + u * 4) * u); rows_.append(np.c_[c + d * r[:, None], base + top_ * u])
        for u in (.97, .7, .35, .02): r = R0 * .84 * u; rows_.append(np.c_[c + d * r[:, None], base + top_ * (1 - .10 * (1 - u)) - .006 * (1 - u)])
        P = np.vstack(rows_); m = len(rows_); i = np.arange(m * n).reshape(m, n); F = np.c_[i[:-1].ravel(), np.roll(i[:-1], -1, 1).ravel(), np.roll(i[1:], -1, 1).ravel(), i[1:].ravel()]
        def mat():
            m, N, L_, b = nodes('dhaka'); q = lambda *a_: M(N, L_, *a_); se = N.new('ShaderNodeSeparateXYZ'); L_.new(fac(N, 'cut', 'Vector'), se.inputs[0]); x, y = q('DIVIDE', se.outputs[0], .019), q('DIVIDE', se.outputs[1], .017); fx, fy = q('ABSOLUTE', q('SUBTRACT', q('FRACT', x), .5)), q('ABSOLUTE', q('SUBTRACT', q('FRACT', q('ADD', y, q('MULTIPLY', q('FLOOR', x), .5))), .5)); di = q('ADD', fx, fy); st = q('DIVIDE', q('FLOOR', q('MULTIPLY', di, 9.)), 9.); A = ('#a8392f', '#d8cfc0', '#2b2b31', '#d08a7a') if kind == 1 else ('#8c1f24', '#d9c9a8', '#1f2a3a', '#b8873a'); col = mixc(N, L_, q('GREATER_THAN', st, .2), lin(A[0]), lin(A[1])); col = mixc(N, L_, q('GREATER_THAN', st, .32), col, lin(A[2])); col = mixc(N, L_, q('GREATER_THAN', st, .42), col, lin(A[3])); L_.new(mixc(N, L_, .25, col, noise(N, L_, fac(N, 'cut', 'Vector'), 900), 'MULTIPLY'), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .9; b.inputs['Sheen Weight'].default_value = .3; return m
        o = s.fix('topi', P, F, once(f'dhaka{kind}', mat), sb=1); at = o.data.attributes.new('cut', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.c_[np.tile(a * .095, m), np.repeat(np.r_[up * .11, .115, .13, .15, .165], n), np.zeros(m * n)].astype(np.float32).ravel()); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = .0018; x.offset = 1
    def onto(s, top_=1): return next(it for it in s.worn.items if it['spec'][0] == 'top')
    def tie(s, col):
        it = s.onto(); C, P = it['C'], it['P']; front = (C[:, 0] > 0) & ~it['sewn']; zt = P[it['sewn'] & (np.abs(P[:, 1]) < .012) & (P[:, 0] > 0)]; zt = (zt[:, 2].max() - .006) if len(zt) else 1.412; z = np.linspace(zt, 1.02, 46); w = np.where(z > zt - .034, .0085 + .0165 * np.clip((z - zt + .034) / .030, 0, 1), .0130 + .024 * np.clip((zt - .034 - z) / .34, 0, 1)); u = np.linspace(-1, 1, 9); T = cKDTree(P[front]); Q = []; pf = P[front]
        for zz, ww in zip(z, w):
            near = pf[(np.abs(pf[:, 1]) < .02) & (np.abs(pf[:, 2] - zz) < .015)]; x0 = near[:, 0].max() if len(near) else Q[-1][4][0] - .004; kn = .0075 * (zz > zt - .034); Q.append([[x0 + .006 + kn + .0022 * (1 - k * k), k * ww, zz] for k in u])
        Q = np.array(Q); Q[:, :, 0] = gaussian_filter(Q[:, :, 0], (1.6, 0)); i = np.arange(Q.shape[0] * 9).reshape(-1, 9); F = np.c_[i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()]; it2 = s.worn.add(Q.reshape(-1, 3), F, Q.reshape(-1, 3) * 1., ('tie', {}, ('poplin', col, '#1a2348')), np.zeros(Q.size // 3, bool)); s.piece(it2, .003)
    def buttons(s):
        for it in list(s.worn.items):
            kw = it['spec'][1]; 
            if it['spec'][0] != 'top' or not kw.get('slit') or s.far: continue
            C, P = it['C'], it['P']; z = np.arange(min(kw['slit'] - .02, 1.27), kw.get('hem', .82) + .04, -.082); f = (C[:, 0] > 0) & (np.abs(C[:, 1]) < .02) & ~it['sewn']; Q = []
            for zz in z:
                k = np.where(f)[0]; dd = np.linalg.norm(np.c_[C[k, 1] - .009, C[k, 2] - zz], axis=1); dd.min() < .012 and Q.append(k[dd.argmin()])
            if not Q: continue
            Q = np.array(Q); a = np.linspace(0, 2 * np.pi, 12, endpoint=False); N = normals(P, it['F']); vs, fs = [], []
            for n_, k in enumerate(Q): nn = N[k]; u = unit(np.cross(nn, [0, 0, 1.])); w = np.cross(nn, u); c = P[k] + nn * .0026; ring = c + (np.outer(np.cos(a), u) + np.outer(np.sin(a), w)) * .0052; vs += [ring - nn * .0012, ring + nn * .0006, np.array([c + nn * .0002])]; b = n_ * 25; fs += [[b + i, b + (i + 1) % 12, b + 12 + (i + 1) % 12, b + 12 + i] for i in range(12)] + [[b + 12 + i, b + 12 + (i + 1) % 12, b + 24, b + 24] for i in range(12)]
            vs = np.vstack(vs); o = mesh('buttons', vs, np.array(fs), once('button', lambda: plain('button', '#3a332c', .35)), True); s.cloth.append((o, dict(btn=np.repeat(Q, 25), off=vs - P[np.repeat(Q, 25)], of=it, P=vs)))
    def headphones(s):
        """round her neck"""
        f, V = s.p.f, s.p.base; blk = once('phones', lambda: plain('phones', '#17181b', .42)); a = np.linspace(-2.45, 2.45, 40); c = f.J[f.id['neck']]; W = np.vstack([V[f.skin]] + [it['P'] for it in (s.worn.items if s.worn else [])]); ends = []
        for g in (-1, 1): q = W[(W[:, 0] > 0) & (np.hypot(W[:, 1] - g * .056, W[:, 2] - 1.372) < .034)]; ends.append(np.array([q[:, 0].max() - .004, g * .056, 1.372]))
        u = np.clip((np.abs(a) - 1.15) / 1.30, 0, 1); u = u * u * (3 - 2 * u); ring = np.stack([c[0] - .004 - np.cos(a) * .070, np.sin(a) * .083, c[2] + .024 - .010 * np.abs(a)], 1); e_ = np.where(a[:, None] > 0, ends[1], ends[0]); P = ring * (1 - u[:, None]) + (e_ + [-.004, 0, .022]) * u[:, None]
        for i in range(len(P)): q = W[(np.abs(W[:, 1] - P[i, 1]) < .010) & (np.abs(W[:, 2] - P[i, 2]) < .012)]; q = q[q[:, 0] * (1 if P[i, 0] > c[0] else -1) > 0] if len(q) else q; len(q) and P[i, 0] > c[0] + .03 and P.__setitem__((i, 0), max(P[i, 0], q[:, 0].max() + .006))
        sk_ = np.where(f.skin)[0]; bt_ = cKDTree(V[sk_])      # over the shoulders, not through them
        for _ in range(6):
            j_ = sk_[bt_.query(P, k=6)[1]]; h_ = ((P[:, None] - V[j_]) * s.Nrest[j_]).sum(-1).min(1); P = P + unit(s.Nrest[j_].mean(1)) * np.clip(.0125 - h_, 0, .03)[:, None]; P[1:-1] = P[1:-1] * .6 + (P[:-2] + P[2:]) * .2
        s.fix('band', *s.tube(P, .0060, 12), blk, 'spine_3')
        for e in ends:
            g = np.sign(e[1]); ax = unit([.80, -g * .18, .42]); u = unit(np.cross(ax, [0, 0, 1.])); w = np.cross(ax, u); t = np.linspace(0, 2 * np.pi, 40, endpoint=False); c2 = e
            for prof, mm in ((((0, .0), (.030, .0), (.036, .006), (.036, .016), (.031, .021), (0, .021)), blk), (((.018, .020), (.030, .022), (.035, .029), (.030, .036), (.018, .033), (.0, .030)), once('pad', lambda: plain('pad', '#0f0f10', .7)))):
                R = np.vstack([c2 + ax * h * .9 + (np.outer(np.cos(t), u) + np.outer(np.sin(t), w)) * max(r, 1e-4) for r, h in prof]); i = np.arange(len(R)).reshape(len(prof), 40); s.fix('cup', R, np.c_[i[:-1].ravel(), np.roll(i[:-1], -1, 1).ravel(), np.roll(i[1:], -1, 1).ravel(), i[1:].ravel()], mm, 'spine_3', sb=1)
    # ---------- picture by picture
    def at(s, t, A=None):
        p, f = s.p, s.p.f; p.pose(t, A=A); W = p.world; V = p.own_V + np.einsum('nij,nj->ni', f.M, s.dent); [rows(o, W(V)) for o in s.moving]; h = f.id['head']; R, O = f.R[h], f.O[h]; c = f.id['spine_3']; Rc, Oc = f.R[c], f.O[c]
        if s.nailo: rows(s.nailo, W(np.vstack([q @ f.R[j].T + f.O[j] for j, q, _ in s.nails])))
        for o, P, nb, low in s.strands:
            Q = P if nb is None else P + (p.last[nb[0]] * nb[1]).sum(1)[:, None]; X = (Q - f.J[h]) @ R.T + O
            if low is not None: X = X * (1 - low * .8) + ((Q - f.J[c]) @ Rc.T + Oc) * low * .8
            o.data.position_data.foreach_set('vector', W(X.reshape(-1, 3)).astype(np.float32).ravel()); o.data.update_tag()
        for o, it in s.cloth:
            if 'btn' not in it:
                X = s.worn.at(it); A_, e = it['ed']; Y = X[e]
                for _ in range(12): Y = Y * .6 + (A_ @ Y) * .4      # clean edges
                X[e] = Y
                it['now'] = X
        if s.worn: s.worn.over([it for _, it in s.cloth if 'btn' not in it])
        for o, it in s.cloth:
            if 'btn' in it: X = it['of']['now'][it['btn']] + np.einsum('nij,nj->ni', f.M[it['of']['j'][it['btn'], 0]] @ s.worn.inv[it['of']['j'][it['btn'], 0]], it['off'])
            else: X = it['now']
            rows(o, W(X))
        for o, P, j in s.rigid: rows(o, W((P - f.J[j]) @ f.R[j].T + f.O[j]))
        s.head = W(((f.O[f.id['left_eye']] + f.O[f.id['right_eye']]) / 2)[None])[0]
    def hand(s, side='left', out=(.09, 0, -.03)):      # a place in the hand (along the fingers, across, out of the back) and how the hand is turned, in the world
        f = s.p.f; i = f.id[side + '_hand']; m = f.J[f.id[side + '_hand_middle_1']] - f.J[i]; al = unit(m); lat = unit(f.J[f.id[side + '_hand_index_1']] - f.J[f.id[side + '_hand_pinky_1']]); up = unit(np.cross(al, lat)) * (-1 if side == 'left' else 1); lat = np.cross(up, al); B = np.stack([al, lat, up], 1); R = f.R[i] @ B; p, Q = s.p.place; return s.p.world((f.O[i] + R @ np.array(out, float))[None])[0], Q @ R
