# The next stretch of highway: what its builder needs

Dec 29, 2026, from the one who built Dhangadhi to Attariya (15.4 km). The user's word of that day: highways only from now on, across Nepal; the towns stay as they are and get finer later. Read `docs/PROVINCE.md` first; this page is only what changes when the land gets longer.

## From nothing to a drive, in this order
```
python3 -m pip install pyarrow shapely numpy scipy rasterio networkx pillow pyproj mapbox_earcut
export RAW=/tmp/sp OUT=/tmp/sp/steps
cd tools/province
python3 fetch.py          # roads, houses, water, land, heights, cover: half a minute for 340 km2, no key
python3 ground.py         # the land without its roofs and trees
python3 corridors.py      # the big roads traced
python3 heights.py        # how high the houses are; needs the roads, some minutes for 30,000 houses
python3 tables.py && python3 outline.py && python3 homes.py && python3 edges.py && python3 write.py      # 100 s together
node map.mjs && python3 map.py
DEM=<folder of the 90 m tiles> python3 far.py      # hills and snow; only when the middle moves
```
Then `node test/province.mjs`, and `?world=<name>` in the browser. After a change in `street.txt` or `hand.json` only `write.py`; in `road.json` `edges.py` and `write.py`.

## What knows this one place
Everything else is general. Change these, or better: move them into one file per stretch first and let the scripts read it, so that two stretches can live side by side.

| where | what |
|---|---|
| `common.py` | `GAME` (the folder in `worlds/`), `X0 Y0 X1 Y1` (the land). Keep `OX, OY` and the UTM zone (32644 reaches from 78 to 84 east): with the same middle two stretches fit together to the centimetre |
| `corridors.py` `ROADS` | the big roads: a few places on each, metres. The trace follows the map's own lines between them. `dual`: two carriageways |
| `tables.py` `ROUND`, `RING`; `outline.py`; `edges.py` | the ring at Attariya, the only one it can build. A stretch without a ring needs `outline.py` to skip that part |
| `homes.py` (line with `att`, `mid`), `outline.py` `town` | the middles of towns: more floors, more shops, more asphalt near them |
| `outline.py` `known`, `facts.py`, `street/` | what the photos showed, by metres along this lap |
| `write.py` `places`, `world.js` | names of towns, rivers, roads |
| `province/track.js` | the lap (both sides of the road as one loop) and the timed runs |
| `province/signplan.js`, `place.js` `SQUARES`, `flow.js` `CROWDS`, `street.js` `TOWERS`, `plants.js` `OLD`, `GARDENS`, `marks.js` | signs, squares, crowds, towers, old trees |

## What grows with the length
Measured on this stretch: 12.3 x 27.6 km, 340 km2, 94,000 houses.

| | now | grows with |
|---|---|---|
| `land.bin` | 1.9 MB to download, 17 MB unpacked, 0.25 s | the area of the box, not the road. Cover and shore (8 m squares, 5.3 MB each) and the heights (16 m, floats, 6.6 MB) are whole grids |
| `homes.bin` | 0.8 MB, 11 bytes a house before packing | houses |
| in memory | about 25 MB a copy; the page and each of its 1 to 3 workers holds one | the area |
| on the graphics card, pieces in the scene | the same at km 1 and km 15 | nothing: only what is near is held |
| time to open | 5 to 6 s on the strong PC | hardly |
| `map.webp` | 1.3 MB | the area |

So the road's length is free, the empty land beside it is not. Attariya to Mahendranagar as one box beside this one would be about 50 x 35 km, five times the area: some 130 MB a copy, half a gigabyte with the workers. Too much for the weak laptops. Two ways:

1. **First, simple:** the stretch is a world of its own, its box as narrow as it can be (3 km each side of the road), its own line in `worlds/index.js`. Nothing in `province/` has to change for that. Outside 3 km write one flat value into cover and shore: it packs to nothing.
2. **Then, to drive on without a stop:** the province as several boxes ("sheets"). Not begun; see "Several stretches at once" below.

Also:
- Places far from the middle: 32 bits hold 4 mm at 50 km, fine for the wheels, not for leaves. Hand the graphics card positions counted from the camera or from the piece's corner (`post.js` `here`).
- One metre of UTM is 0.4 mm short here. No matter.
- A real country has few vehicles on 40 km: `flow.js` counts by metre of road near the car, not by the length.

## Several stretches at once: how I would build it
Today `province/index.js` opens one `land.bin`, `homes.bin`, `far.bin`, makes one `P` (`data.js`), one `L` (`createLand(P)`), one `H` (`readHomes`), and hands the same files to each worker. Everything that asks for a spot goes through `L.at`, `L.pave`, `L.drive`, `homes.around`.

1. **Files:** a stretch is a folder `worlds/<province>/<stretch>/` with its own `land.bin` and `homes.bin`, 15 to 20 km of road, a band of 3 km each side; `world.js` lists them with their boxes. `far.bin` and the map stay one for the province. The same `OX, OY` for all, so x and y mean the same place everywhere.
2. **The seam:** both boxes hold 200 m of the same road, cut from the same row of the table (height, width, direction equal to the centimetre), on open ground, never in a town or on a bridge. Build the tables of the whole road first, then cut them.
3. **A chooser:** `openProvince` keeps a list of open sheets and gives out one `L` and one `H` that look up the sheet by x, y (a road's rows get an offset, so that `road` and `s` stay one number each) and pass the question on. Outside every open sheet: flat field at the height of the nearest edge. Nothing else in `province/` needs to know.
4. **Opening and closing:** open the next sheet when the car is within 3 km of its box (0.3 s of unpacking, in a worker, handed over as transferred arrays), close one when the car is 5 km out and no piece of it is on the scene. The workers get the same message. At most three open: about 75 MB a copy.
5. **What is counted along the whole road** (`track.js`, `signplan.js`, `wires`, `flow.js`) has to be made per sheet, with numbers that start from the sheet's own first metre, or the look of a place changes when the neighbour opens.
6. **Tests:** drive both ways over every seam (no step over 1 cm, no gap in kerb or lines, no house twice), memory after 40 km as after 5 km, the same picture of a place whichever way one came.

## What I would do differently
1. **Measure the road's width and the houses' distance first, from rows of photos** (`street/across.py`; it needs pycolmap). I guessed the lens and read everything off single photos: the highway came out 10.5 m a side instead of 13 to 14, and all that stands beside it too near and so a third too large. The map's own lines are no help: its two carriageways are drawn 14 m apart, the real ones lie 17. A lens cannot be found from driving straight on; fit it on upright things.
2. **Lay the survey's outlines over the photos before writing down a single house.** Then most lines in `street.txt` only need floors, color and kind; the place is the survey's.
3. **Write the road's facts first** (openings of the strip, edges with or without a kerb, lines, lamps, poles, what grows in the strip). They are seen all the time and were right after one round. The houses took ten.
4. **Look at the game from the photos' own places from the first hour** (`tools/province/pc/`), under a grey sky as in the photos: colors compare only so.
5. **Compare a wall with the road beside it, not wall with wall.** The photos are darker as a whole.
6. **A second pair of eyes** that writes a list by x, y found more in an hour than I in three.
7. On open highway between towns most of it is by rule: fields, sal forest, a village every few km. Get the rule right (tree height, row of trees, edge of the road, poles) and check it at 20 places, not at 400.

## Photos
Only to look at. Never a photo, a crop, a readable shop name or a number plate in the repo. No Google Street View. Mapillary's are free to look at through its site; the user's own came locked, on a branch that is never merged.
