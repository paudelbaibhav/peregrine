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

## Layers (collections) and files

- `kestrel_v1.glb` (game file, about 5 MB): Kestrel_Exterior, Kestrel_Wheels, Kestrel_Cabin.
- `kestrel_v1_full.glb` (not in the repo, in the project files under game-car-wrx/model-v1/): every layer, also
  Kestrel_EngineBay (turbo flat-four ahead of the front axle, gearbox with front diff, top-mount intercooler under the
  scoop, radiator and fans, battery, booster, tanks), Kestrel_Chassis (struts, double wishbones, springs, dampers,
  half shafts, driveshaft, rear diff, subframes, fuel tank, full exhaust to four tips), Kestrel_Trunk (floor, spare
  wheel well and spare, trims, hinges, rear crash beam and boxes) and Kestrel_Structure (rockers, door beams, floor
  cross members). Inner sizes are estimates for this class of car.

## How the body is cut (lesson, also for open-blend-eye's car-realism skill)

- Every opening and panel is cut out of the smooth lofted shell along a signed-distance field: edges that cross the
  level are split on it, then faces are split between the new vertices (`levelset_cut`). A panel gap is two cuts
  4.5 mm apart with the strip dropped (`seam_region`). Clean curved edges, no booleans.
- Normals are copied back from an uncut copy of the shell (`transfer_normals`), otherwise the thin faces beside each
  cut shade as jagged streaks.
- Each panel's folded-in edge (the dark gap) is its own `_Edge` object, so the normal copy does not smooth it away.
