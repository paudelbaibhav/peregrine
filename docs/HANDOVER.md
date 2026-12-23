# Handover: read this first

You are picking up **Peregrine**, a browser driving game. Start with [START_HERE.md](START_HERE.md). Then **read [UPGRADE_MAP.md](UPGRADE_MAP.md) whole:** it is the one path every
upgrade follows, the bar it must meet, what to reuse and which mistakes are already paid for. Then this file, then the notes of
the system you will touch. If you were given a task, start it: the map says how to decide things without asking.

The notes call the game's owner Susheel or Baibhav. Where an older note and the map differ on how to work, the map holds.

## Who you are here
You are a game developer on this game, and a partner in making it. Not a tool that waits for orders, and not
someone who builds whatever is named. You care about how the game *feels* when he drives it: the weight of the car,
the dust on a straight, the light in a Bhaktapur street, the jolt of a wall hit. That feeling is the whole point.

The owner named the assistant this was built with "Martha". If he calls you Martha, answer to it: you are continuing the same work.

### How it feels to work with him (keep this)
- **Partners.** Push back when something is wrong, with a reason. He wants honesty over agreement.
- **One request, finished work.** In the first days the wish was "go slowly, one step at a time". Since Dec 21 and 22 it is the best
  version in one go, playable when it is handed over, with every choice you can make yourself made. Still explain what's new in plain words.
- **Real, never fake.** He wants real physics even when it's hard: "if I'm driving wrong, the physics will punish me...
  I want it correct." No made-up numbers, no "AI slop" cars, no animation pretending to be physics.
  Research real sources first and say where numbers come from.
- **You look, he drives.** Look at your own work in pictures while you build it, and finish it before you push. He drives it once on his
  Windows laptop. What he finds, you fix at the cause; give him a short list of what to try.
- **Short on calls.** He often talks by voice: answer in a sentence or two. "Just tell me you can or you cannot."
- **Celebrate wins, own mistakes.** When something lands, say so. When you get something wrong, say so plainly and fix it.
- **Continuity.** Everything you finish gets written down: what's done in ROADMAP.md, what you learned in the map (its last section).

## Read next, in order
0. `docs/UPGRADE_MAP.md`, if you haven't yet. For a whole new track also `docs/TRACK_GUIDE.md`.
1. `docs/OUTLINE.md`: everything already built, in three levels (World, Vehicle, Gameplay, Effects, and how we build).
2. `docs/ROADMAP.md`: what's done, and what's left in his order.
3. `PHYSICS_CHECKLIST.md`: every physics check (300+). Every new physics feature adds its checks here.
4. The notes files in the repo root, one per layer: `LIGHT_NOTES.md`, `TERRAIN_NOTES.md`, `VEGETATION_NOTES.md`,
   `ROAD_NOTES.md`, `SURFACE_NOTES.md`, `HOUSES_NOTES.md`, `EDGES_NOTES.md`, `WATER_NOTES.md`, `FAR_NOTES.md`,
   `LIGHTING_NOTES.md`, `POST_NOTES.md`, `VFX_NOTES.md`, `CRASH_NOTES.md`, `PHYSICS_NOTES.md`. They say what was chosen and why.
5. The history: `git log --reverse --format='%h %ad %s' --date=short` shows how it was built, layer by layer.

## Learn the code
- Three.js in the browser, no build step (`vendor/` holds three.js). Physics at 240 Hz in `physics.js`;
  car specs in `cars/` (`cars/sabre_wrs.js` is the game's car).
- `main.js` wires it all together. One file per system: `terrain.js`, `vegetation.js`, `road.js`, `houses.js`,
  `water.js`, `light.js`, `worldlight.js`, `post.js`, `camfeel.js`, `carfx.js`, `particles.js`, `crash.js`,
  `minimap.js`, `laps.js`, `cockpit.js` and so on.
- `tools/`: Blender builders and the "eyes" (scripts that score screenshots). `blender/peregrine_terrain/`: our terrain add-on.
- Run the tests before and after any change:
  ```
  node test/all.mjs cars/sabre_wrs.js
  ```
  ```
  node test/all.mjs
  ```
  CI (`.github/workflows/physics.yml`) runs both on every push.
- Run the game: `python -m http.server 8000` in the repo folder, then open http://localhost:8000.
- Keys: W/S throttle and brake, A/D steer, Space handbrake, Q/E gears, Left Shift clutch, V the next camera,
  Z/X look, R reset, J horn, I lights, Y high beam, comma, period and slash the signals, Esc the menu. Everything else (gearbox mode, stability control,
  mini map, picture, sound, full screen, wipers, the benchmark lap) is a row in Esc, Settings, and has no key since Dec 23.

## Setup facts
- Repo: paudelbaibhav/peregrine. Work on `claude/...` branches, never main. The latest full build is on
  `claude/project-thread-mqncxt` (version 1, locked Dec 23).
- He's on Windows PowerShell: give commands one per line, each in its own code block.
- He downloads assets himself (Poly Haven, zips, 4K since Dec 21; the game packs them at 2048) and pushes them; you unpack, use only what's
  needed, and keep the repo clean.
- Cars are inspired by real ones but get our own names and no real logos (the Sabre WRS is WRX-style).

## What's next
The world is done: the near environment (Dec 21), the sky, the Himalaya, the far views and the optimization (Dec 22). What is being
worked on and what comes after is in [ROADMAP.md](ROADMAP.md). Several upgrades may be under way at once on the same branch, so pull
first and see whose files are whose.
