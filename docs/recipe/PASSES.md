# Peregrine: every pass, in building order

How the first world and car were made, pass by pass, so that the next one starts from the methods and not from zero. Start with [START_HERE](../START_HERE.md); this is its detail.
Read from the code on December 23, 2026. Constants, files and commands were read in the code; a score, a count or a time is what the notes or commits report. "Not checked" means exactly that. Paths are from the repo's root.
Section 22 lists what still belongs to one world or one car, section 23 what is lost. "The owner" is Susheel.

**Three jobs, as the code sees them today**
- **A new world**: a folder `worlds/<name>/` with `world.js`, its own land folder and `plan.js`, and one line in `worlds/index.js`.
- **A new route in the same world**: *the code has no such thing.* One world file holds one lap (`world.js`, `MUST`: `layout`), and the land, the edge plan, the houses and the hills are all shaped round
  that one lap. Today a second route is a second world folder that copies `place`, `time`, `base` and points to the same shared pictures. It gets a new land and, if it has a city, a *different* city. Two routes on one land is a build of its own.
- **A new car**: a file in `cars/`, a model, a line in `cars/index.js`.

**The idea, the bar and the budgets.** Read `docs/UPGRADE_MAP.md` first. The bar that every pass below shares (High, 1424 x 695): 7 M triangles a frame in the open, 12 M in dense forest; 1,300 draws; 16 pictures in one
material on every quality level; 1,300 MB of textures on High, 700 on Low; 350 MB download; 100 shaders, all built before the start; 3 fully lit pixels for each screen pixel, 5 in forest; 60 frames a second on the owner's laptop.

**Set up the machine once** (none of it is in the repo)
```
mkdir glenv && cd glenv && npm i gl@9.0.0-rc.10 @napi-rs/canvas        # GLENV: draws the real game without a graphics card; also needs xvfb, python3 with Pillow
python3 -m pip install bpy==5.3.1 numpy scipy pillow meshoptimizer opencv-python-headless tifffile imagecodecs
npm i --no-save puppeteer-core @sparticuz/chromium                      # only for tools/shoot.mjs, hud_shot.mjs, tree_bench.mjs
```
The A.N.T. Landscape add-on (land) and MPFB, MakeHuman's add-on (driver) are separate downloads. The raw pictures in `4k/` and the height files in
`mauntaains/` are in the repo, but a small clone leaves them out (`git sparse-checkout add 4k`).

**Looking at your work**
```
GLENV=<glenv> DIR=/tmp/s xvfb-run -a node --expose-gc tools/headless/serve.mjs      # loads once (~40 s, ~6.5 GB, one at a time), then runs every NAME.js dropped in DIR
   e.g. a.js:  view('27_market'); tick(20); shot('/tmp/s/market.png')
GLENV=<glenv> DIR=/tmp/d xvfb-run -a node --expose-gc tools/headless/drive.mjs       # moving, effects on: run(s0, metres, v, each), still(seconds), shot(file)
```
For another world put `WORLD=<name>` in front and `QUERY='?view=01_lap'` for serve.mjs; its views are `01_lap` to `12_lap` (`views.js:31`). `tick(20)` is this page's suggestion, no number is recorded.
Queue no picture before the tool prints "ready", or the car is missing. Never rebuild the land while pictures are being made.

---

## 1. Research and references

**Goal.** One page before any code: the lap, its stretches, and what stands beside each. For every thing: five details that make it read as real and five that would give it away (`UPGRADE_MAP.md`, path step 2). Every number for physics has a source.

**What worked.** Real place, date and hour first (Bhaktapur, November 20, 2:15 PM), since season decides grass, crops, snow and haze. The lap was cut into 12 stretches, each with "what stops you, the middle ground, the set piece".
Nine reference photos from Wikimedia Commons, author and licence read on each file's page. Words the owner used that became the brief: *hyper-real, no placeholders, nothing invisible at the edges, natural not straight, alive but never a loop you can learn*.
A good open-source racer was read for its settings (Strada, MIT), and one river demo was left alone because of its AGPL licence.

**What the owner must download**, because Poly Haven, ambientCG, Sketchfab, Freesound and the Copernicus store refuse the cloud machine: photo textures at 4K (JPG: `diff`, `nor_gl`, `rough`, and `disp` where there is one), pushed as zips to `4k/`; height files of 1 x 1 degree.
Give one short list with exact names. Kinds needed: grass with rock from the air, a rocky slope, river pebbles, sandy gravel, dry field, ploughed field, town paving, three asphalts of different age, two bricks, slabs, two or three roof tiles, two plasters, planks, rough
wood, two cliff rocks, mossy rock, dry-stone wall, concrete wall, dry grass, thatch, and scanned boulders.

**Went wrong.** Nine of the 60 packs held only a preview picture and no maps (`bark_brown_02, coast_land_rocks_01, coast_sand_04, marble_cliff_04, mountainside, rock_08, rock_boulder_cracked, rock_face, rocks_ground_06`): open each zip first.
"Stone Alley 02" was a sky picture. `dead_tree_trunk_02` never came. One 4K zip is 20 to 40 MB, and the repo's raw files are about 2.3 GB.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | the path, the bar, the eyes | place, season, hour, what the lap goes through, downloads | reference board, plan page |
| Route | place, light, all pictures | the lap's idea | the plan page |
| Car | the physics cases | which real car it is inspired by, its own name | spec sheet with sources, photos from every side (never in the repo) |

---

## 2. The route: shape, heights, lap plan

**Goal.** 4 to 5 km, 15 to 20 turns, three kinds of road, one long view. Closed within 1.5 m, nothing steeper than 18 %, no two parts nearer than 4 m, never dead flat, and a robot gets round with no wall touched. The first lap: 4,450 m, 20 turns, 1,269 to 1,360 m high.

**What worked** (`worlds/bhaktapur/world.js`)
- `layout`: `['S', metres, surface]` and `['A', radius, degrees, surface, name]`, + is left. One arc has `'CLOSE'`, and `adjust` names two straights (counted from 0) whose lengths are solved.
- Numbers that drive well: city 10 m wide, gravel 12, asphalt 14 (`track.js` `SURFACES`); hairpins of 17 to 18 m radius; streets with turns of 22 to 60 m; a 330 m summit straight; 90 m of climb in 1.5 km.
- `ROLL_WAVES` in `track.js`: 0.45 m over 170 m and 0.18 m over 85 m. Banking: up to 7 degrees on asphalt, 3 gravel, 2 city.
- Grip: asphalt 1.00, brick 0.95, slabs 0.90, gravel 0.78, verge 0.62. Roughness (ISO 8608, 1e-6 m³): 16, 64, 32, 160, open land 400. The layout says `stone`; the game makes it slabs in the `alley` and brick elsewhere.
- `sections` name the kind of land: `city`, `river`, `mountain`. **Everything follows from this one word**: edges, trees, houses, sound, birds, dust.
- `heights` are metres above the sea by metre of the lap, first at 0, last equal to first. Metres are counted from the start of the first straight; the start line is `start` metres further.

**Commands** (10 s, repeat until it is fun to drive)
```
cp -r worlds/meadow worlds/<name>            # then edit world.js: files.land './worlds/<name>/land/', files.plan './worlds/<name>/plan.js'; delete the copied land/ and plan.js
# worlds/index.js: { id: '<name>', title: '...', line: '...', hidden: true }
node tools/worlds/first_land.mjs <name>
WORLD=<name> node tools/edges/make_land.mjs
WORLD=<name> node tools/worlds/check_world.mjs
```
Drive it at `http://localhost:8000/?world=<name>`.

**Tests.** `world.js` `checkWorld` names mistakes in words; `check_world.mjs`; `test/template.mjs` runs it for every world in the list. `test/track.mjs`, `test/lap.mjs`, `test/ride.mjs` test only the first world (4,450 m and 20 turns are written in `test/track.mjs:20`).

**Went wrong.** Water 2 cm deep cost 30 km/h, so 6 mm (`roadWater`). Gravel at textbook grip felt too harsh; differences are kept gentle (gravel about 80 % of asphalt).

| | Comes along | Must be given (field) | Must be made |
|---|---|---|---|
| World | surfaces, banking, start grid, signs, mini map, laps | `name place time base layout adjust heights sections start` | an hour of shaping. Only one `city` run gets houses: `houses.js:43` and `track.js:79` take the first |
| Route | the same | the same, in a second folder | the same |
| Car | everything | nothing | nothing |

A new surface needs a line in `SURFACES`, its name in `SURFACE` in `world.js`, pictures (pass 4), a sound (12) and dust (`SURF_FX` in `carfx.js`).

---

## 3. The land and its baking

**Goal.** The land under and beside the road equals the game's own to a centimetre (worst 0.01 cm). No grid, no plaid, no repeat, no hill in front of the big view. About 3 x 3 km: a 4 m grid to 250 m past the lap, 16 m to 900 m (`trackmesh.js` `makeTerrain`).

**What worked.** The game writes what road and river decide; Blender only adds the land between. Presets in `blender/peregrine_terrain/core.py`:

| Land | Noise (A.N.T.) | Height | Rises over | Erosion passes | Seed |
|---|---|---|---|---|---|
| city | hetero_terrain, size 0.55, depth 6 | 9 m | 140 m | 0 | 11 |
| river | hybrid_multi_fractal, 0.45, depth 7 | 24 m | 120 m | 2 | 23 |
| mountain | ridged_multi_fractal, 0.38, depth 8 | 80 m | 90 m | 4 | 37 |

Eroder: `IterRiver=30 IterAva=5 IterDiffuse=5 Kt=0.9 Kz=0.3 Kr=0.1`; its scree and water maps place rock and wet soil. `keep_view` presses the land north of the highest road point under a line that rises 1.2 degrees.

**Commands, first world**
```
node tools/export_terrain_fields.mjs                                    # -> terrain/src/fields*.f32, fields.json
blender -b -P tools/build_terrain.py -- --ant <folder that holds ant_landscape>  # -> terrain/height_*.f32, splat_a/b.png, terrain.json
node tools/edges/make_land.mjs                                          # keeps the bake as *_base.*, then passes 4 and 6
```
**Another world: do not run these as they stand.** `tools/build_terrain.py:19,24` reads `terrain/src` and writes into `terrain/`, whatever `WORLD` says, so it would replace Bhaktapur's land. `docs/NEW_WORLD.md` section 3 doesn't say so.
Way round it (worked out from the code, not tried): in a scratch copy of the repo run `WORLD=<name> node tools/export_terrain_fields.mjs`, then the Blender line. Carry `height_near.f32`, `height_far.f32`, `splat_a.png`, `splat_b.png` and `terrain.json` into
`worlds/<name>/land/`, put `../../../terrain/` before each picture name under `grounds` (as `first_land.mjs` writes them), delete old `*_base.*` and `hills.png` there, and run make_land. Better: give build_terrain.py a source and a target folder.

**Tests.** `test/terrain.mjs` and `test/hills.mjs` (first world), `check_world.mjs` ("no land comes up through the road", under 5 cm).

**Went wrong.** Hollows measured on a resampled grid drew a plaid. Rock too pale and on every bank: only over about 40 degrees now. Fields looked like camouflage until they became plots with banks. The first top of the lap had a hill before the Himalaya.
New bakes used to be painted over with the old ground maps; `shape_land.mjs` now sees a `terrain.json` without `base` as a new bake. **Nobody has yet run these steps on a truly new Blender bake.**

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | the three presets, `first_land.mjs` for driving | `base`, `files.land` | the Blender bake. Time not recorded. A desert, coast or flat land needs a new entry in `TYPES` and `PRESETS` **and** in `LANDS` in `world.js`, then answers in every file that asks for the section |
| Route | the presets | its own `files.land` | a full bake: the land is carved by the road |
| Car | all | nothing | nothing |

---

## 4. The road and its edges

**Goal.** Something you can see stands on every metre that stops the car. What you hit is what you see, within 2 cm. The road's edges and posts take 3 draws and under 350,000 triangles for the lap. No stretch repeats.

**What worked: the edges** (`edges.js` `EDGE_RULES`, read from the land)
- Falls 3.5 m within 10 m, or 6 m within 15: a rail 1 m past the edge (a stone parapet on the outside of `hairpins`). A rail is at least 30 m long.
- Rises 4 m within 10 m, or 6 within 15: rock or a retaining wall 2 m past the edge.
- Flat or gentle: open ground `open: [4.5, 7.5]` m to a terrace wall, boulders, a pen or the forest. Plots of 34 m, moves blended over 9 points, runs under 20 m join their neighbour, 4 m nearer its own road than any other.
- `MOUNTAIN`: wall uphill, rail or parapet downhill in turns of 120 m, rock at least 22 m long (`rockMin`), rock 7 to 24 m high, the land behind raised by at most 38 m (`shape_land.mjs:113`).
- By hand: `setpieces: [{ from, to, kind, gap, market | ditch | noStones }]`. Kinds: `fence, forest, rail, parapet, rock, retain, outcrop, terrace, riverbank, boulders, pen, gabion`.

**What worked: the paint** (`road.js`, `roadmat.js`, `tools/road/make_road_textures.py`). Three or four photo sets for each surface in patches of a few metres to 20 m, each pulled 35 to 55 % toward one colour (`VARIANTS`). Asphalt: own bake + asphalt_02, asphalt_04, worn_asphalt. Brick: herringbone_pavement_02
recoloured, floor_klinkers_01, recycled_brick_floor. Gravel: ganges_river_pebbles over sandy_gravel_02, coral_gravel, gravel_floor, gravel_ground_01. All Poly Haven, CC0. Yellow lines: 3 m dash, 5 m gap. Ruts are painted 0.8 m either side of the middle, where the physics has them.

**Commands**
```
WORLD=<name> node tools/edges/make_land.mjs plan      # 45 to 50 s: make_edge_plan, shape_land, paint_water_ground, make_fields, carve_hills
python3 -I tools/road/make_road_textures.py -- --4k --raw <folder with the .blend zips> [--only a,b]     # only when a surface's pictures change
```
**Tests** (`test/edges.mjs`, `test/road.mjs`): 330 the plan fits the land; 331 a boundary on every metre; 333 under 0.2 % of open ground steeper than 32 degrees; 335 no step at the shoulder; 339 and 341 stones on every metre; 340 (named in the guides, not in the checklist) a visible thing everywhere; 96c no sign in rock.

**Went wrong.** Open ground 12 to 22 m wide read as an invisible wall. Racing banners, pointed pillars, boxy rock, stones in front of the jungle, rolling boulders and a bridge were all turned down: don't bring them back. A rock face stood over land that fell away behind it. A signboard stood inside rock.
The city's low brick walls (`road.js` `PROFILES.compound`, one brick set, 34 cm thick) looked like "just thin paper" beside the old houses: `citywalls.js` now builds each one thick, old and different, and closes the slits between houses.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | the whole rule, all kinds, paint, signs | `setpieces stretches mountain hairpins puddles alley` | the plan (one command). Four puddle numbers only |
| Route | the same | the same | the plan |
| Car | everything | nothing | nothing |

---

## 5. Ground materials

**Goal.** No repeat, no straight border, palette of the season, 2048 pictures, at most 15 of the 16 allowed pictures. Ground eye 58 to 90 on good spots.

**What worked.** One material for all land (`terrain.js`): nine grounds blended by two maps at 2 m a pixel, by height; Inigo Quilez's repetition method 3; a slow colour drift; wet by the river; dark in hollows. Colour follows the land: height, the sunny side gold, the shaded side greener, wet lush, steep bare.
**Tints change hue, never brightness.** Fields: stubble or furrows with a grass bank every ~1.9 m of height.

| Ground | Poly Haven set (CC0) | Tile |
|---|---|---|
| grass | aerial_grass_rock | 4 m |
| soil | dry_ground_rocks, packed as `fill/tex/dryrocks` and picked by `OWN` (mountainside is packed but no longer drawn) | 3 m |
| rock | rocky_terrain_03 | 4 m |
| gravel | ganges_river_pebbles | 2 m |
| city | herringbone_pavement_02 | 3 m |
| field, furrows | dry_mud_field_001, farm_furrows | 4, 3 m |
| crag, dry (from the walls' set) | cliff_side, withered_grass | 6, 3 m |

**Packing.** `tools/texpack.py`: `<name>_albedo.webp` = colour + roughness, `<name>_normal.webp` = normal x, y + height + shade. Height from the set's own map, else integrated from the normal map (Frankot-Chellappa). The browser squeezes them into BC3 and BC5 once and keeps them.
```
python3 -I tools/pack_ground_textures.py --raw <folder with the 4K .blend zips, branch claude/textures-raw> [ground ...]
python3 -I tools/fill/pack_fill_textures.py [name ...]        python3 -I tools/edges/pack_edge_textures.py [layer ...]
```
All three write into the shared folders (`terrain/`, `fill/tex/`, `edges/tex/`), never into a world's own.

**Went wrong.** Voronoi cracks read as drawn tiles. A photo with torn edges made long smears down every slope. The ground once read 18 pictures and the hills were see-through on Windows: the air now lives in one picture. Darkening tints turned half the map black.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | all nine grounds | `grounds` in its `land/terrain.json` (albedo, normal, tile_m, mean) to change six of them (grass, rock, gravel, city, field, furrows) | soil, crag and dry are fixed in `terrain.js` `OWN`. New average colours must also go into `ALBEDO` (`worldmap.js:24`), or the bounce light has the old colours |
| Route | all | nothing | nothing |
| Car | all | nothing | nothing |

---

## 6. Hills and rock

**Goal.** Gullies, ledges, loose stone and scrub on every slope no car can reach; exactly zero change on roads, fields, houses and river; no crack; about 505,000 triangles for the whole near land.

**What worked.** `tools/edges/carve_hills.mjs` `CARVE`: noise swells of 74, 33 and 13 m; running water by the stream-power rule (34 steps, `cut 0.03`, `area 0.5`), soil creep 0.13; rock beds 6.5 m thick with 0.8 m ledges; at most 7 m down and 3.2 up. It starts 3.5 to 11 m behind each kind of boundary.
The mesh is 4, 2 or 1 m fine, 5 mm of error for each metre from the road (`see`). `hills.js` `hillGround` is **one rule for ground, grass, trees and shrubs**. Rock walls (`rockwall.js`) are their own mesh: beds, joints and blocks from 3D noise, leaning back, `push 1.25`, rounding into the hill over 9 m.
Boulders: three CC0 scans cut to 1,600 and 240 triangles by `tools/edges/make_rock_kit.py`, pulled 85 % toward grey gneiss (`PULL`, `TARGET` in `pack_edge_textures.py`).

**Commands.** Part of `make_land.mjs`; `carve_hills.mjs` alone takes about 20 s and writes `hills.png` (2 MB).
**Tests.** 420 to 428 in `test/hills.mjs`. (The commit message says 410 to 418, before renumbering.)

**Went wrong.** The round mounds were the far 16 m land drawn underneath. Three farmhouses vanished because the new slopes refused them: test/fill.mjs counts houses now. After any change here near the river, bake the river again (pass 8).

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | shape, rock, scrub | nothing | nothing beyond make_land. Rock of another colour: `TARGET`, then repack (changes every world) |
| Route | the same | nothing | its own hills.png |
| Car | all | nothing | nothing |

---

## 7. Light, sky, clouds, far mountains

**Goal.** Light eye 90 to 100. Sun about 3 to 4 times the sky's light on open ground. No seam between far land and sky. The highest peak about 17 degrees up and whole in the chase picture. Sky changes 0.03 % a step at 40 m/s.

**What worked**
- **Sun**: true position from `place` and `time` (`sun.js`). Four hours were tried on one view (1:00, 2:15, 3:15, 4:00 scored 97, 100, 96, 87).
- **`light.js` `LOOK`**: `exposure 0.5` with AgX, `sunLux 18.18`, `skyLight 0.6`, `sky.gain 1.6` (what you see), `sky.light 5.2` (what it gives), shadows to 380 m.
- **Sky and haze**: Hillaire 2020, own code (`sky.js` `AIR`: `mie 6.0e-6` dust, `mieH 1500`, `sat 1.3`): about 210 km of view. Far land takes 66 % (hills) and 50 % (range) of the haze (`himalaya.js` `CLEAR`).
- **Soft light** (`worldlight.js` `WL`, `ssao.js` `AO`): soft shadows with a sun 1 degree wide, bounce light from a height map, corner shade of 1.1 m, eye adaptation of 0.8 stops in streets.
- **Clouds** (`clouds.js` `CLOUDS`): traced into a map of the sky, 64 tiles, one a frame, so they can never stand before a tree. `coverage 0.37`, wind `[25, 9.5]` m/s, `churn 4.5`, shadows at most 72 % dark.
- **Mountains**: Copernicus GLO-30, five tiles, seen from Helambu (28.04 N, 85.65 E), not from Bhaktapur, where the peaks were a thin strip 66 km off. `tools/far/place.json`: `near [3000, 14000, 0.30]`, `raise [10000, 19000, 1.28]`.

**Commands**
```
python3 -I tools/far/bake_himalaya.py mauntaains far tools/far/place.json
python3 -I tools/far/bake_hills.py mauntaains far terrain/terrain.json tools/far/place.json        # about a minute each
node --expose-gc tools/headless/far_view.mjs /tmp/far 0:10:60      node --expose-gc tools/headless/cloud_view.mjs /tmp/clouds 100
node tools/headless/bench_sky.mjs; node tools/headless/bench_haze.mjs; node tools/headless/cloud_live.mjs        # with GLENV and xvfb-run, as above
```
**Tests.** `test/sun.mjs` (**not in `test/all.mjs`**, only in the online checks: run it yourself), `test/worldmap.mjs`, `test/farworld.mjs`.

**Went wrong.** Clouds over trees: the first explanation was wrong; the leaves did not write depth. Dark stripe low on the road: the shade read between depth pixels. Two far meshes laid out from points 555 m apart left a gap. At `raise 1.4` the top left the picture. Tree shadows to 150 m turned hillsides dark.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | sun, sky, haze, clouds, soft light; no `files.far` = plain sky | `place time`, `files.far` | far mountains: 5 tiles, two bakes, choosing the spot. In both tools the tile list, the 27-29 N, 84-87 E window and the sun's place (220.7, 30.9) are written in. `range` looks north only (-104 to 98 degrees) |
| Route | everything | `files.far` | `bake_hills.py` again if the land's outer box differs: the ring starts at that box. Keep all nine files in one folder |
| Car | all | nothing | nothing |

Written for this place: `sky.js` `AIR.eye 1420` and `mieFrom 1300` m, clouds that thin out to the north (`clouds.js:34-35`), `keep_view` in `core.py:106`, and the always-open view north from the highest point (`vegplace.js:133`). A world at sea level or with its mountains in the south needs these as fields.

---

## 8. Water

**Goal.** One body from source to end, one direction, no straight edge, seen from the road. The car loses under 0.2 g at 110 km/h, never slips. Current 2.5 to 6.5 m/s at its quickest, standing waves of 8 to 40 cm, under 60,000 triangles.

**What worked.** All water sits in the river's own frame: `u` metres downstream of the road, `d` to the left (`waterway.js`). Fields in `world.js` `river`: `dir`, `Q 52` m³/s, `upper`, `fall { u -44, drop 10, width 17 }`, `pool { r 12, depth 3.4 }`, `reach`, `down`, `pond { u0 60, u1 182, half 31, depth 3 }`, `outlet`. The crossing is a
gravel bar a hand under the water; the road frays over 24 m (`track.js` `FORD`); the car feels 12 mm at most (`BRIDGE.over`, a name left from the bridge). A shallow-water simulation, baked: 640 x 224 cells of 25 cm (`riverflow.js` `RIVER_GRID`). Foam rides on it on the graphics card (`riverfoam.js`: a layer lasts 2.2 s, foam 5.5 s).

**Commands**
```
WORLD=<name> node tools/water/river_grid.mjs /tmp/river                                   # about 2 minutes
python3 tools/water/bake_river.py /tmp/river worlds/<name>/river.bin                      # first world: leave the last word out
python3 tools/water/make_foam.py                                                          # the foam picture, own work
```
**Tests.** `test/water.mjs`, `test/riverflow.mjs` (370 fails when land, level or stones moved since the bake). Both read only the first world's files (`test/riverflow.mjs:16`), so for another river nothing warns you.

**Went wrong.** Foam laid out along a turning direction from the map's middle folded into stripes; anything multiplied by the clock turned to static after 100 seconds. A separate sheet on the road showed a straight edge. The barrier across the river stood under water until its stones got `KIT_RIVER`.
The pond could not be seen until the slope was opened and `views` kept trees out.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | drawing, foam, spray, sound | `river` and `ford` together, `roadWater`, `views`, `files.river` | the bake. `RIVER_GRID` covers u -48 to 108 only: a longer fast stretch needs it moved. Lake or sea: nothing exists |
| Route | the same | the same | a new river, unless it stays dry |
| Car | drag from tyre width | nothing | nothing |

---

## 9. Trees, plants, grass

**Goal.** No pop, no jump, no hole at 108 and 220 km/h. A tree keeps about 80 to 110 % of its leaves from 15 to 400 m. Real leaves: a hundred of 5 to 15 cm on a branch end. Jungle inside 12 M triangles.

**What worked**
- **Growing** (`tools/vegetation/trees2`): leaves modelled one by one and photographed (`sprays.py`), bark from noise (`bark.py`), wood grown to a crown (`grow.py`), eight side pictures for far away (`cards.mjs`). Seven models. The first crowns came from Infinigen 1.27 (BSD-3).
- **Showing** (`vegstream.js`): full to 32 m, half the cards to 100, a third to 150, then a card to 880; room to go back 5, 10, 30 m; every change dissolves over 0.8 s. **Never lower the 150 m or the 0.8 s.** Tree shadows to 70 m.
- **Placing** (`vegplace.js`): `ZONES` mixes (mountain 0.58 pine, 0.24 broadleaf, 0.18 bush; river 0.55, 0.35, 0.10 pine), `SPECIES` forms (sal, peepal, chir, blue pine), a row of trees as the forest's edge, undergrowth every 2.6 m, scrub every 3.2 m from 5 to 135 m. Everything comes from the spot's own number, the same each lap.
- **Grass** (`grass.js`): tufts round the camera from 1.2 m past the road to 140 m. **Edge plants**: three CC0 scans (`make_plant_kit.py`).
- `leafcut.js` lifts the leaf's cut-out with distance; leaves write depth; the cut-out is a file of its own.

**Commands**
```
python -I tools/vegetation/trees2/sprays.py W/sp 512 [kind]; python tools/vegetation/trees2/bark.py W/bk
PY=<python> GLENV=<glenv> sh tools/vegetation/trees2/make.sh W              # 50 s, writes into vegetation/
node tools/vegetation/solid_sizes.mjs                                       # stems the car can hit
GLENV=<glenv> OUT=/tmp/t ONLY=pine_1 DIST=14 xvfb-run -a node --expose-gc tools/headless/tree_look.mjs      # look from 4, 7, 16 and 60 m; AZ, LEVEL 0-3
GLENV=<glenv> OUT=/tmp/t xvfb-run -a node tools/headless/tree_levels.mjs
GLENV=<glenv> xvfb-run -a node --expose-gc tools/headless/bench_trees.mjs   # write leafK and cardK into trees.json
```
**Tests.** `test/vegetation.mjs`, `test/vegstream.mjs` (about 5 minutes), `test/solids.mjs`. How `leafK` and `cardK` are found from the bench is not written: by trying values with `LK=` and `CK=` until the shares stay near 100 (read from the tool, not from a note).

**Went wrong.** A sixth of the cards far off looked spiky. Dense leaf pictures close into one paddle at 15 to 60 m. Canvas blackens colour under empty points, which the test machine doesn't show: look once in a real Chromium. A row of stones in front of the forest was turned down.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | seven models as forms, grass, scrub | `jungle { from full thin to }`, `views`, `chautari` | other plants: `ZONES`, `SPECIES`, `trees.json` are shared and hold no list per world. A new kind: a leaf in `SP`, a shape in `TREES`, a crown in `crowns.json`, and a fifth row on the leaf sheet (all 16 places are taken) |
| Route | all | `jungle`, `views` | nothing |
| Car | all | nothing | nothing |

---

## 10. Houses, windows, shops, signs, props, walls

**Goal.** No wall without a house, no flat dark window, no two alike, nothing on the road, one material for the whole town, under 600,000 triangles in full detail, near versions within 170 m. City 4.2 M triangles a frame, market 6.2.

**What worked**
- **The kit** (`tools/houses/make_house_kit.py`, `houses/kit.json`): 12 houses by hand and 32 generated, 2 to 4 storeys, 4.4 to 8 m wide, two pagodas. Floors 2.4, 2.3 and 2.0 m; roof pitch 28 degrees; eaves 1.15 m.
- **Placing** (`houses.js`): nobody in the first 25 m of the city, full from 170 m, up to three rows behind, every third roof brown; fronts 0 to 3.4 m back in plots of 34 m (`track.js` `YARDS`).
- **Surface** (`housemat.js`): 13 layers in one array at 2048; relief within 10 to 24 m; grime, streaks, peeling; each house its own offset. Sets: red_bricks_04, castle_brick_broken_06, grey_plaster_02, rough_plaster_brick_04, rough_wood, worn_planks, clay_roof_tiles, clay_roof_tiles_02, roof_3, wood_inlaid_stone_wall (CC0).
- **Windows** (`windows.js` `ODDS`): 16 rooms modelled in Blender, photographed with depth; the pane looks into them within 22 m. Two of three shops open; eight trades.
- **Country** (`fill.js`, `fillmesh.js`, `villagewindows.js`): farm every 400 m with shed and stacks, village houses thinning over 420 m past each gate, tea shop, mill, suspension bridge, chorten, mani wall, resting places.
- **Props** (`props.js`): pots 3, 8 and 20 kg, baskets, crates, fences that break and come back after 45 s.

**Commands**
```
python -I tools/houses/make_house_kit.py                                    # -> houses/houses.glb, houses.json
python -I tools/houses/pack_house_textures.py [layer ...]
python -I tools/houses/make_rooms.py R; python -I tools/houses/make_fronts.py F; python -I tools/houses/pack_rooms.py R F     # about 12 minutes on 4 cores
```
**Tests.** `test/houses.mjs`, `test/windows.mjs`, `test/props.mjs`, `test/fill.mjs`.

**Went wrong.** Shop signs faced into the houses for two days. Half the city had no poles because the count stopped at the start line. White surfaces near a window burnt out. A hot-swapped shader can be the old one: change a colour first to see that it took.
**The carved lattice can't be baked again**: `make_house_kit.py:26-28` reads a folder that no longer exists. The packed tile in `houses/tex` is the only copy.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | the Newar town, farms, stalls | `square noYards alley noFarms`, a `city` section | any other architecture: a new kit, 13 pictures, signs (`propsmat.js:241`), rooms, room sizes in `windows.js`. Nothing chooses a kit by world: `housemat.js:347` reads `./houses/`. The city round took one day for the owner's drives plus an evening for windows |
| Route | the same kit | the same | another city: houses are placed along the lap, not kept as a map |
| Car | all | nothing | nothing |

`fill.js` rules made for this lap: farms start at metre 700 (line 97), the mill needs a river point 90 m downstream, the bridge 260 m, the chorten and mani wall a `summit` stretch.

---

## 11. Living things

**Goal.** A bird ahead over 80 % of the time, a flock about every 12 s, white trails 90 % of the time, no bird inside a hill, nothing by the clock, seen from the driving camera.

**What worked.** One wind for everything (`wind.js` `WIND`: 2.2 m/s, gusts 0.45, the car's push 0.32 of its speed). Small things have a real shape, not a cut-out picture. They appear ahead of the camera and low, since the chase view sees only 12 degrees up. Waits are random (exponential).
Numbers: 1,400 falling leaves in one box moved by the shader; leaves every 2 m of road, laid 88 m ahead; 24 birds, 3 flocks of 16, 20 roadside groups that leave 0.95 to 1.6 s before the car; pigeons on the square; three airliner trails; a small plane about every 55 s; dust devils; 36 butterflies; prayer flags every 25 to 60 m in city streets.
Constants: `ENVFX` in `envfx_sim.js`, `AMBIENT` in `ambient.js`. Cloth on a building: `Builder.hang()` in `fillmesh.js`.

**Tools.** `tools/headless/drive.mjs`, then frames side by side.
**Tests.** 181 to 184 and 360 to 370 in `test/envfx.mjs`.

**Went wrong.** For a day the leaves, birds and planes were in the game and nobody saw them. The car's height went to the wind counted from sea level, so no flag ever moved for it. Rock slides and rolling boulders were turned down.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | leaves where trees are, birds, sky traffic, wind | nothing | other animals; other colours of flags (`ENVFX.flag.colours`); flags and pigeons only live in a `city` |
| Route | all | nothing | nothing |
| Car | its gust from its size | `bodyHalf` | nothing |

---

## 12. Sound of the world

**Goal.** Judged in the game's own mix: the engine 12 dB over tyres, air and world while pulling, 6 dB at idle. A random sound every 7 to 18 s standing still, about three times that at speed, never the same within 90 s. Under a third of one processor core. No recordings, no repeat.

**What worked.** Everything is made in the audio thread (`sound/`). `around.js` reads the map's own plans, so sounds stand where things stand: reach in `REACH` (stall 17 m, farm 48, mill 34). Birds by land in `HABITAT` (`nature.js`), echo by what stands at the edge in `EDGE_SOUND` (`signals.js`), loudness in `MIX` (`mixer.js`: world 0.44 outside, 0.15 inside), turns in `Turns` (`kit.js`).
Tyres: about 35 dB more for ten times the speed; slabs knock every 0.8 m.

**Commands**
```
node tools/sound/layers.mjs                         # every layer against the others, as a laptop speaker plays it
node tools/sound/world.mjs out.wav [city market jungle river mill plane summit goats farm temple]
node tools/sound/drive_clip.mjs out.wav [seat]      node tools/sound/crash.mjs      node tools/sound/cost.mjs
ffmpeg -i out.wav -lavfi showspectrumpic=s=900x300 out.png          # a steady bright line is a wrong tone
```
**Tests.** `test/sound.mjs` (377 to 413, 488), `test/soundmix.mjs` (489 to 493). Case 407 walks the lap metre by metre and finds sounds that start at once.

**Went wrong.** First drive: "every sound are loud", "I can't even hear car sound". Each had been checked alone with the engine turned low. Leaves crackled in every street; now only in the jungle. A river roared 45 m above the water. Node passed while the browser stayed silent. Free recordings (CC0) are listed in `SOUND_NOTES.md` section 6; none is used.
**After the rework nobody has listened to it yet.**

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | all sounds of things the plans place | nothing | birds and voices of another country (`BIRDS`, `HABITAT`, `THROATS`). The "high mountain" quiet is tied to 1,312 to 1,356 m above the sea (`sound/signals.js:29`): wrong anywhere else. The tools' places are metres of this lap |
| Route | all | nothing | nothing |
| Car | the world as heard | nothing | nothing |

---

## 13. The car: numbers and physics

**Goal.** Against the maker's and testers' figures. Sabre: 0 to 100 in about 6.3 s, 100 to 0 in 36.8 m, 0.95 to 0.98 g. All physics cases pass for it.

**What worked.** 240 fixed steps a second (`physics.js`). Copy `cars/sabre_wrs.js`; beside each number its source or `[estimate]` or `[tuned]`. Sabre: 1,595 kg with driver, wheelbase 2.672 m, 58:42, centre of gravity 0.52 m, 350 Nm from 3,000 to 5,200, gears 3.455 to 0.667, final 4.111, grip 0.99, sliding 0.86, `dragArea 0.74`. `published` holds what was measured.
Keys, not the car, are helped: full lock shrinks to 1.3 times the angle the tyres can use. No drift help. Crashes (`crash.js`): a push at the point of contact, bounce 0.45 at 18 km/h to 0.12 at 65, friction 0.5, tipping about the outer tyres.

**Commands**
```
node test/all.mjs cars/<file>.js           # every case for this car (crash and sound time themselves: run them alone if they fail)
node test/template.mjs                     # every car and setup in the lists
```
**Tests.** `PHYSICS_CHECKLIST.md`: 450 lines, 47 test files in the bundle, 600 passes on the Sabre in the last full run noted (December 23).

**Went wrong.** A line that calmed the spin at every wall was made up and hid real spins. An automatic that read the free-revving engine climbed to fifth on the spot. A hidden drift help was removed (`80a7201`).

| | Comes along | Must be given (field) | Must be made |
|---|---|---|---|
| World, route | every car | nothing | nothing |
| Car | gears of any number, awd and rwd, clutch, stability control, crash | everything in `MUST` in `car.js`, `bodyHalf`, `published` | front-wheel drive: not in `physics.js`. Engines that rev under about 2,800 never pull away and tall vehicles roll (noted on December 22, not checked since). A setup: one file in `cars/setups/` within `setup.js`' limits, about an hour |

The sources behind the Sabre's numbers (`SPECS.md`, `PHYSICS_RESEARCH.md`) are lost; what is left is in the car file's comments.

---

## 14. The car's body, cabin, lights, switches

**Goal.** Half of the outline within 0.5 cm from the side and 0.8 from front and back, nine tenths within 1.5 and 2 cm. 335,000 triangles, about 95 pieces from outside, 10 MB of pictures, 4.5 mm panel gaps, no cabin part through the body. Every switch works.

**What worked** (`tools/car_sabre2`, no Blender). The body is one formula cut into panels: lines `HOOD DECK ROOF NOSE TAIL WIDE PLAN_F PLAN_R` in `body.py`, traced from public photos, cuts in `shell.py`, lamps, grille and wheels in `outside.py`, cabin in `inside.py`, paint in `looks.py:86` (`#740b17`, roughness 0.24, metal 0.60, clear coat 1). The shine comes from the formula.
Creases first, panel lines second. Measure by solving each photo's camera from known points (axles, lamp corners, tyre size) and compare outlines. **The program that did this measuring is not in the repo**, only the method (its README, "What made the difference", point 6).

**Commands**
```
cd tools/car_sabre2
python build.py ../../sabre_wrs_v2.glb        # about 80 s; --outside, --inside, --cell 0.026
python check.py ../../sabre_wrs_v2.glb        # outer size; parts of the cabin that come out
```
**What the game asks of a model.** Faces +X, y up, metres, 0 halfway between the axles, on the ground; `Car_Body`, `Wheel_FL/FR/RL/RR` with `_Steer` and `_Spin`; moving parts by the names in `MOVES` (`carjoin.js:8`); `Exhaust` in the tips' names; plain see-through glass; no Draco or Meshopt.
Lamps, screens and mirrors are found by material name (`carview.js:12-14`): **`Sabre_BrakeLight`, `Sabre_ScreenMeters`, `Sabre_Glass_Windscreen` and the rest, for every car.** `press(cabin, name)` in `carlive.js` works every switch; `LAMPS` and `carlamps.js` light the world.

**Tests.** `test/carlive.mjs` (401 to 405, 480 to 487), `carjoin.mjs`, `carviews.mjs`, `cockpit.mjs`, `drops.mjs`.

**Went wrong.** The first car's panels were made apart and light broke at every joint. The nose was 10 cm short and nobody could say what was wrong until it was measured. The studio picture draws both sides of a triangle, the game one. Wipers had to be rebuilt on December 23. Triangles: 526,000 at first, thinned with a 0.3 mm limit.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World, route | the whole car | nothing | nothing |
| Car | paint, dirt, wet, brake glow, meters' behaviour, lamps, mirrors, six views | `LOOK`: `model wheel patch rear screen`, and `views.cockpit.eye` | the body: about a day for the Sabre in three rounds. `PARTS`, `MIRRORS` and `LAMPS` hold the Sabre's own measures and must first move into the car's `LOOK` (`NEW_CAR.md` section 4) |

Also written for the Sabre: the words "SABRE" and "WRS" on every car's centre screen (`carview.js:185`), the gate of six gears (`gateOf`), the dials to 8,000 and 280.

---

## 15. The driver

**Goal.** Hands never leave what they hold; one hand always on the wheel; all 56 gear changes by hand; helmet clear of headrest, roof and side (51, 81, 144 mm). From outside 0.03 M more triangles, from the seat 0.12; 0.06 ms a frame.

**What worked.** Body: MakeHuman's mesh through MPFB (CC0). Cloth simulated once in Blender. Helmet, belts and pictures own work. In the game nothing is recorded: `driver.js` solves arms, feet, back and head from wheel, gear and forces. The lever moves because the hand moves it. A change takes 0.8 s to see, 0.16 for the lever. Helmet hidden only when the eye is in the head.

**Commands** (in `tools/driver/`)
```
mkdir -p /tmp/driver && cp -r tools/driver /tmp/driver/work && cp sabre_wrs_v2.glb /tmp/driver/ && cd /tmp/driver/work   # they work beside their own files, in this folder
gunzip -k suit_b.pkl.gz; PY=<python 3.13 with bpy 5.3.1, scipy, numpy, pillow and MPFB> bash build.sh          # 1.5 minutes
bash build.sh cloth                                                                                       # 10 more, if the seat moved more than a few centimetres
```
Put the car's own `cabin.json` there first (made like `tools/car_sabre2/cabin.json`). Out come `driver.glb`, `driver.json` and the pictures, for `driver/`. Not run again since the scripts moved into the repo.
**Tests.** 460 to 466b in `test/driver.mjs`, which reads the Sabre's cabin and model only.

**Went wrong.** Mirrors showed anything but the road while driving. A real steering ratio (13.5:1) is too quick for two hands on keys, so 9:1 is drawn.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World, route | the driver | nothing | nothing |
| Car | the solver, suit, helmet | `LOOK.driver` (leave it out: an empty seat) | a `cabin.json`, a build, and the test's paths. Whether two drivers for two cars fit into one download budget is not worked out |

---

## 16. The car's sound

**Goal.** Fires at the right pitch (flat-four: 100 Hz at 3,000 rpm), throttle at least 9 dB louder at the same revs, one clear bang for a crash, and it leads the mix (pass 12).

**What worked.** Each cylinder's bang goes down its own pipe, through turbo, muffler and tail (`sound/engine.js`, after Baldan and others 2015). The car file's `sound`: `cylinders [{ at, pipe }]`, `uneven 0.12`, `pipe 3.4`, `tail`, `muffle`, `cutoff 2300`, `turbo { … }` or `null`, `pops 0.22`. The engine's own loudness: `LIFT 2.6`, `CAP 0.62` in `mixer.js:13`.
Real 2022+ cars have equal headers and sound smoother; `?rumble=on` plays the older burble.

**Commands.** `node tools/sound/render_drive.mjs out.wav launch` (launch, limiter, city, alley, gravel, ford, drift, wall, rail, summit, tour, lap; then `inside`, `rumble`), `node tools/sound/cabin.mjs out.wav`. **All sound tools play the Sabre**: they load `cars/sabre_wrs.js` by name, so change that import for another car.
**Tests.** 377 to 381, 386, 391, 397, 411 to 413.
**Went wrong.** A limiter that worked hard made every crash equally loud. Hardly anything under 150 Hz reaches a laptop.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World, route | everything | nothing | nothing |
| Car | an ordinary four-cylinder if `sound` is missing | the `sound` block | the horn's notes are shared (`HORN` in `sound/controls.js`) |

---

## 17. Cameras

**Goal.** Six views on V, none ever inside car, wall, house, tree, land or water; no jump between pictures; the road visible.

**What worked** (`cameras.js`, `camfeel.js`). Start: long lens, 5.4 m back, 2.07 m up, 49 degrees at rest, widening by up to 7 toward 210 km/h (`FEEL`). A springy arm of at most 0.6 m; shake from the real road, engine, wind and hits. Far: 7.8 m back, 3.0 up. Bumper: the car is left out of the picture (`bare`), its shadow stays. Nothing may depend on where a nose ends.

**Tests.** `test/cameras.mjs` (460 to 471), `test/carviews.mjs` (472 to 477) draws the real model for every view. Run it after every change to a body.
**Went wrong.** The bumper view looked out through the grille because the finished nose was 11 cm longer than the one it was set on. A lens of 62 degrees cost 13.9 M triangles in the jungle, 56 cost 12.0.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | all | `garage [metre, degrees]` | pictures from its own best spots: add them to `views.js`, else only twelve plain ones |
| Route | all | `garage` | nothing |
| Car | five views from its size | `views: { cockpit: { eye: [forward, up, right] } }` always; others only where they differ | an hour of looking, estimate |

---

## 18. Effects: smoke, dust, marks, water, dirt

**Goal.** Every effect starts from a real signal and never changes the driving. Caps: 2,600 soft, 1,800 bright, 300 solid bits (`PARTS` in `particles.js`; the checklist still says 1,500 and 500), 6,000 marks. Built while loading.

**What worked.** `vfxsignals.js` reads each tyre: slide, load, power. `CARFX` in `carfx.js`: smoke from 120 °C to 260 °C, 70 puffs a second, a wet print halves every 25 m, body dries in 90 s, bow wave from 6 m/s. `SURF_FX` gives each surface its dust and marks. Drops on the glass are held, pushed and dried by measured rules (`waterdrops.js`). All own code and own pictures.
The camera's side (`post.js` `POST`): bloom 4.5 %, blur 1/120 s, grain 0.012, vignette 0.09, grade 3 "soft film", smoothing 0.9 and 0.75, sharpen 0.2.

**Tests.** `test/vfx.mjs` 167 to 203, 448; `test/drops.mjs`, `test/smoothing.mjs`, `test/wheelblur.mjs`.
**Went wrong.** One broken pixel became a dark square, once a black car: every material writes a finite colour. The smoothing read its history half a pixel off for days. Names that start `fx-` or `envfx-` stay out of shade and reflections; forget it and they show there.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | all | nothing | dust colours are per surface, shared by all worlds (`SURF_FX.dustCol`): red earth needs a new surface or a field |
| Route | all | nothing | nothing |
| Car | from its physics; dirt, patch and drops from `LOOK` | `wheel patch rear screen` | side panels for beads are 4.4 and 3.2 m long for every car (`PANELS`) |

---

## 18b. Crash damage and the car's reflection (both still in test)

**Crash damage** is in the game since version 1, with its own guide, `DAMAGE_NOTES.md`. One system bends any car's own body: depth from the energy of the hit with stiffness from crash tests, folds, a bonnet that stands up, cracked glass, dead lamps, parts that hang and fall. Only looks; the physics never reads it.
Prepared while loading, 2.5 ms a frame, nothing built in a crash. A new car brings `cars/<car>_damage.js` and `cars/<car>_inner.glb` (`tools/car_inner/build.py`), no other code. Check: `node test/damage.mjs`, `node --expose-gc tools/measure/crash.mjs high`, `tools/headless/crash_look.mjs`.

**The car's reflection** (`carworld.js`, `reflect.js`): photos of the street are taken one at a time along the road and painted anew round the car in every frame, at a sixth of the old drawing. The old way redrew one side in six pictures, and it looked slow on the paint. Comes by itself in any world and on any car.
Check: `node test/carworld.mjs`, `tools/measure/reflect_cost.mjs`, and look at a dark door while driving past houses.

---

## 19. Screen, menu, laps, garage

**Goal.** Enter four times from the title to the road, once with Quick start; no stray key starts anything; Esc goes one step back everywhere; every choice kept; the lap clock can't be cheated; nothing over the picture that isn't needed.

**What worked.** `ui/`: `menu.js`, `controls.js` (keys, controller, shaking), `keys.js` (the one list of keys), `settings.js`, `dash.js`, `racehud.js`, `garage.js`, `loading.js`; `modes.js` (what can be played, one line a card), `art.js` (the cards' pictures, drawn from the lap and the car's own outline), `room.js` and `showroom.js` (the garage's room: light worked out once from its own strips, one shader, the world not drawn meanwhile). Laps (`laps.js`): 8 checkpoints, countdown 3, thirds, the gap 200 times a lap; the result shows 5 s, then only the best stays; a lap starts from the menu, never from Enter (December 23). Best laps are kept for each world, car and setup.

**Tests.** `test/controls.mjs`, `test/laps.mjs`, `node tools/measure/play.mjs [low|medium|high|ultra]` (a minute and a half, 33 checks on each level), `node tools/measure/screens.mjs [level]` (every way through the screens with keys, mouse and controller).
**Went wrong.** Every test passed while the clock restarted at the line and Enter stood the car on its roof. Play the awkward moments. Every setting once had a key as well, twenty of them round the driving keys, and they were hit by accident: only driving gets keys (December 23).

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | menu, garage, best laps | `title`, `line` in `worlds/index.js`; `label` in `sections`; `garage`; `spots` | credits for other height data: the text is fixed in `index.html` |
| Route | the same | the same | a menu that groups routes under a world: doesn't exist |
| Car | figures worked out from its physics, its place in the garage | `title`, `line` in `cars/index.js`, and `side`: `python3 -I tools/ui/side_shape.py <model>` prints it | nothing |

---

## 20. Speed and loading

**Goal.** The budget table on page one, at every place and from the driver's seat; no shader built, at most 8 MB sent and no frame over 250 ms while the player drives (`firstlap.mjs` `MAX`).

**What worked**, in order of gain: count before changing; draw order (`draworder.js`, 21 to 48 % fewer lit pixels); a simple car reflection (128 pixels a side on Low and Medium, **256 on High and Ultra**, `quality.js` `carRef`); trees in four levels; each view only what it sees (`cull.js` `splitMesh`, `meshCopies`); lighter shadows; the car joined (`carjoin.js`);
pictures squeezed once and kept in the browser (`texarray.js`, `bcworker.js`); shaders built while loading (`compileFor` in `main.js:948`). Jungle 41.5 to 12 M triangles, draws 1,694 to at most 1,310. Quality changes resolution, shadow size, picture size and effects, never what stands in the world.

**A new thing needs**: a name; a line in `draworder.js`; a name that matches `STILL` (`main.js:267`) if it never moves; no picture added to a material without taking one away.

**Commands**
```
node --expose-gc tools/measure/measure.mjs high                 # six places, 15 s
node --expose-gc tools/measure/measure.mjs high lap             # every 80 m;  EXTRA="&cam=cockpit" from the seat
node --expose-gc tools/measure/firstlap.mjs low                 # and high: two laps in order, 2 to 3 minutes each
node tools/measure/fingerprint.mjs high > a.txt                 # before and after a clean-up: the same lines = the same picture
```
On the laptop: L drives a lap and saves the times; that is the only place where frames a second are known.

**Went wrong.** Freezes at the city gate and a crash at the water on the owner's laptop, also on Low, with all tests green, since every test jumped to its place. `firstlap.mjs` was written from that. At first it failed on Low: 7 shaders built mid lap and 39 MB sent at metres 646 to 653. Fixed (`warmup.js`): everything is drawn once while loading, trees change over 12 frames, solid cells are worked out ahead, the page lets go of its own picture copies. `recorder.js` writes down every freeze and why the game stopped; `stalls.mjs` finds the cause.
**measure.mjs can't run on a dry world**: line 17 asks the ford's middle, which is missing there. Its place names are metres of this lap (line 5), and `lap` covers 4,480 m.

| | Comes along | Must be given | Must be made |
|---|---|---|---|
| World | all of it | `spots` | its own numbers; repair measure.mjs first |
| Route | all | `spots` | its own numbers |
| Car | joining, fewer pieces | the names in `MOVES` | thinning to 335,000 triangles |

---

## 21. Testing and hand-over

**Goal.** Every line of the bar in `UPGRADE_MAP.md` section 2 is true, or is told as not checked.

**In order**
1. `git fetch origin claude/project-thread-mqncxt` (or the branch START_HERE section 2 names), rebase, count again.
2. `node test/all.mjs` and `node test/all.mjs cars/sabre_wrs.js` (47 files each), `node test/sun.mjs`, `node test/template.mjs`.
3. `WORLD=<name> node tools/worlds/check_world.mjs`. **This is the only test of a new world**: seven checks. The large suite looks at Bhaktapur alone. Trees, houses, windows, water, sound and hills of a second world are watched by nobody until those files take `WORLD`.
4. `play.mjs` on four levels, `firstlap.mjs` low and high, `measure.mjs`.
5. Pictures of the same spots before and after, then moving ones. `fingerprint.mjs` for the first world: nothing may change.
6. The eyes, if there is time: `tools/light_eye.py`, `ground_eye.py`, `tree_eye.py`, `grass_eye.py`, `stone_eye.py`, `road/road_eye.py`, `houses/house_eye.py`, on pictures of `tools/shoot.mjs` with `PASSES=depth,nosun,ground,road,houses`. They point at faults; your own look decides.
7. One change, one push, to a `claude/...` branch, never main. Notes file, `OUTLINE.md`, `ROADMAP.md`, five lines in `UPGRADE_MAP.md` section 7, new cases in `PHYSICS_CHECKLIST.md`.
8. Tell the owner three things: what is new, the pull command (one per line, PowerShell), what to look at. And what you could not check. They drive once: city gate, market, river, first climb, a hard crash, R, a second lap, then L.

**Went wrong.** Several tasks on one branch: one owner for each file. Case numbers 370, 380 to 387 and 460 to 466 are used twice in the checklist: ask for the file, not the number.

How long the first world took, by the commits: city 06:18 to 07:38 on December 21 (textures, yards, props), edges and land by 13:02, water 13:53, the round after the first drive 17:51 to 21:43; sky and mountains 02:12 to 04:15 on December 22; speed 05:31 to 09:42; living world, river, car, windows, sound and hills side by side from 16:24 to 18:34.
Physics, the first grey track, the first land, trees and light came before December 20, 23:19, and can't be read here. These are the times of the commits, not of the thinking before them.

---

## 22. Still written for this one world or car

| What | Where |
|---|---|
| Blender bake reads `terrain/src`, writes `terrain/` | `tools/build_terrain.py:19,24` |
| Three kinds of land only | `world.js` `LANDS`, `core.py:9` |
| One city run per lap | `track.js:79`, `houses.js:43` |
| House kit, rooms, shop signs, stalls, farms | `housemat.js:347`, `windows.js`, `propsmat.js:241`, `fillmesh.js` |
| Trees, plants, mixes | `vegetation.js:202`, `vegplace.js` `ZONES` `SPECIES`, `plantkit.js:68` |
| Soil, crag, dry ground; average colours | `terrain.js:22-24`, `worldmap.js:24` |
| View kept open to the north | `vegplace.js:133`, `core.py:106`, `clouds.js:34-35` |
| Height of the air | `sky.js:15,20` |
| Far land: tiles, window, sun | `tools/far/bake_himalaya.py:19-24`, `bake_hills.py:16-20` |
| Quiet high up at 1,312 to 1,356 m | `sound/signals.js:29` |
| Farms from metre 700, mill, bridge | `fill.js:97,123,134` |
| River window u -48 to 108 | `riverflow.js:5` |
| Fixed views, measuring places, sound places | `views.js:31`, `tools/measure/measure.mjs:5,17`, `tools/sound/world.mjs:46-55`, `crash.mjs:9`, `layers.mjs:17` |
| Credit text | `index.html:34` |
| Tests that read `terrain/`, `far/`, `water/` | `test/world.mjs`, `vegetation`, `farworld`, `riverflow`, `fill`, `edges`, `track` |
| Tools that read `terrain/terrain.json` | `bench_trees.mjs`, `tree_levels.mjs`, `tree_look.mjs`, `far_view.mjs` |
| Car: lever, dials, mirrors, lamps, stalks | `carlive.js:8,123,132` |
| Car: material names, screen words, windscreen name | `carview.js:12-14,185`, `carlook.js:239` |
| Car: sound tools and several tests load the Sabre by name | `tools/sound/*.mjs`, `test/carlive.mjs`, `sound.mjs`, `driver.mjs`, `cockpit.mjs` |

## 23. What could not be found

- Two early folders of plans and research that never were in the repo: the plans, `REFERENCES.md` (the photo palette with its codes such as C1, R3, M1), the 2K sources, the baked lattice, the research on drops, smoke, straights and donuts, and the car's source list. Many notes point there.
- The branch `claude/textures-raw` (4K ground packs) exists; what it holds was not checked.
- Everything before December 20, 23:19: how long physics, first land and light took, and any commit named in the docs from then (`9ef2a41`, `12aedf9`, `7b0650a`, `80a7201`).
- The photo-camera program for the body's outline; the names of the photos.
- How much of a graphics card's time any pass takes. No benchmark lap from the laptop is on record.
- Prompts: none are recorded word for word. The keywords in pass 1 are all there is.
- Whether the world's sound, the crash bang and the engine please the owner after December 23.
