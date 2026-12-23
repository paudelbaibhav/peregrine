# Start here

For anyone, a person or a new build agent, who has never seen this game and has no chat, notes or memory of it. Everything you need is in this repository.
Written December 23, 2026, and brought up to date the same day as the final page for **version 1, locked on December 23** (section 7). **Not tried yet:** nobody has built a world from this page alone. Where you have to guess, write the answer in here.

## 1. The first message to paste into a new chat

> You take over my browser driving game Peregrine. Repository: https://github.com/paudelbaibhav/peregrine (I'll give you access). Read `docs/START_HERE.md` on the
> branch `claude/project-thread-mqncxt` from top to bottom, then `docs/UPGRADE_MAP.md`, before you do anything. The version I play is on `claude/project-thread-mqncxt` too.
> First do section 7, "What is open". Tell me what you find in a few plain sentences, and what I have to do myself, if anything. After that I give you short wishes, and you
> build each one complete, as section 4 says. I drive it and tell you the bugs.

The repository is public, so anyone can read it; to push, the new account needs its own write access on GitHub.

## 2. What it is, and which branch is which

A car, the **Sabre WRS**, on a 4,450 m loop near Bhaktapur in Nepal, late November, 2:15 in the afternoon: brick city, gate and market, jungle, a river to drive through, a climb, a summit with the
Himalaya, a descent. Three.js and WebGL 2 in the browser, plain ES modules, **no build step, no install to play**; own physics at 240 steps a second; all sound made in code but the crash, which is recorded (CC0, `sound/files/crash/SOURCES.md`).

| Branch | What it holds |
|---|---|
| `claude/project-thread-mqncxt` | **Version 1, locked Dec 23: the final playable version** and this page. Everything below, crash damage, the new crash sound and the driver's hands. Susheel plays this one. Work is joined here. Never force-push it |
| `claude/low-end-7al8kl` | From version 1 (`2121b6f`), Dec 23: a fifth picture quality for weak laptops, and the game chooses the quality by itself ([LOW_END](LOW_END.md)). Joined into the next one |
| `claude/simulation-mode-1ib82v` | **After version 1, Dec 23, the one to build on:** the light level, only driving keys, and Simulation wrapped up: Play, the mode cards, the garage (section 7). Not driven yet |
| `claude/codriver-and-replay-uavxdv` | From the row above, Dec 23: the co-driver's voice and the replay (section 7). Not driven yet, to be joined with the ghost and the short runs |
| `claude/crash-damage`, `claude/crash-sound-aq4e7i`, `claude/driver-hands-pw0oo8` | The three parts joined into it. History: don't build on them |
| `claude/clean-keys-ztuexy` | After version 1: only driving keys on the keyboard, every setting in the menu (section 7). Joined into `claude/simulation-mode-1ib82v` |
| `claude/ghost-and-runs-3z7r3s` | **From the one above, the newest:** the ghost, Start again, and City, River and Mountain with medals ([RUNS_NOTES](../RUNS_NOTES.md)). Not driven yet |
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
Open http://localhost:8000 and press Ctrl+F5 once. Any key drives in version 1; after it, Enter four times (Play, Simulation, Free drive, the garage's Drive). Esc is the menu: every key, every setting, and under Settings, Checks a test lap that measures the game and gives a text to paste.

## 3. An empty machine

The whole repository is 2.6 GB because of raw 4K pictures. The game itself is about 370 MB:
```
git clone --filter=blob:none --no-checkout https://github.com/paudelbaibhav/peregrine && cd peregrine
git sparse-checkout set --no-cone '/*' '!/4k/' '!/mauntaains/' '!/kaggle/'
git switch claude/project-thread-mqncxt
```
- **Tests and measuring:** Node 22 and Python 3 with Pillow. Nothing else. 16 GB of memory; run one heavy tool at a time.
- **Real pictures without a graphics card:** `mkdir ../glenv && cd ../glenv && npm i gl@9.0.0-rc.10 @napi-rs/canvas`, and `xvfb`. Then `GLENV=<that folder>` as in `docs/recipe/PASSES.md`. About 5 seconds a frame.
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
| **Route** | the same, and place, hour and pictures | a second world folder: **the code has no "second route in the same world"**, one world is one lap | its own land; its city comes out different |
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
- **Later, not asked for yet:** custom paint, repair, several players, missions, people, traffic, night, rain. Which second car or world: not picked.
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
| See-through hills on Windows | at most 16 pictures in one material on every level: `play.mjs` checks it |
| Stopped by nothing | `node test/edges.mjs`, and drive along both sides from the seat |

## 7. What is open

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

**After both, on `claude/simulation-mode-1ib82v`, the version to build on:** those two joined, and Simulation wrapped up: title, Play, a card for each game (Simulation; Race is shown dimmed, it is not decided), Free drive or
Time lap, a garage with a room of its own where the car turns, then the drive. Quick start goes to the last choice. The pause menu changes mode, car and setup, starts the lap again and leads to the main menu. No stray key starts anything.
Physics, handling, sound, the world and kept best laps are untouched. A new mode is one line in `ui/modes.js` with its start and pause rows in `main.js`. Checked: Sabre 715 of 715, MX-5 710 of 710; `play.mjs` 33 of 33 on every level;
`screens.mjs` (every way through the screens) on Lite and High; nine starts as other laptops; `stalls.mjs` with the start screens and the garage in it; `fingerprint.mjs high`: every place and the drive drawn as before, call for call.
**Open:** not driven yet; no real browser, graphics card or controller has shown it. How the garage looks was judged in pictures worked out from its own numbers without a graphics card, the car's paint only roughly.

**After that, on `claude/ghost-and-runs-3z7r3s`:** the ghost of the best time, Start again in the pause menu, and three short runs with bronze, silver and gold. How it works, what it costs and what was checked: [RUNS_NOTES](../RUNS_NOTES.md).
**Open:** the medal times are a guess from a test driver. They stand in one line, `medals` in `worlds/bhaktapur/world.js`; ask for Susheel's own times on each run and set them again.

**After that, on `claude/game-mode-kwcfje`:** Race can be opened: Career, Free play, with the racing helper on (one helper for every car, a row in the pause menu turns it off to compare). [RACE_NOTES](../RACE_NOTES.md).
**Open:** the feel. Only a drive can say if it helps too much or too little; the strengths stand in `RACE` in `race.js`. What Career holds is not decided.

**Then, on `claude/codriver-and-replay-uavxdv`:** two of the five additions Susheel picked for Simulation. A **co-driver** calls every corner before it shows, earlier the faster the car goes (Settings, Sound; [SOUND_NOTES](../SOUND_NOTES.md) 3c). **Watch the replay** in the pause menu shows the last lap, a crash or the whole drive from the roadside ([REPLAY_NOTES](../REPLAY_NOTES.md)). Physics, handling and the game's own sound are as before, to the last bit.
Open: only ears can say whether the voice is right, and only eyes on a real screen how the film looks; the pictures seen so far were plain test drawings.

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
| Timed runs, medals, ghost | `runs.js`, `laps.js`, `ghost.js`, `ghostcar.js`; the medal times in `worlds/<name>/world.js` |
| Tests | `test/`, all of them: `node test/all.mjs cars/<car>.js` (4 minutes) |
| Measuring and looking | `tools/measure/`, `tools/headless/` |
| Makers | `tools/edges`, `water`, `far`, `fill`, `houses`, `road`, `vegetation`, `car_sabre2`, `driver`, `sound`, `worlds` |
| What exists, what could come | `docs/OUTLINE.md`, `docs/ROADMAP.md` |

**Rules for working here:** a branch that starts with `claude/`, never `main`; one owner for each file when several work at once; fetch and rebase before a push; nothing half finished on a branch that is being played; no passwords, private details or real makers' names in the repository, which is public.
