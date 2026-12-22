# Peregrine Terrain: a Blender add-on that builds the land round the Peregrine track and bakes it for the game.
#
# How it works (N panel > Peregrine):
#   1. Load track     reads the road and river the game exported (node tools/export_terrain_fields.mjs), draws the
#                     road line as a guide, and puts terrain zones along it: city, river and mountain.
#   2. Zones          each zone is an empty you can drag, scale (= its reach) and copy; its type and strength are on
#                     the empty (Object properties > Custom). Add more with "Add zone". Delete any you don't want.
#   3. Land shapes    one A.N.T. Landscape per terrain type (that add-on must be enabled), eroded with A.N.T.'s own
#                     eroder for the river and mountain types. Change them in A.N.T.'s own panel and rebuild.
#   4. Build terrain  blends the land shapes by the zones, carves the road and river exactly as the game does, and
#                     works out which ground covers each spot (grass, soil, rock, gravel, city ground).
#   5. Bake for game  writes heights, ground maps and five seamless ground texture sets into the game's terrain/.
# The road and the driving never change: the road's numbers come from the game and go back untouched.
bl_info = {"name": "Peregrine Terrain", "author": "Peregrine", "version": (0, 1, 0), "blender": (4, 2, 0),
           "location": "3D View > N panel > Peregrine", "category": "Add Mesh",
           "description": "Terrain round the Peregrine track: drag zones, A.N.T. land shapes, five grounds, bake for the browser"}

import json, os
import bpy
import numpy as np
from . import core, grounds

ZONE_PROP = 'pg_zone'

def _coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c

def _link(ob, coll):
    for c in ob.users_collection: c.objects.unlink(ob)
    coll.objects.link(ob)

def zones_in_scene():
    out = []
    for ob in bpy.data.objects:
        if ob.get(ZONE_PROP) in core.TYPES:
            out.append(dict(type=ob[ZONE_PROP], x=ob.location.x, y=ob.location.y,
                            radius=ob.empty_display_size * max(ob.scale.x, ob.scale.y), strength=float(ob.get('strength', 1.0))))
    return out

def add_zone(kind, x, y, radius=300.0, strength=1.0):
    ob = bpy.data.objects.new(f'Zone {kind}', None)
    ob.empty_display_type = 'CIRCLE'; ob.empty_display_size = radius
    ob.location = (x, y, 30.0)
    ob[ZONE_PROP] = kind; ob['strength'] = strength
    ob.color = {'city': (0.9, 0.5, 0.3, 1), 'river': (0.3, 0.6, 1, 1), 'mountain': (0.5, 0.9, 0.4, 1)}[kind]
    _coll('PG Zones').objects.link(ob)
    return ob

# ---------------------------------------------------------------- 1. load the track
def load_track(src):
    F = core.load_fields(src)
    meta = F['meta']
    # the road line as a guide curve (not used for the terrain maths; that comes from the fields)
    for name, pts in (('PG Road line', meta['road']), ('PG River line', meta['river'])):
        if name in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[name])
        cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, q in zip(sp.points, pts): p.co = (q[0], q[1], q[2] + 0.5, 1)
        sp.use_cyclic_u = name == 'PG Road line'
        ob = bpy.data.objects.new(name, cu); ob.hide_select = True
        _coll('PG Track').objects.link(ob)
    # default zones: one every ~350 m along each part of the lap
    if not zones_in_scene():
        road = meta['road']; last = None
        for k, q in enumerate(road):
            sec = q[6]
            if last is None or np.hypot(q[0] - last[0], q[1] - last[1]) > 350 or sec != last[2]:
                add_zone(sec, q[0], q[1], {'city': 260, 'river': 300, 'mountain': 380}[sec]); last = (q[0], q[1], sec)
        b = meta['bounds']  # far hills: mountain land out to the edges
        for x, y in ((b['minX'] + 300, b['maxY'] - 300), (b['maxX'] - 300, b['maxY'] - 300), (b['minX'] + 300, b['minY'] + 300), (b['maxX'] - 300, b['minY'] + 300)):
            add_zone('mountain', x, y, 600, 0.8)
    bpy.context.scene['pg_src'] = src
    return F

# ---------------------------------------------------------------- 3. land shapes with A.N.T.
def _has_ant():
    try: bpy.ops.mesh.landscape_add.get_rna_type(); return True
    except KeyError: return False

def ensure_ant():
    if _has_ant(): return True
    for name in ('ant_landscape', 'bl_ext.blender_org.antlandscape'):
        try:
            bpy.ops.preferences.addon_enable(module=name)
            if _has_ant(): return True
        except Exception: pass
    return False

def make_landscapes(res=256, presets=core.PRESETS, erode=True):
    if not ensure_ant(): raise RuntimeError('Enable the A.N.T. Landscape add-on first (Edit > Preferences > Get Extensions).')
    coll = _coll('PG Land shapes')
    for t in core.TYPES:
        name = f'PG Land {t}'
        if name in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[name])
        a = presets[t]['ant']
        bpy.ops.mesh.landscape_add(ant_terrain_name=name, subdivision_x=res, subdivision_y=res, mesh_size_x=2, mesh_size_y=2,
                                   refresh=True, smooth_mesh=True, **a)
        ob = bpy.context.active_object; ob.name = name
        n = presets[t]['erode'] if erode else 0
        if n:
            # A.N.T.'s eroder: thermal slides (scree) and rivers carving gullies; it also leaves maps of where it ran
            bpy.ops.mesh.eroder(Iterations=n, IterRiver=30, IterAva=5, IterDiffuse=5, Kt=0.9, Kz=0.3, Kr=0.1)
            ob = bpy.context.active_object
        _link(ob, coll)
        ob.location = (0, 0, -400); ob.hide_render = True  # kept out of the way, under the world

def landscapes(bounds):
    out = {}
    for t in core.TYPES:
        ob = bpy.data.objects.get(f'PG Land {t}')
        if ob is None: raise RuntimeError('Make the land shapes first.')
        me = ob.data; n = len(me.vertices)
        co = np.empty(n * 3, np.float64); me.vertices.foreach_get('co', co); co = co.reshape(n, 3)
        maps = {}
        for vg in ob.vertex_groups:
            if vg.name in ('scree', 'water', 'deposit'):
                w = np.zeros(n)
                for v in me.vertices:
                    for gr in v.groups:
                        if gr.group == vg.index: w[v.index] = gr.weight
                maps[vg.name] = w
        out[t] = core.Landscape(co, maps, bounds)
    return out

# ---------------------------------------------------------------- 4. build
def build(F=None, preview=True):
    src = bpy.context.scene['pg_src']
    F = F or core.load_fields(src)
    lands = landscapes(F['meta']['bounds'])
    zones = zones_in_scene()
    res = {}
    for g in ('near', 'far'):
        G = F[g]; W = core.zone_weights(G, zones)
        hills, rise = core.land_height(G, W, lands)
        H = core.combine(G, hills, F['meta']['BASE'], rise)
        H = core.keep_view(G, H, F['meta']['road'])
        res[g] = dict(H=H, W=W)
    if preview: make_preview_mesh(F, res, lands)
    return F, res, lands

def make_preview_mesh(F, res, lands):
    """The near terrain as a Blender mesh with the five ground weights on it, under one layered material."""
    G = F['near']; H = res['near']['H']; ny, nx = H.shape
    Wg, wet, cav, slope = core.ground_weights(G, H, res['near']['W'], G['grid']['step'], lands)
    name = 'PG Terrain'
    if name in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[name])
    me = bpy.data.meshes.new(name)
    co = np.stack([G['X'], G['Y'], H], -1).reshape(-1, 3)
    ii, jj = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1)); a = (jj * nx + ii).ravel()
    quads = np.stack([a, a + 1, a + 1 + nx, a + nx], -1)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.loops.add(quads.size); me.loops.foreach_set('vertex_index', quads.astype(np.int32).ravel())
    me.polygons.add(len(quads)); me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype=np.int32))
    me.update(); me.validate()
    me.shade_smooth()
    for k, gname in enumerate(core.GROUNDS):
        at = me.attributes.new('w_' + gname, 'FLOAT', 'POINT'); at.data.foreach_set('value', Wg[:, :, k].astype(np.float32).ravel())
    at = me.attributes.new('wet', 'FLOAT', 'POINT'); at.data.foreach_set('value', wet.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me); _coll('PG Terrain').objects.link(ob)
    ob.data.materials.append(preview_material())
    return ob

def preview_material():
    grounds.build_all()
    m = bpy.data.materials.get('PG Terrain') or bpy.data.materials.new('PG Terrain')
    m.use_nodes = True; t = m.node_tree; t.nodes.clear(); g = grounds.G(t)
    pos = g.node('ShaderNodeNewGeometry'); bsdf = g.node('ShaderNodeBsdfPrincipled'); out = g.node('ShaderNodeOutputMaterial')
    col = None; rough = None; hgt = None
    for k, gname in enumerate(core.GROUNDS):
        grp = g.node('ShaderNodeGroup'); grp.node_tree = bpy.data.node_groups['PG Ground ' + gname]
        sc = g.node('ShaderNodeVectorMath', operation='SCALE'); sc.inputs['Scale'].default_value = 1.0
        g.link(pos.outputs['Position'], sc.inputs[0]); g.link(sc.outputs[0], grp.inputs['Vector'])
        at = g.node('ShaderNodeAttribute', attribute_name='w_' + gname)
        wc = g.mix(at.outputs['Fac'], (0, 0, 0), grp.outputs['Color'])  # weight x colour
        col = wc if col is None else g.mix(1.0, col, wc, 'ADD')
        wr = g.math('MULTIPLY', at.outputs['Fac'], grp.outputs['Roughness']); rough = wr if rough is None else g.math('ADD', rough, wr)
        wh = g.math('MULTIPLY', at.outputs['Fac'], grp.outputs['Height']); hgt = wh if hgt is None else g.math('ADD', hgt, wh)
    bump = g.node('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.4; bump.inputs['Distance'].default_value = 0.05
    g.link(hgt, bump.inputs['Height'])
    g.link(col, bsdf.inputs['Base Color']); g.link(rough, bsdf.inputs['Roughness']); g.link(bump.outputs[0], bsdf.inputs['Normal'])
    g.link(bsdf.outputs[0], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- 5. bake for the game
def kept_grounds(out_dir):
    """The ground textures the game already has (packed from photo sets by the tools, field and furrows among them): a new
    bake changes the land's shape and maps, never these. (Dec 22: a bake used to drop them and the game no longer started.)"""
    try: g = json.load(open(os.path.join(out_dir, 'terrain.json')))['grounds']
    except (OSError, ValueError, KeyError): return {}
    return {k: v for k, v in g.items() if all(os.path.exists(os.path.join(out_dir, v[f])) for f in ('albedo', 'normal'))}

def bake_for_game(out_dir, tex_size=1024, splat_m=2.0):
    F, res, lands = build(preview=False)
    os.makedirs(out_dir, exist_ok=True)
    meta = F['meta']; b = meta['bounds']
    # heights (metres above the game's BASE), float32, row by row from the south
    for g in ('near', 'far'):
        res[g]['H'].astype(np.float32).tofile(os.path.join(out_dir, f'height_{g}.f32'))
    # the ground maps over the whole terrain at splat_m metres a pixel, from the near grid inside it, the far one outside
    nx = int((b['maxX'] - b['minX']) / splat_m) + 1; ny = int((b['maxY'] - b['minY']) / splat_m) + 1
    X, Y = np.meshgrid(b['minX'] + np.arange(nx) * splat_m, b['minY'] + np.arange(ny) * splat_m)
    Gn, Gf = F['near']['grid'], F['far']['grid']
    inside = (X >= Gn['minX']) & (X <= Gn['minX'] + (Gn['nx'] - 1) * Gn['step']) & (Y >= Gn['minY']) & (Y <= Gn['minY'] + (Gn['ny'] - 1) * Gn['step'])
    # the ground weights are worked out on each terrain grid itself (slopes and hollows from the real mesh, not
    # from a resampled one, which drew grid lines), then laid onto the map: the near grid inside it, the far one outside
    out = {}
    for g in ('near', 'far'):
        Wg_, wet_, cav_, _ = core.ground_weights(F[g], res[g]['H'], res[g]['W'], F[g]['grid']['step'], lands)
        out[g] = np.dstack([Wg_, wet_, cav_])
    L = np.where(inside[..., None], core.resample(out['near'], F['near'], X, Y), core.resample(out['far'], F['far'], X, Y))
    Wg, wet, cav = L[:, :, :5], L[:, :, 5], L[:, :, 6]
    from PIL import Image
    def png(a, name):
        Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out_dir, name))
    png(Wg[:, :, :4], 'splat_a.png')                                    # grass, soil, rock, gravel
    png(np.dstack([Wg[:, :, 4], wet, cav * 0.5 + 0.5, np.ones_like(wet)]), 'splat_b.png')  # city, wet, cavity
    kept = kept_grounds(out_dir); grounds.build_all()
    for gname in core.GROUNDS:
        if gname not in kept: grounds.bake_ground(gname, tex_size, out_dir)
    manifest = dict(note='Baked by the Peregrine Terrain Blender add-on. Heights in metres above BASE; x east, y north; rows from the south.',
                    BASE=meta['BASE'], bounds=b,
                    near=dict(file='height_near.f32', **{k: Gn[k] for k in ('minX', 'minY', 'step', 'nx', 'ny')}),
                    far=dict(file='height_far.f32', **{k: Gf[k] for k in ('minX', 'minY', 'step', 'nx', 'ny')}),
                    splat=dict(files=['splat_a.png', 'splat_b.png'], minX=b['minX'], minY=b['minY'], step=splat_m, nx=nx, ny=ny,
                               channels=['grass', 'soil', 'rock', 'gravel', 'city', 'wet', 'cavity']),
                    grounds={**{gname: dict(albedo=f'{gname}_albedo.png', normal=f'{gname}_normal.png', tile_m=grounds.TILE_M[gname])
                                for gname in core.GROUNDS}, **kept},
                    zones=zones_in_scene(), presets={t: dict(land_m=core.PRESETS[t]['land_m'], ant=core.PRESETS[t]['ant'],
                                                              erode=core.PRESETS[t]['erode']) for t in core.TYPES})
    json.dump(manifest, open(os.path.join(out_dir, 'terrain.json'), 'w'), indent=1)
    return manifest

# ---------------------------------------------------------------- UI
class PG_OT_load(bpy.types.Operator):
    bl_idname = 'peregrine.load_track'; bl_label = 'Load track'; bl_description = 'Read the road and river the game exported, add default zones'
    def execute(self, ctx):
        load_track(bpy.path.abspath(ctx.scene.pg_src_dir)); return {'FINISHED'}

class PG_OT_zone(bpy.types.Operator):
    bl_idname = 'peregrine.add_zone'; bl_label = 'Add zone'; bl_description = 'A new terrain zone at the 3D cursor'
    kind: bpy.props.EnumProperty(items=[(t, t.title(), '') for t in core.TYPES])
    def execute(self, ctx):
        c = ctx.scene.cursor.location; add_zone(self.kind, c.x, c.y); return {'FINISHED'}

class PG_OT_land(bpy.types.Operator):
    bl_idname = 'peregrine.make_land'; bl_label = 'Make land shapes (A.N.T.)'; bl_description = 'One A.N.T. Landscape per terrain type, eroded'
    def execute(self, ctx):
        make_landscapes(ctx.scene.pg_land_res); return {'FINISHED'}

class PG_OT_build(bpy.types.Operator):
    bl_idname = 'peregrine.build'; bl_label = 'Build terrain'; bl_description = 'Blend the land by the zones, carve the road and river, paint the grounds'
    def execute(self, ctx):
        build(); return {'FINISHED'}

class PG_OT_bake(bpy.types.Operator):
    bl_idname = 'peregrine.bake'; bl_label = 'Bake for game'; bl_description = "Write heights, ground maps and textures into the game's terrain folder"
    def execute(self, ctx):
        bake_for_game(bpy.path.abspath(ctx.scene.pg_out_dir), ctx.scene.pg_tex_size); return {'FINISHED'}

class PG_PT_panel(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'; bl_region_type = 'UI'; bl_category = 'Peregrine'; bl_label = 'Peregrine Terrain'
    def draw(self, ctx):
        L = self.layout; s = ctx.scene
        L.prop(s, 'pg_src_dir'); L.operator('peregrine.load_track')
        row = L.row(align=True)
        for t in core.TYPES: row.operator('peregrine.add_zone', text=t.title()).kind = t
        L.label(text=f'{len(zones_in_scene())} zones: drag, scale or copy them')
        L.prop(s, 'pg_land_res'); L.operator('peregrine.make_land')
        L.operator('peregrine.build')
        L.prop(s, 'pg_out_dir'); L.prop(s, 'pg_tex_size'); L.operator('peregrine.bake')

CLASSES = (PG_OT_load, PG_OT_zone, PG_OT_land, PG_OT_build, PG_OT_bake, PG_PT_panel)

def register():
    S = bpy.types.Scene
    S.pg_src_dir = bpy.props.StringProperty(name='Track data', subtype='DIR_PATH', default='//../terrain/src/')
    S.pg_out_dir = bpy.props.StringProperty(name='Game terrain', subtype='DIR_PATH', default='//../terrain/')
    S.pg_tex_size = bpy.props.IntProperty(name='Texture size', default=1024, min=128, max=4096)
    S.pg_land_res = bpy.props.IntProperty(name='Land detail', default=256, min=64, max=1024)
    for c in CLASSES: bpy.utils.register_class(c)

def unregister():
    for c in reversed(CLASSES): bpy.utils.unregister_class(c)
    for p in ('pg_src_dir', 'pg_out_dir', 'pg_tex_size', 'pg_land_res'): delattr(bpy.types.Scene, p)
