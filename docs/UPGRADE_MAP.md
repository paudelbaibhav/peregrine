# The upgrade map: how anything new gets into Peregrine

New here, or no memory of this project? [START_HERE](START_HERE.md) comes first. How each part was made: [recipe/PASSES](recipe/PASSES.md). What was asked and turned down: [recipe/REQUESTS](recipe/REQUESTS.md).

Read this whole page before you start any upgrade: a car, a driver, a sound, an effect, an animal, water, a track. It is the
way the game got its look, made into one path. Details sit behind the links. Three kinds have a template of their own, a file or a folder and one line in a
list: a **world** ([NEW_WORLD.md](NEW_WORLD.md)), a **car setup** ([NEW_SETUP.md](NEW_SETUP.md)) and a **car** ([NEW_CAR.md](NEW_CAR.md)). Hold each to the bar below.

**The deal (Susheel, Dec 22 2026).** They ask once. The work goes from 0 % to 100 % here, and the next thing they do is play it.
They should never have to ask for hyper-realism, effects, a finishing pass, optimization or a second look: those are part of every
upgrade. What this page already solves is not solved again. What it doesn't cover is researched, built, and added to it.

- **Decide yourself.** Ask only when you can't do a thing or aren't allowed to (Dec 22). Settle taste questions from section 5.
- **No first version.** "We always work on the best version" (Dec 21). No placeholders, no "effects later", no "faster later".
- **Look while you build.** "Don't go blind and make it" (Dec 21). Pictures all the way through, not one long round at the end.
- **They do the last check, once, on their laptop.** There is no graphics card here, so real frame rate is only known there.

## 1. The path

**1. Settle it (before any code).**
- Say in three lines what will be there when it is done, what it touches, and what stays as it is. Cameras, physics and the colour
  look stay unless the ask is about them.
- `git pull`. Read the notes file of the system you touch and section 4. See who else is working: one owner for each file.
- Take the "before": pictures at the fixed spots (`views.js`) and the counts (section 2). You compare with these, not with memory.

**2. Study the real thing.** Photos and film of the real object in the same light, real sizes and numbers with their source, and how
the best games draw it. Write down the five things that make it read as real, and the five that would give it away as computer-made.
Physics takes numbers from real sources only. Check the licence of everything you take: CC0 or our own work first, credit where it is
asked for, nothing that binds the game's own code (AGPL).

**3. Reuse before you make.** Section 3. New code is for what isn't there.

**4. Build the whole thing, looking at it in the real game.** Shape first, then surface, then light on it, then movement. A viewer
or a scratch page is fine for a part; the judgement is made in the game, from the chase camera, close up, far off, in sun and in shade.

**5. Make it belong.** It must take the game's own light, or it looks pasted in:
- standard three.js materials get sun, sky light, haze, bounce light and sparkle control by themselves. If you write your own
  `onBeforeCompile`, call `THREE.Material.prototype.onBeforeCompile.call(m, shader)` first, or the haze and light are lost;
- it casts and takes shadows, darkens where it touches the ground, shows in reflections if the eye would expect it;
- colours come from photos and are judged after the game's grade (AgX, soft film), never tuned to look right without it;
- anything that moves in air reads the one wind (`wind.js`); anything on the car is drawn from the same pose as the car (`drawpose.js`).

**6. The finishing pass (what they call After Effects and VFX).** Ask both ways, and build every answer that a person would notice:
- **What does it do to the world?** Dust, spray, splashes, marks, sparks, smoke, leaves pushed aside, birds taking off, glow, sound.
- **What does the world do to it?** Dirt, water, wear, wind, heat, dents, dust in the air between it and the eye, echo.
- **What does it do when nothing happens?** Idle, sway, flicker, blink; at random times, never a loop someone can learn.
- Then the camera's side: motion blur, bloom, glare, smoothing. Tell `post.cut()` about jumps.

**7. Pay for it.** Every upgrade stays inside section 2's table, together with what was there before. Same picture for less work, never
a worse picture: draw order, only what a view sees, lighter versions far off, lighter shadows, joined pieces
([stage 12](TRACK_GUIDE.md#stage-12-speed-what-to-have-on-from-the-start)). If it is over, make something cheaper first.

**8. Prove it, then hand over.** Go through the bar, line by line. Pull again, push one change to the working branch, and write down
what you learned (section 7). Tell Susheel three things: what is new, the pull command, and what to look at. Say plainly what you could
not check.

### The same path, by kind

| Kind | Study | Easy to forget |
|---|---|---|
| **Car** | drawings and photos from every side, the maker's spec sheet | panels as separate parts, lamps that work, wear and dirt, the view from the driver's seat, its crash behaviour |
| **Driver** | how hands, head and shoulders move at the wheel | both views, both arms on every gear change and turn, glass in front, what a crash does |
| **Sound** | recordings of that very engine and surface; what each part of it does with revs and load | distance, walls, first person against chase, no hearable loop, silence before the first key press (browsers demand it), a volume |
| **Effect** | slow-motion film of it | what sets it off (a real signal, not a key), dust colour by ground, wind, a cap on how many |
| **Animal, person** | how it moves when calm and when scared | flies or steps away in time, never through a wall or a tree, no two in step |
| **Water** | the same kind of river, from the same height | one direction, no straight edge, what it does round stones, seen from the road |
| **Place, track** | [TRACK_GUIDE.md](TRACK_GUIDE.md) | a real thing you can see at every metre that stops the car |

## 2. The bar: what 100 % means

It is ready when **every** line is true. A line you can't check is told to Susheel, not skipped.

**Look**
- [ ] Beside a real photo it holds up; beside the city's brick paving, their favourite part, it doesn't look poorer.
- [ ] Nothing gives it away: no straight or square edge nature wouldn't make, no visible repeat, no grid, no flat colour, no hard line where
      it meets the ground, no shimmer.
- [ ] Seen from the chase camera, first person, close up, far off, against the sun and in shade.
- [ ] Seen **moving**: a stretch of driving past it with no pop, jump or flicker. And once more with the game open for two minutes or more.
- [ ] The old spots still look as they did, apart from what you meant to change.
- [ ] Step 6 is answered: it acts on the world and the world acts on it.

**Speed** (High, 1424 x 695, every pass together)

| | Limit | Dec 22, with the new trees, the driver, the hills, the new Sabre and the city's windows |
|---|---|---|
| Frame rate on Susheel's laptop | 60 a second on High | not measured yet: their benchmark lap (Esc, Settings, Checks, Test lap) |
| Triangles a frame | 7 million in the open, 12 million in dense forest | city 4.0, market 5.9, ford 4.8, summit 5.4; climb (now forest) 6.0, jungle 9.5 (up to 1.8 more in the one frame in four that photographs a piece of the street for the car's reflection); from the driver's seat city 5.7, market 7.8, ford 6.6, climb 8.2, summit 7.7, jungle **12.0** |
| Draws a frame | 1,300 | 860 to 1,180, and **1,298** at the lap's busiest place (metre 1,600); from the driver's seat with the mirrors 1,280 at most (metre 4,400) |
| Pictures one material reads | **16, on every quality level** | 15 |
| Texture memory, High / Low / Lite | 1,300 / 550 / 230 MB | 1,168 / 480 / 210; 6 more for the mirrors once the driver's seat is used |
| Download | 350 MB | 335 MB |
| Shaders, all built before the start | 102 | 102 (the garage's room is one; the ghost and the finish share one small one, the only look for what isn't really in the world): full, so the next look must share one |
| Fully lit pixels for each screen pixel | 3, forest 5 | city 2.1, ford 2.6, climb 2.9, jungle 4.1 |

**Dec 25, the wide land:** High now 3.1 to 5.0 M triangles and 415 to 950 draws on the new roads, the old places as before; it opens in squares, so High downloads 155 MB and holds 810 MB of pictures. A place there is written `Rajmarg@6300`.

`node --expose-gc tools/measure/measure.mjs high` counts all of it in 15 seconds (`lap` in place of the places: the whole lap, every 80 m).

**There is little room left, and every running upgrade shares it.** Where today's number is already over, it may not grow: free as much as you
add. Count again after your last pull, not only on your own copy. Something big and new (a detailed car, a driver) pays with close-up detail
only close up, one picture set for several parts, and lighter versions elsewhere.

- [ ] Inside the table at city, market, jungle, ford, climb and summit.
- [ ] Nothing freezes the first time it happens: `node --expose-gc tools/measure/stalls.mjs high` and `low` pass (four minutes each: a whole drive from the
  start line, slides, quick looks round, every view). Building the shaders is not enough: `warmup.js` draws everything once behind the loading text, so a new
  thing must be in the scene by then, hidden or empty if need be, not made later.
- [ ] Right on all five quality levels. Medium, High and Ultra change resolution, shadows, texture size and effects, never what stands in the world. Low and Lite may show less of what the car can't touch, in one place only,
  `scenery.js`; never less of what it drives on or hits. A new thing needs its light version from the start: Lite's budget is in [LOW_END](LOW_END.md), `measure.mjs lite lap` and `solid.mjs lite` hold it.

**Works**
- [ ] `node test/all.mjs cars/sabre_wrs.js` and `node test/all.mjs` pass. `test/crash.mjs` times itself: run it alone before believing a failure.
- [ ] It has a check of its own that fails without it, listed in [PHYSICS_CHECKLIST.md](../PHYSICS_CHECKLIST.md).
- [ ] `node tools/measure/play.mjs` (a minute: someone plays the game, every key, view, menu row and controller button). The awkward moments: R, a timed lap from the menu, V, a roll, a hard crash, driving off, a second lap, a change of quality. The tests miss most of these.
- [ ] `node --expose-gc tools/measure/firstlap.mjs low` and `high` (two minutes each): two laps in order from the start line. No shader built, nothing over
  8 MB sent and no memory gained while the player drives. Every other test jumps to its places, so on Dec 22 all passed while the game froze at the city
  gate and died at the first climb. What it can't see: how long the laptop's own graphics card and driver take, and when they run out of memory.
- [ ] A file that doesn't load says so, and the game still starts where it can.

**Tools for the bar.** Pictures without a graphics card: `tools/headless/serve.mjs` (needs `gl@9.0.0-rc.10` and `@napi-rs/canvas` in a folder
outside the repo; one game at a time, about 6.5 GB). Scores: the eyes in `tools/`; they point at problems, your own look decides.
The game while it is driven, effects on, frame by frame: `tools/headless/drive.mjs`. Counts: `tools/measure/measure.mjs`. It takes 15 seconds and needs only
Node and Python with Pillow: `GAME=<repo folder> node measure.mjs high city,jungle out.json`, and a last word `raster` for the lit pixels.

## 3. Already there: use it

| For | Use | Notes |
|---|---|---|
| Sun, sky, haze, shade, bounce light | `light.js`, `sky.js`, `sun.js`, `worldlight.js`, `ssao.js` | [LIGHT](../LIGHT_NOTES.md), [LIGHTING](../LIGHTING_NOTES.md) |
| Reflections on car and water | `reflect.js`; the car's from `carworld.js` (photos of the street laid along the road, painted anew every frame) | same |
| Colour, bloom, motion blur, smoothing, shafts | `post.js`, `specaa.js` | [POST](../POST_NOTES.md) |
| Clouds, Himalaya, far hills | `clouds.js`, `himalaya.js`, `farworld.js` | [FAR](../FAR_NOTES.md) |
| Photo textures, packed | `texarray.js`, `tools/texpack.py`, the `pack_*.py` tools; unused 4K sets are listed in [OUTLINE](OUTLINE.md) section 5 (open the zip first: some hold only a preview) | [ROAD](../ROAD_NOTES.md), [TERRAIN](../TERRAIN_NOTES.md) |
| Land, rock walls, edges | `terrain.js`, `rockwall.js`, `edges.js`, `edgekit.js`; every step after Blender in one go: `tools/edges/make_land.mjs` | [EDGES](../EDGES_NOTES.md) |
| Hills: gullies, ledges, scree, scrub | `tools/edges/carve_hills.mjs` makes them, `hills.js` reads them (land, plants and grass ask `hillGround` what lies there) | [TERRAIN](../TERRAIN_NOTES.md#the-hills-dec-22) |
| Trees, plants, grass, cut-out leaves | `vegstream.js`, `vegplace.js`, `plantkit.js`, `grass.js`, `leafcut.js`; a new tree is grown by `tools/vegetation/trees2/make.sh` and looked at with `tools/headless/tree_look.mjs` | [VEGETATION](../VEGETATION_NOTES.md) |
| Houses, farms, stalls, shrines; what is in their windows; the walls between them | `houses.js`, `windows.js`, `citywalls.js`, `villagewindows.js`, `fill.js`, `fillmesh.js`, `props.js` | [HOUSES](../HOUSES_NOTES.md) |
| Water and drops on the car | `waterway.js`, `watermat.js`, `riverflow.js`, `riverfoam.js`, `waterfx.js`, `waterdrops.js`. Moved land, levels or stones at the river: bake its current again (test 370 says so) | [WATER](../WATER_NOTES.md) |
| What each tyre is doing right now | `vfxsignals.js`: slide, load, power, read from the physics. Take effects and sound from here, never from the keys | [VFX](../VFX_NOTES.md) |
| Smoke, dust, spray, sparks, stones, marks | `carfx.js`, `particles.js` (`spawn`, limits in `PARTS`), `marks.js` | same |
| Wind | `wind.js`: `windAt` in code, `WIND_GLSL` in shaders | same |
| Birds, flags, leaves, rolling fruit, planes and their trails, butterflies | `envfx_sim.js`, `envfx.js`, `ambient.js` (random waits); cloth on a building: `Builder.hang()` in `fillmesh.js` | same, "The living world" |
| The car's surface: paint, dirt, wet, brake glow | `carlook.js`, by material name | [car README](../tools/car_sabre2/README.md) |
| What moves and glows in the car: wheel, lever, pedals, meters, lamps, mirrors | `carlive.js` (what it does), `carview.js` (draws it) | same |
| Sound | `sound/`: `hear()` in `signals.js` takes what happens, `event()` in `mixer.js` plays it (`hit`, `bird`, `flap`, `splash`); what stands along the lap: `around.js`; the car's switches: `controls.js` | [SOUND](../SOUND_NOTES.md) |
| The co-driver: which words, when, how loud, another voice | `codriver.js`, `sound/codriver.js`, `sound/files/codriver/` | [SOUND](../SOUND_NOTES.md) 3c |
| The replay: tape, roadside cameras, its bar | `replay.js`, `replaycam.js`, `replayshow.js` | [REPLAY](../REPLAY_NOTES.md) |
| The person at the wheel, hands and all | `driver.js` (what they do), `driverseat.js` (in the car), `driver/` | [driver](../driver/README.md) |
| Cameras: the six views on V, looking about, how they shake | `cameras.js` (numbers in `VIEWS`, ask `cams.inside`), `camera.js`, `camfeel.js`, `cockpit.js` | [CAMERA](../CAMERA_NOTES.md) |
| Driving, road feel, crashes | `physics.js`, `ride.js`, `crash.js`, `cars/` | [PHYSICS](../PHYSICS_NOTES.md), [SURFACE](../SURFACE_NOTES.md), [CRASH](../CRASH_NOTES.md) |
| Crash damage: any car bends, breaks and loses parts from its own list | `damage.js`, `damageview.js`, `cardamage.js`, `cars/<car>_damage.js`; look with `tools/headless/crash_look.mjs`, count with `tools/measure/crash.mjs` | [DAMAGE](../DAMAGE_NOTES.md) |
| Speed | `draworder.js`, `cull.js`, `skyline.js`, `carjoin.js`, `quality.js`, `bench.js` | [stage 12](TRACK_GUIDE.md#stage-12-speed-what-to-have-on-from-the-start) |

**Hooks that bite when forgotten**
- **Anything new that moves or changes the car outside the physics** (a restart, a ghost, a new mode): call `tape.cut()` after it, and `tape.note('repair')` where the car is mended, or the replay goes another way. `node tools/measure/replay.mjs lite` shows it.
- **New mesh:** give it a name and a line in `draworder.js`. If it never moves, its name must match `STILL` in main.js or it is worked out every frame.
- **New camera:** tell `carView.update` whether the eye is in the driver's head (`inside`). In every other view the driver has their helmet on by itself.
- **New moving part on the car:** add its node to `MOVES` in `carjoin.js`, or it is melted into the body and stops moving.
- **Car model:** faces +X, y up, metres, `Car_Body`, `Wheel_FL/FR/RL/RR` each with `_Steer` and `_Spin`; materials named `Tyre`, `Disc`, `Rim`,
  `Paint`, `Glass`; plain see-through glass; no Draco or Meshopt.
- **See-through things and effects:** names starting `fx-` or `envfx-` stay out of the corner shade and the reflections.
- **Behind the houses:** `skyline.js` leaves out of the main picture every still mesh that lies wholly behind the houses near by (`?skyline=off` draws all of it; `test/naya.mjs` 644 looks for anything in sight that is missing). A new row of solid buildings goes into its list in `main.js`; things one can see through never do.
- **Thousands of copies:** `meshCopies` in `cull.js`, never `frustumCulled = false`.

## 4. Already paid for: don't pay again

| What went wrong | What to do | Where |
|---|---|---|
| Hills see-through on their laptop, perfect here: a material read more than 16 pictures | Count them on every quality level. `env.mjs` prints "A MATERIAL WITH n PICTURES" | `533b5ef` |
| A dark square on screen; once a black car: one broken pixel spread by the bloom | Every material writes a finite colour (`reflect.js` guards the standard ones; guard your own) | `bd698df`, `4d5ae63` |
| Clouds in front of trees. The first explanation was wrong and cost a round | Find the cause in the full game before fixing. Believe Susheel over the scores | `86e6115`, then `1e55e0e` |
| Trees popping | Never bring the 150 m or the 0.8 s dissolve down | [stage 7](TRACK_GUIDE.md#stage-7-trees-grass-and-plants) |
| Invisible walls | Open ground 4.5 to 7.5 m wide, then a thing you can see; test 340 | [EDGES](../EDGES_NOTES.md) |
| Half the map went dark from tints | Tints change the hue, never the brightness | [OUTLINE](OUTLINE.md) 5 |
| Straight, thin, still or two-way water | One body of water, one direction, ragged edges | [WATER](../WATER_NOTES.md) |
| A push nobody had looked at (water, Dec 21) | Look while you build | Susheel, Dec 21 |
| The picture soft for days: smoothing read its history half a pixel off | Look at a still picture at full size too; `test/smoothing.mjs` | `56bdf1b` |
| Leaves, small birds and planes were in the game for a day and nobody saw them: cut-out leaves fade to nothing a few steps off, the rest was where the chase camera (12 degrees up at most) never looks | Small things get a real shape, not a cut-out picture. Put them ahead of the camera and check them from the driving seat | Dec 22, the living world |
| Foam turned to static after about 100 seconds, and folded into stripes from the first | Nothing may stretch with the clock, and no pattern may be laid out from the map's middle along a direction that turns | [WATER](../WATER_NOTES.md) |
| The bumper view looked out through the back of the grille (Dec 23): it was set and checked on the old nose, the finished body reached 11 cm further, and the tests knew only the car's box | When a part changes, look again at everything that was set by eye on the old one. A test that draws the real model: `test/carviews.mjs` | [CAMERA](../CAMERA_NOTES.md) |
| Freezes at the city gate, at the water and on the first climb, on Low too (Dec 23): every benchmark counted a frame's usual cost and none its worst | First uses are drawn while loading (`warmup.js`), big sets change over a few frames (`vegstream.js` SLICES), and `stalls.mjs` plays a whole drive and lists what is built in it | `warmup.js`, `recorder.js` |
| Eight faults a player would notice, with every test passing: lap clock, Enter on the roof, a freeze on the first R | Play the awkward moments (the bar, "Works") | `88cbebc` |
| 41.5 million triangles in the jungle, most of them never seen | Budget from the first day, not in a round of its own | [OUTLINE](OUTLINE.md) 6 |
| A picture batch failed because the land was being rebuilt | One of the two at a time | [OUTLINE](OUTLINE.md) 5 |

**Still open, so watch out:** a new Blender bake is rehearsed only from the kept bake (there is no Blender here): the steps after it start
from the new land and give the same files, and the bake no longer drops the photo grounds. Look at the first real one before you build on it.
Poly Haven, Sketchfab and other asset sites can't be reached from the cloud machine: Susheel downloads, from one short list with exact names.

## 5. What Susheel loves, and what they turned down

**Loves:** the brick-paved city ("beautiful", Dec 21); small houses on the mountain; the waterfall (Dec 21); the map as it is ("looks
perfect", "I love the visuals", Dec 22); real peaks, big and close; the long lens, soft film colour and short motion blur (Dec 22).
These are picks, so leave them as they are.

**Turned down, don't bring back:**
- *Shapes:* pointy or boxy rock, wedge and triangle mounds, mountains that all look the same, straight or square water, filler with no reason.
- *At the road:* banners, breakable edges, invisible walls, empty land you can see and can't reach, stones in front of the jungle's trees,
  rolling boulders, a road or bridge at the river.
- *Picture:* dark slopes, dirty-looking haze, shimmer, clouds over trees, trees that pop or vanish at a line.
- *Driving:* made-up physics, hidden help (`80a7201`), slipping in the water.
- *Working:* rough first versions, building blind, long test rounds at the end, questions that this page answers.

## 6. How the game got here

Each layer was finished on top of the one before, and that order still holds inside any upgrade: **true first, then beautiful, then fast.**

1. **Physics** from real sources, checked in tests before there was a world (Dec 19).
2. **A grey track** at real scale, then **one real sun**: Bhaktapur, November 20, 2:15 PM. Everything since is judged in that light.
3. **Land, trees, road, houses, river**, each with real photo textures, an eye to score it and a notes file (Dec 19 and 20).
4. **Light that ties it together:** soft shadows, bounce light, corner shade, reflections. Then **the camera's side**, `9ef2a41`, and **effects** driven
   by the physics, `12aedf9`, then crashes, `7b0650a` (Dec 20).
5. **The whole map to the city's level**, in five pushes that Susheel drove in one day (Dec 21).
6. **Sky, clouds and the real Himalaya** from height data (Dec 22).
7. **Speed without losing the look:** the jungle from 41.5 to 12 million triangles, draws down by a third (Dec 22).

The gain came from the same four habits each time: real references and real data, everything under one light and one wind, looking at every step,
and fixing the cause instead of hiding it. The full story: [OUTLINE.md](OUTLINE.md) and `git log --reverse`.

## 7. What each upgrade learned

Add one entry when yours is pushed and checked, newest first. Five lines at most: what it is and the commit; what to reuse from it; what went wrong
and how to avoid it; what it costs (update the table in section 2); what Susheel said after driving it. If a lesson changes a rule above,
change the rule instead of adding to it, so this page stays short enough to read whole. The long version goes in the system's notes file.

- **Dec 27, the new story** (`claude/new-story-mode-scb5ic`, [STORY_NOTES](../STORY_NOTES.md)). Reuse: `story.js` and `PARTS` for any order in which things come; a drive is a line in `story/drives.js`; `story/film.js` plays any video over the game with words under it; `numberOn()` paints on a car's own skin; `story/race.js`
  makes places out of times, without a robot driver; the scene camera (`SHOTS` in `story/play.js`) shows any standing car like a film. Lessons: play the pages in a real browser, the stand-in did not notice that Enter could not skip a film and that a film's words had lost their style; a route may end on the lap, which is no road of the net. Not driven yet.
- **Dec 27, the first story** (`claude/story-mode-4cmmbt`; its story is replaced). Reuse: `tools/passenger/` makes a clothed
  person out of numbers in 50 s; `home.put()` and `presents.js` for anything new that stands in the yard; the voice job for any Nepali line. Lessons: a model that looks right in Blender can be inside out, because Blender draws both sides and the game one, so look at it in the game from close by;
  a page over a moving world must stop its voice by itself; try the hardest moment first (the ghost that stops on the bridge). Not driven yet.
- **Dec 24, the first missions and money** (`claude/first-missions-7nncpn`, [MISSIONS_NOTES](../MISSIONS_NOTES.md)). Reuse: a mission is a line in `missions/<world>.js`; `TABS` in `ui/bigmap.js` for another list on the map; `tint` in `ghostcar.js` for anything of light
  on the road; `tools/missions/times.mjs` sets times from made-up beginners in all 21 cars. Lessons: what changes often stays out of `worlds/`, or the baked land has to be made again; a page that opens by itself must ignore the keys still held from driving; light that glows
  in the shade is pale in the sun, so look at it at noon in the real game. Cost: one to three draws, no picture, no shader. Not driven yet.
- **Dec 24, the first house** (`claude/first-house-m9didh`; `homestead.js` its measures and ground, `homemesh.js` what is seen, `home.js` base and garage door). Reuse: `track.home` for ground off the road that cars drive on, `standAt()`, `edges/shape_home.mjs` to
  shape the hill under something built. Lessons: play the real game in a real browser, not only `?view=`: that alone showed that the engine's squares painted every house wrong on Low and Lite (brick on the wood, grey on the brick; `attribute()` in
  `engine/squares.js` now), and that a menu opened in the middle of a frame must end that frame. Cost on Medium: about 40,000 triangles near, 2,600 far, no picture, no shader, 10 MB more before you drive (the yard asks for sharp stone and plaster at once). Not driven yet.
- **Dec 24, the engine** (`claude/world-engine-zbo8w8`, [ENGINE](ENGINE.md)). Squares, a picture shelf of a fixed size, a start in breaths, a car changed in place. Reuse: `made()` for anything that can be worked out ahead, `createSpots`, `breathe()`,
  `grow.mjs` (would a map ten times as big still fit?), `swap.mjs`. Lesson: comparing the whole scene corner by corner with the version before finds what pictures hide; look at it once the trees have settled. Numbers now, Medium: 538 draws a frame, 689 MB of pictures,
  112 shaders, about 125 MB before you drive. The table in section 2 is High before the engine. Not driven yet.
- **Dec 23 and 24, Race's driving** (`race.js`, [RACE_NOTES](../RACE_NOTES.md)). Reuse: `test/beginner.mjs`, a made-up beginner at the keys, laps anything and counts what goes wrong; `tools/race/same_drive.mjs` proves that a version drives
  the same as another, bit for bit. Lesson: race parts on the real physics left the strong cars wild; working out the turn and the slide by themselves, with the engine, brakes and hills still real, made every car drive alike. Cost: nothing drawn, no picture, no shader. Not driven by Susheel yet.
- **Dec 23, the ghost and the short runs** (`runs.js`, `ghost.js`, `ghostcar.js`, [RUNS_NOTES](../RUNS_NOTES.md)). Reuse: a run is a start and a length, so any stretch can be timed; `tools/ghost/make_ghost.mjs` folds a car of
  340,000 triangles into 5,600; the recording format for anything that has to drive a path again. Lesson: one light shader for everything that isn't really in the world. Not driven yet.
- **Dec 24, one open world** (`claude/open-world-lo0t1q`). No start screens and no modes: `ui/modes.js`, `startMode` and `pauseRows` below are gone. A thing to do is a place on the big map (`ui/bigmap.js`): [MAP_NOTES](../MAP_NOTES.md).
- **Dec 23, Simulation wrapped up** (`claude/simulation-mode-1ib82v`). Play, a card for each game and mode, a garage before the drive, a pause menu that leads everywhere. Reuse: `ui/modes.js` (a new mode is a line there, its start in
  `startMode` and its rows in `pauseRows` in `main.js`), `freshCar(m)`, `room.js` `lightAt()` for light worked out once from lamps that are only shapes, `reflect.js` `studio()`. Lesson: hiding the whole world for a still place costs nothing and
  gives a weak laptop its rest; and a lamp of three.js' own would have built every shader again. Costs: one shader, 3,664 corners, one small picture; the garage draws the car and the room, nothing else. Not driven yet, and seen only in pictures worked out without a graphics card.
- **Dec 23, weak laptops** (`claude/low-end-7al8kl`, [LOW_END](LOW_END.md)). Lite, a check of the computer before anything loads, a frame limit, a lighter start after a crash. Reuse: `scenery.js` for whatever a level leaves out,
  `small()` for a small copy of a picture, `slim.js` to give memory back, `shaders.mjs` (a real compiler, no graphics card needed). Lesson: Low was measured against High, never against a weak laptop, and still held 890 MB; a level needs
  a budget of its own. Triangles were half of it, the 130 pictures looked up for every point the other half. And test at a network address: half of what the browser tells on localhost is missing there.
  Costs High nothing: `fingerprint.mjs` is the same to the bit. Not driven yet.
- **Dec 23, version 1 locked.** Crash damage, the new crash sound and the driver's hands joined on `claude/project-thread-mqncxt`, every check of the bar and of START_HERE section 6
  run again on the joined game. From here a change to what plays is a new version on a new branch; Game mode, planned and on hold, would leave Real mode as it is.
- **Dec 23, the driver's hands at full lock** (`driver.js` `grip()`, `8e5e3d1`). Reuse: `test/driver.mjs` measures the real mesh (wrist bend, arm length, shoulder pull, cloth stretch) at slow,
  quick and held steering and at 30 to 144 frames. Lesson: "the hand reaches the rim" passed while the wrist folded 79 degrees and the sleeve stretched five times; test how a body bends, not
  only where it touches. Cost: none. Not driven by Susheel yet.
- **Dec 23, the crash recorded** (`Takes` in `sound/crash.js`, `184f705`). Susheel heard the made crash and asked for "a normal crash sound ... like game crash sound": 29 takes mixed from CC0 recordings
  (`tools/sound/make_crash.py`, sources in `sound/files/crash/SOURCES.md`), light, middle and hard, never the same twice running; the made crash plays if they can't load. Lesson: when the player
  asks for what games sound like, a recording beats a better model. Cost: 5 MB of download, loaded at the first key. Only their ears can pass it.
- **Dec 23, the crash sound built anew** (`sound/crash.js`, `0b650ff`). Reuse: `tools/sound/game_crash.mjs` records the whole game's crashes; `tools/sound/ear.py`, a public sound
  classifier, says what a sound is heard as (the old crash was "drum machine"). Lesson: a few tones struck again and again make an instrument, and a crash peaks after its first sample;
  give the sound what broke, not only the speed. The drawn car now reaches the wall with its folded nose. Cost: the audio thread as before. Only Susheel's ears can pass it.
- **Dec 23, crash damage** (`DAMAGE_NOTES.md`). Reuse: a finer copy of a mesh behind its own points, shown by changing the draw range, costs nothing until it is needed; a rehearsal while loading,
  because a function's first run is ten times slower. Lesson: count the draws of the broken thing too: loose parts in their own materials cost 230 draws, in two goes none.
  Cost: whole car nothing, a wreck 0.6 M triangles, one shader, 1.5 MB. Not driven by Susheel yet.
- **Dec 23, the sound after Susheel's first drive.** Reuse: `tools/sound/layers.mjs`, `crash.mjs`, `Turns`. Lesson: every sound had been checked by itself and none against the
  car, and the clips had the engine turned low, so nobody saw that tyre roar and air were louder than the engine. Judge the whole mix as the player gets it, through
  laptop speakers. A limiter that works hard makes every crash equally loud. Cost: none. Susheel hasn't heard this version yet.
- **Dec 23, the city's small walls** (`citywalls.js`, `SURFACE.walls` in `housemat.js`). Reuse: `wallMesh` builds a thick old brick wall along any line, with
  loose bricks, tiles, lime or a fallen top; merged into the houses' blocks a small thing costs no draw. Lesson: one leftover picture that nothing beside it
  uses reads as "new" at once, so take the neighbour's; and walk the line the car hits every 2 cm, not every metre: 9 open slits had passed
  the "no invisible walls" test. Cost: 0.12 M triangles in the city, 15 draws fewer, no shader, 9 MB for the shapes, 2.7 MB of pictures saved. Not driven by Susheel yet.
- **Dec 22, the trees close up** (`tools/vegetation/trees2`, `addLeafLight` and `addBark` in `vegetation.js`). Reuse: leaves modelled one by one, photographed, and
  hung on a branch skeleton grown into the old crown; `packedPictures` in `texarray.js` for one sheet shared by many models; a separate light model for
  shadows. Lesson: judge a tree from 15 to 60 m as well, where a dense leaf picture closes into one paddle; keep the cut-out in a file of its own, since a
  browser blackens the colour under empty points. Cost: 1.1 M triangles fewer in the jungle, 37 MB less memory, 0.4 more lit layers there. Not driven by Susheel yet.
- **Dec 22, the driver** (`driver.js`, `driverseat.js`, `driver/`). Reuse: the hand solver and cloth scripts for any person who sits or holds something;
  `NoBlending` on a solid material gives it the same shader solid and as a ghost (five shaders fewer). Lesson: whatever a hand holds is moved by the
  hand, or they come apart; and look at the mirrors while driving: standing still they were right, moving they pointed anywhere (`lookAt` reads the old
  matrix when `matrixAutoUpdate` is off). Cost: 0.03 M triangles from outside, 0.12 M from the seat, 3 to 6 draws, 12 MB of textures, paid with a second
  copy of the ground's two maps (17 MB). Not driven by Susheel yet.
- **Dec 22, the template and what is round the picture** (`world.js`, `car.js`, `setup.js`, `ui/`, `tools/worlds/`). Reuse: a world, a car or a setup is a file, checked in
  words before anything runs; `ui/` holds the menu, the keys, the controller and what is remembered, and a new key goes in `ui/keys.js`. A setting gets no key (Dec 23): give it a row in the section it belongs to (`main.js` pages), its value shown, and a field in `ui/settings.js`. A second world came up in the whole game with
  no change in it. Lesson: hash every call to the graphics card before and after (`tools/measure/fingerprint.mjs`, 35 s): "the same picture" is then a fact, and a big
  clean-up is safe. Cost: nothing in the picture. Not driven by Susheel yet.
- **Dec 22, the bare hills and the gravel at the ford** (`hills.js`, `tools/edges/carve_hills.mjs`). Reuse: running water shapes a hill (one run here, baked,
  2 MB); a mesh as fine as the eye can use from the road; one rule for what lies on a slope, read by ground, grass and shrubs alike. Lesson: the round mounds
  were the far land drawn on underneath, and the "smears" were in the photo texture itself, so look for the cause before you add detail. Cost: about 0.5 M triangles a view (1.5 on the climb, which is forest now),
  paid by ending the corner shade's view where its shade ends (`ssao.js`); memory 116 MB down. Not driven by Susheel yet.
- **Dec 22, the camera views** (`cameras.js`, `CAMERA_NOTES.md`). Reuse: a view is a line of numbers, and a new car gets all six from its size; ask
  `cams.inside`, never which view it is. Lesson: the checks that only know walls can't see a signboard, so a small cube of pictures
  round the lens (near 2 cm, far 36 cm), all along the lap, finds whatever is really drawn there. A wide lens costs triangles in the jungle (13.9 million at 62
  degrees, 12.0 at 56). Cost: no texture, no shader. Not driven by Susheel yet.
- **Dec 23, the reflection that moves** (`carworld.js`). Susheel saw the paint's reflection run at a low frame rate, and it did: one of its six sides was
  drawn a frame. Now the street is photographed once for each 32 m, and a small shader looks into those photos from where the car is, every frame. Reuse: it
  only needs the lap's centre line, so every world and car has it; `reflections.truth()` draws the real surroundings to hold it against. Lesson: what moves
  must be new in every frame, even if it is less exact; look at frames one after another, since a still picture hid this. Cost, driving at 200 km/h
  (`tools/measure/reflect_cost.mjs`): 0.14 M triangles and 20 draws a frame where it was 0.9 M and 120; one shader more. The flat trees' places go to the graphics card in every frame (`handOver`), or a photo in the jungle
  brings 6 MB at once (`stalls.mjs` found it).
- **Dec 22, the new Sabre** (`tools/car_sabre2`, `carlive.js`, `carview.js`). Reuse: the whole car as one formula, cut into panels (its README has the
  steps for the next car); `reflections.behind()` for any small extra view. Lesson: a perfect skin beats detail, because the eye reads the
  reflections; and look at it in the game early, since the studio drew both sides of each triangle and hid parts that were inside out.
  Cost: 335,000 triangles (208,000 before), 109 pieces, about 17 of them never drawn from outside, about 10 MB of textures. From the seat,
  two frames in three draw a mirror and the third may photograph a piece of street for the car's reflection, never both.
  Second round, same day: measured against the real outline through the photos' own cameras (its README, "How close it is"), and every switch works. Reuse:
  `carlamps.js` lights the whole world from a car's lamps with no shader, no picture and no draw; `press()` in `carlive.js` is one function for each switch.
  Lesson: a hollow car needs all of its cabin in the sun's shadow map and both sides of its panels, or light falls through it onto the road.
  Not driven by Susheel yet.
- **Dec 22, the city's windows and shops** (`windows.js`, `housemat.js` OPENINGS). Reuse: any flat pane can show a room, a stall or a shed: model it in
  `tools/houses/make_rooms.py`, it is photographed with its depth and moves as you pass, for no draw and no triangle. Lesson: a hot-swapped shader
  can be the old one (three.js keys its cache on the source text), so change a colour first to see that it took; keep every `dFdx` outside branches.
  Cost: textures and shaders as before (two layers of one flat colour each made room), 0.3 M triangles, 1.5 MB of download. Then the 41 houses outside the city (`villagewindows.js`), in the same material: at most 7 draws a frame, after a first try
  cost 21: the full windows only within 120 m, all others as flat panes in one mesh whose triangle list is rewritten when a block comes near, one more
  for the reflections, none in the corner shading. Do the same for anything small that stands all over the map. Not driven by Susheel yet.
- **Dec 22, the river's flow** (`watermat.js`, `riverfoam.js`, `tools/water`). Reuse: `riverfoam.js` for anything that is carried along and fades (dust,
  leaves on water, mud); a simulation run once here and baked costs a laptop nothing. Lesson: Susheel's "not beautiful" was a wrong way of
  drawing, not a wrong number, so tuning would never have fixed it. Look at frames in a row: stripes that hide in a still show in motion.
  Cost: 41,000 triangles a view, 17 MB of textures, one shader; paid with two wall textures nobody painted with (25 MB) and one falls shader.
- **Dec 22, the sound** (`sound/`). Reuse: a new sound gets a number in `hear()` or an event, and a line in `MIX`; `tools/sound/render_drive.mjs`
  writes any drive as a sound file and a spectrum picture of it shows a wrong tone at once. Lesson: Node passed while a real browser stayed silent (the
  audio thread has no `structuredClone`), so run browser code in a browser: `@sparticuz/chromium` from npm runs headless here, sound included.
  Cost: 0 MB, nothing on the graphics card, about 5 to 21% of one processor core on the audio thread here. Susheel heard it on Dec 23: too loud everywhere, see above.
- **Dec 22, everything the map has, heard** (`sound/around.js`, `life.js`, `controls.js`). Reuse: a sound hangs on the map's own plan (`fill.js` pieces,
  houses, the baked river), so it moves with the thing; `tools/sound/world.mjs` lets you hear each place without the engine. Lesson: drive the whole lap in
  numbers, metre by metre, and look for steps: that found a river roaring 45 m above the water. Cost: no draw, no file to download. Susheel heard it on Dec 23: too loud everywhere, see above.
- **Dec 22, the living world** (leaves, birds, trails, market, sky). Reuse: things in the air as one box moved by the shader alone
  (`airGLSL`), `Builder.hang()` for cloth, `sim.events` and `sim.wings` for sound, `drive.mjs` for motion. Lesson: first find out why what
  is there isn't seen; most of this ask was already in the game. Cost: no new shader or picture file, draws within 3 of before and up to
  0.06 M triangles, half of it paid for by not drawing the city's flags from the whole map. Not driven by Susheel yet.
- **Dec 22, the eight fixes** (`88cbebc`). Reuse: `test/loading.mjs`, and shaders built ahead for a look that only shows later (the ghost after R).
  Lesson: passing tests don't show what a player sees; play the awkward moments. Cost: 14 shaders, built while
  loading. Not driven by Susheel yet.
- **Dec 23, the freezes** (`warmup.js`, `recorder.js`, `vegstream.js`, `tools/measure/stalls.mjs`). Before, a lap built 7 to 9 shaders and 38 MB of pictures
  in the middle of the drive, laid out 70,000 trees again in one frame 260 times, and held every packed texture twice. Now it builds none, the trees
  change over 12 frames, and the page's copies are let go (1,023 -> 417 MB on High). Reuse: the recorder names the cause of any freeze on the player's own
  machine (Settings, Copy the drive report). Lesson: when he names a place, drive there from the start line in order; the first time is what freezes.
- **Dec 22, optimization** (`1a62d1d` to `b15b69a`). Reuse: everything in the "Speed" row. Lesson: count before changing anything, since most of the
  waste was drawing what nobody sees. A sixth of the leaf cards far off looked spiky, and tree shadows to 150 m turned the hills dark: both taken back.
- **Dec 22, sky and Himalaya** (`4fd469d` to `e8d272e`). Reuse: haze and sky from the same air; clouds drawn into the sky, never over the world.
  Lesson: true to the map can still look small, so the view moved closer until it felt right.
