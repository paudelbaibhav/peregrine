"""Build the open-blend-eye car_v3 (with --detail parts) and export it as a GLB for the browser game.
Run: python export_car.py <open-blend-eye root> <plan.json> <unused>   (saves /home/user/car_v3.blend)
"""
import json, sys, os
root_dir, plan_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, root_dir)
import bpy
from openblendeye import car as carmod, car_detail

plan = json.load(open(plan_path))
carmod.clean_scene()
root, shell, wheels, L = carmod.build(plan)
car_detail.apply(plan, root, shell, wheels, L)
mats = sorted({(m.name) for ob in bpy.data.objects if ob.type == "MESH" for m in ob.data.materials if m})
print("MATERIALS", mats)
print("OBJECTS", len([o for o in bpy.data.objects]))
print("SPEC", json.dumps({k: v for k, v in plan["car"].items() if isinstance(v, (str, float, int))}))
bpy.ops.wm.save_as_mainfile(filepath="/home/user/car_v3.blend")
