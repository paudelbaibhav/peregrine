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
- envfx.js / envfx_sim.js: prayer flags, pigeons, far birds, leaves and litter, rock slides.
- post.js: heat shimmer (POST.heat) and the particle overlay.
- spray.js is gone: river spray is now part of carfx.js / particles.js.

## Licences
Everything is our own code; every texture is drawn in code at start (no image files). No add-on: three.quarks (MIT)
was looked at and kept as plan B (PLAN.md).

## Not in this first version (for the check pass)
- A tight car-only shadow map (PLAN.md section 2, fix 3): the patch and contact spots do the grounding for now.
- Sparks and flames don't feed the bloom (they are drawn after it).
