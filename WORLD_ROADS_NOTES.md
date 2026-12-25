# The roads past the first lap (Dec 25, 2026)

The player's words: "Can I travel from one map to another map, like literally without leaving the road?", "make it a real world. Map, and then only separate the track, like from here to here", then "Build it" and "Don't make random use internet hot reference image".
So there is one land with one network of roads; a track is a route on it. Built in five steps:

1. **Done: the wide land, the highway round it, the tunnel, and the main roads that join it to the first lap.**
2. **Done: the western hills, with the first three tracks: Nagbeli, Chiya Bari, Surung.**
3. The river and the south: three bridges, Karnali Pul, Jungle Safari. 4. The dry north and the gorge: Baluwa Kholsa, Jharana, Jhulunge Pul. 5. The cities: Galli, Naya Sahar.

The plan of all of them, with their lines, widths and joins, is `tools/world/plan.py`; `BUILT` in it says which ones stand. Each track's route is written here when it is built.

## What it is

- The land is 4,866 x 4,354 m (it was 3.1 x 2.8 km). The first lap, its city, river, house and missions stand where they stood: a car that never leaves the lap is driven by the same numbers to the last bit.
- **Rajmarg**, the highway: 9.7 km round, four lanes, 17.2 m paved, a grass strip between kerbs, one concrete bridge (110 m) and one tunnel (720 m).
- **Purano Sahar road, Karnali road, Purba road, Nadi road** (over the gorge on an orange steel arch) and **Summit road** join it to the lap at the metres 4,264, 290, 1,498, 600 and 2,968.

- **Nagbeli road**: twelve hairpins up one spur (112 m in 2.4 km), over the top and down to the highway. **Chiya road** and **Chiya lane**: 4.1 km between round hills covered in tea. **Danda road**: along the ridge, over the tunnel.

## The tracks

A track is a way over the roads, from a start to a finish; the clock, the ghost, the medals and the arrows of light at its turns belong to it (Map, Tracks). The list stands in `worlds/bhaktapur/world.js`, `routes`; `routes.js` finds the joins.

| Track | Length | From | Over | To |
|---|---|---|---|---|
| Nagbeli | 4.6 km | the lap above the city | Nagbeli road | the highway by the Summit road |
| Chiya Bari | 3.7 km | the highway in the north | Chiya road, Danda road | Nagbeli road, above the highway |
| Surung | 4.8 km | the old city | Purano Sahar road, the highway, the tunnel, Summit road | the lap at the summit |

The car is looked for along the way only near where it last was, so a short cut never counts; past 45 m from it the screen says "Back to the track". The clock itself is the lap's own (`laps.js`), told how far along the way the car is.
**The medal times are a first guess** from a test driver with easy driving: gold is what it needs at 7.5 m/s2 in the bends, bronze a little over 5.

## The tea

`tools/world/tea.py` lays the hedges out, `tea.js` draws them, `teafield.js` says where they are (the car is held by them, the big map paints them). 92 hectares, 230 thousand pieces of hedge in rows 1.5 m apart along the hillside, a row left out here and there as a pickers' path. Real hedges stand round the camera (Lite 62 m, Low 95 m, above that 130 m); beyond that a cloth over the hills with the same rows painted on it. The land's painting asks the same file, so after a change: `all.sh`, then the bake.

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

## Numbers

Lite: 1.0 to 1.2 M triangles and 180 to 240 draws on the new roads, 2.2 M and 510 at the tunnel's north mouth, where the whole old valley lies in view behind the hill (over the budget of 2.0 and 450). Low 1.6 to 3.0 M, High 3.1 to 5.0 M. On the western hills (step 2): Lite 1.1 to 2.2 M and 210 to 480, the most at the tea road's first rise with the hills, the highway and the valley in one view; Low 2.6 to 3.1 M and 670 to 860, High 4.4 to 5.0 M and 780 to 1,060. Lite now loads 65 MB. For that Lite leaves out farms and roadside houses past 1,500 m, rails and stones past 600 m and the lap's posts past 700 m (`houses` in `scenery.js`). After step 1 it was 61 MB and 430 MB on the graphics card (before: 54 and 346).

## The woods far off

Trees are drawn to 460 m on Lite and 880 m on High, and the wide land is seen for kilometres, so a wooded hill stood there bare as a dune. From where the last trees fade the land wears its woods in its own paint (`WOODS` in `terrain.js`), crown by crown and then their mean, from `worlds/bhaktapur/woods.webp`: how much of every 8 m of land the trees cover, written with the big map (`make_map.mjs`).

## Where a road leaves the lap

The lap's edge is open there, so a car can come round behind the rail and drive on over the land. The rail's own rule (`wallContacts` in `track.js`) then holds only for a car that came from the lap's side: before (Dec 25) such a car could be pushed 60 m to the nearest rail. Test 606 throws cars out of every such place and lets them wander.

## Not there yet

No mission uses the new roads. The co-driver is silent there and the replay films from the roadside as on the lap. No crossing for people is painted. Never seen on a real graphics card.
