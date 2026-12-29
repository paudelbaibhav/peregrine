"""The roadside, an hour later: a boy at the rope, his mother, and number seven comes past in front."""
SUN = dict(az=60, el=27, sky=.085)
def far(*k): return [dict(key=q, far=True) for q in k]
C_ = [f'c{i}' for i in range(16)]
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; L = dict(light=SUN)
    return [
        dict(L, t0=0, cam=F('boy', 0, 4.0, az=26, d=1.45, mm=75, f=2.0, side=-.10, low=.06, push=.15), cast=[dict(key='boy', do=dict(lines={'f_call_1': said['f_call_1']}, feel=dict(raised=[(0, 0)], smile=[(0, .3), (1.6, .9, .4)]), gripR=[(0, 'rest'), (1.4, 'point')])), dict(key='mother', do=dict(look=[(0, 'boy')]))] + far(*C_[:10])),
        dict(L, t0=4.0, cam=F('mother', 4.0, 6.7, az=-30, d=1.7, mm=62, f=2.2, side=.18, low=.16, ref=5.6), cast=[dict(key='mother', do=dict(look=[(4.0, 'boy'), (6.2, None)], lines={'f_call_2': said['f_call_2']}, feel=dict(frown=[(4, .5)]), gripL='hold', gripR='hold')), dict(key='boy', do=dict(feel=dict(smile=[(4, .6)])))] + far(*C_[:10])),
        dict(L, t0=6.7, cam=C.old(6.7, 8.35, f=5.6), cast=far(*C_), at=8.0, far=420, wide=1.6),
        dict(L, t0=8.35, cam=C.old(8.35, 11.0, f=6.3), cast=[dict(key=k, far=True) for k in ('boy', 'mother', 'sushil', 'utsav')] + far(*C_), at=9.0, wide=2.0, around=70),
        dict(L, t0=11.0, cam=F('sushil', 11.0, 14.4, az=30, d=1.5, mm=70, f=2.0, side=.16, low=.09), cast=[dict(key='sushil', do=dict(handR=[(11.0, None), (12.8, [.41, -.131, 1.323, .294, -.698, -.653, .691, .655, -.317, .036, .416, .914], .2)], lines={'f_call_3': said['f_call_3']}, look=[(11.0, 'utsav'), (12.8, lambda t: act.track('c10', t)[2] + [60, 0, 1] if act.track('c10', t) else [60, 0, 1])], feel=dict(smile=[(11, .4), (11.8, 1., .4)], raised=[(11, 0)]))), dict(key='utsav', do=dict(look=[(11.0, 'sushil')], feel=dict(smile=[(11, .3)])))] + far(*C_[3:9])),
        dict(L, t0=14.4, cam=C.old(14.4, 17.6, f=8.), cast=[], at=15.6, far=600, wide=1.7, around=80)]
