# A new track, from idea to finished: the guide

For a fresh session with no history. Work through the stages in order; each has what goes in, the tools, the values that
worked, the checks that must pass and the mistakes already paid for. Written Dec 22 2026 from the first map (Bhaktapur, the
river, the mountain road, the Himalaya). The notes files (`*_NOTES.md`) hold the why; this file holds the how.

**Where a new track's own things go:** a folder in `worlds/`, by the template in [NEW_WORLD.md](NEW_WORLD.md), which has the order of work and the commands. This page is how to
make each part of it good. Where a stage below names a table in a code file (LAYOUT, SETPIECES, WATERWAY ...), that table is now a field of the world's own file.

## What Susheel gives, and what you do

| He gives | Why you can't | If it is missing |
|---|---|---|
| **The idea**: where it is, what the lap goes through, the mood, the season and time of day, the road types | it is his game | ask one question: "Where is it, and what should the lap drive through?" |
| **Photo textures**, 4K, CC0, from Poly Haven (colour, OpenGL normal, roughness), as zips in `4k/` | Poly Haven and ambientCG are blocked from the cloud machine | ship a list by name, 10 to 13 for the ground and road, about 9 for walls and rocks, 5 to 10 for farms and plants (stage 6 says which kinds) |
| **Height files**, only if real mountains show in the distance: Copernicus GLO-30 GeoTIFF tiles of 1 x 1 degree, in a folder such as `mauntaains/` | the download needs his browser | the made-up ring of hills in farworld.js |
| **His laptop**: a drive after each push and one benchmark lap at the end (Esc, Settings, Checks, Test lap) | the cloud machine has no graphics card | nothing replaces it |

Everything else is yours: the lap's shape, the land, the edges, plants, water, sky, sounds of wind in the trees, optimization,
tests, notes. Write the plan first (one page: the lap, its stretches, what stands beside each) and show it, then build it all in one go: "all you
need is track idea" (Dec 22).
Push often, each time with the pull command and one line on what's new. He finds what's wrong by driving, so believe him over the scores.

## What he wants, every time
- Hyper-real, the best version first. No placeholders, no rough first version.
- Nothing invisible: whatever stops the car is a real thing you can see.
- Natural: no straight water edges, no slabs, no ruler lines, nothing on a grid, nothing that loops.
- Never bring back: pointy rock pillars, box-shaped rock walls, stones in front of a forest's edge, rolling boulders and rock
  slides, a road or bridge at the river crossing, a thin straight sheet of water, dark slopes, water you can't see from the road.
- Real physics from real sources. No made-up numbers.

## Budgets (High, at 1424 x 695; keep to these from the first day)

| What | Budget | The first map, before and after the optimization |
|---|---|---|
| Triangles a frame, every pass together | 7 million in the open, 12 million in dense forest | city 8.6 -> 3.9, market 18.4 -> 7, jungle 41.5 -> 12, ford 14.5 -> 4.5, climb 13.3 -> 6.1, summit 16.9 -> 6.0 |
| Draws a frame | 1,300 | 1,513 to 1,694 -> 986 to 1,310 |
| Fully lit pixels per screen pixel | under 3, forest under 5 | 3.6 to 6.7 -> 1.8 to 4.8 |
| **Pictures (textures) a material reads** | **16 at most, on every quality level. No exceptions** | at most 15 |
| Texture memory | 1.3 GB on High, 0.7 GB on Low | 1,400 -> 1,274 MB in the city, 1,322 once the jungle has been in view; Low 1,259 -> 611 MB |
| Download | under 350 MB | 323 MB |
| Shaders | under 100, all built before the lap | 135 -> 92; 106 since the ghost look is built while loading |
| One tree | 5,000 to 8,500 triangles close by, a half and a third of its cards further out | |

The 16 is a hard limit of Windows graphics cards. Past it a material simply isn't drawn: the hills were see-through on his laptop and
perfect on the test machine, which allows 32. Before you add a picture to every material, take one away.

---

## Stage 0. Copy the setup
1. Branch from the newest `claude/...` branch, never main. Read UPGRADE_MAP.md first (the path and the bar for anything new), then HANDOVER.md, OUTLINE.md, this file, ROADMAP.md.
2. `node test/all.mjs` and `node test/all.mjs cars/sabre_wrs.js` pass before you change anything. The crash file times itself, so it
   fails when something heavy runs beside it: run it alone before believing it.
3. The drawing machine without a graphics card: `tools/headless/env.mjs` (the real game in Node, drawn on the processor). It needs the
   packages `gl@9.0.0-rc.10` and `@napi-rs/canvas` in a folder outside the repo (GLENV) and Python with Pillow. One game takes about
   6.5 GB, so one at a time. `serve.mjs` loads once and then takes any number of small scripts.

**What can be used again:** all of the engine. What belongs to one place is in `worlds/<name>/world.js`; what all worlds still share (the house kit, the ground pictures, the
species of tree, the farm and market builders) and how to give a world its own is the table in [NEW_WORLD.md](NEW_WORLD.md), section 4.

## Stage 1. The lap (`layout`, `adjust`, `heights`)
- `layout` is a list of straights and arcs; two straights and the last corner are solved so the loop closes (`adjust`, 'CLOSE').
  `heights` is the height by distance. 4 to 5 km, 15 to 20 turns, at least three road types and one place to look out over the land.
- Values that worked: city 10 m wide, gravel 12, asphalt 14; hairpins of 17 to 18 m radius; climbs of 90 m in 1.5 km; gentle waves
  of 0.45 m over 170 m so no stretch is dead flat.
- Surfaces come from SURFACES with their sources (SURFACE_NOTES.md). A new road type needs real numbers and its checks.
- Checks: `test/track.mjs`, `test/lap.mjs` (a robot drives it: 0 spins, 0 wall hits), `test/road.mjs`.

## Stage 2. The land (Blender, then the edges shape it)
```
node tools/export_terrain_fields.mjs
blender -b -P tools/build_terrain.py -- --ant <folder with ant_landscape>
```
- Then `node tools/edges/make_land.mjs`: it notices the new bake, keeps it as it came (`terrain/*_base.*`, heights and ground maps
  together) and runs every step of stage 3 on it. The bake keeps the photo grounds the game already has. (Rehearsed on the first bake: the
  same files came out. Not yet with a really new one: look at it well.)
- The road decides the height under and beside itself; Blender only adds the land between (test/terrain.mjs: the same to 0.01 cm).
- Land types that worked: city 9 m gentle, river 24 m rolling with 2 erosion passes, mountain 80 m ridged with 4. Grid 4 m near the
  road, 16 m further out.
- Keep the land low on the side where the big view is, or a hill hides it (the first top did).
- Mistakes: rock too pale and on every bank (only over about 40 degrees now); a plaid pattern from resampled hollows; fields
  that looked like camouflage (plots with banks fixed it).

## Stage 3. What stands at every metre of the edge
Order matters, so one command runs it all (50 s), after any change to the land, the lap or the edges:
```
node tools/edges/make_land.mjs plan
```
It runs make_edge_plan (what stands where), shape_land (walls, drops, the ford), paint_water_ground (pebbles, cliffs, the gravel banks),
make_fields and carve_hills (gullies, ledges and scree on every slope no car can reach). Then, if test 370 fails, bake the river's current again (stage 8).
- The land chooses: it falls 3.5 m within 10 m -> rail or stone parapet 1 m past the edge; it rises 4 m within 10 m -> a rock wall 2 m
  past the edge; gentle or flat -> open ground of **4.5 to 7.5 m** to trees, boulders, a fence or a terrace wall.
- On a mountain road: wall uphill, rail or parapet downhill, in turns of about 120 m, the land behind the rail cut to a real drop,
  the hill behind the wall climbing on (38 m at most). No rock run under 22 m, no rock over land that falls away behind it.
- Rock walls are their own mesh (rockwall.js): beds, joints and blocks from 3D noise, leaning back, rounding into the hill.
- Bare slopes come out right by themselves: carve_hills runs water over them, `hills.js` says what lies where, grass and scrub follow. Never
  place mounds or rocks by hand there. The far land is not drawn under the near one, or it comes up through the valleys as smooth mounds.
- Checks: tests 420 to 428 (the hills and the ford), test 340 (a visible thing on every metre), 333 and 335 (open ground drivable), 96 and 96c (no sign in rock).
- Mistakes: open ground 12 to 22 m wide felt like an invisible wall; a boundary kept across the water after the bridge was gone.

## Stage 4. The road
- Each surface is drawn from three or four photo sets that blend in patches of a few metres to 20 m, pulled toward one colour, so no
  stretch repeats and none looks like another road.
- Cost: three draws for the whole lap's road, edges and posts.
- Signs go to the other side or earlier when the wall there is rock.

## Stage 5. Buildings and set pieces
- Houses from a Blender kit (`tools/houses/make_house_kit.py`): 12 made by hand, 32 generated with their own storeys, windows and
  roofs. Merged into blocks of 60 m of street, each with a near and a far version swapped at 170 m. One material for the whole town.
- They thin out toward the country (170 m), stand 0 to 3.4 m back from the road, and break the repeat with their own texture offsets,
  grime, streaks and old brick.
- Farms, sheds, stalls, a mill, a shrine: fill.js places, fillmesh.js builds. Always past the boundary, on a plinth into the lowest
  ground under them. Spread them along the whole lap, not only its first half. Poles stand at house corners, never through a house.

## Stage 6. The ground, stones and textures
- Pack every set at 2048 from the 4K zips (`tools/road/make_road_textures.py`, `tools/edges/pack_edge_textures.py`,
  `tools/fill/pack_fill_textures.py`, `tools/houses/pack_house_textures.py`, `tools/pack_ground_textures.py`): one picture of colour +
  roughness, one of normal + height + shade. 4096 costs four times the memory.
- Kinds to ask him for: grass with rock from the air, a rocky slope, river pebbles, sandy gravel, dry field, town paving, three
  asphalts of different age, two bricks, slabs, roof tiles, two cliff rocks, mossy rock, dry-stone wall, concrete wall, bark.
- The colour follows the land: height over the valley floor, the sunny side dry and gold, the shady side greener, wet and low lush,
  steep bare. Tints change the hue only, never the brightness (darker tints made half the map black).

## Stage 7. Trees, grass and plants
- Trees are grown by `tools/vegetation/trees2` ([README](../tools/vegetation/trees2/README.md)): leaf pictures, bark, trees with three levels and a
  shadow model each, far cards. A new kind of tree is one line in `sprays.py` (its leaf) and one in `grow.py` (its shape), then `make.sh`.
- Judge every level at the distance it is seen from (28, 60, 95 m on Low), in sun and against it, beside a photo of that kind of tree: a pine must read as a pine at 60 m.
- Judge a tree on its own with `tools/headless/tree_look.mjs` (8 seconds), from 4, 7 and 16 m, in sun and against it, before opening the game.
- Then run `tools/headless/bench_trees.mjs` and write each new tree's `leafK` and `cardK` into trees.json, or it loses its leaves with distance.
- Levels: full tree to 32 m, half the cards to 100 m, a third to 150 m, then one flat card to 880 m. Room before going back: 5, 10 and 30 m.
  A sixth of the cards from 70 m was tried: spiky crowns with dark blots and ragged trunks. Look at the levels side by side at their real
  size with `tools/headless/tree_levels.mjs` (12 seconds) before trusting the numbers.
  Each change dissolves over 0.8 s. **Never bring the 150 m or the 0.8 s down**: that is the popping he saw.
- Leaves must write depth (three.js' loader turns it off for blended materials: vegetation.js puts it back), or clouds show in front of trees.
- A forest is a row of trees right behind its edge, a lower storey of shrubs on a 2.6 m grid, a dense roof; thinning toward water, never
  stopping dead. Grass from 1.2 m past the road to 140 m.
- Keep a view open to each thing he must see (vegplace.js vistas).
- Checks: test/vegetation.mjs, test/vegstream.mjs (at 108 and 220 km/h no jump, no hole, no tree too coarse), test/solids.mjs.

## Stage 8. Water
- One body from source to end, in the river's own frame (waterway.js): speeds from one discharge (25 m3/s), so it narrows fast and widens slow.
- A crossing is a gravel bar a hand under the river's level, the road fraying into it over 24 m. Physics water stays 12 mm deep (0.2 g).
- No straight edge anywhere: ragged thin water, ring-shaped pools, wandering banks.
- The road must see it: open rails and low land on that side.
- Checks: test/water.mjs.

## Stage 9. Sun, sky, clouds, far mountains
- sun.js: the real place and a real date and time. Try four times and pick by eye; long shadows across the road make it hard to read.
- sky.js makes the sky and the haze from the same air. `AIR.mie` is the dust: the clean-air value gives about 210 km of view.
  LOOK.sky has two strengths, the sky you see and the light it gives; clean air alone makes shade 8 times darker than sun.
- Clouds are traced into a map of the sky, a tile a frame, never drawn over the world. Keep them out of the side where the peaks are.
- Real mountains, about a minute each:
```
python3 -m pip install tifffile imagecodecs numpy scipy pillow
python3 -I tools/far/bake_himalaya.py <tiles> far tools/far/place.json
python3 -I tools/far/bake_hills.py <tiles> far terrain/terrain.json tools/far/place.json
```
  place.json is the place it is seen from. True to the map can look small: the first spot was 66 km off and the peaks were a thin strip, so
  the map moved to a valley 20 km from them, and they were raised 1.28 times. Highest peak about 17 degrees up; at 1.4 times it left the picture.
- The far land gets 50 to 66 % of the haze. The range is drawn after the sky at the sky's own depth, so nothing far fights with anything near.
- Credit the height data in the help panel. The big files stay out of what the game loads.
- Checks: test/farworld.mjs, test/sun.mjs, `tools/headless/bench_haze.mjs`, `bench_sky.mjs`, `cloud_live.mjs`.

## Stage 10. The look
- Soft film grade, AgX, exposure 0.5 with eyes that adjust in streets, bloom 4.5 %, light grain. His picks: leave them.
- What a new player starts with (his picks, Dec 22), the same on every track: quality High, chase view with the long lens (`camLens` in main.js), motion blur short, 1/120 s (`POST.blur`), light shafts on, smoothing on, automatic gears, stability control on. Only the quality, the mini map and the best lap are remembered between visits.
- Smoothing (post.js TAA): every pixel must read **its own** history. Until Dec 22 the camera's sub-pixel shift was not taken out when the
  history was read, so a still picture moved by 5 of 255 every frame and came out soft. test/smoothing.mjs holds it now. The scene may be
  drawn smaller than the screen; the smoothing builds the full picture, so 75 % looks like full size did before.
- Shade in corners (ssao.js) reads the depth from the middle of a depth pixel, or a dark stripe shows low on the road.
- Every material writes a finite colour (reflect.js), or one bad pixel turns the car black.

## Stage 11. Life
Birds, leaves, dust, butterflies, flags, a plane now and then: at random times (exponential waits), all moved by the one wind (wind.js).

## Stage 12. Speed: what to have on from the start
Never trade the look. Every step below gives the same picture for less work. The lesson of the first map: nearly all the waste was
drawing things nobody could see, five times a frame (depth for the shade, the picture, two sun shadow maps, the car's reflection).

1. **Order** (draworder.js): near and solid first, then what they hide; sky last. New meshes: give them a name and a line in the table.
   Fully lit pixels fell 21 to 48 %. Trees are listed nearest first (vegstream.js).
2. **Only what a view sees** (cull.js): `splitMesh` cuts big still meshes into tiles of 150 to 200 m; `meshCopies` gives every instanced thing
   its own list for each view. Never set `frustumCulled = false` on something with thousands of copies.
3. **Shadows from lighter models**: a tree's leaves throw their shadow from the level below, plants from their far version; trunks and stones
   near by throw their own (a coarser one's corners would poke through and darken them). The far map takes the lightest, and the car isn't in it.
   Tree shadows stop at 70 m: 150 m was tried and turned the hillsides dark, which he has turned down before.
4. **The car's reflection** photographs the street once for each 32 m and is painted from those photos every frame (carworld.js): flat trees, no undergrowth (reflect.js setCheap).
5. **Join pieces** (carjoin.js): one mesh for each material that moves together. The car went from 220 pieces to 71.
6. **No repeated work**: still things have `matrixAutoUpdate = false`, matrices are worked out once a frame, see-through sheets are drawn once,
   and the sun is on every layer a camera uses (a light missing on one made three.js look up 78 shaders a frame).
   In loops over thousands use `Math.sqrt`, not `Math.hypot`.
7. **Loading**: textures are packed in workers and kept in the browser's store, so only the first start does the work; shaders are built for the
   picture they are drawn into, behind the loading text, and `warmup.js` draws everything there is once, so nothing is first used in the middle of a drive (`tools/measure/stalls.mjs` checks it); nearest-point questions (road, river) work out their candidates once a cell.
8. **Quality levels** change resolution, shadow map, texture size and effects. Never the trees, the houses or the distances.

How to measure: count first (triangles by pass and by mesh, draws, pictures, memory), then fix the biggest line. On the laptop, **Test lap** (Esc, Settings, Checks) drives the
lap by itself for three minutes and gives the time of every pass; ask him for that text, and let it decide the order.

## The same rules on a road network (Dec 25, 2026)

The rules above are for every road, not for the first lap alone. His words: "the whole game has to be the hyper realastic with all the rule we followed on first track". What each stage becomes when there are 57 km of road instead of 4.5, and where a rule can't be carried over as it stands:

| Stage | On the network | Where |
|---|---|---|
| 3. Edge, land falls 3.5 m within 10 m | steel rail on the highway, concrete blocks on lanes and main roads, whatever rises behind the drop | `netside.js` planSide |
| 3. Edge, land rises 4 m within 10 m | a face of the hill's own rock, 24 m or longer, its height following the hill; stone and gabion walls on some of the lower cuts; never within 70 m of a junction or in the village | `netside.js` rockCut, `rockwall.js` |
| 3. Edge, gentle land | boulders in groups, low dry walls in runs, thickets and saplings from 2.9 to 30 m, taller trees in clumps within 60 m; stones never in a row and never before a wood | `netside.js` roadStones, `vegplace.js` roadBelt |
| 3. Nothing invisible stops the car | what stops it is a box of the very thing you see; between the roads the land is open to drive | `track.side.blocks` |
| 4. Road surface | asphalt breaks off in bites of up to 1 m, no line drawn with a ruler; brown earth and stones from the gravel road's scan, never the pale strip he turned down on Dec 20; grass creeps in from the land; mended patches on lanes; steel joints and dirt at the kerb on bridges | `litepaint.js` NET_PAINT, for every quality level |
| 6. Ground | dry leaves under the woods and cropped grass with earth in patches, two Poly Haven scans, only on the land past the lap | `terrain.js`, `tools/polyhaven.py` |
| 7. Grass | stands with a wide foot and blades of every height, lower towards the wheels; the round tufts read as balls on a slope | `grass.js`, `tools/vegetation/make_grass.py` |
| 7b. Grass, the second pass (Dec 25) | all eight stands drawn blade by blade, blades 4 mm wide, patches of green, olive and straw 10 to 40 m across, thin grass in drifts with bare ground between, no straight foot further off; leave the top 6 % of a picture empty or the stand above it in the sheet shows as orange lines in the air | `grass.js`, `make_grass.py` |
| 8. Trees near and far (Dec 25) | clustered leaves, lobed crowns, bark from scans, deeper greens that differ from tree to tree, specks of leaf far off, stems that lighten slowly from the foot | `tools/vegetation/trees2`, `leafcut.js`, `vegetation.js`, `worldlight.js` PG_BARK |
| 9. Clouds (Dec 25) | many small clouds with ragged edges, flat grey bases, crowding toward the horizon: a gentle slope at a cloud's edge (`slope`) that the billows can cut deep into (`carve`); a steep edge gives hard lone blobs with holes | `clouds.js` |
| 10. Dirt road (Dec 25) | two worn hollows, ragged tufts between, dry leaves each their own, green and litter closing in from the sides, no straight line anywhere | `litepaint.js` NET_PAINT kind 5 |
| 8. Water | round stones of every size along both shores, green of snow water | `netside.js` roadStones, `watermat.js` |
| 2. Rock too steep for the land | a cliff is its own mesh along a line (`CLIFFS` in `plan.py`), in the rock walls' paint; check from the road that you see the mesh and not the land behind it (a mesh wound the wrong way looks like a flat wall) | `cliffs.js` |
| 2. No pointed hills | peaks narrower than 60 m are rounded; look for needles where two cuts or two gullies meet | `make_land.py` |
| 12. Speed | the same 16 pictures a material, the same budgets | `tools/measure/measure.mjs` |

Not carried over: every metre by hand. The lap's edge was planned metre by metre; here a rule and a fixed seed choose, so look at a road from the driver's seat every few hundred metres before calling it done. A new area (steps 4 and 5) starts from this table, with its own photos, and is judged on Low beside the old lap at the same setting.

## Stage 13. Before every push
1. Pictures at the same places before and after (views.js; `tools/headless/serve.mjs`), and frames while driving where something could pop.
2. The counts again, against the budgets. `env.mjs` prints "A MATERIAL WITH n PICTURES" past 16: that must never appear, on any level.
3. `node test/all.mjs` for both cars. A new thing brings its own check.
4. One change, one push, so each can be undone alone. If a change makes the look worse and you can't fix it, take it out and say so.
5. Rebuild the land only when no pictures are being made.

## Stage 14. Release
- Notes: a line in OUTLINE.md for what exists, ROADMAP.md for what's done, a `*_NOTES.md` where the why matters. Add new mistakes to this file.
- On his laptop: `git pull`, Ctrl+F5, a lap on High, then L for the benchmark. 60 fps on High is the goal.
- The track is finished when he has driven it and says so.
