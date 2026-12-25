# Layer 3: the land and its grounds (Dec 19, 2026)

Baibhav's direction: don't code the terrain and then colour it; use free Blender add-ons and terrain textures, and
make our own terrain add-on on top so terrain can be shaped by dragging and different types made easily.

## What was picked, and why
| Need | Pick | Why |
|---|---|---|
| Land shapes | **A.N.T. Landscape** (Blender's own free add-on, GPL) | Official, generator not an asset pack (Open Blend Eye rule 1), many noise types, works in Blender 5.3.1 (tested). |
| Erosion | **A.N.T.'s eroder** (ErosionR) | Comes with it, runs on a CPU, and leaves maps of where scree slid and water ran, which place rock and wet soil. |
| Better erosion later | Hydra (free, MIT, GPU) | Needs a graphics card (OpenGL), so it waits for the Legion. Not used yet. |
| Textures | **Made in Blender** from built-in Noise and Voronoi nodes, baked | Poly Haven and ambientCG are blocked from this cloud machine (and Open Blend Eye counted photo textures as other people's assets). The add-on can take free photo textures later. |
| Our add-on | **Peregrine Terrain** (`blender/peregrine_terrain/`) | Zones to drag, land blend, the road carved by the game's own rule, which ground goes where, the bake. |

## How the road stays exactly the same
The game writes what the road and the river decide about the ground on the terrain grids
(`tools/export_terrain_fields.mjs`). Blender adds only the land on top, with the same rule the game used
(`trackmesh.js` combine, ported to `core.py`). `test/terrain.mjs` (in the physics bundle) checks the baked ground
under and beside the road against the game's own to the centimetre (worst 0.01 cm).

## Terrain types
city: gentle, 9 m, rises over 140 m. river: rolling, 24 m, over 120 m, 2 erosion passes. mountain: ridged, 80 m, over
90 m (steep cut banks by the road, the "tricky" mountain section), 4 passes. North of the loop's highest point the land
is kept below it, so the Himalayas stay in sight from the top.

## The five grounds (linear albedo, all under 0.8)
grass ~0.06-0.1 (dry olive, late November), soil ~0.1 (Kathmandu red-brown, cracks, pebbles), rock ~0.1 (grey gneiss),
gravel ~0.15 (river stones, each stone its own colour), city ground ~0.13 (dust with brick and tile bits).
Rock on slopes over about 40 degrees and where scree slid; bare soil on steep earth banks (over 34 degrees), worn road
shoulders and water channels; gravel along the river and the river part's shoulders; town ground within ~120 m of the
city road; farm plots (rotated grid of 42 x 28 m fields with grass bunds) further out in the city zone; grass elsewhere.

## In the game (`terrain.js`)
One standard three.js material (sun, shadows, sky light and haze all still work), its colour, roughness and bumps
replaced by: five ground texture arrays (1024 px, colour+roughness and normal+height+AO), two ground maps at 2 m a
pixel, height-aware blending, Inigo Quilez's texture-repetition method 3 (two offset reads chosen by noise) so no
grid repeat, a slow colour drift, wet ground by the river and darker hollows. Heights: 4 m grid near the track,
16 m out to the edges (same as before). Bake size about 12 MB.

## What my look and the eyes caught, and the fixes
1. Rock read near white and covered every cut bank: darker rock (real grey rock ~0.1-0.2), rock only on the steepest.
2. Grid lines (plaid) on slopes: hollows were measured on a resampled grid; now on each terrain grid itself.
3. Hills looked like red badlands: bare-soil banks only over 34 degrees.
4. Town ground ended in blocky steps; farm fields looked like camouflage: town edge from the smooth wall distance,
   fields as plots with bunds.
5. A hill hid the Himalayas from the top of the loop: land north of the top kept below it.
6. Ground eye counted the grey road as ground: new `?pass=ground` mask (land white, all else black).

## Eyes
- Light eye (layer 2's): mean 93.2 on the re-shot spots (was 86.8 with grey hills; "pale grey hills too bright" is gone,
  land mean about 0.5 instead of 0.7).
- Ground eye (new, `tools/ground_eye.py`, Open Blend Eye's missing tiling check plus detail, variety, palette),
  final shots: ford bank 78, switchbacks 82, Himalaya view 85, ground from above 68 (repeat 96: no grid repeat),
  valley hairpin 58, ridge climb 35, overview 22; mean 61. The low ones all look into the afternoon sun or down
  from 1 km: the light layer's sun glow in the haze washes the land's colour out (saturation 0.07). That's layer 2's
  look, left as it is here (one layer at a time); worth a look when the light is next tuned.
- Known small things: the bare soil's crack pattern reads a little large on far sunlit slopes; a faint light smear
  shows in the straight-down view.

## Not done here (later layers, on purpose)
Road and verge surfaces are still grey; river water is still a grey ribbon; no trees, grass blades, rocks or
buildings; frame rate not measured on a real laptop GPU yet (this machine renders on the CPU).

## Review fixes (Dec 20)
- Rock ground read as drawn tiles: its cracks were Voronoi cell outlines. New recipe (grounds.py build_rock): warped
  noise only, a few long joints and hairline cracks that wander and die out (where a noise crosses its middle value),
  slab shading, iron stains, lichen. Re-bake just the grounds with `tools/bake_grounds.py -- rock` (no land rebuild).
  New eye check: `python3 tools/ground_eye.py --textures terrain/` counts closed crack cells per tile (old rock 3 -> 60,
  new rock 0 -> 100). He prefers real photo textures; Poly Haven and ambientCG are blocked from the cloud machine, so
  he downloads them (Rocky Terrain 02 first).
- The dark patch on the hill at the valley hairpin is not a shadow fault: a steep face of dark soil and rock turned
  away from the sun, in a ridge's shadow (checked by tracing rays on the height map). Sky light raised 0.4 -> 0.6
  (it gave 6:1 sun to shade on flat ground, meant 4:1) and the ground's bounce light set right (light.js); the patch
  lightens a little but stays dark, because the soil and rock there are darker than real ground (about 0.1 against
  0.2-0.3). Real photo textures, with real colours, are the fix for that.
- Then his Poly Haven packs arrived (CC0). The five grounds are now photo textures, made by tools from the packs at 2K
  and put in the game at 1024 like before: rock = Rocky Terrain 03, steep banks = Mountainside, grass = Aerial Grass
  Rock, river gravel = Ganges River Pebbles, town ground = Herringbone Pavement 02 (tile sizes in terrain.json). The
  2K colour, normal and roughness files are in the project folder (game-map/textures-2k), not in the repo; the 4K
  packs are on the side branch claude/textures-raw. Aerial Rocks 02 and Sandy Gravel 02 have no slot yet (river
  bank, river road: the road layer). Stone Alley 02 came as one .exr, which is a sky picture (HDRI), not a ground.
  The hairpin hill now reads as a shaded hillside. Known: on near-vertical cut faces the rock stretches (the ground is
  mapped from above; a three-way projection fixes that later).

## The hills (Dec 22)
The fault, in Claude's own list that day: smooth mounds with smeared ground, in need of real rock, bushes and grass. What it was: the 16 m far land was drawn on underneath and came up
through the cut valleys as round mounds; the soil photo has stretched, torn edges of its own; and a 4 m grid holds no gully or ledge.
- **Shape** (`tools/edges/carve_hills.mjs`, 20 s, `terrain/hills.png`): water runs down the land and cuts (stream power, solved uphill in one go), soil creeps
  and rounds, hard beds of rock stay out as ledges with loose stones under them. A mask keeps it at exactly zero on roads, verges, open ground, fields,
  houses, city and river (tests 420, 421). Hills in front of the big views may only go down.
- **Mesh** (`hills.js` hillMesh): 4, 2 or 1 m by how far the shape is from the road (`CARVE.see`: 5 mm for each metre), the points between put exactly on
  it, so `ground.height` is what you see. 505,000 triangles for the whole map (it was 336,000).
- **Ground** (`terrain.js`): rock where a bed comes out or it is over about 55 degrees, stones under ledges, torn earth on steep sunny spurs, straw on the
  spurs, green in the gullies; painted from the side on steep land, so nothing runs down it in smears. Past 100 m dark dots carry the scrub on.
- **Plants**: `hillGround` in `hills.js` is the same rule for the grass (`grass.js`), the trees and the scrub (`vegplace.js` SCRUB). Bushes 5 to 135 m from the road.
- **Light**: grass in the shade keeps its own colour (it went black, or glowed blue); under trees on a slope light comes in from the valley side (`worldlight.js`).
- **shape_land.mjs**: no more spikes, square cliffs or trenches behind the rails, steep cuts slide to a natural slope, and the fine land's rim eases onto the far land.

**Dec 25: the land is wider now.** What this page says holds for the first land, kept in `tools/world/base/`. Around it stands land made by `tools/world/make_land.py`, on a 4 m grid cut to few triangles (`landgrid.js`): [WORLD_ROADS_NOTES](WORLD_ROADS_NOTES.md).
