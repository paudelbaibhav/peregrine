"""Quick looks at the Kestrel through open-blend-eye's car_look eye (same studio, sun and lens),
with a straight rear view added.  python look_kestrel.py <obe_repo> car.blend out_dir [--size 480] [--samples 16] [--views a,b]"""
import os, sys
argv = sys.argv[1:]
sys.path.insert(0, argv[0])
import bpy
from openblendeye import car_look as cl
cl.VIEWS.update({
    "rear": (180, 4, 9.0, 50, 0.6, 0.0),
    "lamp": (28, 4, 2.0, 50, 0.66, 2.0),
    "tail": (160, 6, 2.4, 50, 0.85, -2.1),
    "scoop": (20, 25, 3.0, 50, 0.9, 1.3),
    "cabin": (62, 22, 3.4, 50, 0.85, -0.15),
    "wheel": (70, 2, 2.4, 50, 0.33, 1.336),
    "top": (90, 88, 11.5, 50, 0.4, 0.0),
})
blend, out = argv[1], argv[2]
def arg(k, d=None):
    return argv[argv.index(k) + 1] if k in argv else d
os.makedirs(out, exist_ok=True)
views = (arg("--views") or "front34,side,rear34,front,rear,top").split(",")
bpy.ops.wm.open_mainfile(filepath=blend)
cl.studio(sun_el=float(arg("--sun_el", 28)), sun_az=float(arg("--sun_az", 140)))
cl.setup_render(int(arg("--size", 480)), int(arg("--samples", 16)))
paths = cl.shoot(out, views)
print("sheet", cl.sheet(paths, os.path.join(out, "look_sheet.png")))
