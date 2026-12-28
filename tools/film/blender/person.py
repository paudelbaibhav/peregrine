"""Anybody in the films, from a few lines that say who they are (people.py) and what they do (a shot's keys): the GNM body and a face of their own, hair, what age and work did to the skin, clothes worn in the pose of the shot. No Blender here: figure.py draws them.
Lengths in a person's own space are those of a man of 1.71 m; `scale` makes them smaller or taller."""
import os, sys, json, math, hashlib, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cast import *; import hair, tailor, dress; from fabric import Cloth
HERE = os.path.dirname(os.path.abspath(__file__)); LINES = json.load(open(HERE + '/../lines.json')); rx, ry, rz = (lambda a, _x=x: about(_x, a) for x in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
def ease(t, a, b): return float(sm(t, a, b))
def keys(t, K):
    """K: [(when, value, how long it takes), ...], the first is where it starts; values: numbers, points or lists of numbers"""
    v = np.asarray(K[0][1], float)
    for k in K[1:]: v = v + (np.asarray(k[1], float) - v) * ease(t, k[0], k[0] + (k[2] if len(k) > 2 else .5))
    return v
# ---------- hands: where the wrist is, which way the elbow points, which way the fingers point and the back of the hand looks, how each joint is bent, the thumb. For the left; the right is its mirror
def grip(a, b, c, th=(4, 5, 10, 0), sp=3): return [[a + 2 * i, b + 2 * i, c + i] for i in range(4)], th, sp
GRIP = dict(rest=grip(14, 22, 14), flat=grip(4, 8, 5), fist=grip(62, 78, 45, (28, 24, 40, 0), 0), hold=grip(38, 46, 28, (22, 10, 22, 0), 2), glass=grip(34, 40, 26, (30, 4, 16, 0), 4), pinch=grip(44, 40, 20, (36, 14, 24, 0), 3), wheel=grip(52, 66, 34, (26, 18, 34, 0), 1), open=grip(6, 12, 8, (0, -8, 4, 0), 7), point=([[4, 6, 4], [64, 80, 44], [68, 80, 44], [70, 80, 44]], (26, 22, 34, 0), 1))
def arm(w, e=(-.5, .6, -.6), f=(1, 0, 0), b=(0, 0, 1), g='rest'): c, t, s = GRIP[g] if isinstance(g, str) else g; return np.r_[w, e, f, b, np.ravel(c), t, s]
ARMS = dict(down=arm((.035, .235, .835), (-1, .35, 0), (.12, -.04, -1), (.10, 1, .05)), lap=arm((.30, .10, .70), (-.6, 1, -.3), (.8, -.5, -.15), (.1, .1, 1)), belly=arm((.20, .08, 1.02), (-.4, 1, -.3), (.35, -1, .10), (1, .3, .2)), wheel=arm((.40, .19, 1.0), (-.2, 1, -.7), (.35, -.35, .85), (.55, .85, .1), 'wheel'))
def mirror(a): m = a.copy(); m[[1, 4, 7, 10]] *= -1; return m
SOUND = {'ा': 'a', 'आ': 'a', 'ि': 'i', 'ी': 'i', 'इ': 'i', 'ई': 'i', 'े': 'e', 'ै': 'e', 'ए': 'e', 'ऐ': 'e', 'ु': 'u', 'ू': 'u', 'उ': 'u', 'ऊ': 'u', 'ो': 'o', 'ौ': 'o', 'ओ': 'o', 'औ': 'o', 'अ': 'x'}; MOUTH = dict(a=(1., .15, 0), x=(.62, .05, .1), e=(.55, .7, 0), i=(.30, 1., 0), u=(.28, 0, 1.), o=(.60, 0, .85), m=(0, .1, .1), f=(.12, .3, 0))
def syllables(text):
    out = []
    for i, c in enumerate(text):
        if c in SOUND and not (c in 'आइईउऊएऐओऔअ' and False): (out and out[-1] in ('x',) and c not in 'आइईउऊएऐओऔअ' and out.pop()); out.append(SOUND[c])
        elif '\u0915' <= c <= '\u0939': (c in 'पफबभम') and out.append('m'); out.append('x')
        elif c == '\u094d' and out: out.pop()
    return out
def connected(on, F):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; E = np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]); E = E[on[E].all(1)]; n = len(on); l = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), directed=False)[1]; l = l.copy(); l[~on] = -1; return l
class Person:
    def __init__(s, name, spec):
        s.name, s.spec = name, spec; s.k = spec.get('scale', 1.); face = spec.get('face', name); own = lambda n: np.load(f'{HERE}/faces/{n}.npz')['b'] if os.path.exists(f'{HERE}/faces/{n}.npz') else np.load(f'{HERE}/faces/{n}.npy'); s.marks = np.load(f'{HERE}/faces/{face}.npz') if isinstance(face, str) and os.path.exists(f'{HERE}/faces/{face}.npz') else None; fv = own(face) if isinstance(face, str) else np.sum([w * (own(n) if isinstance(n, str) else np.random.default_rng(n).normal(0, 1, 100)) for n, w in face], 0); 
        fv = fv * spec.get('much', 1.); s.f = f = Folk(face=fv, body=spec.get('body', [-.45, -2.0])); s.build(); s.L = L = Look(f); V = f.V; s.rng = np.random.default_rng(int(hashlib.md5(name.encode()).hexdigest()[:8], 16))
        q = f.V.copy(); S = s.shape = {}; near = lambda p: int(np.where(f.skin)[0][np.linalg.norm(q[f.skin] - p, axis=1).argmin()]); eyes = f.group['eyes'] > .5
        def put(n, e, still=True): f.face(e); d = f.V - q; f.V = q.copy(); (still and d.__setitem__(eyes, 0)); S[n] = d
        put('shut', lids(f, L)); lipU, lipL = np.where((f.group['upper_lip'] > .5))[0], np.where(f.group['lower_lip'] > .5)[0]; reg = f.skin & (f.group['lower_lip_region'] + f.group['upper_lip_region'] > .5); cor = [int(np.where(reg)[0][(g * q[reg][:, 1]).argmax()]) for g in (1, -1)]; mid = lambda I, k: int(I[(np.abs(q[I, 1]) * 40 - k * q[I, 0] * 6).argmin()]); u0, l0 = mid(lipU, 1), mid(lipL, 1); mz = q[l0, 2]; chin = near([q[l0, 0], 0, mz - .038]); uq = [near([q[u0, 0] - .004, .017 * g, q[u0, 2]]) for g in (1, -1)]; lq = [near([q[l0, 0] - .005, .016 * g, q[l0, 2]]) for g in (1, -1)]; nose = near([q[f.skin][:, 0].max(), 0, L.ez - .04]); fix = [nose, near([L.ex + .01, .045, L.ez - .03]), near([L.ex + .01, -.045, L.ez - .03])]; jaw = [near([q[chin, 0] - .02, .035 * g, q[chin, 2] - .004]) for g in (1, -1)]; tq = np.where(f.group['teeth'] > .5)[0]; tl = tq[q[tq, 2] < np.median(q[tq, 2])]
        low = ['lower_face']; put('open', solve(f, low, [l0, *lq, chin, *jaw, u0, *uq, *cor], [[-.003, 0, -.0150], [-.0025, 0, -.0125], [-.0025, 0, -.0125], [-.005, 0, -.0140], [-.003, 0, -.0085], [-.003, 0, -.0085], [0, 0, .0010], [0, 0, .0006], [0, 0, .0006], [-.001, -.0012, -.003], [-.001, .0012, -.003]], fix, .25))
        put('wide', solve(f, low, [*cor, u0, l0], [[-.0025, .0050, .0010], [-.0025, -.0050, .0010], [-.001, 0, .0006], [-.001, 0, -.0012]], fix, .3)); put('round', solve(f, low, [*cor, u0, l0], [[.0030, -.0072, 0], [.0030, .0072, 0], [.0050, 0, .0008], [.0055, 0, -.0010]], fix, .3)); ck = [near([L.ex + .006, .040 * g, L.ez - .034]) for g in (1, -1)]
        put('smile', solve(f, low, [*cor, *ck, u0, l0], [[-.0045, .0066, .0068], [-.0045, -.0066, .0068], [.0015, .0008, .0032], [.0015, -.0008, .0032], [-.0016, 0, .0012], [-.0016, 0, .0004]], [nose], .3)); put('down', solve(f, low, [*cor, u0, l0], [[-.0005, .0004, -.0038], [-.0005, -.0004, -.0038], [0, 0, .0002], [.0005, 0, .0008]], fix, .35))
        br = {g: [near([L.ex + .018, .016 * g, L.ez + .020]), near([L.ex + .015, .034 * g, L.ez + .023]), near([L.ex + .004, .052 * g, L.ez + .017])] for g in (1, -1)}; B = lambda a, b, c: solve(f, ['left_eye', 'right_eye'], br[1] + br[-1], [a, b, c] + [[x[0], -x[1], x[2]] for x in (a, b, c)], (), .4); put('sad', B([.0005, -.0014, .0040], [0, 0, .0004], [0, 0, -.0012])); put('frown', B([.0010, -.0030, -.0034], [.0004, -.0014, -.0026], [0, 0, .0006])); put('raise', B([0, 0, .0052], [0, 0, .0062], [0, 0, .0045])); S['squint'] = S['shut'] * .30; put('grin', solve(f, low, [*cor, *ck, u0, *uq, l0, *lq, chin], [[-.0080, .0128, .0092], [-.0080, -.0128, .0092], [.0022, .0020, .0056], [.0022, -.0020, .0056], [-.0014, 0, .0026], [-.0020, .0014, .0034], [-.0020, -.0014, .0034], [-.0010, 0, -.0022], [-.0016, .0014, -.0002], [-.0016, -.0014, -.0002], [-.001, 0, -.0022]], [nose], .12))
        S['smile'] = S['smile'] - .28 * S['open'] * (~eyes)[:, None]; inner = f.group['tongue'] > .5; s.mouth = (f.group['teeth'] > .5) | (f.group['gums'] > .5) | inner; s.jawmove = np.zeros_like(q); lo = np.zeros(len(q), bool)
        for g in ('teeth', 'gums'):      # which row a tooth belongs to: by its whole shape, since the rows overlap
            on = f.group[g] > .5; lab = connected(on, f.F); ids = np.unique(lab[on]); zc = np.array([q[lab == i, 2].mean() for i in ids]); o_ = np.sort(zc); cut_ = (o_[np.diff(o_).argmax()] + o_[np.diff(o_).argmax() + 1]) / 2 if len(o_) > 1 else o_[0]; [lo.__setitem__(lab == i, True) for i, z_ in zip(ids, zc) if z_ < cut_]
        lab = connected(f.group['teeth'] > .5, f.F)      # teeth touch each other
        for i in np.unique(lab[lab >= 0]): k = lab == i; c = q[k].mean(0); r = np.array([-c[1], c[0] - L.ex + .045, 0]); r = r / np.linalg.norm(r); d = (q[k] - c) @ r; q[k] += np.outer(d * .20, r)
        s.jawmove[lo | inner] = [-.004, 0, -.0125]; S['open'][s.mouth] = s.jawmove[s.mouth]; S['grin'][s.mouth] = s.jawmove[s.mouth] * .85; up_ = s.mouth & ~(lo | inner); zt_ = q[up_ & (f.group['teeth'] > .5), 2]; S['grin'][up_] = [.0014, 0, -.0008]; S['grin'][up_, 2] -= np.clip(zt_.max() - q[up_, 2], 0, .02) * .30; S['grin'][up_, 1] += q[up_, 1] * .26      # (the upper row shows, wide; the lower one stays behind the lip)
        ut_ = up_ & (f.group['teeth'] > .5); zb_ = q[ut_, 2].min(); q[ut_, 2] += np.clip(q[ut_, 2] - zb_ - .002, 0, 1) * .45      # (long enough that no dark line shows over them)
        # a smile is the same on both sides and goes up into the cheeks and the lower lids
        sk = np.where(f.skin & (f.group['head'] > .5))[0]; qo = q + S['open']; mi = sk[cKDTree(qo[sk]).query(qo[sk] * [1, -1, 1])[1]]; os.environ.get('SAY') and print('mirror off by mm', np.round(np.percentile(np.linalg.norm(qo[mi] - qo[sk] * [1, -1, 1], axis=1), [50, 90, 99]) * 1000, 2))
        for n in ('smile', 'grin', 'open', 'wide', 'round', 'down'): d = S[n].copy(); d[sk] = (S[n][sk] + S[n][mi] * [1, -1, 1]) / 2; S[n] = d if n != 'open' else S[n]
        # the open smile: the lips part most in the middle and close toward the corners
        gq = q + S['grin']; lU, lD = sk[f.group['upper_lip'][sk] > .5], sk[f.group['lower_lip'][sk] > .5]; dU, dD = cKDTree(gq[lU]).query(gq[sk])[0], cKDTree(gq[lD]).query(gq[sk])[0]; t_ = np.clip(np.abs(gq[sk, 1]) / np.abs(gq[cor, 1]).mean(), 0, 1.2); bow = np.clip(1 - t_ ** 2, 0, 1); pin = np.exp(-((t_ - .88) / .17) ** 2); S['grin'][sk, 2] += (.0030 * bow - .0026 * pin) * np.exp(-(dU / .007) ** 2) * (dU <= dD) - (.0016 * bow - .0024 * pin) * np.exp(-(dD / .007) ** 2) * (dD < dU)
        ay, u, fr = np.abs(q[:, 1]), L.ez - q[:, 2], sm(q[:, 0], L.ex - .030, L.ex - .005) * f.skin; ck_ = np.exp(-((ay - .038) / .017) ** 2 - ((u - .036) / .016) ** 2) * fr; ch = np.zeros_like(q); ch[:, 2] += .0042 * ck_; ch[:, 0] += .0024 * ck_; ch[:, 1] += np.sign(q[:, 1]) * .0010 * ck_
        import cast; Rm = cast.rims(f, L)
        for q_, g in (('left', 1), ('right', -1)): lo_ = Rm[q_][1]; w_ = q[lo_, 1]; mid = (q[Rm[q_][2], 1] + q[Rm[q_][3], 1]) / 2; hf = abs(q[Rm[q_][2], 1] - q[Rm[q_][3], 1]) / 2; d, j = cKDTree(q[lo_]).query(q); bow = np.clip(1 - ((q[lo_][j, 1] - mid) / hf) ** 2, 0, 1) ** .6; k = np.exp(-(d / .0065) ** 2) * bow * f.skin * (q[:, 1] * g > 0); ch[:, 2] += .0019 * k; ch[:, 0] += .0004 * k
        S['cheer'] = ch
        s.base = q; s.lipz = mz
        s.F = f.F; s.dress_()
    def build(s):
        """narrower shoulders and a finer jaw and neck for women (and what a person's own lines ask for); the skeleton goes with the skin"""
        f, sp = s.f, s.spec; fem = sp.get('female', 0); wide, jaw, neck = sp.get('wide', .82 if fem else .955), sp.get('jaw', 1. if s.marks is not None else .915 if fem else 1.), sp.get('neck', .84 if fem else .97); ez = f.J[f.id['left_eye'], 2]; fx = f.J[f.id['head'], 0]
        def w(P): z = P[:, 2]; k = 1 + (wide - 1) * (1 - sm(z, 1.38, 1.44)) + (neck - 1) * sm(z, 1.38, 1.44) * (1 - sm(z, ez - .16, ez - .115)) + (jaw - 1) * sm(z, ez - .16, ez - .115) * (1 - sm(z, ez - .075, ez - .025)); Q = P.copy(); Q[:, 1] *= k; n = (neck - 1) * sm(z, 1.36, 1.44) * (1 - sm(z, ez - .16, ez - .115)); Q[:, 0] += (Q[:, 0] - .0) * n; return Q
        f.V = w(f.V); f.J = w(f.J); thin, slope = sp.get('arm', .84 if fem else .93), sp.get('slope', .024 if fem else .017)
        for q in ('left', 'right'):      # arms not so thick, shoulders that slope
            a, e, h = (f.J[f.id[q + n]] for n in ('_arm', '_elbow', '_hand')); y = f.V[:, 1] * (1 if q == 'left' else -1)
            for p0, p1, k0, k1 in ((a, e, 0, 1), (e, h, 1, 0)): d = p1 - p0; l = np.linalg.norm(d); d = d / l; t = (f.V - p0) @ d / l; r = f.V - p0 - np.outer(t * l, d); on = sm(t, -.15 if k0 == 0 else 0, .15) * (1 - sm(t, .85, 1.0)) * (np.linalg.norm(r, axis=1) < .085) * (y > .12) if k0 == 0 else sm(t, 0, .1) * (1 - sm(t, .7, 1.)) * (np.linalg.norm(r, axis=1) < .075) * (y > .12); f.V -= r * ((1 - thin) * on)[:, None]
        for A in (f.V, f.J): A[:, 2] -= slope * sm(np.abs(A[:, 1]), .05, .165) * sm(A[:, 2], .95, 1.22)
        big = sp.get('eyes', 1.12 if fem else 1.05); tilt = sp.get('slant', 0.)
        big = 1. if s.marks is not None else big
        for q in ('left', 'right'): c = f.J[f.id[q + '_eye']].copy(); r = np.linalg.norm((f.V - c) * [.6, 1, 1], axis=1); k = 1 + (big - 1) * np.exp(-(r / .023) ** 4); turn = np.radians(tilt * (1 if q == 'left' else -1)) * np.exp(-(np.linalg.norm(f.V - c, axis=1) / .024) ** 4); D = (f.V - c) * k[:, None]; cs, sn = np.cos(turn), np.sin(turn); D = np.c_[D[:, 0], D[:, 1] * cs - D[:, 2] * sn, D[:, 1] * sn + D[:, 2] * cs]; f.V = c + D
        nz = sp.get('nose', 1. if s.marks is not None else .86 if fem else 1.); V = f.V; g = np.exp(-(V[:, 1] / .024) ** 4) * sm(V[:, 2], ez - .062, ez - .048) * (1 - sm(V[:, 2], ez - .012, ez + .004)) * sm(V[:, 0], f.J[f.id['left_eye'], 0] - .005, f.J[f.id['left_eye'], 0] + .010); f.V[:, 1] *= 1 + (nz - 1) * g
        if s.marks is not None: import faces; faces.match(f, s.marks, sp.get('near', .9), sp.get('eyeshare', .66), sp.get('long'), sig=sp.get('sig', .026), say=s.name if os.environ.get('SAY') else None)
        be = sp.get('bigeyes', 1.)
        for q in ('left', 'right'):      # (larger eyes, balls and lids together; the skin around gives way)
            if be != 1: c = f.J[f.id[q + '_eye']].copy(); r = np.linalg.norm((f.V - c) * [.6, 1, 1], axis=1); f.V = c + (f.V - c) * (1 + (be - 1) * np.exp(-(r / .024) ** 4))[:, None]
        o = dict(sp.get('own', {})); ez = f.J[f.id['left_eye'], 2]; ex = f.J[f.id['left_eye'], 0]; V = f.V; hx = f.J[f.id['head'], 0]
        if o:      # their own lines, in metres or as a share
            g = lambda n, d=0.: o.get(n, d); y, u = V[:, 1].copy(), ez - V[:, 2]; ay, sg = np.abs(y), np.sign(y); fr = sm(V[:, 0], hx + .015, hx + .05); on = V[:, 2] > ez - .17; bump = lambda y0, u0, sy, su: np.exp(-((ay - y0) / sy) ** 2 - ((u - u0) / su) ** 2) * fr
            head = 1 + (g('head', 1.) - 1) * (1 - sm(u, .05, .13)); chin = 1 + (g('chinw', 1.) - 1) * sm(u, .062, .10) * (1 - sm(u, .135, .16)) * fr; V[:, 1] *= head * chin; f.J[:, 1] *= np.where(f.J[:, 2] > ez - .02, g('head', 1.), 1.)
            V[:, 2] -= g('chinl') * sm(u, .03, .10) * (1 - sm(u, .13, .17)) * fr; tip = np.exp(-(ay / .017) ** 4) * np.exp(-((u - .036) / .014) ** 2) * fr; V[:, 2] -= g('nosel') * tip; V[:, 0] += g('nosep') * tip; V[:, 0] += g('bridge') * np.exp(-(ay / .010) ** 2 - ((u - .008) / .016) ** 2) * fr
            c = bump(.044, .048, .020, .022); V[:, 0] += .6 * g('cheek') * c; V[:, 1] += sg * g('cheek') * c; b = bump(.050, .022, .018, .012); V[:, 0] += .4 * g('bone') * b; V[:, 1] += sg * g('bone') * b; j = bump(.046, .092, .020, .018); V[:, 1] += sg * g('jowl') * j; V[:, 2] -= .8 * g('jowl') * j; V[:, 0] += g('ridge') * bump(.022, -.020, .024, .009); V[:, 0] += g('fore') * bump(0, -.055, .05, .022); V[:, 0] += g('chinf') * bump(0, .100, .024, .017); V[:, 1] += sg * g('jaww') * bump(.046, .078, .022, .026)
            lu, ll = f.group['upper_lip'], f.group['lower_lip']; z0 = V[(lu > .5), 2].min(); V[:, 2] += (V[:, 2] - z0) * (lu + ll) * g('lipt'); V[:, 0] += (lu + ll) * .0025 * g('lipt'); V[:, 1] *= 1 + g('lipw') * np.exp(-((u - .066) / .010) ** 2) * (ay < .045) * fr
        # the neck, as slim as theirs (it stays behind the jaw)
        ez = f.J[f.id['left_eye'], 2]; hx = f.J[f.id['head'], 0]; V = f.V; ring = f.skin & (np.abs(V[:, 2] - ez + .165) < .006) & (np.abs(V[:, 1]) < .09); w_ = np.abs(V[ring, 1]).max(); k_ = min(1.05, sp.get('neckw', .051 if fem else .060) / w_); cx = V[ring, 0].mean(); z = V[:, 2]; on = sm(z, 1.375, 1.445) * (1 - sm(z, ez - .115, ez - .070)) * (1 - sm(V[:, 0], hx + .010, hx + .048) * sm(z, ez - .155, ez - .130)) * (np.abs(V[:, 1]) < .10); V[:, 1] *= 1 + (k_ - 1) * on; V[:, 0] = V[:, 0] + (V[:, 0] - cx) * (k_ - 1) * .7 * on * (1 - sm(z, ez - .155, ez - .10))
        if sp.get('jawline'):      # the skin under the jaw drawn up and back, so the jaw has an edge
            V = f.V; u = ez - V[:, 2]; k = sp['jawline'] * np.exp(-((u - sp.get('jawat', .150)) / .022) ** 2) * sm(V[:, 0], hx - .02, hx + .02) * (np.abs(V[:, 1]) < .075) * f.skin; V[:, 0] -= k * .020 * sm(V[:, 0], hx + .0, hx + .05); V[:, 1] *= 1 - .10 * k
        if sp.get('chinup'):      # less under the chin
            V = f.V; u = ez - V[:, 2]; V[:, 2] += sp['chinup'] * sm(u, .108, .128) * (1 - sm(u, .150, .185)) * sm(V[:, 0], hx - .015, hx + .030) * (np.abs(V[:, 1]) < .08) * f.skin
        if sp.get('eyebig'):      # bigger eyes, after everything else
            for q in ('left', 'right'): c = f.J[f.id[q + '_eye']]; D = f.V - c; r = np.linalg.norm(D, axis=1); k = 1 + (sp['eyebig'] - 1) * np.exp(-(r / .0225) ** 6); f.V = c + D * np.c_[1 + (k - 1) * .5, k, k]
        if sp.get('soft'):      # young skin: no fold under the eye, none from the nose to the mouth
            from scipy.sparse import coo_matrix, diags; import cast; V = f.V; u = ez - V[:, 2]; ay = np.abs(V[:, 1]); E = np.vstack([f.F[:, [i, (i + 1) % 4]] for i in range(4)]); n = len(V); A = coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; A = diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
            Rm = cast.rims(f, cast.Look(f)); pts = np.concatenate([np.r_[Rm[q][0], Rm[q][2], Rm[q][3]] for q in ('left', 'right')]); far = sm(cKDTree(V[pts]).query(V)[0], .0045, .012); lips = np.minimum(1, f.group['upper_lip'] + f.group['lower_lip']); lp = np.where(lips > .3)[0]; away = sm(cKDTree(V[lp]).query(V)[0], .004, .010); nose = 1 - np.exp(-(ay / .0165) ** 6) * sm(u, -.01, .0) * (1 - sm(u, .048, .056)); m = f.skin * sm(V[:, 0], hx + .02, hx + .045) * sm(u, -.004, .006) * (1 - sm(u, .085, .10)) * far * away * nose
            for _ in range(int(sp['soft'])): f.V = f.V + (m * .6)[:, None] * (A @ f.V - f.V)
        if sp.get('lowlid') or sp.get('iris'):      # the lower lid a little higher, a bigger iris: young eyes
            import cast; Rm = cast.rims(f, cast.Look(f)); V = f.V
            for q in ('left', 'right'):
                d, j = cKDTree(V[Rm[q][1]]).query(V); mid = np.abs(V[Rm[q][1]][j, 1] - f.J[f.id[q + '_eye'], 1]); V[:, 2] += sp.get('lowlid', 0.) * np.exp(-(d / .0050) ** 2) * (1 - sm(mid, .006, .017)) * f.skin; V[:, 0] += .25 * sp.get('lowlid', 0.) * np.exp(-(d / .0050) ** 2) * f.skin
                i = np.where((f.group['eye_interiors'] > .5) & (np.linalg.norm(V - f.J[f.id[q + '_eye']], axis=1) < .030))[0]; c = V[i][f.group['pupils'][i] > .5].mean(0); D = V[i] - c; r = np.hypot(D[:, 1], D[:, 2]); R_ = r[f.group['irises'][i] > .5].max(); k = 1 + (sp.get('iris', 1.) - 1) * (1 - sm(r, R_ * 1.05, R_ * 1.9)); k[D[:, 0] < -.012] = 1; V[i, 1:] = c[1:] + D[:, 1:] * k[:, None]; V[i, 0] -= r * r * (k * k - 1) / .025
            for q in ('left', 'right'):      # and no eye through a lid
                c = f.J[f.id[q + '_eye']]; ball = np.where((f.group['eyes'] > .5) & (np.linalg.norm(V - c, axis=1) < .030))[0]; D = V[ball] - c; rb = np.linalg.norm(D, axis=1); sk = np.where(f.skin & (np.linalg.norm(V - c, axis=1) < .024) & (V[:, 0] > c[0]))[0]; E_ = V[sk] - c; rs = np.linalg.norm(E_, axis=1); i = cKDTree(D / rb[:, None]).query(E_ / rs[:, None], k=6)[1]; need = rb[i].max(1) + .0007; os.environ.get('SAY') and print(q, 'lid under the eye by mm', ((need - rs).max() * 1000).round(2), (need > rs).sum()); V[sk] = c + E_ / rs[:, None] * np.maximum(rs, need)[:, None]
        kid = sp.get('child', 0.)      # a child: a big head on a small body, a small nose and chin, round cheeks
        if kid:
            jh = f.J[f.id['head']].copy(); k = lambda z: 1 + .27 * kid * sm(z, jh[2] - .06, jh[2] + .015)
            for A in (f.V, f.J): kk = k(A[:, 2])[:, None]; A[:] = jh + (A - jh) * kk
            ez = f.J[f.id['left_eye'], 2]; V = f.V; z = V[:, 2]; fr = sm(V[:, 0], jh[0] + .02, jh[0] + .06); u = ez - z; low = sm(u, .02, .13); V[:, 2] += .020 * kid * low * sm(z, jh[2] - .07, jh[2] - .03); nzz = np.exp(-(V[:, 1] / .024) ** 4) * sm(u, .012, .035) * (1 - sm(u, .058, .072)) * fr; V[:, 0] -= .0055 * kid * nzz; ck = np.exp(-((np.abs(V[:, 1]) - .042) / .020) ** 2 - ((u - .055) / .024) ** 2) * fr; V[:, 0] += .0015 * kid * ck; V[:, 1] *= 1 - .20 * kid * np.exp(-((u - .083) / .016) ** 2) * (np.abs(V[:, 1]) < .05) * fr
        f.base = f.V.copy()
    # ---------- hair and skin
    def head(s):
        """strands [(which, points, thickness, material)] and the marks on the skin"""
        f, L, V, N, sp = s.f, s.L, s.f.V, s.L.N, s.spec; out = []; style = sp.get('hair', 'short'); K = kaji_head(f, L, sp.get('seed', 5)); marks = K['marks']; gray = sp.get('gray', 0.); lash = K['lash']; w = np.array([1, 1, 1.]); rng = np.random.default_rng(3)
        Tk = None
        if style == 'kaji': P, R = K['hair']; Tk = cKDTree(P[rng.choice(len(P), 700, replace=False), 0]).query(P[:, 0])[1]
        elif isinstance(style, tuple): import style as st; P, R, Tk = getattr(st, style[0])(s, seed=sp.get('seed', 5), **style[1])
        elif style == 'short': P, R = s.crop(**sp.get('cut', {}))
        elif style == 'none': P, R = K['hair'][0][:0], K['hair'][1][:0]
        else: P, R = getattr(s, style)(**sp.get('haircut', {}))
        many = sp.get('strands', 1.); i = rng.random(len(P)) < many; P, R, Tk = P[i], R[i] / max(many, .2) ** .5, Tk[i] if Tk is not None else None
        if gray and Tk is not None: tg = np.random.default_rng(4).random(Tk.max() + 1)[Tk]; g = .38 * tg + .62 * rng.random(len(P)) < gray * (1 + .25 * np.exp(-np.abs(P[:, 0, 0] - L.earx) / .04) * (gray < .8)); out += [('hair', P[~g], R[~g], 'dark'), ('hair', P[g], R[g] * 1.05, 'white')]; P = P[:0]; R = R[:0]
        if gray and len(P): z = P[:, 0]; near = np.exp(-np.abs(z[:, 0] - L.earx) / .05); g = rng.random(len(P)) < np.clip(gray * (.55 + .9 * near) + .12 * np.sin(z[:, 1] * 90 + z[:, 0] * 60) * (gray < .9), 0, 1); out += [('hair', P[~g], R[~g], 'dark'), ('hair', P[g], R[g] * 1.1, 'white')]
        elif len(P): out += [('hair', P, R, sp.get('haircol', 'dark'))]
        bP, bR = K['brow'] if sp.get('face') == 'kaji' else s.brow(); j = rng.random(len(bP)) < sp.get('brows', 1.); bm = sp.get('browmore', 0); bP, bR, j = (np.vstack([bP] + [bP + rng.normal(0, .0011, (len(bP), 1, 3)) * [.3, 1, 1.1] for _ in range(bm)]), np.tile(bR, bm + 1), np.tile(j, bm + 1)) if bm else (bP, bR, j); out += [('brow', bP[j], bR[j] * sp.get('browthick', 1.), 'white' if sp.get('whitebrow') else 'lash')]
        b = sp.get('beard', 0.); bdP, bdR = K['beard']; marks['dark'] = marks['dark'] * 0 + (marks['dark'] - .0) * 1.
        if b: j = rng.random(len(bdP)) < min(1, b); out += [('beard', bdP[j], bdR[j] * (1.45 if style != 'kaji' else 1), 'white' if gray > .5 else 'dark')]
        marks['dark'] *= (.72 if style == 'kaji' else .50) * max(.12, min(1, b)); lp = lash[0]; long = sp.get('lash', 1.); root = lp[:, :1]; dn = (lp[:, -1, 2] < lp[:, 0, 2])[:, None, None]; long = np.where(dn, long * sp.get('lowlash', .55), long); out += [('lash', root + (lp - root) * long, lash[1] * sp.get('lashthick', 2.0 if sp.get('female') else 1.2) * np.where(dn[:, :, 0] if lash[1].ndim > 1 else dn[:, 0, 0], .6, 1.), 'lash')]
        if sp.get('moustache'): P, R = s.whiskers(sp['moustache']); g = rng.random(len(P)) < gray * sp.get('mgray', .8); out += [('beard', P[~g], R[~g], 'dark'), ('beard', P[g], R[g], 'white')]
        marks['dark'] = np.maximum(marks['dark'], (1 - gray * .7) * 1.35 * s.line_(V, sp.get('cut', {}).get('up', 0.)) * (style != 'none') * (V[:, 2] > L.earz - .03)); pt = style[1].get('part') if isinstance(style, tuple) else None; marks['dark'] = np.maximum(marks['dark'], 0 if pt is None else (1 - gray) * 1.1 * np.exp(-((V[:, 1] - pt) / .006) ** 2) * s.line_(V, -.002) * (V[:, 2] > L.ez + .04)); lips = np.minimum(1, f.group['upper_lip'] + f.group['lower_lip']); marks['red'] = np.maximum(marks['red'], lips * sp.get('lips', .75)); marks['lip'] = lips * bool(sp.get('female')) * sp.get('lips', .75)
        if sp.get('female'):
            Rm = rims(f, L); pts = np.concatenate([np.r_[Rm[q][0], Rm[q][2], Rm[q][3]] for q in ('left', 'right')]); d = cKDTree(V[pts]).query(V)[0]; marks['dark'] = np.maximum(marks['dark'], 1.5 * np.exp(-(d / .0021) ** 2) * f.skin)
        return [o for o in out if len(o[1])], marks
    def brow(s):
        """brows of their own: spec brow = dict(a=(y, height over the eye) where it begins, b=... where it ends, arch, thick, full)"""
        f, L, V, N, sp = s.f, s.L, s.f.V, s.L.N, s.spec; r = np.random.default_rng(sp.get('seed', 5)); w = dict(a=(.0125 + r.uniform(-.002, .003), .0195 + r.uniform(-.003, .002)), b=(.050 + r.uniform(-.003, .003), .0175 + r.uniform(-.004, .003)), arch=.0035 + r.uniform(-.002, .003), thick=.0048 + r.uniform(-.0012, .0012), full=1.); w.update(sp.get('brow', {})); hk = 1 + .25 * sp.get('child', 0.); (y0, z0), (y1, z1) = np.array(w['a']) * hk, np.array(w['b']) * hk; a, th0 = w['arch'] * hk, w['thick'] * hk
        def on(p): y = np.abs(p[:, 1]); u = (y - y0) / (y1 - y0); c = np.clip(u, 0, 1); mid = L.ez + z0 + (z1 - z0) * c ** 1.4 + a * np.sin(np.clip(c / .68, 0, 1) * np.pi / 2) * (1 - sm(c, .68, 1) * .9); th = th0 * (1 - .65 * sm(c, .5, 1.05)); return ((u > 0) & (u < 1.03) & (p[:, 0] > L.ex - .035)) * np.clip(1.25 - np.abs(p[:, 2] - mid) / th, 0, 1) * (.35 + .65 * sm(u, -.02, .16))
        P, R = hair.stubble(V, f.F[L.H], N, on, int(3000 * w['full']), (.0045, .0080), 11, (0, 0, 0)); g = np.sign(P[:, 0, 1]); u = np.clip((np.abs(P[:, 0, 1]) - y0) / (y1 - y0), 0, 1); rg = np.random.default_rng(12); d = unit(np.stack([-.10 - .5 * u, g * (.65 + .5 * u), .62 - .95 * u], 1) + rg.normal(0, .10, (len(P), 3))); ln = np.linalg.norm(P[:, 2] - P[:, 0], axis=1)[:, None]; n = N[cKDTree(V).query(P[:, 0])[1]]; P[:, 1] = P[:, 0] + d * ln * .5 + n * .0008; P[:, 2] = P[:, 0] + d * ln + n * .0009; return P, R * 1.05
    def line_(s, p, up=0., temple=0.):
        """1 where hair grows: up: how far the hairline has gone back"""
        L = s.L; ez, ex, earx, earz = L.ez, L.ex, L.earx, L.earz; p_ = p; hk = 1 + .25 * s.spec.get('child', 0.); p = (p - [ex, 0, ez]) / hk + [ex, 0, ez]; earx, earz = (earx - ex) / hk + ex, (earz - ez) / hk + ez; y = np.abs(p[:, 1]); front = ez + .062 + up - (.012 + temple) * sm(y, .02, .055) + .003 * np.sin(p[:, 1] * 160); side = np.where(p[:, 0] > earx + .024, ez + .026 + (p[:, 0] - earx - .024) * .9, earz - .008); side = np.where(p[:, 0] < earx - .012, earz - .052 + .02 * sm(p[:, 0], earx - .06, earx - .012), side); line = np.where(y > .052, side, front); line = np.where((y <= .052) & (p[:, 0] < 0), earz - .058, line); line = np.where((y > .045) & (p[:, 0] > ex - .055), np.maximum(line, ez + .030 + up * .5), line)
        if s.spec.get('female'): line = np.where(p[:, 0] > earx + .026 + .010 * sm(p[:, 2], earz + .02, earz + .07), ez + .064 + up - .046 * sm(y, .012, .072) ** 1.3 + .0015 * np.sin(p[:, 1] * 260), np.minimum(line, earz + .010 - .062 * sm(p[:, 0], earx - .004, earx - .03)))
        g = sm(p[:, 2], line - .002, line + .009); return g * (cKDTree(np.vstack([L.ear['left'], L.ear['right']])).query(p_)[0] > .0035)
    def crop(s, long=.034, base=.011, mess=.36, lift=.30, up=0., way=(.55, .30, 0), burn=.8, count=70000, curl=0., tufts=1700, hold=.16):
        """a man's short hair: long on top; way: how the top is combed (x forward)"""
        f, L, V, N = s.f, s.L, s.f.V, s.L.N; ez, earx, earz = L.ez, L.earx, L.earz; crown = np.array([L.earx - .055, .014, V[L.skin][:, 2].max()])
        def grows(p): b = (p[:, 0] > earx + .010) & (p[:, 0] < earx + .026) & (p[:, 2] > earz - .010) & (np.abs(p[:, 1]) > .05); return np.maximum(s.line_(p, up), b * burn)
        def comb(p): d = p - crown; d = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6); c = np.cross([0, 0, 1.], d) * .3; top = sm(p[:, 2], ez + .05, ez + .09)[:, None]; return d * (1 if way[0] > 0 else .15) + c + np.array(way) * top + np.array([-.25, 0, -.9]) * (1 - top) * .8
        def length(p): t = sm(p[:, 2], ez + .030, ez + .075); return base + long * t + .006 * sm(p[:, 0], .02, .08) * t * (way[0] > 0)
        P, R = hair.head(V, f.F[L.H], N, grows, comb, length, count=count, tufts=tufts, lift=lambda p: .07 + (lift - .07) * sm(p[:, 2], ez + .035, ez + .085), mess=mess, seed=s.spec.get('seed', 5), hold=hold); R = R * 1.15 * (70000 / count) ** .5
        if curl: q = np.linspace(0, 1, P.shape[1])[None]; ph = s.rng.uniform(0, 6.28, (len(P), 1)) * .25 + (P[:, :1, 0] * 260 + P[:, :1, 1] * 220); a = np.stack([np.sin(q * 9 + ph), np.cos(q * 9 + ph), np.sin(q * 7 + ph * 1.3)], -1); P = P + a * (curl * q ** .8)[..., None]
        return P, R
    def tied(s, bun=(-.098, .0, .012), size=.034, part=0., loose=1.):
        """a woman's long hair drawn back and wound into a knot"""
        f, L, V, N = s.f, s.L, s.f.V, s.L.N; B = np.array([L.earx + bun[0], bun[1], L.ez + bun[2]]); rng = np.random.default_rng(s.spec.get('seed', 5)); top = V[L.skin][:, 2].max()
        def comb(p): d = B - p; side = np.sign(p[:, 1] - part + .004 * np.sin(p[:, 0] * 900 + p[:, 1] * 2100))[:, None] * [[0, 1, 0]]; fr = sm(p[:, 0], .0, .08)[:, None]; return d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6) + side * fr * .85 + np.array([0, 0, -.15]) * fr
        n = 60000; k = 22; T = np.vstack([f.F[L.H][:, :3], f.F[L.H][:, [0, 2, 3]]]); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * s.line_((a + b + c) / 3, .004); t = rng.choice(len(T), n, p=ar / ar.sum()); u, v = rng.random((2, n)); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; w = np.stack([1 - u - v, u, v], 1)[..., None]; R = (V[T[t]] * w).sum(1); M = unit((N[T[t]] * w).sum(1)); tree = cKDTree(V[L.skin]); Vs, Ns = V[L.skin], N[L.skin]
        P = np.zeros((n, k, 3)); P[:, 0] = R - M * .001; far = np.linalg.norm(B - R, axis=1); d = unit(comb(R) + M * .25); st = (far * 1.25 / (k - 1))[:, None]; h0 = .003 + .006 * rng.random(n) + .003 * np.sin(np.arctan2(R[:, 1], R[:, 2] - L.ez) * 22)
        for i in range(1, k): d = unit(d * .55 + unit(B - P[:, i - 1]) * .45 + comb(P[:, i - 1]) * .12); q = P[:, i - 1] + d * st; j = tree.query(q)[1]; hh = ((q - Vs[j]) * Ns[j]).sum(1); need = h0 * min(1, i / 4); q += Ns[j] * np.clip(need - hh, -.004, .02)[:, None]; near = np.linalg.norm(q - B, axis=1); stop = near < size * .8; q[stop] = P[stop, i - 1] + (B - P[stop, i - 1]) * .2; P[:, i] = q
        # the knot: strands wound round it
        m = 16000; kk = 26; th = rng.uniform(0, 6.283, m); r1 = size * .56; r2 = size * .46 * np.sqrt(rng.random(m)) * .35 + size * .32; ph = rng.uniform(0, 6.283, m); q = np.linspace(0, 1, kk)[None]; A = th[:, None] + q * 2.6; Bq = ph[:, None] + q * 2.2; X = np.stack([-np.sin(Bq) * r2[:, None] * .95, (r1 + r2[:, None] * np.cos(Bq)) * np.cos(A), (r1 + r2[:, None] * np.cos(Bq)) * np.sin(A)], -1); P2 = B + [-size * .25, 0, 0] + X + rng.normal(0, .0006, (m, 1, 3)); P2 = np.stack([np.stack([np.interp(np.linspace(0, 1, k), q[0], P2[a_, :, c_]) for c_ in range(3)], -1) for a_ in range(m)])
        # loose ones round the face and at the neck
        z = int(420 * loose); i = rng.choice(np.where((R[:, 0] > L.earx + .0) & (np.abs(R[:, 1]) > .045) | (R[:, 2] < L.earz - .02))[0], z); W = np.zeros((z, k, 3)); W[:, 0] = R[i]; d = unit(M[i] * .8 + rng.normal(0, .3, (z, 3)) + [0, 0, -.3]); st = rng.uniform(.03, .10, z)[:, None] / (k - 1)
        for a_ in range(1, k): d = unit(d + [0, 0, -.16] + rng.normal(0, .06, (z, 3))); W[:, a_] = W[:, a_ - 1] + d * st
        P = np.concatenate([P, P2, W]); return P, rng.uniform(.000036, .000052, len(P)) * 1.2
    def loosehair(s, long=.29, part=.016, wave=.013, count=70000):
        """long hair, open: from the parting over the sides, falling on the shoulders in waves"""
        f, L, V, N = s.f, s.L, s.f.V, s.L.N; rng = np.random.default_rng(s.spec.get('seed', 5)); k = 30; n = count; T = np.vstack([f.F[L.H][:, :3], f.F[L.H][:, [0, 2, 3]]]); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * s.line_((a + b + c) / 3, .004); t = rng.choice(len(T), n, p=ar / ar.sum()); u, v = rng.random((2, n)); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; w = np.stack([1 - u - v, u, v], 1)[..., None]; R = (V[T[t]] * w).sum(1); M = unit((N[T[t]] * w).sum(1)); bod = f.skin & (V[:, 2] > 1.05); tree = cKDTree(V[bod]); Vs, Ns = V[bod], N[bod]
        tuft = R[rng.choice(n, 620)]; own = cKDTree(tuft).query(R)[1]; tph = rng.uniform(0, 6.28, len(tuft)); tl = rng.uniform(.74, 1.12, len(tuft)); g = np.where(R[:, 1] + rng.normal(0, .0035, n) > part, 1., -1.); topn = sm(R[:, 2], L.ez + .03, L.ez + .10); st = (long * tl[own] * (.78 + .22 * topn) / (k - 1))[:, None]; P = np.zeros((n, k, 3)); P[:, 0] = R - M * .001; d = unit(M * .30 + np.stack([-.30 - .1 * topn, g * (.62 + .3 * topn), -.35 + .30 * topn], 1)); tv = rng.uniform(.004, .020, len(tuft)); vol = tv[own] + .007 * rng.random(n) + .005 * topn; face = sm(R[:, 0], .06, .09)
        for i in range(1, k):
            fall = .22 + .25 * (i / k); d = unit(d + np.array([-.05, 0, -1]) * fall + rng.normal(0, .02, (n, 3))); q = P[:, i - 1] + d * st; j = tree.query(q)[1]; h = ((q - Vs[j]) * Ns[j]).sum(1); need = vol * min(1, i / 6) * (1 + 1.0 * sm(q[:, 2], L.ez + .0, L.ez - .12)); push = np.clip(need - h, 0, .03); q += Ns[j] * push[:, None]; e = (np.abs(q[:, 1]) < .063) & (q[:, 0] > L.ex - .016) & (q[:, 2] < L.ez + .050); q[e, 1] = np.sign(q[e, 1] + 1e-9) * (.063 + .004 * rng.random(e.sum())); d = unit(q - P[:, i - 1]); P[:, i] = q      # (not over the face)
        q = np.linspace(0, 1, k)[None]; ph = tph[own][:, None] + q * (long / .062) * 6.283; A = np.stack([np.cos(ph), np.sin(ph), .35 * np.sin(ph * 1.3)], -1) * (wave * np.clip(q * 1.9 - .30, 0, 1))[..., None]; c0 = tuft[own] - R; P = P + A + (c0[:, None] * (.72 * np.clip(q * 1.7 - .1, 0, 1))[..., None]) * [1, 1, .3]; return P, rng.uniform(.000036, .000052, n) * 1.25
    def whiskers(s, full=1.):
        """a moustache"""
        f, L, V, N = s.f, s.L, s.f.V, s.L.N; up = V[f.group['upper_lip'] > .5]; mz = up[:, 2].max(); wd = np.abs(up[:, 1]).max()
        def where(p): y = np.abs(p[:, 1]); mid = mz + .0065 - .009 * sm(y, .012, wd + .006); return np.clip(1.15 - np.abs(p[:, 2] - mid) / (.0062 * full), 0, 1) * (y < wd + .007) * (p[:, 0] > L.ex - .01)
        P, R = hair.stubble(V, f.F[L.H], N, where, int(5200 * full), (.007, .013), 21, (0, 0, 0)); rng = np.random.default_rng(6); y = P[:, 0, 1]; d = unit(np.stack([.42 + 0 * y, np.sign(y) * (.35 + np.abs(y) * 22), -.75 + 0 * y], 1) + rng.normal(0, .12, (len(y), 3))); ln = rng.uniform(.006, .0110, len(y))[:, None]; q = P[:, 0]; k = np.linspace(0, 1, 6)[None, :, None]; return q[:, None] + d[:, None] * ln[:, None] * k + np.array([-.45, 0, -.35]) * (ln[:, None] * .5 * k ** 2), R * 1.5
    # ---------- clothes
    def dress_(s): s.cl = {}; s.clothes = s.spec.get('clothes', [])
    ALL = {}
    @staticmethod
    def of(name, spec):
        """the same person may stand in many shots (and more than once in a crowd): made once"""
        import copy
        if name not in Person.ALL: Person.ALL[name] = Person(name, spec)
        m = Person.ALL[name]; p = copy.copy(m); p.f = copy.copy(m.f); p.f.V = m.f.V.copy(); p.master = m; p.rng = np.random.default_rng(len(name)); p.rng_ph = None; return p
    def headed(s):
        m = getattr(s, 'master', s)
        if not hasattr(m, 'made'): m.made = Person.head(m)
        return m.made[0], {k: v.copy() for k, v in m.made[1].items()}
    def stand(s): return s.base
    # ---------- acting
    def act(s, A):
        """A: what the shot has them do. at: (x, y, z, turn in degrees); base: 'stand' or 'sit'; keys lean, twist, side, tilt, nod, turn; look: [(t, point in the world, how long)]; L, R: [(t, arm(...), how long)]; feel: {shape: [(t, how much, how long)]}; lines: {name of a line: when it starts}; calm"""
        s.A = A; rng = s.rng; s.lines = []
        for n, t0 in A.get('lines', {}).items():
            d, who, env = LINES[n]; e = np.array([int(c) for c in env]) / 9.; txt = s.text(n); sy = syllables(txt) or ['x']; loud = np.cumsum(np.maximum(e, .12)); loud = loud / loud[-1]; s.lines.append((t0, e, sy, loud))
        T = A.get('to', 60.); bl = [A.get('from', 0) + .5 + rng.uniform(0, 1.5)]; 
        while bl[-1] < T: bl.append(bl[-1] + rng.uniform(2.0, 4.6))
        s.blinks = [(b, rng.uniform(.15, .20)) for b in bl] + [(k[0] + .06, .19) for k in A.get('look', [])[1:]] + [tuple(b) for b in A.get('blinks', [])]; return s
    TEXT = None
    def text(s, n):
        if Person.TEXT is None: Person.TEXT = json.load(open(HERE + '/../texts.json'))
        return Person.TEXT.get(n, '')
    def mouth_(s, t):
        o = w = r = v = 0.
        for t0, e, sy, loud in s.lines:
            k = (t - t0) * 24 + .6
            if k < -3 or k > len(e) + 3: continue
            I = np.clip(np.array([k - 1, k, k + 1]), 0, len(e) - 1); a = float(np.interp(I, np.arange(len(e)), e) @ [.25, .5, .25]); a = a * (0 if k < -1 or k > len(e) + 1 else 1)
            def m(kk): p = float(np.interp(np.clip(kk, 0, len(e) - 1), np.arange(len(e)), loud)); return np.array(MOUTH[sy[min(len(sy) - 1, int(p * len(sy)))]])
            q = m(k - 1.2) * .25 + m(k) * .4 + m(k + 1.2) * .35; g = min(1, a * 1.5); o += q[0] * (.25 + .85 * a) * min(1, a * 2.6); w += q[1] * g; r += q[2] * g; v = max(v, a)
        return o, w, r, v
    def sway(s, t, k=1.): a = s.rng_ph = getattr(s, 'rng_ph', None) if getattr(s, 'rng_ph', None) is not None else s.rng.uniform(0, 6.28, 8); return np.array([math.sin(t * .9 + a[0]) + .5 * math.sin(t * 1.7 + a[1]), math.sin(t * .7 + a[2]) + .5 * math.sin(t * 2.1 + a[3]), math.sin(t * 1.1 + a[4]) + .6 * math.sin(t * 2.6 + a[5])]) * k
    def pose(s, t, still=False, A=None):
        """-> the points of the body at t in the shot's world; keeps the turns (f.R, f.O) and the blend of turns at every point (f.M) in the person's own space"""
        A = A or s.A; f = s.f; g = lambda n, d=0.: float(keys(t, A[n])) if n in A else d; calm = A.get('calm', 1.); br = math.sin(t * 2 * math.pi / A.get('breath', 3.6)); sw = s.sway(t, calm); base = A.get('base', 'stand'); G = {}; o, w, r, loud = s.mouth_(t); x, y, z, turn = keys(t, A['at']) if isinstance(A['at'], list) else A['at']; s.place = (np.array([x, y, z], float), rz(turn))
        lean = g('lean', 14. if base == 'sit' else 2.) - .5 * br + .35 * sw[0]; tw = g('twist') + .5 * sw[1]; sd = g('side') + .35 * sw[2]; hp = g('hip', -8. if base == 'sit' else lean * .25); G['hips'] = rz(tw * .2) @ rx(sd * .3) @ ry(hp); G['spine_1'] = rz(tw * .4) @ rx(sd * .5) @ ry(lean * .3); G['spine_2'] = rz(tw * .7) @ rx(sd * .8) @ ry(lean * .7); C = G['spine_3'] = rz(tw) @ rx(sd) @ ry(lean + (2 if base == 'sit' else 0)); up = 1.3 * br + g('shrug'); G['left_shoulder'] = C @ rx(3 + up) @ rz(g('fore', -4.)); G['right_shoulder'] = C @ rx(-3 - up) @ rz(-g('fore', -4.))
        f.root = np.array([0, 0, 0.]) if base == 'stand' else np.array([-.015, 0, .575]) - f.J[0]; 
        if base == 'sit': f.root = np.array([-.015, 0, A.get('seat', .46) / s.k + .115]) - f.J[0]; fe = A.get('feet', ((.42, .13, .085), (.40, -.13, .085))); f.leg(G, 'left', fe[0], (1, .14, .75), (1, .12, 0)); f.leg(G, 'right', fe[1], (1, -.14, .75), (1, -.14, 0))
        else: a = .5 * sw[1]; f.root = np.array([0, .004 * sw[1], g('drop')]); fe = A.get('feet', ((-.01, .11, .085), (.01, -.11, .085))); f.leg(G, 'left', fe[0], (1, .10, 0), (1, .16, 0)); f.leg(G, 'right', fe[1], (1, -.10, 0), (1, -.16, 0))
        # where they look: the eyes go first, the head follows part of the way
        look = A.get('look', [(0, None)]); Lk = lambda lead, slow: keys(t + lead, [(k[0], s.own(k[1]), (k[2] if len(k) > 2 else .5) * slow) for k in look]); hd = f.O[f.id['head']] if hasattr(f, 'O') else f.J[f.id['head']]; eyeat = np.array([f.J[f.id['head'], 0] + .06 + .3 * math.sin(math.radians(lean)), 0, s.L.ez + f.root[2]]); d = Lk(-.08, 1.) - eyeat; ya = math.degrees(math.atan2(d[1], d[0])); pi = -math.degrees(math.atan2(d[2], math.hypot(d[0], d[1]))); sh = A.get('share', .72); yaw = np.clip(tw + (ya - tw) * sh, tw - 78, tw + 78) + g('turn') + 1.1 * sw[1]; pit = pi * sh * .9 + g('nod') + .8 * sw[0] - 3.2 * loud * math.sin(t * 5.1) * A.get('lively', 1.) + 1.2 * loud; roll = g('tilt') + .7 * sw[2] + 1.6 * loud * math.sin(t * 2.3) * A.get('lively', 1.)
        G['neck'] = rz(tw + (yaw - tw) * .4) @ rx(sd * .6 + roll * .4) @ ry(lean * .75 + 6 + pit * .35); G['head'] = rz(yaw) @ rx(roll) @ ry(pit)
        for q, n in (('left', 'L'), ('right', 'R')):
            K = A.get(n, [(0, ARMS['lap' if base == 'sit' else 'down'])]); a = keys(t, [(k[0], ARMS[k[1]] if isinstance(k[1], str) else k[1], *(k[2:] or (.6,))) for k in K]); a = a if n == 'L' else mirror(a); wr = a[:3] + [0, 0, .003 * br] + .0016 * sw * (1 if n == 'L' else -1); f.arm(G, q, wr, a[3:6], (a[6:9], a[9:12])); f.fingers(G, q, a[12:24].reshape(4, 3) + .8 * sw[0], a[28], tuple(a[24:28]))
        # the face
        H = G['head']; tgt = Lk(.10, .28); e0 = []
        for q in ('left', 'right'): p = f.at_joint(G, q + '_eye'); d = H.T @ unit(tgt - p); ya, pi = np.degrees(np.arctan2(d[1], d[0])), np.degrees(np.arcsin(d[2])); j = .5 * math.sin(t * 7.3 + sw[0]) * calm; G[q + '_eye'] = H @ rz(np.clip(ya + j, -26, 26)) @ ry(-np.clip(pi, -30, 12)); e0.append(pi)
        lid = max(0, .05 - min(0, np.mean(e0)) / 62) + g('sleepy')
        for b, wd in s.blinks: lid = max(lid, 1.12 * math.exp(-((t - b) / (wd * .42)) ** 2))
        W = {'shut': 0. if still else min(1, lid) * (1 + s.spec.get('awake', .26 if s.spec.get('female') else .14)) - s.spec.get('awake', .26 if s.spec.get('female') else .14) * (1 - min(1, abs(np.mean(e0)) / 25)), 'open': .92 * o + g('gape'), 'wide': w * .8, 'round': r * .8}
        W['smile'] = s.spec.get('ease', .16)
        for n, k in A.get('feel', {}).items(): n = 'raise' if n == 'raised' else n; W[n] = W.get(n, 0) + float(keys(t, k))
        W['cheer'] = W.get('cheer', 0) + min(1.1, .85 * max(0, W.get('smile', 0) - .2) + .9 * W.get('grin', 0))
        if loud and not still: W['raise'] = W.get('raise', 0) + .22 * loud * max(0, math.sin(t * 3.1 + 1))
        s.last = sum(s.shape[n] * v for n, v in W.items() if abs(v) > 1e-4) if any(abs(v) > 1e-4 for v in W.values()) else np.zeros_like(s.base); f.V = s.base + s.last; V = f.pose(G, f.root); f.V = s.base; s.G = G; s.own_V = V; return s.world(V)
    def world(s, V): p, R = s.place; return (V * s.k) @ R.T + p
    def own(s, q):      # a point of the world in the person's own space
        if q is None: return np.array([3., 0, 1.55])
        if isinstance(q, str): q = {'ahead': (3, 0, 1.55), 'down': (.9, 0, .75), 'floor': (1.2, 0, 0), 'left': (2, 2, 1.55), 'right': (2, -2, 1.55), 'up': (3, 0, 2.6)}[q]; return np.array(q, float)
        p, R = s.place; return ((np.asarray(q, float) - p) @ R) / s.k
