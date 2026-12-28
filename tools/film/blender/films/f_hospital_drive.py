"""To the hospital: she teases him; he drives with one hand."""
A, B, D = dict(az=70, el=26, sky=.095), dict(az=30, el=24, sky=.095), dict(az=60, el=26, sky=.09)
def shots(act, C):
    said = {k: v[0] for k, v in act.said.items()}; W = [f'w{i}' for i in range(10)]; k_ = lambda *n: {q: said[q] for q in ['f_hospital_drive_' + str(i) for i in n]}
    K = lambda **k: dict(key='kaji', do=dict(ahead=.03, gripL='wheel', gripR='wheel', **k)); M = lambda **k: dict(key='maya', do=dict(ahead=.05, gripL='hold', gripR='hold', **k)); T = dict(wide=1.5, far=420)
    return [
        dict(t0=0, light=A, cam=C.old(0, 5.4, f=5.6), cast=[K(lines=k_(1)), dict(key='maya', do=dict(ahead=.05))] + [dict(key=w, far=True) for w in W], at=3.4, wide=1.7, around=70),
        dict(T, t0=5.4, light=B, cam=C.old(5.4, 11.0, f=4.), at=8.2, inside=1, cast=[K(lines=k_(2), look=[(5.4, None), (7.0, 'maya'), (8.1, None), (8.9, 'maya'), (9.9, None)], feel=dict(sad=[(5.4, .5)], frown=[(5.4, .4)])), M(look=[(5.4, None), (6.6, 'kaji'), (9.0, None)], feel=dict(sad=[(5.4, .6)], squint=[(5.4, .3), (8.6, .8, .5), (10.6, .3, .5)], gape=[(5.4, .1)]))]),
        dict(T, t0=11.0, light=B, cam=C.face('maya', 11.0, 14.3, az=34, d=.62, mm=39, f=2.2, side=.05, low=-.01, push=.1, ride=1), at=12.6, inside=1, cast=[M(lines=k_(3), look=[(11.0, 'kaji')], feel=dict(sad=[(11, .5)], smile=[(11, 0), (13.4, .3, .5)])), K()]),
        dict(T, t0=14.3, light=B, cam=C.old(14.3, 16.6, f=2.8), at=15.4, inside=1, cast=[K(lines=k_(4), look=[(14.3, None), (15.3, 'maya'), (16.3, None)], feel=dict(smile=[(14.3, 0), (15.0, .5, .4)])), dict(key='maya', do=dict(ahead=.05))]),
        dict(T, t0=16.6, light=B, cam=C.face('maya', 16.6, 20.4, az=30, d=.60, mm=40, f=2.2, side=.04, low=-.01, push=.12, ride=1), at=18.4, inside=1, cast=[M(lines=k_(5), look=[(16.6, 'kaji')], feel=dict(smile=[(16.6, .2), (17.8, .75, .6)], sad=[(16.6, .3)], squint=[(16.6, .2)])), K()]),
        dict(T, t0=20.4, light=B, cam=C.face('kaji', 20.4, 23.6, az=-46, d=.50, mm=32, f=2.4, up=-.07, side=-.04, low=-.01, push=.1, ride=1), at=22.0, inside=1, cast=[K(lines=k_(6), look=[(20.4, None), (21.0, 'maya'), (22.6, None)], feel=dict(smile=[(20.4, .2), (21.2, .7, .4)])), M(look=[(20.4, 'kaji')])]),
        dict(T, t0=23.6, light=B, cam=C.face('maya', 23.6, 26.2, az=30, d=.58, mm=42, f=2.0, side=.04, low=-.01, push=.12, ride=1), at=24.9, inside=1, cast=[M(lines=k_(7), look=[(23.6, 'kaji'), (25.6, None)], feel=dict(smile=[(23.6, .4), (25.4, .1, .6)], sad=[(23.6, .4)], sleepy=[(23.6, .1), (25.4, .3, .7)])), K()]),
        dict(t0=26.2, light=D, cam=C.old(26.2, 31.4, f=5.6), cast=[K(lines=k_(8)), dict(key='maya', do=dict(ahead=.05))] + [dict(key=f'h{i}', far=True) for i in range(6)], at=28.6, wide=1.6, around=70)]
