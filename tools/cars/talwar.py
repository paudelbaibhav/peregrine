"""Builds the Talwar V10:  python talwar.py [out.glb] [--outside | --inside]      (needs numpy, scipy, Pillow; no Blender)
Its body and lines are in talwar_body.py, its own look and parts here; the shared tools are kit.py, cabin.py and ../car_sabre2."""
import sys, time
import numpy as np
import kit
from kit import V, both, box, facing, hem, join, move, opening, outward, plate, poly, rot, rounded, shade, thin, tube, turn, Mesh, Strip, net
import talwar_body as B
B.SHINE = 2.2          # (its shape has more folds than the others: fewer points kept for its shine, or it is too heavy)
kit.use(B)
O, H = kit.O, kit.H
PAINT = '#a83c00'                                                      # a warm marigold


def panels(book, m):
    k = H.mid(m.m)
    for nm, tg in (('Body_Shell', 'BODY'), ('Hood', 'HOOD'), ('Trunk_Lid', 'LID'), ('Bumper_Front', 'BUMP_F'), ('Bumper_Rear', 'BUMP_R')): O.steel(book, 'Sabre_' + nm, m[tg], keep=k)
    d = m['DOOR_F']; O.steel(book, 'Sabre_Door_Front_L', d, both=False); O.steel(book, 'Sabre_Door_Front_R', d.mirrored(), both=False)
    book.add('Sabre_SeamBacks', both(H.off(m['SEAM'], -.014)), 'Sabre_Void')          # behind every gap: no daylight shows through


def glass(book, m):
    k = H.mid(m.m); b = H.off(m['BAND'], -.0004); book.add('Sabre_WindowFrames', both(join([b, hem(m['BAND'], [(.0003, .0008, .5), (.0004, .003, 1), (.0004, .008, 1)])])), 'Sabre_GlossBlack')
    i = H.off(m['BAND'], -.0060); book.add('Cabin_Frames', both(Mesh(i.P, i.T[:, ::-1], i.tag, -i.N)), 'Sabre_Void')          # (the same band from the seat: the game draws one side only)
    p = H.off(m['PANE'], -.0045); f = B.pillar(p.P[p.T].mean(1)) > 0
    for nm, s in (('Front', f), ('Quarter', ~f)):
        for sg, g in (('L', lambda a: a), ('R', lambda a: a.mirrored())): book.add(f'Sabre_Glass_{nm}_{sg}', g(p.pick(s)), 'Sabre_Glass')
    kit.pane(book, m['WSCREEN'], B.windscreen, 'Windscreen', .030, k); kit.pane(book, m['BGLASS'], B.backglass, 'Back', .022, k)


def spine(book, m):
    """The black panel over the engine: six blades, open to the dark between them."""
    k = H.mid(m.m); book.add('Sabre_Spine', both(O.moulded(m['SPINE'], .0010, k, O.INSET)), 'Sabre_GlossBlack', 'Sabre_Trunk_Lid'); opening(book, 'Sabre_LouvreHole', m['LOUVRE'], .075, parent='Sabre_Trunk_Lid', keep=k, wall='Sabre_Void')
    bl = []
    for i in range(7):
        x = -.985 - .108 * i; f = lambda y: B.SPINE(np.array([x]), np.array([y]))[0]; w = max(y for y in np.linspace(0, .4, 200) if f(y) < -.017); ys = np.linspace(-w, w, 15); P = []; pr = [(.000, -.014), (.0000, -.0035), (-.004, .0005), (-.076, .0015), (-.082, -.001), (-.080, -.006), (-.006, -.018)]      # each blade stands a little proud at its rear edge, like a scale
        for y in ys:
            a, b = (O.on_top(q_, abs(y))[0] * [1, np.sign(y) or 1, 1] for q_ in (x, x - .08)); d = (b - a) / np.linalg.norm(b - a); n = np.cross(d, [0, 1.0, 0]); n = n * np.sign(n[2]); P += [a - d * dx + n * dz for dx, dz in pr]
        q = len(pr); T = [t for i_ in range(14) for j in range(q) for t in ((i_ * q + j, (i_ + 1) * q + j, (i_ + 1) * q + (j + 1) % q), (i_ * q + j, (i_ + 1) * q + (j + 1) % q, i_ * q + (j + 1) % q))]; bl.append(outward(shade(V(P), V(T), 30)))
    book.add('Sabre_Louvres', join(bl), 'Sabre_GrilleBlack', 'Sabre_Trunk_Lid')


# ------------------------------------------------------------------ lamps
FS = Strip([(.545, .467), (.660, .4895), (.790, .5345), (.930, .5915), (1.040, .6475)], [(.545, .474), (.600, .516), (.720, .570), (.880, .624), (1.035, .674)])
def lamps(book, m):
    sf = B.s_front; p = m['LAMP_F']; wall, back = O.bucket(p, .058, .10); ring = O.moulded(p, 0, lip=O.INSET)
    lens = p.copy(); kit.cut(lens, B.lamp_f, B.skin, -.0035); lens.N = kit.normals(B.skin, lens.P); c = B.lamp_f(lens.P[lens.T].mean(1)) < -.0035
    top = FS.el(.590, 1.022, .80, .94, .009, .010)                       # the line of day light along the upper edge
    teeth = [FS.el(s - .024, s + .020, .14, .66, .020 + .002 * i, .022, 3, .016) for i, s in enumerate((.690, .765, .840))]; trays = [FS.el(s - .031, s + .027, .06, .74, .026 + .002 * i, .020, 3, .016) for i, s in enumerate((.690, .765, .840))]
    amber = FS.el(.905, 1.020, .16, .62, .014, .012); inner = FS.el(.585, .645, .20, .66, .016, .014, 3, .010); shelf = FS.el(.570, 1.030, -.02, .05, .012, .040)
    for sg, q in (('L', lambda a: a), ('R', lambda a: a.mirrored())):
        book.add(f'Sabre_Headlamp_{sg}', q(H.off(lens.pick(c), -.0004)), 'Sabre_LensClear', 'Sabre_Bumper_Front'); book.more(f'Sabre_Headlamp_{sg}', q(join([H.off(lens.pick(~c), .0002), hem(p, O.INSET)])), 'Sabre_GlossBlack')
        b = f'Sabre_Headlamp_{sg}_In'; book.add(b, q(join([wall, back, shelf])), 'Sabre_LampBlack', 'Sabre_Bumper_Front'); book.more(b, q(join(trays)), 'Sabre_LampChrome'); book.more(b, q(inner), 'Sabre_LampRibs'); book.more(b, q(join(teeth)), 'Sabre_HeadBeam')
        book.add(f'Sabre_DRL_{sg}', q(top), 'Sabre_DRL', 'Sabre_Bumper_Front'); book.add(f'Sabre_Indicator_F{sg}', q(amber), f'Sabre_Indicator_{sg}', 'Sabre_Bumper_Front')
    k = H.mid(m.m); w, bk = O.bucket(m['BLADE'], .012, .05, k); book.add('Sabre_NoseLine', both(join([w, bk])), 'Sabre_Void', 'Sabre_Bumper_Front')
    # ---- rear: one band from side to side
    p = m['BAND_R']; w, bk = O.bucket(p, .042, .08, k); book.add('Sabre_Taillamp', both(H.off(p, -.0012)), 'Sabre_LensRed', 'Sabre_Bumper_Rear'); book.more('Sabre_Taillamp', both(hem(p, O.INSET, k)), 'Sabre_GlossBlack'); book.add('Sabre_Taillamp_In', both(join([w, bk])), 'Sabre_LampBlack', 'Sabre_Bumper_Rear')
    R = Strip([(-.02, .762), (.95, .762)], [(-.02, .858), (.95, .858)], True)
    line = join([R.el(.0, .885, .80, .885, .008, .008), R.el(.0, .885, .115, .20, .008, .008)]); end = R.el(.868, .885, .20, .80, .008, .008, 2)
    stop = [R.el(s - .021, s + .019, .30, .70, .016, .016, 2, .014) for s in np.arange(.335, .60, .052)]; ind = [R.el(s - .021, s + .019, .30, .70, .014, .016, 2, .014) for s in np.arange(.660, .84, .052)]; rev = [R.el(s - .021, s + .019, .30, .70, .014, .016, 2, .014) for s in np.arange(.105, .29, .052)]; ribs = [R.el(.0, .855, .245, .755, .030, .008)]
    book.more('Sabre_Taillamp_In', both(join(ribs)), 'Sabre_LampRibs')
    for sg, q in (('L', lambda a: a), ('R', lambda a: a.mirrored())):
        book.add(f'Sabre_Tail_{sg}', q(join([line, end])), 'Sabre_TailLight', 'Sabre_Bumper_Rear'); book.add(f'Sabre_Stop_{sg}', q(join(stop)), 'Sabre_BrakeLight', 'Sabre_Bumper_Rear'); book.add(f'Sabre_Reverse_{sg}', q(join(rev)), 'Sabre_ReverseLight', 'Sabre_Bumper_Rear'); book.add(f'Sabre_Indicator_R{sg}', q(join(ind)), f'Sabre_Indicator_{sg}', 'Sabre_Bumper_Rear')
    q, _ = O.on_top(-.60, 0); e = O.on_top(-.585, .13)[0]; bar = tube([O.on_top(-.588, y)[0] + V([0, 0, .0005]) for y in np.linspace(-.13, .13, 9)], .0035, 8); book.add('Sabre_StopHigh', bar, 'Sabre_BrakeLight')


# ------------------------------------------------------------------ openings, black parts, details
def trims(book, m):
    k = H.mid(m.m); F, R = O.Round(), O.Round(True); low = lambda tg, out=.004: O.moulded(m[tg], out, k)
    book.add('Sabre_Sills', both(low('SILL')), 'Sabre_BlackPlastic'); book.add('Sabre_LowerFront', both(low('SPLIT')), 'Sabre_BlackPlastic', 'Sabre_Bumper_Front'); book.add('Sabre_LowerRear', both(low('BLACK_R')), 'Sabre_BlackPlastic', 'Sabre_Bumper_Rear')
    c = m['COWL']; cw = H.off(c, -.010); book.add('Sabre_Cowl', both(join([cw, hem(cw, [(0, -.004, .6), (.001, -.010, 1)], k)])), 'Sabre_BlackPlastic')
    # the splitter: a thin shelf that runs out ahead of the nose and round to the wheels
    s = np.linspace(0, .98, 40); pr = [(-.040, .004), (.010, .0045), (.0155, .001), (.010, -.0065), (-.040, -.0065)]; P = []
    for a in s: o = np.interp(a, [0, .55, .85, .98], [1.7, 1.9, 1.5, .5]); z = np.interp(a, [0, .30, .80, .98], [.150, .150, .146, .150]); P += [F(a, z + dz, -d * o if d > 0 else -d) for d, dz in pr]
    n = len(pr); T = [t for i in range(len(s) - 1) for j in range(n - 1) for t in ((i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1), (i * n + j, (i + 1) * n + j + 1, i * n + j + 1))]; q = shade(V(P), V(T), 30); q = q if q.N[1::n, 2].mean() > 0 else Mesh(q.P, q.T[:, ::-1], N=-q.N); book.more('Sabre_LowerFront', both(q), 'Sabre_BlackPlastic')
    # the two mouths: dark, a mesh set back, one strake across
    opening(book, 'Sabre_Mouths', m['MOUTH'], .110, parent='Sabre_Bumper_Front'); xf = kit.face_x(); a = lambda y, z: B.MOUTH(y + .55 * .5 * ((1.95 - xf(y, z)) + np.sqrt((1.95 - xf(y, z)) ** 2 + 4e-4)), z)
    book.add('Sabre_MouthMesh', net(a, (.050, .029), .0050, (-.90, .19), (.90, .47), out=-.045, deep=.014), 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    st = O.pod(F, [(.300, .296), (.560, .303), (.875, .334), (.888, .322), (.560, .290), (.303, .283)], .006, .070, .003); fog = O.pod(F, [(.345, .318), (.520, .326), (.526, .3165), (.352, .3085)], .010, .010)
    book.add('Sabre_Strakes', both(st), 'Sabre_BlackPlastic', 'Sabre_Bumper_Front'); book.add('Sabre_FogLamps', both(fog), 'Sabre_FogBeam', 'Sabre_Bumper_Front')
    opening(book, 'Sabre_NoseSlot', m['SLOT'], .080, parent='Sabre_Bumper_Front', keep=k); book.add('Sabre_NoseVanes', join([outward(box((float(xf(y, .234)) - .035, y, .234), (.030, .0022, .034), .001)) for y in (-.155, -.078, 0, .078, .155)]), 'Sabre_GrilleBlack', 'Sabre_Bumper_Front')
    # the engine's mouths in the sides: two upright vanes
    opening(book, 'Sabre_SideMouths', m['INTAKE'], .120, parent='Car_Body', draft=.02)
    # the mesh the engine breathes out through, and the two pipes
    opening(book, 'Sabre_RearHole', m['GRID'], .095, parent='Sabre_Bumper_Rear', keep=k); book.add('Sabre_RearMesh', net(lambda y, z: np.maximum(B.GRID(y, z), -(np.hypot(y - B.EXH[0][0], z - B.EXH[0][1]) - .068)), (.050, .029), .0055, (-.66, .47), (.66, .74), True, out=-.014, deep=.014), 'Sabre_GrilleBlack', 'Sabre_Bumper_Rear')
    y, z = B.EXH[0]; q, _ = O.on_rear(y, z); x = q[0] - .012
    for sg, nm in ((1, 'L'), (-1, 'R')):
        t = turn([(.0500, .13), (.0500, .010), (.0530, -.003), (.0565, .003), (.0580, .012), (.0580, .15)], (x, y * sg, z), (1, 0, 0), 48, 50); c = t.P - V([x, y * sg, z]); r = np.hypot(c[:, 1], c[:, 2]); t = t if ((t.N[:, 1:] * c[:, 1:]).sum(1) * np.where(r > .053, 1, -1)).sum() > 0 else Mesh(t.P, t.T[:, ::-1], N=-t.N)
        book.add('Sabre_Exhaust_' + nm, t, 'Sabre_Satin', 'Sabre_Bumper_Rear', at=(x, y * sg, z)); book.more('Sabre_Exhaust_' + nm, facing(turn([(0, .125), (.0501, .125)], (x, y * sg, z), (1, 0, 0), 28), (-1, 0, 0)), 'Sabre_Void')
        col = turn([(.0625, .004), (.0645, -.002), (.0675, .002), (.0685, .035)], (x, y * sg, z), (1, 0, 0), 48, 50); book.more('Sabre_Exhaust_' + nm, col if (col.N[:, 0]).mean() < 0 else Mesh(col.P, col.T[:, ::-1], N=-col.N), 'Sabre_BlackPlastic')
    # the diffuser: a dark channel under the tail with upright fins, and the plate above it
    xr = kit.face_x(True); fins = []; under = lambda x: np.interp(x, [-2.3, -1.72, 1.9], [.265, .148, .128])                 # the floor: flat, then rising to the tail
    for y in (.115, .270, .425): x0 = float(xr(y, .30)) + .012; o = [(x0 + a_, z_) for a_, z_ in ((.010, .205), (.0, .222), (.004, .325), (.40, .20), (.42, .150))]; fins.append(outward(plate(rounded(o, 3), .0045, .0015, V([0, y - .0022, 0]), V([1.0, 0, 0]), V([0, 0, 1.0]), True)))
    book.add('Sabre_Diffuser', both(join(fins)), 'Sabre_BlackPlastic', 'Sabre_Bumper_Rear')
    xs = np.r_[np.linspace(-2.13, -1.72, 9), np.linspace(-1.69, -.94, 12), np.linspace(-.90, .90, 10), np.linspace(.94, 1.95, 16)]; P = []
    for x in xs:
        z = under(x); wide = min((.545 if min(abs(x - a_) - R_ for a_, _, R_ in B.ARCHES) < .012 else 9), max([y for y in np.linspace(.2, .97, 78) if B.skin(V([[x, y, z + .012]]))[0] < -.012] + [.2])); P += [(x, y * wide, z) for y in (-1, -.5, 0, .5, 1)]
    T = [t for i in range(len(xs) - 1) for j in range(4) for t in ((i * 5 + j, i * 5 + j + 1, i * 5 + j + 6), (i * 5 + j, i * 5 + j + 6, i * 5 + j + 5))]; pan = shade(V(P), V(T), 40); book.add('Sabre_Floor', join([facing(pan, (0, 0, -1)), facing(H.off(facing(pan, (0, 0, 1)), .004), (0, 0, 1))]), 'Sabre_Liner')
    q, n = O.on_rear(0, .392); zz = np.cross(n, V([0, 1.0, 0])); zz = zz if zz[2] > 0 else -zz; book.add('Sabre_Plate', plate([(-.155, -.052), (.155, -.052), (.155, .052), (-.155, .052)], .003, .001, q + n * .007, V([0, -1.0, 0]), zz, True), 'Sabre_Plate', 'Sabre_Bumper_Rear')
    for sg in (1, -1): book.add('Sabre_Reflector_' + 'LR'[sg < 0], (lambda a: a if sg > 0 else a.mirrored())(O.pod(R, [(.70, .505), (.80, .505), (.80, .491), (.708, .491)], -.0012, .006)), 'Sabre_Reflector', 'Sabre_Bumper_Rear')
    # door handles: a slim blade lying in the crease; the fuel flap's seam on the right
    for sg, f in (('L', lambda a: a), ('R', lambda a: a.mirrored())):
        z = B.waist(np.array([-.36]))[0] + .030; a, na = O.on_side(-.44, z); b, _ = O.on_side(-.28, z); h = tube([a + na * .0005, a * .75 + b * .25 + na * .0045, a * .25 + b * .75 + na * .0045, b + na * .0005], [.0030, .0060, .0060, .0030], 10); book.add('Sabre_Handle_F' + sg, f(outward(h)), 'Sabre_Paint', 'Sabre_Door_Front_' + sg)
    t = np.linspace(0, 2 * np.pi, 60, endpoint=False); pts = [O.on_side(-1.06 + .072 * np.cos(a), .800 + .060 * np.sin(a)) for a in t]; book.add('Sabre_FuelFlap', tube([(q - n_ * .0008) * [1, -1, 1] for q, n_ in pts], .0017, 6, True), 'Sabre_Void')
    # small slim fin for the radio on the roof
    ws = O.on_top(.95, 0)


def outside(book, cell=.026):
    m = kit.Cut(cell); T = [time.time()]
    for f in (panels, glass, spine, lamps, trims): f(book, m); T.append(time.time())
    print('seconds:', np.diff(T).round(1)); kit.wells(book, .13)
    kit.mirrors(book, (.500, .965, .940), (.565, .845, .852), (.106, .058), .105, .013)
    a, _ = O.on_top(.95, 0); b, _ = O.on_top(.55, 0); slope = np.degrees(np.arctan2(b[2] - a[2], a[0] - b[0])); c = kit.np.linspace(1.3, .7, 300); f = [x for x in c if B.windscreen(V([O.on_top(x, 0)[0]]))[0] < 0][0]; ft = O.on_top(f, 0)[0]; print('windscreen: foot', ft.round(3), 'slope', slope.round(1))
    kit.wipers(book, (ft[0], ft[2]), slope, (('L', (.455, .030), (.430, .122), (-.190, .022)), ('R', (-.050, -.046), (-.100, .014), (-.450, .124))))
    blades = dict(n=10, dish=.030, arms=[([(0, .045), (2.5, .12), (7.5, .185), (14.5, .262)], .0150, .0105, 0, .028), ([(9.0, .200), (4.5, .232), (1.5, .262)], .0062, .0085, .004, .018)])
    kit.wheels(book, kit.wheel(B.R_F, .254, .245, blades, .190, True, .092), kit.wheel(B.R_R, .254, .305, blades, .178, False, .112), True); return m


def materials(book):
    import looks; looks.materials(book, 'TALWAR', 'V 10', '245/30 R20 90Y'); M = book.material
    M('Sabre_Paint', col=PAINT, rough=.26, metal=.45, coat=1.0, coat_rough=.02); looks.KIT.pop('Sabre_Jamb', None); M('Sabre_Jamb', col='#3a1a06', rough=.6, kit=True); M('Sabre_Rim', col='#5d6066', rough=.24, metal=.92); M('Sabre_Caliper', col='#d8a514', rough=.35, metal=.1, kit=True)
    return looks


if __name__ == '__main__':
    kit.main(sys.argv, 'talwar_v10.glb', materials, outside, lambda b: __import__('talwar_cabin').build(b))
