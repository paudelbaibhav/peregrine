"""Draws a film shot by shot: python3 film.py <film> <folder> <w> <h> <samples> <seconds, or from:to> [shot ids]
       python3 film.py <film> cams <out.json>      writes what the game has to give for each shot (dump.js)
Environment: ACTS (where *.act.* lie), PLACES (where the places lie), SHARE=k/n (this card takes every n-th shot), GPU"""
import importlib, json, math, os, sys, time, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/films']
ACTS, PLACES = os.environ.get('ACTS', HERE + '/../made/acts'), os.environ.get('PLACES', HERE + '/../made/places'); from act import *; FILM = sys.argv[1]
M_ = importlib.import_module(FILM); ACT = Act(ACTS, FILM); C = Cams(ACT); SHOTS = M_.shots(ACT, C)
for i, s_ in enumerate(SHOTS): s_.setdefault('id', f'{i:02d}'); s_['t1'] = SHOTS[i + 1]['t0'] if i + 1 < len(SHOTS) else ACT.J['length']
def view(s_, t): return s_['cam'](t)
def dumps():
    J = []
    for s_ in SHOTS:
        if s_.get('place') is False: continue
        a, b = s_['t0'], s_['t1']; tm = s_.get('at', (a + b) / 2); p, at, mm, fo, f = view(s_, tm); J.append(dict(name=f"{FILM}_{s_['id']}", scene=FILM, t=tm, w=1920, h=1080, origin=(ACT.o3).tolist(), far=s_.get('far', 260), around=s_.get('around', 45), cams=[dict(id='cam', p=(p + ACT.o).tolist(), at=(at + ACT.o).tolist(), fov=min(100, fov_of(mm) * s_.get('wide', 1.35)))] + s_.get('cams', [])))
    return J
if sys.argv[2] != 'cams': from scene import *
class Things:
    """what the place holds and moves"""
    def __init__(s, pl, act): s.mv = [(o, k) for o, k in pl.moving if act.moved(k, act.t0) is not True or k in act.J['moves']]; s.act = act
    def at(s, t):
        for o, k in s.mv:
            m = s.act.moved(k, t)
            if m is None: o.hide_render = True; continue
            o.hide_render = False
            if m is not True: o.matrix_world = Matrix(m.tolist())
def main():
    if sys.argv[2] == 'cams': json.dump(dumps(), open(sys.argv[3], 'w')); return
    OUT, W, H, SPP, WHEN = sys.argv[2], *map(int, sys.argv[3:6]), sys.argv[6]; os.makedirs(OUT, exist_ok=True); only = sys.argv[7].split(',') if len(sys.argv) > 7 else None
    want = [float(x) for x in WHEN.split(',')] if ':' not in WHEN else [i / 24 for i in range(round(float(WHEN.split(':')[0]) * 24), round(float(WHEN.split(':')[1]) * 24))]; name = (lambda t: f'{OUT}/{round(t * 24):05d}.png') if ':' in WHEN else (lambda t: f'{OUT}/t{t:g}.png'); k, n = map(int, os.environ.get('SHARE', '0/1').split('/')); load = [0.] * n
    for s_ in SHOTS:
        T = [t for t in want if s_['t0'] - 1e-6 <= t < s_['t1'] - 1e-6]
        if only and s_['id'] not in only or not T: continue
        c = int(np.argmin(load)); load[c] += len(T) * s_.get('heavy', 1.) + 8      # (each card takes whole shots)
        if c != k: continue
        T = [t for t in T if ':' not in WHEN or not os.path.exists(name(t))]
        if not T: continue
        t0 = time.time(); MAT.clear(); IM.clear(); sc = begin(W, H, SPP, s_.get('exposure', 0.), s_.get('look', 'AgX - Medium High Contrast')); L = s_.get('light', {}); 
        if s_.get('place') is not False: pl = Place(PLACES, f"{FILM}_{s_['id']}", haze=s_.get('haze', (.00022, '#b9c7d6', .8)), skip=s_.get('skip'), act=ACT); th = Things(pl, ACT); sky(L.get('az', 160), L.get('el', 28), L.get('sky', .10), sun_power=L.get('sun', 1.), size=L.get('size', .7))
        else: pl = th = None
        cast = [Player(ACT, q['key'], q.get('who'), q.get('wear', max(s_['t0'], min(s_['t1'] - .05, (s_['t0'] + s_['t1']) / 2))), q.get('do'), far=q.get('far', False)) for q in s_.get('cast', []) if q['key'] in os.environ.get('CAST', q['key']).split(',') and ACT.track(q['key'], q.get('wear', max(s_['t0'], min(s_['t1'] - .05, (s_['t0'] + s_['t1']) / 2)))) is not None]; cam = camera(50, 4.); more = s_['make'](dict(sc=sc, act=ACT, cast=cast, place=pl, cam=cam, shot=s_)) if 'make' in s_ else None; print(f"shot {s_['id']}: built in {time.time() - t0:.0f} s", flush=True)
        for t in T:
            t1 = time.time()
            if t1 > float(os.environ.get('DEADLINE', 9e18)): print('out of time at', t, flush=True); return
            [q.at(t) for q in cast]; th and th.at(t); more and more(t); p, at, mm, fo, f = view(s_, t); aim(cam, p, at, fo, s_.get('roll', 0)); cam.data.lens = mm; cam.data.dof.aperture_fstop = f; sc.render.filepath = name(t); bpy.ops.render.render(write_still=True); print(f'{t:.3f} {time.time() - t1:.1f} s', flush=True)
if __name__ == '__main__': main()
