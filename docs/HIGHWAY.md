# The highway across Nepal: how the world grows

Dec 29, 2026. The player's word of that day: highways only, one stretch after another, across all of Nepal; the towns stay as they are and get finer later; the idea behind it is long night travel with buses and trucks. The first stretch to come is Attariya west to Mahendranagar. **Its road and land are not built.** What stands here is how the world grows, measured on the real data of that stretch, and the tools for it. The work was stopped there on the player's word, because the game moves to a home of its own.

Read [PROVINCE](PROVINCE.md) (how the first road was built) and [NEXT_STRETCH](NEXT_STRETCH.md) (the order of the steps, what knows only the first road) before this.

## The decision
1. **One middle for all of Nepal.** Every stretch counts metres from the same `OX, OY` in UTM zone 44N (`tools/province/common.py`). Two stretches made at different times fit to the centimetre: the land computed for the western box and that of the first road differ by at most 5 cm where both have it. (Zone 44 reaches 84° E; go on in the same zone past it: at the far eastern border a metre is then about 0.6 % too long, which nobody can feel, while a change of zone would break the seams.)
2. **A stretch keeps only the land near its road:** blocks of 256 m within 3 km of it. What lies farther is the wide land (`far.bin`) for its height and one kind of cover every 64 m. So a file weighs what its road is long, not what lies in the box round it.
3. **One file a stretch, 30 to 50 km each,** opened when the car comes near and let go when it is far behind. At most two or three are held at once, so memory does not grow with the country. (Not built. See "What is missing".)
4. **What one place knows goes into one file,** `tools/province/stretches/<name>.json`, picked with `STRETCH=<name>`. Without it every tool works on the first road as before.

## Measured (Attariya to Mahendranagar, 39.4 km of road, two lanes all the way)
| | as one box | only near the road | the first road (15.4 km) |
|---|---|---|---|
| land | 944 km2 | 264 km2, 4,032 blocks | 340 km2 |
| heights, cover, shore in memory, one copy | 46.3 MB | 10.6 MB (23 MB with what it is read from) | 17 MB (32 MB with roads and streets) |
| the same to download | 2.5 MB | 0.6 MB, about 15 kB a km | 1.9 MB with roads and streets |

- Houses on the map: 177,418 in the box, 96,737 within 3 km, 3,947 within 60 m of the road. At about 9 bytes each that is 0.8 to 0.9 MB more. With side streets a stretch should come to roughly 50 kB a km (a reckoning, not measured), so 1,000 km of highway to about 50 MB on the server, of which a player loads only what they drive.
- One copy is held by the page and by each of its one to three workers. The boxes in which the nearest street, kerb and road are looked up are now kept only where there is something: the first road needs 43.6 MB a copy instead of 56.7, with the same answer at 600,000 places.
- A million heights are answered in 0.06 s.
- The map data of the stretch comes in 80 s, the ground is worked out in 26 s.

## What is there
| | |
|---|---|
| `tools/province/stretches/attariya-mahendranagar.json` | its bounds and the line of its road; it begins 2.4 km west of the ring, on the first road's own rows |
| `tools/province/band.py` | which blocks are kept, and their arrays for `land.bin` (`lay`); by itself it measures. `write.py` does not call it yet |
| `province/data.js` `sparseGrids`, `province/land.js` | the game reads such a file, and old files as before |
| `province/data.js` `readFar` | knows a `far.bin` without the earth's drop in it (`flat`), but `far.js` does not draw one yet |
| `test/band.mjs` | does the game read the blocks as the tools meant them |
| `tools/province/photos/highway-photos.ps1` | downloads the street photos of Attariya to Mahendranagar and the border, and of Attariya to the Karnali bridge at Chisapani: one every 20 m for each way of driving, the newest first. The player runs it with their own key; tried only against a made-up server, on PowerShell 7, not on Windows' own 5.1. It has not been run |

```
python3 -m pip install pyarrow shapely numpy scipy rasterio networkx pillow pyproj
export STRETCH=attariya-mahendranagar RAW=/tmp/sp/west OUT=/tmp/sp/west/steps
cd tools/province && python3 fetch.py && python3 ground.py && python3 band.py
```

## What is missing, in this order
1. **The exact next step: the big road.** `corridors.py` `ROADS` from the stretch's file, one road, `dual: false`, along `line`. `tables.py`, `outline.py`, `edges.py`, `facts.py` and `write.py` take a ring, a `highway` and a `main` for granted: let them skip those when `S_` (the stretch's file) has none. Then `write.py` calls `band.lay(...)` in place of its own whole grids, and drops houses, streets and water farther than 3 km from the road.
2. **The seam.** The first road's piece of this highway is called `mahendra west` and ends at x = -5,120. Its land runs over into the wide land from x = -4,160 on, so the seam belongs at about **x = -4,000**. Take its rows (place, height, width) as they are up to there and let the new ones run on from them.
3. **What the game's code knows of one place** (squares, crowds, towers, masts, old trees, gardens, zebras, signs, the ring, the lap; the table in NEXT_STRETCH): into the head of `land.bin` as `place` (`P.place` is there and empty), the first road's constants staying in force when there is none.
4. **A lap for any chain of roads:** there on the left, round, and back. `track.js` `lapPoints` knows only the first one.
5. **Far land without a drop:** `far.bin` has the round earth's drop baked in as seen from Dhangadhi. At Mahendranagar, 43 km off, that puts the hills 126 m too low. Leave it out of the file and take it off in `far.js`, counted from the camera, beyond `EDGE`.
6. **Several files at once** (engine work): every file knows its blocks (`P.band.has`); a spot belongs to the file that has its block, and where two have it a line across the road decides. Let the files overlap by some hundred metres, so the road is found on both sides of the line. The lap, the traffic and the test drive count metres along one loop today; they have to change over at the seam.
7. Then the looks, by the photos: PASSES and REQUESTS in `docs/recipe/`, on Low too. The new rule for the front row of houses (they stood too near the road) comes from the first road's branch.

## The road itself, from the map
Two lanes, one carriageway, all the way. The map marks 17 bridges, at these kilometres from the ring (their length in metres): 1.1 (96, the Mohana, on the first road's own land), 4.2 (70), 12.7 (252, the Donda), 15.2 (54), 18.3 (274), 23.4 (73, the Sunbara), 26.1 (87, the Syali), 29.9 (64), 31.0 (47), 33.2 (30), 34.7 (193, the Chaundhar), 35.4 (17), 37.4 (6), 39.1 (24), 40.4 (41), 40.7 (11), 41.1 (17). None is checked on a photo. An index of December 29 shows street photos on 99 % of the way to Mahendranagar, and on 59 % and 67 % of the two halves from Attariya to Chisapani.
