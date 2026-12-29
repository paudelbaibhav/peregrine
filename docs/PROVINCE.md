# The real country: how a province is built

Dec 29, 2026. The first piece is the road from the middle of Dhangadhi to the ring at Attariya, with everything 9 km round it: real length, real curves, real houses, real rivers and forest. The old world is untouched and stays beside it: `worlds/index.js` lists both, the menu lets one choose, `?world=sudurpashchim` opens this one.

## The rule of it
- **Real:** where the road, the streets, the houses, the water, the forest and the hills are, how wide the big road is, the names of towns, rivers and roads.
- **Made up:** every shop, school, hospital and product on a board. No maker's name or mark.
- **By rule from the houses and the street:** what a front looks like, what stands before it. Always the same thing in the same place.
- Photos are only looked at. Nothing from Google Street View.

## The parts
| | |
|---|---|
| `worlds/sudurpashchim/` | `world.js` (place, light, names, medals), `land.bin` (land, roads, streets, kerbs, water, cover), `homes.bin` (94,000 houses, 11 bytes each), `far.bin` (hills and snow), `map.webp` |
| `province/data.js`, `land.js` | read the files; answer for any spot: how high, road or footpath or field, how far to the kerb, the street, the water. The car's wheels and every drawn shape ask the same functions |
| `province/build.js`, `kit.js`, `street.js`, `plants.js`, `place.js`, `signplan.js` | pure numbers to shapes: ground and paving, houses, poles and lamps and fences and walls over water, trees and bushes, what stands along the streets, signs. They run in a worker (`worker.js`) and in Node (`node.js`) |
| `province/index.js` | asks for the pieces near the car, puts them on the scene, takes away what is behind. `REACH` holds how far each quality level sees |
| `province/paint.js`, `field.js`, `wires.js`, `boards.js`, `signs.js`, `life.js`, `far.js`, `walls.js` | how it all is painted |
| `province/flow.js` | who is on the road: eleven kinds of vehicles that keep to the left, follow, overtake and brake, nine kinds of people who walk and stand and step aside. How many and where follows the photos (`KINDS`, `CROWDS`, `MANY` for each quality level). Off in races, through the car on the test lap. `life.js` draws them (`go`) |
| `province/marks.js` | what stands there only once: the welcome board, gates, pylons, silos, painted walls, the new bridge being built beside the old one over the river (`Z` in `street.txt`: take that line and `one`, `rails` of `road.json` out when the new bridge is in use) |
| `province/season.js` | the colours of all that grows, in one place |
| `province/track.js` | the lap of the test drive and of the timed runs, what the car can hit |

## Making it
1. `tools/province/*.py` turn the open map data into `land.bin` and `homes.bin` (see the head of each file for its source); `far.py` the hills; `map.mjs` the map.
   `seen.py` reads heights and wall colours of the houses beside the road off the photos into `seen.json`, `hand.json` holds the 78 houses at the chowk, at Attariya and at the weakest places between that were set one by one (`add` puts one where the survey has none); the old trees that stand out on the photos are in `OLD` of `plants.js`; `write.py` lays both over the rule.
   `street/street.txt` is the log of the front rows as the photos show them, written down by eye, one short line for each house, tree, tower, wall, gate and board (its letters are explained at the head of `street/street.py`, which matches it to the survey's houses). `street/road.json` holds what was measured of the road itself: the openings of the middle strip, crossings, masts, green lane fields, bare edges, what grows in the strip, rows of parked vehicles, where the road is one and has no strip; `facts.py` lays it on the road's rows (`P.facts`, `R.strip`, `R.side`, `R.other` in the game). Both count metres along the lap (`street/lap.json`), on the way from Attariya to Dhangadhi: L is that way's left hand.
   After a change in `street.txt` only `write.py` runs again; after one in `road.json` `edges.py` and `write.py`; where the road opens or narrows `tables.py`, `outline.py`, `homes.py`, `edges.py`, `write.py`.
2. `tools/province/life/life.py` (Blender's bpy) builds the 28 street things, the vehicles (`moving.py`) and the people (`standing.py`); `KEEP=old.bin ONLY=a,b` builds only some; `look.py` draws them side by side.
3. `tools/province/boards/boards.mjs` and `signs.mjs` paint the shop boards and the road signs.

## How wide the road is
The highway is 13 m a side: from the strip a yellow line, three lanes of 3.2 m, a second yellow line, a metre, the lane for bicycles, the kerb. Measured from ten rows of photos (`street/across.py`): lamps to kerb 14.6 to 16.9 m, lamps to the fronts of the houses 25 to 30 m. It narrows to 10.5 m before the chowk, the ring and the river bridge, and is as the map has it south of the chowk. `street.txt` was read when the road was 10.5 m wide; `WIDER` in `street.py` moves its rows out. Main Road is still as the map's houses leave room for it, 7.3 m a side on average; its width was not measured this way and may well be too small too.

## Speed (Dec 29, strong PC, RTX 4060, test lap of 6.4 km through Dhangadhi)
Medium 13.9 ms graphics, 5.5 ms processor a picture; Low 9.4 and 4.2 (the first world: 14.4 and 8.9; 10.6 and 5.3). Memory level; three hangs under 0.1 s, all in the first second.

## What is a guess (Dec 29)
- The side of the road that leads north to Attariya: the photos look south, so its houses come from the survey (place, size) and by rule (color, floors, shops).
- No photo at all: metres 18,760 to 21,200, 26,980 to 27,130 and 29,460 to 30,940 of the lap, counted on the way from Attariya into the city; what stands there follows the survey and the rule.
- The road at 19,512 to 19,770 and 29,698 to 29,810 is drawn at full width; the map pulls it together there and no photo shows it.
- The river bridge stands as in July 2026: the old one in use, the new one beside it being built.
- The backs of houses, everything behind the front row, and how many people and vehicles there are at each hour.

## Looking at it
- `?world=sudurpashchim&view=01_lap&q=high` waits until all is there and holds still; `window.__view` moves the camera.
- `tools/province/pc/`: a computer with a graphics card runs `eyes.py`, does the jobs of `jobs.json` and sends pictures and numbers back to its own branch. `play.js` lets it play the game by itself.

`street/beside.py` lays the photos beside pictures of the game from the same 389 spots (`street/views.json`), whole or house by house, and makes the job for the strong PC. What it draws holds photos: only to look at, never into the repository.

## Checks
`node test/province.mjs` (a minute; `quick` leaves out the two long drives): size, real length, no house on a road or a street, no bumps where the wheels go, nothing standing where it should not, signs, whole shapes, the hills' edge, a careful driver both ways. `node test/flow.mjs`: the people and vehicles keep to their place, their share is the photos', full at the chowk, thin in the forest, none in a race. `test/template.mjs` runs it too.

## Growing it
Another piece of the country needs its own bounds in `tools/province/common.py`, its roads in `corridors.py`, a new folder in `worlds/`. Nothing in `province/` knows this one place except `track.js` (its lap), `signplan.js` (what its signs say), `place.js` (`SQUARES`), `flow.js` (`CROWDS`), `street.js` (`TOWERS`) and `plants.js` (`GARDENS`).
The pieces near the car are all that is held, so a bigger land costs download, not memory.

Far from the middle of the map the graphics card's 32 bits run short: hand it positions and matrices counted from the camera or from a piece's own corner (post.js `here`), or leaves smear and edges tremble.
