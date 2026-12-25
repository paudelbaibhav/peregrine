# Growing the trees
From nothing to the game, in order. Needs Python with `bpy` 5.3.1, numpy, scipy, Pillow, and Node with `gl@9.0.0-rc.10` and `@napi-rs/canvas` in a folder outside the repo (GLENV).

1. `python -I sprays.py W/sp 512 [kind]` the leaf pictures, one kind a process, about a minute each
2. `python bark.py W/bk` two barks (15 s)
3. `PY=<python> GLENV=<folder> sh make.sh W` puts the leaf sheet together, grows the eight trees, pictures them for the far cards, copies all to `vegetation/` and updates `trees.json` (50 s)
4. `node tools/vegetation/solid_sizes.mjs` the stems the car can hit
5. `bench_trees.mjs` (each tree's `leafK` and `cardK`), `tree_levels.mjs`, `tree_look.mjs` in `tools/headless`; then the full game

A new kind: its leaf in `SP` (sprays.py; the sheet has 16 places, all taken, so give `grid` another row), its shape in `TREES` (grow.py), its crown in `crowns.json`, a line in `trees.json`.

No Blender at hand: `python3 again.py W` fills the work folder from the game's own pictures instead of steps 1 and 2 (checked Dec 25: it grows broad_3 again with 8,896 triangles against 8,898). The sal tree (`sal_1`, Dec 25, for the jungle in the south) was made that way.
