# How the Sabre WRS is built, and how to build the next car

`sabre_wrs_v2.glb` comes out of these scripts, from nothing but numbers. No Blender file, no scan, no maker's name or badge.

    python build.py out.glb              # the whole car, about 45 s
    python build.py out.glb --outside    # only the outside
    python build.py out.glb --inside     # only the cabin, about 12 s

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
6. **Look with one side only.** The studio pictures drew both sides of every triangle and hid parts that were inside out. The game draws one side. Check with back faces off.

## The parts that move
Each is its own node, standing at the point it turns about, and is named in `MOVES` in `carjoin.js`:
`Steer_Wheel`, `Gear_Lever`, `Gear_Boot`, `Handbrake`, `Pedal_Clutch`, `Pedal_Brake`, `Pedal_Throttle`, `Needle_Rpm`, `Needle_Speed`, and the wheels.
Lamps, screens and mirrors are found by their material: `Sabre_BrakeLight`, `Sabre_ReverseLight`, `Sabre_TailLight`, `Sabre_Indicator_L/R`, `Sabre_DRL`, `Sabre_HeadBeam`, `Sabre_ScreenMeters`, `Sabre_ScreenCentre`, `Sabre_Mirror_L/R/C`.
`carlive.js` works out what they do from the physics (tested in Node), `carview.js` draws it.

## The next car
1. Trace its side, front and top from public photos. Photos are for measuring only, never files in the repo.
2. Copy this folder. In `body.py` change the lines (`HOOD`, `ROOF`, `NOSE`, `TAIL`, `WIDE`), then the cut lines and the lamps.
3. Set the wheel size and the axles, then the paint in `looks.py`.
4. Keep the node and material names above, and everything inside works at once: meters, lamps, mirrors, lever.
5. Give it its own file in `cars/` for how it drives.
6. If its gear lever or its dials differ, change `PARTS` in `carlive.js`.
7. The camera views come from its size; set the driver's eye, and any view you want different, in a `views` block in its `cars/` file (`CAMERA_NOTES.md`).
