# The five grounds as Blender procedural materials (built-in texture nodes only, no image packs), and the bake
# that turns each into a small seamless texture set for the browser.
# Every ground is a node group: in Vector (metres) and W, out Color, Roughness, Height (0..1).
# All its noises run in 4D, so the bake can wrap a square onto a 4D torus and the texture tiles with no seam.
import math, os
import bpy
import numpy as np

# ground: (tile size in metres for the game, recipe)
TILE_M = {'grass': 3.0, 'soil': 3.0, 'rock': 6.0, 'gravel': 2.0, 'city': 3.0}
# bump depth (texels at 1024) used when turning the baked height into a normal map
DEPTH = {'grass': 2.0, 'soil': 3.0, 'rock': 6.0, 'gravel': 5.0, 'city': 2.5}

class G:
    """Tiny helper for writing node trees in code."""
    def __init__(self, tree): self.t = tree; self.n = tree.nodes; self.l = tree.links
    def node(self, kind, **kw):
        nd = self.n.new(kind)
        for k, v in kw.items():
            if k.startswith('in_'):
                nd.inputs[k[3:].replace('_', ' ')].default_value = v
            else: setattr(nd, k, v)
        return nd
    def link(self, a, b): self.l.new(a, b)
    def noise(self, vec, w, scale, detail=6, rough=0.55, dist=0.0, kind='FBM'):
        nd = self.node('ShaderNodeTexNoise', noise_dimensions='4D', noise_type=kind, normalize=True)
        nd.inputs['Scale'].default_value = scale; nd.inputs['Detail'].default_value = detail
        nd.inputs['Roughness'].default_value = rough; nd.inputs['Distortion'].default_value = dist
        self.link(vec, nd.inputs['Vector']); self.link(w, nd.inputs['W'])
        return nd
    def voronoi(self, vec, w, scale, feature='F1', rand=1.0, metric='EUCLIDEAN'):
        nd = self.node('ShaderNodeTexVoronoi', voronoi_dimensions='4D', feature=feature, distance=metric)
        nd.inputs['Scale'].default_value = scale; nd.inputs['Randomness'].default_value = rand
        self.link(vec, nd.inputs['Vector']); self.link(w, nd.inputs['W'])
        return nd
    def ramp(self, fac, stops, interp='LINEAR'):
        nd = self.node('ShaderNodeValToRGB'); r = nd.color_ramp; r.interpolation = interp
        while len(r.elements) > 1: r.elements.remove(r.elements[-1])
        r.elements[0].position = stops[0][0]; r.elements[0].color = (*stops[0][1], 1)
        for p, c in stops[1:]: e = r.elements.new(p); e.color = (*c, 1)
        self.link(fac, nd.inputs['Fac']); return nd
    def math(self, op, a, b=None, clamp=False):
        nd = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): nd.inputs[i].default_value = v
            else: self.link(v, nd.inputs[i])
        return nd.outputs[0]
    def mix(self, fac, a, b, mode='MIX'):
        nd = self.node('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_result=True)
        for sock, v in ((nd.inputs[0], fac), (nd.inputs[6], a), (nd.inputs[7], b)):
            if isinstance(v, (int, float)): sock.default_value = v
            elif isinstance(v, tuple): sock.default_value = (*v, 1)
            else: self.link(v, sock)
        return nd.outputs[2]

def _group(name):
    if name in bpy.data.node_groups: bpy.data.node_groups.remove(bpy.data.node_groups[name])
    t = bpy.data.node_groups.new(name, 'ShaderNodeTree')
    t.interface.new_socket('Vector', in_out='INPUT', socket_type='NodeSocketVector')
    t.interface.new_socket('W', in_out='INPUT', socket_type='NodeSocketFloat')
    for s, kind in (('Color', 'NodeSocketColor'), ('Roughness', 'NodeSocketFloat'), ('Height', 'NodeSocketFloat')):
        t.interface.new_socket(s, in_out='OUTPUT', socket_type=kind)
    g = G(t); gi = g.node('NodeGroupInput'); go = g.node('NodeGroupOutput')
    return t, g, gi.outputs['Vector'], gi.outputs['W'], go

# Colours are linear, all under 0.8 (OBE rule 12). Picked to sit near the reference photos' Kathmandu valley in
# late November: dry yellow-green grass, red-brown soil, grey gneiss rock, grey-brown river stones, dusty city ground.
def build_grass():
    t, g, v, w, out = _group('PG Ground grass')
    mid = g.noise(v, w, 2.5, 6, 0.6); patch = g.noise(v, w, 0.9, 3, 0.5)
    clump = g.voronoi(v, w, 7.0, 'F1', 1.0); blade = g.voronoi(v, w, 70.0, 'F1', 1.0); fine = g.noise(v, w, 30.0, 4, 0.7)
    base = g.ramp(g.math('ADD', g.math('MULTIPLY', patch.outputs['Fac'], 0.6), g.math('MULTIPLY', mid.outputs['Fac'], 0.4)),
                  [(0.35, (0.06, 0.085, 0.024)), (0.5, (0.11, 0.12, 0.037)), (0.62, (0.19, 0.165, 0.065)), (0.72, (0.25, 0.20, 0.095))])
    # each blade a little lighter or darker; dark gaps between clumps (shade at the roots)
    bl = g.ramp(blade.outputs['Color'], [(0.0, (0.6, 0.6, 0.6)), (1.0, (1.35, 1.3, 1.2))])
    col = g.mix(1.0, base.outputs['Color'], bl.outputs['Color'], 'MULTIPLY')
    gapv = g.math('MULTIPLY', g.math('SUBTRACT', clump.outputs['Distance'], 0.25, True), 1.6, True)
    col = g.mix(g.math('MULTIPLY', gapv, 0.75), col, (0.02, 0.022, 0.01))
    col = g.mix(g.math('MULTIPLY', fine.outputs['Fac'], 0.35), col, (0.07, 0.06, 0.03), 'OVERLAY')
    soil = g.ramp(mid.outputs['Fac'], [(0.66, (0, 0, 0)), (0.76, (1, 1, 1))])
    col = g.mix(g.math('MULTIPLY', soil.outputs['Color'], 0.6), col, (0.11, 0.07, 0.04))
    h = g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', 1.0, gapv), 0.6), g.math('MULTIPLY', fine.outputs['Fac'], 0.4))
    g.link(col, out.inputs['Color']); g.link(g.math('ADD', 0.8, g.math('MULTIPLY', mid.outputs['Fac'], 0.15)), out.inputs['Roughness'])
    g.link(h, out.inputs['Height'])

def build_soil():
    t, g, v, w, out = _group('PG Ground soil')
    big = g.noise(v, w, 1.2, 5, 0.55); clod = g.noise(v, w, 9.0, 8, 0.7, 0.4)
    crack = g.voronoi(v, w, 4.0, 'DISTANCE_TO_EDGE', 1.0); peb = g.voronoi(v, w, 22.0, 'F1', 1.0)
    base = g.ramp(big.outputs['Fac'], [(0.3, (0.14, 0.075, 0.04)), (0.55, (0.21, 0.115, 0.062)), (0.8, (0.27, 0.17, 0.10))])
    col = g.mix(g.math('MULTIPLY', clod.outputs['Fac'], 0.7), base.outputs['Color'], (0.10, 0.06, 0.035), 'MULTIPLY')
    cr = g.math('SUBTRACT', 1.0, g.math('MULTIPLY', crack.outputs['Distance'], 40.0), True)
    col = g.mix(g.math('MULTIPLY', cr, 0.2), col, (0.07, 0.04, 0.025))
    stone = g.math('LESS_THAN', peb.outputs['Distance'], 0.22)
    pc = g.ramp(peb.outputs['Color'], [(0.0, (0.20, 0.18, 0.16)), (0.5, (0.30, 0.27, 0.23)), (1.0, (0.16, 0.12, 0.09))])
    col = g.mix(g.math('MULTIPLY', stone, g.math('GREATER_THAN', g.noise(v, w, 3.0, 2, 0.5).outputs['Fac'], 0.52)), col, pc.outputs['Color'])
    h = g.math('SUBTRACT', g.math('ADD', g.math('MULTIPLY', clod.outputs['Fac'], 0.6), g.math('MULTIPLY', stone, 0.3)), g.math('MULTIPLY', cr, 0.3))
    g.link(col, out.inputs['Color']); g.link(g.math('ADD', 0.84, g.math('MULTIPLY', clod.outputs['Fac'], 0.12)), out.inputs['Roughness'])
    g.link(h, out.inputs['Height'])

def build_rock():
    # weathered grey gneiss as it shows through thin soil on the valley's hillsides. No Voronoi cells: their closed
    # outlines read as drawn tiles (Dec 20 review). Real outcrops crack along a few long joints that wander, branch
    # and die out, and are mottled by weathering, iron stains, dust and lichen; that is what this builds, from noise.
    # (A crack is where a warped noise crosses its middle value: an open, wandering line, not the outline of a cell.)
    t, g, v, w, out = _group('PG Ground rock')
    warp = g.noise(v, w, 0.35, 3, 0.5)                                    # warp everything a little: no straight lines
    wv = g.node('ShaderNodeVectorMath', operation='MULTIPLY_ADD')
    g.link(warp.outputs['Color'], wv.inputs[0]); wv.inputs[1].default_value = (1.2, 1.2, 1.2); g.link(v, wv.inputs[2])
    vw = wv.outputs[0]
    body = g.noise(vw, w, 0.3, 6, 0.6)                                     # lighter and darker faces of the slabs
    fine = g.noise(vw, w, 6.0, 8, 0.65, 0.3)                               # grain of the stone
    stain = g.noise(v, w, 1.1, 4, 0.6)
    def crack(scale, width, gate_lo, gate_hi, gate_scale):
        n = g.noise(vw, w, scale, 3, 0.55, 0.4)
        d = g.math('ABSOLUTE', g.math('SUBTRACT', n.outputs['Fac'], 0.5))
        line = g.ramp(d, [(0.0, (1, 1, 1)), (width, (0, 0, 0))])
        gate = g.ramp(g.noise(v, w, gate_scale, 2, 0.5).outputs['Fac'], [(gate_lo, (0, 0, 0)), (gate_hi, (1, 1, 1))])
        return g.math('MULTIPLY', line.outputs['Color'], gate.outputs['Color'])   # lines that fade out here and there
    joints = crack(0.45, 0.012, 0.42, 0.55, 0.5)
    hair = crack(1.8, 0.006, 0.5, 0.62, 1.3)
    base = g.ramp(body.outputs['Fac'], [(0.38, (0.058, 0.054, 0.049)), (0.5, (0.092, 0.085, 0.076)), (0.63, (0.145, 0.135, 0.12))])
    grain = g.ramp(fine.outputs['Fac'], [(0.38, (0.72, 0.72, 0.72)), (0.5, (1.0, 1.0, 1.0)), (0.62, (1.25, 1.24, 1.2))])
    col = g.mix(1.0, base.outputs['Color'], grain.outputs['Color'], 'MULTIPLY')
    rust = g.ramp(stain.outputs['Fac'], [(0.55, (0, 0, 0)), (0.66, (1, 1, 1))])        # iron staining (gneiss weathers brown)
    col = g.mix(g.math('MULTIPLY', rust.outputs['Color'], 0.3), col, (0.12, 0.08, 0.052))
    lich = g.ramp(g.noise(v, w, 2.6, 5, 0.6).outputs['Fac'], [(0.6, (0, 0, 0)), (0.66, (1, 1, 1))])
    col = g.mix(g.math('MULTIPLY', lich.outputs['Color'], 0.35), col, (0.13, 0.13, 0.09))
    col = g.mix(g.math('MULTIPLY', joints, 0.7), col, (0.03, 0.028, 0.025))
    col = g.mix(g.math('MULTIPLY', hair, 0.4), col, (0.05, 0.046, 0.042))
    # height: broad lumps of the slabs and the grain, joints sunk in, hairlines barely
    h = g.math('ADD', g.math('MULTIPLY', body.outputs['Fac'], 1.4), g.math('MULTIPLY', fine.outputs['Fac'], 0.35))
    h = g.math('SUBTRACT', h, g.math('ADD', g.math('MULTIPLY', joints, 0.12), g.math('MULTIPLY', hair, 0.03)))
    g.link(col, out.inputs['Color']); g.link(g.math('ADD', 0.62, g.math('MULTIPLY', fine.outputs['Fac'], 0.3)), out.inputs['Roughness'])
    g.link(h, out.inputs['Height'])

def build_gravel():
    t, g, v, w, out = _group('PG Ground gravel')
    s1 = g.voronoi(v, w, 9.0, 'F1', 0.9); e1 = g.voronoi(v, w, 9.0, 'DISTANCE_TO_EDGE', 0.9)
    s2 = g.voronoi(v, w, 23.0, 'F1', 1.0); e2 = g.voronoi(v, w, 23.0, 'DISTANCE_TO_EDGE', 1.0)
    tint = g.noise(v, w, 0.6, 3, 0.5)
    # each stone gets its own colour from its cell
    c1 = g.ramp(s1.outputs['Color'],
                [(0.0, (0.14, 0.13, 0.12)), (0.35, (0.21, 0.195, 0.175)), (0.6, (0.12, 0.10, 0.08)), (0.85, (0.25, 0.23, 0.20)), (1.0, (0.17, 0.14, 0.11))])
    c2 = g.ramp(s2.outputs['Color'], [(0.0, (0.18, 0.17, 0.15)), (0.5, (0.11, 0.10, 0.085)), (1.0, (0.23, 0.21, 0.18))])
    big = g.math('POWER', g.math('MULTIPLY', e1.outputs['Distance'], 7.0, True), 0.5)
    small = g.math('POWER', g.math('MULTIPLY', e2.outputs['Distance'], 9.0, True), 0.5)
    choose = g.math('GREATER_THAN', big, g.math('MULTIPLY', small, 0.8))
    col = g.mix(choose, c2.outputs['Color'], c1.outputs['Color'])
    gap = g.math('SUBTRACT', 1.0, g.math('MAXIMUM', big, small))
    col = g.mix(g.math('MULTIPLY', g.math('POWER', gap, 3.0), 0.8), col, (0.05, 0.045, 0.04))
    col = g.mix(g.math('MULTIPLY', tint.outputs['Fac'], 0.3), col, (0.25, 0.22, 0.17), 'OVERLAY')
    h = g.math('MAXIMUM', big, g.math('MULTIPLY', small, 0.8))
    g.link(col, out.inputs['Color']); g.link(g.math('ADD', 0.6, g.math('MULTIPLY', gap, 0.3)), out.inputs['Roughness'])
    g.link(h, out.inputs['Height'])

def build_city():
    # packed dusty ground of an old Newar town: dust, worn brick and tile bits, a few cobbles
    t, g, v, w, out = _group('PG Ground city')
    big = g.noise(v, w, 1.0, 5, 0.55); fine = g.noise(v, w, 14.0, 8, 0.65)
    frag = g.voronoi(v, w, 9.0, 'F1', 1.0); cob = g.voronoi(v, w, 3.0, 'DISTANCE_TO_EDGE', 0.8)
    base = g.ramp(big.outputs['Fac'], [(0.3, (0.19, 0.14, 0.095)), (0.6, (0.27, 0.20, 0.135)), (0.8, (0.33, 0.26, 0.18))])
    col = g.mix(g.math('MULTIPLY', fine.outputs['Fac'], 0.6), base.outputs['Color'], (0.12, 0.09, 0.06), 'MULTIPLY')
    isfrag = g.math('LESS_THAN', frag.outputs['Distance'], 0.24)
    fragcol = g.ramp(frag.outputs['Color'], [(0.0, (0.30, 0.09, 0.05)), (0.4, (0.40, 0.15, 0.08)), (0.7, (0.24, 0.21, 0.18)), (1.0, (0.28, 0.10, 0.06))])
    col = g.mix(g.math('MULTIPLY', isfrag, 0.9), col, fragcol.outputs['Color'])
    edge = g.math('SUBTRACT', 1.0, g.math('MULTIPLY', cob.outputs['Distance'], 30.0), True)
    paved = g.ramp(g.noise(v, w, 0.7, 3, 0.5).outputs['Fac'], [(0.55, (0, 0, 0)), (0.62, (1, 1, 1))])
    col = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', edge, paved.outputs['Color']), 0.6), col, (0.07, 0.055, 0.04))
    h = g.math('SUBTRACT', g.math('ADD', g.math('MULTIPLY', fine.outputs['Fac'], 0.5), g.math('MULTIPLY', isfrag, 0.4)),
               g.math('MULTIPLY', g.math('MULTIPLY', edge, paved.outputs['Color']), 0.3))
    g.link(col, out.inputs['Color']); g.link(g.math('ADD', 0.82, g.math('MULTIPLY', fine.outputs['Fac'], 0.14)), out.inputs['Roughness'])
    g.link(h, out.inputs['Height'])

BUILDERS = {'grass': build_grass, 'soil': build_soil, 'rock': build_rock, 'gravel': build_gravel, 'city': build_city}

def build_all():
    for f in BUILDERS.values(): f()

# ---------------------------------------------------------------- bake to seamless textures
def _bake_material(name, tile_m, channel):
    """A material for the bake plane: UV square -> 4D torus (circumference = tile size) -> ground group -> emission."""
    m = bpy.data.materials.get('PG bake') or bpy.data.materials.new('PG bake')
    m.use_nodes = True; t = m.node_tree; t.nodes.clear(); g = G(t)
    uv = g.node('ShaderNodeTexCoord'); sep = g.node('ShaderNodeSeparateXYZ'); g.link(uv.outputs['UV'], sep.inputs[0])
    R = tile_m / (2 * math.pi)
    def circ(a, fn):
        x = g.math('MULTIPLY', a, 2 * math.pi); return g.math('MULTIPLY', g.math(fn, x), R)
    cx, sx = circ(sep.outputs['X'], 'COSINE'), circ(sep.outputs['X'], 'SINE')
    cy, sy = circ(sep.outputs['Y'], 'COSINE'), circ(sep.outputs['Y'], 'SINE')
    comb = g.node('ShaderNodeCombineXYZ'); g.link(cx, comb.inputs[0]); g.link(sx, comb.inputs[1]); g.link(cy, comb.inputs[2])
    grp = g.node('ShaderNodeGroup'); grp.node_tree = bpy.data.node_groups['PG Ground ' + name]
    g.link(comb.outputs[0], grp.inputs['Vector']); g.link(sy, grp.inputs['W'])
    em = g.node('ShaderNodeEmission'); o = g.node('ShaderNodeOutputMaterial')
    g.link(grp.outputs[channel], em.inputs['Color']); g.link(em.outputs[0], o.inputs['Surface'])
    return m

def bake_ground(name, size, out_dir):
    """Bakes colour, roughness and height of one ground; writes <name>_albedo.png (RGB colour, A roughness)
    and <name>_normal.png (RG normal, B height, A ambient occlusion from height). Returns the arrays."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; sc.cycles.bake_type = 'EMIT'
    if 'PG bake plane' not in bpy.data.objects:
        bpy.ops.mesh.primitive_plane_add(size=1)
        bpy.context.active_object.name = 'PG bake plane'
    ob = bpy.data.objects['PG bake plane']
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    res = {}
    for ch in ('Color', 'Roughness', 'Height'):
        img = bpy.data.images.new('pgbake', size, size, float_buffer=True, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        m = _bake_material(name, TILE_M[name], ch)
        ob.data.materials.clear(); ob.data.materials.append(m)
        tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img; m.node_tree.nodes.active = tex
        bpy.ops.object.bake(type='EMIT', margin=0)
        a = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)[:, :, :3]
        res[ch] = a
        bpy.data.images.remove(img)
    col = np.clip(res['Color'], 0, 1)
    rough = np.clip(res['Roughness'][:, :, 0], 0, 1)
    h = res['Height'][:, :, 0]; h = (h - h.min()) / max(h.max() - h.min(), 1e-6)
    # normal from the height, wrapping round the edges (the texture tiles); bump depth in texels
    depth = DEPTH.get(name, 3.0) * size / 1024
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * depth
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * depth
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    blur = h.copy()
    for _ in range(6): blur = (np.roll(blur, 1, 0) + np.roll(blur, -1, 0) + np.roll(blur, 1, 1) + np.roll(blur, -1, 1) + blur) / 5
    ao = np.clip(1 - np.clip(blur - h, 0, 1) * 3.5, 0.3, 1)
    srgb = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.power(col, 1 / 2.4) - 0.055)
    albedo = np.dstack([srgb, rough]); normal = np.dstack([n[:, :, 0] * 0.5 + 0.5, n[:, :, 1] * 0.5 + 0.5, h, ao])
    from PIL import Image
    os.makedirs(out_dir, exist_ok=True)
    for arr, nm in ((albedo, 'albedo'), (normal, 'normal')):
        Image.fromarray((np.clip(arr[::-1], 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(out_dir, f'{name}_{nm}.png'))
    return {'albedo': albedo, 'normal': normal, 'linear': col}
