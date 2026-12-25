# The land is the edge (Dec 21, 2026): whole-map plan steps 2 and 3

His direction (Dec 21): no invisible walls, no empty space you can see but can't reach, no random walls or filler,
nothing at the edges breaks, hyper-real, the whole map. Plan: the Claude Doc "Peregrine master plan: the whole map,
hyper-real" (he said "proceed all" to its 13 steps). This file covers step 2 (boundaries, grey shapes) and step 3
(driving on the real land).

## What stands at each edge (edges.js, edges/plan.js)
The boundary at each metre and side comes from the shape of the baked land there, read past the road edge:
| Land | Boundary | Where |
|---|---|---|
| falls 3.5 m within 10 m (or 6 m within 15 m) | galvanised rail, 1 m past the edge; stone parapet on hairpin outsides and the ridge's drop (1,675-1,774 m) | 559 m of rail, 285 m of parapet (both sides summed) |
| rises 4 m within 10 m (or 6 m within 15 m) | rock cut face 2 m past the edge (drain and shoulder), as tall as the land rises (3-25 m); a retaining wall on the switchbacks | 162 m |
| rises gently (2.5 m by 25 m) | open ground up the bank to where it is 1.5 m up: terrace wall in the valley, rock outcrops on the mountain | 739 m outcrop |
| flat, or falls gently | open ground 12-22 m (10-16 m where it falls) to terrace walls (valley), boulders, goat pens (summit straight), the forest edge; the river's bank where the river comes close | 1,089 m terrace, 2,067 m boulders, 270 m pens, 420 m forest |
| the ford and 25 m either side | gabions, as before | 580 m |
Rules on top: open ground ends at the first land steeper than 32 degrees (the boundary stands at the top of the fall or
the foot of the rise); a boundary always stays 4 m nearer its own road than any other part of the lap (switchbacks);
runs under 20 m take their neighbour's kind; a drop under 12 m gets no rail, a rail under 30 m is lengthened; depths
move over 9 m between plots (a diagonal, never a jump). Plot depths vary every 34 m.
Re-make after any terrain bake or track change: `node tools/edges/make_edge_plan.mjs` (check 330 fails until you do).

## How it drives (track.js, ground.js)
- Each side's wall line (wallL, wallR), height (wallHL, wallHR) and kind (edgeL, edgeR) come from the plan; p.wall stays
  the road's own verge. The city keeps its houses and yards.
- Past 0.6 m beyond the road edge, outside the city, the ground is the baked land (track.ground, set by the
  game from terrain.js), read on the land's own drawn triangles. The shoulder slopes from 2 cm under the road edge onto
  the land at `verge` (the old verge's edge, at least 2.6 m past the road edge), so the land's 25 cm step under the
  road is a gentle ramp; road.js draws the shoulder the same way.
- The ford (Dec 22, his "the car floats about 25 cm above" the gravel): the same there now. In the river and where the road frays out on its banks
  (`FORD`, `fordRoad` in track.js; roadmat.js draws the same line) the wheels stand on the gravel itself, which lies 8 cm under the road's end. Past the
  bar the bed falls away: there the car wades, 12 cm deep at most (`FORD.wade`). Water, grip and splash are as they were. Tests 425 to 428.
- On the land: the road's bumps, joints and ruts fade out, roughness goes to ISO 8608 class C-D (400), the road's bank
  no longer presses the car into the turn; grip stays the verge's (loose).
- Crash heights: rock, retaining walls and the city are walls; rails rails; trunks for the forest edge; the rest low
  barriers (crash.js hitZ).

## How it looks (road.js, roadmat.js, edgekit.js, edgekitmat.js): step 6
Banners are gone (BANNER_FOR empty; the code stays for a race-day look). Rails, parapets and gabions keep their real
look. Rock faces and outcrops wear his Poly Haven rock sets (edges/tex, 9 layers at 2048, pulled most of the way to the
valley's grey gneiss so a red scan doesn't read as desert), painted from the world's three sides (triplanar) so a tall
face never stretches. Terrace walls are dry stone with dry grass on the field above; goat pens rustic stone; moss
creeps up from the foot on shaded faces. Boulder lines, the forest edge and river banks are real scanned boulders
(edges/rocks: three Namaqualand boulders, near and far detail) set shoulder to shoulder along the line, sunk 18 %,
turned along it, with fallen bark in front now and then (flat, drivable). Check 339 holds every metre covered and no
stone standing in front of the line where the car meets it (on the inside of a tight bend it is pushed straight out from
the point across the bend). `?kit=off` hides the stones. Across the river (Dec 22) the bed lies about 2 m under the water, so the
line there has stones of its own (edgekit.js KIT_RIVER), tall enough to stand 0.65 to 1.2 m out of it (check 341).
The land behind terrace walls is raised to the wall's top, and behind rock and retaining faces to the face's top
(tools/edges/shape_land.mjs; it keeps the old bake as height_near_base.f32 and the plan is always made from the base, so
shaping never feeds back). Only raised, only from 5.7 m behind the line (check in test/terrain.mjs).

## Not done yet (later steps)
- Trees and stones stay out of open ground (vegplace.js pastWall), so open ground is bare until steps 7-10.
- Curve signs stand past the boundary (signs.js), far out where the ground is open: to move with the fill steps.
- Lap check for cutting a corner across open ground: not added yet.
- A rail on a curve shows up to 6 cm of overshoot in the wall-hold measure (it did before this step too).

## Step 11: the far world and the sky (farworld.js, clouds.js)
- The baked land is about 3 x 3 km. Past it the valley used to end on a flat grey floor. Now a ring of mid-hills
  closes it in all round, out to 30 km: ridged, domain-warped noise, crests about 1.1 km over the valley floor at
  6-15 km (as round the Kathmandu valley), 60 % lower to the north so the snow range shows over them. It starts 18 m
  inside the land's edge, 1.5 m under it, and blends in over 1.4 km (test/farworld.mjs: no seam, no cliff).
  Vertex colours: forest on shaded and steep slopes, harvested terraces and dry grass on the sunny ones, rock where
  steep. 660 village houses in 22 clusters on the gentle spurs, 2-11 km out, standing on the mesh's own surface.
- The snow range replaces the old sawtooth ridge: 160 km wide, 34-72 km north, a crest envelope with ridged peaks
  and four great massifs (tops about 8400 m above the sea), snow above about 4800 m except on faces steeper than
  about 30-45 degrees, south faces barer. From the loop's top the peaks stand at 7.9 degrees, the rim at 4.
- Clouds: fair-weather cumulus in a layer 1.65-2.9 km over the valley, marched from the eye (the 2.5D form of the
  Horizon Zero Dawn clouds: coverage map, height profile, detail erosion, Beer's law towards the sun, powder,
  two-lobe phase, sky light from above), fading into the same haze colour as the land. A dome 30 km out drawn after
  the solid world, so the land hides it for free. The sky's painted wisps are switched off when these are on.
- ?far=old brings the old ridge back, ?clouds=off the old wisps, ?clouds=0.5 sets the coverage.
- Not done: cloud shadows on the land; clouds don't block the sun shafts (they write no depth).

## Step 13: quality settings (quality.js)
- Four settings, Low, Medium, High (default) and Ultra: ?q=low or the menu (Settings, Picture, Picture quality: saved, the page reloads).
  Each fixes at load the most pixels per CSS pixel, the shadow map, MSAA, cloud steps, ambient occlusion, sun shafts
  and (Low) 1024 textures. Trees, houses and edges are the same in every setting: the resolution drops first.
- While driving, the resolution moves between the setting's lowest and highest share to hold 60 fps: down 10 % after
  a second of long frames, up 5 % after 20 s with room, or as a trial after a minute on target (a 60 Hz screen never shows room), back at once if it
  is too much; a single hitch never moves it. ?adapt=off fixes it.
  The fps line shows the setting and the resolution.
- The laptop check (60 fps on High at the worst spot) has to be done on his laptop: the cloud machine has no
  graphics card to time it.

## Steps 7-10: farmland, farms, set pieces and plants (fill.js, fillmesh.js, plantkit.js, tools/fill/)
- Batch C came in 11 of 12: dead_tree_trunk_02 is missing (the forest edge goes without it). Textures packed at 2048
  by tools/fill/pack_fill_textures.py: two new grounds (field = harvested rice stubble, furrows = ploughed plots) and
  the farm layers (thatch, reed, mud, earth, soil, dry rocks) in fill/tex.
- Farmland (step 7): tools/fill/make_fields.mjs writes the field map into the free alpha of terrain/splat_b.png
  (255 - 255 x field). About 160 ha, 18 % of the land: the shaped terraces, round each farm, patches on gentle land.
  terrain.js paints stubble or furrows by plot (furrows turned along the contour) and a grass bank every ~1.9 m of
  height, so it reads as terraces. Never within the boundary + 3 m of the road; few trees and tufts on it.
- Farms and set pieces (steps 8-9): fill.js places them, fillmesh.js builds them from plain shapes at real sizes with
  one triplanar material over his house, kit and batch C textures. 11 farmhouses (red earth below, lime above,
  verandah and balcony; thatch, slate or tin roofs), cattle sheds, straw stacks on stilts, a tea shop by the ford, a
  water mill on the bank, a suspension bridge downstream, a chorten and a mani wall on the pass, a goat shed by the
  pens. All past every boundary (never reachable, so nothing breakable), each on a stone plinth into the lowest
  ground under it; trees keep out of them. ?fill=off hides them. Views 20_farm, 21_bridge, 22_chorten, 23_tea_shop.
- Plants (step 10): his shrub, fern and dry-branch scans (fill/plants, near and far versions) behind every natural
  boundary: about 400, all past the line, none in a farm. ?plants=off hides them.
- Not done: a chautari (needs a big pipal tree model), species changes in the forest itself and three-level tree
  detail (the tree system is as it was), a lap check for cutting across open ground.
- test/fill.mjs (6 checks), test/houses.mjs 121b: every metre of both wall lines round the whole lap is a house, a
  drawn barrier or a boulder line.

## Dec 21: city gate to the mountains

- **City ends:** the invisible walls are gone. Wooden fences (`fence` kind, `fillmesh.js fenceRun`) run along the brick
  paving's gaps; a carved wooden gate with a tiled roof and prayer flags stands 7 m inside each end of the paving
  (`fill.js` gate). Past it: a market of stalls behind a fence (SETPIECES 641-762 and 3598-3721), then the khalto,
  deep ditches behind fences (762-905, `DITCH`, cut by `shape_land.mjs`, kept clear of the drawn shoulder), then
  cottages thinning out (`VILLAGE`) into the jungle (905-1150, `vegplace.js JUNGLE`).
- **Mountain road (`MOUNTAIN`):** the uphill side is a rock wall close in, the downhill side a rail or stone parapet,
  turn about every 120 m, the land behind them cut down to a drop (`shape_land.mjs`, starting 3.5 m past the deepest
  boundary within 10 m, never under the shoulder). A rock wall never stands over land that falls away behind it
  (`fallsAway`), and a run of rock shorter than 36 m (`rockMin`) takes its neighbour's boundary, so no lone spikes.
- **Rock walls (`rockwall.js`):** their own mesh now, not the swept profile: a face leaning back and bulging, recessed
  by strata beds, joints and blocks (3D noise), the top rounding over into the hillside, the ends sinking into the
  land. The hill behind keeps climbing with gullies (the flank raise, capped at 38 m). `road.js` skips these runs.
- **Mountain set dressing (`mountain.js`):** broad low outcrops (no pillars), a landslide fan, and three boulders
  that roll down the fall line at one spot and stop 2.5 m behind the wall. Small houses on the slopes (`fill.js`
  MOUNTAIN_HOUSES).
- To rebuild after any change: `node tools/edges/make_land.mjs plan`.

**Dec 25: where a road leaves the lap its edge stands open** (`openL`, `openR` on the lap's points, set by `net.js`); past it `netside.js` says what stops the car: [WORLD_ROADS_NOTES](WORLD_ROADS_NOTES.md).
