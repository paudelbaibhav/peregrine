"""Scene 1, the start of the Ghumti Cup."""
import numpy as np
SUN = dict(az=150, el=24, sky=.085, sun=1.)
CROWD = [f'c{i}' for i in range(30)]
def far(*k): return [dict(key=q, far=True) for q in k]
def shots(act, C):
    F = C.face; K = act
    def feel(**k): return k
    kaji = lambda **k: dict(key='kaji', do=dict(gripL='hold', **k)); L = dict(light=SUN)
    return [
        dict(L, t0=0, cam=C.old(0, 6.6, f=8), at=3.6, cast=far(*CROWD) + [dict(key=k, far=True) for k in ('teaboy', 'utsav', 'sushil', 'hari', 'kaji', 'clerk')], around=60, far=600, heavy=1.6),
        # the two with their papers
        dict(L, t0=6.6, cam=F('sushil', 6.6, 9.6, since=6.75, az=-38, d=1.55, mm=70, f=2.0, side=-.16, low=.10), cast=[dict(key='sushil', do=dict(since=6.75, look=[(6.6, None), (7.8, 'utsav')], lines={'f_start_2': K.said['f_start_2'][0]}, gripL='pinch', gripR='pinch', feel=dict(smile=[(6.6, .15), (8.2, .35, .4)]))), dict(key='utsav', do=dict(since=6.75, look=[(6.6, 'sushil')], lines={'f_start_1': K.said['f_start_1'][0]}, gripL='pinch', gripR='pinch'))] + far('c8', 'c7', 'c9', 'c10', 'c1')),
        dict(L, t0=9.6, cam=F('utsav', 9.6, 12.7, az=34, d=1.45, mm=80, f=2.0, side=.12, low=.09), cast=[dict(key='utsav', do=dict(look=[(9.6, 'sushil')], lines={'f_start_3': K.said['f_start_3'][0]}, gripL='pinch', gripR='rest', feel=dict(raised=[(9.6, 0)], frown=[(9.6, .3), (11.6, .7, .4)]))), dict(key='sushil', do=dict(look=[(9.6, 'utsav')], gripL='pinch'))] + far('c10', 'c9', 'c11')),
        dict(L, t0=12.7, cam=F('sushil', 12.7, 16.9, az=-20, d=1.6, mm=62, f=2.2, side=-.22, low=.10, drift=5), cast=[dict(key='sushil', do=dict(look=[(12.7, 'utsav'), (14.9, 'teaboy')], lines={'f_start_4': K.said['f_start_4'][0]}, gripL='pinch', feel=dict(smile=[(12.7, .2), (13.8, .8, .5), (15.2, .35, .4)]))), dict(key='utsav', do=dict(look=[(12.7, 'sushil'), (14.8, 'teaboy')], gripL='pinch', feel=dict(smile=[(12.7, 0), (13.9, .5, .4)]))), dict(key='teaboy', do=dict(look=[(12.7, 'sushil')], lines={'f_start_5': K.said['f_start_5'][0]}, gripR='open', feel=dict(raised=[(12.7, 0)])))] + far('c8', 'c7', 'c6', 'c9')),
        # Hari at the wheel, Kaji over him
        dict(L, t0=16.9, cam=F('hari', 16.9, 20.2, az=2, d=1.45, mm=75, f=2.2, side=.10, low=.08), cast=[dict(key='hari', do=dict(look=[(16.9, None), (17.5, 'kaji')], lines={'f_start_6': K.said['f_start_6'][0]}, feel=dict(frown=[(16.9, .5), (18.2, .2, .5)])), wear=18.5), kaji(look=[(16.9, 'hari')])] + far('c16', 'c17', 'c18', 'c19', 'c20')),
        dict(L, t0=20.2, cam=F('kaji', 20.2, 22.4, az=48, d=1.5, mm=85, f=2.2, side=-.10, low=.08), cast=[kaji(lines={'f_start_7': K.said['f_start_7'][0]}, feel=dict(smile=[(20.2, .1), (21.2, .4, .5)])), dict(key='hari', do=dict(look=[(20.2, 'kaji')]), wear=22.)] + far('c0', 'c1', 'c2', 'c3', 'c4', 'c5')),
        dict(L, t0=22.4, cam=F('hari', 22.4, 25.2, az=0, d=1.5, mm=80, f=2.2, side=.12, low=.09), cast=[dict(key='hari', do=dict(look=[(22.4, 'kaji')], lines={'f_start_8': K.said['f_start_8'][0]}, feel=dict(smile=[(22.4, .3), (23.6, .7, .5)])), wear=24.), kaji(look=[(22.4, 'hari')], feel=dict(smile=[(22.4, .4)]))] + far('c16', 'c17', 'c18', 'c19', 'c20')),
        # the man who paid for the tyres
        dict(L, t0=25.2, cam=F('bikram', 25.2, 30.9, az=24, d=1.6, mm=75, f=2.2, side=.12, low=.10, drift=-6), cast=[dict(key='bikram', do=dict(look=[(25.2, 'kaji'), (27.7, [6, 2, 1.5]), (29.0, 'kaji')], lines={'f_start_9': K.said['f_start_9'][0]}, feel=dict(frown=[(25.2, .3), (29.4, 0, .5)], smile=[(25.2, 0), (29.6, .35, .6)]))), kaji(look=[(25.2, 'bikram')])] + far('c0', 'c1', 'c2', 'c3', 'c9', 'c10')),
        dict(L, t0=30.9, cam=F('kaji', 30.9, 33.2, az=-26, d=1.45, mm=90, f=2.2, side=-.10, low=.07), cast=[kaji(look=[(30.9, 'bikram')], lines={'f_start_10': K.said['f_start_10'][0]}, feel=dict(smile=[(30.9, 0), (32.2, .3, .5)])), dict(key='bikram', do=dict(look=[(30.9, 'kaji')]))] + far('c0', 'c1', 'c2')),
        # alone with the telephone
        dict(L, t0=33.2, steady=37.6, cam=F('kaji', 33.2, 41.4, az=34, d=1.7, mm=95, f=2.0, side=.06, low=.07, push=.22, drift=-8), cast=[dict(key='kaji', do=dict(look=[(33.2, [4, -1.5, 1.3]), (35.9, [5, 1, 1.65], .9), (40.4, [1.4, -.6, .6])], lines={'f_start_12': K.said['f_start_12'][0]}, gripR='hold', earR=(33.0, 40.3), feel=dict(smile=[(33.2, .1), (35.2, .45, .7), (37.6, .8, .5), (40.6, .25, .6)], sad=[(33.2, .15)], squint=[(33.2, 0), (37.6, .4, .5), (40.4, 0, .5)])))] + far('c0', 'c1', 'c2', 'c9', 'c10', 'c13', 'c14')),
        dict(L, t0=41.4, cam=C.old(41.4, 44.0, f=2.8), cast=far()),
        dict(L, t0=44.0, cam=C.old(44.0, 47.6, f=2.8), cast=[dict(key='hari', do=dict(feel=dict(smile=[(44, .3)])))] + far('c0', 'c1', 'c2', 'c3', 'c4')),
        dict(L, t0=47.6, cam=C.old(47.6, 51.4, f=4.), cast=[dict(key='flag', do=dict(gripR='fist'))] + far(*CROWD[:26])),
        dict(L, t0=51.4, cam=C.old(51.4, 55.5, f=5.6), cast=[dict(key='flag', far=True)] + far(*CROWD[:26]), far=600, travel=1, step=3.)]
