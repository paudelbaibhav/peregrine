# Peregrine: where we are and what's left (Dec 22 2026)

For the next agent. How to work is in [UPGRADE_MAP.md](UPGRADE_MAP.md): read that first. What is already built is listed in [OUTLINE.md](OUTLINE.md) (same folder): read it first.
This file says what is done and what is left, in Baibhav's order. Keep it up to date as each step finishes.

## His working rules (how they became a method: UPGRADE_MAP.md)
- Research first, then build the best version in one go. Decide for yourself; ask only when you can't do a thing or aren't allowed to
  (Dec 21 and 22; before that every step waited for his yes).
- Real physics only, from real sources: no made-up values, no non-physical driving assists. (Simulation. Race drives like a driving game since Dec 24, their wish: RACE_NOTES.md.)
- Don't add things he only thinks aloud about; build what he clearly asks for, whole.
- Look at pictures of everything while you build it (Dec 21: "don't go blind and make it"), instead of long rounds at the end. Always run
  the physics checklist and push only when it passes, with a short list of what to try. He does the last check by driving.
- Every new physics feature adds its checks to PHYSICS_CHECKLIST.md; CI runs them on every push.
- Work on claude/... branches, never main. Keep the repo clean (only needed textures).
- Cars are inspired by real ones, with our own names and no real logos.
- On voice calls, keep answers very short. Give PowerShell commands one per line.

## Done
Everything in OUTLINE.md: setup and rules, the world (map and track, lighting, post-processing), the vehicle
(Sabre WRS, its physics, cameras), gameplay (crashes and reset, HUD, timed lap) and all effects.
Latest combined build: branch `claude/project-thread-mqncxt`, version 1 as locked on Dec 23, every check passing on both cars.

## Left, in order

### 1. Environment polish (done Dec 22; kept as the record)
What he named at the start:
- Irregular houses: varied fronts, balconies and the like, not symmetric.
- Houses must not clash with the real track and stay set back from it.
- Mountains that look beautiful.
- More trees, and better tree making.
What was done:
- City (brick paving, houses, 4K textures): done.
- Whole-map master plan (Claude Doc "Peregrine master plan: the whole map, hyper-real", his "proceed all"), on
  `claude/project-thread-zerpox`. Each step checked against the code and assets on Dec 21:
  1. Reference board of real photos for the 12 stretches: done (in the plan doc, not in the repo).
  2. Grey-box edges for the whole lap: done. edges.js and edges/plan.js; every edge outside the city is a real
     boundary from the land (EDGES_NOTES.md); test 340 finds no invisible wall anywhere.
  3. Driving on the real land: done. track.js reads the baked land past the shoulder.
  4. Shape the land beside the road: done. tools/edges/shape_land.mjs (walls, valley drops, ditches, the ford).
  5. Textures for the whole map at 2048: done. Road, ground, edge, fill and house sets packed at 2048 from his 4K
     zips and compressed on the card. Some 4K sets in the repo are not used yet (OUTLINE.md section 5).
  6. Rock and wall kit: done. edges/rocks (boulders), edgekit.js, and since Dec 21 rockwall.js for the mountain.
  7. Valley and town-edge fill: done. Farmland, farmhouses with sheds and stacks, city gates, markets, ditches,
     cottages, and two chautaris (stone rest platforms round a big shade tree, on the climb and on the pass).
  8. River fill: done. Tea shop, water mill, suspension bridge, the waterfall, the ford and the pond.
  9. Mountain and summit fill: done. Chorten, mani wall, goat pens and sheds, outcrops and hillside houses.
  10. Forest and plants: done but for one asset. Shrubs, ferns and dry branches, the jungle with its undergrowth,
      three tree detail levels with a slow dissolve, and the 7 tree models grown as 15 forms that read as separate
      species (vegplace.js SPECIES: broadleaf, sal, peepal; chir and blue pine; shrubs), the same form at every
      detail level. Left: the dead tree trunk; dead_tree_trunk_02 is on no branch of the repo (checked Dec 21).
  11. Sky and the far world: done again on Dec 22 (FAR_NOTES.md). A real sky and haze (sky.js, Hillaire's method), 3D
      clouds that drift, change and throw shadows (clouds.js), the real Himalaya from close by (seen from Helambu, his
      ask for bigger peaks) from the Copernicus height files (himalaya.js, farworld.js, tools/far/). Trees keep their leaves with distance
      (leafcut.js), and clouds can no longer show through them.
  12. Look pass (camera, grade, sun shafts): done as a first best version on Dec 22: clearer air on the far land only,
      whiter clouds, a new sun glare, the snow peaks turned to face the road, a dark stripe low on the screen fixed
      (ssao.js). His pick of colour look (soft film) is as it was; the game starts with the long lens and short motion
      blur since Dec 22. Left: his own eye on the laptop.
  13. Speed settings and final laptop check: partly done. Four quality settings in the menu and adaptive resolution
      (quality.js) are in, and since Dec 22 the optimization round (OUTLINE.md section 6) and the benchmark lap (menu: Settings, Checks).
      Left: the check of 60 fps on High on his laptop, which only he can run.
- The water at the crossing (Dec 21; WATER_NOTES.md, OUTLINE.md section 5): a 10 m waterfall on the right, behind a
  wooden fence, a plunge pool, and a high, fast river running as one body past the road to a pond on the left that
  you see from the climb. No road and no bridge at the river any more (his call): the car drives straight through
  shallow water over a riffled gravel bar a hand under the river's level, and the road frays into the gravel over
  its last 24 m on each bank. Big river boulders stand on the barrier line in the water, shallow round pools and wet
  rocks lie beside the ford, and the falls throw spray and mist. The pond is in view from the ford (looking down the
  river); above it on the climb the ridge is gone, the land drops away behind open rails, but from the driver's seat
  the road's own edge still hides water that far below (a lookout is an idea for later). Physics water at the ford stays 12 mm deep (his
  0.2 g rule). Land shaped by tools/edges/shape_land.mjs (waterway.js), ground maps by
  tools/water/paint_water_ground.mjs.

- Environment round, Dec 21 (his drives, one day, five pushes): the whole map from the city gate to the mountains
  rebuilt to his notes; the recipe for the next track, his rejections and the pitfalls are in OUTLINE.md section 5.
  Environment section closed by him; the later round (sky, Himalayas, far views, clouds) was built on Dec 22.

### 2. Cars (now)
- First the Sabre WRS itself, made to look and work like a real car; no new car for now (his call, Dec 22). What a second car still needs loosened
  (the seat, the lever and the dials) is in [NEW_CAR.md](NEW_CAR.md), section 4.
- Asked for on Dec 22 beside the car, each a task of its own: a driver, a better river flow, more life
  in the world. Done the same day: real sound for the car and the world (SOUND_NOTES.md), waiting for their ears. Later: his own paint textures, crash damage. Each gets its line here when it is pushed and checked.
- Car modelling, later: add more cars, each with its own physics.
- Every car's physics tracked and labelled in the physics checklist, like the Sabre WRS and MX-5 today.
- The crash mechanism and the other systems built so far must work on every car model.
- Realistic crash models for the cars (dents, broken parts).

- **Version 1, locked Dec 23:** the Sabre with crash damage, the new crash sound and the driver's hands, on `claude/project-thread-mqncxt` ([START_HERE](START_HERE.md) section 7).
  Planned, on hold until asked: Game mode beside the real driving (REQUESTS 78).

### 3. Tracks
- The template to add new worlds, cars and setups fast is there (Dec 22): [NEW_WORLD.md](NEW_WORLD.md), [NEW_CAR.md](NEW_CAR.md), [NEW_SETUP.md](NEW_SETUP.md). A small second world
  (`?world=meadow`) and two setups (`?setup=mountain`, `?setup=slide`) prove it; the world is hidden from players, the setups are in the garage.
- The garage picks car, setup and world (Dec 22), in a room of its own: Esc, then Change car (since Dec 24 no longer before a drive; a home with a garage in the world comes later). Whatever joins the lists in `cars/index.js` and `worlds/index.js` is in it by itself.
- New tracks on the same map must not disturb each other in the world.

### 4. Game modes (the final plan)
- Different game modes on the same map, so the same map plays differently.
