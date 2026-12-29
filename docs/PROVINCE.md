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
| `province/track.js` | the lap of the test drive and of the timed runs, what the car can hit |

## Making it
1. `tools/province/*.py` turn the open map data into `land.bin` and `homes.bin` (see the head of each file for its source); `far.py` the hills; `map.mjs` the map.
   `seen.py` reads heights and wall colours of the houses beside the road off the photos into `seen.json`, `hand.json` holds the 78 houses at the chowk, at Attariya and at the weakest places between that were set one by one (`add` puts one where the survey has none); the old trees that stand out on the photos are in `OLD` of `plants.js`; `write.py` lays both over the rule.
2. `tools/province/life/life.py` (Blender's bpy) builds the 28 street things, the vehicles (`moving.py`) and the people (`standing.py`); `KEEP=old.bin ONLY=a,b` builds only some; `look.py` draws them side by side.
3. `tools/province/boards/boards.mjs` and `signs.mjs` paint the shop boards and the road signs.

## Looking at it
- `?world=sudurpashchim&view=01_lap&q=high` waits until all is there and holds still; `window.__view` moves the camera.
- `tools/province/pc/`: a computer with a graphics card runs `eyes.py`, does the jobs of `jobs.json` and sends pictures and numbers back to its own branch. `play.js` lets it play the game by itself.

## Checks
`node test/province.mjs` (a minute; `quick` leaves out the two long drives): size, real length, no house on a road or a street, no bumps where the wheels go, nothing standing where it should not, signs, whole shapes, the hills' edge, a careful driver both ways. `node test/flow.mjs`: the people and vehicles keep to their place, their share is the photos', full at the chowk, thin in the forest, none in a race. `test/template.mjs` runs it too.

## Growing it
Another piece of the country needs its own bounds in `tools/province/common.py`, its roads in `corridors.py`, a new folder in `worlds/`. Nothing in `province/` knows this one place except `track.js` (its lap), `signplan.js` (what its signs say), `place.js` (`SQUARES`), `flow.js` (`CROWDS`), `street.js` (`MASTS`, `TOWERS`) and `plants.js` (`GARDENS`).
The pieces near the car are all that is held, so a bigger land costs download, not memory.

Far from the middle of the map the graphics card's 32 bits run short: hand it positions and matrices counted from the camera or from a piece's own corner (post.js `here`), or leaves smear and edges tremble.
