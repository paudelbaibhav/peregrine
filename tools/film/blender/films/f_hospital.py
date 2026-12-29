"""The corridor: a red lamp, a radio, an old woman on the bench. Nobody says it."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def corridor(X):
    import hospital, stage; go = [hospital.room(stage.sc)]
    if X['shot'].get('baby'): from bundle import Bundle; go.append(Bundle(*[(q, X['shot']['baby'][q.key]) for q in X['cast'] if q.key in X['shot']['baby']]).at)
    return lambda t: [g(t) for g in go]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(place=False, make=corridor, exposure=1.25); line = lambda *n: {f'f_hospital_{i}': said[f'f_hospital_{i}'] for i in n}; ka = lambda **k: dict(key='kaji', do=k); old = lambda **k: dict(key='oldwoman', do=k); far = lambda *k: [dict(key=q, far=True) for q in k]; T = 40.3
    return [
        dict(L, t0=0, cam=C.old(0, 6.0, f=3.2), cast=[ka(feel=dict(frown=[(0, .4)]))] + far('oldwoman', 'mother', 'boy', 'man', 'uncle', 'girl'), at=2),
        dict(L, t0=6.0, cam=C.old(6.0, 9.8, f=2.2), cast=[dict(key='uncle', do=dict(gripR='pinch'))] + far('man', 'mother', 'boy', 'kaji')),
        dict(L, t0=9.8, cam=C.old(9.8, 16.4, f=2.2), cast=[old(lines=line(2), look=[(9.8, 'kaji')], feel=dict(sad=[(9.8, .3)])), ka(handR=[(9.8, [.05, -.235, .885, -.05, -.05, -.017, -.05, .20, -.97, .30, -.93, -.15]), (14.6, None, .9)], look=[(9.8, None), (12.0, 'oldwoman', .5), (13.6, None)], feel=dict(sad=[(9.8, .4)], frown=[(9.8, .3)]))]),
        dict(L, t0=16.4, cam=C.old(16.4, 21.4, f=2.4), cast=[ka(feel=dict(sad=[(16.4, .5)])), old()]),
        dict(L, t0=21.4, cam=C.old(21.4, 26.4, f=2.4), cast=[]),
        dict(L, t0=26.4, cam=C.old(26.4, 32.4, f=2.2), cast=[dict(key='nirmala', do=dict(lines=line(3), look=[(26.4, None), (28.6, 'kaji', .5)], holds=True, feel=dict(sad=[(26.4, .3)], smile=[(26.4, 0), (29.4, .2, .5), (31.6, 0, .5)]))), ka(look=[(26.4, 'nirmala')])], baby=dict(nirmala=None)),
        dict(L, t0=32.4, cam=F('kaji', 32.4, 36.8, az=24, d=1.45, mm=88, f=2.0, side=.06, low=.05, push=.18), cast=[ka(lines=line(4), look=[(32.4, 'nirmala'), (35.6, None)], feel=dict(sad=[(32.4, .3), (34.8, .75, 1.)], down=[(32.4, .1), (35.2, .35, .8)], gape=[(32.4, 0)])), dict(key='doctor', far=True)]),
        dict(L, t0=36.8, cam=C.old(36.8, 42.6, f=2.4), cast=[ka(feel=dict(sad=[(36.8, .7)], down=[(36.8, .3)]), holds=(T, 99)), dict(key='nirmala', do=dict(look=[(36.8, 'kaji')], holds=(0, T), feel=dict(sad=[(36.8, .6)]))), dict(key='doctor', do=dict(look=[(36.8, 'kaji')], touchL=dict(who='kaji', t0=35.4, up=-.15), feel=dict(sad=[(36.8, .5)])))], baby=dict(nirmala=(0, T), kaji=(T, 99))),
        dict(L, t0=42.6, cam=C.old(42.6, 46.6, f=2.2), cast=[ka(feel=dict(sad=[(42.6, .7)]), holds=True)], baby=dict(kaji=None)),
        dict(L, t0=46.6, cam=C.old(46.6, 51, f=4.), cast=[ka(feel=dict(sad=[(46.6, .6)]), holds=True)], baby=dict(kaji=None))]
