# Start here

For anyone, a person or a new build agent, who has never seen this game and has no chat, notes or memory of it. Everything you need is in this repository.
Written December 23, 2026, and brought up to date the same day as the final page for **version 1, locked on December 23** (section 7). **Not tried yet:** nobody has built a world from this page alone. Where you have to guess, write the answer in here.

## 1. The first message to paste into a new chat

> You take over my browser driving game Peregrine. Repository: https://github.com/paudelbaibhav/peregrine (I'll give you access). Read `docs/START_HERE.md` on the
> branch `claude/project-thread-mqncxt` from top to bottom, then `docs/UPGRADE_MAP.md`, before you do anything. The version I play is on `claude/project-thread-mqncxt` too.
> First do section 7, "What is open". Tell me what you find in a few plain sentences, and what I have to do myself, if anything. After that I give you short wishes, and you
> build each one complete, as section 4 says. I drive it and tell you the bugs.

Once Susheel has locked the newest version (section 2), its branch belongs in this message in place of both.

The repository is public, so anyone can read it; to push, the new account needs its own write access on GitHub.

## 2. What it is, and which branch is which

A car, the **Sabre WRS**, on a 4,450 m loop near Bhaktapur in Nepal, late November, 2:15 in the afternoon: brick city, gate and market, jungle, a river to drive through, a climb, a summit with the
Himalaya, a descent. Three.js and WebGL 2 in the browser, plain ES modules, **no build step, no install to play**; own physics at 240 steps a second; all sound made in code but the crash, which is recorded (CC0, `sound/files/crash/SOURCES.md`).

| Branch | What it holds |
|---|---|
| `claude/project-thread-mqncxt` | **Version 1, locked Dec 23: the final playable version** and this page. Everything below, crash damage, the new crash sound and the driver's hands. Susheel plays this one. Work is joined here. Never force-push it |
| `claude/low-end-7al8kl` | From version 1 (`2121b6f`), Dec 23: a fifth picture quality for weak laptops, and the game chooses the quality by itself ([LOW_END](LOW_END.md)). Joined into `claude/simulation-mode-1ib82v` |
| `claude/ghost-and-runs-3z7r3s` | **The newest, to build on (Dec 23): Simulation with everything.** Version 1, the light level, only driving keys, the start screens and the garage, the ghost, Start again, City, River and Mountain with medals, the co-driver and the replay (section 7). **A candidate:** Susheel drives it first and says whether it is locked |
| `claude/game-mode-kwcfje` | The row above and **Race**: Career, Free play, driven like a driving game ([RACE_NOTES](../RACE_NOTES.md)). Simulation in it is the same to the last bit. Susheel drives it to judge how the car handles |
| `claude/open-world-lo0t1q` | **The first open world (Dec 24)**, on top of the row above (`4bd01ac`): it opens on the road, no start screens, no choice between Simulation and Race; the big map (M) with the time laps on it ([MAP_NOTES](../MAP_NOTES.md)). Joined into the row below |
| `claude/world-engine-zbo8w8` | **The engine (Dec 24)**, on top of the row below (`27e85c6`): the same game, loaded in pieces and drawn with less ([ENGINE](ENGINE.md)): joined into the row below. After a change to a world: `node tools/bake/bake.mjs` |
| `claude/garage-preview-and-base-72cy5d` | **The garage shows every car before you pick it, and Back to base (Dec 24)**, on top of the row above (`305616a`). Joined into the row below |
| `claude/first-house-m9didh` | **The first house (Dec 24)**, on top of the row above (`d761c5e`): on the summit, with a drive, a yard and a garage; the game opens there (section 7). Joined into the row below |
| `claude/car-paint-45c7lo` | **Paint for every car, in the garage (Dec 24)**, on top of the row above (`c987e45`; section 7). Joined into the row below |
| `claude/first-missions-7nncpn` | **The first missions and money (Dec 24)**, on top of the row above (`3634ef5`): gold boxes on the road, a timed lap, a passenger and parking in classes A, B and C ([MISSIONS_NOTES](../MISSIONS_NOTES.md)). Joined into the row below |
| `claude/buy-cars-ubhkdv` | **Buying cars with mission money (Dec 24)**, on top of the row above (`1ac8748`): three cars are yours, eighteen are for sale in the garage, classes B and C open with a car of that class ([MISSIONS_NOTES](../MISSIONS_NOTES.md), "Buying cars"). Joined into the row below |
| `claude/ten-tracks-mxyrhc` | **One big world (Dec 25)**, on top of the row above (`adfacce`): the land two and a half times as wide, a four-lane highway round it with a tunnel and two bridges, joined to the first lap ([WORLD_ROADS_NOTES](../WORLD_ROADS_NOTES.md)). All ten new tracks stand (Map, Tracks: Nagbeli, Chiya Bari, Surung, Karnali Pul, Jungle Safari, Baluwa Kholsa, Jharana, Jhulunge Pul, Galli, Naya Sahar). Joined into the row below |
| `claude/sudurpashchim-road-1-anaplo` | **The real country, first piece (Dec 29)**, on top of the row below: the real road from the middle of Dhangadhi to the ring at Attariya, 15.4 km at its real length, with its houses, people, traffic, weather and the real clock, beside the first world ([PROVINCE](PROVINCE.md), [CLIMATE](CLIMATE.md)). Garage, World, or `http://localhost:8123/?world=sudurpashchim`. Films and story stay in the first world |
| `claude/new-story-mode-scb5ic` | **The newest, to build on: the new story (Dec 27)**, on top of the row below (`e5fb5da`): five parts, 35 drives of its own, films, calls, scenes and race days, in the place of the grandfather's book ([STORY_NOTES](../STORY_NOTES.md)). Settings, Gameplay, Story: Off opens every job. **A change to `tools/story/voice/ask.json` starts a job at GitHub that speaks the lines and commits them here** |
| `claude/story-mode-4cmmbt` | **The first story, and racing friends, in one (Dec 27)**, on top of `claude/multiplayer-lsr9ld` (`b259dd7`) and `claude/racing-friends-38083`: five chapters, 24 jobs, 7 drives of its own, 14 pages of a grandfather's book, a passenger beside you, presents in the yard (its story is replaced in the row above). A name and a logo for every mission came here first (Dec 26, [MISSIONS_NOTES](../MISSIONS_NOTES.md)). Joined into the row above |
| `claude/racing-friends-38083` | **Racing friends (Dec 27)**, on top of the row below (`b259dd7`): in a room, one of the 14 tracks, the same start for all, live places and the result ([FRIENDS_NOTES](../FRIENDS_NOTES.md), "A race"). Alone the game is the same |
| `claude/multiplayer-lsr9ld` | **Driving together (Dec 26)**, on top of the two rows below (`82d05b1`, `c776540`): up to eight players in the open world, joined by a link, with real crashes between them ([FRIENDS_NOTES](../FRIENDS_NOTES.md)). Alone the game is the same. Runs on your own computer with `python serve.py`; the rooms are not online. After a change to a car's model: `bash tools/friends/all.sh`. Joined into the row above |
| `claude/online-hosting-0g3l9t` | **The game online (Dec 26)**, on top of `52712d3`: the same game with the packing for a web host ([HOSTING](HOSTING.md)). **A push to this branch changes what people play online** |
| `claude/fast-loading-map-names-y2uxe1` | **A fast start, and map names like a street map (Dec 26)**, on top of the row below (`e73ac33`): the first start, every later one, another car and another picture quality take half the time or less, the picture and the driving are the same to the last bit ([ENGINE](ENGINE.md), "The fast start"; [MAP_NOTES](../MAP_NOTES.md), "The names"). After a change to a paint, a light or a material: `node tools/bake/shaders.mjs lite low full` |
| `claude/project-thread-zto2f3` | **Missions on every road (Dec 25)**, on top of the row above (`ef6754b`) and of the real trees, clouds and grass (`claude/project-thread-rchbad`): 21 new places on the new roads, 54 missions in all (12 in class A, 18 in B, 24 in C), among them rounds with several stops, the way to every box, a bonus the first time, and light traffic of our own cars in them ([TRAFFIC_NOTES](../TRAFFIC_NOTES.md), [MISSIONS_NOTES](../MISSIONS_NOTES.md)). Holds the newest trees too (the row below). **The newest of all: build on this one, or join it** |
| `claude/project-thread-rchbad` | **Trees, second pass (Dec 25)**, on top of the row above (`d15b20a`): pines with needles and a pine's shape again, full crowns at middle distance on every tree, no black bushes under the sal trees ([VEGETATION_NOTES](../VEGETATION_NOTES.md)). Joined into the row above |
| `claude/eleven-cars-4xxg2m` | **Twenty new cars** ([CARS.md](CARS.md)), on top of the open world and easy driving: joined into the row above. All of them are finished and picked at Esc, Change car, beside the Sabre; only the chosen one is loaded. What every car must pass: [CAR_CHECKLIST.md](CAR_CHECKLIST.md), by machine `node test/cars.mjs` |
| `claude/simulation-mode-1ib82v` | After version 1: the light level, only driving keys, the start screens and the garage. Joined into the row above |
| `claude/codriver-and-replay-uavxdv` | From that: the co-driver's voice and the replay. Joined into the first of these |
| `claude/crash-damage`, `claude/crash-sound-aq4e7i`, `claude/driver-hands-pw0oo8` | The three parts joined into it. History: don't build on them |
| `claude/clean-keys-ztuexy` | After version 1: only driving keys on the keyboard, every setting in the menu (section 7). Joined into `claude/simulation-mode-1ib82v` |
| `claude/project-thread-zerpox` | The game before crash damage, with an older copy of this page. History |
| `main` | Old. Don't build on it |

Finished: the world, the car inside and out, driver, sound, trees, houses, water, sky, six cameras, menu, garage, timed lap, three setups. A second car (MX-5) exists as physics only, to test with.

**Play it** (Windows, PowerShell, in the game's folder; Chrome, Edge or Brave):
```
git fetch origin
git switch claude/project-thread-mqncxt
git pull
python -m http.server 8000
```
That is version 1. For the newest, Simulation with everything, write `git switch claude/ghost-and-runs-3z7r3s` in the second line.
Open http://localhost:8000 and press Ctrl+F5 once. From `claude/game-mode-kwcfje` on, `python serve.py` (port 8123) is the better server ([README](../README.md)); on Susheel's computer other programs sit on 8000 and 8080. Any key drives in version 1; in `claude/open-world-lo0t1q` just drive, M is the map; in those between, Enter four times. Esc is the menu: every key, every setting, and under Settings, Checks a test lap that measures the game and gives a text to paste.

## 3. An empty machine

The whole repository is 2.6 GB because of raw 4K pictures. The game itself is about 370 MB:
```
git clone --filter=blob:none --no-checkout https://github.com/paudelbaibhav/peregrine && cd peregrine
git sparse-checkout set --no-cone '/*' '!/4k/' '!/mauntaains/' '!/kaggle/'
git switch claude/project-thread-mqncxt
```
- **Tests and measuring:** Node 22 and Python 3 with Pillow. Nothing else. 16 GB of memory; run one heavy tool at a time.
- **Real pictures without a graphics card:** `mkdir ../glenv && cd ../glenv && npm i gl@9.0.0-rc.10 @napi-rs/canvas`, and `xvfb`. Then `GLENV=<that folder>` as in `docs/recipe/PASSES.md`. About 5 seconds a frame.
- **The real game in a real browser, without a graphics card** (first done Dec 24; menus and all, 1 to 3 seconds a frame): `mkdir ../web && cd ../web && npm i @sparticuz/chromium puppeteer-core`, `python serve.py`, then `WEB=<that folder> node tools/ui/shots.mjs lite out sabre 1280 720 own,talwar`.
- **Making new land, trees, houses, a driver:** `python3 -m pip install bpy==5.3.1 numpy scipy pillow meshoptimizer opencv-python-headless tifffile imagecodecs`. Ask Susheel before installing anything on their own computer.
- **Pictures and height files from Poly Haven, Copernicus and the like** may refuse a cloud machine. Then give Susheel one short list with exact names to download; the raw sets already there are in `4k/` (`git sparse-checkout add 4k`).

## 4. From a short wish to a finished thing

Susheel says what it is and how it should look, often in one line. The rest is yours: sound, light, small life, effects, speed and testing come **in the first delivery**, never as "later".
"I ask you a request. It's on 0%, and then when I got to play the game, it's 100%."

1. **Read the wish.** Take the last word where it changes halfway. A local word (like "khalto", a deep ditch) is worth looking up.
2. **Ask at most one round**, only what changes the result and isn't said. Otherwise take the default in brackets and say so.
   - *World:* which real place, season and hour (a real place of the same kind; a clear afternoon)? What does the lap pass through, in order (three kinds of land, one long view)? One showpiece (water, a view or a street)?
   - *Route:* where does it start, what does it pass, longer or tighter than the first (4 to 5 km, 15 to 20 turns)?
   - *Car:* which real car is it like, and what is it called in the game? **Never a real maker's name, badge or logo.** Which colour, which character (grip or slide)?
3. **Research and one page of plan** before any code: every stretch with what stops the car, the middle ground and the showpiece; five details that make each thing read as real, five that would give it away.
4. **Build in the order of `docs/recipe/PASSES.md`**: each pass there has its goal, what worked, the commands, its tests, and what comes by itself. World and route: passes 2 to 12, then 17 to 21. Car: 13 to 18, then 20 and 21.
5. **Look while you build**, from the driving camera and moving. Not one long check at the end, and never a push nobody has looked at.
6. **Section 6, every line.** Then hand over: what is new, the commands to copy, what to look at, what you could not test.

Short guides for the files themselves: [NEW_WORLD](NEW_WORLD.md), [NEW_CAR](NEW_CAR.md), [NEW_SETUP](NEW_SETUP.md). The bar, the budgets and what to reuse: [UPGRADE_MAP](UPGRADE_MAP.md). A track stage by stage: [TRACK_GUIDE](TRACK_GUIDE.md).

| | Comes by itself | You give it in a file | You make it new |
|---|---|---|---|
| **World** | physics, road paint, edges by the shape of the land, grass, seven trees, farms, wind, birds, leaves, sky, clouds, sun, haze, world sound, effects, menu, laps, cameras | `worlds/<name>/world.js`: place, hour, layout, heights, sections, set pieces, river, jungle, garage spot | the land, the river's current, far mountains; other buildings, plants, birds or shop signs than Nepal's need new models and code (PASSES 22) |
| **Route** | the same, and place, hour and pictures | a road in the same land: a line in `tools/world/plan.py` ([WORLD_ROADS_NOTES](../WORLD_ROADS_NOTES.md)); then a track over it: a line in the world's `routes`. Or a second world folder | its own land; its city comes out different |
| **Car** | gears, grip, crashes, sound of a plain four-cylinder, dirt, wet, six views, garage figures | `cars/<name>.js` with a source for every number, a line in `cars/index.js` | body and cabin (about a day), a driver for its cabin, its damage list and inner parts (`cars/<name>_damage.js`, `DAMAGE_NOTES.md`) |

**Three traps.** Baking land for a new world with `tools/build_terrain.py` as it stands overwrites the first world's land (way round: PASSES 3). The big test suite only looks at the first world; a new one has `tools/worlds/check_world.mjs` and your eyes.
The lever, dials, mirrors, lamps and the words on the centre screen are still the Sabre's own numbers in `carlive.js` and `carview.js`: move them into the car's file with the second car.

## 5. Susheel's taste

Use they. Every ask and what became of it: [recipe/REQUESTS](recipe/REQUESTS.md). The short of it:

- **The yardstick is the brick city**: dense, worn, no two alike. Loved too: the waterfall, the river's current, small houses along the mountain road, the big near peaks, the soft film colours, the long lens. Don't restyle what is finished.
- **Something real stands wherever the car is stopped.** Invisible walls were the most repeated fault; a far slope counts as one.
- **Nothing straight, square, pointed or repeated** that nature or old hands would not make. Small filler walls need the same age and thickness as the houses.
- **Natural, never a loop**: random waits, one wind. But it must be *seen* from the driving camera: leaves and birds were once in the game and nobody noticed them.
- **The car leads the sound.** The world is quiet, rare and local.
- **Water:** splashes yes; pulling, slipping or black, straight-edged sheets no.
- **Turned down, don't bring back:** racing banners as edges, rolling boulders and rock slides, the drowned bridge, stones in front of the jungle, dark slopes, loud wind and leaves everywhere, starting a lap with Enter, a lap result that stays, a paint reflection that moves in steps, made-up physics or hidden drift help.
- **Planned, on hold until Susheel asks for it:** a Game mode beside the real driving, picked on the start screen: much more grip, it slows into corners and straightens itself, an easy handbrake drift, shorter stops, a bounce off crashes. Real mode would stay exactly as locked. Planned on Dec 23, then "don't build it right now"; not in version 1.
- **Later, not asked for yet:** repair, several players, buying cars, people, traffic, night, rain. Which second car or world: not picked.
- **How they work:** short messages, voice walks along the lap, photos of the screen. Plain words back, no file names, one question at most. Complete commands to copy. They want to drive, not to check.

## 6. Checks before a build is handed over

All of `UPGRADE_MAP.md` section 2, and these, each from a fault Susheel met while driving with every test green:

| Fault | The check |
|---|---|
| The game froze at the city gate | `node --expose-gc tools/measure/firstlap.mjs low` and `high`: two laps in order, nothing built, at most 8 MB sent in a frame |
| It stopped at the water and the first climb | the same, and no memory gained on lap two; `node --expose-gc tools/measure/stalls.mjs low` for the cause. The game now writes down a freeze or a lost graphics card itself (`recorder.js`) |
| The bumper camera sat inside the new nose | `node test/carviews.mjs`, and a picture of all six views, after **any** change to a body |
| Four wipers instead of two | a picture from the seat and from the front, wipers at rest and moving |
| World sounds drowned the car | `node test/soundmix.mjs` and `node tools/sound/layers.mjs`: the engine 12 dB over the rest while pulling. Judge the whole mix, not each sound |
| A crash rubbed but didn't bang | `node tools/sound/crash.mjs`: one clear bang, louder with the hit |
| A crash sounded like a drum machine, then not like a game's (Dec 23) | `node test/soundmix.mjs` (530 to 538), then `node --expose-gc tools/sound/game_crash.mjs out` and listen through laptop speakers. Only ears decide |
| Arms stretched and wrists folded at full lock (Dec 23) | `node test/driver.mjs`, and a picture from the seat at full lock both ways and held there |
| Thin walls that looked new | `node test/citywalls.mjs`, and look at every small filler piece beside the houses |
| The paint's reflection moved in steps | `node test/carworld.mjs`: it moves in every frame |
| It crawled on other laptops and took one down (Dec 23) | `node tools/measure/start.mjs` (nine kinds of laptop), `measure.mjs lite lap` against the budget in [LOW_END](LOW_END.md), `solid.mjs lite`, `shaders.mjs lite` and `low` |
| "It look like multiple maps separated on different places" (Dec 25) | `node test/net.mjs`: a car goes from the lap to the highway, round it and back in one drive; and look at the big map (M) |
| Mountains hung in the air over a strip of sky (Dec 25, seen before Susheel did) | after the land's edge moves: `tools/far/bake_hills.py`, then a look north along the highway with a long lens |
| See-through hills on Windows | at most 16 pictures in one material on every level: `play.mjs` checks it |
| Stopped by nothing | `node test/edges.mjs`, and drive along both sides from the seat |

## 7. What is open

**One big world, on `claude/ten-tracks-mxyrhc` (Dec 25), all five steps, waiting to be driven by the player.** The wide land, the highway round it, the tunnel, two bridges, five roads from the lap out to it, on the small map and the big map, in the sound and the replay. Then the western hills: twelve hairpins, 92 hectares of tea, a big flag, brick gates, and three tracks over those roads with a clock, a ghost and medals. Then the river and the south: the tall Karnali bridge, a steel and a concrete one, a sal jungle with earth and sand roads, high grass, a watch tower and a village, and two more tracks (Karnali Pul, Jungle Safari). Then the dry north and the gorge: a cliff with old caves, a hanging bridge, a road behind a hundred metres of falling water, a village of mud houses, and three more tracks (Baluwa Kholsa, Jharana, Jhulunge Pul). Last the two cities: nine brick alleys through the old one (Galli), and a new one of 1,491 buildings with footpaths and a flyover (Naya Sahar).
How it is made, what each thing was built from and what is not there yet: [WORLD_ROADS_NOTES](../WORLD_ROADS_NOTES.md). The first lap drives the same to the last bit with the roads there and without (5,461 places compared).
Checked on the finished step: `test/all.mjs` Sabre, all passing; `play.mjs`, `missions.mjs`, `shop.mjs`, `solid.mjs` on Lite, nine starts as other laptops, two laps on Low without a freeze, every new road at 220 km/h on Lite (`PARTS=world stalls.mjs lite`), every shader through the Khronos compiler. **Looked at** in a real browser on Lite.
**Only a drive can show:** frames a second on the new roads, how the highway feels at full speed, whether the tunnel's echo is right for ears.

**Version 1 is locked (December 23).** It is the branch `claude/project-thread-mqncxt` as pushed that day, its last commit named "Version 1 locked": the game of `60c184d`, crash damage (`f404f8f`),
the recorded crash sound (`184f705`) and the driver's hands at full lock (`8e5e3d1`), joined with no clashes. Susheel drove the whole map that day and closed the version from their side.
A change to what plays now starts a new version on a branch of its own.

**After version 1, on `claude/clean-keys-ztuexy` (from `2121b6f`):** "there are multiple keys on the keyboard that are randomly clicked if it's a setting part add it of there dedicated section on settings and remove
the key binding" (Dec 23). Twenty keys are gone (O B K H G C N F U - = 0 L M T P ; 1 2 3); each has a row in Esc, Settings. Left: driving, looking, signals, horn, lights, Esc. `ui/keys.js` is the list and
`test/controls.mjs` holds the game to it. Physics, picture and sound are untouched: `fingerprint.mjs high` draws and drives the same as `2121b6f`, call for call. The menu's row labels are at last the 18 px they were meant to be (a fault in `ui.css` left them at 13). `nextQuality` in `quality.js` (and the O key in its first lines) is no longer used.

**Checked on the joined game, December 23**, one after the other on the cloud machine, every one passed:
- `node test/all.mjs cars/sabre_wrs.js` 659 of 659, `cars/mx5_nd2.js` 654 of 654.
- `play.mjs` 26 of 26 on Low, Medium, High and Ultra; 15 pictures at most in one material.
- `firstlap.mjs` Low and High: two laps, no shader built, at most 6.5 MB in a frame, nothing gained on lap two. `stalls.mjs` Low and High: nothing built after loading, one frame over 4 MB after a jump.
- `crash.mjs` Low, Medium, Ultra: the worst frame in a hit 12.4 ms (limit 13), R makes the car whole, no memory kept.
- `measure.mjs high lap` (chase view, every 80 m): at most 1,167 draws (metre 2,240) and 8.7 M triangles (metre 1,040, jungle); 1,180 MB of textures, 333.5 MB to download, 100 shaders.
- `tools/sound/layers.mjs`: the engine 15 dB or more over tyres, air and world while pulling. `tools/sound/crash.mjs`: one bang, louder with the hit.
- After the recorded crash was joined: `test/soundmix.mjs` 14, `test/sound.mjs` 33, `test/damage.mjs` 27, `crash.mjs` Ultra (worst frame 6.4 ms), `play.mjs` High 26 of 26, and both cars' whole suites again: Sabre 662 of 662, MX-5 657 of 657. The recordings add 5 MB to the download.

**Only a drive on Susheel's laptop can show:** frames a second (no measured lap has ever come back: Esc, Settings, Checks, Test lap, then paste the text), a controller, a real Windows graphics card,
and whether the crash sound is right: no test can judge it, and it was changed twice on December 23 at their word ("crash sound are not good", then "like game crash sound": now real CC0 recordings).
Their drive that day was most likely on the crash branch, before the hands were joined, so the hands have not been driven yet.

**After version 1, on `claude/low-end-7al8kl`:** other laptops crawled when they opened the game over the network, and one went down. Now the game looks at the computer first and starts weak ones on Lite, a level with
a quarter of the triangles, under a third of the graphics memory and a sixth of the download; Medium, High and Ultra draw exactly as version 1. Checked: Sabre 704 of 704, MX-5 699 of 699, `play.mjs` on Lite (25), Low and High (26 each), nine starts, two laps without a freeze.
**Open:** nobody has driven it on a weak laptop. A picture of Lite was drawn without a graphics card on Dec 23 (the ghost task) and looked right, leaves aside, which that way of drawing can't show. Ask for the drive report of one that lagged (Settings, Copy the drive report).

**After both, on `claude/simulation-mode-1ib82v`:** those two joined, and Simulation wrapped up: title, Play, a card for each game (Simulation; Race is shown dimmed, it is not decided), Free drive or
Time lap, a garage with a room of its own where the car turns, then the drive. Quick start goes to the last choice. The pause menu changes mode, car and setup, starts the lap again and leads to the main menu. No stray key starts anything.
Physics, handling, sound, the world and kept best laps are untouched. Checked: Sabre 715 of 715, MX-5 710 of 710; `play.mjs` 33 of 33 on every level;
`screens.mjs` (every way through the screens) on Lite and High; nine starts as other laptops; `stalls.mjs` with the start screens and the garage in it; `fingerprint.mjs high`: every place and the drive drawn as before, call for call.
**Open:** not driven yet; no real browser, graphics card or controller has shown it. How the garage looks was judged in pictures worked out from its own numbers without a graphics card, the car's paint only roughly.

**Simulation with everything, on `claude/ghost-and-runs-3z7r3s`: the candidate, waiting for Susheel's drive.** All of the above and the five additions they picked ("All five"):
- **The ghost** of the best time, **Start again** (Esc, then the row; first in the menu after a run) and three short runs, **City, River and Mountain**, with bronze, silver and gold ([RUNS_NOTES](../RUNS_NOTES.md)).
- **A co-driver** calls every corner before it shows, earlier the faster the car goes (Settings, Sound; [SOUND_NOTES](../SOUND_NOTES.md) 3c).
- **Watch the replay** in the pause menu: the last run, a crash or the whole drive from the roadside ([REPLAY_NOTES](../REPLAY_NOTES.md)).

Where they meet: the ghost is not in the film; the film changes no clock, no best time and no ghost; Start again out of a run, a crash or a film is a whole car on the line; the co-driver knows the short runs; a best lap from version 1 stays, and gets its ghost once a new lap is driven. `tools/measure/together.mjs` drives all of it. Physics, handling and the car's own sound are version 1's.

**Checked on the joined game, December 23:** `test/all.mjs` Sabre 766 of 766, MX-5 761 of 761. On the whole game: `play.mjs` on Lite, Low and High, `screens.mjs`, `together.mjs` and `replay.mjs` on Lite and High, `firstlap.mjs` on Lite and High (nothing built, nothing gained on lap two),
`stalls.mjs` on Low and High, `crash.mjs high` (the worst frame in a hit 12.4 ms, limit 13), nine starts as other laptops, `solid.mjs lite`. Several ran side by side, and five limits in milliseconds failed that way (the wall in `test/crash.mjs` with both cars, the sound, `crash.mjs`, `firstlap.mjs high`); each passed when it ran alone, as section 3 asks.
Lite: at most 1.98 M triangles and 429 draws. High: 102 shaders, 15 pictures at most in one material, 1,180 MB of textures, 333.6 MB to download.
**Looked at:** pictures drawn without a graphics card (Mesa's software driver): the ghost on Lite and Low, the finish, the city and the replay on Lite. They showed a fault no test had: on Lite the red car was chalky white in the city. Fixed (`litelight.js`); Low, Medium, High and Ultra don't use that file.

**Only a drive can show:** frames a second on a strong and on a weak laptop; a real controller; whether the ghost is easy to see and never in the way; the voice, for ears; how the film looks on a real screen; and **the medal times, which are a guess from a test driver**: one line, `medals` in `worlds/bhaktapur/world.js`. Ask for Susheel's own times on each run and set them again.

**After that, on `claude/game-mode-kwcfje`:** Race can be opened: Career, Free play, driven like a driving game (`race.js`, one set of rules for every car); Settings, Gameplay, Easy driving turns it on or off in the whole game, in Simulation too. [RACE_NOTES](../RACE_NOTES.md).
**Open:** the feel. Only a drive can say; the rules stand in `RULES` in `race.js`. What Career holds is not decided.

**One open world, on `claude/open-world-lo0t1q` (Dec 24).** The player's wish: "when I open the game, it's not like simulations, race", "open world and time lapse race mode ... and a great map", "I don't need a garage or a house right away". The start screens, the cards and `ui/modes.js` are gone; free driving is the game, a time lap is picked on the map and ends in free driving. Car and setup: Esc, Change car; the game loads again and goes on where the car stood. Physics, handling, the picture of the world and kept best laps are untouched.
**Open:** no real browser has shown it; the map was judged in pictures made from its own drawing calls. Next on it, when asked for: missions as further `KINDS` in `ui/bigmap.js`, with a filter: built since, on `claude/first-missions-7nncpn`.

**The garage's preview and the base, on `claude/garage-preview-and-base-72cy5d` (Dec 24).** "When I try to change the car, it loaded the whole game and then I cannot even preview the car at the garage"; "I want to go back reset on a spawn point because if we make a house ... we need a respawn to my base".
- Esc, Change car: the arrows, or a click on a card, bring that car onto the ring with its own model, paint, lamps and numbers. Your own car stays yours until Drive it. `ui/guest.js` says which car comes and goes (one beside yours, fetched only when you rest on it); `guest` in `main.js` puts it together with the game's own paints, without crash, driver or shell. `node tools/measure/garage.mjs lite all` holds it to that.
- Esc, Back to base: from anywhere to where the game opens. **The place stands in `home.js` and nowhere else**: since the first house stands, it is its yard.
- In a small window the cards lay over the button that picks the car; they now keep to the right of it.

**The first missions and money, on `claude/first-missions-7nncpn` (Dec 24).** Places on the map you drive to, "paid according to their time lapse, no punishment on crash", classes A, B and C. Built to the plan the player said yes to, **without buying**: every car and every class stays open and the money only adds up. Nine missions (a lap, a passenger, parking, each in three classes), gold boxes on the road, one list at a time on the map. [MISSIONS_NOTES](../MISSIONS_NOTES.md). **Not built there:** buying cars (next paragraph), traffic, more kinds, decorations for the house. **Open:** the times are set by made-up beginners; only a drive can say whether they are fair.

**Buying cars, on `claude/buy-cars-ubhkdv` (Dec 24).** "They start with a few basic cars. They buy the others with money from missions", "Yes, build it". You own the Sabre, Khukuri and Kunai; the garage shows the other eighteen with their price; missions of class B and C open with a car of that class. Settings, Gameplay, Every car open is for trying cars without buying. Every price stands in `CARS_AT` in `shop.js`. [MISSIONS_NOTES](../MISSIONS_NOTES.md), "Buying cars". **Open:** whether saving takes too long or too short; only play can say.

**The new story, on `claude/new-story-mode-scb5ic` (Dec 27).** "I think you should build. I don't need to hear it again and again." Five parts about Kriti and her father Kaji, in the place of the grandfather's book. All of it is in [STORY_NOTES](../STORY_NOTES.md): the rules, where every word stands, how a film and a voice get in.
- `story.js` is its rules without any drawing, `story/plot.js` the order of everything, `story/play.js` ties it to the game, `ui/story.js` is what is seen. The physics never reads any of it. In a room with friends it rests.
- `node test/story.mjs`, `node test/passenger.mjs`, `node test/presents.mjs`, `node tools/measure/story.mjs lite 1 1` (then `2 3`, `4 5`).
- From the first story, kept (five fixes of Dec 27): the big map is drawn by the processor and its land and logos are loaded beforehand (`ui/bigmap.js`, `ui/missionlogos.js`; `tools/measure/win/map.mjs` times it, `.github/workflows/map-open.yml` on Windows); the missions' logos on the mini map (from two sheets, `node tools/ui/logos.mjs` after a logo changes); no mission outside the story while it runs; made-up place names ([PLACE_NAMES](PLACE_NAMES.md), `node test/names.mjs`; what is shown for a road is `called` in `world.js`); no blue line of the road ahead on the mini map.
**Open:** he has not driven it yet; the times of the jobs and the pace of the races come from test drivers.

**The first house, on `claude/first-house-m9didh` (Dec 24).** "After the car build, the first thing we will build a house ... we will make a first version of house for now, and then we will make it more beautiful"; on the hills, a spawn point, a garage to pick any car. Built to the plan the player said yes to: a place on the hills beside the road with a drive you can drive up; simple brick and carved wood with a Nepali feel, a yard and a garage; the game opens there, Back to base leads there, any car is picked in its garage; four empty places in the yard. **Decorations to buy, money and upgrades are not built**: they come later, into those four places.
- Where: on the summit's right side at 2,683 m of the lap, the Himalaya behind it. `home: { at, side }` in the world's file; a world without it has no house and is as it was.
- `homestead.js` is the one place for every measure of it (`PLAN`): the drive's bend and height, the walls the car hits, the garage, the four places, where the car waits. What you see (`homemesh.js`), what you drive on and hit (`track.js`), the land under it (`tools/edges/shape_home.mjs`, last step of `make_land.mjs`), the map and the tests all read it. How it looks: `LOOKS` in `homemesh.js`. [HOUSES_NOTES](../HOUSES_NOTES.md), "The first house".
- Drive into its garage and stop: Change car opens. Esc: you drive on. Another car waits outside in the yard. Esc, Change car works from anywhere, as before.
- `node test/home.mjs`: all cars drive down, up, into the garage and out and touch nothing; every wall stops a car; nothing floats.
**Open:** not seen on a real graphics card.

**The paint, on `claude/car-paint-45c7lo` (Dec 24).** "Start the paint": Esc, Change car, Paint. Twenty ready colours, one mixed with three bars, and the way back to the car's first colour, on all 21 cars.
- It shows on the car at once and is kept for that car (`peregrine.paint` in the browser's store), also for one that is only looked at. No price yet: a shop would stand in front of `putPaint` in `main.js`, the one place all of it goes through.
- `paint.js` has the colours and puts them on; `ui/paintshop.js` is the page. The car has one material for its body colour, so no draw, no picture and no shader came with it. Stripes, trims, wheels and lamps keep their own.
- Each colour deepens at the panel's edge in its own tone (`deepening`); the first colours keep the pair the red Sabre was tuned with. On Lite the garage now takes little of the open sky (`skyLite`, `ui/room.js`): with all of it black looked blue there and red looked chalky.
- `?paint=phewa` or `?paint=own:210,80,60` shows a colour without keeping it. Designs, stickers and patterns are not built.

**Never settled:** the pond is hard to see from the climb; the car once went black at the city's end (a likely cause is guarded, never confirmed).

## 8. What this can't promise

- A new world will not be perfect from one line. This one took three long days and about seventy corrections. The recipe saves the methods and the mistakes, not the driving.
- A second world, a second route and a second full car have never been finished with it. Another country's houses, plants and birds, a desert, a coast or a lake need new parts first.
- Lost and not in the repository: the photo collection for the city, the source of the carved window lattice, the source list behind the car's numbers, and the program that compared the car with photos. The finished results are all here.

## 9. Where things are

| | |
|---|---|
| Worlds, cars, setups | `worlds/`, `cars/`, `cars/setups/`; picked by `world.js`, `car.js`; in the address `?world= ?car= ?setup=` |
| Start of everything | `index.html`, `main.js`; each system in a file of its own name |
| Physics | `physics.js`, `track.js`, `ride.js`, `crash.js`; every case in `PHYSICS_CHECKLIST.md` |
| Why things are as they are | `*_NOTES.md`; older parts are history: where a number differs, the code is right |
| The big map | `ui/bigmap.js`, its picture `worlds/<name>/map.webp` by `tools/worlds/make_map.mjs`; `MAP_NOTES.md` |
| Timed runs, medals, ghost | `runs.js`, `laps.js`, `ghost.js`, `ghostcar.js`; the medal times in `worlds/<name>/world.js` |
| Tests | `test/`, all of them: `node test/all.mjs cars/<car>.js` (4 minutes) |
| Measuring and looking | `tools/measure/`, `tools/headless/` |
| Makers | `tools/edges`, `water`, `far`, `fill`, `houses`, `road`, `vegetation`, `car_sabre2`, `driver`, `sound`, `worlds` |
| What exists, what could come | `docs/OUTLINE.md`, `docs/ROADMAP.md` |

**Rules for working here:** a branch that starts with `claude/`, never `main`; one owner for each file when several work at once; fetch and rebase before a push; nothing half finished on a branch that is being played; no passwords, private details or real makers' names in the repository, which is public.
