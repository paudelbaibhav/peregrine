"""What nobody tells her: a man who lost his house, a man with a child in his arms; and some years later, a card game that goes quiet."""
import math, numpy as np
EVE, DAY = dict(az=165, el=14, sky=.085), dict(az=120, el=30, sky=.100)
def far(*k): return [dict(key=q, far=True) for q in k]
def held_baby(X):
    from bundle import Bundle; b = Bundle(next(q for q in X['cast'] if q.key == 'kaji')); return b.at
def shots(act, C):
    F = C.face; said = {k: v[0] for k, v in act.said.items()}; E, D = dict(light=EVE, make=held_baby), dict(light=DAY, exposure=.25); line = lambda *n: {f'f_secret_{i}': said[f'f_secret_{i}'] for i in n}; ka = lambda **k: dict(key='kaji', do=dict(holds=True, **k)); bi = lambda **k: dict(key='bikram', do=k); S = lambda k, **d: dict(key=k, do=dict(gripL='pinch', gripR='pinch', **d)); ph = lambda **k: dict(key='phulmaya', do=dict(gripR='fist', **k)); B = [f'b{i}' for i in range(7)]
    return [
        dict(E, t0=0, cam=C.old(0, 3.6, f=4.), cast=[ka(), bi()] + far('f0', 'f1', 'f2', 'pass'), at=1.8, around=60, far=600),
        dict(E, lampside=-1, t0=3.6, cam=C.old(3.6, 8.6, f=2.5), cast=[bi(lines=line(1), look=[(3.6, 'kaji')], feel=dict(frown=[(3.6, .35)])), ka(lines=line(2), look=[(3.6, None), (6.6, 'bikram'), (8.4, None)], feel=dict(sad=[(3.6, .4)], down=[(3.6, .2)]))], at=6.),
        dict(E, t0=8.6, cam=F('bikram', 8.6, 13.9, az=30, d=1.6, mm=78, f=2.0, side=.12, low=.08, ref=10.), cast=[bi(lines=line(3), look=[(8.6, 'kaji'), (10.8, None), (13.2, None)], feel=dict(frown=[(8.6, .5), (12., .2, .8)], sad=[(8.6, 0), (12.2, .5, .8)], down=[(8.6, .15)])), ka()], at=11.25),
        dict(E, t0=13.2, at=16.25, cam=F('kaji', 13.9, 18.6, az=26, d=1.5, mm=70, f=2.2, side=.06, low=.16, push=.14, ref=15.), cast=[ka(lines=line(4), look=[(13.2, 'bikram'), (15.9, None)], feel=dict(sad=[(13.9, .45)], down=[(13.9, .2)]))]),
        dict(E, t0=18.6, cam=C.old(18.6, 22.2, f=2.5), cast=[ka(look=[(18.6, None), (20.6, 'bikram'), (21.5, None)], feel=dict(sad=[(18.6, .5)]))] + far('bikram'), at=20.4),
        # years later
        dict(D, t0=22.2, cam=C.old(22.2, 28.0, f=3.2), cast=[S('sushil', lines={'f_secret_6': said['f_secret_6']}), S('card2'), S('oldman'), ph()] + far('kid', *B), at=25.2, around=60, far=600),
        dict(D, t0=28.0, cam=F('phulmaya', 28.0, 31.4, az=26, d=1.5, mm=80, f=2.0, side=.10, low=.07), cast=[ph(lines=line(7), look=[(28.0, 'sushil'), (30.6, None)], feel=dict(sad=[(28, .4), (30.4, .7, .6)], down=[(28, .15)]))] + far(*B)),
        dict(D, t0=31.4, cam=F('sushil', 31.4, 34.4, az=24, d=1.5, mm=78, f=2.0, side=.10, low=.07), cast=[S('sushil', lines={'f_secret_8': said['f_secret_8']}, look=[(31.4, None), (33.0, 'phulmaya')], feel=dict(sad=[(31.4, .5)], down=[(31.4, .3)])), S('card2'), S('oldman')] + far(*B)),
        dict(D, t0=34.4, cam=C.old(34.4, 39.8, f=2.2), cast=[ph(lines=line(9), look=[(34.4, 'sushil'), (36.6, 'kid', .6), (38.6, 'oldman')], feel=dict(sad=[(34.4, .4)], frown=[(34.4, .15)])), S('sushil'), S('card2'), S('oldman'), dict(key='kid', do=dict(feel=dict(smile=[(34.4, .7)]), gripR='hold'))] + far(*B), at=37.2, wide=1.5),
        dict(D, t0=39.8, cam=F('oldman', 39.8, 43.4, az=-24, d=1.5, mm=78, f=2.0, side=-.10, low=.07), cast=[S('oldman', lines=line(10), look=[(39.8, 'phulmaya')], feel=dict(**{"raise": [(39.8, .4)]})), S('sushil')] + far(*B)),
        dict(D, t0=43.4, cam=F('phulmaya', 43.4, 47.4, az=-22, d=1.7, mm=68, f=2.2, side=-.12, low=.10), cast=[ph(lines=line(11), look=[(43.4, 'oldman'), (45.6, 'sushil', .6)], feel=dict(sad=[(43.4, .3), (45.4, 0, .5)], smile=[(43.4, .1), (45.6, .7, .6)])), S('sushil'), S('oldman')] + far(*B)),
        dict(D, t0=47.4, cam=C.old(47.4, 53, f=2.8), cast=[dict(key='kid', do=dict(feel=dict(smile=[(47.4, .8)]))), dict(key='dad', do=dict(feel=dict(smile=[(47.4, .4)])))] + far('sushil', 'card2', *B), at=50., wide=1.5)]
