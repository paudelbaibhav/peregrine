"""Builds the Sabre WRS:  python build.py [out.glb] [--cell 0.026]      (needs numpy, scipy, Pillow; no Blender)"""
import sys, time
import outside, looks
from glb import Book, write

if __name__ == '__main__':
    t = time.time(); out = next((a for a in sys.argv[1:] if a.endswith('.glb')), 'sabre_wrs_v2.glb'); cell = float(sys.argv[sys.argv.index('--cell') + 1]) if '--cell' in sys.argv else .026
    b = Book(); looks.materials(b); looks.cabin_materials(b); b.node('Car'); b.node('Car_Body', 'Car'); None if '--inside' in sys.argv else outside.build(b, cell)
    if '--outside' not in sys.argv:
        import inside; inside.build(b)
    n = b.tris(); print(sorted(n.items(), key=lambda q: -q[1])[:24]); print(write(b, out), f'{time.time() - t:.0f} s')
