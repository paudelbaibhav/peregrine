# Peregrine Terrain (Blender add-on)

Builds the land round the Peregrine track in Blender and bakes it for the browser game. The road never changes:
its heights come from the game and go back untouched (checked by `test/terrain.mjs`).

## What it stands on
- **A.N.T. Landscape** (Blender's own free add-on, GPL): makes one land shape per terrain type and erodes the river
  and mountain ones with its eroder, which also leaves maps of where scree slid and water ran. We use those maps to
  put rock and wet soil where erosion would.
- **Blender's built-in texture nodes** (Noise, Voronoi, all in 4D): the five grounds are procedural materials, so no
  texture packs. Baked through a 4D torus, each texture tiles with no seam.
- **Our part**: draggable zones, the road and river carving (the game's own rule), which ground goes where, the bake.

## Install (Blender 4.2 or newer)
1. Edit > Preferences > Get Extensions: search **A.N.T. Landscape**, install it.
2. Zip the `peregrine_terrain` folder, then Edit > Preferences > Add-ons > Install from Disk, pick the zip.
3. In the game folder run `node tools/export_terrain_fields.mjs` (writes `terrain/src/`).

## Use (3D View, N panel > Peregrine)
1. **Load track**: point "Track data" at `terrain/src/`. Draws the road and river lines and puts zones along the lap.
2. **Zones**: empties with a circle. Drag them, scale them (bigger circle = wider reach), copy them (Shift+D), delete
   them. Type and strength are in Object properties > Custom Properties. Add new ones at the 3D cursor with the
   City / River / Mountain buttons.
3. **Make land shapes (A.N.T.)**: one A.N.T. landscape per type, kept under the world. Change any of them in A.N.T.'s
   own panel (Landscape > Regenerate) for a different look, or change the presets at the top of `core.py`.
4. **Build terrain**: the land as a mesh with the five grounds painted on it (render it in Cycles to look).
5. **Bake for game**: point "Game terrain" at the game's `terrain/` folder. Writes heights, two ground maps and the
   five texture sets. Reload the game page.

Headless, the same steps: `blender -b -P tools/build_terrain.py -- --save terrain/src/terrain.blend`

## Terrain types (presets in `core.py`)
| Type | Land | How high | How fast it rises from the road | Erosion |
|---|---|---|---|---|
| city | A.N.T. Hetero Terrain, gentle | 9 m | over 140 m | none |
| river | A.N.T. Hybrid Multifractal, rolling | 24 m | over 120 m | 2 passes |
| mountain | A.N.T. Ridged Multifractal | 80 m | over 90 m (steep cut banks) | 4 passes |

## Grounds
grass (dry olive, late November), soil (Kathmandu red-brown), rock (grey gneiss), gravel (river stones),
city (dusty ground with brick and tile bits). Which goes where: rock on the steepest slopes and where scree slid,
bare soil on steep earth banks, worn shoulders and water channels, gravel along the river, city ground near the
road in the town, grass everywhere else. Real albedos (all under 0.8, Open Blend Eye rule 12).
