> Replaced on Dec 22 by [`tools/car_sabre2`](../car_sabre2/README.md). Kept for its measured sizes.

# Sabre WRS (car 2): AWD sports sedan, inspired by the current Subaru WRX

Sabre WRS, based on the Subaru WRX (VB, 2022+). The real name stays in internal files only, never on the car or in game text; the logo plates stay blank.

Our own car: real WRX (VB) outside sizes (see `sabre_wrs_v1.json`), our own design (twin-blade headlights,
trapezoid intake, full-width rear light bar, split hood scoop, round clad arches, Rhododendron Red, blank
badge plates for our logo later). No maker name, badge or logo.

Build (Blender 5.3.1 as a Python module, `pip install bpy==5.3.1`):

    python build_sabre.py sabre_wrs_v1.json --blend sabre_wrs_v1.blend --glb ../../sabre_wrs_v1.glb

Look through open-blend-eye's car eye (renders a contact sheet):

    python look_sabre.py <open-blend-eye repo> sabre_wrs_v1.blend out_dir --views front34,side,rear34,front,rear,top

Same node names as `car_v3.glb`, so the game can load it the same way: `Car` > `Car_Body` (all body parts)
and `Wheel_FL|FR|RL|RR` > `_Steer` > `_Spin`. Faces +X, ground at z = 0 (y = 0 in the GLB), axles at x = +-1.336 m.

Parts are separate objects: body shell, 4 doors, hood (with scoop), trunk lid, both bumpers, every glass
pane, head and tail lamps (lens + inner parts), mirrors, handles, arch and sill cladding, wheel liners,
wheels (tyre, rim, disc), calipers, and a rough cabin. Collections: Sabre_Exterior, Sabre_Cabin,
Sabre_Wheels. Interior, engine bay, trunk and crash structure come as the next layers.

## Layers (collections) and files

- `sabre_wrs_v1.glb` (game file, about 5 MB): Sabre_Exterior, Sabre_Wheels, Sabre_Cabin.
- `sabre_wrs_v1_full.glb` (not in the repo, in the project files under game-car-wrx/model-v1/): every layer, also
  Sabre_EngineBay (turbo flat-four ahead of the front axle, gearbox with front diff, top-mount intercooler under the
  scoop, radiator and fans, battery, booster, tanks), Sabre_Chassis (struts, double wishbones, springs, dampers,
  half shafts, driveshaft, rear diff, subframes, fuel tank, full exhaust to four tips), Sabre_Trunk (floor, spare
  wheel well and spare, trims, hinges, rear crash beam and boxes) and Sabre_Structure (rockers, door beams, floor
  cross members). Inner sizes are estimates for this class of car.

## How the body is cut (lesson, also for open-blend-eye's car-realism skill)

- Every opening and panel is cut out of the smooth lofted shell along a signed-distance field: edges that cross the
  level are split on it, then faces are split between the new vertices (`levelset_cut`). A panel gap is two cuts
  4.5 mm apart with the strip dropped (`seam_region`). Clean curved edges, no booleans.
- Normals are copied back from an uncut copy of the shell (`transfer_normals`), otherwise the thin faces beside each
  cut shade as jagged streaks.
- Each panel's folded-in edge (the dark gap) is its own `_Edge` object, so the normal copy does not smooth it away.

## v1.1 (Dec 20, remodel pass)

- Cuts are now exact: the crossing point on each edge is found by bisection, not a straight-line guess. The guess
  missed the soft-max fields by up to a centimetre, so faces on the line were left out of their region and the
  window frames and roof edges came out stepped (the "white streaks" and the roof gap).
- Each panel's folded-in edge now follows the smooth shell's normal (nearest point on the uncut shell). A cut
  edge's own normal could point outward, so the dark gap strip stood out of the body at the roof rails.
- Body lines read off the reference photos and drawn our way (`sculpt` in the plan): bulging front fenders, a wide
  rear haunch, a crisp lower door crease that rises toward the back, low ridges either side of the hood scoop.
  The body side has more section points so the crease stays sharp.
- Front: taller trapezoid intake, open corner intakes with mesh, headlamps swept further back; thicker arch cladding.

## v1.2 (Dec 20, front, rear, crease, inner parts)

- Front: upright face (flatter nose cap), tapered shield grille with four bars, black lower bumper rising at the
  corners, angled corner intakes and a low slot (open, with mesh), headlamps riding the grille's top corners.
- Rear: upright tail, black lower bumper that rises toward the corners and wraps to the arches, upright slit
  reflectors, plate raised above the black.
- Door crease: deeper step with a soft lip above it, so the edge catches daylight.
- Inner parts: flat-four with four opposed cylinders, heads, ribbed cam covers, coil packs, oil pan, belt; finned
  intercooler with end tanks, finned radiator, hoses and intake pipe as smooth tubes, turbo volute, headers; shaped
  seats and dash from side profiles; curved crash beams and round crash boxes; trunk tie-downs, tool tray, lid ribs.
- Inner skins (headliner, door cards, hood and lid insides) are one-sided now. Double-sided, they sat 2.5 cm under
  the roof and won the depth test from far or high cameras, so the roof seemed to vanish into the cabin.
- Offsets (glass, lenses, lamp insides, inner skins) follow the smooth shell's normal, not a cut piece's own normal.
