# Peregrine: what we built so far (outline, Dec 21 2026)

Starting something new? [UPGRADE_MAP.md](UPGRADE_MAP.md) first; this file is what exists.

Three levels, agreed with Baibhav on a call: game area, then topic, then what's in it.
Filled from the code, the notes files and the commits (branch claude/project-thread-zerpox, which holds
everything up to the combined crash and effects build).

## How we build: setup and rules
### Open Blend Eye and following its rules
- **The eyes:** scripts that score each layer from pictures: light, ground, tree, grass, stone, house and road eyes.
- **Its rules:** free Blender add-ons first, plan and his yes before building, real scale in metres, big shapes first
  and detail last, look yourself too, not only at the scores.
- **Layer-by-layer method:** reference photos, grey ground and road, base light, surfaces, plants and rocks,
  road furniture, polish last.

## 1. World
### Map and track
- **Track route:** 4.45 km, 20 turns: start straight, city, river ford, ridge climb, switchbacks, the drop, valley hairpin.
- **Terrain and ground textures:** our Blender terrain add-on (land and erosion), five baked grounds, his Poly Haven
  photo textures mixed in random patches.
- **Natural environment:** trees that swap smoothly from flat card to full tree (full trees to 150 m since Dec 21), grass tufts
  out to 140 m, stones and pebbles, a jungle from the city gate to the river (section 5).
- **Track features:** road (surfaces per part, lines, kerbs, rails, banners, curve signs, road feel); city (Newari house
  kit, pagodas, temple square); river crossing (about 100 m of flowing water with ripples and reflections, water drag on the tyres); since Dec 21 a 10 m
  waterfall upstream on the right, a natural ford (no road or bridge: the car drives through shallow water over a
  gravel bar), a pond downstream on the left, in view from the climb (WATER_NOTES.md, section 5).
### Lighting
- **Sun and sky:** Bhaktapur sun at 2:15 PM, real sky from what is in the air (sky.js); 3D clouds with shadows (clouds.js).
- **Far world:** the real Himalaya and the hills under it, seen from Helambu, from height files (himalaya.js, FAR_NOTES.md).
- **Shadows:** soft near shadows, far hill and house shade.
- **Bounce light and ambient occlusion:** world light from a height map, screen-space AO.
- **Reflections:** live car reflections, the river, the world.
- **Exposure and haze:** AgX tone mapping, eye adjusting in streets, clean-air haze that matches the sky.
### Post-processing
- **Bloom and glare:** bloom, sun glare with faint ghosts.
- **Motion blur:** camera blur at 1/120 s (short, the start since Dec 22; B: off, then 1/50 s), wheel spin blur.
- **Colour grade:** four looks, G cycles them.
- **Lens effects:** vignette, grain.
- **Camera feel:** view widens with speed, swings with the car, shakes on rough roads and wall hits.

## 2. Vehicle
### Car model
- Sabre WRS (the game's car); the old MX-5 files and checks kept, not loaded.
### Car physics
- AWD, tyre grip, gearbox, stability control.
- The physics checklist: 300+ checks, one command, CI on every push.
### Cameras
- Six camera views on V (chase, first person, bonnet, bumper, far, beside the car), glance and look behind on Z / X, look round with the mouse; none ever inside anything.

## 3. Gameplay
### Crashes and reset
- **Crash physics:** corner hits that spin the car, tip-overs and rolls from tripped hits, real wall friction.
- **Reset:** R puts the car 10 m back, drive at once, 2 s see-through ghost.
- **Punishment:** time only. Crash damage is for the eyes: dents, broken glass, lost parts where the car was hit, whole again with R (`DAMAGE_NOTES.md`); it drives as before.
### HUD
- Since Dec 22 a round meter in the corner (none in first person, where the car's own are), the mini map, curve signs; the frame rate and what the car is doing in words only when switched on in the menu.
- Since Dec 23 only driving has keys; every setting is in Esc, Settings, in six sections.
- Start screens (Dec 23): Play, a card for each game (Simulation; Race, with Career and its Free play, driven like a driving game; Settings, Gameplay, Easy driving turns that on or off in every mode: [RACE_NOTES](../RACE_NOTES.md)), Free drive or Time lap, the garage, then the drive; Quick start to the last choice; pause and settings on Esc, everything remembered, a controller with shaking, the arrows as well as W A S D (`ui/`).
### Co-driver and replay (Dec 23)
- A voice that calls every corner before you see it, earlier the faster you go; Settings, Sound, Co-driver. [SOUND_NOTES.md](../SOUND_NOTES.md) 3c
- Watch the replay, in the pause menu: the last lap, a crash or the whole drive from roadside cameras, with pause, slow motion, jumps and a photo. [REPLAY_NOTES.md](../REPLAY_NOTES.md)

### Timed lap
- Time lap, on the start screens or in the Esc menu, then the whole lap, City, River or Mountain: 3-2-1 countdown, the gap to the best time while driving, a time for each third of the lap, a result for 5 seconds, then only the best time, a wrong-way sign.
- The best time drives along as a see-through ghost; bronze, silver and gold for each run; 'Start again' in the pause menu ([RUNS_NOTES](../RUNS_NOTES.md)).

### Sound
- Made while you drive: the Sabre's engine from its own firing, five grounds, sliding, scraping and small things hit, river, wind,
  birds, bell, echo off houses and rock; since Dec 22 also the market, farms, jungle, mill, rapids, fruit, leaves, plane and the horn. U off / on, - and = volume. The one recording: the crash, 29 CC0 takes by what is hit and how hard, sources in `sound/files/crash/SOURCES.md` (Dec 23). [SOUND_NOTES.md](../SOUND_NOTES.md)

## 4. Effects
### Car effects
- Tyre smoke, skid marks, dust, stones, ground shadow, dirt, brake glow, sparks, crash bits, exhaust pops,
  gear-shift and launch tyre chirps.
### Water effects
- Spray, rings, mist, body wash, water drops; a bow and rooster tail in the deeper water; the waterfall's spray and mist.
### World effects
- Prayer flags, pigeons, birds, leaves, rock slides, heat shimmer, one shared wind.

## 5. Environment round, Dec 21: the recipe for the next track
**For a new track, follow [TRACK_GUIDE.md](TRACK_GUIDE.md)**: the whole way from idea to finished, stage by stage, with tools, values,
budgets, checks and mistakes. This section is the history it was made from.

The whole map from the city gate over the river and the mountain, rebuilt from his drives in one day. Follow these
steps in this order on a new track and it comes out right the first time. Everything named here is on
`claude/project-thread-zerpox`; the notes files (EDGES_NOTES, WATER_NOTES, POST_NOTES, VEGETATION_NOTES) have the detail.

### What he wants (his words, kept)
- Hyper-real, the best version first: no rough first version, no placeholders. Frame rate comes later.
- Nothing invisible: every place the car stops must show a real thing (trees, boulders, fences, walls, banks).
- Natural, not straight: no straight water edges, no slabs, no square shapes, no ruler lines in the land.
- Random and alive, never a loop you can learn: birds, leaves, plane, dust, gusts, at random times and places.
- Small frequent pushes he can play while you build, each with the pull command and a one-line list of what's new.
- He rejected (don't bring back): pointy rock pillars and box-shaped rock walls; stones in front of the jungle's
  trees; rolling boulders and rock slides; the road and bridge at the river (he drives through the water); a thin
  straight water sheet on the road; dark slopes; a pond you can't see from the road.

### The steps, in order
1. **Shimmer first** (post.js, specaa.js): TAA (Halton jitter, closest-depth reprojection, YCoCg variance clip,
   feedback 0.9, 0.75 moving, sharpen 0.2), specular AA (variance added to roughness, sigma2 0.5, kappa 0.22), 16x
   anisotropic filtering everywhere, water detail faded by pixel footprint. K toggles it.
2. **The boundary plan from the land** (edges.js, tools/edges/make_edge_plan.mjs): uphill = rock wall close in,
   downhill = rail or stone parapet turn about every 120 m, open ground only 4.5-7.5 m wide (wider read as an
   invisible wall). No rock face where the land falls away behind it; no rock run shorter than 22 m; short rails
   between rock runs on rising land become rock (no notches). Set pieces (fences, markets, ditches, jungle) by s.
3. **Shape the land after the plan** (tools/edges/shape_land.mjs): raise behind walls (the hill keeps climbing,
   capped at 38 m), cut valley drops behind rails starting 3.5 m past the deepest boundary within 10 m and never under
   the drawn shoulder, ditches kept clear of the shoulder, a final guard that puts back anything in front of a
   boundary. Then always re-run it all: `node tools/edges/make_land.mjs`.
4. **Rock walls as their own mesh** (rockwall.js): noise-displaced strata, joints and blocks, leaning back, the top
   rounding into the hill, ends sinking into the land. Never a swept box profile.
5. **Ground colour by the land's own rules** (terrain.js): height above the valley floor, sun-facing (south) dry
   gold, shade-facing (north) darker green, wet and low lush, steep bare rock, scree high up, broad patches. Tints
   change hue only, never brightness (darkening made the second half read black).
6. **Trees and grass** (vegplace.js, vegetation.js, vegstream.js, grass.js): full trees out to 150 m, 30 m
   hysteresis, 0.8 s dissolve (no pop); leaves flutter per card and branches nod on top of the trunk sway; gusts as
   bands you see cross the grass into the trees; grass from 1.2 m past the road edge out to 140 m. Jungle = a
   tree row right behind the boundary as its edge (no stones), a second storey of shrubs and saplings on a 2.6 m grid,
   denser canopy; thinning toward water, never stopping dead. Keep sightlines (vistas) to the things he must see.
7. **Water as one body** (waterway.js, water.js, watermat.js): one river strip from the falls to the pond with no
   gap at the road; a ford is a riffled gravel bar a hand under the river's level, the road fraying into gravel over
   its last 24 m, the channel cut right up to the bar with wandering banks; ripples and froth where it runs thin and
   quick; round irregular pools; ragged thin-water edges. Physics water at the ford stays 12 mm (his 0.2 g rule).
8. **Set dressing**: signs never inside rock (moved to the other side or earlier); poles at house corners, never
   through a house; gates, markets, fences, cottages thinning out; outcrop clusters and small houses along the whole
   mountain, not only its first half.
9. **Ambient life** (envfx_sim.js, ambient.js): wandering birds, leaves lying and falling, a small plane now and
   then, dust devils on dry ground, butterflies, sun glare; all at random (exponential waits), all reading the one
   shared wind (wind.js).

10. **Last items** (Dec 21, end of the round): chautaris on the climb and the pass (fill.js CHAUTARI, its tree from
   vegplace.js); tree species as forms of the models (vegplace.js SPECIES, taller or wider, own leaf colour, carried
   to the far cards); every material writes a finite colour (reflect.js), so a bad pixel can't blacken the car's
   reflection capture (the likely cause of the black car he saw once, not confirmed); open rails above the pond.

### The checks that keep it right (run `node test/all.mjs` and `node test/all.mjs cars/sabre_wrs.js`)
- edges 340: something visible stands on every metre of every boundary (no invisible walls).
- road 96c: no sign inside a rock wall. road 96: no cut face over a drop.
- edges 333/335: open ground drivable, shoulder without a step. terrain: land only shaped behind boundaries.
- vegetation, vegstream, solids: trees out of the clear band and the walls, streaming with no pop at speed.
- water: the falls, pool, pond and flow; envfx: leaves, birds, slides off.

### Pitfalls hit this round (and the fix)
- Trees popping and changing colour: switch distance too near, dissolve too short. Fix: 150 m, 30 m hysteresis.
- Invisible walls: boundaries 12-22 m out over bare ground, and the barrier line across the water after the bridge
  went. Fix: 4.5-7.5 m open ground, river boulders on the line, test 340.
- Straight water: separate road-water sheet and a gap in the river strip at the road; square pool grids. Fix: one
  strip, ring-shaped pools, ragged thin-water edges, the bar under the river.
- Signs inside rock after the rock walls came in. Fix: rock-aware sign placement and a test.
- Boulders reaching the road (and he disliked the animation): removed altogether.
- Dark slopes: colour tints that darkened. Fix: hue-only tints.
- Renders: rebuild the land only when no screenshot batch is loading files, or the batch fails ("Failed to fetch").

### Textures at the end of the round (Dec 21)
- In use, packed at 2048 from his 4K sets and compressed on the card (4096 would cost about 4x the graphics memory):
  batch A all 10 (clay_roof_tiles, asphalt_02, asphalt_04, worn_asphalt, floor_klinkers_01, recycled_brick_floor,
  slate_floor_03, coral_gravel, gravel_floor, gravel_ground_01); batch C 11 of 12; the rock, wall and boulder sets
  (rock_face_03, cliff_side, rock_wall_09, rock_pitted_mossy, stacked_stone_wall, rustic_stone_wall_02,
  rock_embedded_concrete_wall, concrete_wall_008, withered_grass, the namaqualand boulders and the rest); the ground
  packs from claude/textures-raw (mountainside, rocky_terrain_03, aerial_grass_rock, ganges_river_pebbles,
  sandy_gravel_02, herringbone_pavement_02).
- Missing: dead_tree_trunk_02 (batch C).
- In the repo but not used yet (candidates for the next round, he approved the look as it is): bark_brown_02,
  brown_mud_rocks_01, coast_sand_04, coast_sand_rocks_02, damp_sand, forest_ground_04 (a jungle floor),
  marble_cliff_04, rock_wall_13, rocks_ground_02, rocks_ground_05, rocks_ground_06, rocky_trail in 4k/;
  aerial_rocks_02 and stone_alley_02 on claude/textures-raw.

## 6. Optimization round, Dec 22
For anything new, the limits and today's counts are in [UPGRADE_MAP.md](UPGRADE_MAP.md), section 2. The table below is this round only.
His ask: every trick games use, no loss of look. What was wasteful and what changed (how to keep it: TRACK_GUIDE.md, stage 12):

| | Before | Now |
|---|---|---|
| Triangles a frame, jungle / market / city | 41.5 / 18.4 / 8.6 million | 12.0 / 7 / 3.9 million |
| Separate draws a frame | 1,513 to 1,694 | 857 to 1,244 |
| Texture memory, High / Low | 1,400 / 1,259 MB | 1,274 / 611 MB |
| Shaders built | 135, 41 of them never used | 92 |
| Placing the trees at the start | 14 s of processor time on the cloud machine | 1.7 s |

- **Benchmark lap** (bench.js, from the menu: Settings, Checks): the car drives itself and the page saves what each pass costs.
- **Drawing order** (draworder.js), **only what each view sees** (cull.js), **trees in four levels** (vegstream.js,
  tools/vegetation/trees2), **shadows from lighter models**, **a plain picture for the
  car's reflection** (reflect.js), **the car in few pieces instead of 220** (carjoin.js; 60 from outside).
- **Smoothing** (post.js): it read each pixel's history up to half a pixel off, so the picture was soft and moved a little even standing
  still. Fixed, and the scene can now be drawn small and smoothed up to the full screen, so the adaptive resolution hardly shows.
- **Loading** (texarray.js, bcworker.js): finished textures stay in the browser's store (about 700 MB on disk; ?texstore=off leaves it out),
  so only the first start squeezes them.
