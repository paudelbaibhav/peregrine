# Peregrine: where we are and what's left (Dec 21 2026)

For the next agent. What is already built is listed in [OUTLINE.md](OUTLINE.md) (same folder): read it first.
This file says what is done and what is left, in Baibhav's order. Keep it up to date as each step finishes.

## His working rules (read before anything else)
- Research first, then his yes, then build. Discuss a step with him before research starts.
- Real physics only, from real sources: no made-up values, no non-physical driving assists.
- One step at a time. Don't add things he only thinks aloud about; wait for a clear ask to build.
- He tests by driving and reports; you fix. Skip slow self-testing before pushing, but always run the physics
  checklist and push only when it passes, with a short list of what to try.
- Look and check with the eyes only while making 3D models (cars, houses).
- Every new physics feature adds its checks to PHYSICS_CHECKLIST.md; CI runs them on every push.
- Work on claude/... branches, never main. Keep the repo clean (only needed textures).
- Cars are inspired by real ones, with our own names and no real logos.
- On voice calls, keep answers very short. Give PowerShell commands one per line.

## Done
Everything in OUTLINE.md: setup and rules, the world (map and track, lighting, post-processing), the vehicle
(Sabre WRS, its physics, cameras), gameplay (crashes and reset, HUD, timed lap) and all effects.
Latest combined build: branch `claude/project-thread-zerpox` (crashes + effects), physics checks all passing on both cars.

## Left, in order

### 1. Environment polish (next)
Make the environment look good at high quality (4K textures, looking right everywhere).
Baibhav guides this himself, one item at a time; he has the whole plan. Do not start items on your own.
Things he has named so far (his words, as a starting list, not the full plan):
- Irregular houses: varied fronts, balconies and the like, not symmetric.
- Houses must not clash with the real track and stay set back from it.
- Mountains that look beautiful.
- More trees, and better tree making.
Track each finished item here (what was done, branch, commit).
- City (brick paving, houses, 4K textures): done.
- Whole-map edges, his "proceed all" on the master plan (Claude Doc "Peregrine master plan: the whole map,
  hyper-real"): steps 1-6 done on `claude/project-thread-zerpox`. Every edge outside the city is a real boundary from
  the land (EDGES_NOTES.md), the car drives on the real land past the shoulder, ground and road textures are 2048
  webp compressed on the card (BC3/BC5), rock and wall kit and boulder lines are in, land is shaped behind walls.
  Also in: light shafts (H), a longer camera lens (C, or ?lens=long), a "mountain contrast" grade.
  Steps 11 (hills round the valley, far villages, snow range, cumulus sky) and 13 (four quality settings, O key,
  adaptive resolution) are in too (EDGES_NOTES.md). Steps 7-10 are in: farmland,
  11 farmhouses and their sheds and stacks, tea shop, mill, bridge, chorten, mani wall, plants behind the edges.
  Left: 12 (look pass with him), the laptop check of 13, a chautari, forest species and tree detail levels, and the
  dead tree trunk from batch C.
- The water at the crossing (Dec 21, his voice calls; WATER_NOTES.md): a 10 m waterfall 80 m upstream of the ford, the
  ford turned into an old wooden bridge half drowned by the river, white water off it into a channel, a 1.1 ha pond in
  an open meadow 115 m downstream (seen from the climb and the summit stretch), a gravel-bar outlet, boulders round it
  all, waterfall mist and spray, a bow and rooster tail from the car in the deeper water. Land shaped for it by
  tools/edges/shape_land.mjs (waterway.js), ground maps by tools/water/paint_water_ground.mjs. Checks 350-354.
  Left for his laptop look: the fall's height and width, the deck's water depth (12 mm, bounded by his 0.2 g), the
  pond's size, any 4K water textures he wants (WATER_NOTES.md lists the downloads).

- Environment round, Dec 21 (his drives, one day, five pushes): the whole map from the city gate to the mountains
  rebuilt to his notes; the recipe for the next track, his rejections and the pitfalls are in OUTLINE.md section 5.
  Environment section closed by him; left for a later round: sky, Himalayas, far views, distant towns and clouds.

### 2. Cars
- Car modelling: add more cars, each with its own physics.
- Every car's physics tracked and labelled in the physics checklist, like the Sabre WRS and MX-5 today.
- The crash mechanism and the other systems built so far must work on every car model.
- Realistic crash models for the cars (dents, broken parts).

### 3. Tracks
- A template to add new tracks fast, built the same way the first track and its environment were built.
- New tracks on the same map must not disturb each other in the world.

### 4. Game modes (the final plan)
- Different game modes on the same map, so the same map plays differently.
