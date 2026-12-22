# Peregrine

A browser racing game, built one small step at a time.

**Step 1 (done):** one car with its controls and real-car physics.

**Now: track v1, layer 1 (grey shapes).** The first map as plain grey shapes at real scale: a 4.45 km loop
through a city (stone), a river crossing (gravel ford) and a mountain (asphalt, climbs about 90 m), with hills,
banked turns, crests and dips, walls and rails, and the Himalayas far to the north. Each surface grips a little
differently. No colours, textures, buildings or trees yet.

**Layer 2 (base light):** the grey track under a real sun for Bhaktapur on a late-November afternoon (2:15 PM),
a physical sky with a few clouds, shadows from hills, walls and the car, and valley haze that fades the far hills
into the sky. What was chosen and why: `LIGHT_NOTES.md`. Add `?hour=16` to the address to see another time.

**Layer 3 (the land and its grounds):** the grey hills are replaced by land made in Blender with our own add-on,
**Peregrine Terrain** (`blender/peregrine_terrain/`), built on Blender's free A.N.T. Landscape add-on and its eroder.
City, river and mountain zones you can drag decide the shape; five ground textures made from Blender's own texture
nodes (grass, soil, rock, river gravel, city ground) are painted where they belong and baked into `terrain/`.
The road and the driving are exactly as before (`test/terrain.mjs` checks it to the centimetre).
Add `?terrain=grey` to see the old grey hills, `?pgdebug=1` to see which ground is where.
Rebuild: `node tools/export_terrain_fields.mjs`, then `blender -b -P tools/build_terrain.py` (see the add-on's README).

**Layer 4 (trees, in progress):** trees made in Blender by Infinigen (pine, broadleaf, bush), cut down for the browser
and worked out only round the camera, so the same tree stands in the same place every lap but nothing is stored for
the whole map. Full trees within 90 m, flat pictures of them out to 650 m. See `VEGETATION_NOTES.md`; `?trees=off`
hides them. Grass (grass.js) is made by the graphics card round the camera out to 80 m; `?grass=off` hides it.
Stones (6 Infinigen boulders) within 400 m and pebbles within 60 m, also round the camera only; `?rocks=off` hides them.

**Review fixes (Dec 20):** tree trunks and big stones are solid (`solids.js`, physics cases 78-89), an fps counter
top right (frames a second and the slowest frame), a new rock ground without tile outlines, and more sky light in shade.

**Polish, part 1 (lighting):** soft shadows that harden where things touch, hill and house shadows to the horizon,
bounce light and sky blocking from a height map of the land, houses and trees (a shaded street is lit warm by its
sunlit walls), ambient occlusion, and reflections of the world on the car, the river and the road. What and why:
`LIGHTING_NOTES.md`. `?light=base` shows the light layer alone to compare.

## Play it on your laptop

The page loads a 3D model file, which browsers only allow from a web server (not by double-clicking
`index.html`). Any small server works. From this folder:

    python -m http.server 8000

then open http://localhost:8000 in Chrome or Edge. No install or internet needed: Three.js is in `vendor/`.

## Keys

W throttle · S brake (hold at a stop for reverse in automatic) · A/D steer · Space handbrake ·
Q gear up · E gear down · M automatic/manual · L benchmark lap

**Benchmark lap (`bench.js`):** press L, or open `http://localhost:8000/?bench=1`. The car drives itself once round (3 minutes),
and the page saves `peregrine-benchmark-<date>.json` in the Downloads folder: frames a second, the processor's and the graphics
card's time for each part of the frame, place by place. Run it before and after a change.

## The physics bundle

`PHYSICS_CHECKLIST.md` lists every physics and control case we test. **Rule: every new physics feature or bug fix
adds its case there and a test in `test/`.** Run everything with `node test/all.mjs` (or `node test/all.mjs cars/other.js`
for another car). GitHub runs it on every push.

## Files

| File | What it is |
|---|---|
| `terrain.js` | Loads the baked land (terrain/) and draws it: blends the five grounds, no visible texture repeat. |
| `blender/peregrine_terrain/` | The Blender terrain add-on (zones, A.N.T. land, road carving, grounds, bake). |
| `physics.js` | The car's physics. No graphics, so it also runs in Node. Read with `PHYSICS_NOTES.md`. |
| `cars/mx5_nd2.js` | The real car's numbers (Mazda MX-5 ND2), each with its source. Swap this to drive another car. |
| `main.js` | Graphics, keys, camera, speed readout. |
| `track.js` | Track v1: its shape, heights, banking, surfaces, walls, and what the ground does to the car (shared by the page and the tests). |
| `trackmesh.js` | The grey shapes of track v1 (road, verges, walls, terrain, river, distant mountains) as plain arrays. |
| `sun.js` | Where the sun is for a real place, date and time (checked by `test/sun.mjs`). |
| `light.js` | Layer 2: sky, sunlight and shadows, sky light, haze, grade. Every number in `LOOK` at the top. |
| `worldmap.js`, `worldlight.js`, `ssao.js`, `reflect.js` | Polish lighting: the world height map, then shadows, bounce light, AO and reflections (`LIGHTING_NOTES.md`). |
| `views.js` | Fixed spots along the loop for snapshots (`index.html?view=06_the_drop`). |
| `tools/shoot.mjs`, `tools/light_eye.py` | Real-browser snapshots on a machine with no graphics card, and the light eye that scores them. |
| `index.html` | The page. |
| `car_v3.glb` | The blue car from open-blend-eye (`car_v3`), exported from Blender. |
| `sabre_wrs_v1.glb` | Car 2, the Sabre WRS: a WRX-inspired AWD sedan with our own design (`tools/car_sabre/`). Not in the game yet. |
| `test/all.mjs` | Runs every test below against one car file. |
| `test/edge.mjs`, `test/physics_edge.mjs`, `test/lap.mjs`, `test/track.mjs` | Rough driving and controls; physics moves and simulation health; a robot driver lapping track v1; the track and its ground (surfaces, hills, walls). |
| `tools/snapshot.mjs` | `node tools/snapshot.mjs out/`: pictures of the grey track without a browser (a small software renderer drawing the same geometry; no shadows). |
| `test/check.mjs` | `node test/check.mjs`: drives the car without a browser and checks it against the real car. |
| `tools/` | The Blender scripts that made `car_v3.glb` from the open-blend-eye repo. |
