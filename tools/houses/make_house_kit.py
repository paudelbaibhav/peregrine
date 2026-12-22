# The Newari house kit, made in Blender (as a Python module: pip install bpy==5.3.1, pillow, numpy).
#
#   python -I tools/houses/make_house_kit.py [--lattice-only] [--render NAME]
#
# 1. Bakes the carved lattice of the tikijhya windows: a criss-cross of thin wooden slats, modelled in full and baked
#    (Cycles, selected-to-active) onto a flat tile: colour, normal and a cut-out mask -> the project folder, game-map/houses/src/lattice_*.png (a build input, not in the repo).
#    On screen a lattice window is then two triangles that still look carved.
# 2. Builds every house in houses/kit.json from the same pieces: stone step, brick walls, wooden floor bands with a
#    carved frieze, lattice windows with "eared" lintels, a projecting bay window (sanjhyal), three-part windows,
#    plank doors and shop shutters, a tile roof with deep eaves on angled carved struts (tunala); or, for the 2000s
#    concrete houses, a flat roof with a parapet and a black water tank.
#    Each house twice: near (full detail) and far (walls, roof and flat windows only).
#    -> houses/houses.glb, houses/houses.json (sizes, triangles)
#
# Materials are only names ("slot_W" ...): the game paints each slot from one texture array (housemat.js), so the
# whole city draws with one material. UVs are in metres (texture units = metres / tile, as the road and terrain).
# Axes: Blender x along the front, -y toward the road, z up; glTF turns that into x, y up, +z toward the road.
# The front of the stone step is y = 0: it stands on the wall line the car collides with.
import os, sys, json, math
import bpy, bmesh
from mathutils import Vector, Matrix

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
argv = sys.argv[1:]
OUT = os.path.join(root, 'houses')
SRC = '/mnt/project-files/game-map/houses/src'   # the baked lattice (a build input, kept out of the repo)
KIT = json.load(open(os.path.join(OUT, 'kit.json')))
TEX2K = '/mnt/project-files/game-map/textures-2k'

# texture tile sizes (m) per slot's texture: must match housemat.js (it reads them from houses.json)
TILE = {'W': 2.2, 'T': 3.0, 'D': 1.5, 'P': 1.6, 'R': 2.0, 'S': 2.0, 'L': 0.5, 'K': 4.0, 'F': 2.0, 'G': 1.0, 'U': 2.5}
# U: a later concrete storey built on top of an old brick house (rendered and painted, housemat.js), the commonest
# sight in 2000s Bhaktapur and Kathmandu: old brick below, a newer floor or two above
SLOTS = list(TILE.keys())
# where the carved wood band runs in the wood_inlaid_stone_wall set (fraction of the texture's height, from the bottom)
FRIEZE_V = (0.43, 0.60)

FACADE = 0.45      # m from the step's front to the front wall
PLINTH = 0.35      # m: the stone step / raised floor
GROUND = 2.4       # ground floor height (above the step)
UPPER = 2.3        # middle floors
TOP = 2.0          # top floor under the eaves
EAVE = 1.15        # m the eaves reach out past the front wall
PITCH = math.radians(28)
FOOT = -2.5        # walls reach this far under floor level, so slopes never show a gap


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- 1. the carved lattice, baked
def bake_lattice(size=1024, tile=TILE['L']):
    clean()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.device = 'CPU'
    # the flat tile that receives the bake
    bpy.ops.mesh.primitive_plane_add(size=tile, location=(tile / 2, tile / 2, 0))
    plane = bpy.context.active_object; plane.name = 'tile'
    # the slats: two layers of diagonal slats, half-lapped (one sits a little higher), bevelled edges
    s = tile / 4                           # spacing along x of the diagonal lines: 4 per tile, so it repeats
    wood = bpy.data.materials.new('wood'); wood.use_nodes = True
    nt = wood.node_tree; bsdf = nt.nodes['Principled BSDF']
    img = bpy.data.images.load(os.path.join(TEX2K, 'rough_wood_diff_2k.jpg'))
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (4, 4, 4)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ti.inputs['Vector'])
    dark = nt.nodes.new('ShaderNodeMixRGB'); dark.blend_type = 'MULTIPLY'; dark.inputs['Fac'].default_value = 1
    dark.inputs['Color2'].default_value = (0.42, 0.30, 0.22, 1)       # oiled dark sal wood
    nt.links.new(ti.outputs['Color'], dark.inputs['Color1']); nt.links.new(dark.outputs['Color'], bsdf.inputs['Base Color'])
    slats = []
    for direction, z in ((1, 0.012), (-1, 0.024)):
        for k in range(-6, 11):
            c = k * s
            bpy.ops.mesh.primitive_cube_add(size=1)
            o = bpy.context.active_object
            o.scale = (tile * 3, 0.022, 0.024)
            # line x + y = c (direction 1) or x - y = c (direction -1), through the tile
            o.rotation_euler = (0, 0, -math.pi / 4 * direction)
            o.location = (c / 2 + tile / 2 * (1 if direction < 0 else 0), c / 2 * direction + (tile / 2 if direction < 0 else 0), z)
            if direction > 0: o.location = (c / 2, c / 2, z)
            else: o.location = (tile / 2 + c / 2, tile / 2 - c / 2, z)
            bev = o.modifiers.new('bev', 'BEVEL'); bev.width = 0.004; bev.segments = 2
            o.data.materials.append(wood); slats.append(o)
    # a carved rosette where the slats cross every other time (a dot of extra relief)
    for i in range(4):
        for j in range(4):
            if (i + j) % 2: continue
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.016, segments=12, ring_count=6, location=(i * s + s / 2, j * s + s / 2, 0.03))
            o = bpy.context.active_object; o.scale.z = 0.5; o.data.materials.append(wood); slats.append(o)
    # bake targets
    pm = bpy.data.materials.new('tile'); pm.use_nodes = True; plane.data.materials.append(pm)
    def bake(kind, fill, colorspace='sRGB'):
        im = bpy.data.images.new(kind, size, size, alpha=False, float_buffer=False)
        im.generated_color = fill; im.colorspace_settings.name = colorspace
        node = pm.node_tree.nodes.new('ShaderNodeTexImage'); node.image = im
        for n in pm.node_tree.nodes: n.select = False
        node.select = True; pm.node_tree.nodes.active = node
        bpy.ops.object.select_all(action='DESELECT')
        for o in slats: o.select_set(True)
        plane.select_set(True); bpy.context.view_layer.objects.active = plane
        args = dict(use_selected_to_active=True, cage_extrusion=0.08, max_ray_distance=0.2, margin=0)
        if kind == 'diffuse': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, **args)
        elif kind == 'normal': bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', **args)
        else: bpy.ops.object.bake(type='EMIT', **args)
        im.filepath_raw = os.path.join(SRC, f'lattice_{kind}.png'); im.file_format = 'PNG'; im.save()
        pm.node_tree.nodes.remove(node)
    bake('diffuse', (0.02, 0.015, 0.01, 1))
    bake('normal', (0.5, 0.5, 1, 1), 'Non-Color')
    # cut-out mask: slats glow white, everything the rays miss stays black
    bsdf.inputs['Emission Color'].default_value = (1, 1, 1, 1); bsdf.inputs['Emission Strength'].default_value = 1
    bake('mask', (0, 0, 0, 1), 'Non-Color')
    print('lattice baked ->', SRC)


# ---------------------------------------------------------------- 2. the houses
class Mesh:
    """Collects faces with a slot (material) and metre UVs."""
    def __init__(self):
        self.bm = bmesh.new(); self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.openings, self.fronts, self.holes = [], [], []

    # Openings (Dec 22): a window, door or shop front is not a black sheet any more. Its place is written down for the game
    # (houses.json, "openings"), which builds the glass, curtains, shutters and the room behind it house by house (windows.js), and
    # where it is cut (deep > 0) the wall gets a real hole with sides `deep` metres deep.
    # p: the lower left corner as you face it, in the game's axes (x, up, toward the road); t: along its width, on the ground plan.
    def opening(self, kind, x0, x1, z0, z1, y, deep=0.0, far=False, slot='W', sill=None, **more):
        self.openings.append({'k': kind, 'p': [round(x0, 3), round(z0, 3), round(-y, 3)], 't': [1, 0], 'w': round(x1 - x0, 3), 'h': round(z1 - z0, 3), 'd': deep, **more})
        if far or not deep: return
        self.holes.append((x0, x1, z0, z1, y)); y1 = y + deep
        self.face([(x0, y, z0), (x0, y1, z0), (x0, y1, z1), (x0, y, z1)], slot); self.face([(x1, y1, z0), (x1, y, z0), (x1, y, z1), (x1, y1, z1)], slot)
        self.face([(x0, y1, z1), (x1, y1, z1), (x1, y, z1), (x0, y, z1)], slot); self.face([(x0, y, z0), (x1, y, z0), (x1, y1, z0), (x0, y1, z0)], sill or slot)

    def front(self, x0, x1, z0, z1, y, slot): self.fronts.append((x0, x1, z0, z1, y, slot))      # a stretch of front wall, holes and all: cut() makes it

    def cut(self):
        for x0, x1, z0, z1, y, slot in self.fronts:
            hs = [(max(a, x0 + .02), min(b, x1 - .02), max(c, z0), min(d, z1)) for a, b, c, d, yy in self.holes if abs(yy - y) < 1e-4 and b > x0 and a < x1 and d > z0 + .01 and c < z1 - .01]
            if not hs: self.quad_y(x0, x1, z0, z1, y, slot); continue
            xs = sorted({x0, x1, *(round(v, 4) for h in hs for v in h[:2])}); zs = sorted({z0, z1, *(round(v, 4) for h in hs for v in h[2:])})
            # rows between the holes' edges; in each row the wall from hole to hole (split at every edge, so no crack can show)
            for za, zb in zip(zs, zs[1:]):
                for xa, xb in zip(xs, xs[1:]):
                    cx, cz = (xa + xb) / 2, (za + zb) / 2
                    if not any(a < cx < b and c < cz < d for a, b, c, d in hs): self.quad_y(xa, xb, za, zb, y, slot)

    def face(self, pts, slot, uvs=None):
        vs = [self.bm.verts.new(Vector(p)) for p in pts]
        f = self.bm.faces.new(vs); f.material_index = SLOTS.index(slot)
        if uvs is None:      # project on the face's main axis, in metres
            n = Vector(f.normal if f.normal.length > 0 else (0, 0, 1)); f.normal_update(); n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            uvs = [((p[1] if ax == 0 else p[0]), (p[1] if ax == 2 else p[2])) for p in pts]
        for l, (u, v) in zip(f.loops, uvs): l[self.uv].uv = (u, v)
        return f

    def box(self, x0, x1, y0, y1, z0, z1, slot, skip=(), slots=None, mat=None):
        P = lambda x, y, z: tuple(mat @ Vector((x, y, z))) if mat else (x, y, z)
        F = {  # outward, counter-clockwise seen from outside
            'ymin': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            'ymax': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            'xmin': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            'xmax': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
            'zmax': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            'zmin': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
        }
        for k, pts in F.items():
            if k in skip: continue
            sl = (slots or {}).get(k, slot)
            if mat is None: self.face(pts, sl)
            else:   # a turned box (struts): UVs from its own axes
                uvs = [((p[1] if k in ('xmin', 'xmax') else p[0]), (p[1] if k in ('zmin', 'zmax') else p[2])) for p in pts]
                self.face([P(*p) for p in pts], sl, uvs)

    def quad_y(self, x0, x1, z0, z1, y, slot, uvs=None):     # a flat panel facing the road (-y)
        return self.face([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], slot, uvs)

    def tris(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)


def frieze_uv(x0, x1, z0, z1):
    t = TILE['F'] * 1.0
    v0, v1 = FRIEZE_V[0] * t, FRIEZE_V[1] * t
    return [(x0, v0), (x1, v0), (x1, v1), (x0, v1)]


def window(m, cx, z0, w, h, far, kind='tiki', f=FACADE, surround='T'):
    """A Newari window on the front wall: dark interior, carved lattice, heavy frame, lintel and sill with 'ears'.
    f: the wall's front line (y); surround: the slot of a plain window's surround."""
    x0, x1, z1 = cx - w / 2, cx + w / 2, z0 + h
    m.opening('win' if kind == 'plain' else kind, x0, x1, z0, z1, f, 0.13 if kind == 'plain' else 0.0, far, surround if surround == 'U' else 'W', surround)
    if kind != 'plain': m.quad_y(x0, x1, z0, z1, f - 0.03, 'L')
    if far: return
    fw, fd = 0.1, 0.12            # frame width and how far it stands out
    if kind == 'plain':           # 2000s: plaster surround and a glazing bar
        st = surround
        m.box(x0 - 0.12, x1 + 0.12, f - 0.05, f, z0 - 0.12, z0, st); m.box(x0 - 0.12, x1 + 0.12, f - 0.05, f, z1, z1 + 0.15, st)
        m.box(x0 - 0.12, x0, f - 0.05, f, z0, z1, st, skip=('zmin', 'zmax')); m.box(x1, x1 + 0.12, f - 0.05, f, z0, z1, st, skip=('zmin', 'zmax'))
        return
    m.box(x0 - fw, x0, f - fd, f, z0, z1, 'D', skip=('ymax', 'zmin', 'zmax'))
    m.box(x1, x1 + fw, f - fd, f, z0, z1, 'D', skip=('ymax', 'zmin', 'zmax'))
    ear = 0.22
    m.box(x0 - fw - ear, x1 + fw + ear, f - fd - 0.03, f, z1, z1 + 0.16, 'D', skip=('ymax',))          # lintel with ears
    m.box(x0 - fw - ear * 0.6, x1 + fw + ear * 0.6, f - fd - 0.03, f, z0 - 0.12, z0, 'D', skip=('ymax',))   # sill
    m.box(x0 - fw, x1 + fw, f - fd - 0.05, f - fd - 0.03, z1 + 0.16, z1 + 0.34, 'F', skip=('ymax', 'zmin'))   # carved head panel
    if kind == 'three':           # two carved posts split it in three
        for px in (x0 + w / 3, x0 + 2 * w / 3):
            m.box(px - 0.06, px + 0.06, f - fd, f, z0, z1, 'D', skip=('ymax', 'zmin', 'zmax'))


def bay(m, cx, z0, w, h, far):
    """The sanjhyal: a wide window box that stands out from the wall, lattice on its front and sides."""
    f, out = FACADE, 0.5
    x0, x1, z1, y0 = cx - w / 2, cx + w / 2, z0 + h, FACADE - out
    if far:
        m.box(x0, x1, y0, f, z0, z1, 'L', skip=('ymax',), slots={'zmin': 'D', 'zmax': 'D'}); return
    m.opening('bay', x0, x1, z0, z1, y0 + 0.04)
    for x, t in ((x0 + 0.03, -1), (x1 - 0.03, 1)): m.openings.append({'k': 'bayside', 'p': [round(x, 3), round(z0, 3), round(-(f if t < 0 else y0 + 0.04), 3)], 't': [0, -t], 'w': round(out - 0.04, 3), 'h': round(h, 3), 'd': 0.0})
    m.quad_y(x0, x1, z0, z1, y0, 'L')
    m.face([(x0, f, z0), (x0, y0, z0), (x0, y0, z1), (x0, f, z1)], 'L')
    m.face([(x1, y0, z0), (x1, f, z0), (x1, f, z1), (x1, y0, z1)], 'L')
    for px in (x0, x0 + w / 3, x0 + 2 * w / 3, x1):          # posts
        m.box(px - 0.06, px + 0.06, y0 - 0.04, y0 + 0.08, z0, z1, 'D', skip=('zmin', 'zmax', 'ymax'))
    m.box(x0 - 0.2, x1 + 0.2, y0 - 0.15, f, z1, z1 + 0.12, 'D', skip=('ymax',))      # the little roof over it
    m.box(x0 - 0.1, x1 + 0.1, y0 - 0.08, f, z0 - 0.2, z0, 'D', skip=('ymax',))        # its sill
    m.box(x0, x1, y0 - 0.1, y0 - 0.08, z0 - 0.45, z0 - 0.2, 'F', skip=('ymax', 'zmax'))   # carved apron under it


def balcony(m, x0, x1, z, f, far, kind='wood', top=99, slot='W'):
    """A balcony in front of an upper floor at height z (its floor), from x0 to x1: a slab reaching toward the road and
    a railing. kind 'wood': the old way, carved posts and rails in dark wood on wooden joists; 'concrete': a 2000s slab
    with a solid parapet, rendered like the walls. Behind it, a plank door into the room."""
    out = 0.85 if kind == 'wood' else 1.05
    y0 = f - out
    if far:
        m.box(x0, x1, y0, f, z - 0.15, z + (0.9 if kind == 'wood' else 1.0), 'D' if kind == 'wood' else 'T', skip=('ymax',))
    # the door behind it, and the rail (cloths are hung over it to air)
    cx = (x0 + x1) / 2; m.opening('bdoor', cx - 0.45, cx + 0.45, z, z + min(1.95, top - z), f, 0.1, far, slot)
    m.opening('rail', x0 + 0.1, x1 - 0.1, z + 0.1, z + (0.97 if kind == 'wood' else 1.05), y0 - (0.0 if kind == 'wood' else 0.02), wood=kind == 'wood')
    if far: return
    if kind == 'wood':
        m.box(x0, x1, y0, f, z - 0.16, z, 'P', skip=('ymax',))                                  # plank floor
        for jx in [x0 + 0.1 + k * (x1 - x0 - 0.2) / max(1, round((x1 - x0) / 0.9)) for k in range(round((x1 - x0) / 0.9) + 1)]:
            m.box(jx - 0.05, jx + 0.05, y0 + 0.05, f, z - 0.34, z - 0.16, 'D', skip=('ymax',))   # joists under it
        npost = max(2, round((x1 - x0) / 1.1) + 1)
        for k in range(npost):
            px = x0 + 0.05 + k * (x1 - x0 - 0.1) / (npost - 1)
            m.box(px - 0.05, px + 0.05, y0, y0 + 0.1, z, z + 0.95, 'D', skip=('zmin',))
        m.box(x0, x1, y0, y0 + 0.1, z + 0.88, z + 0.98, 'D')                                     # top rail
        m.box(x0, x1, y0 + 0.01, y0 + 0.08, z + 0.3, z + 0.36, 'D', skip=('zmin',))            # lower rail
        for sx, sg in ((x0, -1), (x1, 1)):                                                       # side rails
            m.box(sx - 0.05, sx + 0.05, y0, f, z + 0.88, z + 0.98, 'D', skip=('ymax',))
        # a carved panel between the rails: the lattice tile (the eye reads it as a carved balustrade)
        m.quad_y(x0 + 0.1, x1 - 0.1, z + 0.36, z + 0.88, y0 + 0.04, 'L')
    else:
        m.box(x0, x1, y0, f, z - 0.15, z, 'T', skip=('ymax',))                                  # slab
        m.box(x0, x1, y0, y0 + 0.1, z, z + 1.0, 'U', skip=('zmin',))                            # parapet front
        for sx in (x0, x1 - 0.1):
            m.box(sx, sx + 0.1, y0 + 0.1, f, z, z + 1.0, 'U', skip=('zmin', 'ymax'))            # parapet sides
        m.box(x0 - 0.02, x1 + 0.02, y0 - 0.02, y0 + 0.12, z + 1.0, z + 1.06, 'T', skip=('zmin',))   # coping


def house(v, far=False):
    m = Mesh()
    w, D, n = v['width'], KIT['depth'], v['storeys']
    hw, f = w / 2, FACADE
    modern = v['roof'] == 'flat'
    added = v.get('added', 0)                      # top storeys added later in concrete (an old house built on)
    flat = modern or added > 0
    # storey heights: ground, the middle floors, the top floor under the eaves (each house its own, a few cm apart)
    hs = v.get('hs') or ([GROUND] + [UPPER] * max(0, n - 2) + ([TOP] if n > 1 else []))
    floors = [PLINTH]
    for h in hs[:-1]: floors.append(floors[-1] + h)
    H = PLINTH + sum(hs)
    zA = floors[n - added] if added else H         # where the later concrete starts
    ov = v.get('overhang', 0) if modern else 0     # a 2000s house: the upper floors jut out over the ground floor
    fu = f - ov                                    # the upper floors' front line
    # the stone step and the walls (sides and back, front): brick up to zA, the later concrete above
    m.box(-hw, hw, 0, f + 0.05, FOOT, PLINTH, 'S', skip=('zmin', 'ymax'))
    m.box(-hw, hw, f, D, FOOT, zA, 'W', skip=('zmin', 'zmax', 'ymin'))
    if zA < H: m.box(-hw, hw, f, D, zA, H, 'U', skip=('zmin', 'zmax', 'ymin'))
    if ov > 0:
        m.front(-hw, hw, PLINTH, floors[1], f, 'W')
        m.box(-hw, hw, fu, f, floors[1] - 0.18, H, 'W', skip=('ymax', 'ymin')); m.front(-hw, hw, floors[1] - 0.18, H, fu, 'W')      # the jutting upper floors (their own front)
    else:
        m.front(-hw, hw, PLINTH, zA, f, 'W')
        if zA < H: m.front(-hw, hw, zA, H, f, 'U')
    # floor bands: a wooden beam and a carved frieze between ground and first floor, plain beams higher up
    for k, z in enumerate(floors[1:]):
        fk = fu if ov > 0 else f
        concrete = modern or z >= zA - 0.01
        if far: m.quad_y(-hw, hw, z - 0.1, z + 0.1, fk - 0.01, 'T' if concrete else 'D'); continue
        if concrete:
            m.box(-hw, hw, fk - 0.14, fk, z - 0.12, z + 0.06, 'T', skip=('ymax', 'xmin', 'xmax'))   # concrete slab edge
            continue
        m.box(-hw, hw, f - 0.09, f, z - 0.1, z + 0.08, 'D', skip=('ymax', 'xmin', 'xmax'))
        if k == 0: m.box(-hw, hw, f - 0.06, f, z + 0.08, z + 0.32, 'F', skip=('ymax', 'xmin', 'xmax'))
    # ground floor
    g0, g1 = PLINTH, PLINTH + hs[0] - 0.2
    dx = v.get('door', 0) * max(0, hw - 1.3)       # the door: in the middle, or toward one end
    if v['ground'] == 'door':
        x0, x1 = dx - 0.5, dx + 0.5
        m.opening('door', x0, x1, g0, g0 + 2.0, f, 0.1, far, 'D', 'S')
        if not far:
            m.box(x0 - 0.12, x0, f - 0.12, f, g0, g0 + 2.0, 'D', skip=('ymax', 'zmin', 'zmax'))
            m.box(x1, x1 + 0.12, f - 0.12, f, g0, g0 + 2.0, 'D', skip=('ymax', 'zmin', 'zmax'))
            m.box(x0 - 0.4, x1 + 0.4, f - 0.15, f, g0 + 2.0, g0 + 2.18, 'D', skip=('ymax',))
        for cx in (-hw * 0.6, hw * 0.6):
            if hw > 1.6 and abs(cx - dx) > 1.2: window(m, cx, g0 + 1.0, 0.55, 0.7, far, 'plain' if modern else 'tiki')
    else:
        # shop fronts: bays of at most ~2.1 m between brick piers; some open (dark inside, a plank counter),
        # some with their shutters down. A shop2 front has a door in the middle.
        span0, span1 = -hw + 0.45, hw - 0.45
        parts = [(span0, span1)] if v['ground'] == 'shop' else [(span0, -0.65), (0.65, span1)]
        bays = []
        for p0, p1 in parts:
            nb = max(1, math.ceil((p1 - p0 + 0.4) / 2.5)); bw = (p1 - p0 - 0.4 * (nb - 1)) / nb
            bays += [(p0 + i * (bw + 0.4), p0 + i * (bw + 0.4) + bw) for i in range(nb)]
        if v['ground'] == 'shop2':
            m.opening('sdoor', -0.45, 0.45, g0, g0 + 1.95, f, 0.1, far, 'D', 'S')
            if not far:
                m.box(-0.57, -0.45, f - 0.12, f, g0, g0 + 1.95, 'D', skip=('ymax', 'zmin', 'zmax')); m.box(0.45, 0.57, f - 0.12, f, g0, g0 + 1.95, 'D', skip=('ymax', 'zmin', 'zmax'))
                m.box(-0.85, 0.85, f - 0.15, f, g0 + 1.95, g0 + 2.12, 'D', skip=('ymax',))
        for bi, (x0, x1) in enumerate(bays):
            top = g0 + 2.0
            m.opening('shop', x0, x1, g0, top, f, 0.16, far, 'D', 'S', bay=bi, modern=modern)
            if far: continue
            m.box(x0 - 0.1, x0, f - 0.14, f, g0, top, 'D', skip=('ymax', 'zmin', 'zmax'))
            m.box(x1, x1 + 0.1, f - 0.14, f, g0, top, 'D', skip=('ymax', 'zmin', 'zmax'))
            m.box(x0 - 0.18, x1 + 0.18, f - 0.16, f, top, top + 0.16, 'D', skip=('ymax',))
            if modern and ov <= 0: m.box(x0 - 0.12, x1 + 0.12, f - 0.7, f, top + 0.16, top + 0.24, 'T', skip=('ymax',))   # concrete shade
    # upper floors: what each floor's front holds (v['floors'], one per upper floor), else the house's old pattern
    ups = v.get('floors')
    shift = v.get('shift', 0)                      # windows not quite centred (m)
    for k in range(1, n):
        z = floors[k]
        fh = hs[k]
        concrete = modern or z >= zA - 0.01
        fk = fu if ov > 0 else f
        nb = max(1, round(w / 1.9) + (v.get('cols', 0) if concrete else 0))
        xs = [max(-hw + 0.6, min(hw - 0.6, -hw + w * (i + 0.5) / nb + shift)) for i in range(nb)]
        kind = ups[k - 1] if ups else None
        if kind in ('balcony', 'cbalcony'):
            bx0, bx1 = (-hw + 0.3, hw - 0.3) if w < 5.5 else (-min(hw - 0.3, 1.8) + shift, min(hw - 0.3, 1.8) + shift)
            balcony(m, bx0, bx1, z + 0.02, fk, far, 'wood' if kind == 'balcony' and not concrete else 'concrete', z + fh - 0.18, 'U' if added and concrete else 'W')
            for cx in xs:
                if cx < bx0 - 0.5 or cx > bx1 + 0.5: window(m, cx, z + 0.6, 0.7 if concrete else 0.6, 1.1 if concrete else 0.95, far, 'plain' if concrete else 'tiki', f=fk, surround='U' if added else 'T')
            continue
        if concrete:
            for cx in xs: window(m, cx, z + 0.6, min(1.2, w / nb - 0.6), min(1.2, fh - 1.0), far, 'plain', f=fk, surround='U' if added else 'T')
            continue
        mid = k == 1 and n >= 3 or (n == 2 and k == 1)
        up = kind or (v['upper'] if mid else 'tiki')
        if up == 'bay':
            bay(m, shift * 0.5, z + 0.55, min(3.0, w - 1.6), min(1.15, fh - 1.0), far)
            for cx in (-hw + 0.55, hw - 0.55):
                if w > 5.5: window(m, cx, z + 0.7, 0.5, 0.9, far)
        elif up == 'three':
            window(m, shift * 0.5, z + 0.6, min(2.1, w - 1.4), min(1.15, fh - 1.0), far, 'three')
        else:
            small = k == n - 1 - added and fh < 2.15
            for cx in xs: window(m, cx, z + (0.55 if small else 0.6), 0.6 if small else 0.8, min(0.75 if small else 1.05, fh - 1.05), far)
    # roof
    if flat:
        fr = fu if ov > 0 else f
        top = 'T' if modern else 'U'
        m.box(-hw, hw, fr, D, H, H + 0.15, 'T', skip=('zmin',))
        par = v.get('parapet', 0.85)
        for (a, b, c, d) in ((-hw, hw, fr, fr + 0.2), (-hw, hw, D - 0.2, D), (-hw, -hw + 0.2, fr, D), (hw - 0.2, hw, fr, D)):
            m.box(a, b, c, d, H + 0.15, H + 0.15 + par, top, skip=('zmin',))
        if not far:     # the black water tank of every 2000s Kathmandu roof
            r, cx, cy, z0 = 0.55, (hw - 1.0) * (-1 if v.get('door', 0) > 0 else 1), D - 1.2, H + 0.15
            seg = 10
            ring = lambda zz: [(cx + r * math.cos(2 * math.pi * i / seg), cy + r * math.sin(2 * math.pi * i / seg), zz) for i in range(seg)]
            a, b = ring(z0), ring(z0 + 1.3)
            for i in range(seg):
                j = (i + 1) % seg
                m.face([a[i], a[j], b[j], b[i]], 'K', uvs=[(i * 0.35, 0), (i * 0.35 + 0.35, 0), (i * 0.35 + 0.35, 1.3), (i * 0.35, 1.3)])
            m.face(b, 'K')
        if v.get('room') and w >= 4.8:   # the stair head on the roof: a small room, its door toward the terrace
            rx0, rx1, ry0, ry1, zr0 = (hw - 2.4, hw - 0.2, D - 2.6, D - 0.2, H + 0.15) if v.get('door', 0) > 0 else (-hw + 0.2, -hw + 2.4, D - 2.6, D - 0.2, H + 0.15)
            m.box(rx0, rx1, ry0, ry1, zr0, zr0 + 2.3, top, skip=('zmin', 'zmax'))
            m.box(rx0 - 0.15, rx1 + 0.15, ry0 - 0.3, ry1 + 0.1, zr0 + 2.3, zr0 + 2.45, 'T', skip=())
            if not far: m.quad_y(rx0 + 0.4, rx0 + 1.2, zr0, zr0 + 2.0, ry0 - 0.01, 'P')
        if v.get('rebar') and not far:   # not finished yet: column stubs with their steel bars waiting for the next floor
            for cx in (-hw + 0.15, hw - 0.15, 0.0):
                for cy in (fr + 0.15, D - 0.15, (fr + D) / 2):
                    m.box(cx - 0.12, cx + 0.12, cy - 0.12, cy + 0.12, H + 0.15, H + 0.15 + par + 0.3, 'T', skip=('zmin',))
                    for ex, ey in ((-0.07, -0.07), (0.07, -0.07), (-0.07, 0.07), (0.07, 0.07)):
                        m.box(cx + ex - 0.008, cx + ex + 0.008, cy + ey - 0.008, cy + ey + 0.008, H + 0.45 + par, H + 1.15 + par, 'K', skip=('zmin',))
        return m
    pitch = math.radians(v.get('pitch', math.degrees(PITCH)))
    eave = v.get('eave', EAVE)
    sag = v.get('sag', 0.0)                        # an old roof sags a little in the middle
    if v.get('gableFront'):
        return gable_front(m, v, w, D, f, H, pitch, eave, far)
    yr = (f + D) / 2                       # ridge over the middle of the house
    rise = (yr - f) * math.tan(pitch)
    zr = H + rise
    ye0, ze0 = f - eave, H - eave * math.tan(pitch)            # front eave edge
    ye1, ze1 = D + 0.45, H - 0.45 * math.tan(pitch)            # back eave edge
    slope = lambda ya, za, yb, zb: math.hypot(yb - ya, zb - za)
    t = 0.12
    # tiles on top, planks underneath, fascia boards on the edges (in two halves: an old roof sags in the middle)
    L0, L1 = slope(ye0, ze0, yr, zr), slope(yr, zr, ye1, ze1)
    for xa, xb, sa, sb in ((-hw, 0.0, 0.0, sag), (0.0, hw, sag, 0.0)):
        m.face([(xa, ye0, ze0 + t - sa * 0.4), (xb, ye0, ze0 + t - sb * 0.4), (xb, yr, zr + t - sb), (xa, yr, zr + t - sa)], 'R', uvs=[(xa, L0), (xb, L0), (xb, 0), (xa, 0)])
        m.face([(xb, ye1, ze1 + t - sb * 0.4), (xa, ye1, ze1 + t - sa * 0.4), (xa, yr, zr + t - sa), (xb, yr, zr + t - sb)], 'R', uvs=[(xb, L1), (xa, L1), (xa, 0), (xb, 0)])
        m.face([(xb, ye0, ze0 - sb * 0.4), (xa, ye0, ze0 - sa * 0.4), (xa, f, H), (xb, f, H)], 'P', uvs=[(xb, 0), (xa, 0), (xa, eave), (xb, eave)])
        m.face([(xb, ye0, ze0 - sb * 0.4), (xb, ye0, ze0 + t - sb * 0.4), (xa, ye0, ze0 + t - sa * 0.4), (xa, ye0, ze0 - sa * 0.4)][::-1], 'D')
        if not far:
            m.face([(xa, ye1, ze1 - sa * 0.4), (xb, ye1, ze1 - sb * 0.4), (xb, D, H), (xa, D, H)], 'P')
            m.box(xa, xb, yr - 0.12, yr + 0.12, zr + t - 0.02 - max(sa, sb), zr + t + 0.12 - min(sa, sb), 'R', skip=('zmin',))   # ridge tiles
    if not far:
        # roof side edges (seen on the end houses of a row)
        for x, sgn in ((-hw, -1), (hw, 1)):
            pts = [(x, ye0, ze0), (x, yr, zr), (x, yr, zr + t), (x, ye0, ze0 + t)]
            m.face(pts if sgn > 0 else pts[::-1], 'D')
            pts = [(x, yr, zr), (x, ye1, ze1), (x, ye1, ze1 + t), (x, yr, zr + t)]
            m.face(pts if sgn > 0 else pts[::-1], 'D')
        # carved struts under the front eaves, a carved frieze along the top of the wall
        ns = max(2, round(w / 1.15))
        for i in range(ns):
            x = -hw + w * (i + 0.5) / ns
            a = Vector((x, f, H - 1.05)); b = Vector((x, f - eave * 0.85, ze0 + 0.08))
            d = b - a; L = d.length; ang = math.atan2(-d.y, d.z)
            mat = Matrix.Translation(a) @ Matrix.Rotation(ang, 4, 'X')
            m.box(-0.06, 0.06, -0.07, 0.07, 0, L, 'D', mat=mat, skip=('zmin',))
        m.box(-hw, hw, f - 0.1, f, H - 0.42, H - 0.1, 'F', skip=('ymax', 'xmin', 'xmax'))
    # gable ends: brick triangles on the sides
    for x, sgn in ((-hw, -1), (hw, 1)):
        pts = [(x, f, H), (x, D, H), (x, yr, zr)]
        m.face(pts if sgn > 0 else pts[::-1], 'W')
    return m


def gable_front(m, v, w, D, f, H, pitch, eave, far):
    """The roof's ridge runs back from the street: the gable faces the road, with a small window high in it (gajhya)."""
    hw, t = w / 2, 0.12
    side = 0.5                                     # eaves past the side walls
    zr = H + hw * math.tan(pitch)
    zs = H - side * math.tan(pitch)
    y0, y1 = f - eave * 0.8, D + 0.45              # the ridge runs from over the street to past the back wall
    L = math.hypot(hw + side, zr - zs)
    for sgn in (-1, 1):
        xe = sgn * (hw + side)
        pts = [(xe, y0, zs + t), (xe, y1, zs + t), (0, y1, zr + t), (0, y0, zr + t)]
        uvs = [(y0, L), (y1, L), (y1, 0), (y0, 0)]
        if sgn < 0: pts, uvs = pts[::-1], uvs[::-1]
        m.face(pts, 'R', uvs)
        und = [(xe, y1, zs), (xe, y0, zs), (0, y0, zr), (0, y1, zr)]
        m.face(und if sgn < 0 else und[::-1], 'P')
        fas = [(xe, y0, zs), (0, y0, zr), (0, y0, zr + t), (xe, y0, zs + t)]
        m.face(fas if sgn > 0 else fas[::-1], 'D')               # the front barge board
    if not far: m.box(-0.12, 0.12, y0, y1, zr + t - 0.02, zr + t + 0.12, 'R', skip=('zmin',))
    # the gable walls, front and back
    m.face([(-hw, f, H), (hw, f, H), (0, f, zr)], 'W')
    m.face([(hw, D, H), (-hw, D, H), (0, D, zr)], 'W')
    window(m, 0, H + 0.25, 0.6, min(0.6, (zr - H) * 0.5), far, 'tiki')
    if not far:
        m.box(-hw, hw, f - 0.1, f, H - 0.3, H + 0.05, 'F', skip=('ymax', 'xmin', 'xmax'))
        for x in (-hw + 0.3, hw - 0.3):          # two struts under the front of the roof
            a = Vector((x, f, H - 0.9)); b = Vector((x, y0 + 0.15, zs + (zr - zs) * (1 - abs(x) / (hw + side)) - 0.15))
            d = b - a; Ld = d.length; ang = math.atan2(-d.y, d.z)
            m.box(-0.06, 0.06, -0.07, 0.07, 0, Ld, 'D', mat=Matrix.Translation(a) @ Matrix.Rotation(ang, 4, 'X'), skip=('zmin',))
    return m


def built(m, far):
    m.cut(); return m


def generate_variants(spec):
    """More houses than anyone would draw by hand: spec {count, seed} -> variants, each a house of its own (width,
    storeys and their heights, what each floor's front holds, door, roof). Old brick houses, old houses built on in
    concrete, and 2000s concrete houses, roughly as a Bhaktapur street mixes them [estimate from photos of Taumadhi,
    Dattatreya and the Potters' Square streets]."""
    import random
    R = random.Random(spec.get('seed', 11))
    out = []
    for i in range(spec.get('count', 30)):
        r = R.random()
        kind = 'old' if r < 0.52 else 'added' if r < 0.74 else 'modern'
        w = round(R.uniform(4.2, 8.4), 1)
        ground = R.choice(['door', 'shop', 'shop'] + (['shop2', 'shop2'] if w >= 6.0 else []))
        v = {'id': f'g{i + 1:02d}', 'width': w, 'ground': ground, 'door': R.choice([-1, 0, 0, 1]), 'shift': round(R.uniform(-0.45, 0.45), 2)}
        if kind == 'modern':
            n = R.choice([3, 3, 4, 4, 5])
            hs = [round(R.uniform(2.75, 3.0), 2)] + [round(R.uniform(2.7, 2.95), 2) for _ in range(n - 1)]
            ups = [R.choice(['plain', 'plain', 'cbalcony']) for _ in range(n - 1)]
            v.update({'storeys': n, 'roof': 'flat', 'upper': 'plain', 'hs': hs, 'floors': ups, 'overhang': round(R.choice([0, 0.5, 0.7, 0.9]), 2),
                      'room': R.random() < 0.5, 'rebar': R.random() < 0.3, 'cols': R.choice([0, 0, 1]), 'parapet': round(R.uniform(0.6, 1.0), 2)})
        else:
            n0 = R.choice([2, 3, 3, 3, 4, 4])
            added = R.choice([1, 1, 2]) if kind == 'added' else 0
            n = n0 + added
            hs = [round(R.uniform(2.25, 2.6), 2)] + [round(R.uniform(2.1, 2.45), 2) for _ in range(max(0, n0 - 2))] + ([round(R.uniform(1.9, 2.2), 2)] if n0 > 1 else [])
            hs += [round(R.uniform(2.6, 2.85), 2) for _ in range(added)]
            first = R.choice(['tiki', 'bay', 'bay', 'three', 'balcony'])
            ups = [first] + [R.choice(['tiki', 'tiki', 'three', 'balcony']) if k < n0 - 2 else 'tiki' for k in range(n0 - 2)] + (['tiki'] if n0 > 1 and n0 > 2 else [])
            ups = ups[:max(0, n0 - 1)] + [R.choice(['plain', 'plain', 'cbalcony']) for _ in range(added)]
            v.update({'storeys': n, 'roof': 'added' if added else 'gable', 'upper': first, 'hs': hs, 'floors': ups, 'added': added,
                      'pitch': round(R.uniform(24, 33), 1), 'eave': round(R.uniform(0.85, 1.35), 2), 'sag': round(R.choice([0, 0, 0.04, 0.08, 0.12]), 2),
                      'gableFront': kind == 'old' and n0 <= 3 and R.random() < 0.15})
            if added: v.update({'room': R.random() < 0.35, 'rebar': R.random() < 0.4, 'parapet': round(R.uniform(0.5, 0.9), 2)})
        out.append(v)
    return out


# ---------------------------------------------------------------- 3. the temples of the square
def frustum(m, s0, z0, s1, z1, slot, t=0.15, under='P'):
    """A square tiled roof skirt: from a square of half-size s0 at height z0 (the eaves) up to s1 at z1."""
    L = math.hypot(s0 - s1, z1 - z0)
    for k in range(4):
        a, b = k * math.pi / 2, (k + 1) * math.pi / 2
        c = lambda ang, r, z: (r * (math.cos(ang) - math.sin(ang)) if False else 0, 0, z)
        # corners of this side, counter-clockwise seen from above
        P = [(s0, -s0), (s0, s0), (-s0, s0), (-s0, -s0)]; Q = [(s1, -s1), (s1, s1), (-s1, s1), (-s1, -s1)]
        p0, p1, q0, q1 = P[k], P[(k + 1) % 4], Q[k], Q[(k + 1) % 4]
        w0 = math.hypot(p1[0] - p0[0], p1[1] - p0[1]); w1 = math.hypot(q1[0] - q0[0], q1[1] - q0[1])
        m.face([(p0[0], p0[1], z0 + t), (p1[0], p1[1], z0 + t), (q1[0], q1[1], z1 + t), (q0[0], q0[1], z1 + t)], slot,
               uvs=[(-w0 / 2, L), (w0 / 2, L), (w1 / 2, 0), (-w1 / 2, 0)])
        m.face([(q0[0], q0[1], z1), (q1[0], q1[1], z1), (p1[0], p1[1], z0), (p0[0], p0[1], z0)], under,
               uvs=[(-w1 / 2, 0), (w1 / 2, 0), (w0 / 2, L), (-w0 / 2, L)])
        m.face([(p1[0], p1[1], z0), (p0[0], p0[1], z0), (p0[0], p0[1], z0 + t), (p1[0], p1[1], z0 + t)], 'D')


def struts(m, half, zw, reach, drop, per_side):
    """Carved struts from the wall (half-size `half`, at height zw) out and up to the eaves."""
    for k in range(4):
        rot = Matrix.Rotation(k * math.pi / 2, 4, 'Z')
        for i in range(per_side):
            x = -half + 2 * half * (i + 0.5) / per_side
            a = rot @ Vector((x, -half, zw - drop)); b = rot @ Vector((x, -half - reach, zw - 0.05))
            d = b - a; L = d.length
            mat = Matrix.Translation(a) @ rot @ Matrix.Rotation(math.atan2(reach, drop), 4, 'X')
            m.box(-0.07, 0.07, -0.08, 0.08, 0, L, 'D', mat=mat, skip=('zmin',))


def ring(m, r, z0, z1, slot, seg=12, top=True):
    a = [(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        m.face([(a[i][0], a[i][1], z0), (a[j][0], a[j][1], z0), (a[j][0], a[j][1], z1), (a[i][0], a[i][1], z1)], slot,
               uvs=[(i * 0.3, z0), (i * 0.3 + 0.3, z0), (i * 0.3 + 0.3, z1), (i * 0.3, z1)])
    if top: m.face([(x, y, z1) for x, y in a], slot)


def pagoda(t, far=False):
    """A Newari pagoda: a stepped brick plinth, a brick sanctum with carved doorways, t tiers of tiled roof on
    carved struts, a gilded finial. Origin: the middle of the plinth's foot. Faces the road along -y."""
    m = Mesh()
    steps, half0 = (5, 4.6) if t >= 3 else (3, 3.6)
    z = 0.0
    for k in range(steps):                      # the stepped plinth: brick, stone edges
        h = half0 - k * 0.45
        m.box(-h, h, -h, h, z - (1.5 if k == 0 else 0), z + 0.5, 'W', skip=('zmin',), slots={'zmax': 'S'})
        z += 0.5
    body = 2.3 if t >= 3 else 1.8
    zb = z
    # sanctum: brick, a carved doorway framed in dark wood on each side, carved frieze above
    hgt = 3.0
    m.box(-body, body, -body, body, zb, zb + hgt, 'W', skip=('zmin', 'zmax'))
    for k in range(4):
        rot = Matrix.Rotation(k * math.pi / 2, 4, 'Z')
        for dx in ((-1.2, 0, 1.2) if t >= 3 else (0,)):
            q = lambda x, y, zz: tuple(rot @ Vector((x, y, zz)))
            pts = [q(dx - 0.42, -body - 0.01, zb), q(dx + 0.42, -body - 0.01, zb), q(dx + 0.42, -body - 0.01, zb + 2.1), q(dx - 0.42, -body - 0.01, zb + 2.1)]
            a, b = pts[0], pts[1]; m.openings.append({'k': 'sanctum', 'p': [round(a[0], 3), round(a[2], 3), round(-a[1], 3)], 't': [round((b[0] - a[0]) / 0.84, 3), round(-(b[1] - a[1]) / 0.84, 3)], 'w': 0.84, 'h': 2.1, 'd': 0.0})
            if not far:
                m.box(dx - 0.55, dx + 0.55, -body - 0.12, -body, zb + 2.1, zb + 2.35, 'D', mat=rot, skip=('ymax',))
                for sx in (-0.55, 0.42):
                    m.box(dx + sx, dx + sx + 0.13, -body - 0.1, -body, zb, zb + 2.1, 'D', mat=rot, skip=('ymax', 'zmin', 'zmax'))
        if not far:
            m.box(-body, body, -body - 0.08, -body, zb + hgt - 0.5, zb + hgt - 0.1, 'F', mat=rot, skip=('ymax', 'xmin', 'xmax'))
    # roofs: each tier a tiled skirt on struts, then a smaller brick storey above it
    zw, half = zb + hgt, body
    for k in range(t):
        eave = half + (1.9 if k == 0 else 1.5 if k == 1 else 1.2)
        nxt = half * (0.72 if k < t - 1 else 0.0) + (0.0 if k < t - 1 else 0.35)
        zt = zw + (eave - nxt) * math.tan(math.radians(30))
        ze = zw - 0.55
        frustum(m, eave, ze, nxt if k < t - 1 else 0.35, zt - 0.55 if k < t - 1 else zt, 'R')
        if not far: struts(m, half, zw, eave - half - 0.15, 1.2, 3 if k == 0 else 2)
        if k < t - 1:
            half = nxt; zw = zt - 0.55 + 1.5
            m.box(-half, half, -half, half, zt - 0.6, zw, 'W', skip=('zmin', 'zmax'))
            if not far:
                for r in range(4):
                    rot = Matrix.Rotation(r * math.pi / 2, 4, 'Z')
                    m.box(-half * 0.6, half * 0.6, -half - 0.02, -half, zw - 1.2, zw - 0.35, 'L', mat=rot, skip=('ymax', 'zmin', 'zmax', 'xmin', 'xmax'))
        else:
            ztop = zt
    # the gilded finial (gajur): a bell and stacked rings, and a parasol on top
    zf = ztop + 0.1
    if far: ring(m, 0.3, zf, zf + 1.8, 'G', seg=6); return m
    ring(m, 0.55, zf, zf + 0.25, 'G'); ring(m, 0.42, zf + 0.25, zf + 0.85, 'G'); ring(m, 0.28, zf + 0.85, zf + 1.35, 'G')
    ring(m, 0.16, zf + 1.35, zf + 2.0, 'G'); ring(m, 0.5, zf + 2.0, zf + 2.1, 'G'); ring(m, 0.08, zf + 2.1, zf + 2.6, 'G')
    return m


def to_object(m, name):
    me = bpy.data.meshes.new(name)
    m.bm.to_mesh(me); m.bm.free()
    for s in SLOTS:
        mat = bpy.data.materials.get('slot_' + s) or bpy.data.materials.new('slot_' + s)
        me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def build_all():
    clean()
    info = {'depth': KIT['depth'], 'facade': FACADE, 'plinth': PLINTH, 'tile': TILE, 'slots': SLOTS, 'variants': []}
    variants = KIT['variants'] + (generate_variants(KIT['generate']) if KIT.get('generate') else [])
    for v in variants:
        near, far = built(house(v), False), built(house(v, far=True), True)
        tn, tf = near.tris(), far.tris(); near_open = near.openings
        to_object(near, v['id']); to_object(far, v['id'] + '_far')
        n = v['storeys']
        hs = v.get('hs') or ([GROUND] + [UPPER] * max(0, n - 2) + ([TOP] if n > 1 else []))
        H = PLINTH + sum(hs)
        info['variants'].append({**v, 'height': round(H, 2), 'tris': tn, 'trisFar': tf, 'openings': near_open})
        print(f"{v['id']}: {tn} triangles near, {tf} far")
    info['temples'] = []
    for tid, tiers in (('p3', 3), ('p2', 2)):
        near, far = pagoda(tiers), pagoda(tiers, far=True)
        tn, tf, top = near.tris(), far.tris(), max(v.co.z for v in near.bm.verts); near_open = near.openings
        to_object(near, tid); to_object(far, tid + '_far')
        info['temples'].append({'id': tid, 'tiers': tiers, 'half': 4.6 if tiers >= 3 else 3.6, 'height': round(top, 2), 'tris': tn, 'trisFar': tf, 'openings': near_open})
        print(f'{tid}: {tn} triangles near, {top:.1f} m tall')
    path = os.path.join(OUT, 'houses.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_vertex_color='NONE')
    txt = json.dumps(info, indent=1); import re
    txt = re.sub(r'\{\s+"k":[^{}]*\}', lambda q: re.sub(r'\s+', ' ', q.group(0)), txt)              # (one line for each opening)
    open(os.path.join(OUT, 'houses.json'), 'w').write(txt)
    print('->', path, os.path.getsize(path) // 1024, 'KB')


# the lattice bake needs his 2K wood set in the project folder; the game's lattice texture is already packed
# (houses/tex), so the houses can be rebuilt without it
if '--lattice-only' in argv or ('--lattice' in argv): bake_lattice()
if '--lattice-only' not in argv: build_all()
