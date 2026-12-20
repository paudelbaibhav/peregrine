# Layer 5: the road (Dec 20, 2026)

Plan and research: `game-map/road/PLAN.md` in the project folder. Built after his yes ("proceed to everything").
Nothing here changes how the road drives: grip, width and the wall line still come from `track.js`.

## What each part looks like
| Part | Road | Shoulders | Edges |
|---|---|---|---|
| City | herringbone brick (his Poly Haven Herringbone Pavement 02, re-coloured to dusty Bhaktapur brick); stone slabs in the alley (T16-T17) | stone kerb and a darker gutter | brick wall on a stone plinth with a stone cap (stand-in for houses) |
| River | grey packed gravel (Ganges River Pebbles over Sandy Gravel 02, greyed), two flattened ruts; wet dark stones at the ford | loose gravel | dry-stone walls; gabions (stones in wire cages) on the ford and 25 m either side |
| Mountain | asphalt baked in Blender, yellow edge lines, yellow 3 m dash / 5 m gap centre line, worn patches, soft wheel paths | loose gravel, dust blown onto the road edge | galvanised W-beam with black-and-white panels on white posts with a black band where the land falls away; concrete wall with set-in river stones where the hill rises; stone parapets on the outside of T7, T8, T14 |

Asphalt meets gravel in T3 with a ragged edge, not a straight blend. Which side is a drop: the land 25 m past the
wall compared with the road edge (more than 2.5 m higher = hill side), runs shorter than 40 m tidied away.

## Files
- `road.js`: what goes where (`roadPlan`), the painted ribbon (`buildRoadSurface`), the edges and posts (`buildEdges`). No three.js.
- `roadmat.js`: the two shaders (road, edges) and the instanced posts. `?road=grey` shows the old grey road; `?roaddebug=1` colours the surfaces.
- `road/`: six texture sets, same packing as the terrain grounds. Remade by `tools/road/make_road_textures.py` (Blender as a Python module).
- `blender/peregrine_terrain/roads.py`: the Blender recipes for asphalt, slabs and brick wall.
- `test/road.mjs`: physics bundle cases 90-98. `tools/road/road_eye.py`: the road eye (needs `PASSES=road` snapshots).

## Notes
- His "Stone Alley 02" download is a Poly Haven sky picture (HDRI), not a ground texture, so the alley slabs are baked in Blender.
- Poly Haven is still blocked from my cloud machine; everything photo-based came from the packs he downloaded.
- 3 draw calls for the whole lap's road, edges and posts; about 217k triangles in all (only part is on screen).
- Not done (later layers, on purpose): car-made skid marks, signs, knock-over props, rumble strips (his call), texture compression (an install).

## Dec 20 changes (his drive feedback and his new sets)
- **Patches, not bands:** each surface is now drawn from several sets that blend in random patches (a few metres to
  about 20 m) and fade into each other, so no stretch repeats. Asphalt: our baked asphalt, asphalt_02 (fresh, a few
  cracks), asphalt_04 (sun-faded), worn_asphalt. City brick: herringbone, floor_klinkers_01, recycled_brick_floor.
  Alley: our slabs, slate_floor_03. River gravel: our packed gravel, coral_gravel (rocky, gathers at the edges),
  gravel_floor (fine, gathers in the tyre tracks), gravel_ground_01. Each set keeps its look, but its colour is
  pulled part of the way toward its surface's own, so a patch reads as the same road worn differently.
  Packed by `tools/road/make_road_textures.py` (VARIANTS) as WebP; the zips are out of the repo, the 2K sources
  are in the project folder (game-map/textures-2k).
- **No pale strip:** the shoulders beside the asphalt and the gravel are now the road's own surface up to the rail.
- **Banners:** retaining walls, hairpin parapets, dry-stone walls and gabions are drawn as racing banners with the
  game's name (8 m printed panels, chequered strips). Same wall line, so the collision is the one the car always had.
  The metal crash rails and the city's walls stay.
- **Ruts** painted where the physics has them (0.8 m either side of the centre), see SURFACE_NOTES.md.
