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
  the zips and packs each layer at **2048** (was 1024 from the 2K sets). The brown roof's set (clay_roof_tiles) came
  with batch A of the whole-map plan and is now packed at 2048 too. The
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

## Steps 2-5 of the city plan (Dec 21, 2026)
- **Front yards** (`track.js` YARDS, `wallOf`): each side of a city street has its own wall line (`wallL`, `wallR`): the
  house fronts stand 0 to 3.4 m back from the old line, a few plots (34 m) at a time, with a step of about a metre
  between two depths. None in the alley, the temple square, the city's first and last 60 m, or where a yard would reach
  toward another street. The car can drive into a yard (loose ground, like the verge, carrying on from the road at its
  lean) and hits the house it sees; the step between two depths is the side of a house, and the wall contact meets it
  at its own angle. Where a house can't straddle a step, a compound wall closes the gap (`road.js`
  'compound', built in `citywalls.js`). The baked terrain keeps the old line (the yards are drawn as the verge on top of it).
- **Irregular houses** (`make_house_kit.py` generate_variants, kit.json `generate`): 32 generated houses besides the 12
  hand-made ones: their own storey heights; per floor a lattice row, a bay window, a three-part window, a wooden or a
  concrete balcony; old brick houses built on with one or two concrete storeys (slot U: painted render); 2000s houses
  with upper floors jutting 0.5-0.9 m, stair rooms and column stubs with their bars on the roof; tiled roofs of their own
  pitch and eave, some sagging, some with the gable to the street; doors and windows off centre. 278k triangles near.
- **Wear** (`housemat.js` SURFACE.wear): grime up the foot of the walls, rain streaks, faded paint, render fallen off
  showing old brick, lichen on old tiles, all from world-space noise.
- **Street props** (`props.js`, `propsmat.js`): pots by the doors and in rows in the potters' yards, doko baskets,
  crates, firewood, low fences along yard fronts; poles with cables, shop signs (invented names, Nepali and English),
  washing on flat roofs. Reachable props break: an impulse as a free body of their own mass (a pot costs about half a
  km/h at 60 km/h), pieces fly and lie where they land, dust; they come back after 45 s once the car is 90 m away.
  `?props=off` leaves them out. Drawn in 60 m cells within 170 m of the camera.
- Tests: houses.mjs 124b (the side of the next house stops the car), props.mjs 330-335.

## The small walls between the houses (Dec 23, 2026)
Susheel, with a photo from the driver's seat: the city has "an old vibe", but the small walls are "all same full new textured ... so unfitting and unnatural ...
this single thin wall is just thin paper". They were right: 51 compound walls (`road.js` 'compound') were one flat sheet swept along the wall line, 1.66 m
high everywhere, all with one clean 512-pixel brick picture that nothing else used. And at 9 more places two houses didn't quite meet (the plan counts whole
metres), so 1 to 4 m of the line the car hits stood open. `citywalls.js` now builds all 60, and the brick faces and edge stones of the temple square's and the
signs' low platforms.
- **How real ones are built:** two skins of small fired bricks (21 x 10.5 x 5 cm, world-housing.net report 103) in mud mortar round a rubble core; the
  mortar washes out of the joints and moss moves in, bricks bleach and scorch unevenly, holes stay open (photo: Changunarayan, Bhaktapur, 1999, by LBM1948 on
  Wikimedia Commons; looked at, not used). Tops are closed with tiles, bricks on edge or lime, or have gone.
- **Shape** (`CITYWALL`): 34 to 44 cm thick, 1.3 to 2 m high, often on a stone foot; each stretch of about 5 m its own builder: height, brick (the picture and
  shade of the house beside it), lean, plaster, moss and one of four tops: `gone` (fallen in, single bricks left, some lying at the foot), `edge`, `tiles`, `lime`.
  Hardly ever the same top twice in a row. The wall runs on into the houses at both ends.
- **Surface** (`housemat.js` SURFACE.walls; hsLook z 2 = wall, 3 = one plain brick, lump of mud or lime): the houses' own brick pictures with joints washed
  out, lime plaster left in patches with a shadow under its broken edge, damp from the street with a rim of salt, black growth under the top, moss in the joints.
- **The car:** nothing moved. The bricks begin 2 to 10 cm behind the wall line, all thickness goes back from it, fallen bricks lie within 31 cm of it, where no wheel comes.
- **Cost:** merged into the houses' 60 m blocks, so no draw, no picture and no shader of their own; 84,000 triangles for all of them close up (7,000 past 170 m).
  They take 9 MB on the card; the old walls' two pictures (2.7 MB) are no longer loaded. Tests: `test/citywalls.mjs` 500 to 505.
- Left open: up to 0.9 m between a fence or a platform and the next house, half a car's width.

## Windows, doors and shops (Dec 22, 2026)
Susheel's yes to the coordinator's list: "City windows: many are plain black holes. Glass, curtains and a bit of room behind them would bring
the houses to life." What it was: windows on concrete floors, balcony doors and the strips over the shops were one flat black sheet, and the "open"
shops had never been open (the wall ran across in front of their dark room, so you saw brick). Walls, roofs, layout and paving are unchanged (test 380).
- **The kit** (`make_house_kit.py`): each opening is written down in `houses.json` ("openings": kind, corner, direction, size) and cut
  into the wall for real, with 10 to 16 cm deep sides (`Mesh.opening`, `front`, `cut`). Lattices, lintels and frames of old windows are as they were.
- **What is in them** (`windows.js`, plain numbers): every house decides for itself from its spot on the map (`choose`), so no two are the same and every
  computer shows the same street. Concrete floors: glazed frames (a leaf open now and then), iron grilles, painted board shutters open or shut. Old
  floors: the lattice as before, now with a dim room or a cloth behind it; maize and chillies hung under the eaves (it is November), shawls over the
  balcony rails, marigolds over doors. Shops: about two in three open, boards stacked aside or steel rolled up, goods on the step; the rest shut
  with boards or a painted steel shutter. Eight trades, the same eight as the signs (`shopOf`, `setTrades`: neighbours differ; `props.js` asks for the sign).
- **The rooms** (`make_rooms.py`): 16 rooms modelled in Blender (8 shops, 7 home rooms, a temple's inside), lit by the daylight that comes through their
  opening and their own lamp, photographed once from the street with depth and normals. `make_fronts.py`: curtains, shutters, doors and hung things.
  `pack_rooms.py` puts both in the two texture layers that used to hold one flat colour each ('dark' and 'gold'): no more memory than before.
- **The drawing** (`housemat.js` OPENINGS, `hsOpening`): one flat pane; the view ray walks into the picture's depth (8 steps straight on to 30 at a
  slant within 22 m, fading out by 48 m, then one read), so things move against each other as you pass. On the way: glass (sky, the house across and the sun from `worldlight.js`; each pane
  tilted a little, dust), grille (as the share of a pixel it covers: no shimmer), curtain (moves in `wind.js`' wind and the car's own). The sun comes
  through the opening and lies on the floor and walls inside. Same material, same shader, no extra draws.
- **Bits of a pane's numbers** ride in `hsLook` (below zero means opening): see the head of `windows.js`. Painted wood: w = -(1 + paint).
- Signs: every shop sign faced into its house (mirror writing, half hidden by the lintel). Turned round and hung in front of the lintel (`props.js`).
- **Outside the city** (`villagewindows.js`, Dec 22; Susheel asked for every such place): the 41 houses of the village, the farms, the hillsides, the tea shop and
  the mill had a flat dark board for every window. `fillmesh.js` now only notes the spot (`openingAt`) and `dressVillage` fills it with the city's
  panes in the houses' own material: small wooden windows with a sill and lintel past the frame, board shutters shut, half open or open, wooden bars, seldom
  glass, doors of boards (some ajar), dark farm rooms, a real tea shop over its counter. The full windows of a 250 m block are drawn within
  120 m of one of its houses, all others as flat panes in one mesh (`villageWindows`), so at most 7 draws a frame. No new shader or picture. The hipped roofs got an underside too: you saw the sky between wall and eave.
- Traps: a ray must be allowed to pass *behind* things (`thick`), or shelves seen at a slant smear into stripes; white surfaces near the opening burn out in
  the sun unless the brightening fades for light colours; coplanar boxes in a baked door leave black squares.

## The first house (Dec 24, 2026)

The player's own house, on the summit: `homestead.js` says where everything of it stands, `homemesh.js` builds what is seen, as one more block of houses in the same material and
the same pictures (no shader, no picture and no kind of draw more; its near version about 40,000 triangles, its far one 2,600).
- **Built like an old valley house**: brick with corner pillars, three floors, dark beams and carved bands between them, lattice windows in heavy frames with ears and carved heads, the
  bay window (sanjhyal) in the middle under its own small roof, struts and rafters under wide eaves, gilded ridge points. The parts are those of the city's kit
  (`tools/houses/make_house_kit.py`), written again in JavaScript so that no model file is loaded; what is in the windows and the door comes from `windows.js`.
- **The carved band** is in the *stone* picture (0.84 to 1.20 m up its 2 m): slot F reads only that, and plain stone (slot S) is kept off it. The first try read it from the wood: no carving showed.
- **The grain runs along a beam**: a long lintel with the grain across it looks like a paper strip.
- **Walls built this year**: the city's small walls are black under the top and green at the foot from years of rain. On the yard's walls that made every low wall look burnt, so there the
  faces are read as lying deeper under the top.
- **The yard's paving is in the road's own mesh** (`road.js`, `homePaving`): the city's herringbone brick, stone slabs along the walls and in front of the house.
- **The land**: `tools/edges/shape_home.mjs` lays a bed 20 cm under the paving and a grassy bank round it. The 4 m grid right beside the paving is always lower than it, or a coarse triangle comes
  up through the bricks; the bank's own shape is in the 1 m relief.
- **No tree** in front of it and none close behind (`home.open`): seen from the road, and the mountains from its yard. No grass on the paving (`grass.js`).
- **To look at it**: `?view=30_home` to `42_home_place` (`views.js`), with `&baked=off` before the world is baked again.

## Tools
- `tools/houses/make_rooms.py OUT`, `make_fronts.py OUT`, then `pack_rooms.py ROOMS FRONTS` (about 12 minutes on 4 cores; bpy 5.3.1, opencv-python-headless)
- `tools/houses/make_house_kit.py` (bpy 5.3.1): lattice bake + houses + temples -> `houses/houses.glb`, `houses/houses.json`
- `tools/houses/pack_house_textures.py`: the texture array (`houses/tex/*.webp`, `layers.json`); `[layer ...]` to redo some
- `tools/houses/preview_kit.py`: a Cycles render of a row of houses, to look at the kit before the game
- `tools/houses/house_eye.py`: the house eye (palette, openings, detail, skyline, tone), on `PASSES=houses` snapshots
- views 13-18 in `views.js`; `?houses=off` brings back the old stand-in walls

## Not done (later, his call)
- People at the windows and in the shops; a tall 5-tier landmark (Nyatapola); a stone
  shikhara; temple roof tiers are plain tiles (no metal edging or bells).
