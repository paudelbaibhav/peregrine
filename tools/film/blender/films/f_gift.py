"""Eighteen years later, in the yard on the hill: a sheet comes off a car."""
SUN = dict(az=205, el=26, sky=.095)
def far(*k): return [dict(key=q, far=True) for q in k]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(light=SUN); N = [f'n{i}' for i in range(9)]; line = lambda *n: {f'f_gift_{i}': said[f'f_gift_{i}'] for i in n}; kr = lambda **k: dict(key='kriti', do=k); ka = lambda **k: dict(key='kaji', do=k)
    return [
        dict(L, t0=0, cam=C.old(0, 3.4, f=5.6), cast=[kr(share=0.), ka(gripL='hold', gripR='pinch')], at=1.7, around=60, far=600),
        # she knows it by ear
        dict(L, t0=3.4, cam=F('kriti', 3.4, 7.0, az=-20, d=1.45, mm=80, f=2.0, side=.10, low=.06, push=.14, ref=5.5), cast=[kr(lines=line(1), look=[(3.4, None), (4.2, 'kaji', .5)], feel=dict(smile=[(3.4, .1), (4.4, .5, .5), (5.8, .85, .5)], **{"raise": [(3.4, 0), (4.0, .5, .3), (5.4, .1, .5)]}))], wide=1.5),
        dict(L, t0=7.0, cam=F('kaji', 7.0, 11.9, az=-28, d=1.55, mm=72, f=2.2, side=-.12, low=.08, follow=.95, ref=8.4), cast=[ka(lines=line(2), look=[(7.0, None), (7.6, 'kriti', .5)], feel=dict(smile=[(7, 0), (8.8, .35, .6), (10.2, .6, .6)]), gripL='rest', gripR='rest'), kr(look=[(7.0, 'kaji')])], wide=1.6),
        # across the yard, her eyes shut
        dict(L, t0=11.9, cam=C.old(11.9, 18.2, f=5.6), cast=[kr(feel=dict(shut=[(11.9, 1.)], smile=[(11.9, .7)]), blinks=[]), ka(feel=dict(smile=[(11.9, .45)]))] + far(*N), at=15., around=60, far=600),
        dict(L, t0=18.2, cam=C.old(18.2, 23.9, f=6.3), cast=[ka(gripL='fist', gripR='fist'), kr(feel=dict(shut=[(18.2, 1.)], smile=[(18.2, .7)]))] + far(*N), at=18.4, around=60, far=600),
        dict(L, t0=23.9, cam=F('kriti', 23.9, 28.6, az=24, d=1.6, mm=70, f=2.2, side=.10, low=.10, ref=25.2, push=.16, follow=.8), cast=[kr(lines=line(4), feel=dict(shut=[(23.9, 1.), (24.5, 0, .25)], smile=[(23.9, .6), (24.7, .2, .15), (25.6, 1., .5)], **{"raise": [(23.9, 0), (24.6, 1., .25), (26.6, .45, .8)]}, squint=[(23.9, 0), (26, .3, .5)]))] + far(*N), wide=1.6),
        dict(L, t0=28.6, cam=C.old(28.6, 32.2, f=5.6), cast=[kr(lines=line(4), feel=dict(smile=[(28.6, .9)])), ka(feel=dict(smile=[(28.6, .5)]))] + far(*N), at=30.4, around=60, far=600),
        # whose is it
        dict(L, t0=32.2, cam=F('kaji', 32.2, 38.4, az=-30, d=1.6, mm=75, f=2.2, side=-.12, low=.08, push=.12), cast=[ka(lines=line(5, 7), look=[(32.2, 'kriti'), (35.2, lambda t: C.head('kaji', 35.2)[0] + [-.9, -1.6, -.4], .7), (37.2, 'kriti', .5)], feel=dict(smile=[(32.2, .4), (35.4, .1, .8)])), kr(lines=line(6), look=[(32.2, 'kaji')])]),
        dict(L, t0=38.4, cam=F('kaji', 38.4, 41.2, az=36, d=1.35, mm=95, f=2.0, side=.09, low=.05, push=.14), at=40.4, cast=[ka(lines=line(7), look=[(38.4, 'kriti'), (38.9, None)], feel=dict(sad=[(38.4, .1), (39.6, .45, .8)], down=[(38.4, 0), (39.8, .25, .8)]))]),
        dict(L, t0=41.2, cam=F('kriti', 41.2, 48.6, az=28, d=1.6, mm=75, f=2.2, side=.12, low=.08, push=.14), cast=[kr(lines=line(8), look=[(41.2, 'kaji')], feel=dict(smile=[(41.2, .35), (43.4, .15, .5), (46.8, .6, .7)], **{"raise": [(41.2, .4), (43.6, .1, .5)]})), ka(lines=line(9), look=[(41.2, 'kriti')])]),
        # the key
        dict(L, t0=48.6, cam=F('kriti', 48.6, 56.0, az=-34, d=1.75, mm=65, f=2.5, side=-.16, low=.16, push=.10, ref=52.), cast=[kr(lines=line(11), look=[(48.6, 'kaji'), (50.6, None), (52.4, 'kaji', .5), (53.6, [.36, -.05, 1.38], .4), (54.7, 'kaji', .4)], gripR=[(48.6, 'rest'), (51.6, 'pinch')], handR=[(48.6, None), (53.0, [.36, -.15, 1.215, -.25, -.55, -.9, .10, .22, 1., .95, -.35, -.05], .7)], feel=dict(smile=[(48.6, .3), (51.8, .7, .5), (53.6, 1., .4)])), ka(lines=line(10), look=[(48.6, 'kriti')], gripR=[(48.6, 'pinch'), (51.8, 'open')], feel=dict(smile=[(48.6, .2), (54.4, .5, .6)]))], at=52., wide=1.6),
        dict(L, t0=56.0, cam=C.old(56.0, 61, f=6.3), cast=[kr(feel=dict(smile=[(56, .9)], shut=[(56, 0), (57.2, 1., .5)])), ka(feel=dict(smile=[(56, .6)]))] + far(*N), at=58.6, around=70, far=600)]
