"""What a car has behind its skin, seen only once a crash has opened it: the beam behind the bumper, radiator and fans, engine, frame, wheel
towers, the boot's floor, the beams in the doors, the frame under the bonnet. Made from numbers, as the car itself (tools/car_sabre2).

    python build.py sabre ../../cars/sabre_inner.glb        # 2 s; needs numpy and scipy

A new car: copy a line of CARS and change its measures (metres; x forward, y left, z up, 0 on the ground between the axles). Everything is placed
from them, and bonnet and doors are read from the car's own model, so the frame under the bonnet fits it. Then look: tools/headless/crash_look.mjs.
Names: In_Front, In_Rear, In_Side are shown when that end is open; In_Part_<part> goes with a part of the car's damage list.
Finishes are the spots of FINISH in damageview.js, in the same order. What is hard (an engine) moves whole in a crash; `soft=True` bends."""
import json, struct, sys, os
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'car_sabre2'))
from sdfkit import Mesh, join
from geo import box as _box, tube as _tube, turn as _turn, rot, move, shade, ears

FIN = ['steel', 'alu', 'black', 'foam', 'primer', 'cast', 'rubber', 'fins', 'zinc', 'red', 'blue', 'white', 'copper', 'dirt', 'yellow', 'glass']
CARS = {
    # nose, tail: the skin's ends; half: half the body's width at the wheels; axle: front and rear; hood: front edge (x, z) and rear edge (x, z); belt: the doors' top;
    # sill: its height; engine: 'flat' or 'inline'; doors: each door's part name -> the node of its skin; bonnet: the node of its skin (and what stands on it)
    'sabre': dict(model='../../sabre_wrs_v2.glb', nose=2.26, tail=-2.33, half=.89, axle=(1.336, -1.336), wheel=.33, hood=((2.10, .76), (.98, .96)), firewall=.93, belt=.95, sill=.24, beam=.53, rbeam=.52, engine='flat', cooler=True, boot=(-1.25, -2.12, .43), seatback=-1.10,
                  bonnet=('Sabre_Hood', 'bonnet'), lid=('Sabre_Trunk_Lid', 'boot'), doors={'doorFL': 'Sabre_Door_Front_L', 'doorFR': 'Sabre_Door_Front_R', 'doorRL': 'Sabre_Door_Rear_L', 'doorRR': 'Sabre_Door_Rear_R'}, pillar=-.25, rear_drive=True),
    'talwar': dict(model='../../talwar_v10.glb', nose=2.20, tail=-2.16, half=.94, axle=(1.31, -1.31), wheel=.335, hood=((2.02, .52), (1.18, .73)), firewall=1.02, belt=.80, sill=.22, beam=.38, rbeam=.52, engine='mid', bank=5, pipe=(.215, .598), cooler=False, boot=(-1.25, -2.05, .42), seatback=-.66,
                   bonnet=('Sabre_Hood', 'bonnet'), lid=('Sabre_Trunk_Lid', 'boot'), doors={'doorFL': 'Sabre_Door_Front_L', 'doorFR': 'Sabre_Door_Front_R'}, pillar=None, rear_drive=True),
    'mx5': dict(model='../../car_v3.glb', nose=2.20, tail=-2.28, half=.93, axle=(1.16, -1.16), wheel=.33, hood=((1.97, .66), (.92, .80)), firewall=.88, belt=.80, sill=.21, beam=.48, rbeam=.52, engine='inline', cooler=False, boot=(-1.35, -2.10, .42), seatback=-.95,
                bonnet=('Car_Bonnet', 'bonnet'), lid=('Car_Boot', 'boot'), doors={'doorFL': 'Car_Door_L', 'doorFR': 'Car_Door_R'}, pillar=None, rear_drive=True),
}

# the cars of tools/cars bring their own lines: tools/cars/finish.py writes them
_more = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cars.json')
if os.path.exists(_more): CARS.update(json.load(open(_more)))

parts = {}
def put(node, m, fin, soft=False):
    m = Mesh(m.P, m.T, N=m.N); i = FIN.index(fin); m.UV = np.tile([((i % 4) + (.72 if soft else .4)) / 4, ((i // 4) + .5) / 4], (len(m.P), 1)); parts.setdefault(node, []).append(m)
box = lambda at, half, R=None, bevel=.004: _box(at, half, bevel, R)
def both(f):
    for s in (1, -1): f(s)
def bar(path, w, h, up=(0, 0, 1), step=.05):
    """A square bar along a path, in short lengths so that it can bend. w across, h upwards."""
    P = np.asarray(path, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = max(2, int(L[-1] / step) + 1); s = np.linspace(0, L[-1], n); C = np.stack([np.interp(s, L, P[:, k]) for k in range(3)], 1)
    t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(np.asarray(up, float), t); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(t, u); q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    V = np.concatenate([C + a * w / 2 * u + b * h / 2 * v for a, b in q]).reshape(4, n, 3).transpose(1, 0, 2).reshape(-1, 3); T = []
    for k in range(n - 1):
        for j in range(4): a, b = 4 * k + j, 4 * k + (j + 1) % 4; T += [(a, b, b + 4), (a, b + 4, a + 4)]
    T += [(0, 2, 1), (0, 3, 2), (4 * n - 4, 4 * n - 3, 4 * n - 2), (4 * n - 4, 4 * n - 2, 4 * n - 1)]; return shade(V, np.array(T), 40)
def sheet(o, u, v, nu, nv, thick=.0, wave=None):
    """A flat sheet with both faces: corner o, sides u and v, in nu x nv pieces. wave(a, b): how far a point stands out, metres."""
    o, u, v = (np.asarray(q, float) for q in (o, u, v)); a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); n = np.cross(u, v); n /= np.linalg.norm(n); P = o + a.reshape(-1, 1) * u + b.reshape(-1, 1) * v
    if wave is not None: P = P + wave(a, b).reshape(-1, 1) * n
    T = []
    for i in range(nu):
        for j in range(nv): p = i * (nv + 1) + j; q = p + nv + 1; T += [(p, q, q + 1), (p, q + 1, p + 1)]
    T = np.array(T); m = shade(P, T, 35); w = shade(P - n * max(thick, .002), T[:, ::-1], 35); return join([m, w])
ribs = lambda n, d: (lambda a, b: d * (np.abs((a * n) % 1 - .5) < .22))
tube = lambda path, r, seg=8: _tube(path, r, seg)
def smooth(path, n=10):
    P = np.asarray(path, float); Q = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = (P[i - 1] + P[i]) / 2 if i > 1 else P[0], P[i], (P[i] + P[i + 1]) / 2 if i < len(P) - 2 else P[-1]; Q += [a * (1 - t) ** 2 + 2 * b * t * (1 - t) + c * t * t for t in np.linspace(0, 1, n)[1:]]
    return Q


# ---------------------------------------------------------------- the car's own panels
def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); o = 28 + n
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC2': 2}[a['type']]
        return np.frombuffer(b, t, a['count'] * k, o + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], k)
    out = {}
    for q in J['nodes']:
        if 'mesh' in q:
            p = J['meshes'][q['mesh']]['primitives'][0]; P = acc(p['attributes']['POSITION']).astype(float); out[q['name']] = Mesh(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1), acc(p['indices']).reshape(-1, 3).astype(int))
    return out
def rims(m):
    """The panel's outline, as closed rows of points, the longest first."""
    _, w = np.unique(np.round(m.P / 2e-4).astype(int), axis=0, return_inverse=True); w = w.ravel(); at = np.zeros((w.max() + 1, 3)); at[w] = m.P; T = w[m.T]; E = {}
    for t in T:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): E[(a, b)] = E.get((a, b), 0) + 1
    nxt = {a: b for (a, b), k in E.items() if (b, a) not in E}; rows = []
    while nxt:
        a = next(iter(nxt)); r = [a]
        while a in nxt: b = nxt.pop(a); r.append(b); a = b
        if len(r) > 8: rows.append(at[r[:-1]])
    return sorted(rows, key=lambda r: -np.linalg.norm(np.diff(r, axis=0), axis=1).sum())
def even(r, step):
    r = np.r_[r, r[:1]]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]; s = np.linspace(0, L[-1], int(L[-1] / step) + 1)[:-1]; return np.stack([np.interp(s, L, r[:, k]) for k in range(3)], 1)


def in_front(C, ax, zw, w, low):
    """An engine under a long bonnet, lengthwise behind the front axle's middle: a V of two banks, or one row. low(x, y): how high it may stand."""
    F = 'In_Front'; n = C.get('bank', 4); row = C['engine'] == 'row'; pitch = .098 if not row else .092; L = n * pitch; x1 = min(ax + .16, C['nose'] - .56); xm = x1 - L / 2; fw = C['firewall']; roof = min(low(x1 - .06, .16), low(xm, .20), low(x1 - L + .04, .16)); z = min(zw + .06, roof - .40); k = min(1.0, (roof - z) / .40)
    put(F, box((xm, 0, z), (L / 2 + .02, .115, .135 * k), bevel=.02), 'cast'); put(F, box((xm, 0, z - .16 * k), (L / 2, .105, .035), bevel=.012), 'black')
    if row:
        put(F, box((xm, .010, z + .185 * k), (L / 2, .090, .070), bevel=.02), 'cast'); put(F, box((xm, .010, z + .275 * k), (L / 2 - .01, .072, .026), bevel=.018), C.get('covers', 'red')); [put(F, box((x1 - pitch * (i + .5), .010, z + .305 * k), (.026, .022, .008)), 'rubber') for i in range(n)]
        for i in range(n): x = x1 - pitch * (i + .5); put(F, tube(smooth([(x, .09, z + .19 * k), (x, .20, z + .22 * k), (x, .26, z + .10)]), .021, 10), 'alu'); put(F, tube(smooth([(x, -.08, z + .17 * k), (x - .01, -.17, z + .13 * k), (xm - L * .3, -.20, z - .04), (xm - L * .5, -.20, z - .16)]), .018, 8), 'steel')
        put(F, box((xm, .275, z + .07), (L / 2 - .02, .05, .055), bevel=.02), 'alu')
        for a in ((xm - .08, xm + .12) if C.get('turbos', 0) > 1 else (xm,) if C.get('turbos') else ()): put(F, _turn([(.03, -.07), (.075, -.05), (.080, .0), (.060, .02), (.075, .04), (.070, .08), (.04, .09), (0, .09)], (a, -.245, z + .04), (1, 0, 0), 22), 'cast'); put(F, _turn([(.045, 0), (.062, .02), (.062, .05), (.04, .06), (0, .06)], (a + .09, -.245, z + .04), (1, 0, 0), 20), 'alu')
    else:
        for s in (1, -1):
            T = rot((1, 0, 0), -45 * s); c = np.array((xm, 0, z + .05 * k)); put(F, box(c + T @ np.array((0, 0, .160 * k)), (L / 2, .078, .085 * k), T, .012), 'cast'); put(F, box(c + T @ np.array((0, 0, .262 * k)), (L / 2, .072, .022), T, .014), C.get('covers', 'red'))
            for i in range(n): x = x1 - pitch * (i + .5); a = c + T @ np.array((0, 0, .185 * k)); put(F, tube(smooth([(x, a[1] + .02 * s, a[2] + .03), (x, a[1] - .05 * s, a[2] + .11 * k), (x, .045 * s, z + .30 * k)]), .019, 10), 'alu'); put(F, tube(smooth([(x, a[1] + .07 * s, a[2] - .05), (x - .02, a[1] + .13 * s, a[2] - .12), (xm - L * .35, a[1] + .10 * s, z - .10), (x1 - L - .06, .20 * s, z - .16)]), .017, 8), 'steel')
            if C.get('turbos'): put(F, _turn([(.03, -.07), (.070, -.05), (.076, .0), (.056, .02), (.070, .04), (.066, .08), (.04, .09), (0, .09)], (x1 - .06, .30 * s, z - .05), (1, 0, 0), 22), 'cast')
        put(F, box((xm, 0, z + .325 * k), (L / 2, .105, .034), bevel=.022), 'black'); [put(F, box((xm - L / 2 + L * (i + .5) / 5, 0, z + .325 * k + .035), (.006, .088, .004)), 'alu') for i in range(5)]
    put(F, box(((x1 - L + fw) / 2 - .02, 0, zw + .02), (max(.04, abs(x1 - L - fw) / 2), .12, .13), bevel=.03), 'cast'); put(F, tube([(x1 - .02, y, min(roof, low(x1 - .02, abs(y))) - .012) for y in np.linspace(-.50 * w, .50 * w, 9)], .014, 10), 'alu')
    return x1 + .02, z


def mid_engine(C, ar, zw, w):
    """A V engine lengthwise behind the seats: two banks, a plenum with its trumpets' covers, headers, the gearbox behind it, the silencer across the tail."""
    R = 'In_Rear'; n = C['bank']; x0 = C.get('engine_x', C['seatback'] - .12); pitch = C.get('pitch', .098); L = n * pitch; xm = x0 - L / 2; z = zw + .02; put(R, box((xm, 0, z), (L / 2 + .02, .115, .135), bevel=.02), 'cast'); put(R, box((xm, 0, z - .16), (L / 2, .105, .035), bevel=.012), 'black')
    for s in (1, -1):
        T = rot((1, 0, 0), -C.get('lean', 45) * s); c = np.array((xm, 0, z + .06)); put(R, box(c + T @ np.array((0, 0, .175)), (L / 2, .080, .095), T, .012), 'cast'); put(R, box(c + T @ np.array((0, 0, .290)), (L / 2, .076, .024), T, .014), 'red')
        for i in range(n):
            x = x0 - pitch * (i + .5); a = c + T @ np.array((0, 0, .200)); put(R, tube(smooth([(x, a[1] + .02 * s, a[2] + .04), (x, a[1] - .06 * s, a[2] + .13), (x, .050 * s, z + .335)]), .020, 10), 'alu'); put(R, tube(smooth([(x, a[1] + .075 * s, a[2] - .05), (x - .02, a[1] + .15 * s, a[2] - .12), (xm - L * .35, a[1] + .13 * s, z - .10), (x0 - L - .10, .24 * s, z - .10)]), .018, 8), 'steel')
        put(R, tube(smooth([(x0 - L - .08, .24 * s, z - .10), (ar - .20, .30 * s, z - .06), (ar - .42, .30 * s, z + .10), (ar - .60, C['pipe'][0] * s, C['pipe'][1])]), .034, 12), 'steel')
        put(R, sheet((x0 - .02, .50 * w * s, z - .10), (-(L + .30), 0, 0), (0, 0, .34), 10, 6, .004, ribs(4, .008 * s)), 'primer', True); put(R, tube([(ar, .56 * w * s, zw), (ar, .53 * w * s, zw + .34)], .028, 12), 'black')
    put(R, box((xm, 0, z + .345), (L / 2 + .02, .095, .036), bevel=.022), 'black'); [put(R, box((xm - L / 2 + L * (i + .5) / 5, 0, z + .383), (.006, .080, .004)), 'alu') for i in range(5)]
    put(R, box((x0 - L - .20, 0, zw + .02), (.17, .12, .13), bevel=.03), 'cast'); [put(R, box((x0 - L - .10 - .05 * i, 0, zw + .02), (.005, .128, .138)), 'cast') for i in range(5)]
    put(R, _turn([(0, -.34), (.085, -.34), (.105, -.30), (.105, .30), (.085, .34), (0, .34)], (C['tail'] + .36, 0, C['pipe'][1] - .02), (0, 1, 0), 24), 'steel'); put(R, bar([(x0 + .02, y, z + .40) for y in np.linspace(-.52 * w, .52 * w, 9)], .035, .035), 'primer', True)


def build(name):
    C = CARS[name]; car = read(os.path.join(os.path.dirname(os.path.abspath(__file__)), C['model'])); nose, half, ax, ar = C['nose'], C['half'], *C['axle']; (hx, hz), (bx, bz) = C['hood']; from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
    H = car[C['bonnet'][0]].P; f, g = LinearNDInterpolator(H[:, :2], H[:, 2]), NearestNDInterpolator(H[:, :2], H[:, 2])
    def top(x, y): z = f(x, y); return np.where(np.isnan(z), g(x, y), z)          # the bonnet's height there
    F, R, S_ = 'In_Front', 'In_Rear', 'In_Side'; w = half / .89; zb = C['beam']; rad = nose - .31; low = zb - .30

    # ---- the front, from the bumper back
    bow = lambda x, y, k=.24: x - k * (y / half) ** 2
    ys = np.linspace(-.63 * w, .63 * w, 15); put(F, bar([(bow(nose - .115, y), y, zb) for y in ys], .055, .115), 'zinc', True); put(F, bar([(bow(nose - .060, y), y, zb) for y in ys * .97], .05, .085), 'foam', True)
    for z in (-.03, .03): put(F, bar([(bow(nose - .084, y), y, zb + z) for y in ys * .99], .012, .018), 'steel', True)
    def front(s):
        y = .47 * w * s; put(F, box((nose - .26, y, zb), (.095, .040, .050)), 'zinc', True); [put(F, box((nose - .20 - .05 * k, y, zb), (.006, .046, .056)), 'steel') for k in range(3)]
        put(F, bar([(nose - .35, y, zb - .01), (ax + .18, .46 * w * s, zb - .03), (ax - .2, .43 * w * s, zb - .10), (C['firewall'] - .02, .40 * w * s, zb - .22)], .070, .105), 'primer', True)
        put(F, box((nose - .36, y, zb), (.008, .070, .075)), 'steel'); [put(F, _turn([(0, .012), (.009, .012), (.009, 0), (0, 0)], (nose - .352, y + a, zb + b), (1, 0, 0), 6), 'zinc') for a in (-.05, .05) for b in (-.055, .055)]
        # the wing's inner side: an upper rail, a sheet with pressed ribs, the tower
        zt = min(bz, float(top(ax, .55 * w))) - .07; put(F, bar([(nose - .42, .62 * w * s, hz - .07), (ax + .15, .66 * w * s, zt - .02), (C['firewall'], .69 * w * s, bz - .09)], .05, .065), 'primer', True)
        o = (C['firewall'], .585 * w * s, zb - .10); put(F, sheet(o, (nose - .50 - o[0], 0, 0), (0, 0, hz - zb - .0), 16, 4, .002, ribs(5, .012 * s)), 'primer', True)
        put(F, _turn([(.150, -.30), (.125, -.02), (.110, 0), (.055, .010), (.050, 0), (.0, 0)], (ax, .545 * w * s, zt + .015), (0, -.10 * s, 1), 20), 'primer'); put(F, _turn([(.045, 0), (.045, .018), (.018, .024), (.018, .04), (0, .04)], (ax, .545 * w * s, zt + .02), (0, -.10 * s, 1), 14), 'black')
        [put(F, _turn([(.009, 0), (.009, .022), (0, .022)], (ax + .078 * np.cos(a), .545 * w * s + .078 * np.sin(a), zt + .018), (0, -.1 * s, 1), 6), 'zinc') for a in (.5, 2.6, 4.7)]
        # behind the lamp: its black back, bulb caps, a plug and its wires
        put(F, box((nose - .43, .68 * w * s, hz - .075), (.075, .10, .062), rot((0, 0, 1), -24 * s)), 'black'); [put(F, _turn([(.036, 0), (.036, .03), (.03, .036), (0, .036)], (nose - .505, (.63 + .10 * k) * w * s, hz - .075), (-1, 0, 0), 14), 'rubber') for k in (0, 1)]; put(F, tube(smooth([(nose - .54, .64 * w * s, hz - .08), (nose - .60, .60 * w * s, hz - .02), (nose - .58, .52 * w * s, hz - .04), (nose - .52, .40 * w * s, hz - .035)]), .008, 6), 'rubber', True)
        # underneath: arm, drive shaft, track rod, damper, the subframe's leg
        zw = C['wheel']; put(F, bar([(ax - .16, .36 * w * s, zw - .10), (ax - .03, .52 * w * s, zw - .12), (ax, .68 * w * s, zw - .13)], .06, .028), 'black', True); put(F, bar([(ax + .14, .37 * w * s, zw - .10), (ax, .68 * w * s, zw - .13)], .045, .028), 'black', True); put(F, tube([(ax, .16 * s, zw), (ax, .64 * w * s, zw)], .015), 'steel')
        put(F, _turn([(.045, 0), (.055, .03), (.05, .09), (.03, .11), (0, .11)], (ax, .20 * s, zw), (0, s, 0), 14), 'rubber'); put(F, tube([(ax - .13, .30 * s, zw - .02), (ax - .13, .64 * w * s, zw - .03)], .010, 6), 'steel'); put(F, tube([(ax, .62 * w * s, zw - .04), (ax, .56 * w * s, zt - .06)], .026, 12), 'black')
    both(front)
    put(F, bar([(nose - .30 - .10 * (y / .6) ** 2, y, hz - .055) for y in np.linspace(-.60 * w, .60 * w, 13)], .075, .035), 'primer', True); put(F, bar([(nose - .33, y, low) for y in np.linspace(-.45 * w, .45 * w, 9)], .06, .04), 'black', True)
    both(lambda s: put(F, bar([(nose - .33, .43 * w * s, low), (nose - .33, .43 * w * s, hz - .06)], .04, .05, (0, 1, 0)), 'primer', True)); put(F, bar([(nose - .305, 0, low), (nose - .30, 0, hz - .06)], .022, .03, (0, 1, 0)), 'primer', True)
    put(F, _turn([(0, 0), (.030, 0), (.030, .02), (.012, .03), (.012, .05), (0, .05)], (nose - .26, 0, hz - .04), (0, 0, 1), 10), 'zinc')
    # condenser, radiator, fans
    cz = (low + hz - .09) / 2 + .02; hh = (hz - .09 - low) / 2 - .02; rw = .37 * w; put(F, sheet((rad + .055, -rw, cz - hh), (0, 2 * rw, 0), (0, 0, 2 * hh), 14, 10, .012), 'fins', True); put(F, sheet((rad, rw, cz - hh), (0, -2 * rw, 0), (0, 0, 2 * hh), 14, 10, .028), 'fins', True); put(F, sheet((rad + .002, -rw, cz - hh), (0, 2 * rw, 0), (0, 0, 2 * hh), 12, 8, .026), 'fins', True)
    for k in range(17): put(F, bar([(rad + .058, y, cz - hh + 2 * hh * (k + .5) / 17) for y in np.linspace(-rw, rw, 9)], .010, .006), 'alu', True)
    both(lambda s: (put(F, bar([(rad - .012, (rw + .022) * s, cz - hh), (rad - .012, (rw + .022) * s, cz + hh)], .045, .05, (0, 1, 0)), 'black', True), put(F, tube([(rad + .055, (rw + .012) * s, cz - hh), (rad + .055, (rw + .012) * s, cz + hh)], .012, 8), 'alu', True)))
    for s in (1, -1):
        c = np.array((rad - .070, .185 * w * s, cz)); r = min(.155 * w, hh * .92); put(F, _turn([(r, -.03), (r + .018, -.03), (r + .018, .03), (r, .03)], c, (1, 0, 0), 28), 'black'); put(F, _turn([(.045, -.03), (.045, .02), (0, .025)], c, (-1, 0, 0), 14), 'black')
        for k in range(7): a = 2 * np.pi * k / 7; R_ = rot((1, 0, 0), np.degrees(a)) @ rot((0, 1, 0), 0) @ rot((0, 0, 1), 28); put(F, box(c + rot((1, 0, 0), np.degrees(a)) @ np.array((0, .5 * (r + .04), 0)), (.003, (r - .045) / 2, .024), rot((1, 0, 0), np.degrees(a)) @ rot((0, 1, 0), 32)), 'black')
        for k in range(4): a = np.pi / 4 + k * np.pi / 2; put(F, box(c + np.array((-.03, .5 * r * np.cos(a), .5 * r * np.sin(a))), (.006, r / 2, .008), rot((1, 0, 0), np.degrees(a))), 'black')
    put(F, sheet((rad - .042, -rw, cz - hh), (0, 2 * rw, 0), (0, 0, 2 * hh), 10, 8, .003), 'black', True)

    # ---- the engine
    fw = C['firewall']; zw = C['wheel']
    if C['engine'] == 'mid':
        # its engine sits behind the seats: here a deep tray for bags, the battery and the coolers' pipes
        tz = zw + .02; xa, xb = fw + .10, rad - .20; wt = .40 * w; put(F, sheet((xa, -wt, tz), (xb - xa, 0, 0), (0, 2 * wt, 0), 10, 10, .004, ribs(5, .006)), 'black', True)
        for s in (1, -1): put(F, sheet((xa, wt * s, tz), (xb - xa, 0, 0), (0, 0, float(top((xa + xb) / 2, .3)) - .10 - tz), 10, 5, .004, ribs(4, .006 * s)), 'black', True); put(F, tube(smooth([(rad - .02, .30 * w * s, cz - hh * .5), (rad - .18, .46 * w * s, tz - .03), (fw, .30 * w * s, tz - .05), (fw - .3, .22 * w * s, tz - .06)]), .021, 10), 'rubber', True)
        for x_ in (xa, xb): put(F, sheet((x_, -wt, tz), (0, 2 * wt, 0), (0, 0, float(top(x_, .2)) - .10 - tz), 10, 5, .004), 'black', True)
        put(F, box((xb - .12, 0, tz + .07), (.085, .13, .070), bevel=.012), 'black'); put(F, box((xb - .12, .09, tz + .145), (.014, .014, .010)), 'red'); put(F, box((xb - .12, -.09, tz + .145), (.012, .012, .008)), 'zinc')
    else:
        if C['engine'] in ('vee', 'row'): x = ax - .02; z = zw + .20; xt, zt_ = in_front(C, ax, zw, w, lambda x, y: float(top(x, y)) - .06)
        elif C['engine'] == 'flat':
            x = ax + .16; z = zw + .14; put(F, box((x, 0, z), (.205, .125, .125), bevel=.02), 'cast'); [put(F, box((x - .18 + .072 * k, 0, z + .10), (.006, .13, .035)), 'cast') for k in range(6)]
            for s in (1, -1):
                put(F, box((x - .012 * s, .235 * s, z - .005), (.185, .105, .080), bevel=.015), 'cast'); put(F, box((x - .012 * s, .360 * s, z - .008), (.180, .030, .074), bevel=.02), 'black'); [put(F, _turn([(.010, 0), (.010, .014), (0, .014)], (x - .012 * s + a, .390 * s, z + b), (0, s, 0), 6), 'zinc') for a in (-.16, 0, .16) for b in (-.05, .045)]
                [put(F, tube(smooth([(x - .05 + .13 * k, .235 * s, z + .07), (x - .05 + .13 * k, .215 * s, z + .17), (x - .02 + .06 * k, .10 * s, z + .215)]), .023, 10), 'cast') for k in (0, 1)]; [put(F, tube(smooth([(x - .05 + .13 * k, .24 * s, z - .07), (x - .05 + .13 * k, .24 * s, z - .16), (x - .10, .12 * s, z - .20), (x - .16, 0, z - .21)]), .021, 8), 'steel') for k in (0, 1)]
            put(F, box((x + .005, 0, z + .235), (.115, .115, .040), bevel=.02), 'cast'); put(F, _turn([(0, 0), (.036, 0), (.036, .06), (0, .06)], (x + .12, .02, z + .235), (1, 0, 0), 14), 'alu'); xt, zt_ = x + .215, z
        else:      # four in a line, leaning over the front axle's back
            x = ax - .02; z = zw + .20; put(F, box((x, 0, z), (.235, .105, .150), bevel=.02), 'cast'); put(F, box((x, 0, z - .20), (.21, .10, .055), bevel=.02), 'black'); put(F, box((x, .008, z + .185), (.230, .120, .040), bevel=.02), 'cast'); put(F, box((x, .012, z + .235), (.225, .105, .022), bevel=.018), 'black')
            [put(F, box((x - .165 + .11 * k, .012, z + .262), (.030, .028, .012)), 'rubber') for k in range(4)]; [put(F, tube(smooth([(x - .165 + .11 * k, .11, z + .16), (x - .165 + .11 * k, .23, z + .18), (x - .165 + .11 * k, .27, z + .04)]), .023, 10), 'black') for k in range(4)]; put(F, box((x, .275, z + .01), (.20, .05, .055), bevel=.02), 'black')
            [put(F, tube(smooth([(x - .165 + .11 * k, -.11, z + .15), (x - .165 + .09 * k, -.20, z + .12), (x - .10, -.21, z - .10)]), .020, 8), 'steel') for k in range(4)]; xt, zt_ = x + .245, z - .02
        # belt and pulleys in front of it, starter, filter, pipes
        W = [((0, zt_ - .05), .078), ((.17, zt_ + .13), .036), ((0, zt_ + .10), .040), ((-.17, zt_ + .11), .055)]; [put(F, _turn([(0, -.012), (r * .35, -.012), (r * .5, .002), (r, .002), (r, .026), (0, .026)], (xt, y, zz), (1, 0, 0), 24), 'steel') for (y, zz), r in W]; pts = []
        for (y, zz), r in W[:1] + W[1:2] + W[3:]: a0 = np.arctan2(zz - zt_ - .04, y + 1e-6); pts += [(xt + .014, y + r * np.cos(a), zz + r * np.sin(a)) for a in np.linspace(a0 - 1.0, a0 + 1.0, 8)]
        pts = sorted(pts, key=lambda q: np.arctan2(q[2] - zt_ - .05, q[1])); put(F, _tube(pts, .0065, 6, True), 'rubber'); put(F, _turn([(0, 0), (.055, 0), (.06, .02), (.06, .10), (.05, .13), (0, .13)], (xt - .015, .17, zt_ + .13), (-1, 0, 0), 18), 'alu'); put(F, _turn([(0, 0), (.055, 0), (.055, .14), (0, .15)], (xt - .015, -.17, zt_ + .11), (-1, 0, 0), 18), 'cast')
        put(F, box((fw + .16, 0, zw + .03), (.16, .13, .14), bevel=.03), 'cast')
        lid = lambda x, y: float(top(x, y)) - .055
        if C['cooler']:      # the intercooler on top, under the scoop, with its fins
            xi = ax + .02; zi = min(lid(xi - .13, .22), lid(xi + .13, .22)) - .045; Rt = rot((0, 1, 0), 5); put(F, box((xi, 0, zi), (.125, .205, .034), Rt), 'fins'); [put(F, box(np.array((xi, 0, zi)) + Rt @ np.array((-.112 + .0172 * k, 0, .036)), (.0025, .20, .003), Rt), 'alu') for k in range(14)]; [put(F, box((xi, .235 * s, zi), (.125, .032, .042), Rt, .02), 'cast') for s in (1, -1)]
            put(F, tube(smooth([(xi + .05, .25, zi), (xi + .20, .30, zi - .02), (xi + .22, .16, zi - .08), (x + .15, .03, z + .24)]), .032, 12), 'rubber'); put(F, tube(smooth([(xi - .08, -.25, zi), (xi - .20, -.28, zi - .06), (xi - .22, -.22, zi - .22)]), .032, 12), 'alu')
        yb = .44 * w; [put(F, m, fi) for m, fi in ((box((fw + .16, -yb, lid(fw + .16, -yb) - .10), (.095, .085, .085)), 'black'), (box((fw + .16, -yb, lid(fw + .16, -yb) - .012), (.090, .080, .004)), 'white'), (box((fw + .22, -yb - .05, lid(fw + .16, -yb)), (.014, .014, .012)), 'red'), (box((fw + .22, -yb + .05, lid(fw + .16, -yb)), (.012, .012, .010)), 'zinc'))]
        put(F, tube(smooth([(fw + .22, -yb - .05, lid(fw + .16, -yb) + .004), (fw + .34, -yb - .04, lid(fw + .3, -yb) - .02), (fw + .42, -.36, zw + .30), (x, -.28, zw + .15)]), .009, 6), 'red', True)
        xa = nose - .68; za = lid(xa, yb) - .10; put(F, box((xa, yb, za), (.115, .115, .085), bevel=.02), 'black'); [put(F, box((xa - .09 + .036 * k, yb, za + .088), (.006, .10, .005)), 'black') for k in range(6)]; put(F, tube(smooth([(xa - .10, yb - .02, za), (xa - .26, .34, za + .01), (xa - .34, .22, za - .04)]), .036, 12), 'rubber')
        put(F, tube(smooth([(rad - .03, -rw * .9, cz + hh * .8), (rad - .16, -rw * .85, cz + hh * .95), (rad - .20, -.12, cz + hh * .7), (xt, -.05, zt_ + .16)]), .019, 10), 'rubber', True); put(F, tube(smooth([(rad - .03, rw * .9, cz - hh * .8), (rad - .15, rw * .8, cz - hh * .9), (xt, .08, zt_ - .12)]), .019, 10), 'rubber', True)
    yd = .37 * w; put(F, _turn([(0, 0), (.115, 0), (.125, .03), (.115, .075), (.05, .10), (0, .10)], (fw + .01, yd, bz - .20), (1, 0, 0), 24), 'black'); put(F, tube([(fw + .11, yd, bz - .20), (fw + .25, yd, bz - .20)], .020, 10), 'cast'); put(F, box((fw + .18, yd, bz - .150), (.05, .028, .028), bevel=.01), 'white'); put(F, _turn([(.022, 0), (.022, .016), (0, .016)], (fw + .18, yd, bz - .124), (0, 0, 1), 12), 'black')
    put(F, box((nose - .62, -.50 * w, hz - .16), (.07, .05, .085), bevel=.02), 'white'); put(F, _turn([(.024, 0), (.024, .018), (0, .018)], (nose - .62, -.50 * w, hz - .078), (0, 0, 1), 12), 'blue'); put(F, box((fw + .15, -yd + .10, bz - .16), (.05, .06, .05), bevel=.015), 'white')
    # the wall to the cabin, the shield underneath, the subframe and the steering rack
    put(F, sheet((fw, -.68 * w, .30), (0, 1.36 * w, 0), (0, 0, bz - .36), 14, 8, .004, ribs(7, .010)), 'primer', True); put(F, sheet((fw + .016, -.50 * w, .36), (0, 1.0 * w, 0), (0, 0, bz - .50), 8, 5, .004), 'black', True)
    put(F, sheet((fw, -.44 * w, zw - .14), (nose - .30 - fw, 0, 0), (0, .88 * w, 0), 14, 8, .003, ribs(6, .008)), 'black', True); put(F, bar([(ax - .15, y, zw - .09) for y in np.linspace(-.40 * w, .40 * w, 9)], .10, .055), 'black', True); put(F, bar([(ax + .16, y, zw - .10) for y in np.linspace(-.38 * w, .38 * w, 9)], .07, .045), 'black', True); put(F, tube([(ax - .13, -.32, zw - .02), (ax - .13, .32, zw - .02)], .026, 12), 'alu')

    # ---- the rear
    t = C['tail']; zr = C['rbeam']; b0, b1, zf = C['boot']; ys = np.linspace(-.60 * w, .60 * w, 13); rb = lambda x, y: x + .20 * (y / half) ** 2
    put(R, bar([(rb(t + .115, y), y, zr) for y in ys], .05, .11), 'zinc', True); put(R, bar([(rb(t + .07, y), y, zr) for y in ys * .96], .045, .08), 'foam', True)
    def rear(s):
        put(R, box((t + .20, .46 * w * s, zr), (.065, .038, .048)), 'zinc', True); put(R, bar([(t + .26, .46 * w * s, zr - .03), (ar - .20, .46 * w * s, zr - .04), (ar + .10, .43 * w * s, zr + .02), (ar + .42, .46 * w * s, .28)], .07, .09), 'primer', True)
        put(R, sheet((b0, .60 * w * s, zf), (b1 - b0, 0, 0), (0, 0, C['belt'] + .02 - zf), 12, 6, .003, ribs(4, .010 * s)), 'primer', True); put(R, _turn([(.22, -.10), (.23, 0), (.20, .05), (0, .06)], (ar, .56 * w * s, zf + .10), (0, -s, .4), 18), 'primer'); put(R, tube([(ar, .60 * w * s, zw), (ar, .55 * w * s, zf + .30)], .026, 10), 'black')
        put(R, bar([(ar + .10, .20 * s, zw - .06), (ar, .66 * w * s, zw - .08)], .05, .03), 'black', True); put(R, bar([(ar - .14, .22 * s, zw - .02), (ar - .04, .66 * w * s, zw - .04)], .035, .03), 'black', True); put(R, bar([(ar + .45, .56 * w * s, .30), (ar + .05, .66 * w * s, zw - .02)], .04, .05), 'black', True); put(R, tube([(ar, .14 * s, zw), (ar, .66 * w * s, zw)], .014, 8), 'steel')
        put(R, _turn([(0, 0), (.060, .0), (.085, .02), (.085, .24), (.060, .26), (0, .26)], (t + .32, .32 * w * s, .31), (0, s, 0), 18), 'steel'); put(R, tube(smooth([(t + .32, .34 * w * s, .31), (t + .55, .24 * s, .30), (ar - .22, .12 * s, .30), (ar + .30, .05, .27), (ar + .8, .03, .25)]), .024, 10), 'steel', True)
        put(R, box((t + .29, .60 * w * s, zr + .33), (.03, .09, .050), rot((0, 0, 1), 20 * s)), 'black'); put(R, tube(smooth([(t + .32, .58 * w * s, zr + .33), (t + .38, .52 * w * s, zr + .28), (t + .34, .40 * w * s, zr + .20)]), .007, 6), 'rubber', True)
    both(rear); put(R, sheet((t + .20, .60 * w, zf - .02), (0, -1.20 * w, 0), (0, 0, min(.32, C['belt'] - zf - .12)), 16, 6, .003, ribs(5, .010)), 'primer', True); put(R, bar([(rb(t + .19, y), y, zf + .32) for y in ys], .05, .035), 'primer', True)
    if C['engine'] == 'mid': mid_engine(C, ar, zw, w)
    else:
        put(R, sheet((b1 + .06, -.60 * w, zf), (b0 - b1 - .06, 0, 0), (0, 1.20 * w, 0), 12, 14, .003, ribs(5, .008)), 'primer', True); put(R, sheet((b1 + .09, -.55 * w, zf + .012), ((b0 - b1) * .92 - .06, 0, 0), (0, 1.10 * w, 0), 8, 8, .006), 'black', True); put(R, _turn([(.30, 0), (.27, -.15), (.24, -.16), (0, -.16)], ((b0 + b1) / 2 - .05, 0, zf), (0, 0, 1), 28), 'primer')
    put(R, sheet((C['seatback'], -.60 * w, zf - .05), (0, 1.20 * w, 0), (-.10, 0, C['belt'] - zf - .02), 8, 5, .004), 'black', True); put(R, _turn([(0, -.10), (.07, -.10), (.115, -.05), (.115, .05), (.08, .11), (0, .11)], (ar, 0, zw), (1, 0, 0), 18), 'cast'); put(R, bar([(ar + .16, y, zw + .04) for y in np.linspace(-.42 * w, .42 * w, 9)], .07, .05), 'black', True); put(R, bar([(ar - .18, y, zw + .04) for y in np.linspace(-.42 * w, .42 * w, 9)], .07, .05), 'black', True)

    # ---- the sides: the sill's steel, the middle pillar
    def sides(s):
        put(S_, bar([(ax - .42, (half - .115) * s, C['sill']), (ar + .42, (half - .115) * s, C['sill'] + .01)], .085, .11), 'primer', True); put(S_, bar([(ax - .42, (half - .070) * s, C['sill'] - .045), (ar + .42, (half - .070) * s, C['sill'] - .035)], .006, .05), 'steel', True)
        if C['pillar'] is not None: put(S_, bar([(C['pillar'], (half - .115) * s, C['sill']), (C['pillar'], (half - .125) * s, .62), (C['pillar'] - .02, (half - .150) * s, C['belt'] + .02)], .10, .05, (1, 0, 0)), 'primer', True)
    both(sides)
    # the doors: their edge all round, the inner sheet, the beam and the window's rail
    for part, node in C['doors'].items():
        m = car[node]; s = np.sign(m.P[:, 1].mean()); r = even(rims(m)[0], .045); n = len(r); q = r.copy(); q[:, 1] -= s * .085; N_ = 'In_Part_' + part; P = np.r_[r, q]; T = []
        for i in range(n): j = (i + 1) % n; T += [(i, j, n + j), (i, n + j, n + i)]
        T = np.array(T); e = shade(P, T, 50); put(N_, join([e, shade(P, T[:, ::-1], 50)]), 'primer', True); I = ears(q[:, [0, 2]]); fl = shade(q, I, 50); put(N_, join([fl, shade(q, I[:, ::-1], 50)]), 'primer', True)
        a, b, z0, z1 = r[:, 0].min(), r[:, 0].max(), r[:, 2].min(), r[:, 2].max(); y = np.abs(r[:, 1]).mean() * s - .045 * s; put(N_, tube([(b - .05, y, z0 + .55 * (z1 - z0)), (a + .10, y, z0 + .34 * (z1 - z0))], .017, 10), 'steel', True); put(N_, bar([(b - .06, y, z1 - .10), (a + .12, y, z1 - .10)], .03, .05), 'primer', True); [put(N_, bar([(x_, y, z0 + .20), (x_, y, z1 - .08)], .015, .025, (1, 0, 0)), 'zinc', True) for x_ in (b - .22, (a + b) / 2)]; put(N_, box(((a + b) / 2 + .08, y, z0 + .45 * (z1 - z0)), (.05, .025, .04)), 'black')
    # the frame under the bonnet and the boot lid: pressed channels that follow the sheet
    for (node, part), pat in ((C['bonnet'], 'bonnet'), (C['lid'], 'lid')):
        P = car[node].P; h, h2 = LinearNDInterpolator(P[:, :2], P[:, 2]), NearestNDInterpolator(P[:, :2], P[:, 2]); zz = lambda x, y: float(h(x, y)) if not np.isnan(h(x, y)) else float(h2(x, y)); N_ = 'In_Part_' + part; x0, x1 = P[:, 0].min(), P[:, 0].max(); yy = lambda x: np.abs(P[np.abs(P[:, 0] - x) < .05, 1]).max()
        rail = lambda A, wd=.055: put(N_, bar([(x_, y_, zz(x_, y_) - .020) for x_, y_ in A], wd, .020), 'primer', True); seg = lambda a, b, k=9: [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k + 1)]
        if pat == 'bonnet':
            A, B = x0 + .09, x1 - .10; both(lambda s: (rail([(x_, s * (min(yy(x_), .70 * w) - .10)) for x_ in np.linspace(A, B, 12)]), rail(seg((A, s * .30), (B, s * .12))), rail(seg((A + .02, s * .28), ((A + B) / 2, s * (yy((A + B) / 2) - .14)))))); rail(seg((A, -yy(A) + .12), (A, yy(A) - .12), 12)); rail(seg((B, -min(yy(B), .6) + .10), (B, min(yy(B), .6) - .10), 12)); put(N_, tube([(B + .03, 0, zz(B + .03, 0) - .03), (B + .03, 0, zz(B + .03, 0) - .075)], .008), 'zinc')
        else: A, B = x0 + .10, x1 - .07; both(lambda s: rail(seg((A, s * (yy(A) - .10)), (B, s * (yy(B) - .10)), 6))); rail(seg((A, -yy(A) + .10), (A, yy(A) - .10), 10)); rail(seg((B, -yy(B) + .10), (B, yy(B) - .10), 10))
    return parts


def write(parts, path):
    buf = bytearray(); views, accs, meshes, nodes = [], [], [], []
    def acc(a, typ, comp, mm=False):
        while len(buf) % 4: buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)); buf.extend(a.tobytes()); d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ)
        if mm: d['min'], d['max'] = [float(v) for v in a.min(0)], [float(v) for v in a.max(0)]
        accs.append(d); return len(accs) - 1
    tot = 0; ax_ = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype('<f4')
    for n, ms in parts.items():
        m = join(ms); uv = np.concatenate([q.UV for q in ms]).astype('<f4'); tot += len(m.T)
        meshes.append(dict(name=n, primitives=[dict(attributes=dict(POSITION=acc(ax_(m.P), 'VEC3', 5126, True), NORMAL=acc(ax_(m.N), 'VEC3', 5126), TEXCOORD_0=acc(uv, 'VEC2', 5126)), indices=acc(m.T.ravel().astype('<u4'), 'SCALAR', 5125))])); nodes.append(dict(name=n, mesh=len(meshes) - 1)); print(f'{n:22s} {len(m.T):6d} triangles')
    g = dict(asset=dict(version='2.0', generator='tools/car_inner'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(buf))])
    while len(buf) % 4: buf.append(0)
    g['buffers'][0]['byteLength'] = len(buf); j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
    print(tot, 'triangles,', round(os.path.getsize(path) / 1e6, 2), 'MB')


if __name__ == '__main__': write(build(sys.argv[1]), sys.argv[2])
