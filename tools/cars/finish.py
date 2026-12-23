"""What the game wants to know about a finished car besides its model, worked out from the car's own design and model: how it is shown (LOOK) and where its views stand,
in cars/<car>.js; its parts in a crash (cars/<car>_damage.js) and what is behind its skin; its ghost; its card in the garage, in cars/index.js.
   python3 finish.py falcata        (after coach.py has built the model; a minute)"""
import json, os, re, subprocess, sys
import numpy as np
import coach, kit
from kit import V
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); n = sys.argv[1]; b = coach.load(n); kit.use(b); O, D = kit.O, b.D; import cabin
idx = open(f'{ROOT}/cars/index.js').read(); line = re.search(rf"  \{{ id: '{n}', file: '(\w+)\.js', title: '([^']+)', line: '([^']+)'", idx); f, title, about = line[1], line[2], line[3]; glb = f'{ROOT}/{f}.glb'; f3 = lambda a: [round(float(q), 3) + 0.0 for q in a]; js = lambda a: json.dumps(f3(a)); g = lambda p: (p[0], p[2], -p[1])

# ---- the model as it was written: boxes of parts and finishes, z to the right
raw = open(glb, 'rb').read(); ln = int.from_bytes(raw[12:16], 'little'); J = json.loads(raw[20:20 + ln]); ND, MB = {}, {}
def walk(i, at):
    q = J['nodes'][i]; at = at + V(q.get('translation', [0, 0, 0]))
    if 'mesh' in q:
        for p in J['meshes'][q['mesh']]['primitives']: a = J['accessors'][p['attributes']['POSITION']]; bx = (V(a['min']) + at, V(a['max']) + at); ND.setdefault(q['name'], []).append(bx); MB.setdefault(J['materials'][p['material']]['name'], []).append((q['name'], *bx))
    for c in q.get('children', []): walk(c, at)
for r in J['scenes'][0]['nodes']: walk(r, V([0., 0, 0]))
mid = lambda B: (V([q[-2] for q in B]).min(0) + V([q[-1] for q in B]).max(0)) / 2; right = lambda m, k=lambda q: True: mid([q for q in MB[m] if (q[1][2] + q[2][2]) / 2 > .05 and k(q)])
low = min(q[0][0] for B in ND.values() for q in B); far = max(q[1][0] for k, B in ND.items() if k.startswith('Sabre_') for q in B)
C = cabin.coach_numbers(D); P = C.P; AX = b.AX; spec = open(f'{ROOT}/cars/{f}.js').read(); size = [float(q) for q in re.search(r'bodyHalf: \{ length: ([\d.]+), width: ([\d.]+), centre: (-?[\d.]+)', spec).groups()]; H, Wd = size[0], size[1]; tall = float(re.search(r'\n  height: ([\d.]+)', spec)[1])

# ---- the windscreen: its foot and top on the middle line, how it leans, how wide
xs = np.linspace(D['screen'][0] + .28, D['screen'][0] - 1.2, 600); p, _ = O.hits(np.c_[xs, 0 * xs, 0 * xs + 2.0], (0, 0, -1.0), 1.6, 160); on = b.windscreen(p) < 0; a_, z_ = p[on][0], p[on][-1]; long_ = float(np.linalg.norm(a_ - z_)); sl = float(np.degrees(np.arctan2(z_[2] - a_[2], a_[0] - z_[0])))
def wide(x): y = np.linspace(.2, .9, 141); q, _ = O.hits(np.c_[0 * y + x, y, 0 * y + 2.0], (0, 0, -1.0), 1.7, 160); k = ~np.isnan(q[:, 0]) & (b.windscreen(np.nan_to_num(q)) < 0); return float(y[k].max())
hb, ht = max(wide(a_[0] - .10), wide(a_[0] - .24)), wide(z_[0] + .06)
# how far each wiper may turn and stay on the glass: along the glass from the pivot, as test/cars.mjs measures it
up, along = V([np.sin(np.radians(sl)), 0, np.cos(np.radians(sl))]), V([-np.cos(np.radians(sl)), 0, np.sin(np.radians(sl))]); wipe = {}
def points(node):
    out = []
    for i, q in enumerate(J['nodes']):
        if q.get('name') == node:
            for pr in J['meshes'][q['mesh']]['primitives']: a = J['accessors'][pr['attributes']['POSITION']]; v = J['bufferViews'][a['bufferView']]; o = 28 + ln + v.get('byteOffset', 0) + a.get('byteOffset', 0); out.append(np.ndarray((a['count'], 3), '<f4', raw, o, (v.get('byteStride') or 12, 4)).astype(float))
            return np.concatenate(out), V(q.get('translation', [0, 0, 0]))
for k, most in (('L', 98), ('R', 84)):
    q, o = points('Sabre_Wiper_' + k); a, w = q[:, 2], q[:, 0] * along[0] + q[:, 1] * along[2]; r = np.hypot(a, w); i = r.argmax(); reach, a0 = r[i] - .03, np.arctan2(w[i], a[i]); o3 = V([o[0], -o[2], o[1]]); best = 0
    for deg in range(most, 40, -2):
        t = a0 + np.radians(np.linspace(0, deg, 49)); s = o3 + np.outer(np.sin(t) * reach, along) + np.c_[0 * t, -np.cos(t) * reach, 0 * t] + up * .25; h, _ = O.hits(s, -up, .6, 120)
        if not np.isnan(h).any() and (b.windscreen(h) < -.004).all(): best = deg; break
    wipe[k] = best
if min(wipe.values()) < 60:
    q, o = points('Sabre_Wiper_L'); a, w = q[:, 2], q[:, 0] * along[0] + q[:, 1] * along[2]; r = np.hypot(a, w); i = r.argmax(); reach, a0 = r[i] - .03, np.arctan2(w[i], a[i]); o3 = V([o[0], -o[2], o[1]]); t = a0 + np.radians(np.linspace(0, 98, 15)); s = o3 + np.outer(np.sin(t) * reach, along) + np.c_[0 * t, -np.cos(t) * reach, 0 * t] + up * .25; h, _ = O.hits(s, -up, .6, 120); print('a0', np.degrees(a0), b.windscreen(h).round(3), h.round(2).tolist())
    print('SHORT WIPERS', wipe, 'half', hb, ht, 'reach', reach, 'pivot', o3)

wx = P(kit.V([.205, .37, .838])); cb = D['cabin']; ax_w = C.P(V([.205, .37, .838]) + V([-np.cos(np.radians(24)), 0, np.sin(np.radians(24))])) - wx; c_ax = V([-.930, 0, .368]); c_ax /= np.linalg.norm(c_ax); ax_d = C.P(V([.47, .37, .868]) + c_ax) - C.P(V([.47, .37, .868]))
head, turn_, dome = right('Sabre_HeadBeam'), right('Sabre_Indicator_R', lambda q: q[0].startswith('Sabre_Indicator_F')), mid(MB['Sabre_DomeLight']); stop = right('Sabre_BrakeLight', lambda q: q[0].startswith('Sabre_Stop_')) if any(q[0].startswith('Sabre_Stop_') for q in MB['Sabre_BrakeLight']) else right('Sabre_TailLight'); px, pz = round(2 * H + .34, 2), round(2 * Wd + .43, 2)
xb = far - .32; zb = float(O.on_top(xb, 0)[0][2]) + .042; eye = g(V(C.eye) + [.010, 0, .025]);          # (the driver's eyes are 4 cm over the pose's own point: test/cars.mjs)
bf = D.get('views', {})
views = f"  // where the views stand (cameras.js): the driver's eye; the bumper view a hand over the nose; the last from the tail (tools/cars/finish.py)\n  views: {{ cockpit: {{ eye: {js(eye)}, pitch: {bf.get('pitch', 2)} }}, bumper: {{ eye: {js(bf.get('bumper', (xb, max(zb, .60), 0)))} }}, tail: {{ eye: {js(bf.get('tail', (low + .23, tall + .095, 0)))} }}{', hood: { pitch: %g }' % bf['hood'] if 'hood' in bf else ''} }},\n\n"
look = f"""
// How the car is shown (its design: tools/cars/designs/{n}.py; tools/cars/coach.py builds the model, tools/cars/finish.py measures it and writes from here to the end):
// metres in the model's frame, x forward, y up, z to the right, 0 between the axles on the ground.
export {{ DAMAGE }} from './{n}_damage.js';
export const LOOK = {{
  model: './{f}.glb',
  ghost: './cars/{n}_ghost.bin',
  driver: './driver/',
  seat: {{ tilt: {C.tilt}, at: {js(C.at)} }},  // the one driver of every car, laid into this one (carlive.js seated)
  wheel: {{ x: {AX:.3f}, z: {b.TRACK_F / 2:.3f}, r: {b.R_F:.3f} }},
  patch: {{ x: {px}, z: {pz}, inner: {js((px / 2 - .65, pz / 2 - .515))} }},
  rear: {js((AX + .14, -low + .02))},
  screen: {{ length: {long_:.3f}, slope: {sl:.1f}, base: {js(g(a_))}, top: {js(g(z_))}, halfBase: {hb:.2f}, halfTop: {ht:.2f} }},
  cabin: {{ {'paddles: true, ' if C.paddles else ''}wheelAxis: {json.dumps([round(float(q), 5) + 0.0 for q in g(ax_w)])}, dialAxis: {json.dumps([round(float(q), 5) + 0.0 for q in g(ax_d)])}, dials: {{ rpm: {int(C.scale['rpm'][0] * 1000)}, speed: {C.scale['speed'][0]}, from: 225, sweep: 270 }}, small: {{ from: 300, sweep: -150 }},
    wipers: {{ L: {wipe['L']}, R: {wipe['R']} }}, window: {{ drop: {cb.get('drop', .30)} }}, tank: {D['tank']} }},
  back: {{ eye: {js((low + .03, D['plate'] + .20))}, half: {Wd + .03:.2f} }},
  badge: {json.dumps(list(D['badge']))},
  lamps: {{ head: {{ at: {js(head)} }}, rear: {{ at: {js(stop)}, behind: {low - .01:.3f} }}, front: {{ at: {js(turn_)}, wide: {Wd - .01:.2f}, ahead: {far + .02:.3f} }}, dome: {{ at: {js(dome)}, box: {js((D['screen'][0] - .27, C.floor + .01, tall + .015, C.wall_x - .01, Wd + .04))} }} }},
}};
"""
s = re.sub(r"  // where the views stand.*?\n\n", '', spec, flags=re.S); s = re.split(r"\n// How the car is shown", s)[0].rstrip() + '\n'; k = s.index('  // What the real one did'); s = s[:k] + views + s[k:] + look; open(f'{ROOT}/cars/{f}.js', 'w').write(s)

# ---- the parts of a crash
sd = lambda x, z: float(O.on_side(x, z)[0][1]); tp = lambda x, y=0: O.on_top(x, y)[0]; hd = D['hoodline']; he = D['hood_end'][0]; hf = hd['front'][0]; F_, R_ = O.Round(), O.Round(True); door = D['door']; xf_, xr_ = max(q[0] for q in door), min(q[0] for q in door if q[1] < .7); front_eng = D['layout'] == 'front'
def pt(p, z=None): return js((p[0], p[2], 0 if z is None else z))
a, c = tp(he - .08), tp(hf - .06); l = D['lid']; x0, x1 = l['from'] - .02, b.tx + .14; l0 = tp(min(x0, -.3)); l1 = tp(x1); cn = F_(.40, .46); rn = R_(.40, .70); xb_, zb_ = AX + .35, .48; yb_ = sd(xb_, zb_) * .97; xr2, zr2 = -AX - .41, .60; yr2 = sd(xr2, zr2) * .97; dy = sd(xf_ - .02, .55); mf = V(D['mirror']['foot'], float); sy = sd(-(AX - .36), .30) * .97
stiff = 'front: [80, 1150], rear: [84, 900], side: [34, 520], roof: [66, 1650]' if not front_eng else 'front: [76, 1100], rear: [70, 700], side: [30, 460], roof: [62, 1550]'
if D.get('stiff'): stiff = D['stiff']
fr, rr = r'/^Sabre_(Bumper_Front|BarFront|LowerFront|Mouth|FogLamps)/', r'/^Sabre_(Bumper_Rear|BarRear|LowerRear)/'
hang = lambda at, ax, sw: f"hang: {{ at: {js(at)}, axis: {json.dumps(ax)}, swing: {sw} }}"
dmg = f"""// The {title.split()[0]}'s list for crash damage: its parts, where they are held and how much they take (the words: DAMAGE_NOTES.md). Written by tools/cars/finish.py from the car's own design.
// Metres, the model's frame: x forward, y up, z to the right, 0 on the ground between the axles.
export const DAMAGE = {{
  inner: './cars/{n}_inner.glb',
  keep: /^(Cabin_(?!RoofLining|DoorCards|RoofConsole|Visor|Floor|Frit_Back|Frames)|Screen_|Meter_|Needle|Button|Gear_|Steer_|Horn|Handbrake|Pedal|Stalk|Lamp_|Sabre_Wiper|Sabre_Frit_Windscreen|Driver|Seat_)/,
  stiff: {{ {stiff} }},
  paint: /Sabre_(Paint|Stripe)/, lens: /Lens/, light: /Beam|DRL|Indicator|BrakeLight|TailLight|ReverseLight/,
  parts: {{
    bonnet: {{ nodes: /^Sabre_Hood/, back: 'metal', loose: 0.13, off: 1.0, tent: {{ from: {pt(a)}, to: {pt(c)}, at: 0.5, most: 0.20 }}, hinge: {{ at: {pt(a)}, axis: [0, 0, 1], open: [0.03, 0.16], rest: 0.08 }} }},
    boot: {{ nodes: /^Sabre_(Trunk_Lid|Spine|Louvre|Spoiler{'|LidScoop' if any(q.get('on') == 'Sabre_Trunk_Lid' for q in D.get('scoops', ())) else ''})/, back: 'metal', loose: 0.15, off: 0.95, tent: {{ from: {pt(l0)}, to: {pt(l1)}, at: 0.55, most: 0.10 }}, hinge: {{ at: {pt(l0)}, axis: [0, 0, -1], open: [0.02, 0.40], rest: 0.14 }} }},
"""
for t, sg, ex in (('L', -1, ''), ('R', 1, '')): bx = '[-9, -0.42]' if sg < 0 else '[0.42, 9]'; dmg += f"    bumperF{t}: {{ nodes: {fr}, box: {{ z: {bx} }}, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.34, {hang((xb_, zb_, yb_ * sg), [-.35 * sg, 0, .94], .30)} }},\n"
dmg += f"    bumperFC: {{ nodes: {fr}, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.22, off: 0.42, {hang((cn[0], .46, .40), [.94, 0, .35], .24)} }},\n"
for t, sg in (('L', -1), ('R', 1)): bx = '[-9, -0.42]' if sg < 0 else '[0.42, 9]'; dmg += f"    bumperR{t}: {{ nodes: {rr}, box: {{ z: {bx} }}, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.36, {hang((xr2, zr2, yr2 * sg), [-.35 * sg, 0, -.94], .30)} }},\n"
dmg += f"    bumperRC: {{ nodes: /^Sabre_(Bumper_Rear|BarRear|LowerRear|Rear|PipeHole|Diffuser|Plate|Exhaust|Reflector)/, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.24, off: 0.44, {hang((rn[0], .70, -.40), [.94, 0, -.35], .26)} }},\n"
for t, sg in (('L', -1), ('R', 1)): zx = '[-9, 0]' if sg < 0 else '[0, 9]'; dmg += f"    doorF{t}: {{ nodes: /^Sabre_(Door_Front_{t}|Handle_F{t})/, with: /^(Cabin_DoorCards|Door_F{t})/, box: {{ x: [{xr_ - .015:.2f}, 9], z: {zx} }}, back: 'metal', loose: 0.18, off: 0.64, hinge: {{ at: {js((xf_ - .02, .55, dy * sg))}, axis: [0, {sg}, 0], open: [0.03, 0.50], rest: 0.10 }} }},\n"
for t, sg in (('L', -1), ('R', 1)): dmg += f"    mirror{t}: {{ nodes: /^Sabre_(Mirror|MirrorGlass|Repeater)_{t}/, stiff: 0.8, back: 'plastic', under: 'plastic', breaks: 0.02, loose: 0.05, off: 0.10, {hang((mf[0], mf[2], mf[1] * sg), [-sg, 0, 0], 1.2)} }},\n"
for t in 'LR': dmg += f"    head{t}: {{ stays: true, nodes: /^Sabre_(Headlamp|HeadBeam|DRL)_{t}|^Sabre_Indicator_F{t}/, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.40, lamp: 'head{t}' }},\n"
dmg += "    // the lenses are one piece from side to side: each half breaks by itself\n"
for t in 'LR': dmg += f"    tail{t}: {{ stays: true, nodes: /^Sabre_(Tail|Stop|Reverse)_{t}|^Sabre_Indicator_R{t}|^Sabre_Taillamp/, {'box: { z: [-9, 0] }, ' if t == 'L' else ''}stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.45, lamp: 'tail{t}' }},\n"
have = lambda q: any(k.startswith('Sabre_Glass_' + q) for k in ND)
dmg += "    screen: { nodes: /^Sabre_Glass_Windscreen/, glass: 'laminated', breaks: 0.05 },\n    paneFL: { nodes: /^Sabre_Glass_Front_L/, glass: 'tempered', breaks: 0.045 }, paneFR: { nodes: /^Sabre_Glass_Front_R/, glass: 'tempered', breaks: 0.045 },\n    " + ("paneRL: { nodes: /^Sabre_Glass_Quarter_L/, glass: 'tempered', breaks: 0.05 }, paneRR: { nodes: /^Sabre_Glass_Quarter_R/, glass: 'tempered', breaks: 0.05 }, " if have('Quarter') else '') + ("paneB: { nodes: /^Sabre_Glass_Back/, glass: 'tempered', breaks: 0.05 }," if have('Back') else '') + '\n'
for t, sg in (('L', -1), ('R', 1)): dmg += f"    sill{t}: {{ nodes: /^Sabre_Sills/, {'box: { z: [-9, 0] }, ' if sg < 0 else ''}crisp: 0.5, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.20, {hang((-(AX - .36), .20, sy * sg), [0, 0, 1], .08)} }},\n"
open(f'{ROOT}/cars/{n}_damage.js', 'w').write(dmg + '  },\n};\n')

# ---- what is behind its skin
E = D['engine']; bel = float(b.belt(V([.3]))[0]) - .02; pipe = (max(abs(D['pipes'][0][0]), .05), D['pipes'][0][1]); hz0 = tp(hf - .06)[2]; inner = dict(model=f'../../{f}.glb', nose=round(b.nx - .02, 3), tail=round(b.tx + .02, 3), half=round(Wd - .025, 3), axle=(AX, -AX), wheel=b.R_F, hood=((hf - .03, round(float(tp(hf - .03)[2]), 3)), (he, round(float(tp(he)[2]), 3))), firewall=round(min(he - .16, C.toe[1] + .06), 3), belt=round(bel, 3), sill=.22, beam=D.get('beam', .40), rbeam=D.get('rbeam', .52), cooler=False,
    boot=(min(-AX + .06, C.wall_x - .1), b.tx + .11, .42), seatback=round(C.wall_x - .02, 3), bonnet=('Sabre_Hood', 'bonnet'), lid=('Sabre_Trunk_Lid', 'boot'), doors={'doorFL': 'Sabre_Door_Front_L', 'doorFR': 'Sabre_Door_Front_R'}, pillar=None, rear_drive=True, pipe=pipe, **E)
cj = f'{ROOT}/tools/car_inner/cars.json'; A = json.load(open(cj)) if os.path.exists(cj) else {}; A[n] = json.loads(json.dumps(inner, default=float)); open(cj, 'w').write('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in A.items()) + '\n}\n')
run = lambda *a, cwd=ROOT: subprocess.run(a, cwd=cwd, capture_output=True, text=True); r = [run('python3', 'build.py', n, f'../../cars/{n}_inner.glb', cwd=f'{ROOT}/tools/car_inner'), run('node', 'tools/ghost/make_ghost.mjs', f'{f}.glb', f'cars/{n}_ghost.bin', '4400', '300'), run('python3', '-I', 'tools/ui/side_shape.py', f'{f}.glb')]
for q in r:
    if q.returncode: print(q.stderr[-900:])
idx = open(f'{ROOT}/cars/index.js').read(); card = r[2].stdout.strip(); idx = re.sub(rf"  \{{ id: '{n}', file: .*?\}},\n(?=  \{{ id|\];)", lambda _: f"  {{ id: '{n}', file: '{f}.js', title: '{title}', line: '{about}',\n    side: {card} }},\n", idx, flags=re.S); open(f'{ROOT}/cars/index.js', 'w').write(idx); print(n, 'finished; wipers', wipe, 'screen', round(sl, 1), round(long_, 2), 'half', round(hb, 2), round(ht, 2), 'nose', round(far, 3), 'tail', round(low, 3), 'card', len(card))
