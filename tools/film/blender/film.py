"""Draws a film shot by shot: python3 film.py <film> <folder> <w> <h> <samples> <seconds, or from:to> [shot ids]
       python3 film.py <film> cams <out.json>      writes what the game has to give for each shot (dump.js)
Environment: ACTS (where *.act.* lie), PLACES (where the places lie), SHARE=k/n (this card takes every n-th shot), GPU"""
import tempfile; import importlib, json, math, os, re, sys, time, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/films']
ACTS, PLACES = os.environ.get('ACTS', HERE + '/../made/acts'), os.environ.get('PLACES', HERE + '/../made/places'); from act import *; FILM = sys.argv[1]
M_ = importlib.import_module(FILM); ACT = Act(ACTS, FILM); C = Cams(ACT); SHOTS = M_.shots(ACT, C)
for i, s_ in enumerate(SHOTS): s_.setdefault('id', f'{i:02d}'); s_['t1'] = SHOTS[i + 1]['t0'] if i + 1 < len(SHOTS) else ACT.J['length']
def view(s_, t): return s_['cam'](t)
def travel(s_):
    """where the camera is seen from on its way, when it goes far: a picture of the world every few metres or degrees, so that everything it passes is painted from nearby"""
    T = [k / 24 for k in range(math.ceil(s_['t0'] * 24 - 1e-6), math.ceil(s_['t1'] * 24 - 1e-6))]; V = [view(s_, t) for t in T]; P = np.array([v[0] for v in V]); D = np.array([(np.asarray(v[1]) - v[0]) / np.linalg.norm(np.asarray(v[1]) - v[0]) for v in V]); go = np.linalg.norm(P - P[len(P) // 2], axis=1).max(); turn = math.degrees(math.acos(np.clip((D @ D[len(P) // 2]).min(), -1, 1)))
    if go < 2.6 and turn < 15 and not s_.get('travel') or s_.get('travel') == 0: return []
    q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) / max(s_.get('step', 4.5), np.linalg.norm(np.diff(P, axis=0), axis=1).sum() / 12) + np.degrees(np.arccos(np.clip((D[1:] * D[:-1]).sum(1), -1, 1))) / 14)]; n = max(2, math.ceil(q[-1]) + 1); I = sorted({int(np.argmin(abs(q - v))) for v in np.linspace(0, q[-1], n)})
    return [dict(id=f'p{k:02d}', t=float(T[i]), p=(P[i] + ACT.o).tolist(), at=(np.asarray(V[i][1]) + ACT.o).tolist(), fov=min(100, fov_of(V[i][2]) * s_.get('wide', 1.35))) for k, i in enumerate(I)]
def dumps():
    J = []
    for s_ in SHOTS:
        if s_.get('place') is False: continue
        a, b = s_['t0'], s_['t1']; tm = s_.get('at', (a + b) / 2); p, at, mm, fo, f = view(s_, tm); J.append(dict(name=f"{FILM}_{s_['id']}", scene=FILM, t=tm, w=1920, h=1080, origin=(ACT.o3).tolist(), far=s_.get('far', 260), around=s_.get('around', 45), cams=[dict(id='cam', p=(p + ACT.o).tolist(), at=(at + ACT.o).tolist(), fov=min(100, fov_of(mm) * s_.get('wide', 1.35)))] + s_.get('cams', []) + travel(s_)))
    return J
if sys.argv[2] != 'cams': from scene import *
class Things:
    """what the place holds and moves"""
    def __init__(s, pl, act): s.pl = pl; s.mv = [(o, k) for o, k in pl.moving if act.moved(k, act.t0) is not True or k in act.J['moves']]; s.act = act
    def held(s, k, m, t):
        """what somebody holds lies in the hand they have here"""
        q = re.match(r'H:(.+?):hand([LR])(ear)?', k); P = q and s.who.get(q[1]); T = P and getattr(P, 'hands', None) and s.act.track(q[1], t)
        if not T: return m
        m = m.copy(); m[:3, 3] += P.hands[q[2]] - T[0]['hand' + q[2]][0]
        if s.rigid and k.startswith(s.rigid[0]):      # (rigid: from then on it turns with the hand they have here, not with the hand of the performance)
            c = q[2]; g = 1 if c == 'L' else -1; Rw = T[0]['hand' + c][1]; fr = lambda d, b: (lambda x, y: np.c_[x, y, np.cross(x, y)])(unit(d), unit(b - unit(d) * (b @ unit(d)))); w = float(keys(t, [(0, 0.), (s.rigid[1], 1., s.rigid[2])])); D = fr(*P.handF[c]) @ fr(Rw @ np.array([.08, 0, -1]), Rw @ np.array([.10, g, .0])).T; D = np.array(Matrix(np.eye(3).tolist()).to_quaternion().slerp(Matrix(D.tolist()).to_quaternion(), w).to_matrix()); p0 = P.hands[c]; m[:3, 3] = p0 + D @ (m[:3, 3] - p0); m[:3, :3] = D @ m[:3, :3]
        if 'key' in k: r = s.act.moved(k.split('/')[0] + '/0', t); m[:3, 3] = s.act.moved(k, t)[:3, 3] + P.tips[q[2]] - r[:3, 3] - [0, 0, .015]      # (between the thumb and the finger)
        if q[3]: t = s.steady or t; h, H = P.headed; h0, H0 = s.act.track(q[1], t)[0]['head']; m = s.act.moved(k, t).copy(); m[:3, 3] = h + H @ H0.T @ (m[:3, 3] - h0); m[:3, :3] = H @ H0.T @ m[:3, :3]      # (the telephone goes with the head; steady: it lies there as it did at that time, and never turns in the hand)
        return m
    who = {}; goes = {}; steady = rigid = None
    def at(s, t):
        s.pl.at(t)
        for o, k in s.mv:
            m = s.act.moved(k, t)
            if k in s.goes: q, d = s.goes[k]; m = s.act.moved(q, t); m = m if m is None else np.vstack([np.c_[m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0), m[:3, 3] + d], [0, 0, 0, 1]])      # (a car goes where its shadow goes, a step aside: the game shows other shapes of it further off)
            if m is None: o.hide_render = True; continue
            o.hide_render = False
            if m is not True: o.matrix_world = Matrix(s.held(k, m, t).tolist())
def lamp(s_, cast, cam, sc):
    """the soft lamp a film crew puts beside the camera: as strong as the nearest face needs (measured in a small picture), and the exposure of the whole picture"""
    from bpy_extras.object_utils import world_to_camera_view as seen; from PIL import Image; near = [q for q in cast if not q.fig.far]; who = [None]; tm = s_.get('at', (s_['t0'] + s_['t1']) / 2); tm = min(max(tm, s_['t0']), s_['t1'] - .05); [q.at(tm) for q in cast]; p, at, mm, fo, f = view(s_, tm); aim(cam, p, at, fo, 0); cam.data.lens = mm; cam.data.dof.aperture_fstop = f; R = sc.render; keep = (R.resolution_x, R.resolution_y, sc.cycles.samples, R.filepath); R.resolution_x, R.resolution_y, sc.cycles.samples = 240, 135, 10; bpy.context.view_layer.update()
    l = bpy.data.lights.new('lamp', 'AREA'); l.shape = 'DISK'; l.size = 1.3; l.energy = 0; l.color = (1, .87, .74); o = bpy.data.objects.new('lamp', l); sc.collection.objects.link(o); o.visible_camera = False; o.visible_glossy = False; side = s_.get('lampside', 1)
    l2 = o2 = None
    if s_.get('inside'): l.color = (1, .92, .84); l2 = bpy.data.lights.new('fill', 'AREA'); l2.shape = 'DISK'; l2.size = .5; l2.energy = 0; l2.color = (.72, .85, 1); o2 = bpy.data.objects.new('fill', l2); sc.collection.objects.link(o2); o2.visible_camera = o2.visible_glossy = False
    def put(p, fo):
        p, h = np.array(p, float), np.array(fo, float); D = p - h; D[2] = 0; m_ = np.linalg.norm(D) + 1e-6; D = D / m_; k_ = min(1., m_ / 1.4); S = np.array([-D[1], D[0], 0]) * side; l.size = 1.3 * k_; c = h + (D * 1.25 + S * 1.05 + [0, 0, .85]) * k_;
        if s_.get('inside'): l.size = .36; m2 = min(.7 * m_, .5); c = h + D * m2 + S * m2 * .7 + [0, 0, .14]; c2 = h + D * m2 * .5 - S * m2 * .9 + [0, 0, .20]; l2.energy = l.energy * .3; o2.matrix_world = Matrix.Translation(Vector(c2)) @ (Vector(h) - Vector(c2)).to_track_quat('-Z', 'Y').to_matrix().to_4x4()      # (in the car: a small one before the windscreen)
        o.matrix_world = Matrix.Translation(Vector(c)) @ (Vector(h) - Vector(c)).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    def look():
        R.filepath = os.path.join(tempfile.gettempdir(), f'lamp{os.getpid()}.png'); bpy.ops.render.render(write_still=True); a = np.asarray(Image.open(R.filepath).convert('L'), float) / 255; F = None
        for q in near[:3]:
            if q.head is None: continue
            hd = q.p.place[1] @ q.H @ np.array([1., 0, 0]); to = np.array(cam.location) - np.array(q.head, float)
            if hd @ to / np.linalg.norm(to) < .12: continue      # (seen from behind: no lamp for the back of a head)
            v = seen(sc, cam, Vector(q.head)); r = .075 * q.p.k * mm / 36 * 240 / max(.2, v.z)
            if r < 3.2 or not (-.05 < v.x < 1.05 and -.1 < v.y < 1.1): continue
            x, y = v.x * 240, (1 - v.y) * 135; c = a[max(0, int(y - r)):max(1, int(y + r)), max(0, int(x - r * .7)):max(1, int(x + r * .7))]; m = float(np.percentile(c, 60)) if c.size > 12 else None
            if m is not None and (F is None or r > F[1]): F = (m, r, q.head); who[0] = q
        return F, float(a.mean())
    put(p, fo); F, all_ = look(); ex = 0
    if 'exposure' not in s_:
        want = .31 if not F else .30; ex = float(np.clip(1.1 * math.log2(want / max(all_, .02)), 0, 1.5 if not F else 1.0)); sc.view_settings.exposure += ex; F, all_ = look()
        while F and F[0] > .56 and ex > .05: d_ = min(.35, ex); ex -= d_; sc.view_settings.exposure -= d_; F, all_ = look()      # (a dark room is no reason to burn the face)
        while F and F[0] > .61 and ex > -.7: ex -= .18; sc.view_settings.exposure -= .18; F, all_ = look()      # (a face in the full sun)
    goal = .32 if F and s_.get('inside') else .28 + .22 * float(np.clip((F[1] - 4) / 8, 0, 1)) if F else .3      # (a face far off is only lifted out of the dark)
    if F and F[0] < goal - .03:
        l.energy = 25.; put(p, F[2]); g = look()[0]; lift = max(.01, (g or F)[0] - F[0]); 
        for _ in range(3):
            if not g or abs(g[0] - goal) < .03: break
            l.energy = float(np.clip(l.energy * np.clip((goal - F[0]) / max(.01, g[0] - F[0]), .25, 4.), 1, 900)); put(p, F[2]); g = look()[0]
        print(f"lamp {l.energy:.0f} W, face {F[0]:.2f} -> {g[0] if g else 0:.2f}, exposure {ex:+.2f}", flush=True)
    else: print(f"no lamp, face {F and round(F[0], 2)}, exposure {ex:+.2f}", flush=True)
    R.resolution_x, R.resolution_y, sc.cycles.samples, R.filepath = keep; return (lambda p, fo: put(p, who[0].head)) if who[0] and l.energy else None
def thin(s_, key):
    """how many hairs are left out, from how large the head is seen at its nearest: 1 none, 2 every other, 4"""
    big = 0
    for t in np.linspace(s_['t0'], s_['t1'] - .05, 5):
        T = ACT.track(key, t)
        if T: p, at, mm, _, _ = view(s_, t); h = T[0]['head'][0] + np.array([0, 0, .1]); a_ = np.asarray(at, float) - p; v = h - np.asarray(p, float); z = v @ a_ / np.linalg.norm(a_); off = np.linalg.norm(v - z * a_ / np.linalg.norm(a_)) / max(z, .1); big = max(big, .24 * mm / 36 * 1920 / z) if z > .3 and off < 36 / mm * .75 else big
    return (1 if big > 330 else 2 if big > 170 else 4) * int(os.environ.get('HAIR', 1))      # (HAIR=4: a rough look on a computer with little memory)
def main():
    if sys.argv[2] == 'cams': json.dump(dumps(), open(sys.argv[3], 'w')); return
    OUT, W, H, SPP, WHEN = sys.argv[2], *map(int, sys.argv[3:6]), sys.argv[6]; os.makedirs(OUT, exist_ok=True); only = sys.argv[7].split(',') if len(sys.argv) > 7 else None
    want = [float(x) for x in WHEN.split(',')] if ':' not in WHEN else [i / 24 for i in range(round(float(WHEN.split(':')[0]) * 24), round(float(WHEN.split(':')[1]) * 24), int(os.environ.get('STEP', 1)))]; name = (lambda t: f'{OUT}/{round(t * 24):05d}.png') if ':' in WHEN else (lambda t: f'{OUT}/t{t:g}.png'); k, n = map(int, os.environ.get('SHARE', '0/1').split('/')); load = [0.] * n
    claim = os.environ.get('CLAIM')      # (a folder both cards see: each takes the next shot nobody has yet, the longest first)
    for s_ in (sorted(SHOTS, key=lambda q: q['t0'] - q['t1']) if claim else SHOTS):
        T = [t for t in want if s_['t0'] - 1e-6 <= t < s_['t1'] - 1e-6]
        if only and s_['id'] not in only or not T: continue
        if claim and not only and s_['id'] in json.load(open(HERE + '/later.json')).get(FILM, []): print('later:', s_['id'], flush=True); continue      # (what is still being mended is not drawn on the graphics cards)
        c = int(np.argmin(load)); load[c] += len(T) * s_.get('heavy', 1.) + 8      # (each card takes whole shots)
        if claim:
            try: os.makedirs(f"{claim}/{FILM}_{s_['id']}")
            except FileExistsError: continue
        elif c != k: continue
        if os.environ.get('TRIED'):      # (a shot that this computer could not take is left out the next time)
            try: os.makedirs(f"{os.environ['TRIED']}/{s_['id']}")
            except FileExistsError: continue
        T = [t for t in T if ':' not in WHEN or not os.path.exists(name(t))]
        if not T: continue
        t0 = time.time(); MAT.clear(); IM.clear(); sc = begin(W, H, SPP, s_.get('exposure', 0.), s_.get('look', 'AgX - Medium High Contrast')); L = s_.get('light', {}); 
        if s_.get('place') is not False: pl = Place(PLACES, f"{FILM}_{s_['id']}", haze=s_.get('haze', (.00022, '#b9c7d6', .8)), skip=s_.get('skip'), act=ACT); th = Things(pl, ACT); th.goes = s_.get('goes', {}); th.steady = s_.get('steady'); th.rigid = s_.get('rigid'); sky(L.get('az', 160), L.get('el', 28), L.get('sky', .10), sun_power=L.get('sun', 1.), size=L.get('size', .7))
        else: pl = th = None
        cast = [Player(ACT, q['key'], q.get('who'), q.get('wear', max(s_['t0'], min(s_['t1'] - .05, (s_['t0'] + s_['t1']) / 2))), q.get('do'), far=q.get('far', False), thin=thin(s_, q['key'])) for q in s_.get('cast', []) if q['key'] in os.environ.get('CAST', q['key']).split(',') and ACT.track(q['key'], q.get('wear', max(s_['t0'], min(s_['t1'] - .05, (s_['t0'] + s_['t1']) / 2)))) is not None]; cam = camera(50, 4.); more = s_['make'](dict(sc=sc, act=ACT, cast=cast, place=pl, cam=cam, shot=s_)) if 'make' in s_ else None; print(f"shot {s_['id']}: built in {time.time() - t0:.0f} s", flush=True)
        th and setattr(th, 'who', {q.key: q for q in cast}); kl = lamp(s_, cast, cam, sc) if s_.get('key', 1) else None
        for t in T:
            t1 = time.time()
            if t1 > float(os.environ.get('DEADLINE', 9e18)): print('out of time at', t, flush=True); return
            [q.at(t) for q in cast]; th and th.at(t); more and more(t); p, at, mm, fo, f = view(s_, t); aim(cam, p, at, fo, s_.get('roll', 0)); cam.data.lens = mm; cam.data.dof.aperture_fstop = f; kl and kl(p, fo); sc.render.filepath = name(t); bpy.ops.render.render(write_still=True); print(f'{t:.3f} {time.time() - t1:.1f} s', flush=True)
if __name__ == '__main__': main()
