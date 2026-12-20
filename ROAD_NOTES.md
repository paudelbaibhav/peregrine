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

## Eyes (final shots)
Road eye (`tools/road/road_eye.py`): river ford 97, alley 91, valley hairpin 85, the drop 80; mean 88.
What it caught and what I changed: yellow lines washed out to cream in full sun (paint made a deeper yellow),
gravel too bright (darkened), alley slabs too plain (finer grain), wheel paths showing as hard stripes (softened).
Still open: the yellow lines read faint from the chase camera, worst looking into the sun (line check 25 and 0);
the alley slabs could use more detail (69). Tone, seams and shimmer score 89-100 everywhere.
