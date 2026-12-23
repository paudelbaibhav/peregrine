# Crash damage

Susheel, Dec 23: work on crash models; bend the car's own body rather than swap models; "to much crash should look like they are crashed and damage actually".
There are no crash models. **One system bends any car, and each car brings its own short list of parts.** It only changes looks: the physics never reads it.

| File | What it does |
|---|---|
| `damage.js` | The thinking, plain maths: how deep a hit goes, what it does to every point, what breaks, hangs and falls. Tested in `test/damage.mjs` |
| `damageview.js` | The drawing: bends the car's own mesh a little a frame, lets go of loose parts, scrapes the paint, makes it whole again |
| `damagelook.js` | Pieces of shader: scraped and flaked paint, bare metal, scuffed plastic, the web of cracks in the windscreen |
| `cardamage.js` | The game's side: takes hits from the physics (`trackState.hits`), throws glass, bits and steam, puts out broken lamps |
| `cars/<car>_damage.js` | **The car's own list**: its parts, where they hang, how much they take |
| `tools/car_inner/build.py` | Makes what is behind the skin (`cars/<car>_inner.glb`): beam, radiator, engine, frame, wheel towers, boot floor, door beams |

`?damage=off` leaves the car whole. R and the start of a timed lap make it whole again.

## How deep
Crash investigators work out a car's speed from its crush: the energy to crush a car c metres deep is `width x (A c + B c²/2)`. A and B are measured in crash tests
(742 N/cm and 109 N/cm² for a saloon's front: JS Held, *Vehicle Frontal Crush Stiffness Coefficients Trends*). The energy is what `crash.js` took out of the car
in that hit. Checked against a real test: a 1,850 kg Outback at 56 km/h ended 44 cm shorter (NHTSA NCAP-KAR-15-005); this gives 41 to 47. Below 8 km/h nothing bends.
What is crushed already is harder to crush further, so hits add up as they should. Side, rear and roof are softer [estimates, named in the file].

What was d metres behind the skin moves less the further back it is, so the nose is short, the wing shorter, the door where it was. A sheet that got shorter has to
go somewhere: it folds, and a bonnet, held at both ends, stands up like a tent. A tree goes in deep and narrow, a guardrail only at its own height.

## Up to the wall (Dec 23)
The physics' box stays its full size, so a car with 60 cm less nose used to stand 60 cm off the wall. A real one goes on into the wall while its nose folds. So the **drawn** car goes on by what its skin lost on
the side that touches (`shorter`, `stepLean` in `damage.js`, put on the pose by `place` in `cardamage.js`), stays there a tenth of a second or as long as it leans on the wall, and gives it back over the next few metres.
The physics knows nothing of it. The bumper camera doesn't go along: it would be inside the wall. The dark patch under the car now lies on the road when the car is on its side or roof; it used to hang over the wheels.

## What keeps it from ever costing a freeze
- **Prepared while loading.** Behind each mesh's own points stands a finer copy, on the graphics card before the start. A whole car draws the first copy, exactly as
  before. The first hit only changes which part of the list is drawn; R changes it back. Every shader is built and every piece drawn once behind the loading text.
- **A little a frame.** At most 2.5 ms of bending a frame, nearest the hit first, and only what moved is sent to the card.
- **Loose parts are drawn in two goes**, their paint and the rest in plain finishes, and stay out of the corner shade and the car's reflection.
- **The first run of a function is ten times slower than the later ones**, so a rehearsal crash is worked out (never drawn) at the end of the loading.

| High, the same place | Whole, before this | Whole, now | Wrecked on all four sides |
|---|---|---|---|
| Triangles, draws a frame | 4.20 M, 865 (city) | the same | 0.6 to 0.8 M more, about 60 draws more |
| A hit | | | 3 to 13 ms of one frame on the cloud machine, then 2.5 a frame for half a second; 0.5 MB a frame at most |
| Shaders | 98 to 100 | the same | none built in a crash |
| Download, loading | 332.6 MB | 1.5 MB more | about 1.3 s of work more while loading (cloud machine) |

`node --expose-gc tools/measure/crash.mjs high` measures it: every kind of crash in the whole game, about a minute.

## A new car
1. Its line in `tools/car_inner/build.py`, then `python3 build.py <car> ../../cars/<car>_inner.glb`.
2. Its list, from the Sabre's. `nodes`: which of the model's nodes the part is; `with`: what lies on its inside; `box`: cut it out of a bigger node (the roadster's bumpers).
   `breaks`, `loose`, `off`: metres of crush at that part. `hinge` or `hang`: the point and the axis it swings about. `tent`: a lid that folds up. `glass`: `laminated` cracks and stays,
   `tempered` falls out. `lamp`: which light goes out. `stays`: never flies off whole. `back`: what its other side is made of. `keep`: what never bends, the cabin with whoever sits in it.
3. `export { DAMAGE } from './<car>_damage.js'` in the car's file. No other code. The roadster (`?car=roadster`) is the proof.
4. Look: `tools/headless/crash_look.mjs` draws any hit in seconds. Then `node test/damage.mjs` and `tools/measure/crash.mjs high car=<car>`.

## Left for later
A damaged car drives as a whole
one does (Susheel's call of Dec 20: the only punishment is the time you lose). Pulling to one side or losing power would be a new choice of theirs.
