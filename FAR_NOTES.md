# The far scenery: sky, clouds, Himalaya (Dec 22, 2026)

His ask (Dec 21): an original sky, original clouds that move and are not glitchy and never come in front of trees, and a
Himalaya that is clear, "like without pollution". The research, with sources, was done on Dec 21; this is what was built.

## Sky and air: sky.js, light.js
See LIGHT_NOTES.md, Dec 22.

## Clouds: clouds.js
- **Why clouds came in front of trees:** the tree files mark their leaves as blended, so three.js' loader turned their
  depth off, and the old cloud dome, drawn later, covered them. Fixed in vegetation.js (`depthWrite`). The new clouds
  can't do it at all: they are part of the sky.
- **How:** a small tile of a map of the whole sky is traced each frame (Nubis-style shapes: a weather map, a 128^3
  Perlin-Worley noise, a 32^3 detail noise; light marched towards the sun, three octaves of scattering). The sky dome
  reads the map, so clouds also show in the car and the river. A map takes 64 frames; the picture fades from the last
  to the newest, each moved by the wind and by how far the camera drove.
- **No flicker:** driving at 40 m/s, the sky changes 0.03 % a step on average, the same in the steps where a new map
  takes over (`tools/headless/cloud_live.mjs`). No noise that changes from frame to frame is used, so the blue noise
  texture from the plan is not needed.
- **Moving:** 11 m/s of wind and billows that climb 2 m/s; the same cloud looks different after half a minute.
- **Shadows:** a 30 km map of how much sun gets through, on every lit material (`cloudShade`), at most 72 % darker.
- **North:** cumulus thin out between 2.5 and 9.5 km north, so the range keeps clear sky; only cirrus crosses it.
- Quality setting (the menu's Picture quality): the sky map's width, 2048 on low to 5120 on ultra.
- Shape them with `tools/headless/cloud_view.mjs`: a picture in a few seconds.

## The real Himalaya and the real hills (Dec 22)

Susheel put five Copernicus GLO-30 height files in `mauntaains/` (30 m between points, 206 MB; the game never loads them).
Two tools bake them into `far/` (about 17 MB, a minute each):

    python3 -m pip install tifffile imagecodecs numpy scipy pillow
    python3 -I tools/far/bake_himalaya.py mauntaains far tools/far/place.json
    python3 -I tools/far/bake_hills.py mauntaains far terrain/terrain.json tools/far/place.json

- **Where it is seen from** (`tools/far/place.json`). First from Bhaktapur, 66 km from the peaks: true, but a thin strip over the
  market. Susheel asked for bigger and closer ("like we are near" the mountains), so the map now lies in Helambu (28.04 N,
  85.65 E), a valley 43 km nearer: Dorje Lakpa is 20 km away and stands 17 degrees up, Langtang Lirung 27 km and 13 degrees.
  The spot was chosen by a search over the whole height map for snow all round the north side at 11 km and more.
- **Heights**: `floor` is the height the map's own ground stands at there; `near` makes the land gentler close by (0.3 of its real
  relief at 3 km, all of it from 14 km), so the valley is open and near ridges don't hide the peaks; `raise` makes it 1.28 times
  taller from 10 to 19 km out. At 1.4 the highest peak touched the top of the chase camera's picture.
- **The range** (7.5 to 105 km, 202 degrees of the view): a mesh of 421,000 triangles laid out as it is looked at (bearing by
  distance). Each point sits on the highest-looking spot of its cell, so the skyline is the real one, and land no spot of
  the map can see is left out. Pictures of 5120 x 1536 hold its colour, its slopes, the sun shadows and the open sky.
- **Snow, rock, forest, grass** come from the real height and slope: snow whole above about 4300 m (a winter with fresh snow; in
  most Novembers it lies some hundred metres higher), off walls steeper than about 47 degrees. Ribs and gullies finer than
  30 m are ours (`ribs`), in the colours and slopes only. All of it is a rule, not a satellite picture.
- **Drawn after the sky at the sky's own depth** (himalaya.js): always behind the near world, not cut by the camera's 80 km
  limit, no depth fighting. The triangles are stored far to near, so near land covers far land.
- **The hills**: a ring from the baked land's edge to 30 km, left out to the north past 8.2 km where the range's own mesh stands
  (`cut`). Both are laid out from the middle of the baked land; farworld.js moves the range there. (Before, the two were 555 m apart
  and sky showed through where they met.)
- **Clearer than measured** (himalaya.js `CLEAR`): the far land gets 66 % (hills) to 50 % (range) of the air's haze, the crisp air
  after rain. The near scenery keeps all of it, and there is no step between them (2 to 9 km).
- **The baked sun shadows** are for the game's own time (Nov 20, 2:15 PM) and fade out when the sun is moved.
- **Clouds** keep out of the whole north side past 4.3 km (clouds.js `range`), so none hangs lower than the highest peak there.
- **Steady**: standing still or at 40 m/s the range changes the same from frame to frame (the smoothing at edges, as on any edge).
- **Credit** (the licence asks for it): in the game's help panel, checked by test/farworld.mjs.
- Quick pictures: `tools/headless/far_view.mjs`.

## At most 16 pictures a material (Dec 22, a bug on Susheel's laptop)

A graphics card on Windows lets a material read 16 textures; the test machine here allowed 32. The new haze and cloud
shadows had taken the baked ground to 18 and the edge kit to 19, so the laptop drew neither: hills you could see through.
Now everything the materials read about the air is in one texture (`airTex`, sky.js `AIR_TEX`: the haze's light, the blurred
sky, the cloud shadows), and worldlight.js keeps its two sun maps side by side in one. The ground is at 14, the edge kit at
15. `tools/headless/env.mjs` now keeps to 16 and prints "A MATERIAL WITH n PICTURES" for any that asks for more. Before you
add a texture to every material, find one to take away.
