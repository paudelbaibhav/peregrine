"""The bridge: eight seconds ahead, and number seven turns round."""
SUN = dict(az=20, el=22, sky=.085)
def far(*k): return [dict(key=q, far=True) for q in k]
C_ = [f'c{i}' for i in range(21)]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(light=SUN); K = lambda **k: dict(key='kaji', who='driver', do=dict(gripL='wheel', gripR='wheel', **k)); S = lambda **k: dict(key='sushil', do=k); U = lambda **k: dict(key='utsav', do=k)
    return [
        dict(L, t0=0, cam=C.old(0, 3.6, f=8.), cast=[K()] + far(*C_), at=1.8, far=600, wide=1.7, around=90, car='near'),
        dict(L, t0=3.6, cam=C.old(3.6, 6.4, f=3.2), cast=[K(feel=dict(frown=[(3.6, .35)], squint=[(3.6, .3)]))], at=5.0, wide=1.6, far=420),
        dict(L, t0=6.4, cam=C.old(6.4, 10.3, f=5.6), cast=[K()] + far(*C_, 'sushil', 'utsav'), at=8.4, wide=1.6, far=420),
        dict(L, t0=10.3, cam=C.old(10.3, 14.4, f=3.2), cast=[K(feel=dict(sad=[(10.3, .5)], frown=[(10.3, .5)]))] + far(*C_), at=12.4),
        dict(L, t0=14.4, cam=C.old(14.4, 17.3, f=2.4), cast=[K(lines={'f_bridge_3': said['f_bridge_3']}, feel=dict(sad=[(14.4, .7)], frown=[(14.4, .3), (16.2, .7, .5)]))] + far(*C_), at=15.8, wide=1.6),
        dict(L, t0=17.3, cam=C.old(17.3, 21.4, f=6.3), cast=[K()] + far(*C_, 'sushil', 'utsav'), at=19.2, wide=1.7, far=420, around=80),
        dict(L, t0=21.4, cam=C.old(21.4, 25.8, f=2.8), cast=far('c5', 'c6', 'c7', 'c8', 'c9')),
        dict(L, t0=25.8, cam=F('sushil', 25.8, 29.6, az=32, d=1.55, mm=68, f=2.0, side=.17, low=.09), cast=[S(lines={'f_bridge_5': said['f_bridge_5'], 'f_bridge_6': said['f_bridge_6']}, look=[(25.8, None), (26.1, 'utsav'), (27.5, lambda t: [-200.26, 84.29, 1.992], .5), (28.8, 'utsav', .5)], gripL='pinch', feel=dict(frown=[(25.8, .5), (27.6, .9, .3)], raised=[(25.8, 0)])), U(lines={'f_bridge_5': said['f_bridge_5']}, look=[(25.8, 'sushil')], gripL='pinch')] + far(*C_[:10])),
        dict(L, t0=29.6, cam=F('utsav', 29.6, 33.2, az=16, d=1.5, mm=78, f=2.0, side=-.12, low=.08), cast=[U(lines={'f_bridge_7': said['f_bridge_7']}, look=[(29.6, 'sushil')], gripL='pinch', feel=dict(sad=[(29.6, .5)], frown=[(29.6, .5)])), S(look=[(29.6, 'utsav')], gripL='pinch')] + far(*C_[:10])),
        dict(L, t0=33.2, cam=C.old(33.2, 38.6, f=8.), cast=far(*C_[8:]), at=35.9, far=900, wide=1.4, skip='traffic-shadow', goes={'W:traffic-p1-0|32000#0': ('W:fx-traffic-under|4#0', [2.1, 0, 0])})]
