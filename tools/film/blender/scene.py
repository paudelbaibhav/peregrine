"""Plays what tools/film/perform.js wrote down: the people get their real bodies (people.py) in the poses they were given, things and cars move as they did, and the camera stands where the film's own list (films/*.py) puts it."""
import json, math, os, sys, time, numpy as np, bpy; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from stage import *; import stage, people; from figure import *; from place import Place, sky; from mathutils import Matrix, Vector
from act import *
def euler(R):      # as turn (z), side (x), down (y): R = rz @ rx @ ry
    sd = math.asin(np.clip(R[2, 1], -1, 1)); return math.degrees(math.atan2(-R[0, 1], R[1, 1])), math.degrees(sd), math.degrees(math.atan2(-R[2, 0], R[2, 2]))
WHO = dict(kaji='racer', kaji2='oldkaji', kaji3='kaji', man1='man0', man2='man1', man3='man2', girl1='woman0', girl2='woman1', uncle='grandpa', auntie='phulmaya', oldwoman='granny', nurse='nirmala', kid='girl', kriti7='kriti7')
def cast_from(act, key, who=None, t=0.):      # a Person of the right look for somebody of the performance
    T = act.track(key, t); w = who or WHO.get(T[4], T[4]); return Person(key + ':' + w, people.P[w])
CRADLE = {1: ((.050, .035, -.112), (-.35, 1, -.75), (.16, -1, .02), (.45, .10, -.85)), -1: ((-.020, -.190, .120), (-.5, -1, -.45), (.42, .90, -.11), (.10, .10, 1))}
class Player:
    """a person whose body does what the performance says"""
    def __init__(s, act, key, who=None, t=0., extra=None, **k):
        s.act, s.key = act, key; T = act.track(key, t); w = who or WHO.get(T[4], T[4]); s.p = p = Person.of(w, people.P[w]); sit = T[0]['hips'][0][2] - T[2][2] < .68 * T[3]; p.act(dict(at=(0, 0, 0, 0), base='sit' if sit else 'stand')); k['tag'] = 'sit' if sit else 'stand'; wardrobe.wear(p, 0., k['tag']); s.x = dict(extra or {}); p.act(dict(at=(0, 0, 0, 0), **{q: v for q, v in s.x.items() if q in ('feel', 'lines', 'blinks', 'look', 'share', 'calm')}))
        p.pose = lambda t_, still=False, A=None: s.pose(t_); s.fig = Figure(p, t, **k); s.head = None
    def pose(s, t):
        p, f, x = s.p, s.p.f, s.x; T = s.act.track(s.key, max(t, x.get('since', 0))); B, A, o, k, _ = T; kk = p.k; yaw = math.degrees(math.atan2(A[1, 0], A[0, 0])); Rz = rz(yaw); base = o; own = lambda q: Rz.T @ (q - base) / kk; turn = lambda R: Rz.T @ R; p.place = (base, Rz); g = lambda n, d=0.: (float(keys(t, x[n])) if isinstance(x[n], list) else float(x[n])) if n in x else d; br = math.sin(t * 2 * math.pi / 3.6); sw = p.sway(t, x.get('calm', .7)); op, w, r, loud = p.mouth_(t); G = {}
        Rh, Rc, Rd = turn(B['hips'][1]), turn(B['chest'][1]), turn(B['head'][1]); G['hips'] = Rh; ct, cs, cd = euler(Rc); ht, hs, hd = euler(Rh); mix = lambda u: rz(ht + (ct - ht) * u) @ rx(hs + (cs - hs) * u) @ ry(hd + (cd - hd) * u); G['spine_1'] = mix(.25); G['spine_2'] = mix(.65); C = G['spine_3'] = rz(ct + g('twist')) @ rx(cs + g('side')) @ ry(cd + g('lean') - .4 * br); up = 1.2 * br + g('shrug'); G['left_shoulder'] = C @ rx(3 + up) @ rz(-3); G['right_shoulder'] = C @ rx(-3 - up) @ rz(3)
        hip = own(B['hips'][0]); leg = sum(np.linalg.norm(f.J[f.id['left_' + b]] - f.J[f.id['left_' + a]]) for a, b in (('leg', 'knee'), ('knee', 'foot'))); feet = {}
        for q, c in (('left', 'L'), ('right', 'R')): a = own(B['foot' + c][0]); a[2] = max(a[2], .080); feet[q] = a
        f.root = hip - f.J[0] + np.array([g('ahead'), 0, 0]); f.root[2] += (f.J[0, 2] - .95) * (.5 if hip[2] > .8 else 0); 
        if hip[2] > .7:      # on their feet: the legs reach the ground
            top = min(a[2] + math.sqrt(max(.01, (leg * .997) ** 2 - np.hypot(*(a[:2] - hip[:2] - [0, f.J[f.id['left_leg'], 1] * (1 if q == 'left' else -1)])) ** 2)) for q, a in feet.items()) + (f.J[0, 2] - f.J[f.id['left_leg'], 2]); f.root[2] = min(f.root[2], top - f.J[0, 2])
        for q, c in (('left', 'L'), ('right', 'R')): kn = own(B['shin' + c][0]); m = (own(B['thigh' + c][0]) + feet[q]) / 2; d = kn - m; ft = turn(B['foot' + c][1]) @ [1, 0, 0]; f.leg(G, q, feet[q], d + np.array([.02, 0, 0]) if np.linalg.norm(d) > .02 else (1, 0, 0), ft)
        dt, ds, dd = euler(Rd); lk = x.get('look'); e_ = np.array([f.J[f.id['head'], 0] + .06, 0, p.L.ez + f.root[2]]) + (C @ [0, 0, .5] - [0, 0, .5]); tgt = None
        if lk:
            q = s.look(t, lk, own)
            if q is not None: d = q - e_; ya, pi_ = math.degrees(math.atan2(d[1], d[0])), -math.degrees(math.atan2(d[2], math.hypot(d[0], d[1]))); sh = x.get('share', .75); w_ = float(keys(t, [(a[0], 0. if a[1] is None else 1., .5) for a in lk])); dt += (ct + (ya - ct) * sh - dt) * w_; dd += (pi_ * .8 - dd) * w_; tgt = q
        dt += g('turn') + .8 * sw[1]; dd += g('nod') + .6 * sw[0] - 3.0 * loud * math.sin(t * 5.1) + 1.2 * loud; ds += g('tilt') + .5 * sw[2] + 1.5 * loud * math.sin(t * 2.3); G['neck'] = rz(ct + (dt - ct) * .45) @ rx(cs + (ds - cs) * .45) @ ry(cd + 6 + (dd - cd) * .4); H = G['head'] = rz(dt) @ rx(ds) @ ry(dd)
        Rc_yaw = rz(ct); s.handF = {}
        for q, c in (('left', 'L'), ('right', 'R')):
            sg = 1 if q == 'left' else -1; wr, Rw = own(B['hand' + c][0]), turn(B['hand' + c][1]); el = own(B['farm' + c][0]); sh_ = own(B['uarm' + c][0]); ns = f.at_joint(G, q + '_arm'); wr = wr + (ns - sh_) * x.get('stick', .35) * np.clip(1 - np.linalg.norm(wr - sh_) / .75, 0, 1); d = el - (wr + sh_) / 2; dirf, back = Rw @ np.array([.08, 0, -1]), Rw @ np.array([.10, sg, .0]); K = x.get('hand' + c)
            if K:      # [(from when, 12 numbers: wrist, elbow, fingers, back of the hand; None: as in the performance, how long it takes)]
                a = keys(t, [(z[0], np.asarray(z[1], float), z[2] if len(z) > 2 else .6) for z in K if z[1] is not None]); hw = float(keys(t, [(z[0], 0. if z[1] is None else 1., z[2] if len(z) > 2 else .6) for z in K])); wr, d, dirf, back = (o_ * (1 - hw) + a[3 * n_:3 * n_ + 3] * hw for n_, o_ in enumerate((wr, d, dirf, back)))
            lat, u_ = sg * wr[1], float((1 - sm(wr[2], 1.10, 1.25)) * (1 - sm(abs(wr[0]), .12, .22))) if hip[2] > .7 else 0.; wr[1] += sg * max(0., .245 - lat) * u_      # (a hanging hand stays beside the clothes, not in them)
            if x.get('touch' + c):      # a hand laid on somebody's shoulder
                U = x['touch' + c]; T2 = s.act.track(U['who'], t)
                if T2:
                    S2 = [own(T2[0]['uarm' + e][0] + np.array([0, 0, U.get('up', .055)])) for e in 'LR']; m2 = own(T2[0]['chest'][0]); P2 = min(S2, key=lambda q_: np.linalg.norm(q_ - ns)); v2 = unit(P2 - ns); h2 = float(sm(t, U['t0'], U['t0'] + U.get('dur', .9)) * (1 - sm(t, U.get('t1', 999), U.get('t1', 999) + .7))); wr = wr * (1 - h2) + (P2 - v2 * .085 + np.array([0, 0, .012 + .10 * math.sin(math.pi * h2) * .5])) * h2; d = d * (1 - h2) + np.array([-.1, sg * .35, -.9]) * h2; dirf = dirf * (1 - h2) + np.array([v2[0], v2[1], -.18]) * h2; back = back * (1 - h2) + np.array([.15 * v2[0], .15 * v2[1], 1.]) * h2
            if x.get('holds') is not None:      # a child in their arms: the hands lie where it is
                hw = s.holding(t); c_ = f.at_joint(G, 'spine_3') + Rc_yaw @ s.CR; T_ = CRADLE[sg]; put = lambda v: Rc_yaw @ np.array(v, float); wr = wr * (1 - hw) + (c_ + put(T_[0])) * hw; d = d * (1 - hw) + put(T_[1]) * hw; dirf = dirf * (1 - hw) + put(T_[2]) * hw; back = back * (1 - hw) + put(T_[3]) * hw; s.cr = (c_, ct)
            if x.get('ear' + c):      # a telephone held to the ear, from when to when
                U = x['ear' + c]; hw = float(sm(t, U[0] - .4, U[0]) * (1 - sm(t, U[1], U[1] + .4))); hj = f.at_joint(G, 'head'); mx = lambda o, n: np.asarray(o) * (1 - hw) + n * hw
                wr = mx(wr, hj + H @ np.array([.030, sg * .125, -.035])); d = mx(d, Rc_yaw @ np.array([.30, sg * .55, -.9])); dirf, back = mx(dirf, H @ np.array([-.10, -sg * .22, 1.])), mx(back, H @ np.array([.25, sg * 1., .1]))
            tops = [c_ for c_ in p.spec.get('clothes', []) if c_[0] == 'top']
            if len(tops) > 1 and tops[-1][1].get('sleeve', 1.) and not x.get('ear' + c):      # in a jacket the arms cheer beside the head, not straight up (the cloth under them would tear)
                hw = float(sm(wr[2] - ns[2], .30, .44)); mx = lambda o, n: np.asarray(o) * (1 - hw) + n * hw; wr = mx(wr, ns + Rc_yaw @ np.array([.24, sg * .12, .08 + .02 * math.sin(t * 9 + sg)])); d = mx(d, Rc_yaw @ np.array([-.10, sg * .30, -1.])); dirf = mx(dirf, Rc_yaw @ np.array([.12, -sg * .10, 1.])); back = mx(back, Rc_yaw @ np.array([-.1, sg * 1., .1]))
            s.handF[c] = (Rz @ np.asarray(dirf, float), Rz @ np.asarray(back, float))
            f.arm(G, q, wr + [0, 0, .002 * br], d if np.linalg.norm(d) > .01 else (-.6, sg * .6, -.4), (dirf, back)); gr = x.get('grip' + c, 'rest'); gr = gr if isinstance(gr, list) else [(0, gr)]; a = keys(t, [(z[0], np.r_[np.ravel(GRIP[z[1]][0]), GRIP[z[1]][1], GRIP[z[1]][2]], .35) for z in gr]); f.fingers(G, q, a[:12].reshape(4, 3) + .8 * sw[0], a[16], tuple(a[12:16]))
        e0 = []
        for q in ('left', 'right'):
            if tgt is not None: pe = f.at_joint(G, q + '_eye'); d = H.T @ unit(tgt - pe); ya, pi_ = np.degrees(np.arctan2(d[1], d[0])), np.degrees(np.arcsin(d[2]))
            else: ya, pi_ = 4 * math.sin(math.floor(t * .7 + sw[1]) * 2.1), -2.
            j = .5 * math.sin(t * 7.3); G[q + '_eye'] = H @ rz(np.clip(ya + j, -26, 26)) @ ry(-np.clip(pi_, -30, 12)); e0.append(pi_)
        lid = max(0, .05 - min(0, np.mean(e0)) / 62) + g('sleepy') + float(keys(t, x.get('feel', {}).get('sleepy', [(0, 0.)])))
        for b, wd in p.blinks: lid = max(lid, 1.12 * math.exp(-((t - b) / (wd * .42)) ** 2))
        aw = p.spec.get('awake', .26 if p.spec.get('female') else .14); W = {'shut': min(1, lid) * (1 + aw) - aw * (1 - min(1, abs(np.mean(e0)) / 25)), 'open': .92 * op + g('gape'), 'wide': w * .8, 'round': r * .8}
        W['smile'] = p.spec.get('ease', .16)
        for n, q in x.get('feel', {}).items():
            if n == 'sleepy': continue
            n = 'open' if n == 'gape' else 'raise' if n == 'raised' else n; W[n] = W.get(n, 0) + float(keys(t, q))
        W['cheer'] = W.get('cheer', 0) + min(1.1, .85 * max(0, W.get('smile', 0) - .2) + .9 * W.get('grin', 0))
        if loud: W['raise'] = W.get('raise', 0) + .22 * loud * max(0, math.sin(t * 3.1 + 1))
        p.last = sum(p.shape[n] * v for n, v in W.items() if abs(v) > 1e-4) if any(abs(v) > 1e-4 for v in W.values()) else np.zeros_like(p.base); f.V = p.base + p.last; V = f.pose(G, f.root); f.V = p.base; p.G = G; p.own_V = V; s.H = H; s.hands = {c: base + Rz @ (f.at_joint(G, q + '_hand') * kk) for q, c in (('left', 'L'), ('right', 'R'))}; s.tips = {c: base + Rz @ ((f.at_joint(G, q + '_hand_thumb_3') + f.at_joint(G, q + '_hand_index_3')) / 2 * kk) for q, c in (('left', 'L'), ('right', 'R'))}; s.headed = (base + Rz @ (f.at_joint(G, 'head') * kk), Rz @ H); return p.world(V)
    CR = np.array([.261, .015, -.079])      # where the child lies, from the middle of the chest
    def holding(s, t): h = s.x['holds']; return 1. if h is True else float(sm(t, h[0] - .8, h[0]) * (1 - sm(t, h[1], h[1] + .8)))
    def cradle(s, t): return s.p.world(s.cr[0][None])[0], math.radians(s.cr[1]) + math.atan2(s.p.place[1][1, 0], s.p.place[1][0, 0])
    def look(s, t, lk, own):
        K = [(a[0], s.where(a[1], t), a[2] if len(a) > 2 else .3) for a in lk if a[1] is not None]; return own(keys(t + .06, K)) if K else None
    def where(s, q, t):
        if isinstance(q, str): T = s.act.track(q, t) or s.act.track(q, t + .5) or s.act.track(q, t - .5); return T[0]['head'][0] + np.array([0, 0, .06]) if T else np.array([0, 0, 1.5])
        if callable(q): return np.asarray(q(t), float)
        p, R = s.p.place; return p + R @ np.asarray(q, float) * s.p.k      # (metres before them, to their left, up from their feet)
    def at(s, t):
        on = s.act.track(s.key, t) is not None; s.show(on)
        if on: s.fig.at(t); s.head = s.fig.head
    def show(s, on):
        if getattr(s, 'on', None) == on: return
        s.on = on
        for o in s.objs(): o.hide_render = not on
    def objs(s): F = s.fig; return F.moving + ([F.nailo] if F.nailo else []) + [q[0] for q in F.strands] + [q[0] for q in F.cloth] + [q[0] for q in F.rigid]
