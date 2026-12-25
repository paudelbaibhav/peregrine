# The roads past the first lap (Dec 25, 2026)

The player's words: "Can I travel from one map to another map, like literally without leaving the road?", "make it a real world. Map, and then only separate the track, like from here to here", then "Build it" and "Don't make random use internet hot reference image".
So there is one land with one network of roads; a track is a route on it. Built in five steps:

1. **Done: the wide land, the highway round it, the tunnel, and the main roads that join it to the first lap.**
2. **Done: the western hills, with the first three tracks: Nagbeli, Chiya Bari, Surung.**
3. **Done: the river and the south: three bridges, the sal jungle, Karnali Pul and Jungle Safari.**
4. **Done: the dry north and the gorge: Baluwa Kholsa, Jharana, Jhulunge Pul.**
5. **Done: the cities: Galli through the old one, Naya Sahar round a new one.**

All ten stand: 57 km of road with the lap. Of the plan's 62 km six small roads were left out: Foot road, Tole road, Dakshin lane, Khet road, Purba lane and Pahad lane. No track needs them, and Pahad lane lifted the land beside the first lap by 30 m.

The plan of all of them, with their lines, widths and joins, is `tools/world/plan.py`; `BUILT` in it says which ones stand. Each track's route is written here when it is built.

## What it is

- The land is 4,866 x 4,354 m (it was 3.1 x 2.8 km). The first lap, its city, river, house and missions stand where they stood: a car that never leaves the lap is driven by the same numbers to the last bit.
- **Rajmarg**, the highway: 9.7 km round, four lanes, 17.2 m paved, a grass strip between kerbs, one concrete bridge (110 m) and one tunnel (720 m).
- **Purano Sahar road, Karnali road, Purba road, Nadi road** (over the gorge on an orange steel arch) and **Summit road** join it to the lap at the metres 4,264, 290, 1,498, 600 and 2,968.

- **Nagbeli road**: twelve hairpins up one spur (112 m in 2.4 km), over the top and down to the highway. **Chiya road** and **Chiya lane**: 4.1 km between round hills covered in tea. **Danda road**: along the ridge, over the tunnel.
- **Karnali bridge**: a main road that leaves the highway straight over the river on the tall cable bridge (475 m), goes east along the far bank and comes back over the steel truss bridge (340 m). **South bank west** crosses on a long concrete bridge (365 m).
- **Jungle road, Jungle west, Jungle cut 1 and 2** (earth), **Bagar road** (the river's sand) and **Gaun lane** (earth, through the village) lie between them.

## The tracks

A track is a way over the roads, from a start to a finish; the clock, the ghost, the medals and the arrows of light at its turns belong to it (Map, Tracks). The list stands in `worlds/bhaktapur/world.js`, `routes`; `routes.js` finds the joins.

| Track | Length | From | Over | To |
|---|---|---|---|---|
| Nagbeli | 4.6 km | the lap above the city | Nagbeli road | the highway by the Summit road |
| Chiya Bari | 3.7 km | the highway in the north | Chiya road, Danda road | Nagbeli road, above the highway |
| Surung | 4.8 km | the old city | Purano Sahar road, the highway, the tunnel, Summit road | the lap at the summit |
| Karnali Pul | 4.6 km | the highway by the river | Karnali bridge road, over both its bridges | the highway, where it began |
| Jungle Safari | 4.4 km | the south bank | Jungle west, Jungle road past the watch tower, Jungle cut 2, Bagar road along the river | the south bank, before the steel bridge |
| Baluwa Kholsa, Jharana, Jhulunge Pul | 2.9, 3.9 and 4.4 km | | see step 4 below | |
| Galli, Naya Sahar | 1.9 and 2.9 km | | see the two cities below | |

The car is looked for along the way only near where it last was, so a short cut never counts; past 45 m from it the screen says "Back to the track". The clock itself is the lap's own (`laps.js`), told how far along the way the car is.
**The medal times are a first guess** from a test driver with easy driving: gold is what it needs at 7.5 m/s2 in the bends, bronze a little over 5. (On earth and sand: 6 and 4.2.)
A way may take a loop off a road and come back onto it: a road is never left at the join it was entered by, if there is another.

## The tea

`tools/world/tea.py` lays the hedges out, `tea.js` draws them, `teafield.js` says where they are (the car is held by them, the big map paints them). 92 hectares, 230 thousand pieces of hedge in rows 1.5 m apart along the hillside, a row left out here and there as a pickers' path. Real hedges stand round the camera (Lite 62 m, Low 95 m, above that 130 m); beyond that a cloth over the hills with the same rows painted on it. The land's painting asks the same file, so after a change: `all.sh`, then the bake.

## The jungle

`WILD` in `plan.py` says where: which roads run through the sal forest and how far it reaches from them (300 m), three open grasslands, the watch tower, the village, the sand road. The land's painting (`make_land.py`), the trees (`vegplace.js wildAt`), the grass (`grass.js`: a second channel in its road picture) and the houses (`netside.js`) all read it. No pine grows south of the river, and no shop stands in the forest.
- The sal tree is our own (`tools/vegetation/trees2`): 23 m, a bare stem to 11 m, 8,278 triangles near. `again.py` rebuilds that tool's work folder from the game's own pictures when Blender is not at hand.
- The grass of the grasslands is the same tufts drawn 2 to 3 m high; it holds no car.
- Two new surfaces (`track.js SURFACES`): `dirt` (grip 0.80) and `sand` (0.68, and it drags). Their paint is in `litepaint.js`: two wheel lines, a strip of grass between them, green at the edges.

## How it is made

| Step | Tool | Out |
|---|---|---|
| The lines and heights of the roads and rivers | `tools/world/plan.py`, `make_net.py` | `worlds/bhaktapur/roads.js` |
| The land: worn by water (`wear.py`), roads cut in and banked up, painted | `make_land.py` (starts from `tools/world/base/`, the first land; never bake over that) | `terrain/` |
| The big map's picture | `tools/worlds/make_map.mjs` | `worlds/bhaktapur/map.webp` |
| The hills past the land's edge, on the new edge | `tools/far/bake_hills.py`, then the two hills pictures of `tools/small/make_small.py` | `far/`, `small/` |
| Everything in squares | `node tools/bake/bake.mjs` (full first: it writes `core.bin`, which the other two sets open) | `baked/` |

`bash tools/world/all.sh` runs the first two. **After any change to a road: all of the table, in that order.**

## Which file does what

`net.js` the roads as the game knows them, which one the car is on, mouths (one road's surface runs into the other over 3 m), tunnels and bridges (only a car that drove in along the road is on it) · `netside.js` what stands beside them and what the car hits (rails, stones, walls at a cut, poles, concrete houses, stalls) · `netmesh.js` its shapes, the tunnel, both bridges · `netsigns.js` the green boards · `rivers.js` the wide land's rivers · `routes.js` the tracks on them · `tea.js`, `teafield.js` the tea · `landgrid.js` its shape, in squares of 512 m, a plain and a full one · `test/net.mjs` drives the main roads, `test/routes.mjs` every track.

A place on a road for the tools: `node --expose-gc tools/measure/measure.mjs lite Rajmarg@6300,Nadi_road@440`.

## The photos it was built from

Looked at only; none is in the game or in this repository.

| Thing | Photo | What was taken from it |
|---|---|---|
| Highway | Mugling to Pokhara, four lanes (onlinekhabar) | dark asphalt, white lanes, yellow lines beside a kerbed grass strip in yellow and black |
| Its edges | BP Highway and Prithvi Highway (dangerousroads, raingod.com) | painted concrete stones on the drop side, W-rails, stone and gabion walls at the cuts, bare earth faces |
| Tunnel | Nagdhunga (nepaldrives) | slanted mouth with a white rim, white walls, dark vault, two lines of lamps, a raised walk with a railing, red boxes, a green board in two languages, a yellow "headlights on" |
| Arch bridge | Mugling (onlinekhabar, "Rasuwa flood lessons") | orange bowstring arch with hangers and cross bracing |
| Roadside houses | Prithvi Highway towns | concrete frame, one painted front, bare sides, balcony, tin roof on posts, snack stalls |

| Hairpins | "Bends of the Dhulikhel Bardibas BP Highway" (photographylife.com) | many narrow grey bends stacked down one scrubby spur, pale earth under each, the valley far below |
| Tea hills | "Kanyam: The crown jewel of Ilam" (Kathmandu Post) | round hills wholly covered in low hedges in rows, pale footpaths, bare scars, the cone with the big flag and a worn path up, blue stalls, a clump of dark conifers |
| Welcome gates | the gate at Jahar Singh Pauwa (WordPress photo directory) | two pillars and a beam of red brick with stepping courses, dark carved panels, a hipped tile roof on dark eaves, three pinnacles |
| Karnali bridge | "Karnali Bridge" (photographylife.com), Wikipedia | one H tower on the bank, two fans of cables, a shallow dark steel truss under the road, sand and tan stones below |
| The long concrete bridge | the Narayani bridge (Wikipedia) | low arches between flat piers, a white rail, lamp posts |
| The steel bridge | Sabha Khola (reidsteel.com) | grey galvanised steel, an arched top chord, cross bracing over the road |
| Earth track, grassland | "Bardia National Park" and "Tiger before my eyes" (onlinekhabar) | two pale wheel lines with grass between, tall grass right at the edges, tawny stalks over green |
| Sal forest | "Rustic living at Dalla's Tharu community" (communityhomestay.com) | bare grey-brown stems 8 to 15 m, green to the knee everywhere, bushes in groups |
| Tharu houses | "Basghara, a meeting place of Tharus", "Window of a Tharu house" (Wikimedia Commons) | long and low, posts all round, grey thatch in two steps, pale walls with an ochre band at the foot and round the openings |
| Watch tower | the National Trust's tower at Chitwan (Wikimedia Commons) | four storeys in dark green, a balcony round each, an open lookout on top |

## The dry north and the gorge (step 4, Dec 25)

Three more tracks: Baluwa Kholsa (2.9 km, sand and grey pebbles, close under a cliff with old caves), Jharana (3.9 km, up along the gorge and behind a hundred metres of falling water into the north) and Jhulunge Pul (4.4 km, over a hanging bridge, down the gorge and back under it). Eight new roads, 26 in all; a new kind of road, the jeep road of crushed stone (`track` in `net.js`).

| What | How | Where |
|---|---|---|
| Rain shadow | one sum says how dry a spot is, the same in the land, its paint, the plants, the houses and the sound | `drynorth.js`, `plan.py` dryness |
| Cave cliff, gorge wall, the road under the rock | rock too steep for a land with a point every 4 m: columns of points in the rock walls' own mesh and paint, turned to ochre in beds; wet, dark and mossy round the fall | `cliffs.js`, `rockwall.js` |
| The long fall | five arms of the first fall's own water, 102 m, held back by the air to 24 m a second, breaking on the ledges below the road; mist in the pool, spray over the road, the road wet | `cliffs.js` buildLongFall, `waterfx.js` createLongFx |
| Hanging bridge | 267 m, one jeep wide, two lattice towers, four cables, planks with two lines of steel plate, wind ropes, prayer flags; the road narrows on the way to it | `netmesh.js` hangdeck, hangtower, hangcables; `net.js` thin |
| Village and houses of the north | dry stone below, thick mud walls above, red frames, firewood along the flat roof | `fillmesh.js` mudhouse |
| No needles | a peak narrower than 60 m is taken down and rounded | `make_land.py` |
| Far hills | dark woods with crowns, terraces along the contour and gullies over the old soft picture; no picture more | `himalaya.js` HILL_LAND |
| Concrete houses | brick between the posts on the sides and the back, small windows under a shade, a waste pipe | `netmesh.js` rchouse |
| Sound | the wide land's own rivers, the fall, and who calls where: peacock in the sal forest, lapwing and kingfisher by the river, chough, raven and lark in the north | `sound/wide.js`, `sound/nature.js` |
| Birds on the road | doves, mynas and egrets by the new roads fly up before the car | `envfx_sim.js` makeFlush |

Photos looked at first (only to look at, none is in the game): the Kali Gandaki's bed between Jomsom and Kagbeni and the mud houses of Kagbeni (loupiote.com), Shija Jhong and the cliffs at Chhoser (mustangtreknepal.com, hopnepal.com), the gorge at Kushma (wordpress.org photo directory), the road from Besisahar to Chame behind its waterfall (laughingsquid.com), Rupse Falls.

## The two cities (step 5, Dec 25)

**Galli**, 1.9 km: nine brick alleys, one car wide, through the old city behind its main street, round the house where one alley splits in two, and out on the far side. **Naya Sahar**, 2.9 km: a lap of the new city on the plain in the south west, over the flyover, by the bazaar and back under it.

| What | How | Where |
|---|---|---|
| The alleys' houses | the old city's own houses (kit), set in rows along both walls of every alley; the corner houses stand back a step where one lane turns into another; gaps are closed by brick walls or hold a small red shrine | `galli.js` (`galliPlan`), `housekit.js`, `houses.js` (`allHouses`) |
| What hangs there | bundles of cables from wall to wall, boards, drain pipes, pots, washing | `props.js` `alleyLife`, `propsmat.js` |
| The new city's ground | levelled between its streets, bare earth and gravel, no fields | `tools/world/make_land.py` (`CITY` in `plan.py`) |
| Its buildings | 1,491, worked out at the start in about a second, nothing to load: shop houses, brick houses, unfinished frames, offices, malls, glass towers, blocks of flats, walled plots | `naya.js` (`nayaPlan`: where), `nayamesh.js` (`buildNaya`: their shape in blocks of 128 m, a plain one from 330 m on) |
| Windows, shutters, goods, glass | painted in the wall's own shader: each pane has a room behind it, shops have shelves, clothes or posters | `nayamesh.js` `CITY_FACE`, worked into `fillmesh.js` `fillMaterial(tex, true)` |
| Boards | made up names in Nepali and English, drawn on one canvas at the start | `nayamesh.js` `NAMES` |
| Footpaths | 12 cm up, a kerb painted black and white; the wheels get up onto them | `nayamesh.js` `walk`, `track.js` `groundAt` |
| The flyover | walls where it climbs, single pillars where streets pass under it, 5.4 m clear | `netside.js` and `netmesh.js` (look `flyover`), `FLY` in `plan.py` |
| Street dust, filled trenches, iron covers | the street's own paint | `litepaint.js` `NET_PAINT` (road value -2) |

Photos it was built from: a Patan alley (cables across, eaves nearly meeting, hanging signs, a blue grey pipe), a Bhaktapur street with a small red shrine and brick paving between stone kerbs, the Gwarko flyover (black and white kerbs, low walls, coloured concrete and red brick houses with tanks on their roofs), New Road in Kathmandu (whole ground floors of shops, shutters and boards side by side, blue glass next to it), a street of four and five storey houses with awnings. `test/naya.mjs` checks where the buildings stand, that they are solid, the footpaths and the flyover.
`?city=off` leaves the new city's buildings out.

## Numbers

Lite: 1.0 to 1.2 M triangles and 180 to 240 draws on the new roads, 2.2 M and 510 at the tunnel's north mouth, where the whole old valley lies in view behind the hill (over the budget of 2.0 and 450). Low 1.6 to 3.0 M, High 3.1 to 5.0 M. On the western hills (step 2): Lite 1.1 to 2.2 M and 210 to 480, the most at the tea road's first rise with the hills, the highway and the valley in one view; Low 2.6 to 3.1 M and 670 to 860, High 4.4 to 5.0 M and 780 to 1,060. Lite now loads 65 MB. For that Lite leaves out farms and roadside houses past 1,500 m, rails and stones past 600 m and the lap's posts past 700 m (`houses` in `scenery.js`). After step 1 it was 61 MB and 430 MB on the graphics card (before: 54 and 346).

In the dry north and the gorge (step 4), and on the tea road with its new leaves: Lite 1.1 to 1.6 M triangles and 176 to 220 draws, Low 1.9 to 2.5 M and 264 to 391, Medium and High 3.6 to 5.0 M and 430 to 600, Ultra 3.9 to 4.7 M; at most 12, 15, 16, 16 and 16 pictures in one material; textures 246 MB on Lite, 492 on Low, 798 on Medium, 842 on High, 1,016 on Ultra; the first load 79, 135, 172, 172 and 177 MB.

In the two cities (step 5): Lite 1.4 to 2.0 M triangles and 150 to 350 draws, Low 2.2 to 4.0 M and 340 to 870, Medium, High and Ultra 3.6 to 6.2 M and 440 to 1,150, the most on top of the flyover; the first load 90 MB on Lite, 146 on Low, 184 to 189 above. Before `skyline.js` the new city took 2.9 M and 520 draws on Lite: it lies in the middle of the land, and everything behind its walls was drawn and painted over. Over the Lite budget of 2.0 M still: the tunnel's north mouth (2.4 M, 480 draws).

## The woods far off

Trees are drawn to 460 m on Lite and 880 m on High, and the wide land is seen for kilometres, so a wooded hill stood there bare as a dune. From where the last trees fade the land wears its woods in its own paint (`WOODS` in `terrain.js`), crown by crown and then their mean, from `worlds/bhaktapur/woods.webp`: how much of every 8 m of land the trees cover, written with the big map (`make_map.mjs`).

## Where a road leaves the lap

The lap's edge is open there, so a car can come round behind the rail and drive on over the land. The rail's own rule (`wallContacts` in `track.js`) then holds only for a car that came from the lap's side: before (Dec 25) such a car could be pushed 60 m to the nearest rail. Test 606 throws cars out of every such place and lets them wander.

## The realism pass (Dec 25)

Steps 1 to 3 were held against the first track's rules, old lap beside new road on Low, and put right: rock at the cuts, thickets, boulders and field walls at the edges, broken asphalt edges, hill grass drawn anew, two Poly Haven grounds, leafy tea hedges, stones on the shores, joints and cable sockets on the bridge. The rules as they now stand for a network are in `docs/TRACK_GUIDE.md`, "The same rules on a road network".

## Roads that meet

Test 599 walks every road: where two meet they are level, or one is on a bridge or in a tunnel, and nothing solid stands on a road. It was written after a lane was found that ran in under the highway's asphalt before it joined it (Chiya lane, since step 2) and a pole that stood on Jhulunge road.

## Joins beside a bridge, and high banks (Dec 25)

- Jharana road met the Karnali bridge road four metres before the steel bridge's end, so a car that turned onto it was still counted as on the river bank under it and fell 20 m. A bridge has to end on its bank before another road joins: the deck is 20 m shorter (`worlds/bhaktapur/roads.js`, `tools/world/plan.py`). Blocks stand round both corners (`netside.js`).
- On the smaller road's paving inside a mouth the bigger road's lean runs on under it (`join.flat`, `net.js`, `track.js`), not the bank beside it: where the bank is high the car sank up to 1.4 m (Khola road into Jharana road).
- The steel rail along the highway had no height of its own for the damage and stopped the game when it was hit (`REACH` in `homestead.js`).
- Tests 597 and 598 hold all three.

## Not there yet

Missions use the new roads since `claude/project-thread-zto2f3` ([MISSIONS_NOTES](MISSIONS_NOTES.md)), and in them there is traffic ([TRAFFIC_NOTES](TRAFFIC_NOTES.md)). The co-driver is silent there and the replay films from the roadside as on the lap. Never seen on a real graphics card.

## Sixteen pictures

From step 2 until step 3 the land read 17 pictures on Medium, High and Ultra (the far woods' picture was one too many), which a graphics card on Windows does not draw. The woods now ride in the light map's fourth number. `tools/measure/measure.mjs` ends with an error past 16: run it on low, medium, high and ultra before every push.
