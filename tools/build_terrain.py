# Builds and bakes the terrain headless with the Peregrine Terrain add-on (the same buttons as the N panel).
# Needs Blender 4.2+ (or the bpy module) and the A.N.T. Landscape add-on. Run from the game folder:
#   node tools/export_terrain_fields.mjs
#   blender -b -P tools/build_terrain.py -- [--ant /path/to/folder/with/ant_landscape] [--tex 1024] [--save terrain/src/terrain.blend]
import os, sys, time
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
sys.path.insert(0, os.path.join(root, 'blender'))
if arg('--ant'): sys.path.insert(0, arg('--ant'))
import bpy
bpy.ops.wm.read_homefile(use_empty=True)
try: bpy.ops.mesh.landscape_add.get_rna_type()
except KeyError:
    import ant_landscape; ant_landscape.register()
import peregrine_terrain as pt
pt.register()
t = time.time()
pt.load_track(os.path.join(root, 'terrain', 'src'))
pt.make_landscapes(int(arg('--land', 256)))
print('land shapes', round(time.time() - t, 1), 's')
pt.build()
print('built', round(time.time() - t, 1), 's')
m = pt.bake_for_game(os.path.join(root, 'terrain'), int(arg('--tex', 1024)))
print('baked', round(time.time() - t, 1), 's', len(m['zones']), 'zones')
if arg('--save'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg('--save')))
