# Re-bakes only the ground textures (not the land) with the Peregrine Terrain add-on's recipes, into terrain/.
# For changing how a ground looks without remaking the hills. Run from the game folder:
#   blender -b -P tools/bake_grounds.py -- rock [soil ...] [--tex 1024] [--out terrain]
#   (or: python tools/bake_grounds.py -- rock   with Blender as a Python module, pip install bpy)
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
names = [a for i, a in enumerate(argv) if not a.startswith('--') and (i == 0 or not argv[i - 1].startswith('--'))]
sys.path.insert(0, os.path.join(root, 'blender'))
import bpy
bpy.ops.wm.read_homefile(use_empty=True)
from peregrine_terrain import grounds
grounds.build_all()
for n in names or list(grounds.BUILDERS):
    grounds.bake_ground(n, int(opt('--tex', 1024)), os.path.join(root, opt('--out', 'terrain')))
    print('baked', n)
