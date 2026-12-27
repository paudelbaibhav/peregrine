"""The people who sit beside you (Dec 27): each built from soft shapes as a field of distances (numpy), turned into a mesh, thinned in Blender, coloured point by point. Our own models, no pictures, no scans.
Axes as in Blender: x forward, y left, z up, metres; the seat's middle is y = 0, everything else as the driver's own cabin (driver/driver.json). people.py says who wears what; build.py makes the files."""
import numpy as np
F = np.float32
def v(*a): return np.array(a, F)
def ln(q): return np.sqrt((q * q).sum(-1))
def cap(P, a, b, ra, rb=None):      # a rod with round ends, ra thick at a and rb at b
    rb = ra if rb is None else rb; a, b = v(*a), v(*b); d = b - a; t = np.clip(((P - a) @ d) / max(1e-9, d @ d), 0, 1); return ln(P - a - t[..., None] * d) - (ra + (rb - ra) * t)
def ell(P, c, r, tilt=0.0, roll=0.0):      # an egg; tilt: degrees about y (nose down +), roll: about x
    q = P - v(*c); 
    if tilt: a = np.radians(tilt); q = np.stack([q[..., 0] * np.cos(a) - q[..., 2] * np.sin(a), q[..., 1], q[..., 0] * np.sin(a) + q[..., 2] * np.cos(a)], -1)
    if roll: a = np.radians(roll); q = np.stack([q[..., 0], q[..., 1] * np.cos(a) - q[..., 2] * np.sin(a), q[..., 1] * np.sin(a) + q[..., 2] * np.cos(a)], -1)
    r = v(*r); k0 = ln(q / r); k1 = ln(q / (r * r)); return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())
def box(P, c, h, rad, tilt=0.0):
    q = P - v(*c)
    if tilt: a = np.radians(tilt); q = np.stack([q[..., 0] * np.cos(a) - q[..., 2] * np.sin(a), q[..., 1], q[..., 0] * np.sin(a) + q[..., 2] * np.cos(a)], -1)
    q = np.abs(q) - (v(*h) - rad); return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - rad
def su(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)      # grown together over k
def ss(a, b, k): return -su(-a, b, k)      # b taken out of a
def wave(x): return np.sin(x)
def noise(P, f, seed=0):      # soft, without a grid: a few waves in odd directions
    r = np.random.default_rng(seed); o = np.zeros(P.shape[:-1], F)
    for i in range(5): d = r.normal(size=3).astype(F); d /= np.linalg.norm(d); o += np.sin((P @ d) * f * (0.7 + 0.25 * i) + r.uniform(0, 6.3)).astype(F)
    return o / 3.2

# the pose: as the driver's, but the hands lie in the lap and the feet stand on the floor
HIP, BELLY, CHEST, NECK, SKULL = (-0.262, 0, 0.535), (-0.300, 0, 0.700), (-0.335, 0, 0.880), (-0.318, 0, 1.030), (-0.256, 0, 1.163)
def side(p, s): return (p[0], p[1] * s, p[2])
SHO, ELB, WRI = (-0.300, 0.166, 0.940), (-0.170, 0.222, 0.735), (0.026, 0.092, 0.700)
THI, KNE, ANK = (-0.210, 0.092, 0.545), (0.180, 0.100, 0.612), (0.390, 0.108, 0.335)

BIG = 1.11      # the head a little larger than life, as in the drawings
def small(P): return v(*NECK) + (P - v(*NECK)) / BIG      # a spot on the large head -> the same spot on a head of life size

class Fig:
    """parts: name -> distances. Later parts lie over earlier ones where they are level"""
    def __init__(s, P): s.P = P; s.part = {}
    def add(s, name, d, k=0.0): s.part[name] = d.astype(F) if name not in s.part else (su(s.part[name], d, k) if k else np.minimum(s.part[name], d)).astype(F)

def head(f, o):
    P = small(f.P); ax = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); x, y, z = SKULL; w = o.get('wide', 1.0); old = o.get('old', 0)
    d = ell(P, (x + .002, 0, z + .022), (.094, .076 * w, .088)); d = su(d, ell(P, (x + .034, 0, z - .040), (.060, .058 * w, .066), 12), .035)
    d = su(d, ell(P, (x + .066, 0, z - .077), (.021, .023 * w, .017)), .024)      # the chin
    d = su(d, ell(ax, (x + .058, .040 * w, z - .012), (.026, .024, .018)), .022)      # cheekbones
    d = su(d, cap(ax, (x + .080, .010, z + .026), (x + .066, .044 * w, z + .027), .010, .009), .016)      # brows
    d = ss(d, ell(ax, (x + .098, .031 * w, z + .010), (.018, .018, .012)), .014)      # where the eyes lie
    d = su(d, cap(P, (x + .086, 0, z + .014), (x + .104, 0, z - .017), .0075, .0105), .012); d = su(d, ell(ax, (x + .092, .0105, z - .022), (.010, .0075, .0075)), .007)      # nose
    d = su(d, ell(ax, (x + .074, .0315 * w, z + .0085), (.0135, .0165, .0105)), .003)      # the closed shape of lids and eyes
    m = z - .049; d = su(d, ell(P, (x + .080, 0, m + .0045), (.0125, .0215, .0065)), .006); d = su(d, ell(P, (x + .079, 0, m - .0055), (.0125, .0185, .0070)), .006); d = ss(d, cap(ax, (x + .0935, 0, m), (x + .083, .023, m + .0048), .0015), .004)      # lips
    if old: d = ss(d, cap(ax, (x + .086, .019, z - .022), (x + .078, .031, m + .003), .0012), .010); d = ss(d, ell(ax, (x + .068, .058, z - .045), (.02, .010, .022)), .024)      # folds beside the mouth, hollow cheeks
    d = su(d, ell(ax, (x - .004, .077 * w, z + .000), (.018, .0085, .029), -12), .006); d = ss(d, ell(ax, (x + .002, .086 * w, z + .002), (.009, .005, .017), -12), .004)      # ears
    d = su(d, cap(P, (NECK[0] + .004, 0, NECK[2] - .06), (x - .016, 0, z - .075), .050 * w, .046 * w), .022); f.add('skin', d * BIG)
def hair(f, o):
    f.P, own = small(f.P), f.P; had = dict(f.part); f.part = {}; hair_(f, o); f.P = own; new = f.part; f.part = had; [f.add(k, d * BIG) for k, d in new.items()]
def hair_(f, o):
    P = f.P; ax = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); x, y, z = SKULL; st = o.get('hair', 'short'); w = o.get('wide', 1.0); strands = .0012 * np.sin(P[..., 1] * 520 + 6 * np.sin(P[..., 2] * 26)) + .0016 * noise(P, 60, 3)
    cap_ = ell(P, (x - .006, 0, z + .028), (.104, .086 * w, .096)); front = P[..., 0] - (x + .062 - 1.5 * np.maximum(0, z + .072 - P[..., 2]) - .50 * np.abs(P[..., 1]) * (P[..., 2] < z + .05))      # (hair ends at the brow)
    if st in ('short', 'curly'):
        r = .006 * noise(P, 120, 5) if st == 'curly' else .002 * noise(P, 90, 5); d = ell(P, (x - .008, 0, z + .032), (.106, .088 * w, .099)) - r; low = (z - .02) - P[..., 2]; d = np.maximum(d, low * .8 - .02 * (P[..., 0] < x - .02)); f.add('hair', np.maximum(d, front) + strands)
    elif st in ('bun', 'long', 'braids'):
        d = np.maximum(cap_, front); d = np.maximum(d, (z - .062) - P[..., 2])
        if st == 'bun': d = su(d, ell(P, (x - .098, 0, z - .012), (.036, .042, .038)), .018)
        if st == 'long': d = su(d, ell(P, (x - .070, 0, z - .070), (.045, .082, .105)), .03); d = su(d, cap(ax, (x - .02, .074, z + .01), (NECK[0] + .035, .098, NECK[2] - .055), .024, .020), .02)
        if st == 'braids':
            d = np.maximum(d, P[..., 0] - (x + .055)); a, b, c = (x - .015, .078, z - .045), (NECK[0] + .070, .092, NECK[2] - .075), (CHEST[0] + .150, .082, CHEST[2] - .115); t = P[..., 2] * 190; d = su(d, np.minimum(cap(ax, a, b, .018, .017), cap(ax, b, c, .017, .011)) + .0035 * np.abs(np.sin(t)), .008)
        f.add('hair', d + strands)
    if o.get('moustache'): f.add('hair', cap(ax, (x + .0955, .004, z - .0385), (x + .083, .026, z - .046), .0055, .0030) + .0008 * noise(P, 300, 8))
    if o.get('hat') == 'topi':      # a dhaka topi: a soft cone cut off, a little higher on one side
        q = P - v(x - .012, 0, z + .048); t = np.clip(q[..., 2] / .085, 0, 1); rr = np.sqrt((q[..., 0] / 1.13) ** 2 + (q[..., 1] / .93) ** 2) - (.0945 - .024 * t + .0015 * noise(P, 50, 4)); top = q[..., 2] - (.080 + .22 * q[..., 1] * .3 - .10 * np.abs(q[..., 1])); low = -q[..., 2] - .10 * q[..., 0] * -1 * .5; f.add('hat', np.maximum(np.maximum(rr, top), low) - .004)
    if o.get('hat') == 'scarf':      # a cloth over the hair, tied behind
        d = ell(P, (x - .012, 0, z + .026), (.114, .096, .108)) - .003 * noise(P, 55, 6); d = np.maximum(d, P[..., 0] - (x + .060 - 1.1 * np.maximum(0, z + .070 - P[..., 2]))); d = su(d, cap(P, (x - .075, 0, z - .03), (NECK[0] - .055, 0, NECK[2] - .055), .050, .062), .04); f.add('hat', d)
    if o.get('phones'): f.add('phones', np.minimum(np.abs(ln(np.stack([P[..., 1], P[..., 2] - (NECK[2] - .005) - .25 * (P[..., 0] - NECK[0])], -1)) - .078) - .0055 + 0 * z, 9) + np.maximum(0, np.abs(P[..., 0] - NECK[0] - .01) - .008)); f.add('phones', box(ax, (NECK[0] + .060, .062, NECK[2] - .052), (.024, .030, .032), .014))

def limbs(f, o):
    P = f.P; ax = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); w = o.get('wide', 1.0) * o.get('big', 1.0); fold = lambda f_, a, s: a * noise(P * v(1, 1, 1.0), f_, s)
    # hands, one over the other in the lap
    up = .048 if o.get('lap') == 'bag' else 0; WRI = (globals()['WRI'][0], globals()['WRI'][1], globals()['WRI'][2] + up)
    for s, dz in ((1, .040 + up), (-1, .060 + up)):
        h = cap(P, side(WRI, s), (.085, .022 * s, .652 + dz), .0235, .0225); h = su(h, ell(P, (.092, .010 * s, .650 + dz), (.040, .038, .016)), .012)
        for k in range(4): h = su(h, cap(P, (.108 - .003 * k, (.020 - .017 * k) * s, .651 + dz), (.128 - .016 * k, (-.022 - .017 * k) * s, .640 + dz), .0088, .0074), .005)
        h = su(h, cap(P, (.070, .012 * s, .662 + dz), (.112, .014 * s, .668 + dz), .0095, .0080), .006); f.add('skin', h)
    # legs
    low = o.get('legs', 'trousers'); r = 1.0 if low == 'trousers' else 1.08; knee = .012 * o.get('big', 1)
    d = su(cap(ax, THI, KNE, .088 * r, .064 * r), ell(ax, (KNE[0] - .004, KNE[1], KNE[2] - .004), (.062 + knee, .060, .062)), .03); d = su(d, cap(ax, (KNE[0] + .012, KNE[1], KNE[2] - .022), ANK, .056 * r, .043 * r), .035)
    d = su(d, ell(P, HIP, (.135, .185 * w, .100)), .05); creases = .0035 * np.sin((P[..., 0] * .8 + P[..., 2] * .6) * 105 + 3 * noise(P, 14, 2)) * np.exp(-((P[..., 0] + .15) / .10) ** 2) + .003 * np.sin((P[..., 0] - P[..., 2]) * 130 + 2 * noise(P, 18, 9)) * np.exp(-((P[..., 0] - .19) / .06) ** 2)
    if low == 'skirt':      # a long cloth over both knees, down to the ankles
        q = P * v(1, .82, 1); d = su(d, cap(np.stack([q[..., 0], np.maximum(np.abs(P[..., 1]) - .085, 0), q[..., 2]], -1), (-.16, 0, .560), (.188, 0, .600), .092, .068), .04); d = su(d, cap(np.stack([q[..., 0], np.maximum(np.abs(P[..., 1]) - .095, 0), q[..., 2]], -1), (.196, 0, .590), (.372, 0, .385), .066, .060), .04); creases += .005 * np.sin(P[..., 1] * 95 + 2.5 * noise(P, 9, 4)) * np.clip((P[..., 0] - .10) / .15, 0, 1)
    f.add('legs', d + creases + fold(28, .0022, 1))
    # shoes
    s = su(cap(ax, (ANK[0] + .010, ANK[1], ANK[2] - .035), (ANK[0] + .110, ANK[1] + .012, ANK[2] - .058), .040, .032), ell(ax, (ANK[0] + .135, ANK[1] + .014, ANK[2] - .058), (.058, .040, .028)), .02); f.add('shoes', np.maximum(s, (ANK[2] - .088) - P[..., 2]))
    # the body in its shirt, with the arms
    t = ell(P, BELLY, (.112 * w * o.get('belly', 1), .150 * w, .150)); t = su(t, ell(P, CHEST, (.108 * w, .162 * w, .140)), .07); t = su(t, cap(ax, (NECK[0] - .015, .03, NECK[2] - .045), (SHO[0], SHO[1] * w - .014, SHO[2] + .012), .052, .058), .05); t = su(t, ell(P, (HIP[0] - .01, 0, HIP[2] + .02), (.125 * w, .172 * w, .105)), .06)
    if o.get('bust'): t = su(t, ell(ax, (CHEST[0] + .078, .066, CHEST[2] - .020), (.050, .058, .058)), .05)
    S, E, W_ = (SHO[0], SHO[1] * w, SHO[2]), (ELB[0], ELB[1] * (0.5 + 0.5 * w), ELB[2]), WRI; sl = o.get('sleeve', 1.0); arm = su(cap(ax, S, E, .056 * sl, .048 * sl), cap(ax, E, tuple(np.array(E) + (np.array(W_) - np.array(E)) * .93), .049 * sl, .036 * sl), .025)
    g = np.exp(-(ln(ax - v(*E)) / .075) ** 2); arm = arm + g * .0045 * np.sin((ax[..., 0] * .5 + ax[..., 2] * .85 + ax[..., 1] * .3) * 150 + 2 * noise(P, 25, 7)); t = su(t, arm, .035)
    b = np.exp(-((P[..., 2] - .66) / .09) ** 2); t = t + b * .004 * np.sin(P[..., 2] * 120 + 4 * noise(P, 12, 11)) + fold(24, .0028, 12); f.add('top', np.maximum(t, P[..., 2] - (NECK[2] - .012 + .10 * (NECK[0] + .02 - P[..., 0]))))
    return ax, w, S, E, WRI

def wear(f, o, ax, w, S, E, WRI):
    P = f.P; over = o.get('over'); top = f.part['top']; chest = CHEST[0] + .108 * w
    if over in ('jacket', 'vest', 'cardigan'):      # open in front: the shirt shows between its edges
        th = .013 if over == 'jacket' else .010; gap = .012 + .20 * np.clip(P[..., 2] - .80, 0, .3) + (.018 if over == 'cardigan' else 0); inner = np.minimum(gap - np.abs(P[..., 1]), P[..., 0] - HIP[0] - .10); d = top - th; d = np.maximum(d, inner); d = np.maximum(d, .575 - P[..., 2])
        if over == 'vest': d = np.maximum(d, (np.abs(P[..., 1]) - .150 * w - .10 * np.clip(.80 - P[..., 2], 0, .3)) * .9); d = np.maximum(d, .064 - cap(ax, E, WRI, 0.0))
        else: d = np.maximum(d, -(np.minimum(9, ln(ax - v(*WRI)) - .062)))
        if over == 'jacket': d = su(d, cap(ax, (NECK[0] - .045, .025, NECK[2] - .005), (NECK[0] + .050, .058, NECK[2] - .035), .017, .016), .010); d = su(d, cap(ax, (NECK[0] + .050, .058, NECK[2] - .035), (chest + .004, .030, CHEST[2] - .020), .013, .007), .010)      # collar
        f.add('over', d + .0016 * noise(P, 40, 21))
    if o.get('collar'): f.add('top', np.maximum(np.abs(ell(P, (NECK[0] + .012, 0, NECK[2] - .018), (.075, .072, .060))) - .004, np.abs(P[..., 2] - (NECK[2] - .018 + .1 * (NECK[0] - P[..., 0]))) - .016))
    if o.get('tie'): f.add('tie', np.minimum(cap(P, (NECK[0] + .073, 0, NECK[2] - .045), (NECK[0] + .083, 0, NECK[2] - .070), .011, .008), cap(P, (NECK[0] + .084, 0, NECK[2] - .070), (chest + .014, 0, CHEST[2] - .13), .010, .021) + np.maximum(0, .0)))
    if over == 'shawl':      # a woollen shawl round the shoulders, its ends down the front
        d = top - .017; q = P[..., 2] + .35 * (P[..., 0] - CHEST[0]) * -1; low = (.775 + .02 * np.sin(P[..., 1] * 22)) - P[..., 2] - .25 * np.clip(np.abs(P[..., 1]) - .1, 0, .2); d = np.maximum(d, low); open_ = np.minimum(.014 + .20 * np.clip(P[..., 2] - .88, 0, .3) - np.abs(P[..., 1] + .25 * (P[..., 2] - .80)), P[..., 0] - HIP[0] - .06); d = np.maximum(d, open_)
        d = su(d, cap(ax, (NECK[0] - .060, .02, NECK[2] - .020), (NECK[0] + .030, .080, NECK[2] - .050), .024, .022), .02); d = su(d, cap(ax, (NECK[0] + .030, .080, NECK[2] - .050), (chest + .010, .055, CHEST[2] - .10), .022, .024), .02); d = np.minimum(d, box(P, (chest + .008, .062, .715), (.013, .038, .085), .010, 8)); f.add('over', d + .0042 * np.sin((P[..., 1] * .6 + P[..., 2]) * 75 + 3 * noise(P, 13, 31)) + .0015 * noise(P, 50, 33))
    if over == 'sari':      # one end of the cloth over the left shoulder
        band = np.abs((P[..., 1] - .055) * .78 - (P[..., 2] - .86) * .62) - .078; d = np.maximum(top - .012, band); d = np.maximum(d, -(cap(ax, S, E, .064, .06))); f.add('over', d + .0036 * np.sin(((P[..., 1] - .055) * .78 - (P[..., 2] - .86) * .62) * 210 + 2 * noise(P, 9, 35)))
    if o.get('beads'):
        for k, rr in enumerate((.072, .086)): c = v(NECK[0] + .020, 0, NECK[2] - .055 - .020 * k); q = P - c; q = np.stack([q[..., 0], q[..., 1], q[..., 2] + .75 * q[..., 0]], -1); f.add('beads', ln(np.stack([np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2) - rr, q[..., 2]], -1)) - .0072 + .0025 * np.abs(np.sin(np.arctan2(q[..., 1], q[..., 0]) * 17)))
    if o.get('garland'):
        c = [(NECK[0] - .03, .075, NECK[2] - .030), (NECK[0] + .062, .088, NECK[2] - .095), (chest + .030, .062, CHEST[2] - .10), (chest + .030, 0, CHEST[2] - .175)]; d = np.minimum(np.minimum(cap(ax, c[0], c[1], .021), cap(ax, c[1], c[2], .021)), cap(ax, c[2], c[3], .021)); f.add('garland', d - .0045 * np.abs(noise(P, 210, 41)))
    if o.get('lap') == 'bag':      # a cloth bag under the hands
        f.add('bag', box(P, (.052, 0, .690), (.100, .140, .050), .036, -6) - .003 * noise(P, 34, 51)); f.part['skin'] = np.minimum(f.part['skin'], 9)
    if o.get('belt', 1):      # the belt, from the door's side over the chest
        base = np.min(np.stack([f.part[k] for k in ('top', 'over') if k in f.part]), 0); f.add('belt', np.maximum(np.maximum(base - .0085, np.abs((P[..., 1] + .045) * .80 + (P[..., 2] - .88) * .60) - .023), np.maximum(HIP[0] + .02 - .12 * np.clip((P[..., 2] - .86) / .06, 0, 1) - P[..., 0], .64 - P[..., 2])))
    return f
