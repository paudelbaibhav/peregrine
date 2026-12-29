"""Past the bridge: she wins, and he says she came in time."""
SUN = dict(az=215, el=20, sky=.090)
def far(*k): return [dict(key=q, far=True) for q in k]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(light=SUN); N = [f'c{i}' for i in range(20)]; line = lambda *n: {f'f_end_{i}': said[f'f_end_{i}'] for i in n}; kr = lambda **k: dict(key='kriti', do=k); ka = lambda **k: dict(key='kaji', do=k)
    return [
        dict(L, t0=0, cam=C.old(0, 2.15, f=8), cast=[], at=1.4, around=60, far=700),
        dict(L, t0=2.15, cam=C.old(2.15, 5.4, f=5.6), cast=far(*N) + [dict(key='riya', far=True)], at=3.4, around=70, far=700),
        # the two with their papers, eighteen years on
        dict(L, t0=5.4, cam=F('sushil', 5.4, 14.0, az=-35, d=1.75, mm=58, f=2.5, side=.20, low=.12, push=.10, ref=9.6), cast=[dict(key='sushil', do=dict(lines=line(1, 3), look=[(5.4, None), (8.0, 'utsav'), (10.4, None), (11.6, 'utsav')], gripL='pinch', gripR='pinch', feel=dict(smile=[(5.4, .6), (6.8, 1., .3), (10.2, .2, .4), (11.8, .7, .5)], **{"raise": [(5.4, 0), (6.8, .6, .3), (8.6, 0, .5)]}))), dict(key='utsav', do=dict(lines=line(2), look=[(5.4, None), (7.4, 'sushil')], feel=dict(smile=[(5.4, .2), (11.8, .6, .6)])))] + far(*N), at=9., wide=1.5),
        # it stands; he is there
        dict(L, t0=14.0, cam=C.old(14.0, 18.6, f=5.6), cast=[kr(), ka()] + far(*N), at=16.4, around=60, far=700),
        dict(L, t0=18.6, cam=F('kaji', 18.6, 22.8, az=22, d=1.8, mm=95, f=2.0, side=.08, low=.06, push=.16), cast=[ka(look=[(18.6, 'kriti')], feel=dict(sad=[(18.6, .3), (20.6, .55, 1.)], smile=[(18.6, 0), (21.2, .35, .9)]))] + far(*N)),
        dict(L, t0=22.8, cam=F('kriti', 22.8, 28.4, az=-22, d=1.7, mm=80, f=2.0, side=-.08, low=.07, push=.10, follow=.95, ref=25.), cast=[kr(lines=line(4), look=[(22.8, 'kaji')], feel=dict(sad=[(22.8, .3), (25., .7, .7)], smile=[(22.8, .1), (26.6, .25, .7)]))] + far(*N), at=25.4, wide=1.7),
        dict(L, t0=28.4, cam=F('kaji', 28.4, 31.0, az=-26, d=1.45, mm=95, f=2.0, side=-.08, low=.06), cast=[ka(lines=line(5), look=[(28.4, 'kriti')], feel=dict(sad=[(28.4, .5)], smile=[(28.4, .25), (30.0, .6, .5)])), kr(look=[(28.4, 'kaji')])] + far(*N)),
        dict(L, t0=31.0, cam=C.old(31.0, 36.6, f=2.8), cast=[ka(side=[(31, 0), (32., -9., .8)], turn=[(31, 0), (32., -34., .8)], tilt=[(31, 0), (32., 8., .8)], feel=dict(shut=[(31, 0), (32., 1., .5)], smile=[(31, .5)])), kr(side=[(31, 0), (32., -10., .8)], turn=[(31, 0), (32., -42., .8)], nod=[(31, 0), (32., 6., .8)], feel=dict(shut=[(31, 0), (31.8, 1., .5)], smile=[(31, .7)]))] + far(*N), at=33.6, wide=1.5),
        dict(L, t0=36.6, cam=C.old(36.6, 44.6, f=2.8), cast=[ka(handR=[(36.6, [.344, -.203, 1.083, -.049, -.097, -.06, .561, -.206, -.805, .691, .664, .302]), (38.4, None, .6)], lines=line(6), look=[(36.6, 'kriti')], feel=dict(smile=[(36.6, .4), (42.6, .8, .5)])), kr(lines=line(7), look=[(36.6, 'kaji')], feel=dict(smile=[(36.6, .5), (41.6, 1., .5)], squint=[(36.6, .1), (41.8, .4, .4)]))] + far(*N), at=40., wide=1.5),
        dict(L, t0=44.6, cam=C.old(44.6, 56, f=8), cast=far('kaji', 'kriti', *N), at=49., wide=1.7, travel=1, step=.6, around=80, far=900)]
