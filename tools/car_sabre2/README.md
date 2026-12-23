# How the Sabre WRS is built, and how to build the next car

`sabre_wrs_v2.glb` comes out of these scripts, from nothing but numbers. No Blender file, no scan, no maker's name or badge.

    python build.py out.glb              # the whole car, about 80 s
    python build.py out.glb --outside    # only the outside
    python build.py out.glb --inside     # only the cabin
    python check.py out.glb              # nothing of the cabin comes out through the body; the car's outer size

It needs numpy, scipy, pillow and meshoptimizer.

| File | What it holds |
|---|---|
| `body.py` | The car's shape as one formula, and every line that is cut in it (doors, lamps, glass, bumpers). **A new car starts here.** |
| `shell.py` | Cuts that skin into panels with 4.5 mm gaps |
| `outside.py` | Lamps, grille, trims, mirrors, handles, wheels |
| `inside.py` | The cabin: dash, meters, wheel, lever, pedals, seats, doors, inside mirror |
| `looks.py` | Materials, and the small pictures (tyre, leather grain, meter faces) made by code |
| `sdfkit.py`, `geo.py`, `glb.py` | The tools: shapes from formulas, simple parts, the file writer |
| `cabin.json` | Where the wheel, the knob, the pedals and the seat are, for whoever sits in it |

## What made the difference
1. **One smooth skin, cut afterwards.** The old car's panels were made apart, so light broke at every joint. Here the whole body is one formula. Panels are cut out of it, so a reflection runs from the bumper to the boot without a step.
2. **The shine comes from the formula, not from the triangles.** Each point's direction is worked out from the shape itself.
3. **Triangles only where the shape bends.** The first cut had 526,000 on the outside. Thinning with a limit of 0.3 mm left about 208,000, and nobody can see it.
4. **Creases first, panel lines second.** If a mesh line does not run along a crease, the light on it looks like a row of beads.
5. **Real gaps, real edges.** Every panel has a rolled edge and a dark return behind it.
6. **Measure against the real one with the photo's own camera.** Solve where each public photo was taken from (a few points you know: axles, lamp
   corners, tyre size), render your model through that camera, and compare the two outlines in centimetres, side, front and back. The eye forgives
   what this finds: our first nose was 10 cm short and nobody could say why the car looked wrong. Lines and numbers stay, photos never go in the repo.
7. **Look with one side only.** The studio pictures drew both sides of every triangle and hid parts that were inside out. The game draws one side. Check with back faces off.

## What bit us
- **A panel line claimed another's strip.** `seam()` must only touch the panels it is given, or a whole gap goes missing (the boot lid's lower one did).
- **Never move points on an open edge** when cutting (`cut()` in `sdfkit.py`): it opens three-cornered holes at the windscreen.
- **A strip narrower than the triangles** (the black lines in the roof) is cut as two single lines, not as one region.
- **Cabin parts can come out through the body**, mostly at sharp corners, and look like torn paint from outside. `check.py` finds them, `tuck()` cures them.
- **A big triangle is tested at all three corners**, not at its middle: the wheel wells stuck out 5 cm.

- **What is painted on a pane needs a second face inside.** The game draws one side only, so from the seat the dark band round the glass was not there, and the wipers
  it hides on a real car stood in full view.
- **Cut a curved line only in small triangles** (`finer()` in `outside.py`): in big ones the band lost all its lower corners.
- **Wipers are judged from the seat.** Parked, they lie in the dark band; the arm holds the blade by its middle and lies under it, or two wipers read as four.

## How close it is
Against the real car's outline, half of it is within 0.5 cm from the side and 0.8 cm from front and back; nine tenths within 1.5 and 2 cm. Length, width
with mirrors and height are within 1, 2 and 0 cm. The list we worked through, biggest first: hood scoop 32 cm too far back, nose 10 cm short, grille 10 cm too
wide and 5 low, tail 9 cm long in the middle, lower front openings 6 to 9 cm low, windscreen foot 4 to 8 cm too far back, exhaust pipes 5.5 cm too far out,
rear shoulders up to 5 cm too wide, mirrors and handles 2 to 3 cm off, rims 1.2 cm small; missing were the lip on the boot, the slats behind the front
wheels, the small wings, the band round the rear, the fuel flap and most of the cabin's layers. All of these are done.

What still differs, and why:
- The lower rear bumper stands out up to 4 cm at its top edge, and the foot of the door mirrors is up to 3.5 cm thinner: dark plastic in shade, which the photos show badly.
- The badges are blank and the names are ours. That stays.
- The handbrake is a lever with a hand on it, where the real car has a switch. The driver's hands need it.
- The centre screen shows our own map and radio, not the maker's pages.
- The headrests sit a little lower, so the driver's helmet and the roof have room.
- Lamps light the world but throw no shadows of their own: that would cost a second view of the world for each.

## The parts that move
Each is its own node, standing at the point it turns about, and is named in `MOVES` in `carjoin.js`:
`Steer_Wheel`, `Gear_Lever`, `Gear_Boot`, `Handbrake`, `Pedal_Clutch`, `Pedal_Brake`, `Pedal_Throttle`, `Needle_Rpm`, `Needle_Speed`, `Needle_Fuel`, `Needle_Temp`,
`Sabre_Wiper_L/R`, `Button_Hazard`, `Button_Window`, `Button_Dome`, `Horn_Pad`, the two stalks, and the wheels. The wipers are laid on the curved glass anew at every angle.
Lamps, screens and mirrors are found by their material: `Sabre_BrakeLight`, `Sabre_ReverseLight`, `Sabre_TailLight`, `Sabre_Indicator_L/R`, `Sabre_DRL`, `Sabre_HeadBeam`, `Sabre_FogBeam`, `Sabre_HazardLight`, `Sabre_DomeLight`, `Sabre_ScreenMeters`, `Sabre_ScreenCentre`, `Sabre_Mirror_L/R/C`.
`carlive.js` works out what they do from the physics (tested in Node), `carview.js` draws it.
**Switches:** each is one function, `press(cabin, name, down)`; the names are in `SWITCHES` in `carlive.js`. A key, a controller button or a test calls the same one, the part moves
and its lamp in the meters lights. **Lamps that light the road:** their places and strengths are in `LAMPS`; `carlamps.js` adds them to every material's light in one
block, with no new shader and no picture. A new car changes the places, not the code.

## The next car
1. Trace its side, front and top from public photos. Photos are for measuring only, never files in the repo.
2. Copy this folder. In `body.py` change the lines (`HOOD`, `ROOF`, `NOSE`, `TAIL`, `WIDE`), then the cut lines and the lamps.
3. Set the wheel size and the axles, then the paint in `looks.py`.
4. Keep the node and material names above, and everything inside works at once: meters, lamps, mirrors, lever.
5. Give it its own file in `cars/` for how it drives.
6. If its gear lever, its dials, its lamps or its wipers differ, change `PARTS` and `LAMPS` in `carlive.js`.
7. The camera views come from its size; set the driver's eye, and any view you want different, in a `views` block in its `cars/` file (`CAMERA_NOTES.md`).
