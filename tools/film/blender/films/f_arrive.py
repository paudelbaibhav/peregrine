"""The old city, that afternoon: somebody's engine comes round the corner, and it is hers."""
SUN = dict(az=75, el=30, sky=.10)
def far(*k): return [dict(key=q, far=True) for q in k]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(light=SUN); G, B = ['g1', 'g2', 'g3', 'g4'], [f'b{i}' for i in range(9)]; kr = lambda **k: dict(key='kriti', do=k); ri = lambda **k: dict(key='riya', do=k)
    return [
        dict(L, t0=0, cam=C.old(0, 4.0, f=3.2), cast=[ri(lines={'f_arrive_1': said['f_arrive_1']}, gripR='hold', feel=dict(smile=[(0, .3), (3.2, .9, .4)], raised=[(0, 0)]))] + far(*G, *B), at=2.6, exposure=2.4),
        dict(L, t0=4.0, cam=C.old(4.0, 8.2, f=5.6), cast=[kr(gripL='wheel', gripR='wheel', feel=dict(smile=[(4, .8)])), ri(lines={'f_arrive_1': said['f_arrive_1']})] + far(*G, *B), at=6.4, wide=1.6),
        dict(L, t0=8.2, cam=F('riya', 8.2, 10.7, az=26, d=1.6, mm=68, f=2.2, side=.12, low=.05, ref=9.6, follow=.85), cast=[ri(lines={'f_arrive_2': said['f_arrive_2']}, look=[(8.2, None), (9.6, 'kriti')], feel=dict(smile=[(8.2, .8)], sad=[(8.2, -.8)], **{"raise": [(8.2, .5)]}))] + far(*G, *B)),      # (Kriti steps past right where the camera stands: she is left out here)
        dict(L, t0=10.7, cam=F('kriti', 10.7, 13.2, az=-46, d=1.5, mm=75, f=2.2, side=-.10, low=.07), cast=[kr(lines={'f_arrive_3': said['f_arrive_3']}, look=[(10.7, 'riya')], feel=dict(smile=[(10.7, .6), (12.2, 1., .4)])), ri(look=[(10.7, 'kriti')])] + far(*G, *B)),
        dict(L, t0=13.2, cam=F('riya', 13.2, 17.0, az=24, d=1.5, mm=78, f=2.0, side=.10, low=.07), cast=[ri(lines={'f_arrive_4': said['f_arrive_4']}, look=[(13.2, 'kriti')], feel=dict(sad=[(13.2, -.8)], smile=[(13.2, .35), (15.4, .9, .5)], **{"raise": [(13.2, .7), (15.0, .35, .5)]})), kr(look=[(13.2, 'riya')], feel=dict(smile=[(13.2, .6)]))] + far(*G, *B)),
        dict(L, t0=17.0, cam=C.old(17.0, 20.6, f=6.3), cast=[kr(feel=dict(smile=[(17, 1.)])), ri(feel=dict(smile=[(17, .8)]))] + far(*G, *B), at=18.8, wide=1.6, around=70)]
