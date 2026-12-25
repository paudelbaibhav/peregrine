# Growing the trees
From nothing to the game, in order. Needs Python with numpy and Pillow, and Node with `gl` and `@napi-rs/canvas` in a folder outside the repo (GLENV). No Blender any more.

1. `python3 sprays.py W/sp 512 [kind]` the leaf pictures: branch ends of leaves in clusters, modelled here, photographed by `shoot.mjs` (30 s a kind). Each tree has three close ones and three `far` ones: a whole bough, which the tree wears at its second and third level
2. `python3 barks.py <folder with the Poly Haven scans> W/bk` three barks from scans: sal (bark_willow_02), broadleaf (japanese_camphor_bark), pine (pine_bark)
   `python3 crowns.py` the crowns' shapes: heaps of round clumps with hollows between (broadleaf), a long narrow one (sal), a straight stem with whorls of limbs that get shorter to a point (pines: never round pads, they read as a leaf tree)
3. `PY=<python> GLENV=<folder> sh make.sh W` puts the leaf sheet together, grows the eight trees, pictures them for the far cards, copies all to `vegetation/` and updates `trees.json` (50 s)
4. `node tools/vegetation/solid_sizes.mjs` the stems the car can hit
5. `bench_trees.mjs` (each tree's `leafK` and `cardK`), `tree_levels.mjs`, `tree_look.mjs` in `tools/headless`; then the full game

A new kind: its leaf in `SP` (sprays.py; the sheet is full: 12 large places for branch ends, 16 small ones for boughs and bushes), its shape in `TREES` (grow.py), its crown in `crowns.json`, a line in `trees.json`.

What makes a crown real from the road (Dec 25): far levels hung with whole boughs drawn with their gaps, never with one branch end blown up (that left loose dark clumps with sky between); leaves in clusters with dark gaps, never single fans; far trees broken into specks of leaf and shade (`leafcut.js`), or each branch end reads as a flat paddle; the far card as bright as the level before it from every side of the sun (tree_look.mjs LEVEL=2 against LEVEL=3).
