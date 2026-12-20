# Kestrel (car 2): AWD sports sedan, inspired by the current Subaru WRX

Our own car: real WRX (VB) outside sizes (see `kestrel_v1.json`), our own design (twin-blade headlights,
trapezoid intake, full-width rear light bar, split hood scoop, round clad arches, Rhododendron Red, blank
badge plates for our logo later). No maker name, badge or logo.

Build (Blender 5.3.1 as a Python module, `pip install bpy==5.3.1`):

    python build_kestrel.py kestrel_v1.json --blend kestrel_v1.blend --glb ../../kestrel_v1.glb

Look through open-blend-eye's car eye (renders a contact sheet):

    python look_kestrel.py <open-blend-eye repo> kestrel_v1.blend out_dir --views front34,side,rear34,front,rear,top

Same node names as `car_v3.glb`, so the game can load it the same way: `Car` > `Car_Body` (all body parts)
and `Wheel_FL|FR|RL|RR` > `_Steer` > `_Spin`. Faces +X, ground at z = 0 (y = 0 in the GLB), axles at x = +-1.336 m.

Parts are separate objects: body shell, 4 doors, hood (with scoop), trunk lid, both bumpers, every glass
pane, head and tail lamps (lens + inner parts), mirrors, handles, arch and sill cladding, wheel liners,
wheels (tyre, rim, disc), calipers, and a rough cabin. Collections: Kestrel_Exterior, Kestrel_Cabin,
Kestrel_Wheels. Interior, engine bay, trunk and crash structure come as the next layers.
