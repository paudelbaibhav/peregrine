# Peregrine

A browser driving game: the Sabre WRS on a 4.45 km loop near Bhaktapur on a late-November afternoon. It runs from a brick-paved
city through a jungle, across a river and over a mountain road, with the real Himalaya in the distance.

**New here? Read [docs/START_HERE.md](docs/START_HERE.md) first: it needs nothing but this repository.**

**Working on it? Start with [docs/UPGRADE_MAP.md](docs/UPGRADE_MAP.md)**: the one path from an idea to finished for anything new, the bar it
must meet, what to reuse and the mistakes already paid for. Then `docs/HANDOVER.md`. What exists: `docs/OUTLINE.md`. What's
left: `docs/ROADMAP.md`. A whole new track: `docs/TRACK_GUIDE.md`.

**How it is made.** Three.js and WebGL 2 with no build step, and our own physics at 240 steps a second. The world was built in layers, each with
its notes file in this folder: the road and its physics, the sun and sky, the land, trees and grass, the houses, the river, the far mountains, then
light, camera effects, tyre and weather effects, and speed.

**Addresses for looking at one part:** `?view=06_the_drop` (fixed spots, `views.js`), `?hour=16` (another time of day), `?q=low|medium|high|ultra`,
`?light=base`, `?post=off`, `?fx=off`, `?trees=off`, `?grass=off`, `?rocks=off`, `?terrain=grey`, `?pgdebug=1`.

## Play it on your laptop

The page loads a 3D model file, which browsers only allow from a web server (not by double-clicking
`index.html`). From this folder:

    python serve.py

then open http://localhost:8123 in Chrome or Edge. No install or internet needed: Three.js is in `vendor/`.
Another port: `python serve.py 8200`. Any other small server works too (`python -m http.server 8123`); this one keeps its connections open, so none of the 150 small files is dropped on the way. If one is, the page loads again by itself, three times at most.

## Keys and controller

The game opens in the yard of your house on the hills, in the car: out through the gate and down the drive to the road, or into the garage to change cars (stop inside). Esc, Back to base brings you back here from anywhere. **M** opens the big **map**: the whole world from above, where you are, and the **time laps** on it (the whole lap, City, River and Mountain, each with its best time, its ghost and a bronze, silver and gold time). Pick one and press Enter: the car goes to its start line, 3, 2, 1. After the finish you drive on freely.
**Esc** stops the game: drive on, the map, back on the road, the replay, **change car** (and its setup), a **photo stop** (look round the car, Enter saves the picture), settings, all keys; in a time lap also start again and stop it. Esc always goes one step back. Everything you change is remembered.

| | Keys | Controller (Xbox names) |
|---|---|---|
| Go, stop, reverse from a stop | W, S or the arrows | right and left trigger |
| Steer | A, D or the arrows | left stick |
| Handbrake | Space | A |
| Gear up, down; clutch | Q, E; Shift | B, X; left bumper |
| Back on the road | R | Y |
| Next camera view | V | right bumper |
| Look left, right; behind | hold Z, X; both | right stick |
| Look round the car, closer, further | drag the mouse, wheel | |
| The map, and the time laps on it | M | view button |
| Start a time lap again | Esc, then Start again | menu button, then the row |
| Pause, settings, change car | Esc | menu button |
| In a menu: choose, go back | Enter, Esc | A, B |
| Signals, hazards | , . / | left, right on the cross; in Settings |
| Lights; high beam; horn | I; Y; J | up on the cross; right stick; left stick (pressed) |
| Wipers | in Settings, The car | down on the cross |
| Pause and settings | Esc | menu button |

Only what is needed while driving has a key; any other key does nothing. Every setting is in **Esc, Settings**, in six sections: **Driving** (gears, stability
control, controller shaking), **Camera and screen** (camera, lens, mini map, full screen), **Picture** (colours, motion blur, smoothing, light shafts, quality),
**Sound** (on or off, volume), **The car** (wipers, washer, fog lamps, cabin light, windows) and **Checks** (frame rate, test lap, drive report). A controller works as
soon as one of its buttons is pressed; browsers start the sound only after a key or a click.

**Benchmark lap (`bench.js`):** Esc, Settings, Checks, Test lap (Esc stops it), or open `http://localhost:8000/?bench=1`. The car drives itself once round (3 minutes),
and the page saves `peregrine-benchmark-<date>.json` in the Downloads folder: frames a second, the processor's and the graphics
card's time for each part of the frame, place by place, and every freeze with its cause. Run it before and after a change.

**Freezes and crashes (`recorder.js`):** the game writes down every freeze of a drive, where it was and what caused it: Esc, Settings, *Copy the drive
report*. If the graphics card gives up or the game stops by itself, it says so and shows the same report, also at the next start.

## The physics bundle

`PHYSICS_CHECKLIST.md` lists every physics and control case we test. **Rule: every new physics feature or bug fix
adds its case there and a test in `test/`.** Run everything with `node test/all.mjs` (or `node test/all.mjs cars/other.js`
for another car). GitHub runs it on every push.

## Files

The main ones. Which file to reuse for what: section 3 of `docs/UPGRADE_MAP.md`.

| File | What it is |
|---|---|
| `terrain.js` | Loads the baked land (terrain/) and draws it: blends the five grounds, no visible texture repeat. |
| `blender/peregrine_terrain/` | The Blender terrain add-on (zones, A.N.T. land, road carving, grounds, bake). |
| `physics.js` | The car's physics. No graphics, so it also runs in Node. Read with `PHYSICS_NOTES.md`. |
| `race.js` | Race's driving: like a driving game, one set of rules for every car, worked out from its own file. [RACE_NOTES.md](RACE_NOTES.md) |
| `cars/sabre_wrs.js` | The game's car: the Sabre WRS's numbers, each with its source. |
| `cars/mx5_nd2.js` | The first car's numbers (Mazda MX-5 ND2). Kept in the physics tests, not loaded in the game. |
| `main.js` | Puts everything together: the scene, the camera, the loop. |
| `ui/` | What is round the picture: `controls.js` (keys, controller, shaking), `menu.js` (the pause menu and every page), `bigmap.js` (the big map), `hello.js` (the name over the road when it opens), `art.js` (the cars' outlines), `garage.js`, `guest.js`, `room.js` and `showroom.js` (the garage: its page, which car is looked at, its measures and light, how it is drawn), `paintshop.js` (the page where a car is painted; the colours: `paint.js`), `keys.js` (the list of keys: a new key goes there too, a setting gets a menu row and no key), `settings.js` (what is remembered), `dash.js` (the meter), `racehud.js` (the timed lap), `loading.js`, `ui.css`. |
| `track.js` | The track: its shape, heights, banking, surfaces, walls, and what the ground does to the car (shared by the page and the tests). |
| `trackmesh.js` | The track's plain grey shapes, as arrays: the base the later layers replaced or stand on. |
| `sun.js` | Where the sun is for a real place, date and time (checked by `test/sun.mjs`). |
| `light.js`, `sky.js`, `clouds.js` | Sunlight, sky, haze and clouds. The numbers are in `LOOK`, `AIR` and `CLOUDS`. |
| `post.js` | The camera's side: smoothing, bloom, glare, motion blur, colour. Its numbers are in `POST`. |
| `worldmap.js`, `worldlight.js`, `ssao.js`, `reflect.js`, `carworld.js` | Polish lighting: the world height map, then shadows, bounce light, AO and reflections (`LIGHTING_NOTES.md`). |
| `cameras.js` | The camera's six views on V, looking about, and keeping out of things (`CAMERA_NOTES.md`). |
| `views.js` | Fixed spots along the loop for snapshots (`index.html?view=06_the_drop`). |
| `tools/shoot.mjs`, `tools/light_eye.py` | Real-browser snapshots on a machine with no graphics card, and the light eye that scores them. |
| `index.html` | The page. |
| `car_v3.glb` | The first car's model, from open-blend-eye. Not loaded in the game. |
| `sabre_wrs_v2.glb` | The game's car, the Sabre WRS, with its cabin (`tools/car_sabre2/`). |
| `carlive.js`, `carview.js` | What is alive in the car: steering wheel, lever, pedals, meters, screens, lamps, mirrors, wipers and every switch. |
| `carlamps.js` | The car's lamps on the world: headlights, brake, reverse and turn signals light the road and the walls. |
| `driver.js`, `driverseat.js`, `driver/` | The person at the wheel: steers, changes gear, pulls the handbrake ([driver/README.md](driver/README.md)). `?driver=off`: an empty seat. |
| `sabre_wrs_v1.glb` | The Sabre as it was until Dec 22 (`tools/car_sabre/`); not loaded any more. |
| `test/all.mjs` | Runs every test below against one car file. |
| `test/edge.mjs`, `test/physics_edge.mjs`, `test/lap.mjs`, `test/track.mjs` | Rough driving and controls; physics moves and simulation health; a robot driver lapping the track; the track and its ground (surfaces, hills, walls). |
| `tools/snapshot.mjs` | `node tools/snapshot.mjs out/`: pictures of the grey shapes without a browser (a small software renderer drawing the same geometry; no shadows). |
| `test/check.mjs` | `node test/check.mjs`: drives the car without a browser and checks it against the real car. |
| `tools/` | Blender builders, texture packers, the eyes that score pictures, and `tools/headless/`, which draws the real game without a graphics card. |
