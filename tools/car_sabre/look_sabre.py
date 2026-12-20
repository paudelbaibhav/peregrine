"""Quick looks at the Sabre WRS through open-blend-eye's car_look eye (same studio, sun and lens),
with a straight rear view added.  python look_sabre.py <obe_repo> car.blend out_dir [--size 480] [--samples 16] [--views a,b]"""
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
    "x34": (40, 28, 7.5, 50, 0.45, 0.0),
    "xr34": (140, 28, 7.5, 50, 0.45, 0.0),
    "xside": (90, 3, 8.5, 50, 0.5, 0.0),
    "xtop": (90, 89, 8.5, 50, 0.3, 0.0),
    "bay": (30, 38, 3.2, 40, 0.5, 1.55),
    "exhaust": (165, 3, 2.6, 50, 0.3, -2.2),
    "roof": (60, 35, 2.8, 50, 1.25, -0.3),
    "rearside": (100, 5, 2.4, 50, 0.8, -2.0),
    "frontside": (80, 5, 2.4, 50, 0.6, 1.9),
    "roofside": (95, 12, 3.2, 50, 1.2, -0.3),
    "inside": (75, 32, 3.6, 35, 0.6, -0.3),
})
blend, out = argv[1], argv[2]
def arg(k, d=None):
    return argv[argv.index(k) + 1] if k in argv else d
os.makedirs(out, exist_ok=True)
views = (arg("--views") or "front34,side,rear34,front,rear,top").split(",")
bpy.ops.wm.open_mainfile(filepath=blend)
if "--xray" in argv:     # the inner layers: hide the outside panels, glass and inner skins
    for ob in bpy.data.objects:
        if ob.type == "MESH" and (ob.users_collection[0].name == "Sabre_Exterior" or "InnerSkin" in ob.name):
            ob.hide_render = True
if "--hide" in argv:
    for key in arg("--hide").split(","):
        for ob in bpy.data.objects:
            if key in ob.name:
                ob.hide_render = True
cl.studio(sun_el=float(arg("--sun_el", 28)), sun_az=float(arg("--sun_az", 140)))
cl.setup_render(int(arg("--size", 480)), int(arg("--samples", 16)))
paths = cl.shoot(out, views)
print("sheet", cl.sheet(paths, os.path.join(out, "look_sheet.png")))
