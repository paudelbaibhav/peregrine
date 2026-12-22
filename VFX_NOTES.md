# Visual effects: notes (Dec 20 2026)

Plan and research (with sources for every claim): game-map/vfx/PLAN.md, SOURCES-car.md, SOURCES-environment.md in the
project files. Checks: PHYSICS_CHECKLIST.md 167-185 (test/vfx.mjs, test/envfx.mjs). ?fx=off leaves every effect out.

## Files
- vfxsignals.js: the four tyres' own numbers from the physics each frame (contact point, slide speed past the grip peak,
  load, slide power). Read only.
- carfx.js: what the car throws into the world, from those numbers and the surface table (SURF_FX): smoke from hot
  rubber, rubber marks, gravel ruts, wet prints, dust and stones, river spray and rings, dirt and wet body, brake disc
  heat, sparks, crash bits, exhaust pops. Plain maths, tested in Node.
- particles.js: the particles (one CPU-moved pool; soft puffs, bright bits, small solid bits). Soft puffs are drawn
  into a half-size picture faded against the scene depth and laid over the picture after motion blur (post.js).
- marks.js: tyre marks, one fixed ring buffer of strip pieces (MotoGP's method), multiplied onto the lit road.
- carlook.js: the dark patch under the car and under each tyre, flat tyre bottoms with a slight bulge, dirt, wet,
  brake glow (shader additions to the Sabre's materials by material name: Tyre, Disc, Paint, BlackPlastic, ...).
- wind.js: one wind for everything (breeze + gusts + each car's push, wake and swirl), CPU and GLSL.
- envfx.js / envfx_sim.js: prayer flags, every bird, leaves and litter, falling leaves, the market's rolling fruit.
- ambient.js: the small plane, the airliners' trails, dust devils, butterflies, sun flare.
- post.js: heat shimmer (POST.heat) and the particle overlay.
- spray.js is gone: river spray is now part of carfx.js / particles.js.

## Licences
Everything is our own code; every texture is drawn in code at start (no image files). No add-on: three.quarks (MIT)
was looked at and kept as plan B (PLAN.md).

## Not in this first version (for the check pass)
- A tight car-only shadow map (PLAN.md section 2, fix 3): the patch and contact spots do the grounding for now.
- Sparks and flames don't feed the bloom (they are drawn after it).

## Water drops (Dec 20, check 196-203)
waterdrops.js: every drop on the windscreen and the body sides is a real drop: held by the surface, pushed by the air and
the car's g-forces, run down by gravity, merged when touching, dried by evaporation. carfx.js steps them; carlook.js
draws the windscreen drops (a grid on the real curved glass, found by rays) and shifts the paint's bead pattern back as
the beads slide. Research: game-map/vfx/RESEARCH-water-drops.md.

## The living world (Dec 22, checks 360-370)
Asked for: falling leaves, leaves on the road that move as you drive, floating clouds, a sky that changes, birds, planes with white
trails, moving market flags, fruit that falls as you pass. Much of it was in the game and nobody saw it. Why, and what was done:

- **Leaves vanished past some 6 m.** They were squares with a cut-out picture; the picture's small copies average to less than the
  cut-off, so a leaf a few steps away was nothing at all. They are real folded leaf shapes now (16 triangles, no cut-out), so they
  hold to 80 m. Any small cut-out card has this fault: prefer a shape.
- **They lay where the car never went**, strewn at random round the camera, some appearing close by. Now every 2 m of road has its own
  (`layStep`), the same each lap, thick under leafy trees, thin where wheels run, laid 88 m ahead. The nose throws them up and out.
- **Falling leaves:** 1,400 in one box that travels with the camera, moved by the vertex shader alone (`airGLSL`): no processor time. They
  thin out with the wood (`S.trees`), lift over the bonnet and roof and never enter the cabin.
- **Birds** circled 500 m off, some inside hills. Now they turn up ahead, over the land that is under them now. New: flocks that cross
  the view, groups at the road that burst up 1 to 1.6 s before the car, bursts out of trees. One mesh for all of them.
- **Planes** passed overhead; the chase camera sees some 12 degrees up. The small one now crosses ahead. Three airliners draw trails
  between 3 and 18 degrees up, behind the clouds (they read the clouds' map).
- **Market cloth stood still:** it was part of the farms' solid mesh. `Builder.hang()` in fillmesh.js marks what is free (`aFree`), and the
  farms' own shader moves it in the shared wind.
- **The wind's car** was sent 1,300 m too high to the shaders, so flags never whipped (`wind.js`).
- **Clouds** drift 2.4 times as fast as real ones and the cover breathes (`CLOUDS.swell`). The sun stays at 2:15 PM.

**For sound:** `envfx.sim.wings` are the birds that clap as they go up (in use, main.js `world()`); `envfx.sim.allBirds()` gives every bird with its kind and place, `envfx.sim.nearTrees` the leafy trees near the camera,
`envfx.sim.events` what happened this frame (`birds` that burst up, `fruit` that fell) with its place, `ambient.state` the small plane.

**Cost** (High, 1424 x 695): see the table in the commit; no more shaders than before, no new picture files. Paid for by drawing the
flags and their shadows only from where they can be seen, and by joining the small plane's nine pieces.

**Looking at it moving without a browser:** `tools/headless/drive.mjs` drives the real game on rails with the effects on, its clock
stepping one frame at a time.
