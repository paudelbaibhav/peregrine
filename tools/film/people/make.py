"""The people of the films (Dec 27): standing figures without faces, built from soft shapes as the ones who sit beside you (tools/passenger/body.py), with a skeleton of 17 bones. Our own models: no scans, no asset packs.
    python3 tools/film/people/make.py [names] -> /tmp/film/people/<name>.bin       (needs numpy, scipy, scikit-image; bpy to thin them)
File: 'PPL2', points, triangles; then for each point: place (3 floats), way it faces (3 bytes), colour (3 bytes, linear, square root), 4 bones (bytes), 4 weights (bytes); then triangles (3 uint32).
Axes as in Blender: x forward, y left, z up, metres, the feet at 0."""
import os, sys, struct, time; import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'passenger'))
from body import cap, ell, box, su, ss, noise, ln, v, F
from skimage.measure import marching_cubes
OUT = os.environ.get('OUT', '/tmp/film/people')
# the skeleton at rest, a man of 1.74 m: name, parent, place
BONES = [('hips', -1, (0, 0, .95)), ('spine', 0, (-.005, 0, 1.07)), ('chest', 1, (-.012, 0, 1.24)), ('neck', 2, (-.012, 0, 1.475)), ('head', 3, (.004, 0, 1.560)),
  ('uarmL', 2, (-.012, .178, 1.415)), ('farmL', 5, (-.022, .338, 1.180)), ('handL', 6, (.000, .478, .975)), ('uarmR', 2, (-.012, -.178, 1.415)), ('farmR', 8, (-.022, -.338, 1.180)), ('handR', 9, (.000, -.478, .975)),
  ('thighL', 0, (0, .092, .915)), ('shinL', 11, (.012, .100, .495)), ('footL', 12, (-.018, .104, .088)), ('thighR', 0, (0, -.092, .915)), ('shinR', 14, (.012, -.100, .495)), ('footR', 15, (-.018, -.104, .088))]
J = {n: np.array(p, F) for n, _, p in BONES}
lin = lambda h: (lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], F) / 255)
SKIN = {'fair': '#b98560', 'mid': '#a36c48', 'brown': '#8a5839', 'old': '#9c6648'}
W = dict
PEOPLE = {
  'kaji':     W(hair='short', hairc='#17120f', skin='brown', suit='#c9c4b8', suit2='#b3271f', shoes='#2a2624', dust=1),
  'kaji2':    W(hair='short', hairc='#4a4543', skin='brown', over='jacket', overc='#4d5038', topc='#8d8a80', legsc='#3b3a38', shoes='#2b2522', big=1.03),
  'kaji3':    W(hair='short', hairc='#17120f', skin='brown', over='jacket', overc='#5a6068', topc='#a9a294', legsc='#40403c', shoes='#2b2522'),
  'kid':      W(hair='pony', hairc='#1c1412', skin='mid', woman=1, size=.62, topc='#d8a02a', kurta=1, legs='trousers', legsc='#7a2f3a', shoes='#c9c3b8'),
  'maya':     W(hair='long', hairc='#17110f', skin='mid', woman=1, size=.93, belly=1.75, topc='#c98a3a', kurta=1, legs='trousers', legsc='#e8dcc6', shoes='#6b4a34', over='shawl', overc='#7c2f3d'),
  'kriti':    W(hair='pony', hairc='#1c1412', skin='mid', woman=1, size=.94, topc='#d8a02a', over='jacket', overc='#3f5672', legsc='#2f3a4e', shoes='#ddd7cc', phones='#1d1e20'),
  'kriti7':   W(hair='pony', hairc='#1c1412', skin='mid', woman=1, size=.94, suit='#c9c4b8', suit2='#b3271f', shoes='#2a2624', dust=.6),
  'hari':     W(hair='curly', hairc='#15110f', skin='brown', suit='#2d4378', suit2='#2d4378', shoes='#2a2320', size=.98),
  'bikram':   W(hair='short', hairc='#262220', skin='mid', big=1.10, belly=1.2, over='jacket', overc='#2b3242', topc='#dfe2e6', collar=1, tie='#6b2030', legsc='#2a3040', shoes='#17130f'),
  'utsav':    W(hair='short', hairc='#1a1513', skin='brown', topc='#5f7f8f', legsc='#4b4a44', shoes='#3a2f28', hat='cap', hatc='#7a2b28'),
  'sushil':   W(hair='curly', hairc='#1a1513', skin='mid', over='vest', overc='#6e5a34', topc='#d8d2c2', legsc='#38404c', shoes='#2a2320', big=1.05),
  'teaboy':   W(hair='short', hairc='#15110f', skin='brown', size=.80, topc='#b8492f', legsc='#5c5648', shoes='#7b5b40'),
  'boy':      W(hair='short', hairc='#15110f', skin='mid', size=.70, topc='#3f8f6a', legsc='#33415e', shoes='#c9c3b8'),
  'mother':   W(hair='bun', hairc='#1b1412', skin='mid', woman=1, size=.92, sari='#a8323a', sari2='#d9a441', topc='#6e1d28', shoes='#6b4a34'),
  'auntie':   W(hair='bun', hairc='#5d5754', skin='old', woman=1, size=.91, big=1.08, sari='#8c3f2c', sari2='#c98a34', topc='#3f5a48', shoes='#5a4030'),
  'uncle':    W(hair='short', hairc='#7a7572', skin='old', hat='topi', hatc='#9a3f42', hat2='#e7dcc6', over='vest', overc='#3f342c', topc='#ddd6c6', legsc='#cfc6b2', shoes='#2a211b', size=.97),
  'oldwoman': W(hair='bun', hairc='#a09b97', skin='old', woman=1, size=.88, hat='scarf', hatc='#5a3a6a', sari='#6a4a3a', sari2='#b98a4a', topc='#3b2f4c', shoes='#3a2c25'),
  'nurse':    W(hair='bun', hairc='#1d1613', skin='mid', woman=1, size=.93, topc='#e9eef2', legs='skirt', legsc='#e6ebf0', over='cardigan', overc='#23335c', shoes='#e6e4e0', hat='nurse', hatc='#f2f4f6'),
  'doctor':   W(hair='short', hairc='#2a2523', skin='mid', topc='#4f8a86', legsc='#4f8a86', shoes='#dfe3e2', hat='surgeon', hatc='#4f8a86', gown='#4f8a86'),
  'man1':     W(hair='short', hairc='#1a1513', skin='brown', topc='#a89a78', legsc='#40464f', shoes='#2a2320'),
  'man2':     W(hair='curly', hairc='#17120f', skin='mid', over='jacket', overc='#3c4a3c', topc='#b9b4a6', legsc='#2f3540', shoes='#443a30'),
  'man3':     W(hair='short', hairc='#17120f', skin='mid', topc='#c4c8cc', legsc='#57503f', shoes='#241d18', hat='cap', hatc='#2c4a6e'),
  'girl1':    W(hair='long', hairc='#1a1210', skin='mid', woman=1, size=.93, topc='#b34a62', kurta=1, legsc='#2f2f38', shoes='#8a5a3a'),
  'girl2':    W(hair='pony', hairc='#1a1210', skin='brown', woman=1, size=.95, topc='#4a8a9a', legsc='#39466a', shoes='#d8d2c8'),
  'riya':     W(hair='long', hairc='#241815', skin='mid', woman=1, size=.93, topc='#8a3f7a', over='cardigan', overc='#c9b8a4', legsc='#3a4766', shoes='#d9cfc2'),
}
def arms(ax, n): return {'L': 1, 'R': -1}[n]
def body(P, o):
    """name of the cloth or skin -> distances"""
    ax = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); w = o.get('big', 1.0); wo = o.get('woman'); be = o.get('belly', 1.0); D = {}
    def add(k, d, r=0): D[k] = d.astype(F) if k not in D else (su(D[k], d, r) if r else np.minimum(D[k], d)).astype(F)
    # head: an egg with a chin, a brow and the hint of a nose; nothing drawn on it
    h = J['head']; H = P - v(0, 0, 0); hx, hz = h[0] + .006, h[2] + .078
    d = ell(P, (hx, 0, hz + .018), (.096, .076, .092)); d = su(d, ell(P, (hx + .026, 0, hz - .050), (.060, .054 if wo else .058, .064), 10), .045); d = su(d, cap(ax, (hx + .076, .012, hz + .016), (hx + .064, .040, hz + .017), .012, .010), .03); d = su(d, cap(P, (hx + .086, 0, hz + .010), (hx + .099, 0, hz - .016), .009, .012), .022)
    d = su(d, ell(ax, (hx - .004, .077, hz - .004), (.017, .008, .028), -10), .007); d = su(d, cap(P, (J['neck'][0], 0, J['neck'][2] - .05), (hx - .012, 0, hz - .062), .050 if wo else .057, .046 if wo else .052), .03); add('skin', d)
    x, y, z = hx, 0, hz; st = o.get('hair', 'short'); strands = .0014 * np.sin(P[..., 1] * 430 + 5 * np.sin(P[..., 2] * 24)) + .0018 * noise(P, 60, 3); front = P[..., 0] - (x + .060 - 1.4 * np.maximum(0, z + .070 - P[..., 2]) - .45 * np.abs(P[..., 1]) * (P[..., 2] < z + .05))
    if st in ('short', 'curly'):
        r = .007 * noise(P, 110, 5) if st == 'curly' else .003 * noise(P, 80, 5); d = ell(P, (x - .009, 0, z + .030), (.106, .087, .100)) - r; d = np.maximum(d, (z - .030 - P[..., 2]) - .02 * (P[..., 0] < x - .02)); d = np.maximum(d, front); add('hair', d + strands)
    else:
        d = np.maximum(ell(P, (x - .007, 0, z + .026), (.106, .088, .098)), front); d = np.maximum(d, (z - .070) - P[..., 2])
        if st == 'bun': d = su(d, ell(P, (x - .102, 0, z - .010), (.038, .045, .040)), .02)
        if st == 'long': d = su(d, ell(P, (x - .070, 0, z - .090), (.046, .086, .130)), .03); d = su(d, cap(ax, (x - .02, .074, z + .01), (x - .010, .088, z - .125), .026, .018), .022)
        if st == 'pony': d = su(d, ell(P, (x - .108, 0, z + .042), (.030, .030, .030)), .012); d = su(d, cap(P, (x - .112, 0, z + .040), (x - .150, .012, z - .070), .030, .034), .02); d = su(d, cap(P, (x - .150, .012, z - .070), (x - .128, .018, z - .175), .034, .010), .03)
        add('hair', d + strands)
    t = o.get('hat')
    if t == 'topi': q = P - v(x - .012, 0, z + .050); k = np.clip(q[..., 2] / .085, 0, 1); rr = np.sqrt((q[..., 0] / 1.13) ** 2 + (q[..., 1] / .93) ** 2) - (.0965 - .024 * k + .0015 * noise(P, 50, 4)); add('hat', np.maximum(np.maximum(rr, q[..., 2] - .080 + .10 * np.abs(q[..., 1])), -q[..., 2] - .012))
    if t == 'cap': d = np.maximum(ell(P, (x - .008, 0, z + .036), (.112, .094, .098)), z + .040 - P[..., 2]); add('hat', np.minimum(d, np.maximum(ell(P, (x + .100, 0, z + .046), (.080, .078, .012), 8), x + .04 - P[..., 0])))
    if t == 'scarf': d = np.maximum(ell(P, (x - .012, 0, z + .024), (.115, .098, .110)) - .003 * noise(P, 55, 6), P[..., 0] - (x + .058 - 1.1 * np.maximum(0, z + .070 - P[..., 2]))); add('hat', su(d, cap(P, (x - .070, 0, z - .03), (x - .060, 0, z - .15), .052, .040), .04))
    if t == 'surgeon': add('hat', np.maximum(ell(P, (x - .010, 0, z + .034), (.115, .096, .104)) - .002 * noise(P, 50, 6), z + .022 - P[..., 2] + .25 * np.maximum(0, x - P[..., 0])))
    if t == 'nurse': add('hat', np.maximum(box(P, (x - .020, 0, z + .108), (.046, .056, .034), .012, -18), -9))
    if o.get('phones'): n = J['neck']; q = np.abs(ln(np.stack([P[..., 1], P[..., 0] - n[0] - .012], -1)) - .082) - .006; add('phones', np.maximum(q, np.abs(P[..., 2] - n[2] - .012 + .35 * (P[..., 0] - n[0])) - .010)); add('phones', ell(ax, (n[0] + .082, .046, n[2] - .040), (.024, .030, .034)))
    # hands
    S, E, WR = J['uarmL'].copy(), J['farmL'].copy(), J['handL'].copy(); S[1] *= (.5 + .5 * w) * (.93 if wo else 1); E[1] *= (.93 if wo else 1); dirn = (WR - E) / np.linalg.norm(WR - E); side = np.array([1, 0, 0], F); th = .92 if wo else 1.0
    at = lambda f, s, k=0: tuple(WR + dirn * f + side * s + np.array([0, k, 0], F)); d = su(cap(ax, tuple(WR), at(.030, .0), .025 * th, .026 * th), box_o(ax, WR + dirn * .062, dirn, side, (.044, .038 * th, .0145)), .014)
    for k in range(4): s = (.030 - .0195 * k) * th; f = .100 - .006 * abs(k - 1.4); d = su(d, cap(ax, at(f - .012, s), at(f + .028, s, -.010), .0088 * th, .0082 * th), .004); d = su(d, cap(ax, at(f + .028, s, -.010), at(f + .056 - .004 * abs(k - 1.4), s * .92, -.032), .0082 * th, .0068 * th), .003)
    d = su(d, cap(ax, at(.022, .030 * th, -.004), at(.066, .052 * th, -.022), .0115 * th, .0095 * th), .008); d = su(d, cap(ax, at(.066, .052 * th, -.022), at(.094, .050 * th, -.036), .0095 * th, .0075 * th), .004); add('skin', d)
    suit = o.get('suit'); sl = 1.08 if suit or o.get('over') in ('jacket', 'cardigan') else .96; arm = su(cap(ax, tuple(S), tuple(E), .057 * sl * th * (.5 + .5 * w), .047 * sl * th), cap(ax, tuple(E), tuple(E + (WR - E) * .95), .047 * sl * th, .034 * sl * th), .035)
    g = np.exp(-(ln(ax - E) / .085) ** 2); arm = arm + (.0045 * g + .0005) * np.sin((ax[..., 1] * .55 + ax[..., 2] * .85) * 125 + 4 * noise(P, 20, 7)) + .003 * noise(P, 24, 8)
    # legs
    T, K, A = J['thighL'], J['shinL'], J['footL']; r = (1.0 if not wo else .98) * (1.06 if suit else 1); low = o.get('legs', 'trousers'); leg = su(cap(ax, tuple(T + v(0, .004, 0)), tuple(K), .088 * r * w, .062 * r), cap(ax, tuple(K), tuple(A + v(.004, 0, .03)), .061 * r, .050 * r), .04)
    hip = ell(P, (-.012, 0, .955), (.118 * w, (.172 if wo else .160) * w, .110)); d = su(leg, hip, .06)
    kn = np.exp(-((P[..., 2] - K[2]) / .07) ** 2); an = np.exp(-((P[..., 2] - A[2] - .05) / .05) ** 2); d = d + (.0030 * kn + .0045 * an) * np.sin(P[..., 2] * 120 + 5 * noise(P, 11, 2) + 30 * P[..., 0]) + .0034 * noise(P, 21, 1) + .0022 * np.sin(np.arctan2(P[..., 0], ax[..., 1] - .1) * 3 + 9 * P[..., 2]); d = np.maximum(d, A[2] - .012 - P[..., 2])
    if low == 'skirt' or o.get('sari'):
        q = P[..., 2]; k = np.clip((.98 - q) / .90, 0, 1); rx, ry = .108 + .055 * k + .018 * np.sin(k * 3), .165 + .030 * k; ang = np.arctan2(P[..., 1], P[..., 0]); f = np.sqrt((P[..., 0] / rx) ** 2 + (P[..., 1] / ry) ** 2); pl = .010 * k * np.sin(ang * 13 + 2 * noise(P, 6, 5)) * (1 if low == 'skirt' else .8); s_ = (f - 1) * np.minimum(rx, ry) * .82 - pl; s_ = np.maximum(s_, np.maximum(.085 - q if o.get('sari') else .36 - q, q - 1.02)); d = su(hip, s_, .03) if o.get('sari') else np.minimum(d, s_)
        if low == 'skirt': add('skin', cap(ax, tuple(K), tuple(A + v(0, 0, .02)), .050, .036)); d = su(hip, s_, .03)
    add('legs', d)
    s = su(cap(ax, (A[0] - .020, A[1], .050), (A[0] + .100, A[1] + .010, .036), .042, .036), ell(ax, (A[0] + .135, A[1] + .012, .034), (.060, .044, .030)), .02); s = su(s, cap(ax, tuple(A + v(0, 0, .02)), (A[0] - .01, A[1], .06), .042, .042), .02); add('shoes', np.maximum(s, .004 - P[..., 2]))
    # the trunk
    b = ell(P, (-.008 + (be - 1) * .055, 0, 1.075 + (be - 1) * .01), (.104 * w * (1 + (be - 1) * .55), (.138 if wo else .146) * w * (1 + (be - 1) * .18), .150)); b = su(b, ell(P, (-.010, 0, 1.285), (.110 * w, (.146 if wo else .165) * w, .150)), .08); b = su(b, cap(ax, (J['neck'][0] - .008, .03, 1.448), tuple(S + v(0, -.012, .010)), .048, .056 * th), .05)
    if wo: b = su(b, ell(ax, (.070, .064, 1.275), (.050, .056, .056)), .05)
    b = su(b, arm, .035); b = b + .0040 * np.exp(-((P[..., 2] - 1.03) / .08) ** 2) * np.sin(P[..., 2] * 95 + 6 * noise(P, 10, 11)) + .0040 * noise(P, 20, 12); hem = (.60 if o.get('kurta') else .915) if not suit else .80
    if o.get('kurta') or o.get('gown'): q = P[..., 2]; k = np.clip((1.0 - q) / .4, 0, 1); f = np.sqrt((P[..., 0] / (.116 + .035 * k)) ** 2 + (P[..., 1] / (.170 + .030 * k)) ** 2); b = su(b, np.maximum((f - 1) * .11 - .004 * np.sin(np.arctan2(P[..., 1], P[..., 0]) * 11), q - 1.05), .03)
    b = np.maximum(b, hem - P[..., 2]); neckline = P[..., 2] - (1.462 + .10 * (J['neck'][0] - .01 - P[..., 0])); add('top', np.maximum(b, neckline)); top = D['top']; chest = .100 * w; ov = o.get('over')
    if suit: add('top', np.maximum(np.abs(ell(P, (J['neck'][0] + .004, 0, 1.470), (.074, .070, .060))) - .005, np.abs(P[..., 2] - 1.476) - .022)); add('belt', np.maximum(np.maximum(np.abs(P[..., 2] - 1.005 - .004 * noise(P, 9, 3)) - .018, np.abs(P[..., 1]) - .26), np.minimum(b, hip) - .006))
    if o.get('collar'): add('top', np.maximum(np.abs(ell(P, (J['neck'][0] + .008, 0, 1.462), (.074, .070, .058))) - .004, np.abs(P[..., 2] - 1.468 - .1 * (J['neck'][0] - P[..., 0])) - .018))
    if o.get('tie'): add('tie', np.minimum(cap(P, (.066, 0, 1.440), (.078, 0, 1.415), .012, .009), cap(P, (.080, 0, 1.415), (chest + .022, 0, 1.10), .011, .024) + 0))
    if ov in ('jacket', 'vest', 'cardigan'):
        tk = .014 if ov == 'jacket' else .010; gap = .014 + .20 * np.clip(P[..., 2] - 1.18, 0, .3) + (.022 if ov == 'cardigan' else 0); inner = np.minimum(gap - np.abs(P[..., 1]), P[..., 0] - .02); base = np.maximum(b, neckline - .006); base = su(base, np.maximum(hip - .012, .88 - P[..., 2]), .03); d = base - tk; d = np.maximum(d, inner); d = np.maximum(d, (.875 if ov != 'cardigan' else .80) - P[..., 2])
        if ov == 'vest': d = np.maximum(d, (np.abs(P[..., 1]) - .158 * w) * .9)
        if ov == 'jacket': d = su(d, cap(ax, (J['neck'][0] - .045, .025, 1.478), (J['neck'][0] + .050, .058, 1.455), .018, .017), .010); d = su(d, cap(ax, (J['neck'][0] + .050, .058, 1.455), (chest + .008, .032, 1.28), .014, .007), .010)
        add('over', d + .0018 * noise(P, 38, 21))
    if ov == 'shawl': d = np.maximum(top - .016, (1.16 + .03 * np.sin(P[..., 1] * 20)) - P[..., 2] - .3 * np.clip(np.abs(P[..., 1]) - .1, 0, .2)); d = su(d, cap(ax, (J['neck'][0] - .055, .02, 1.476), (.030, .080, 1.445), .026, .024), .02); add('over', d + .003 * noise(P, 26, 22))
    if o.get('sari'):
        t_ = (P[..., 1] - .040) * .80 - (P[..., 2] - 1.23) * .60; d = np.maximum(top - .012, np.abs(t_) - .095); d = np.maximum(d, -(cap(ax, tuple(S), tuple(E), .060, .05))); fall = np.maximum(np.maximum(np.abs(P[..., 0] + .118) - .012, np.abs(P[..., 1] - .085) - .085), np.maximum(P[..., 2] - 1.42, .62 - P[..., 2])); add('over', su(d, fall - .003, .03) + .0035 * np.sin(t_ * 190 + 2 * noise(P, 20, 31)))
    return D
def box_o(P, c, a, b, h, r=.010):      # a box along a and b
    n = np.cross(a, b); q = P - c; q = np.stack([q @ a, q @ b, q @ n.astype(F)], -1); q = np.abs(q) - (v(*h) - r); return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
ORDER = {'phones': .002, 'tie': .0015, 'over': .0010, 'hat': .0012, 'hair': .0006, 'belt': .0015, 'top': .0004}
def sample(P, o, n=150000): L = [body(P[i:i + n], o) for i in range(0, len(P), n)]; return {k: np.concatenate([q[k] for q in L]) for k in L[0]}
least = lambda P, o: np.min(np.stack(list(sample(P, o).values())), 0)
def colours(V, N, o):
    part = sample(V, o); names = list(part); M = np.stack([part[k] for k in names]) - np.array([ORDER.get(k, 0) for k in names], F)[:, None]; who = np.argmin(M, 0); C = np.zeros((len(V), 3), F); is_ = lambda k: who == names.index(k) if k in names else np.zeros(len(V), bool); X, Y, Z = V.T
    weave = 1 + .05 * noise(V, 300, 61) + .07 * noise(V, 28, 62); su_ = o.get('suit')
    for k, c in (('legs', su_ or o.get('sari') or o.get('legsc')), ('top', su_ or o.get('topc')), ('over', o.get('overc') or o.get('sari')), ('hat', o.get('hatc')), ('hair', o['hairc']), ('shoes', o['shoes']), ('phones', o.get('phones')), ('tie', o.get('tie')), ('belt', '#26262a')):
        if c: m = is_(k); C[m] = lin(c) * weave[m, None]
    if o.get('kurta'): m = is_('legs') & (Z > .66); C[m] = lin(o['topc']) * weave[m, None]      # (what shows of the trousers at the slit's top)
    m = is_('skin'); C[m] = lin(SKIN[o['skin']]) * (1 + .05 * noise(V, 200, 64) + .06 * noise(V, 40, 65))[m, None]; m = is_('hair'); C[m] *= (1 + .3 * np.sin(Y[m] * 800 + 5 * np.sin(Z[m] * 40)))[:, None]
    if su_ and o.get('suit2') != su_:      # stripes down the sleeves and sides, and a broad band over the chest
        m = is_('top') | is_('legs'); a = np.abs(Y); arm = a > .215; e = lambda d: np.clip(.5 - d / .009, 0, 1); f = m * np.maximum(np.where(arm, e(np.abs(X + .015) - .017), 0), np.where(~arm, np.maximum(e(np.abs(X + .004) - .022) * (Z < 1.0) * (a > .12), e(np.abs(Z - 1.31) - .04)), 0)); C += (lin(o['suit2']) * weave[:, None] - C) * f[:, None]
    if o.get('hat2'): m = is_('hat'); a = np.arctan2(Y, X); u, w = (a * 5.1) % 1 - .5, (Z * 44) % 1 - .5; q = m & (np.abs(u) + np.abs(w) < .36) & (np.abs(u) + np.abs(w) > .13); C[q] = lin(o['hat2'])
    if o.get('sari2'):
        t = (Y - .040) * .80 - (Z - 1.23) * .60; q = is_('over') & (np.abs(np.abs(t) - .084) < .009) | is_('legs') & (Z < .125) | is_('over') & (Z < .68) & (Z > .62) & (X < -.09); C[q] = lin(o['sari2']) * weave[q, None]
        q = (is_('legs') | is_('over')) & ((((Y * 26) % 1 - .5) ** 2 + ((Z * 26) % 1 - .5) ** 2) < .012); C[q] = lin(o['sari2']) * .9
    if o.get('dust'): k = np.clip((.75 - Z) / .75, 0, 1) * .55 + .22 * np.clip(noise(V, 9, 70), 0, 1); m = ~is_('hair') & ~is_('skin'); C[m] += ((lin('#a58d68') - C) * (k * o['dust'])[:, None])[m]
    ao = np.zeros(len(V), F)
    for d in (.012, .035, .08): ao += np.clip(least(V + N * d, o) / d, 0, 1) / 3
    return np.clip(C * np.clip(.42 + .58 * ao, 0, 1)[:, None], 0, 1), who, names
def weights(V, who, names, o):
    """how much each bone moves a point: by the distance to the bones, arms only with arms, legs only with legs"""
    P, n = V, len(BONES); seg = {'hips': ((0, 0, .90), (0, 0, 1.02)), 'spine': ((0, 0, 1.06), (0, 0, 1.18)), 'chest': ((0, 0, 1.24), (0, 0, 1.42)), 'neck': (J['neck'], J['head']), 'head': ((0, 0, 1.60), (0, 0, 1.72))}
    for s in 'LR':
        seg['uarm' + s] = (J['uarm' + s], J['farm' + s]); seg['farm' + s] = (J['farm' + s], J['hand' + s]); seg['hand' + s] = (J['hand' + s], J['hand' + s] + (J['hand' + s] - J['farm' + s]) * .6); seg['thigh' + s] = (J['thigh' + s] - v(0, 0, .03), J['shin' + s]); seg['shin' + s] = (J['shin' + s], J['foot' + s]); seg['foot' + s] = (J['foot' + s] - v(0, 0, .03), J['foot' + s] + v(.14, 0, -.05))
    D = np.stack([cap(P, tuple(map(float, seg[b][0])), tuple(map(float, seg[b][1])), 0) for b, _, _ in BONES], -1); X, Y, Z = P.T; arm = np.zeros(len(P), F)
    # how far out along the arm: past the armpit's line only the arm's bones count
    a = J['uarmL']; e = J['farmL']; al = (e - a) / np.linalg.norm(e - a); t = (np.stack([X, np.abs(Y), Z], -1) - a) @ al; arm = np.clip((t + .055) / .12, 0, 1); arm = arm * arm * (3 - 2 * arm) * np.clip((np.abs(Y) - .115) / .045, 0, 1) * (np.stack([D[:, 5], D[:, 6], D[:, 7], D[:, 8], D[:, 9], D[:, 10]], -1).min(1) < .10)
    K = np.exp(-(D / .055) ** 2) + 1e-9; left = Y > 0; soft = 1 / (1 + np.exp(-Y / .022))
    for i in (5, 6, 7): K[:, i] *= arm * left
    for i in (8, 9, 10): K[:, i] *= arm * ~left
    for i in range(5): K[:, i] *= (1 - arm)
    for i in (11, 12, 13): K[:, i] *= soft * (1 - arm)
    for i in (14, 15, 16): K[:, i] *= (1 - soft) * (1 - arm)
    up = np.clip((Z - .90) / .10, 0, 1); K[:, [11, 12, 13, 14, 15, 16]] *= (1 - up)[:, None]; K[:, [1, 2, 3, 4]] *= np.clip((Z - .93) / .08, 0, 1)[:, None]; K[:, 4] = np.where(Z > 1.57, 1, K[:, 4]) * (1 - arm); K[:, :4] *= np.where(Z > 1.60, 0, 1)[:, None]
    hairhat = np.isin(who, [names.index(k) for k in ('hair', 'hat') if k in names]); K[hairhat] = 0; K[hairhat, 4] = 1
    if o.get('sari') or o.get('legs') == 'skirt' or o.get('kurta') or o.get('gown'):      # long cloth goes with both legs, and lags at its foot
        m = np.isin(who, [names.index(k) for k in ('legs', 'top', 'over') if k in names]) & (Z < .94) & (arm < .5); s = np.clip(.5 + Y / .22, .12, .88); k = np.clip((.94 - Z) / .16, 0, 1); q = np.clip((.52 - Z) / .16, 0, 1) * .85; L = np.zeros((m.sum(), n), F); s, k, q = s[m], k[m], q[m]; L[:, 0] = 1 - k * .82; L[:, 11] = k * .82 * s * (1 - q); L[:, 12] = k * .82 * s * q; L[:, 14] = k * .82 * (1 - s) * (1 - q); L[:, 15] = k * .82 * (1 - s) * q; K[m] = L
    I = np.argsort(-K, 1)[:, :4]; w = np.take_along_axis(K, I, 1); w /= w.sum(1, keepdims=True); return I.astype(np.uint8), w
def thin(V, T, keep):
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('p'); me.from_pydata(V.tolist(), [], T.tolist()); ob = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, keep / len(T)); g = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    g.calc_loop_triangles(); V = np.empty(3 * len(g.vertices), F); g.vertices.foreach_get('co', V); T = np.empty(3 * len(g.loop_triangles), np.int32); g.loop_triangles.foreach_get('vertices', T); return V.reshape(-1, 3), T.reshape(-1, 3)
HERO = ('kaji', 'kaji2', 'kaji3', 'maya', 'kriti', 'kriti7', 'hari', 'bikram', 'mother', 'utsav', 'sushil')
def make(name, o, step=.0062, keep=26000):
    if name in HERO: step, keep = .0046, 64000
    lo, hi = np.array([-.30, -.66, -.01], F), np.array([.34, .66, 1.86], F); A = [np.arange(lo[k], hi[k], step, F) for k in range(3)]; D = np.empty([len(a) for a in A], F)
    for i in range(0, len(A[0]), 12): G = np.stack(np.meshgrid(A[0][i:i + 12], A[1], A[2], indexing='ij'), -1); D[i:i + 12] = np.min(np.stack(list(body(G, o).values())), 0)
    V, T, _, _ = marching_cubes(D, 0, spacing=(step,) * 3); V, T = thin(V.astype(F) + lo, T[:, ::-1] if False else T, keep)
    grad = lambda P: np.stack([least(P + np.eye(3, dtype=F)[k] * .0014, o) - least(P - np.eye(3, dtype=F)[k] * .0014, o) for k in range(3)], -1); N = grad(V); N /= np.maximum(1e-6, np.linalg.norm(N, axis=1, keepdims=True)); C, who, names = colours(V, N, o); I, w = weights(V, who, names, o)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T if (f * N[T[:, 0]]).sum() > 0 else T[:, ::-1]; Q = np.round(w * 255).astype(np.int32); Q[:, 0] += 255 - Q.sum(1); s = o.get('size', 1.0)
    os.makedirs(OUT, exist_ok=True); rec = np.zeros(len(V), dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('c', 'u1', 3), ('b', 'u1', 4), ('w', 'u1', 4)]); rec['p'] = V; rec['n'] = np.round(N * 127); rec['c'] = np.round(np.sqrt(C) * 255); rec['b'] = I; rec['w'] = np.clip(Q, 0, 255)
    open(f'{OUT}/{name}.bin', 'wb').write(b'PPL2' + struct.pack('<IIf', len(V), len(T), s) + rec.tobytes() + T.astype('<u4').tobytes())
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import json; from skin import Person, neck, settle, shoulders, write_weights; stand = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stand.json'))); write_weights(shoulders(Person(f'{OUT}/{name}.bin')), f'{OUT}/{name}.bin'); write_weights(neck(settle(Person(f'{OUT}/{name}.bin'), stand)), f'{OUT}/{name}.bin'); return len(V), len(T)
if __name__ == '__main__':
    for name in (sys.argv[1].split(',') if len(sys.argv) > 1 else PEOPLE): t = time.time(); print(name, *make(name, PEOPLE[name]), round(time.time() - t), 's', flush=True)
