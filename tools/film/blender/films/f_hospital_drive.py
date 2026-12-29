"""To the hospital: she teases him; he drives with one hand."""
A, B, D = dict(az=70, el=26, sky=.095), dict(az=30, el=24, sky=.095), dict(az=60, el=26, sky=.09)
def arms(act, key, kind, t0, t1):
    """people at the roadside: each stands in a way of their own, and who jumps aside swings their arms"""
    import math; m = lambda v, g: [v[0], v[1] * g, v[2], v[3], v[4] * g, v[5], v[6], v[7] * g, v[8], v[9], v[10] * g, v[11]]      # (written for the left hand: wrist, elbow, fingers, back of the hand)
    HANG = [.05, .235, .885, -.05, .05, -.017, -.05, -.20, -.97, .30, .93, -.15]; FOLD = [.215, .02, .935, -.05, .30, -.02, .25, -.90, -.35, .80, .20, .50]
    run = [t0 + k / 24 for k in range(round((t1 - t0) * 24)) if (T := act.track(key, t0 + k / 24)) and (T[0]['handL'][0][2] - T[2][2]) / T[3] > 1.15 and (T[0]['handR'][0][2] - T[2][2]) / T[3] > 1.15]; do = {}
    for c, g in (('L', 1), ('R', -1)):
        still = {'hang': HANG, 'fold': FOLD, 'left': HANG if c == 'L' else None, 'right': HANG if c == 'R' else None, 'hips': None}[kind]; K = [(t0, still and m(still, g))]
        if run:
            K = [(t0, m(HANG, g))]; k = math.ceil((run[0] - .15) / (math.pi / 12))
            while k * math.pi / 12 < run[-1] + .1: t = k * math.pi / 12; f = -g * math.sin(12 * (t + math.pi / 24)); K.append((t, m([.10 + .15 * f, .235, 1.03 + .07 * f, -.10, .10, -.10, .55, -.10, -.45 + .5 * f, .25, .95, .1], g), math.pi / 12)); k += 1
            K.append((run[-1] + .15, m(still or HANG, g), .5))
        if still or run: do['hand' + c] = K
    return do
def shots(act, C):
    said = {k: v[0] for k, v in act.said.items()}; W = [f'w{i}' for i in range(10)]; k_ = lambda *n: {q: said[q] for q in ['f_hospital_drive_' + str(i) for i in n]}
    K = lambda **k: dict(key='kaji', do=dict(ahead=.03, gripL='wheel', gripR='wheel', **k)); M = lambda **k: dict(key='maya', do=dict(ahead=.05, gripL='hold', gripR='hold', **k)); T = dict(wide=1.5, far=420)
    return [
        dict(t0=0, light=A, cam=C.old(0, 5.4, f=5.6), cast=[K(lines=k_(1)), dict(key='maya', do=dict(ahead=.05))] + [dict(key=w, far=True, do=arms(act, w, k, 0, 5.4)) for w, k in zip(W, ('hips', 'left', 'fold', 'hang', 'hang', 'fold', 'right', 'hang', 'hang', 'left'))], at=3.4, wide=1.7, around=70),
        dict(T, t0=5.4, light=B, cam=C.old(5.4, 11.0, f=4.), at=8.2, inside=1, cast=[K(lines=k_(2), look=[(5.4, None), (7.0, 'maya'), (8.1, None), (8.9, 'maya'), (9.9, None)], feel=dict(sad=[(5.4, .5)], frown=[(5.4, .4)])), M(look=[(5.4, None), (6.6, 'kaji'), (9.0, None)], feel=dict(sad=[(5.4, .6)], squint=[(5.4, .3), (8.6, .8, .5), (10.6, .3, .5)], gape=[(5.4, .1)]))]),
        dict(T, t0=11.0, light=B, cam=C.face('maya', 11.0, 14.3, az=34, d=.62, mm=39, f=2.2, side=.05, low=-.01, push=.1, ride=1), at=12.6, inside=1, cast=[M(lines=k_(3), look=[(11.0, 'kaji')], feel=dict(sad=[(11, .5)], smile=[(11, 0), (13.4, .3, .5)])), K()]),
        dict(T, t0=14.3, light=B, cam=C.old(14.3, 16.6, f=2.8), at=15.4, inside=1, cast=[K(lines=k_(4), look=[(14.3, None), (15.3, 'maya'), (16.3, None)], feel=dict(smile=[(14.3, 0), (15.0, .5, .4)])), dict(key='maya', do=dict(ahead=.05))]),
        dict(T, t0=16.6, light=B, cam=C.face('maya', 16.6, 20.4, az=30, d=.60, mm=40, f=2.2, side=.04, low=-.01, push=.12, ride=1), at=18.4, inside=1, cast=[M(lines=k_(5), look=[(16.6, 'kaji')], feel=dict(smile=[(16.6, .2), (17.8, .75, .6)], sad=[(16.6, .3)], squint=[(16.6, .2)])), K()]),
        dict(T, t0=20.4, light=B, cam=C.face('kaji', 20.4, 23.6, az=-46, d=.50, mm=32, f=2.4, up=-.07, side=-.04, low=-.01, push=.1, ride=1), at=22.0, inside=1, cast=[K(lines=k_(6), look=[(20.4, None), (21.0, 'maya'), (22.6, None)], feel=dict(smile=[(20.4, .2), (21.2, .7, .4)])), M(look=[(20.4, 'kaji')])]),
        dict(T, t0=23.6, light=B, cam=C.face('maya', 23.6, 26.2, az=30, d=.58, mm=42, f=2.0, side=.04, low=-.01, push=.12, ride=1), at=24.9, inside=1, cast=[M(lines=k_(7), look=[(23.6, 'kaji'), (25.6, None)], feel=dict(smile=[(23.6, .4), (25.4, .1, .6)], sad=[(23.6, .4)], sleepy=[(23.6, .1), (25.4, .3, .7)])), K()]),
        dict(t0=26.2, light=D, cam=C.old(26.2, 31.4, f=5.6), cast=[K(lines=k_(8)), dict(key='maya', do=dict(ahead=.05))] + [dict(key=f'h{i}', far=True, do=arms(act, f'h{i}', ('hang', 'hang', 'fold', 'left', 'hips', 'hips')[i], 26.2, 31.4)) for i in range(6)], at=28.6, exposure=1.45, wide=1.6, travel=1, step=1.2, around=70)]
