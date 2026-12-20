# Layer 6: the city's houses (Dec 20, 2026)

His asks (calls, Dec 20): no walls in the city, "completely house"; houses thinning out "more houses to less houses"
before the mountain asphalt; roofs alternated "one brown and two red"; 2000s Kathmandu/Bhaktapur Durbar Square vibe;
castle_brick_broken for old crumbling walls, wood_inlaid_stone_wall for temple bases, worn planks for doors, dark
wood for carved windows. Plan and research: `game-map/next-layers/1_CITY_BUILDINGS.md` in the project folder.

## What's there
- **12 Newari houses** made in Blender (`tools/houses/make_house_kit.py`): 2-4 storeys, 4.4-8 m wide; stone step,
  brick walls, wooden floor beams with a carved frieze, lattice windows (tikijhya) with eared lintels, a projecting
  bay window (sanjhyal) or a three-part window, plank doors, shops open (dark room, plank counter) or shuttered, tile
  roofs with deep eaves on carved struts. Two are 2000s concrete houses: flat roof, parapet, black water tank.
- **The lattice** is modelled slat by slat and baked to a tile (colour, normal, cut-out), so a window is two
  triangles that still look carved.
- **Two pagodas** in the temple square (3 tiers and 2 tiers) on stepped brick plinths, carved doorways, struts,
  gilded finials, each on a raised brick platform on the inside of the square's bends.
- **Placement** (`houses.js`): street houses with their step on the city's wall line, chosen to fit each bend (the
  front never crosses the line, stands at most ~20 cm behind it); none in the first 25 m of the city, thinning in
  over 170 m (gaps and lower houses), full in the core. Up to 3 rows behind each street house across narrow lanes
  (fewer toward the ends), on the land under them. Wall: mostly dark brick, some old crumbling brick, some painted
  2000s plaster (whitewash, cream, ochre, pink, sky blue). Roofs: every third brown, the rest red.
- **Edges** (`road.js`): where a house stands there is no extra wall; where the houses thin out the barrier of the
  road beyond the city carries on (banner toward the river, rail toward the mountain); the temple square and the
  4 city curve signs get a 45 cm brick platform on the wall line.
- **Drawing** (`housemat.js`): one material for the whole city, one texture array (`houses/tex/`, packed by
  `tools/houses/pack_house_textures.py` from his Poly Haven 2K sets, sources in the project folder
  game-map/textures-2k). Houses merged into ~46 blocks of street, each near (full) and far (walls, roof, flat
  windows) swapped at 170 m. About 256k triangles in full detail in all, only part on screen.
- **Camera**: `houses.solid(x, y, z)` is registered with camera.js, so the chase camera stops short of a house.

## Tools
- `tools/houses/make_house_kit.py` (bpy 5.3.1): lattice bake + houses + temples -> `houses/houses.glb`, `houses/houses.json`
- `tools/houses/pack_house_textures.py`: the texture array (`houses/tex/*.webp`, `layers.json`); `[layer ...]` to redo some
- `tools/houses/preview_kit.py`: a Cycles render of a row of houses, to look at the kit before the game
- `tools/houses/house_eye.py`: the house eye (palette, openings, detail, skyline, tone), on `PASSES=houses` snapshots
- views 13-18 in `views.js`; `?houses=off` brings back the old stand-in walls

## Not done (later, his call)
- Houses' insides, people, shop goods, signs and wires on the fronts; a tall 5-tier landmark (Nyatapola); a stone
  shikhara; temple roof tiers are plain tiles (no metal edging or bells).
- 4K textures in the polish pass.
- His polish ask (call, Dec 20 10:09): houses set back from the road so he does not crash into them, varied wooden
  fences and some front gardens, not every house straight up at the road edge. The collision line would then
  carry the fence (a new edge kind on the wall line, like the platform), and housePlan places each front at the
  wall line plus its lot setback (one number per house).
