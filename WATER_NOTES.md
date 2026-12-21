# The water at the crossing: waterfall, half-drowned bridge, river and pond (Dec 21, 2026)

His calls on a voice call: a waterfall "a little behind" the river; the old wooden bridge "almost drowned", the water
from the waterfall flowing over it; the river then "mixes up in a big pond", an open field with a big river you can see
from the mountainside; more water, flowing nicely, from the waterfall toward the pond; big splashes, no slip. Frame rate
left for the optimization pass. His last word: no rough first version, the best version.

## What is where (waterway.js holds all of it, the river's own frame: u metres downstream of the road, d to its left)
| Part | Where | What |
|---|---|---|
| Upper river | u -178 to -80 | a stream on a rock shelf 10 m above the valley floor, 14 m wide, 2.6 m/s, boulders on its banks |
| Waterfall | lip at u -80 | 10 m drop, 15 m wide sheet and a thinner veil, plunge at u -76 into a 16 m pool 3.6 m deep |
| Reach | u -70 to -14 | the pool's water backed up behind the bridge, slow, nearly flat |
| Old bridge | the ford, 29 m long, wall to wall | planks across the road, edge beams, piers, a broken railing just outside the barrier; the river 12 mm over its lowest planks, pouring across and off the downstream edge (0.4 m drop) |
| Down river | u 14 to 115 | white water off the bridge fading over ~20 m, 2-3 m/s |
| Pond | u 115 to 245 | 1.1 ha, up to 3.3 m deep, still, an open meadow round it (the gorge walls laid back) |
| Outlet | u 245 to 280 | a gravel bar and a short rapid back into the old river, under the suspension bridge |

One discharge all the way (Q = 25 m^3/s), so speeds come from each part's width and depth (v = Q / A, Manning's h^2/3 for
the faster middle). The fall leaves the lip at the critical speed (g q)^(1/3) = 2.5 m/s and lands 3.6 m out. The pond can
be seen from the climb (around 1.7-1.8 km) and the summit stretch (2.3-2.6 km); measured by sight lines over the land.

## Physics (the only part the car feels)
track.js `BRIDGE`: the river's level is the deck's lowest plank + 12 mm; each part of the deck under it gets that depth
(the deck follows the road, which climbs ~20 cm along the bridge, so about 9 m of it is drowned and the rest carries the
road's own 6.6 mm sheet). Same drag rule as before (EASA tyre displacement drag), gravel's grip (no aquaplaning, his
call), 0.17 g at 110 km/h at the deepest spot, under his 0.2 g. Deeper water over the deck is real too, but would pass
that bound; his call if he wants it. Checks 350-354.

## Look
- River and pond (watermat.js): flow-map ripples moved at the water's real speed; white water drawn in the flow's own
  frame (long streaks along it) and moved with it; a churned chop where it boils; caustics on the shallow bed lit only
  by the sun's own light there; the pond glassier with a fine wind ripple.
- Falls (watermat.js fallMaterial): each bit of water is drawn by the time it left the brink, so its streaks fall at the
  real speed and stretch as gravity speeds them up; glassy over the brink, white once air gets in, tearing into strands
  and gaps lower down, ragged edges, a flutter that grows as it falls, lit from behind through the white water.
- Spray (waterfx.js): drops flung 2-8 m/s up from the impact line, torn sheets, the white spume cloud at the foot, mist
  carried downstream and rising, foam rings on the pool; drops and a little mist where the bridge's water drops off.
- Car (carfx.js): past 6 m/s in water a bow of big torn sheets rises beside the front wheels and a rooster tail of drops
  comes off the rear tread, all from the water each tyre pushes aside (so more with depth and speed).
- Bridge (waterbridge.js): his worn_planks (Poly Haven, CC0, the houses' 2048 pack), each plank its own height and stain,
  wet and dark where the river reaches, green slime along the waterline.
- Stones (waterway.js waterRocks, drawn by the rock kit): his Poly Haven boulders framing the fall, along its rim, fallen
  at its foot, round the pool, on the stream's banks, on the outlet's bar and the pond's shore, driftwood against the
  bridge.

## The land and the ground maps
`node tools/edges/shape_land.mjs` shapes the land (edges first, then the water: the shelf and cliff, the pool, the
channel, the pond and its meadow), never within 22 m of a road's boundary line (fades in by 40 m).
`node tools/water/paint_water_ground.mjs` paints the ground maps from the kept originals (splat_*_base.png): pebbles
under the water, a wet shore band, wet rock on the cliff and steep cuts, grass in the meadow. Trees, stones, plants and
farms keep out of the water and the meadow (main.js, fill.js).

## Add-ons looked at (research, Dec 21)
- Sierra Water (Rehan, MIT) and FLOWSTATE (its whitewater fork, MIT): read for methods (one water field driving
  everything, foam carried by the flow, caustics from the surface's slopes). Their engines are built round their own
  river, so no code was taken; the ideas are written our own way here.
- Cascade (vaxhacker): WebGPU only and AGPL-3.0, so used only as a picture of what a waterfall needs (sheet, landing
  foam, mist). None of its code.

## Optional 4K downloads (not needed for this version)
Already in the repo and used: worn_planks (bridge), the boulders, the grounds. If he wants more: Poly Haven
`river_small_rocks` (riverbed under clear water) and `brown_mud_leaves_01` (pond edge), both CC0 at 4K; packed at 2048
the same way as the grounds.

## Dec 21: the crossing rebuilt

- The river frame is flipped (`WATERWAY.dir = -1`): it flows from the waterfall (moved closer, on the right, behind a
  wooden fence) past the road to the pond on the left. Water raised so the river runs over the old bridge's deck
  (kept at 12 mm deep for the 0.2 g rule), 9 shallow pools and more stones in the reach, wet dark rocks in the spray
  (`edgekitmat.js`), puddles in the road's ruts on the wet stretches (`roadmat.js`).
