# Layer 4: trees (Dec 19, 2026)

Baibhav's direction: research first (plan in `vegetation/PLAN.md`), use the free Blender tool he saw
(Infinigen, Princeton, BSD-3), several kinds of tree, realistic not toy-like, not a jungle, and make plants
**only where the player sees them** so it stays light. Grass, stones and pebbles come next, one at a time.

## Where the trees come from
| Step | What | File |
|---|---|---|
| Make | Infinigen 1.27 `TreeFactory` (broadleaf, summer leaves, no fruit), the same with `random_species.pine_chance = 1` (pine), `BushFactory` (bush). Each comes out with 3-7 million triangles. | `tools/vegetation/bake_tree.py` |
| Cut down | Trunk and main limbs only (Infinigen's `level` 0-1), decimated to 1,200-1,500 triangles, bark from the tree's own bark material. Each twig becomes two crossed cards showing a picture of that twig (rendered in Cycles), at most 900-1,100 per tree, kept cards a little bigger so the crown stays full. Result 5,000-8,500 triangles, 1-2 MB. | same |
| Far version | 8 pictures of the full tree from round about (one every 45 degrees), shown on one card that turns to the camera and picks the picture for that side. | same |
| List | Copies the bakes into `vegetation/` and writes `trees.json` with each tree's size, leaf tint (pulled toward the dry-season olive of the reference photos) and scale (Infinigen trees are 6-10 m; chir pine grows 15-30 m). | `tools/vegetation/make_list.py` |

Install (on a machine with Python 3.11): `python3.11 -m venv igvenv && igvenv/bin/pip install "infinigen[infinigen1]==1.27.0"`.
Then `igvenv/bin/python -I tools/vegetation/bake_tree.py pine 2 out/` (about 4 minutes on 4 CPU cores).

## Only where the player sees them (`vegplace.js`, `vegetation.js`)
- The land is cut into 48 m cells. A cell's trees are worked out from the cell's own number only when the camera
  comes within 650 m, and dropped when it leaves. Nothing is stored for the whole map, and the same cell always
  gives the same trees, so every tree stands in the same place every lap.
- Within 90 m: full trees, instanced (one draw per tree kind and part), casting shadows.
- 90-650 m: the 8-picture cards, instanced, no shadows, with the light layer's haze.
- Rules: no trunk within 8 m of the road edge (bushes 3 m), thickening over the next 10 m; only on grass and soil
  (few on rock, none on gravel, river or town ground); none on slopes over 38 degrees; a slow noise makes woods with
  clear gaps. Mountain: pine 60 %, broadleaf 30 %, bush 10 %. River: broadleaf and bushes. City: a few trees in the fields.
- `?trees=off` hides them.

## Checks (`test/vegetation.mjs`, in the bundle)
Every listed tree has its files; trees were placed; nothing on the road or in the clear band (exact distance);
none in the river or on gravel; every trunk on the land; same trees every time; trees per hectare by part of the lap
(mountain woods but no jungle, city mostly open, river in between).

## Bugs the first snapshots caught
1. Trees only grew within about 64 m of the road (the road lookup gave up further out).
2. Almost no trees at all in the browser: a canvas multiplies colour by alpha, and the ground map keeps gravel in its
   alpha channel, so every spot without gravel read as bare. Now `pngread.js` reads the PNG itself (game and tests).
3. My look: trees too small next to the hills, spread one by one like toys, some leaves bright spring green.
   Fixed with real-size scales, stronger clumps, dry-season leaf tint.

4. Eyes and my look on the full set: a wall of trees hid the Himalayas from the top of the loop (now a cone looking
   north from the highest point stays open, with a check); leaf colour flat (crowns now lit as one round shape, each
   tree a little different in colour); trees facing the sun read as blue-grey cut-outs (leaves now let sunlight through).

## Eyes
New `tools/tree_eye.py`: compares each snapshot with the same view without trees (`?trees=off`) to find the tree pixels,
leaving out tree shadows. Checks palette (dry olive greens, never toy-bright), cover (woods, not empty, not a wall),
variety (light and shade in the crowns) and clumps (groups with gaps). Proven first on a known bad case: painting the
trees toy-bright green dropped the score from 83 to 58.
| Spot | Tree eye | Light eye | Ground eye |
|---|---|---|---|
| 05 switchbacks | 99.6 | 90.0 (terrain layer 82) | 86.8 |
| 06 The Drop | 96.4 | | |
| 04 ridge climb | 91.7 | | |
| 03b ford from the bank | 82.0 | | |
| 03 river ford | 79.0 | | |
| 07 valley hairpin | 73.8 | | |
| 09 Himalaya view | (no trees in view, on purpose) | 90.0 (terrain layer 85) | 89.0 |
Known weak spots: variety is low where trees are only far cards (03, 07: small, hazed, flat), and the eye's way of
telling a tree from a shadow is unsure on dark trees against the sky (07 still reads blue-ish to it, though the picture
shows green trees). Pictures: `game-map/trees/` in the project folder.

## Not done yet (on purpose, later steps)
- Trees are not solid for the car yet (a physics case is needed before they are).
- Grass (next), then stones and pebbles.
- The light eye's depth pass draws far tree cards as squares (no cut-out in that pass).
- Frame rate on a real laptop GPU is still unmeasured (this machine renders on the CPU).
- Infinigen's pine reads more like a fir than a chir pine (chir pine has a tall bare trunk and a thin crown).
- From the overview (1 km up) the land looks bare: trees are made only within 650 m of the camera, by design.
- Close up, backlit leaf cards can look a little pale at their edges.
