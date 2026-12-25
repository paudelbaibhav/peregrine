# Layer 4: trees and grass (Dec 19, 2026)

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
- Grass (next), then stones and pebbles.
- The light eye's depth pass draws far tree cards as squares (no cut-out in that pass).
- Frame rate on a real laptop GPU is still unmeasured (this machine renders on the CPU).
- Infinigen's pine reads more like a fir than a chir pine (chir pine has a tall bare trunk and a thin crown).
- From the overview (1 km up) the land looks bare: trees are made only within 650 m of the camera, by design.
- Close up, backlit leaf cards can look a little pale at their edges.

# Layer 4b: grass (Dec 19, 2026)

His yes at 17:22: grass next, only round the camera, natural and light on graphics.

- **Tufts:** Infinigen `GrassTuftFactory` (2 small tufts) and `TussockMonocotFactory` (2 tussocks), rendered from the side in
  Cycles into one 2 x 2 card picture (`tools/vegetation/bake_grass.py`, `vegetation/grass_cards.png`, `grass.json`).
  Each tuft has a colour pull toward the terrain's own grass colour (measured from `terrain/grass_albedo.png`), so grass
  and ground read as one field.
- **Drawing (`grass.js`):** two grids of clumps travel with the camera, snapped to their spacing so clumps never slide:
  140 x 140 at 0.42 m (to 30 m) and 180 x 180 at 0.9 m (26-80 m), about 52,000 clumps, 3 crossed cards each
  (about 310,000 triangles, two draw calls, no shadows cast). The vertex shader works out each clump from its world
  cell only: height (terrain grid), whether grass grows (ground maps: grass yes, soil a little, gravel, rock, river and
  town no), slow patches, distance from the road edge (none within 6 m, thickening over 4 m), tuft, size, turn, colour,
  wind. Grass shrinks away by 80 m, where the ground texture shows grass. `?grass=off` hides it.
- **Bugs the snapshots caught:** (1) black specks: three.js flips a double-sided card's normal on its back face, so the
  back of every card was lit from below (also fixed for tree leaves); (2) a few clumps on the road: the road-distance map's
  rows (905 bytes) were read with 4-byte padding, skewing it; (3) still a few on the road: on a graphics card the hash
  can come out exactly 0 about once in a thousand clumps, and step(0, 0) = 1 kept them; (4) grass in shade glowed pale
  blue (it mirrored the sky), then went near black; now matte, with its colour matched to the ground.
- **Grass eye (`tools/grass_eye.py`):** against the same view with `?grass=off`: brightness match, colour (hue) match,
  cover near the camera, nothing on the road.
- **More from the snapshots:** in full sun the grass looked like bright yellow puffballs (toned down, far clumps made lower
  and smaller); tree crowns looking toward the sun turned white like frost (three.js' sky reflection; leaves now matte);
  the ford-bank view's camera sat 1.5 m inside the hill since the terrain layer raised the land there (now kept 3 m above).

| Spot | Grass eye | Notes |
|---|---|---|
| 03 river ford | 99.8 | brightness 109 % of bare ground, colour within 12 degrees |
| 03b ford from the bank | 100 | grass 33 % of the land in view |
| 05 switchbacks | 84.6 | camera 24 m up, so little ground is within 80 m (cover 4 %) |
| 06 The Drop | 54.3 | only 2 % of the picture changes (a strip by the wall), too little to judge colour |
| 01, 02 city | no grass in view | town ground, on purpose |

Not done yet: grass is not flattened by the car; the grass edge at 80 m can show as a line on open slopes seen from
above; frame rate on a laptop GPU still unmeasured (about 310,000 grass triangles, all alpha-tested cards).

# Layer 4c: stones and pebbles (Dec 20, 2026)

His yes at 02:05: stones and pebbles, not crowded, not toy-like, near the camera only, kept clear of the road.

- **Stones:** Infinigen `BoulderFactory` (6 boulders, 3.3 million triangles each), cut down in Blender to about 500-600
  triangles with their colour and bumps baked from the full stone into two pictures (`tools/vegetation/bake_rock.py`,
  `vegetation/boulder_*.glb`, `rocks.json`). Each file also holds a 120-370 triangle copy for far stones and pebbles.
  Infinigen's `BlenderRockFactory` needs an add-on from a site this computer can't reach, so it isn't used.
  Infinigen colours its boulders at random (often red sandstone); the game keeps 30 % of that colour, greys the rest and
  pulls it to grey-brown gneiss (tint worked out by `tools/vegetation/make_rock_list.py`).
- **Where (`vegplace.js`):** one chance every 5 m, mostly where rock shows through, on steep earth banks (scree) and
  river gravel, a few on hillside pasture, none on flat fields, sheer faces, town ground, in water, within 4 m of the
  road edge or between the road and its wall. Groups with bare stretches between (two noise layers). Sizes 0.5-1 m,
  some to 2.5 m. About 26 stones per hectare along the road (a rubble field is hundreds). Same stones every lap.
- **Drawing (`vegetation.js`):** full stones within 120 m (cast shadows), light copies to 400 m, pebbles (6-24 cm) within
  60 m on gravel, soil and rock. All worked out per 48 m cell round the camera only. `?rocks=off` hides them,
  `?rockdebug=1` makes them glow red, `?look=x,y` puts a snapshot camera next to a spot.
- **Bugs the snapshots caught:** (1) stones barely showed: only 7 per hectare, sunk 30 % deep and mostly under 0.5 m, so
  the grass hid them (now 26 per hectare, sizes up, sunk 12 %); (2) pebbles read as white specks like litter (stones a shade
  darker, pebbles darker still); (3) a boulder on the ford's verge: stones kept to the road edge only, but the wall can
  stand up to 6 m past it; stones, pebbles and bushes now stay outside the wall, with checks; (4) grass swaying in the
  wind made two snapshots of a spot differ, so snapshots now freeze the wind; (5) up close, a stone on a slope had its
  downhill edge hanging in the air (now each stone sits at the lowest ground under it, at most a third buried).
  (6) up close, black holes in the stones: the bake leaves texels black where its rays missed the full stone (11-38 % of
  each picture); `tools/vegetation/fill_rock_holes.py` fills them from the rock round them, and `make_rock_list.py`
  runs it and measures the tint from the filled picture.
- **Stone eye (`tools/stone_eye.py`):** against the same view with `?rocks=off`: colour (grey-brown, not red or white),
  brightness against the ground under them, spread (scattered, not a rubble field), nothing on the road.

| Spot | Stone eye | Notes |
|---|---|---|
| 03b ford from the bank | 100 | stones as bright as the ground under them (109 %), 0.2 % of the land |
| 04 ridge climb | 100 | 0.6 % of the land, grey-brown |
| 05 switchbacks | 100 | a few stones on the bank, none on the road |
| 07 valley hairpin | 100 | stones darker than the pale dry bank (69 %), still in range |

The stone eye is new and lenient (it checks colour, brightness, spread and the road, not shape); the close-ups were
judged by eye. Not done yet: on the palest steep banks the stones read dark.

## Solid trunks and stones (Dec 20, review fix)
`solids.js` turns the same cell-by-cell placement into circles the car hits: tree trunks (radius of the stem's foot,
0.33-0.6 m in the game) and stones standing 0.4 m or more out of the ground (their body's footprint). Bushes, leaves,
smaller stones and pebbles stay passable. Sizes are measured from the models by `tools/vegetation/solid_sizes.mjs`
(written into trees.json and rocks.json). `track.js` hitSolids: the car's body box against each circle, pushed out,
with an impulse on the car as a rigid body (a square hit stops it, a corner hit spins it, scraping costs speed).
12 cases in the physics bundle (`test/solids.mjs`). Note: today every trunk and stone stands at least 2.3 m past the
walls and rails, so the car can't reach one yet; the collisions are ready for when the walls open.

# Tree loading fix (Dec 20, 2026)

His words after playing: trees "don't render fast enough, not well optimized." Plan and causes:
`game-map/next-layers/4_TREE_LOADING.md` in the project folder. His yes on the call, 08:22.

## What was wrong (measured, `node tools/tree_bench.mjs`)
1. A flat card turned into a full tree only when the camera crossed into the next 48 m cell, instantly:
   cards came within 43 m before they popped.
2. At every crossing every tree and stone buffer was emptied and refilled, all new cells were worked out in that
   one frame, and the whole buffers (sized for the busiest spot, ~8 MB) were uploaded: 88 frames a lap over 8 ms,
   worst 29 ms (on a fast cloud CPU; more on a laptop).
3. Every full tree was drawn in all directions, and again into both sun shadow cascades: up to 2.2 million tree
   triangles a frame on the mountain.
4. Tree and stone files loaded one after another; shaders compiled the first time a tree came into view.

## Now (`vegstream.js`, pure logic shared with the tests; `vegetation.js` draws)
- New cells (trees, stones, pebbles) are worked out nearest first within 1.5 ms a frame; a cell about to be needed
  is always done at once; a big camera jump (snapshot spot, reset) works everything out in one go.
- The far cards are rebuilt once every 24 m of travel. Trees within ~190 m are checked every frame by their real
  distance: a tree coming inside 90 m turns from card into full tree, and back when it leaves past 100 m, dissolving
  over 0.35 s (a fixed screen dither: each pixel shows one or the other, so nothing doubles up or pops). First tried
  as a 90-110 m distance band; the eyes showed the dither pattern on trees standing in that band, so it is timed
  now and no tree stays half-dissolved. Cards thin out over the last 60 m of their 650 m range, so cells coming
  into range don't pop either.
- Full trees out of view are skipped, unless their shadow (from the sun's height and the tree's own height) falls
  into the view. Only full trees within 70 m cast sun shadows.
- Only the used part of each instance buffer is uploaded. Tree and stone files load all at once; every shader is
  built before the first frame (`renderer.compileAsync` in main.js).
- Where trees stand is unchanged (vegplace.js), so the solid trunks and the physics are untouched.

## Before / after (bench, 108 km/h lap, 8 spots; `node tools/tree_bench.mjs`)
| | Before | After |
|---|---|---|
| Frames over 8 ms (tree update) | 88 | 0 |
| Worst tree update | 29 ms | 4.4 ms |
| Closest flat card at more than half strength | 43 m, instant swap | 85 m, mid-dissolve |
| Tree triangles, 8 spots summed (shadow passes included) | 6.44 M | 1.53 M |
| Busiest spot (s 3000): all triangles | 4.55 M | 2.92 M |
| Draw calls, busiest spot | 88 | 97 |
Grass (~360k triangles) and the terrain's shadow passes are now the biggest costs; not touched here.
Tree eye: 05 switchbacks 98.9 before, 98.0 after; 06 The Drop 100 and 100.

## Checks (`test/vegstream.mjs`, in the bundle)
Same trees as the placement rules; at 108 and 220 km/h a tree changes by a dissolve, never a jump; trees inside
90 m are full trees (allowing the dissolve time), back to cards past 100 m; no full tree missing near the car; new
cells spread over frames; only trees within 70 m cast shadows; stopped for a second, no tree is half-dissolved;
trees behind the camera skipped, trees whose shadow falls into the view kept.

## Leaves that stay on with distance (Dec 22)
Susheel's report: cloud sometimes in front of a tree. Cloud is depth-tested and never was in front; the trees lost
their leaves with distance, so cloud showed through a bare crown. `leafcut.js` raises the leaf picture's alpha by its mip
level before the cut-out (Castano 2010, Golus' cheap form) on trees, far cards, grass and the edge plants.
Share of each tree drawn, against its own 15 m value (`tools/headless/bench_trees.mjs`, an 810-line picture):

| Tree | 60 m | 100 m | 149 m before | 149 m now | card 152 m | card 400 m | card 800 m |
|---|---|---|---|---|---|---|---|
| broad_3 | 92 | 93 | 31 | 91 | 96 | 100 | 90 |
| broad_7 | 98 | 98 | 20 | 101 | 108 | 105 | 93 |
| pine_1 | 91 | 91 | 58 | 93 | 96 | 97 | 98 |
| pine_2 | 91 | 90 | 49 | 92 | 103 | 103 | 102 |
| pine_5 | 87 | 87 | 50 | 89 | 103 | 102 | 102 |
| bush_1 | 96 | 99 | 62 | 92 | 92 | 72 | 0 |
| bush_2 | 101 | 95 | 55 | 82 | 92 | 92 | 0 |

`leafK` and `cardK` in trees.json are the measured factors; a new tree needs its own (run the bench). The motion blur
(post.js) also skips sky samples on tree pixels, so a crown is not washed out in a turn.

## Four levels, lighter shadows (Dec 22, the optimization round; its models are replaced by the next section, its distances stand)
- `tools/vegetation/bake_lods.mjs` writes `<id>_lod.glb` for each tree: level 0 is the same tree with every leaf card cut to a tight
  four-cornered shape round its leaves (28 to 61 % of the area, so far fewer empty pixels are worked out), level 1 about half the
  cards and a third of the trunk, level 2 a third and a quarter, the cards larger so the crown hides as much as before.
- vegstream.js LEVELS: 32, 100 and 150 m, with 5, 10 and 30 m of room on the way out. Any change is the same 0.8 s dissolve.
- Each view draws only the trees in it (cull.js). Leaves throw their shadow from level 1, the far shadow map from level 2, out to
  70 m as before (150 m was tried: the summit's hillside went dark).
- `tools/headless/tree_levels.mjs` draws every tree's levels side by side at real screen size.

# The trees close up (Dec 22, 2026)
Susheel's yes to "the leaves are big and flat, so they look cut out of paper". Everything is in `tools/vegetation/trees2`.

**What gave them away.** (1) A twig picture had about 25 leaves of 25 cm; a real branch end has a hundred of 5 to 15 cm. (2) Every leaf on a
card faced one way, the way of a ball round the crown, so none caught the light. (3) No depth: the inside of a crown was as bright as its rim, and
every leaf toward the sun glowed, in shadow too. (4) Stems cut off flat where the crown began, limbs floating in the air. (5) Bark of 256 points
a metre and a half wide, with no relief.

**What is there now**
- **Leaves** (`sprays.py`): each leaf is modelled (bent, folded, veined), hung on a branching twig, photographed from above and from the side, colour and
  facing. Four pictures for each broadleaf and the pine, two for each shrub, one 2048 sheet for all. Pine needles are single needles.
- **Trees** (`grow.py`): grown to the old crowns (`crowns.json`), so height, spread and place are as before. Wood joins every twig to the stem.
- **Light** (`addLeafLight` in vegetation.js): each leaf is lit on the side you see, or glows with the sun behind it, inside the sun's own sum, so a shaded
  leaf doesn't glow. `_AO` is the open sky each spot sees through the crown, `NORMAL` the side it comes from, both worked out in `grow.py`.
- **Bark** (`bark.py`, `addBark`): pine plates and broadleaf ridges with relief; moss low down and to the north, lichen, each tree its own tone.
- **Far off** (`pgMany`): a point of the picture that holds many leaves is lit as many, not as one side of a card; without it a branch end 20 to 60 m
  off lit up or went dark as one big leaf.
- **Deep in the crown** the sun is dimmed by `_AO` too, because the shadow model is rough and there is none past 70 m. The far cards carry the same shade in
  their colour picture (`cards.mjs`), let less light through (`LEAF.whole`, none through wood) and have no shine, so a tree keeps its brightness when it turns into
  a card: within 5 % with the sun beside or behind you, a little darker against the sun. Compare them with `tree_look.mjs`, LEVEL 2 and 3, at AZ 0.08, 0.35 and 0.5.
- **Shadows**: a model of its own (`<id>_shade`, 120 to 560 triangles) that stops as much sun as the old tree. The full crown's shadow turned the jungle dark
  and took the spots of sun off the road.
- **Gaps** (`leafcut.js`): a far leaf picture covers part of a pixel (`leafSoft`) instead of closing to a solid paddle; a branch end seen along
  its edge fades out (`PG_FACING`), or it shows as streaks.

**Share of each tree drawn, against 15 m** (`bench_trees.mjs`):

| Tree | 30 m | 60 m | 100 m | 149 m | card 152 m | card 400 m |
|---|---|---|---|---|---|---|
| broad_3 | 93 | 88 | 86 | 82 | 91 | 86 |
| broad_7 | 97 | 98 | 93 | 87 | 108 | 104 |
| pine_1 | 96 | 95 | 91 | 85 | 108 | 105 |
| pine_2 | 98 | 97 | 93 | 86 | 110 | 107 |
| pine_5 | 93 | 89 | 85 | 79 | 100 | 98 |
| bush_2 | 98 | 101 | 96 | 86 | 96 | 98 |

**Cost** (High, 1424 x 695, against the game just before): jungle 12.30 to 11.23 million triangles, climb 7.53 to 7.08, nowhere more; textures 37 MB
less, download 5 MB less, the same 100 shaders and at most 15 pictures in a material; fully lit pixels in the jungle 3.7 to 4.1.

**Tried and taken back**: denser leaf pictures (from 14 m a branch end closed into one big paddle, the old paper look again); all branch ends lying flat
(streaks at eye level, so half now turn their face outward); a stem to the top of a broadleaf (a pole through the crown);
the cut-out in the colour picture's own file: a browser's canvas turns empty points black there, so far leaves got dark rims, which the headless tools don't show.
The cut-out is a file of its own now (`leaves_cut.webp`, `cards_cut.webp`), checked in a real Chromium.
**Left**: grass tufts in deep shade are near black; that is grass.js.

# Real trees, clouds and grass on every road (Dec 25, 2026)

His yes to doing the trees, the clouds and the grass next, on Low too. Built from photos looked at first (sal forest in Purulia and Bardia, chir pine, hill cumulus over Nepal), none of them in the game.
- Trees: new branch ends, crowns and barks (`tools/vegetation/trees2/README.md`). As many triangles as before, one bark picture pair more.
- Pines: straight to a point, limbs in whorls with sky between, thin shoots of long needles (chir and blue pine photos). A first try with round pads of needles read as a leaf tree and was taken back. Needles let little light through (`through` in trees.json) and their specks are long and thin (`grain`).
- Second and third level: hung with boughs (`far` pictures of `sprays.py`), five branch ends on one limb with real gaps, instead of one branch end blown up. Same cards and triangles; no loose dark clumps with sky between any more. The bushes' and boughs' pictures are an eighth of the sheet wide, so the sheet stayed as large.
- Bushes under trees: never less than 0.45 of the open sky's light (`worldlight.js`, PG_FACING), or they went black.
- Far trees: `leafcut.js` breaks a small copy of a leaf picture into specks two pixels wide, fixed on the tree. Moving, a frame changes as much as it did before (measured on the climb and in the jungle).
- Grass: `tools/vegetation/make_grass.py`, as many clumps as before.
- Clouds: `clouds.js` cloudAt, as many reads as before.
- Dirt road: `litepaint.js` NET_PAINT, kind 5.
