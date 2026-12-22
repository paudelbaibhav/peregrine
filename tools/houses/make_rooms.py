# The rooms behind the city's windows and shop fronts (Dec 22, 2026), made in Blender (pip install bpy==5.3.1, pillow, numpy).
#
#   python -I tools/houses/make_rooms.py OUT [--only shop_kirana,...] [--samples 160] [--size 1024]
#
# 16 rooms (8 shops, 7 home rooms, a shrine), each modelled in full (shelves of goods, beds, beams, lamps), lit by the daylight that
# comes in through its opening and by its own lamp, and photographed once from the street through the opening. For each room:
#   OUT/<name>_col.png    what comes back out of the room, as a share of what a white wall beside the opening sends back (linear, 16 bit)
#   OUT/<name>_geo.png    r: how deep the room is at that spot (0 the opening, 1 the back wall), g b: the surface's normal (x, z)
# The game (housemat.js, "openings") looks into these pictures by depth, so a bed or a shelf moves against the wall behind
# it as you drive past. pack_rooms.py puts them in one texture layer (houses/tex/rooms_*.webp).
# Room axes: x to the right as seen from the street, y into the room, z up; the opening is the plane y = 0.
# Everything on the shelves and walls is made up here (labels, posters, calendars): no real brand, no real person.
import bpy, sys, os, math, random, json
from mathutils import Matrix, Vector
import numpy as np
from PIL import Image, ImageDraw

A = sys.argv[1:]; OUT = os.path.abspath(A[0]); os.makedirs(OUT, exist_ok=True)
opt = lambda k, d: A[A.index(k) + 1] if k in A else d
ONLY = opt('--only', ''); SAMPLES = int(opt('--samples', 160)); SIZE = int(opt('--size', 1024))
R = random.Random(5)

# size (m) of the room behind the opening and where its picture is taken from (m in front of the opening, m above its floor).
# Must match ROOMS in windows.js.
SHOP = dict(w=2.6, h=2.2, d=2.4, cam=2.5, eye=1.25, kind='shop')
HOME = dict(w=3.0, h=2.3, d=3.0, cam=2.5, eye=0.7, kind='home')


# ------------------------------------------------------------------ printed things: labels, posters, cloth
def label_sheet(path, n=8, s=128):
    im = Image.new('RGB', (n * s, n * s)); d = ImageDraw.Draw(im)
    pal = [(196, 26, 32), (238, 178, 24), (24, 92, 168), (30, 128, 62), (236, 232, 220), (222, 96, 24), (120, 32, 110), (240, 214, 60), (20, 140, 150), (210, 40, 100), (70, 40, 25), (250, 250, 245)]
    for i in range(n):
        for j in range(n):
            x, y = i * s, j * s; a, b, c = R.sample(pal, 3)
            d.rectangle([x, y, x + s, y + s], fill=a)
            k = R.randrange(5)
            if k == 0: d.ellipse([x + 24, y + 30, x + 104, y + 98], fill=b); d.rectangle([x + 30, y + 58, x + 98, y + 72], fill=c)
            elif k == 1: d.rectangle([x, y + 36, x + s, y + 84], fill=b); d.rectangle([x + 16, y + 50, x + 112, y + 66], fill=c)
            elif k == 2: d.polygon([(x, y), (x + s, y), (x, y + s)], fill=b); d.ellipse([x + 60, y + 60, x + 116, y + 112], fill=c)
            elif k == 3:
                for q in range(0, s, 22): d.rectangle([x, y + q, x + s, y + q + 9], fill=b)
                d.rectangle([x + 22, y + 34, x + 106, y + 90], fill=c)
            else: d.rectangle([x + 10, y + 10, x + 118, y + 60], fill=b); d.ellipse([x + 40, y + 66, x + 88, y + 114], fill=c)
            for q in range(3): d.rectangle([x + 30, y + 100 + q * 7, x + 30 + R.randrange(30, 72), y + 103 + q * 7], fill=c if q else (20, 20, 20))
    im.save(path)


def poster_sheet(path, s=256):
    im = Image.new('RGB', (4 * s, s)); d = ImageDraw.Draw(im)
    for k in range(4):
        x = k * s
        if k == 0:      # a wall calendar: a mountain and the month's days
            for y in range(130): d.line([(x, y), (x + s, y)], fill=(90 + y // 2, 150 + y // 3, 220))
            d.polygon([(x, 130), (x + 60, 50), (x + 100, 90), (x + 160, 25), (x + 256, 130)], fill=(240, 244, 250)); d.rectangle([x, 128, x + s, s], fill=(248, 246, 240))
            for r in range(5):
                for c in range(7): d.rectangle([x + 14 + c * 33, 146 + r * 21, x + 34 + c * 33, 156 + r * 21], fill=(190, 40, 40) if c == 6 else (60, 60, 70))
        elif k == 1:    # flowers
            d.rectangle([x, 0, x + s, s], fill=(36, 84, 60))
            for _ in range(60):
                cx, cy, r = x + R.randrange(20, 236), R.randrange(20, 236), R.randrange(8, 22); d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=R.choice([(236, 90, 130), (250, 190, 60), (240, 240, 240), (220, 60, 50)]))
        elif k == 2:    # a mandala
            d.rectangle([x, 0, x + s, s], fill=(150, 30, 26))
            for r, f in ((112, (220, 170, 60)), (96, (24, 70, 120)), (78, (210, 90, 40)), (58, (30, 110, 70)), (36, (236, 214, 150)), (16, (150, 20, 20))): d.ellipse([x + 128 - r, 128 - r, x + 128 + r, 128 + r], fill=f)
            for a in range(16): d.line([(x + 128, 128), (x + 128 + 110 * math.cos(a * math.pi / 8), 128 + 110 * math.sin(a * math.pi / 8))], fill=(230, 190, 90), width=3)
        else:           # a football side: stripes and a ball
            for q in range(8): d.rectangle([x + q * 32, 0, x + q * 32 + 32, s], fill=(30, 80, 170) if q % 2 else (190, 30, 60))
            d.ellipse([x + 78, 78, x + 178, 178], fill=(245, 245, 245)); d.regular_polygon((x + 128, 128, 22), 5, fill=(20, 20, 20))
    im.save(path)


# ------------------------------------------------------------------ the builder: faces gathered per material
class Scene:
    def __init__(self): self.f = {}; self.M = Matrix.Identity(4)
    def face(self, mat, pts, uv=None, smooth=False):
        v, F, U, S = self.f.setdefault(mat, ([], [], [], [])); b = len(v)
        P = [self.M @ Vector(p) for p in pts]; v += [tuple(p) for p in P]; F.append(tuple(range(b, b + len(P)))); S.append(smooth)
        U += uv if uv else [(p[0] + p[1], p[2] + p[1] * 0.3) for p in pts]
    def box(self, mat, x0, x1, y0, y1, z0, z1, cell=None, turn=0):
        old = self.M
        if turn: c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, 0)); self.M = old @ Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-c)
        q = None
        if cell is not None: u, v = (cell % 8) / 8, (cell // 8) / 8; e = 0.004; q = [(u + e, v + e), (u + 0.125 - e, v + e), (u + 0.125 - e, v + 0.125 - e), (u + e, v + 0.125 - e)]
        self.face(mat, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], q); self.face(mat, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], q)
        self.face(mat, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], q); self.face(mat, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], q)
        self.face(mat, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], q); self.face(mat, [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], q)
        self.M = old
    def lathe(self, mat, x, y, z, prof, seg=18, cell=None):
        for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
            for i in range(seg):
                a, b = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
                uv = None
                if cell is not None:
                    u, v = (cell % 8) / 8, (cell // 8) / 8; H = prof[-1][1] or 1; f = lambda k, h: (u + 0.125 * ((k * 2 / seg) % 1.0) * 0.98, v + 0.125 * min(0.98, h / H))
                    uv = [f(i, h0), f(i + 0.98, h0), f(i + 0.98, h1), f(i, h1)]
                self.face(mat, [(x + r0 * math.cos(a), y + r0 * math.sin(a), z + h0), (x + r0 * math.cos(b), y + r0 * math.sin(b), z + h0), (x + r1 * math.cos(b), y + r1 * math.sin(b), z + h1), (x + r1 * math.cos(a), y + r1 * math.sin(a), z + h1)], uv, True)
    def ball(self, mat, x, y, z, r, sz=1.0, seg=10):
        self.lathe(mat, x, y, z - r * sz, [(max(1e-4, r * math.sin(math.pi * k / 6)), r * sz * (1 - math.cos(math.pi * k / 6))) for k in range(7)], seg)
    def sheet(self, mat, u0, u1, z0, z1, y, amp=0.02, waves=6, n=48, flare=0.0):     # a hanging cloth, folded
        ph = R.random() * 6
        Y = lambda u, z: y + amp * (math.sin(u * waves * 6.283 + ph) + 0.5 * math.sin(u * waves * 2.7 * 6.283 + ph * 2)) * (0.45 + 0.55 * (z1 - z) / (z1 - z0))
        for i in range(n):
            a, b = i / n, (i + 1) / n
            for k in range(4):
                za, zb = z0 + (z1 - z0) * k / 4, z0 + (z1 - z0) * (k + 1) / 4
                X = lambda t: u0 + (u1 - u0) * t
                self.face(mat, [(X(a), Y(a, za), za), (X(b), Y(b, za), za), (X(b), Y(b, zb), zb), (X(a), Y(a, zb), zb)], [(X(a), za), (X(b), za), (X(b), zb), (X(a), zb)], True)
    def at(self, m): return _At(self, m)

class _At:
    def __init__(s, S, m): s.S, s.m = S, m
    def __enter__(s): s.o = s.S.M; s.S.M = s.o @ s.m
    def __exit__(s, *a): s.S.M = s.o

def on_wall(wall, W, D):     # a frame standing on a wall: x along it (left to right as you face it), -y out into the room, z up
    if wall == 'back': return Matrix.Translation((0, D, 0))
    if wall == 'left': return Matrix.Rotation(math.pi / 2, 4, 'Z')                                   # x -> into the room
    return Matrix.Translation((W, D, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')                      # right: x -> toward the street

# ------------------------------------------------------------------ materials
MATS = {}
def mat(name, col=(0.5, 0.5, 0.5), rough=0.7, metal=0.0, noise=0.25, scale=6.0, img=None, emit=None, aniso=(1, 1, 1), sub=0):
    MATS[name] = dict(col=col, rough=rough, metal=metal, noise=noise, scale=scale, img=img, emit=emit, aniso=aniso, sub=sub)

def realise(name):
    p = MATS[name]; m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    if p['emit']:
        b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*p['col'], 1); b.inputs['Emission Strength'].default_value = p['emit']; return m
    b.inputs['Roughness'].default_value = p['rough']; b.inputs['Metallic'].default_value = p['metal']
    if p['img']:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p['img'], check_existing=True); src = t.outputs['Color']
    else:
        c = nt.nodes.new('ShaderNodeRGB'); c.outputs[0].default_value = (*p['col'], 1); src = c.outputs[0]
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = p['aniso']; n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = p['scale']; n.inputs['Detail'].default_value = 5; n.inputs['Roughness'].default_value = 0.65
    nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], n.inputs['Vector'])
    rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs[1].default_value = 0.25; rr.inputs[2].default_value = 0.75; rr.inputs[3].default_value = 1 - p['noise'] * 1.6; rr.inputs[4].default_value = 1 + p['noise']
    nt.links.new(n.outputs[0], rr.inputs[0])
    mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; nt.links.new(src, mul.inputs[0]); nt.links.new(rr.outputs[0], mul.inputs['Scale']); nt.links.new(mul.outputs[0], b.inputs['Base Color'])
    return m

LAB, POS = os.path.join(OUT, '_labels.png'), os.path.join(OUT, '_posters.png')
label_sheet(LAB); poster_sheet(POS)
mat('label', img=LAB, rough=0.45, noise=0.06); mat('poster', img=POS, rough=0.5, noise=0.05)
mat('lime', (0.62, 0.58, 0.5), 0.9, noise=0.22, scale=2.2); mat('blue', (0.28, 0.46, 0.56), 0.85, noise=0.2, scale=2.0); mat('green', (0.36, 0.5, 0.36), 0.85, noise=0.2, scale=2.0)
mat('pinkw', (0.62, 0.38, 0.34), 0.85, noise=0.2, scale=2.0); mat('yellow', (0.66, 0.5, 0.24), 0.85, noise=0.2, scale=2.0); mat('mud', (0.36, 0.22, 0.13), 0.95, noise=0.3, scale=3.0)
mat('brick', (0.34, 0.13, 0.08), 0.9, noise=0.35, scale=9.0); mat('concrete', (0.4, 0.39, 0.37), 0.9, noise=0.25, scale=3.0)
mat('wood', (0.16, 0.085, 0.045), 0.6, noise=0.45, scale=5.0, aniso=(1, 1, 8)); mat('woodl', (0.42, 0.26, 0.13), 0.55, noise=0.3, scale=5.0, aniso=(1, 8, 8)); mat('ply', (0.5, 0.34, 0.2), 0.5, noise=0.18, scale=3.0, aniso=(1, 6, 1))
mat('floor', (0.28, 0.15, 0.09), 0.6, noise=0.3, scale=4.0); mat('cement', (0.3, 0.28, 0.26), 0.6, noise=0.25, scale=3.0); mat('lino', (0.45, 0.3, 0.2), 0.4, noise=0.15, scale=8.0)
mat('steel', (0.62, 0.62, 0.62), 0.28, 1.0, noise=0.08); mat('brass', (0.78, 0.5, 0.16), 0.3, 1.0, noise=0.2, scale=9.0); mat('copper', (0.7, 0.32, 0.18), 0.35, 1.0, noise=0.25, scale=9.0); mat('iron', (0.06, 0.06, 0.065), 0.6, 0.4, noise=0.2)
mat('clay', (0.52, 0.2, 0.1), 0.85, noise=0.22, scale=9.0); mat('clayd', (0.16, 0.1, 0.08), 0.75, noise=0.25, scale=9.0); mat('sack', (0.55, 0.43, 0.28), 0.95, noise=0.25, scale=20.0); mat('sackw', (0.7, 0.68, 0.62), 0.6, noise=0.15, scale=8.0)
mat('rice', (0.78, 0.74, 0.62), 0.9, noise=0.2, scale=60.0); mat('dal', (0.75, 0.36, 0.08), 0.9, noise=0.3, scale=60.0); mat('bean', (0.22, 0.09, 0.05), 0.7, noise=0.5, scale=60.0); mat('peas', (0.45, 0.45, 0.14), 0.8, noise=0.3, scale=60.0)
mat('orange', (0.85, 0.32, 0.03), 0.4, noise=0.15); mat('sweety', (0.88, 0.6, 0.14), 0.45, noise=0.15); mat('sweetw', (0.86, 0.82, 0.72), 0.5, noise=0.08); mat('sweetb', (0.3, 0.12, 0.05), 0.35, noise=0.1); mat('apple', (0.6, 0.06, 0.04), 0.35, noise=0.2); mat('leaf', (0.1, 0.26, 0.05), 0.6, noise=0.4); mat('maize', (0.85, 0.5, 0.08), 0.5, noise=0.3, scale=40.0); mat('chilli', (0.55, 0.03, 0.02), 0.4, noise=0.2)
mat('white', (0.78, 0.78, 0.76), 0.4, noise=0.06); mat('black', (0.02, 0.02, 0.022), 0.25, noise=0.05); mat('screen', (0.01, 0.012, 0.016), 0.08, noise=0.0); mat('cola', (0.05, 0.015, 0.01), 0.1, noise=0.0); mat('bott', (0.1, 0.3, 0.12), 0.12, noise=0.0); mat('paper', (0.78, 0.74, 0.64), 0.8, noise=0.08)
for n, c in dict(red=(0.46, 0.03, 0.035), maroon=(0.28, 0.02, 0.05), blue2=(0.04, 0.12, 0.42), teal=(0.02, 0.3, 0.32), gold=(0.75, 0.42, 0.05), pink=(0.55, 0.1, 0.22), purple=(0.2, 0.05, 0.3), cream=(0.75, 0.68, 0.52), dgreen=(0.03, 0.2, 0.08), grey=(0.25, 0.25, 0.27), saffron=(0.85, 0.3, 0.02), sky=(0.17, 0.34, 0.46)).items(): mat('c_' + n, c, 0.9, noise=0.16, scale=25.0)
CLOTH = ['c_red', 'c_maroon', 'c_blue2', 'c_teal', 'c_gold', 'c_pink', 'c_purple', 'c_cream', 'c_dgreen', 'c_saffron', 'c_sky']
mat('tube', (0.92, 0.97, 1.0), emit=14); mat('bulb', (1.0, 0.72, 0.4), emit=60); mat('flame', (1.0, 0.55, 0.16), emit=40)

# ------------------------------------------------------------------ parts of rooms
def shell(S, W, H, D, wall='lime', floor='cement', ceil='wood', beams=6, back=None, dado=None):
    S.face(back or wall, [(0, D, 0), (W, D, 0), (W, D, H), (0, D, H)]); S.face(wall, [(0, 0, 0), (0, D, 0), (0, D, H), (0, 0, H)]); S.face(wall, [(W, D, 0), (W, 0, 0), (W, 0, H), (W, D, H)])
    S.face(floor, [(0, 0, 0), (W, 0, 0), (W, D, 0), (0, D, 0)]); S.face(ceil, [(0, D, H), (W, D, H), (W, 0, H), (0, 0, H)])
    for k in range(beams):           # joists run from the street wall to the back (dhalin)
        x = W * (k + 0.5) / beams; S.box('wood', x - 0.045, x + 0.045, 0, D, H - 0.11, H)
    if dado:
        S.face(dado, [(0, D - .004, 0), (W, D - .004, 0), (W, D - .004, 0.9), (0, D - .004, 0.9)]); S.face(dado, [(.004, 0, 0), (.004, D, 0), (.004, D, 0.9), (.004, 0, 0.9)]); S.face(dado, [(W - .004, D, 0), (W - .004, 0, 0), (W - .004, 0, 0.9), (W - .004, D, 0.9)])

def tin(S, x, y, z, r, h): S.lathe('label', x, y, z, [(0.001, 0), (r, 0), (r, h), (0.001, h)], 12, cell=R.randrange(64))
def bottle(S, x, y, z, h=0.24, m='cola'):
    r = h * 0.15; S.lathe(m, x, y, z, [(0.001, 0), (r, 0), (r, h * 0.6), (r * 0.42, h * 0.82), (r * 0.42, h * 0.97)], 10); S.lathe('label', x, y, z + h * 0.2, [(r * 1.03, 0), (r * 1.03, h * 0.28)], 10, cell=R.randrange(64)); S.lathe('c_red' if m == 'cola' else 'white', x, y, z + h * 0.96, [(r * 0.5, 0), (r * 0.5, h * 0.05), (0.001, h * 0.05)], 8)

def goods(S, x0, x1, y, z, h, deep, kind='mix'):     # one shelf's worth, standing from x0 to x1, front edge at y
    x = x0 + 0.01
    while x < x1 - 0.04:
        k = kind if kind != 'mix' else R.choice(['box', 'box', 'tin', 'bottle', 'pack', 'box'])
        if R.random() < 0.06: x += R.uniform(0.04, 0.12); continue
        if k == 'box':
            w, hh, c, n = R.uniform(0.06, 0.16), R.uniform(0.4, 0.85) * h, R.randrange(64), R.randint(1, 3)
            for _ in range(n):
                if x + w > x1: break
                S.box('label', x, x + w - 0.004, y - deep * R.uniform(0.8, 0.95), y, z, z + hh, cell=c, turn=R.uniform(-0.05, 0.05)); x += w
        elif k == 'tin':
            r, hh, c = R.uniform(0.035, 0.06), R.uniform(0.35, 0.6) * h, R.randint(1, 3)
            for _ in range(c):
                if x + 2 * r > x1: break
                tin(S, x + r, y - deep + r + 0.02, z, r, hh); x += 2 * r + 0.008
        elif k == 'bottle':
            m, hh = R.choice(['cola', 'bott', 'c_saffron', 'white']), min(0.28, h * 0.92)
            for _ in range(R.randint(2, 5)):
                if x + 0.09 > x1: break
                bottle(S, x + 0.045, y - deep + 0.07, z, hh, m); x += 0.085
        elif k == 'pack':
            w, c = R.uniform(0.1, 0.18), R.randrange(64)
            for q in range(R.randint(2, 5)): S.box('label', x, x + w, y - deep * 0.9, y - 0.02, z + q * 0.045, z + q * 0.045 + 0.04, cell=c, turn=R.uniform(-0.06, 0.06))
            x += w + 0.01
        elif k == 'cloth':
            w = R.uniform(0.22, 0.32)
            for q in range(max(2, int(h * 0.85 / 0.05))): S.box(R.choice(CLOTH), x, x + w - 0.01, y - deep * 0.95, y, z + q * 0.05, z + q * 0.05 + 0.046, turn=R.uniform(-0.03, 0.03))
            x += w
        elif k == 'book':
            w, hh = R.uniform(0.02, 0.05), R.uniform(0.6, 0.88) * h
            S.box(R.choice(CLOTH + ['label', 'label', 'paper', 'paper']), x, x + w - 0.002, y - deep * 0.85, y - 0.02, z, z + hh, cell=R.randrange(64)); x += w
        elif k == 'pot':
            r = R.uniform(0.07, min(0.14, h * 0.45)); hh = min(h * 0.92, r * 1.8); S.lathe(R.choice(['clay', 'clay', 'clay', 'clayd']), x + r, y - deep * 0.55, z, [(0.001, 0), (r * 0.5, 0), (r * 0.95, hh * 0.3), (r, hh * 0.5), (r * 0.7, hh * 0.8), (r * 0.45, hh * 0.9), (r * 0.55, hh), (r * 0.42, hh * 0.98), (r * 0.4, hh * 0.85)], 16); x += 2 * r + 0.015
        elif k == 'curd':
            r = 0.095
            for q in range(max(1, int(h * 0.9 / 0.085))): S.lathe('clay', x + r, y - deep * 0.5, z + q * 0.085, [(0.001, 0), (r * 0.6, 0), (r, 0.075), (r * 0.93, 0.075), (r * 0.9, 0.06)], 14); S.lathe('sweetw', x + r, y - deep * 0.5, z + q * 0.085 + 0.062, [(r * 0.9, 0), (0.001, 0.002)], 14)
            x += 2 * r + 0.01
        elif k == 'brass':
            r = R.uniform(0.06, min(0.13, h * 0.42)); hh = min(h * 0.9, r * R.uniform(1.2, 2.2)); S.lathe(R.choice(['brass', 'brass', 'copper']), x + r, y - deep * 0.55, z, [(0.001, 0), (r * 0.55, 0), (r * 0.6, hh * 0.08), (r, hh * 0.4), (r * 0.8, hh * 0.7), (r * 0.4, hh * 0.82), (r * 0.6, hh), (r * 0.45, hh * 0.97)], 18); x += 2 * r + 0.015
        elif k == 'plate':
            r = min(0.15, h * 0.46); S.box('steel', x, x + 0.02, y - deep * 0.9, y - 0.02, z, z + 2 * r); x += 0.03

def shelves(S, wall, W, D, a0, a1, levels, deep=0.28, kinds='mix', m='woodl', posts=True):
    with S.at(on_wall(wall, W, D)):
        for i, z in enumerate(levels):
            S.box(m, a0, a1, -deep, -0.01, z - 0.025, z)
            if i < len(levels) - 1: goods(S, a0 + 0.03, a1 - 0.03, -0.02, z, levels[i + 1] - z - 0.04, deep - 0.03, kinds if isinstance(kinds, str) else kinds[i % len(kinds)])
        if posts:
            n = max(1, round((a1 - a0) / 0.9))
            for k in range(n + 1): x = a0 + (a1 - a0) * k / n; S.box(m, x - 0.015, x + 0.015, -deep, -0.01, levels[0] - 0.03, levels[-1])

def tubelight(S, W, D, H, y=None, wall=None):
    if wall:
        with S.at(on_wall(wall, W, D)): S.box('white', 0.5, 1.74, -0.05, 0, H - 0.34, H - 0.28); S.box('tube', 0.52, 1.72, -0.085, -0.055, H - 0.335, H - 0.3)
    else: y = D * 0.45 if y is None else y; S.box('white', W / 2 - 0.62, W / 2 + 0.62, y - 0.02, y + 0.02, H - 0.17, H - 0.115); S.box('tube', W / 2 - 0.6, W / 2 + 0.6, y - 0.015, y + 0.015, H - 0.205, H - 0.175)
def bulb(S, x, y, H, drop=0.35, m='bulb'): S.box('black', x - 0.004, x + 0.004, y - 0.004, y + 0.004, H - drop, H - 0.05); S.lathe('white', x, y, H - drop - 0.03, [(0.02, 0), (0.02, 0.05)], 8); S.ball(m, x, y, H - drop - 0.06, 0.032)
def sacks(S, x, y, n=3, fills=('rice', 'dal', 'bean', 'peas')):
    for k in range(n):
        r, h = 0.21, R.uniform(0.42, 0.55); X = x + k * 0.45; S.lathe(R.choice(['sack', 'sackw', 'sack']), X, y, 0, [(0.001, 0), (r * 0.9, 0), (r * 1.08, h * 0.35), (r, h * 0.8), (r * 0.95, h), (r * 1.1, h + 0.02), (r * 1.08, h - 0.05)], 16); f = fills[k % len(fills)]; S.lathe(f, X, y, h - 0.06, [(r * 1.0, 0), (r * 0.6, 0.05), (0.001, 0.09)], 16)
def strips(S, x0, x1, y, z, n):                          # strips of little sachets on a string across the front
    S.box('iron', x0, x1, y - 0.004, y + 0.004, z, z + 0.008)
    for k in range(n):
        x = x0 + (x1 - x0) * (k + 0.5) / n; c = R.randrange(64); L = R.randint(4, 8)
        for q in range(L): S.box('label', x - 0.045, x + 0.045, y - 0.006 + 0.004 * R.random(), y + 0.006, z - 0.02 - (q + 1) * 0.085, z - 0.02 - q * 0.085 - 0.004, cell=c, turn=R.uniform(-0.25, 0.25))
def garland(S, x0, x1, y, z, sag=0.18, n=26):
    for k in range(n): t = k / (n - 1); S.ball(R.choice(['c_saffron', 'c_saffron', 'c_gold']), x0 + (x1 - x0) * t, y, z - 4 * sag * t * (1 - t), 0.028, 0.8, 7)
def poster(S, wall, W, D, a, z, w, h, k):
    with S.at(on_wall(wall, W, D)): u = k / 4; S.face('poster', [(a, -0.012, z), (a + w, -0.012, z), (a + w, -0.012, z + h), (a, -0.012, z + h)], [(u, 0), (u + 0.25, 0), (u + 0.25, 1), (u, 1)])
def counter(S, x0, x1, y0, y1, h, m='ply'): S.box(m, x0, x1, y0, y1, 0, h - 0.03); S.box('woodl', x0 - 0.02, x1 + 0.02, y0 - 0.02, y1 + 0.02, h - 0.03, h)
def bed(S, x0, x1, y0, y1, c1='c_red', c2='c_cream'):
    S.box('woodl', x0, x1, y0, y1, 0.12, 0.34); S.box(c2, x0 + 0.02, x1 - 0.02, y0 + 0.02, y1 - 0.02, 0.34, 0.5); S.box(c1, x0 - 0.01, x1 + 0.01, y0 + 0.0, y1 - 0.55, 0.36, 0.53); S.box('woodl', x0, x1, y1 - 0.05, y1, 0.1, 0.95)
    for k in (0.28, 0.72): S.ball('white', x0 + (x1 - x0) * k, y1 - 0.28, 0.56, 0.2, 0.4, 14)
def stool(S, x, y, m='c_red'): S.lathe(m, x, y, 0, [(0.17, 0), (0.12, 0.4), (0.15, 0.42), (0.001, 0.43)], 12)
def table(S, x0, x1, y0, y1, h=0.72, m='ply'):
    S.box(m, x0, x1, y0, y1, h - 0.03, h)
    for x in (x0 + 0.04, x1 - 0.04):
        for y in (y0 + 0.04, y1 - 0.04): S.box('woodl', x - 0.02, x + 0.02, y - 0.02, y + 0.02, 0, h - 0.03)
def heap(S, m, x, y, z, w, d, n, r=0.035, layers=3):
    for l in range(layers):
        for _ in range(int(n / (l + 1))): S.ball(m, x + R.uniform(-1, 1) * w * (1 - l * 0.25), y + R.uniform(-1, 1) * d * (1 - l * 0.25), z + r + l * r * 1.4, r, 0.95, 8)
def tray(S, m, x, y, z, w=0.17, d=0.13, r=0.03): S.box('steel', x - w, x + w, y - d, y + d, z, z + 0.015); heap(S, m, x, y, z + 0.01, w * 0.82, d * 0.8, 20, r, 3)
def thermos(S, x, y, z, m='c_red'): S.lathe(m, x, y, z, [(0.001, 0), (0.055, 0), (0.055, 0.2), (0.035, 0.25), (0.035, 0.3), (0.001, 0.3)], 12)

# ------------------------------------------------------------------ the sixteen rooms (order = the texture's cells, windows.js ROOMS)
ROOMS = {}
def room(f): ROOMS[f.__name__] = f; return f

@room
def shop_kirana(S, W, H, D):                                  # the grocer: everything up to the ceiling
    shell(S, W, H, D, 'green', 'cement', 'wood', 6)
    shelves(S, 'back', W, D, 0.05, W - 0.05, [0.75, 1.02, 1.29, 1.56, 1.83, 2.06], 0.3)
    shelves(S, 'left', W, D, 0.45, D - 0.34, [0.6, 0.88, 1.16, 1.44, 1.72, 2.0], 0.26); shelves(S, 'right', W, D, 0.36, D - 0.45, [0.6, 0.88, 1.16, 1.44, 1.72, 2.0], 0.26)
    counter(S, 0.75, W - 0.45, 0.55, 0.95, 0.82); goods(S, 0.8, 1.35, 0.93, 0.82, 0.22, 0.2, 'tin'); S.box('steel', 1.55, 1.85, 0.62, 0.85, 0.82, 0.86); S.lathe('steel', 1.7, 0.73, 0.94, [(0.001, 0), (0.1, 0), (0.14, 0.03)], 14); S.box('grey' if 'grey' in MATS else 'c_grey', 1.6, 1.8, 0.66, 0.8, 0.86, 0.94)
    sacks(S, 0.32, 0.28, 1); sacks(S, 0.95, 0.27, 3); strips(S, 0.1, W - 0.1, 0.16, H - 0.16, 15); tubelight(S, W, D, H, 1.05)

@room
def shop_sweets(S, W, H, D):                                  # sweets under glass, trays in rows
    shell(S, W, H, D, 'pinkw', 'lino', 'white', 0, dado='white')
    S.box('c_maroon', 0.15, W - 0.5, 0.3, 0.92, 0, 0.44); S.box('c_gold', 0.15, W - 0.5, 0.295, 0.3, 0.36, 0.4)            # (its glass front would only hide the sweets)
    for i, (y, z) in enumerate(((0.42, 0.46), (0.58, 0.64), (0.74, 0.82))):
        S.box('steel', 0.15, W - 0.5, y - 0.1, 0.92, z - 0.02, z)
        for k in range(5): tray(S, ['orange', 'sweety', 'sweetw', 'sweetb', 'sweety'][(k + i * 2) % 5], 0.36 + k * 0.39, y, z, 0.17, 0.075, 0.032)
    for x in (0.15, W - 0.5): S.box('steel', x - 0.012, x + 0.012, 0.3, 0.92, 0.44, 1.05)
    S.box('steel', 0.13, W - 0.48, 0.6, 0.94, 1.05, 1.07); tray(S, 'orange', 0.5, 0.76, 1.07, 0.22, 0.14, 0.045); tray(S, 'sweety', 1.05, 0.76, 1.07, 0.22, 0.14, 0.045); S.box('label', 1.5, 1.75, 0.65, 0.88, 1.07, 1.25, cell=9)
    shelves(S, 'back', W, D, 0.1, W - 0.1, [1.2, 1.5, 1.8], 0.24, ['box', 'bottle'], 'white'); poster(S, 'left', W, D, 1.0, 1.25, 0.45, 0.45, 1); poster(S, 'right', W, D, 0.7, 1.2, 0.5, 0.5, 0)
    garland(S, 0.1, W - 0.1, 0.1, H - 0.08, 0.16, 40); tubelight(S, W, D, H, 0.8); S.box('steel', 0.2, 1.0, D - 0.55, D - 0.1, 0, 0.85)

@room
def shop_tea(S, W, H, D):                                     # tea and snacks: a stove by the street, tables behind
    shell(S, W, H, D, 'blue', 'cement', 'wood', 6, dado='c_teal')
    counter(S, 0.1, 1.05, 0.25, 0.75, 0.8, 'brick'); S.lathe('steel', 0.38, 0.5, 0.82, [(0.001, 0), (0.12, 0), (0.15, 0.08), (0.12, 0.17), (0.05, 0.2), (0.001, 0.22)], 16); S.lathe('iron', 0.78, 0.5, 0.8, [(0.001, 0.02), (0.1, 0.02), (0.18, 0.1), (0.17, 0.1)], 16); heap(S, 'sweety', 0.78, 0.5, 0.86, 0.09, 0.08, 10, 0.035, 2)
    for k in range(8): S.lathe('white', 0.16 + 0.1 * (k % 4), 0.3 + 0.08 * (k // 4), 0.8, [(0.001, 0), (0.025, 0), (0.032, 0.07), (0.028, 0.07)], 10)
    for y in (1.15, 1.95): table(S, 1.35, 2.35, y - 0.25, y + 0.25); stool(S, 1.25, y, 'c_red'); stool(S, 2.42, y - 0.1, 'c_blue2'); S.box('label', 1.7, 1.8, y - 0.05, y + 0.05, 0.72, 0.86, cell=R.randrange(64)); S.lathe('white', 1.95, y, 0.72, [(0.001, 0), (0.025, 0), (0.032, 0.07)], 10)
    shelves(S, 'back', W, D, 0.1, 1.5, [1.15, 1.48, 1.8], 0.22, ['bottle', 'pack']); shelves(S, 'left', W, D, 1.0, D - 0.3, [1.1, 1.42, 1.74], 0.2, ['bottle', 'tin'])
    poster(S, 'right', W, D, 0.5, 1.1, 0.5, 0.6, 3); poster(S, 'right', W, D, 1.4, 1.15, 0.42, 0.42, 0); poster(S, 'back', W, D, 1.8, 1.1, 0.5, 0.6, 1); bulb(S, 1.5, 1.2, H, 0.4); strips(S, 0.1, 1.2, 0.12, H - 0.18, 6)

@room
def shop_newa(S, W, H, D):                                    # a Newar kitchen: low tables, straw mats, brass, dark beams
    shell(S, W, H, D, 'mud', 'floor', 'wood', 7, back='brick')
    for y in (0.95, 1.8):
        S.box('wood', 0.75, W - 0.35, y - 0.17, y + 0.17, 0.24, 0.3); S.box('wood', 0.8, 0.88, y - 0.14, y + 0.14, 0, 0.24); S.box('wood', W - 0.5, W - 0.42, y - 0.14, y + 0.14, 0, 0.24); S.box('sack', 0.6, W - 0.2, y + 0.24, y + 0.55, 0.0, 0.04); S.box('sack', 0.6, W - 0.2, y - 0.55, y - 0.24, 0.0, 0.04)
        for k in range(4): S.lathe('brass', 0.95 + k * 0.33, y, 0.3, [(0.001, 0.005), (0.09, 0.005), (0.11, 0.025)], 14); heap(S, R.choice(['rice', 'bean', 'dal']), 0.95 + k * 0.33, y, 0.31, 0.04, 0.04, 8, 0.02, 2)
    shelves(S, 'back', W, D, 0.15, W - 0.15, [1.05, 1.42, 1.78], 0.24, 'brass', 'wood'); shelves(S, 'left', W, D, 0.5, D - 0.3, [0.95, 1.3, 1.65], 0.2, ['brass', 'pot'], 'wood')
    for k in range(4): S.lathe('clayd', 0.3, 0.45 + k * 0.42, 0, [(0.001, 0), (0.1, 0), (0.18, 0.14), (0.17, 0.26), (0.08, 0.34), (0.1, 0.37)], 16)
    for k in range(5): x = W - 0.12; [S.ball('maize', x - 0.05 * R.random(), 0.5 + k * 0.3 + 0.05 * R.random(), H - 0.3 - q * 0.09, 0.035, 2.0, 7) for q in range(5)]
    poster(S, 'right', W, D, 0.9, 1.0, 0.45, 0.45, 2); bulb(S, 1.35, 1.35, H, 0.45); garland(S, 0.1, W - 0.1, 0.08, H - 0.14, 0.14, 36)

@room
def shop_pots(S, W, H, D):                                    # the potter's shop
    shell(S, W, H, D, 'brick', 'mud', 'wood', 6)
    shelves(S, 'back', W, D, 0.05, W - 0.05, [0.5, 0.88, 1.24, 1.58, 1.9], 0.34, 'pot', 'wood'); shelves(S, 'left', W, D, 0.3, D - 0.36, [0.45, 0.82, 1.18, 1.52, 1.84], 0.3, 'pot', 'wood'); shelves(S, 'right', W, D, 0.36, D - 0.3, [0.45, 0.82, 1.18, 1.52, 1.84], 0.3, 'pot', 'wood')
    for k in range(9):
        r = R.uniform(0.14, 0.23); S.lathe('clay', 0.5 + (k % 4) * 0.5 + R.uniform(-0.05, 0.05), 0.3 + (k // 4) * 0.45, 0, [(0.001, 0), (r * 0.5, 0), (r, r * 0.8), (r * 0.9, r * 1.3), (r * 0.45, r * 1.6), (r * 0.6, r * 1.75), (r * 0.42, r * 1.7)], 18)
    for k in range(6): S.lathe('clay', 1.95 + 0.0 * k, 0.75, k * 0.07, [(0.1, 0), (0.17, 0.08), (0.16, 0.08)], 16)
    bulb(S, 1.3, 1.1, H, 0.3)

@room
def shop_cloth(S, W, H, D):                                   # cloth: folded stacks to the ceiling, shawls on a line
    shell(S, W, H, D, 'lime', 'lino', 'white', 0)
    lv = [0.55, 0.92, 1.29, 1.66, 2.03]
    shelves(S, 'back', W, D, 0.04, W - 0.04, lv, 0.36, 'cloth', 'ply'); shelves(S, 'left', W, D, 0.5, D - 0.38, lv, 0.32, 'cloth', 'ply'); shelves(S, 'right', W, D, 0.38, D - 0.5, lv, 0.32, 'cloth', 'ply')
    S.box('c_cream', 0.4, W - 0.4, 0.5, 1.5, 0, 0.38)
    for k in range(5): S.box(R.choice(CLOTH), 0.55 + k * 0.32, 0.8 + k * 0.32, 0.75, 1.15, 0.38, 0.42 + 0.05 * R.randint(1, 4), turn=R.uniform(-0.2, 0.2))
    for k in range(6): S.sheet(CLOTH[(k * 5 + 1) % len(CLOTH)], 0.06 + k * 0.42, 0.42 + k * 0.42, H - 0.95 - 0.12 * (k % 3), H - 0.12, 0.2 + 0.04 * (k % 2), 0.02, 3, 24)
    tubelight(S, W, D, H, 1.0)

@room
def shop_paper(S, W, H, D):                                   # stationery and copies
    shell(S, W, H, D, 'lime', 'lino', 'white', 0, dado='sky' if 'sky' in MATS else 'c_sky')
    shelves(S, 'back', W, D, 0.05, W - 0.05, [0.7, 1.0, 1.3, 1.6, 1.9], 0.28, ['book', 'box', 'book', 'pack'], 'ply'); shelves(S, 'left', W, D, 0.4, D - 0.3, [0.7, 1.0, 1.3, 1.6, 1.9], 0.24, ['book', 'pack'], 'ply')
    S.box('white', W - 0.85, W - 0.2, 0.9, 1.45, 0, 0.75); S.box('c_grey', W - 0.87, W - 0.18, 0.88, 1.47, 0.75, 0.92); S.box('black', W - 0.8, W - 0.25, 0.95, 1.4, 0.92, 0.95); S.box('paper', W - 1.05, W - 0.86, 1.0, 1.35, 0.6, 0.63)
    counter(S, 0.45, 1.6, 0.4, 0.8, 0.85, 'ply'); [S.box('label', 0.5 + k * 0.27, 0.74 + k * 0.27, 0.392, 0.4, 0.25, 0.75, cell=11 + k * 9) for k in range(4)]; goods(S, 0.5, 1.5, 0.78, 0.85, 0.2, 0.2, 'tin'); S.box('paper', 0.6, 0.82, 0.45, 0.6, 0.85, 0.95)
    poster(S, 'right', W, D, 0.35, 1.2, 0.45, 0.6, 0); poster(S, 'right', W, D, 1.0, 1.2, 0.45, 0.6, 3); poster(S, 'right', W, D, 1.6, 1.25, 0.4, 0.5, 2); strips(S, 0.15, W - 0.15, 0.14, H - 0.12, 10); tubelight(S, W, D, H, 1.0)

@room
def shop_curd(S, W, H, D):                                    # juju dhau: bowls of curd in stacks, a cold cabinet
    shell(S, W, H, D, 'yellow', 'lino', 'wood', 6, dado='white')
    counter(S, 0.1, W - 0.75, 0.35, 0.85, 0.85, 'c_blue2'); S.box('c_cream', 0.3, W - 0.95, 0.345, 0.35, 0.3, 0.6); goods(S, 0.14, W - 0.8, 0.82, 0.85, 0.3, 0.4, 'curd'); goods(S, 0.14, 1.2, 0.55, 0.85, 0.12, 0.2, 'curd')
    S.box('white', W - 0.68, W - 0.08, 1.2, 1.8, 0, 1.75); S.box('screen', W - 0.62, W - 0.14, 1.17, 1.2, 0.15, 1.6)
    for q in range(4): goods(S, W - 0.62, W - 0.14, 1.19, 0.2 + q * 0.34, 0.26, 0.03, 'box')
    shelves(S, 'back', W, D, 0.1, W - 0.8, [1.0, 1.32, 1.64, 1.95], 0.26, 'curd', 'woodl'); shelves(S, 'left', W, D, 1.0, D - 0.3, [0.9, 1.2, 1.5, 1.8], 0.24, 'curd', 'woodl')
    poster(S, 'right', W, D, 1.5, 1.1, 0.5, 0.5, 1); garland(S, 0.08, W - 0.08, 0.1, H - 0.14, 0.18, 40); bulb(S, 1.1, 1.05, H, 0.35)

@room
def home_bed(S, W, H, D):
    shell(S, W, H, D, 'blue', 'lino', 'white', 0); bed(S, 0.15, 1.6, 1.0, D - 0.05, 'c_red'); S.box('ply', W - 0.95, W - 0.08, D - 0.6, D - 0.05, 0, 1.85); S.box('black', W - 0.52, W - 0.5, D - 0.61, D - 0.6, 0.1, 1.75)
    S.box('label', W - 0.85, W - 0.3, D - 0.55, D - 0.1, 1.85, 2.1, cell=12); poster(S, 'back', W, D, 0.35, 1.25, 0.55, 0.7, 0); poster(S, 'back', W, D, 1.1, 1.35, 0.5, 0.5, 3); poster(S, 'left', W, D, 1.4, 1.25, 0.6, 0.6, 1); S.sheet('c_gold', W - 0.05, W - 0.04, 0.5, 2.0, 1.2, 0.0, 1, 4); bulb(S, W / 2, D * 0.5, H, 0.5, 'white')
    S.lathe('white', W / 2 + 0.5, 1.3, H - 0.28, [(0.05, 0), (0.05, 0.2)], 10); [S.box('white', W / 2 + 0.5 - 0.6, W / 2 + 0.5 + 0.6, 1.24, 1.36, H - 0.27, H - 0.26, turn=a) for a in (0.3, 1.35, 2.4)]

@room
def home_living(S, W, H, D):
    shell(S, W, H, D, 'pinkw', 'lino', 'white', 0); S.box('ply', 0.7, 2.4, D - 0.45, D - 0.03, 0, 0.55); S.box('screen', 1.0, 2.1, D - 0.26, D - 0.2, 0.6, 1.25); S.box('black', 0.97, 2.13, D - 0.22, D - 0.17, 0.57, 1.28)
    shelves(S, 'back', W, D, 0.5, 2.6, [1.45, 1.75, 2.02], 0.24, ['book', 'brass'], 'ply'); S.box('c_maroon', 0.05, 0.85, 0.7, 2.4, 0.0, 0.42); S.box('c_maroon', 0.05, 0.28, 0.7, 2.4, 0.42, 0.85); [S.box('c_gold', 0.28, 0.42, 0.85 + k * 0.52, 1.2 + k * 0.52, 0.42, 0.78, turn=0.1) for k in range(3)]
    S.box('c_teal', W - 0.85, W - 0.05, 0.9, 2.2, 0, 0.42); S.box('c_teal', W - 0.28, W - 0.05, 0.9, 2.2, 0.42, 0.85); table(S, 1.2, 1.9, 1.1, 1.7, 0.42); thermos(S, 1.5, 1.4, 0.42); poster(S, 'left', W, D, 1.0, 1.25, 0.6, 0.6, 2); poster(S, 'right', W, D, 0.9, 1.2, 0.55, 0.7, 0); tubelight(S, W, D, H, wall='left')

@room
def home_kitchen(S, W, H, D):
    shell(S, W, H, D, 'green', 'cement', 'wood', 6); counter(S, 0.05, W - 0.05, D - 0.6, D - 0.02, 0.82, 'cement'); shelves(S, 'back', W, D, 0.1, W - 0.1, [1.15, 1.48, 1.8, 2.05], 0.26, ['plate', 'brass', 'tin'], 'woodl'); shelves(S, 'left', W, D, 0.6, D - 0.65, [0.95, 1.3, 1.65, 1.95], 0.24, ['tin', 'plate'], 'woodl')
    S.lathe('steel', 1.0, D - 0.3, 0.86, [(0.001, 0), (0.16, 0), (0.16, 0.2), (0.17, 0.21), (0.001, 0.22)], 18); S.lathe('iron', 1.6, D - 0.3, 0.86, [(0.001, 0), (0.12, 0), (0.2, 0.09), (0.19, 0.09)], 18); S.box('iron', 0.8, 1.85, D - 0.45, D - 0.15, 0.82, 0.86); S.lathe('c_red', 2.6, D - 0.9, 0, [(0.001, 0), (0.16, 0), (0.16, 0.5), (0.07, 0.6), (0.07, 0.66)], 16)
    [S.lathe('steel', W - 0.12, 0.8 + k * 0.28, 1.4 + 0.1 * (k % 2), [(0.001, 0), (0.11, 0.0), (0.12, 0.1)], 14) for k in range(5)]; bulb(S, W / 2, D * 0.55, H, 0.4); heap(S, 'chilli', 2.3, D - 0.3, 0.84, 0.12, 0.1, 30, 0.02, 2)

@room
def home_shrine(S, W, H, D):                                  # the family's worship corner: lamps, flowers, brass
    shell(S, W, H, D, 'yellow', 'floor', 'wood', 7); S.box('woodl', 0.7, 2.3, D - 0.55, D - 0.03, 0, 0.75); S.box('c_red', 0.68, 2.32, D - 0.57, D - 0.03, 0.75, 0.78); S.box('c_red', 0.68, 2.32, D - 0.575, D - 0.56, 0.45, 0.78)
    S.box('wood', 0.95, 2.05, D - 0.35, D - 0.03, 0.78, 1.5); S.box('c_maroon', 1.03, 1.97, D - 0.37, D - 0.34, 0.84, 1.42)
    for k in range(3): poster(S, 'back', W, D, 0.72 + k * 0.56, 1.58, 0.42, 0.42, [2, 1, 2][k])
    for x in (0.82, 2.18): S.lathe('brass', x, D - 0.42, 0.78, [(0.001, 0), (0.09, 0), (0.03, 0.05), (0.025, 0.3), (0.08, 0.34), (0.07, 0.36)], 16); S.ball('flame', x, D - 0.42, 1.17, 0.02, 1.8)
    for k in range(5): S.lathe('brass', 1.12 + k * 0.19, D - 0.47, 0.78, [(0.001, 0), (0.05, 0), (0.06, 0.05)], 12); S.ball(R.choice(['c_saffron', 'c_red']), 1.12 + k * 0.19, D - 0.47, 0.85, 0.04)
    garland(S, 0.95, 2.05, D - 0.4, 1.5, 0.2, 24); garland(S, 0.6, 2.4, D - 0.1, 2.12, 0.1, 40); S.box('sack', 0.8, 2.2, 1.2, 1.9, 0, 0.03); poster(S, 'left', W, D, 1.2, 1.15, 0.6, 0.6, 1); [S.sheet(c, 0.1, 0.12, 0.9, 1.9, 1.0, 0, 1, 3) for c in ('c_red',)]; shelves(S, 'right', W, D, 0.5, 1.7, [1.0, 1.4, 1.75], 0.22, 'brass', 'wood')

@room
def home_store(S, W, H, D):                                   # under the roof: sacks, maize and chillies drying from the beams
    shell(S, W, H, D, 'mud', 'mud', 'wood', 8, back='brick'); sacks(S, 0.4, D - 0.35, 5); sacks(S, 0.35, D - 0.85, 2, ('sack',)); shelves(S, 'left', W, D, 0.5, D - 0.8, [0.8, 1.2, 1.6], 0.28, ['pot', 'brass'], 'wood')
    for k in range(16):
        x, y = 0.35 + (k % 8) * 0.33 + R.uniform(-0.05, 0.05), 0.7 + (k // 8) * 0.9 + R.uniform(-0.1, 0.1); m = 'maize' if k % 3 else 'chilli'
        for q in range(12): S.ball(m, x + R.uniform(-0.055, 0.055), y + R.uniform(-0.05, 0.05), H - 0.2 - q * 0.035, 0.028 if m == 'maize' else 0.018, 2.2, 7)
    S.lathe('sack', 2.45, 1.2, 0, [(0.001, 0), (0.16, 0), (0.28, 0.5), (0.27, 0.5)], 16); S.box('wood', 1.2, 1.32, 1.4, 1.52, 0, H); S.box('wood', 0.9, 1.62, 1.38, 1.54, H - 0.24, H - 0.11)

@room
def home_study(S, W, H, D):
    shell(S, W, H, D, 'lime', 'lino', 'white', 0); shelves(S, 'back', W, D, 0.1, 1.7, [0.9, 1.2, 1.5, 1.8, 2.1], 0.26, 'book', 'ply'); table(S, 1.75, W - 0.1, D - 0.75, D - 0.1, 0.74); S.box('black', 2.1, 2.55, D - 0.35, D - 0.33, 0.78, 1.08); S.box('paper', 1.85, 2.05, D - 0.6, D - 0.35, 0.74, 0.8)
    poster(S, 'back', W, D, 1.85, 1.3, 0.5, 0.65, 3); poster(S, 'back', W, D, 2.42, 1.35, 0.45, 0.55, 0); poster(S, 'right', W, D, 0.6, 1.2, 0.7, 0.7, 2); poster(S, 'left', W, D, 0.9, 1.2, 0.6, 0.75, 1); S.box('c_blue2', 0.1, 1.2, 0.9, 2.3, 0, 0.4); S.box('c_cream', 0.12, 1.18, 0.92, 2.28, 0.4, 0.5); S.ball('white', 0.6, 2.0, 0.55, 0.2, 0.4); stool(S, 2.2, D - 1.0, 'c_red')
    S.lathe('c_red', 1.9, D - 0.25, 0.74, [(0.001, 0), (0.06, 0), (0.01, 0.03), (0.01, 0.3), (0.09, 0.3), (0.05, 0.4)], 12); S.ball('bulb', 1.9, D - 0.25, 1.05, 0.03); tubelight(S, W, D, H, wall='right')

@room
def home_old(S, W, H, D):                                     # an old Newar room: carved posts, mats on a clay floor, a loom's cloth
    shell(S, W, H, D, 'lime', 'mud', 'wood', 9, dado='c_maroon')
    for x in (0.75, 2.25): S.box('wood', x - 0.07, x + 0.07, 1.4, 1.54, 0, H); S.box('wood', x - 0.32, x + 0.32, 1.38, 1.56, H - 0.26, H - 0.11); S.box('wood', x - 0.11, x + 0.11, 1.36, 1.58, 0.9, 1.0)
    S.box('wood', 0, W, 1.38, 1.56, H - 0.2, H - 0.1); S.box('sack', 0.4, 2.6, 1.7, 2.7, 0, 0.03); [S.box(c, 0.45 + k * 0.6, 0.95 + k * 0.6, 2.5, 2.9, 0.03, 0.16, turn=0.1) for k, c in enumerate(['c_red', 'c_gold', 'c_dgreen', 'c_red'])]
    S.box('woodl', 0.1, 0.8, D - 0.5, D - 0.05, 0, 0.55); S.box('c_red', 0.15, 0.75, D - 0.45, D - 0.1, 0.55, 0.8); shelves(S, 'back', W, D, 1.0, 2.8, [1.3, 1.65, 1.95], 0.2, ['brass', 'pot'], 'wood'); poster(S, 'right', W, D, 1.0, 1.1, 0.5, 0.6, 2); poster(S, 'left', W, D, 1.7, 1.1, 0.45, 0.45, 0); bulb(S, 1.5, 1.0, H, 0.4)

@room
def sanctum(S, W, H, D):                                      # inside a temple's door: brick, oil lamps, flowers, vermilion
    shell(S, W, H, D, 'brick', 'cement', 'wood', 8); S.box('brick', 0.7, 2.3, D - 0.9, D, 0, 0.6); S.box('brass', 0.95, 2.05, D - 0.2, D - 0.1, 0.6, 1.7); S.lathe('c_maroon', 1.5, D - 0.5, 0.6, [(0.001, 0), (0.3, 0), (0.3, 0.12), (0.2, 0.2), (0.22, 0.6), (0.12, 0.8), (0.001, 0.85)], 18)
    garland(S, 1.25, 1.75, D - 0.75, 1.2, 0.3, 26); garland(S, 0.3, 2.7, D - 0.95, 2.0, 0.2, 50)
    for k in range(9): S.lathe('brass', 0.8 + k * 0.175, D - 0.82, 0.6, [(0.001, 0), (0.03, 0), (0.045, 0.03)], 10); S.ball('flame', 0.8 + k * 0.175, D - 0.82, 0.65, 0.014, 1.8, 7)
    for x in (0.45, 2.55): S.lathe('brass', x, D - 1.0, 0, [(0.001, 0), (0.14, 0), (0.04, 0.08), (0.03, 0.8), (0.12, 0.85), (0.1, 0.88)], 16); S.ball('flame', x, D - 1.0, 0.93, 0.025, 1.8, 8)
    S.lathe('brass', 1.5, 1.2, H - 0.75, [(0.13, 0), (0.1, 0.05), (0.075, 0.2), (0.001, 0.25)], 16); S.box('iron', 1.495, 1.505, 1.195, 1.205, H - 0.5, H)

# ------------------------------------------------------------------ taking the pictures
def shoot(name):
    global R; R = random.Random(sum(ord(c) * (i + 3) for i, c in enumerate(name)))
    K = SHOP if name.startswith('shop') else HOME; W, H, D = K['w'], K['h'], K['d']
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; S = Scene(); ROOMS[name](S, W, H, D); n = 0
    for m, (v, F, U, sm) in S.f.items():
        me = bpy.data.meshes.new(m); me.from_pydata(v, [], F); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', [c for p in U for c in p]); me.polygons.foreach_set('use_smooth', sm); me.materials.append(realise(m)); o = bpy.data.objects.new(m, me); sc.collection.objects.link(o); n += len(F)
    # the street wall round the opening: seen by the light, not by the camera (a shop is open almost to its full width)
    ox0, ox1, oz0, oz1 = (0.12, W - 0.12, 0, H - 0.1) if K['kind'] == 'shop' else (W / 2 - 0.8, W / 2 + 0.8, 0.7, 2.05)
    if name == 'sanctum': ox0, ox1, oz0, oz1 = W / 2 - 0.6, W / 2 + 0.6, 0, 2.1
    f = Scene()
    for x0, x1, z0, z1 in ((-.2, ox0, -.2, H + .2), (ox1, W + .2, -.2, H + .2), (ox0, ox1, -.2, oz0), (ox0, ox1, oz1, H + .2)):
        if x1 > x0 and z1 > z0: f.box('lime', x0, x1, -0.25, -0.01, z0, z1)
    v, F, U, sm = f.f['lime']; me = bpy.data.meshes.new('front'); me.from_pydata(v, [], F); me.materials.append(realise('lime')); fo = bpy.data.objects.new('front', me); sc.collection.objects.link(fo); fo.visible_camera = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (W / 2, -K['cam'], K['eye']); co.rotation_euler = (math.pi / 2, 0, 0)
    cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * K['cam'] / W; cam.shift_y = (H / 2 - K['eye']) / W; cam.clip_start = 0.01
    rd = sc.render; rd.engine = 'CYCLES'; rd.resolution_x = SIZE; rd.resolution_y = round(SIZE * H / W); rd.image_settings.file_format = 'PNG'; rd.image_settings.color_depth = '16'; rd.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; c = sc.cycles; c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 8; c.diffuse_bounces = 6; c.sample_clamp_indirect = 6; c.use_adaptive_sampling = True
    rd.filepath = os.path.join(OUT, name + '_col.png'); bpy.ops.render.render(write_still=True)
    # the same view again: depth and normals instead of light
    g = bpy.data.materials.new('geo'); g.use_nodes = True; nt = g.node_tree; nt.nodes.clear(); L = nt.links.new
    out, em, cb, ge, sp, sn = (nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeCombineColor', 'ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeSeparateXYZ'))
    def math_(op, a, b): q = nt.nodes.new('ShaderNodeMath'); q.operation = op; L(a, q.inputs[0]); q.inputs[1].default_value = b; return q.outputs[0]
    L(ge.outputs['Position'], sp.inputs[0]); L(ge.outputs['Normal'], sn.inputs[0]); L(math_('DIVIDE', sp.outputs[1], D), cb.inputs[0])
    for i, a in ((1, 0), (2, 2)): L(math_('ADD', math_('MULTIPLY', sn.outputs[a], 0.5), 0.5), cb.inputs[i])
    L(cb.outputs[0], em.inputs[0]); L(em.outputs[0], out.inputs[0]); bpy.context.view_layer.material_override = g
    c.samples = 4; c.use_denoising = False; c.max_bounces = 0; c.pixel_filter_type = 'BOX'; rd.filepath = os.path.join(OUT, name + '_geo.png'); bpy.ops.render.render(write_still=True)
    print(name, n, 'faces', flush=True)

for nm in ROOMS:
    if not ONLY or nm in ONLY.split(','): shoot(nm)
json.dump(list(ROOMS), open(os.path.join(OUT, 'rooms.json'), 'w'))
