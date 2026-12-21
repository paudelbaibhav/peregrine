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

## Step 1 of the city plan: 4K textures (Dec 21, 2026)
- His Poly Haven 4K sets are in `4k/` as zips (diff, nor_gl, rough). `pack_house_textures.py` reads them straight from
  the zips and packs each layer at **2048** (was 1024 from the 2K sets). The brown roof's set (clay_roof_tiles) was
  not in the push: that layer keeps its old 1024 set scaled up until the zip arrives, then rerun the script. The
  lattice keeps its 1024 Blender bake, scaled up.
- Height is now integrated from each set's normal map (Frankot-Chellappa by FFT), not guessed from colour (light mortar
  used to read as raised). AO comes from that height. Download: about 38 MB of house textures (was 16 MB).
- **In the browser** (`housemat.js`): the webps are squeezed on load into GPU-compressed arrays by `bcpack.js` on worker
  threads (`bcworker.js`): colour + roughness as BC3, normal as BC5, height + AO as a plain two-channel 1024 array.
  About 180 MB of graphics memory with mips (1024 uncompressed was about 145 MB; 2048 uncompressed would be about
  580 MB). About 5 s on the 4-core cloud machine, less on a laptop. Where the card lacks S3TC or RGTC (most phones)
  or with `?housetex=1024`, colour and normal drop to plain 1024 as before.
- **Surface** (`SURFACE` in housemat.js): parallax occlusion on the height within 10-24 m of the camera (brick joints,
  tile laps, stone sink in; relief per layer in layers.json `depth`, 0.4 cm plaster to 3 cm old brick [estimates]);
  each house's wall and roof start their texture at their own offset; a slow world-space wobble in brightness and
  roughness breaks the repeat along long walls.
- View `14b_wall_close`: a wall from 2-3 m at a slant, to compare texture detail. `test/bcpack.mjs`: the compression's
  error and speed.

## Tools
- `tools/houses/make_house_kit.py` (bpy 5.3.1): lattice bake + houses + temples -> `houses/houses.glb`, `houses/houses.json`
- `tools/houses/pack_house_textures.py`: the texture array (`houses/tex/*.webp`, `layers.json`); `[layer ...]` to redo some
- `tools/houses/preview_kit.py`: a Cycles render of a row of houses, to look at the kit before the game
- `tools/houses/house_eye.py`: the house eye (palette, openings, detail, skyline, tone), on `PASSES=houses` snapshots
- views 13-18 in `views.js`; `?houses=off` brings back the old stand-in walls

## Not done (later, his call)
- Houses' insides, people, shop goods, signs and wires on the fronts; a tall 5-tier landmark (Nyatapola); a stone
  shikhara; temple roof tiers are plain tiles (no metal edging or bells).
- His polish ask (call, Dec 20 10:09): houses set back from the road so he does not crash into them, varied wooden
  fences and some front gardens, not every house straight up at the road edge. The collision line would then
  carry the fence (a new edge kind on the wall line, like the platform), and housePlan places each front at the
  wall line plus its lot setback (one number per house).
