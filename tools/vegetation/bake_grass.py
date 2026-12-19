# Grass cards from Infinigen, headless in Blender 4.2 (bpy):
#   python -I bake_grass.py <outdir>
# Makes a few grass tufts with Infinigen (GrassTuftFactory, TussockMonocotFactory), renders each from the side with
# Cycles (unlit, see-through background) and packs them into one picture, grass_cards.png (2 x 2 tiles).
# The game draws each grass clump as three crossed cards showing one tile (vegetation.js); the tiles are
# cut to the tuft's own height so the card's bottom is the tuft's base.
import sys, os, json, math, time
import numpy as np
import bpy
from mathutils import Vector

outdir = sys.argv[1]; os.makedirs(outdir, exist_ok=True)
T0 = time.time(); log = lambda *a: print('[grass]', f'{time.time()-T0:6.1f}s', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
from infinigen.assets.objects.grassland import GrassTuftFactory
from infinigen.assets.objects.monocot import TussockMonocotFactory

scene = bpy.context.scene
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 32; scene.cycles.use_denoising = False
scene.render.film_transparent = True; scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True
bg = scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'
cam = bpy.data.objects.new('cam', cd); scene.collection.objects.link(cam); scene.camera = cam

TILE = 512
specs = [(GrassTuftFactory, 1), (GrassTuftFactory, 4), (TussockMonocotFactory, 2), (TussockMonocotFactory, 5)]
tiles, info = [], []
for k, (F, seed) in enumerate(specs):
    for o in list(scene.objects):
        if o is not cam: bpy.data.objects.remove(o)
    f = F(seed); o = f.spawn_asset(0)
    try: f.finalize_assets([o])
    except Exception as e: log('finalize skipped', e)
    objs = [x for x in scene.objects if x.type == 'MESH']
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for x in objs:
        e = x.evaluated_get(dg); m = e.to_mesh()
        a = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
        M = np.array(x.matrix_world); a = a @ M[:3, :3].T + M[:3, 3]; pts.append(a); e.to_mesh_clear()
    P = np.concatenate(pts); lo, hi = P.min(0), P.max(0)
    w = max(hi[0] - lo[0], hi[1] - lo[1]); h = hi[2] - lo[2]
    side = max(w, h) * 1.02
    mid = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + side / 2))   # base on the tile's bottom edge
    d = Vector((0, 1, 0))
    cam.location = mid - d * 20; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cd.ortho_scale = side
    scene.render.resolution_x = scene.render.resolution_y = TILE
    p = os.path.join(outdir, f'_grass_{k}.png'); scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(p); px = np.array(img.pixels[:], np.float32).reshape(TILE, TILE, 4); bpy.data.images.remove(img)
    tiles.append(px)
    info.append(dict(factory=F.__name__, seed=seed, width_m=round(float(w), 3), height_m=round(float(h), 3), tile_m=round(float(side), 3)))
    log(F.__name__, seed, 'size', round(float(w), 2), 'x', round(float(h), 2), 'm')

atlas = np.zeros((2 * TILE, 2 * TILE, 4), np.float32)
for k, px in enumerate(tiles):
    tx, ty = k % 2, k // 2
    atlas[ty * TILE:(ty + 1) * TILE, tx * TILE:(tx + 1) * TILE] = px        # pixels bottom-up: tile k at uv (tx/2, ty/2)
m = atlas[..., 3] > 0.3
if m.any(): atlas[..., :3][~m] = atlas[..., :3][m].mean(0)                   # colour bleed for mipmaps
img = bpy.data.images.new('grass_cards', 2 * TILE, 2 * TILE, alpha=True); img.pixels = atlas.ravel()
img.filepath_raw = os.path.join(outdir, 'grass_cards.png'); img.file_format = 'PNG'; img.save()
json.dump(dict(note='Grass card tiles (2 x 2), tile k at column k % 2, row k // 2 from the bottom.', tiles=info),
          open(os.path.join(outdir, 'grass.json'), 'w'), indent=1)
log('DONE')
