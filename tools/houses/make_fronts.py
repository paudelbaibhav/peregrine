# What hangs in and closes the city's openings (Dec 22, 2026): curtains, rolling steel shutters, doors, and what people hang up in
# November (maize, chillies, marigolds), each modelled in Blender and photographed flat, straight on, under an even white sky, so
# the picture is its own colour with its own dirt in the folds. Uses make_rooms.py's builder and materials.
#
#   python -I tools/houses/make_fronts.py OUT [--only curtain0,...] [--samples 64]
#
# For each cell of CELLS: OUT/<name>_col.png (colour, alpha = cut-out) and OUT/<name>_geo.png (r height, g b normal x, z).
# pack_rooms.py puts them in one texture layer (houses/tex/fronts_*.webp).
import bpy, sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
here = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv; A = argv[1:]; OUT = os.path.abspath(A[0]); os.makedirs(OUT, exist_ok=True)
opt = lambda k, d: A[A.index(k) + 1] if k in A else d
ONLY = opt('--only', ''); SAMPLES = int(opt('--samples', 64))
sys.argv = [argv[0], OUT, '--only', 'none']                    # (only the builder, no rooms)
src = open(os.path.join(here, 'make_rooms.py')).read(); G = {'__name__': 'rooms'}; exec(compile(src, 'make_rooms.py', 'exec'), G)
Scene, mat, MATS, realise, garland = G['Scene'], G['mat'], G['MATS'], G['realise'], G['garland']
R = random.Random(9); N = np.random.default_rng(9)

def noise(w, h, cells, seed=0):          # smooth noise 0..1
    g = np.random.default_rng(seed).random((cells[1] + 1, cells[0] + 1)).astype(np.float32); return np.asarray(Image.fromarray(g, 'F').resize((w, h), Image.BICUBIC))
def save(a, name): p = os.path.join(OUT, name); Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(p); return p

# ---------------------------------------------------------------- printed cloth and painted steel
def cloth(k, w=512, h=1024):
    base = [(0.72, 0.62, 0.44), (0.62, 0.1, 0.12), (0.85, 0.82, 0.74), (0.14, 0.32, 0.42), (0.76, 0.5, 0.16), (0.3, 0.42, 0.24), (0.86, 0.86, 0.84), (0.5, 0.2, 0.32)][k]
    a = np.ones((h, w, 3), np.float32) * base; im = Image.fromarray((a * 255).astype(np.uint8)); d = ImageDraw.Draw(im); c = lambda x: tuple(int(v * 255) for v in x)
    if k in (0, 3, 7):          # flowers
        for _ in range(150):
            x, y, s = R.randrange(w), R.randrange(h), R.randrange(9, 24); col = R.choice([(0.7, 0.2, 0.2), (0.9, 0.85, 0.7), (0.3, 0.4, 0.25), (0.85, 0.6, 0.2)])
            for q in range(5): t = q * 1.2566 + x; d.ellipse([x + s * math.cos(t) - s * .6, y + s * math.sin(t) - s * .6, x + s * math.cos(t) + s * .6, y + s * math.sin(t) + s * .6], fill=c(col))
            d.ellipse([x - s * .4, y - s * .4, x + s * .4, y + s * .4], fill=c((0.95, 0.8, 0.3)))
    elif k in (1, 4):           # a border and small motifs, like a sari's
        for y in range(20, h, 64):
            for x in range(20 + (y // 64 % 2) * 32, w, 64): d.polygon([(x, y - 12), (x + 9, y), (x, y + 12), (x - 9, y)], fill=c((0.9, 0.68, 0.25)))
        d.rectangle([0, h - 110, w, h - 30], fill=c((0.85, 0.6, 0.2))); d.rectangle([0, h - 92, w, h - 48], fill=c([v * .6 for v in base]))
    elif k == 2:                # checks
        for x in range(0, w, 48): d.rectangle([x, 0, x + 16, h], fill=c((0.72, 0.4, 0.36)))
        im = Image.blend(im, Image.fromarray((np.ones((h, w, 3)) * 0.8 * 255).astype(np.uint8)), 0.2); d = ImageDraw.Draw(im)
        for y in range(0, h, 48): d.rectangle([0, y, w, y + 8], fill=c((0.6, 0.3, 0.3)))
    elif k == 5:                # stripes
        for x in range(0, w, 40): d.rectangle([x, 0, x + 14, h], fill=c((0.78, 0.74, 0.55)))
    elif k == 6:                # white net, worked
        for y in range(0, h, 22):
            for x in range(0, w, 22): d.ellipse([x + 5, y + 5, x + 16, y + 16], fill=c((0.72, 0.72, 0.7)))
    a = np.asarray(im, np.float32) / 255; a = a * (0.86 + 0.2 * noise(w, h, (4, 8), k))[..., None]; return save(a, f'_cloth{k}.png')

def steel(k, s=1024):
    paint = [(0.2, 0.32, 0.42), (0.17, 0.3, 0.2), (0.42, 0.43, 0.42), (0.34, 0.1, 0.09)][k]
    a = np.ones((s, s, 3), np.float32) * paint
    if k != 2:                  # a painted panel with a made-up trader's mark, half worn off
        im = Image.fromarray((a * 255).astype(np.uint8)); d = ImageDraw.Draw(im); f = [(235, 225, 200), (240, 200, 60), 0, (240, 235, 220)][k]
        if k == 0: d.rectangle([180, 250, 844, 560], fill=(200, 60, 40)); d.ellipse([240, 300, 440, 510], fill=f); d.rectangle([490, 330, 790, 380], fill=f); d.rectangle([490, 420, 720, 455], fill=f)
        if k == 1: d.ellipse([330, 220, 700, 590], outline=f, width=26); d.polygon([(515, 280), (610, 500), (420, 500)], fill=f)
        if k == 3: [d.rectangle([140 + i * 95, 300, 200 + i * 95, 300 + 60 + 40 * (i % 3)], fill=f) for i in range(8)]; d.rectangle([140, 470, 880, 490], fill=f)
        a = np.asarray(im, np.float32) / 255
    wear = 0.55 * noise(s, s, (9, 9), k + 20) + 0.3 * noise(s, s, (40, 26), k + 30) + 0.15 * noise(s, s, (160, 160), k + 40); low = np.linspace(0, 1, s)[:, None] ** 3
    run = noise(s, s, (120, 5), k + 50); a = a * (0.8 + 0.3 * run)[..., None]
    chip = np.clip((wear + 0.16 * low - 0.6) / 0.05, 0, 1)[..., None]; rust = np.stack([0.26 + 0.1 * wear, 0.12 + 0.05 * wear, 0.05 + 0 * wear], -1); bare = np.ones_like(a) * 0.36
    a = a * (1 - chip) + (rust if k != 2 else 0.4 * rust + 0.6 * bare) * chip; dust = (0.35 * low + 0.12)[..., None]; a = a * (1 - dust) + np.array([0.36, 0.3, 0.23]) * dust
    return save(a, f'_steel{k}.png')

for k in range(8): mat(f'cloth{k}', img=cloth(k), rough=0.95, noise=0.04)
for k in range(4): mat(f'steel{k}', img=steel(k), rough=0.45, noise=0.05)
for n, c in dict(d_brown=(0.13, 0.065, 0.035), d_green=(0.07, 0.2, 0.13), d_blue=(0.08, 0.24, 0.34), d_grey=(0.2, 0.22, 0.23)).items(): mat(n, c, 0.55, noise=0.5, scale=4.0, aniso=(6, 1, 1))
mat('burlap', (0.5, 0.38, 0.23), 0.95, noise=0.3, scale=40.0)

# ---------------------------------------------------------------- the things themselves: each fills 0..w, 0..h, y toward the wall
def curtain(k):
    def f(S, w, h): S.sheet(f'cloth{k}', 0, w, 0, h, 0.05, 0.03, [5, 4, 6, 5, 4, 5, 7, 5][k], 160)
    return f
def fix_uv(S, w, h):       # printed sheets take their print straight on
    for m, (v, F, U, sm) in S.f.items():
        if m.startswith(('cloth', 'steel')): U[:] = [(v[i][0] / w, v[i][2] / h) for q in F for i in q]
def shutter(k):
    def f(S, w, h):
        n = round(h / 0.075)
        for i in range(n):          # curved slats, each hooked in the next
            z = i * h / n; p = h / n
            for (a, ya), (b, yb) in zip([(0, .03), (.12, .012), (.35, 0), (.65, 0), (.88, .012), (1, .03)], [(.12, .012), (.35, 0), (.65, 0), (.88, .012), (1, .03)]): S.face(f'steel{k}', [(0, ya, z + a * p), (w, ya, z + a * p), (w, yb, z + b * p), (0, yb, z + b * p)], None, True)
        S.box('iron', 0, w, -0.02, 0.03, 0, 0.05)
        for x in (w * 0.22, w * 0.78): S.box('steel', x - 0.05, x + 0.05, -0.03, 0, 0.1, 0.16); S.ball('brass', x, -0.05, 0.08, 0.03)
    return f
def door_newar(S, w, h):            # two heavy leaves of planks, a carved band, iron rings and studs
    S.box('d_brown', 0, w, 0.045, 0.07, 0, h)
    for s in (0, 1):
        x0 = s * w / 2 + 0.006
        for q in range(3): a = x0 + q * (w / 2 - .01) / 3; S.box('d_brown', a, a + (w / 2 - .01) / 3 - 0.006, 0.02, 0.06, 0, h)
        for z in (0.18, h * 0.42, h * 0.66, h - 0.2):
            S.box('d_brown', x0, x0 + w / 2 - 0.012, 0.0, 0.03, z - 0.045, z + 0.045)
            for q in range(5): S.ball('iron', x0 + 0.05 + q * (w / 2 - 0.1) / 4, 0.0, z, 0.013)
        for q in range(4): S.ball('d_brown', x0 + w / 4, 0.02, h * 0.5 + (q - 1.5) * 0.09, 0.05, 0.8, 8)
        cx = x0 + (w / 2 - 0.07 if s == 0 else 0.07); S.lathe('brass', cx, 0.0, h * 0.5, [(0.03, 0), (0.035, 0.01), (0.03, 0.02)], 14)
    S.box('d_brown', w / 2 - 0.03, w / 2 + 0.03, -0.02, 0.03, 0, h)
def door_panel(m):
    def f(S, w, h):
        S.box(m, 0, w, 0.03, 0.06, 0, h)
        for s in (0, 1):
            x0, x1 = s * w / 2, (s + 1) * w / 2
            for a, b, c, d in ((x0 + .003, x0 + .075, 0, h), (x1 - .075, x1 - .003, 0, h), (x0, x1, 0, .16), (x0, x1, h * .4, h * .4 + .09), (x0, x1, h * .7, h * .7 + .07), (x0, x1, h - .09, h)): S.box(m, a, b, 0.003 if b - a > .2 else 0.0, 0.04, c, d)
            for c, d in ((.2, h * .4 - .04), (h * .4 + .13, h * .7 - .04), (h * .7 + .11, h - .13)): S.box(m, x0 + .105, x1 - .105, 0.012, 0.04, c, d)
        S.box('steel', w / 2 - 0.05, w / 2 + 0.05, -0.02, 0, h * .47, h * .47 + 0.025); S.ball('brass', w / 2, -0.03, h * .47 - 0.03, 0.03)
    return f
def door_steel(S, w, h):            # a sheet steel gate with a pressed pattern
    S.box('d_grey', 0, w, 0.03, 0.05, 0, h)
    for s in (0, 1):
        x0, x1 = s * w / 2 + .006, (s + 1) * w / 2 - .006
        for a, b, c, d in ((x0, x0 + .035, 0, h), (x1 - .035, x1, 0, h), (x0, x1, 0, .04), (x0, x1, h * .5, h * .5 + .035), (x0, x1, h - .04, h)): S.box('d_grey', a, b, 0.003 if b - a > .2 else 0.0, 0.04, c, d)
        for q in range(4):
            z = 0.1 + q * h * 0.24; S.box('d_grey', x0 + .08, x1 - .08, 0.012, 0.03, z, z + h * 0.17)
def maize(S, w, h):                 # cobs plaited by their husks into a thick bunch
    S.box('iron', w / 2 - .004, w / 2 + .004, 0.05, 0.06, h * .86, h)
    for q in range(17):
        for s in range(6):
            x = w / 2 + (s - 2.5) * 0.043 + R.uniform(-.012, .012); z = h * 0.86 - q * (h * 0.8 / 17); S.ball(R.choice(['maize', 'maize', 'maize', 'sack']), x, 0.05 + abs(s - 2.5) * 0.02 + R.uniform(-.015, .015), z - 0.05, 0.026, 2.6, 9)
def chillies(S, w, h):
    S.box('sack', w / 2 - .005, w / 2 + .005, 0.05, 0.06, 0, h)
    for q in range(170):
        z = R.uniform(0.08, h * 0.95); a = R.uniform(0, 6.28); r = 0.03 + 0.05 * (1 - z / h); m = G['Matrix'].Translation((w / 2 + r * math.cos(a), 0.06 + r * math.sin(a), z)) @ G['Matrix'].Rotation(R.uniform(-.7, .7), 4, 'Y') @ G['Matrix'].Rotation(R.uniform(-.5, .5), 4, 'X')
        with S.at(m): S.ball('chilli', 0, 0, 0, 0.011, 3.6, 7)
def sachets(S, w, h):
    for s in range(3):
        x = w * (s + .5) / 3; c = R.randrange(64); L = [10, 8, 11][s]
        for q in range(L): S.box('label', x - 0.045, x + 0.045, R.uniform(0, .02), 0.024, h - .02 - (q + 1) * h / 11.2, h - .02 - q * h / 11.2 - .006, cell=c, turn=R.uniform(-.35, .35))
def shawl(k):
    def f(S, w, h): S.sheet(f'cloth{k}', 0.02, w - 0.02, 0.02, h - 0.02, 0.05, 0.035, 4, 120)
    return f
def toran(S, w, h):                 # marigolds strung over a door, short strings hanging from them
    garland(S, 0.03, w - 0.03, 0.05, h - 0.05, 0.05, int(w / 0.036))
    for q in range(9):
        x = 0.05 + q * (w - 0.1) / 8; t = q / 8; z = h - 0.05 - 4 * 0.05 * t * (1 - t)
        for p in range(3 + (q % 2) * 2): S.ball(['c_saffron', 'c_gold'][p % 2], x + R.uniform(-.004, .004), 0.05, z - (p + 1) * 0.045, 0.024, 0.85, 8)
        S.face('leaf', [(x - .022, .05, z + .02), (x, .045, z - .09), (x + .022, .05, z + .02)])
def flat(m):
    def f(S, w, h): S.box(m, 0, w, 0.02, 0.05, 0, h)
    return f
def grain(m):
    def f(S, w, h):
        S.box(m, 0, w, 0.03, 0.05, 0, h)
        for _ in range(900): S.ball(m, R.uniform(0, w), 0.03, R.uniform(0, h), 0.006, 0.8, 5)
    return f
def fruit(S, w, h):
    for z in range(9):
        for x in range(9): S.ball(['orange', 'orange', 'apple', 'sweety'][(x // 3 + z // 3 * 2) % 4], (x + .5 + .5 * (z % 2)) * w / 9, 0.05 + R.uniform(-.01, .01), (z + .5) * h / 9, w / 17, 0.95, 12)

# name: (cell in 64ths of the picture: x, y from the top, w, h), size in metres, what draws it, roughness. Must match FRONTS in windows.js.
CELLS = {}
for k in range(8): CELLS[f'curtain{k}'] = ((k * 8, 0, 8, 16), (1.0, 1.6), curtain(k), 0.95)
for k in range(4): CELLS[f'shutter{k}'] = ((k * 16, 16, 16, 16), (2.1, 2.1), shutter(k), 0.45)
for k, f in enumerate([door_newar, door_panel('d_green'), door_panel('d_blue'), door_steel]): CELLS[f'door{k}'] = ((k * 16, 32, 16, 16), (1.0, 2.0), f, 0.6)
CELLS.update({'maize': ((0, 48, 8, 16), (0.45, 0.9), maize, 0.6), 'chilli': ((8, 48, 4, 16), (0.25, 1.0), chillies, 0.45), 'sachets': ((12, 48, 8, 16), (0.36, 0.95), sachets, 0.35),
    'shawl0': ((20, 48, 8, 16), (0.6, 1.2), shawl(1), 0.95), 'shawl1': ((28, 48, 8, 16), (0.6, 1.2), shawl(3), 0.95), 'toran': ((36, 48, 16, 8), (1.2, 0.36), toran, 0.8),
    'burlap': ((36, 56, 8, 8), (0.5, 0.5), flat('burlap'), 0.95), 'fruit': ((44, 56, 8, 8), (0.5, 0.5), fruit, 0.45), 'rice': ((52, 48, 4, 4), (0.25, 0.25), grain('rice'), 0.9), 'dal': ((56, 48, 4, 4), (0.25, 0.25), grain('dal'), 0.9), 'bean': ((60, 48, 4, 4), (0.25, 0.25), grain('bean'), 0.8), 'peas': ((52, 52, 4, 4), (0.25, 0.25), grain('peas'), 0.9)})

def shoot(name):
    global R; R = random.Random(sum(ord(c) * (i + 7) for i, c in enumerate(name))); G['R'] = R
    (cx, cy, cw, ch), (w, h), draw, _ = CELLS[name]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; S = Scene(); draw(S, w, h); fix_uv(S, w, h)
    for m, (v, F, U, sm) in S.f.items():
        me = bpy.data.meshes.new(m); me.from_pydata(v, [], F); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', [c for p in U for c in p]); me.polygons.foreach_set('use_smooth', sm); me.materials.append(realise(m)); o = bpy.data.objects.new(m, me); sc.collection.objects.link(o)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (w / 2, -5, h / 2); co.rotation_euler = (math.pi / 2, 0, 0); cam.type = 'ORTHO'; cam.sensor_fit = 'HORIZONTAL'; cam.ortho_scale = w
    rd = sc.render; rd.engine = 'CYCLES'; rd.film_transparent = True; rd.image_settings.file_format = 'PNG'; rd.image_settings.color_depth = '16'; rd.image_settings.color_mode = 'RGBA'; W, H = cw * 32, ch * 32
    rd.resolution_x = W; rd.resolution_y = H; rd.pixel_aspect_x = 1; rd.pixel_aspect_y = 1
    if h / w > H / W: rd.pixel_aspect_y = min(200, (h / H) / (w / W))
    else: rd.pixel_aspect_x = 1; rd.pixel_aspect_y = max(1, 1); rd.resolution_y = max(1, round(W * h / w))
    sc.view_settings.view_transform = 'Raw'; c = sc.cycles; c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.max_bounces = 4; rd.filepath = os.path.join(OUT, name + '_col.png'); bpy.ops.render.render(write_still=True)
    g = bpy.data.materials.new('geo'); g.use_nodes = True; nt = g.node_tree; nt.nodes.clear(); L = nt.links.new
    out, em, cb, ge, sp, sn = (nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeCombineColor', 'ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeSeparateXYZ'))
    def m_(op, a, b): q = nt.nodes.new('ShaderNodeMath'); q.operation = op; L(a, q.inputs[0]); q.inputs[1].default_value = b; return q.outputs[0]
    L(ge.outputs['Position'], sp.inputs[0]); L(ge.outputs['Normal'], sn.inputs[0]); L(m_('ADD', m_('MULTIPLY', sp.outputs[1], -5.0), 0.6), cb.inputs[0])
    for i, a in ((1, 0), (2, 2)): L(m_('ADD', m_('MULTIPLY', sn.outputs[a], 0.5), 0.5), cb.inputs[i])
    L(cb.outputs[0], em.inputs[0]); L(em.outputs[0], out.inputs[0]); bpy.context.view_layer.material_override = g; c.samples = 8; c.use_denoising = False; c.max_bounces = 0; rd.filepath = os.path.join(OUT, name + '_geo.png'); bpy.ops.render.render(write_still=True)
    print(name, flush=True)

import json
json.dump({k: dict(cell=v[0], size=v[1], rough=v[3]) for k, v in CELLS.items()}, open(os.path.join(OUT, 'fronts.json'), 'w'))
for nm in CELLS:
    if not ONLY or nm in ONLY.split(','): shoot(nm)
