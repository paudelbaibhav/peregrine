# The timed runs: ghost, start again, City, River and Mountain

December 23, 2026. Susheel's pick from a list of what the game still missed: "All five". These are the first three; the co-driver and the replay are built elsewhere.

## What the player gets

- **The big map (M)** has them all: the whole lap, City, River and Mountain, each with a pin on its start line, its length, its three medal times, the best time and the medal won ([MAP_NOTES](MAP_NOTES.md)).
- **The ghost** drives the best time of that run, see-through and pale blue, and is a pale dot on the mini map. It can't be hit. It fades out when it is closer than 7 m, so it never fills the picture.
  Settings, Camera and screen, Ghost car switches it off.
- **Start again** is a row in the pause menu, second while a run is on (Esc, down, Enter) and under the cursor for half a minute after one (Esc, Enter). A click on the result does the same. No key of its own.
- **A short run** starts from standing, like the lap. Its finish is a low curtain of light across the road, the last 300 m are counted down, and the white bar on the mini map moves there.

## The medal times: one place

`worlds/bhaktapur/world.js`, `medals`: `[bronze, silver, gold]` in seconds. **They are a first guess.** A test driver took these times from standing starts, and Susheel hasn't driven for them yet:

**The tracks of the wide land (Dec 25)** are runs too (`route` set, [WORLD_ROADS_NOTES](WORLD_ROADS_NOTES.md)): the same clock, ghost and medals, told how far along the track's own way the car is.

| Test driver | Whole lap | City | River | Mountain |
|---|---|---|---|---|
| Easy, up to 110 km/h | 3:30.8 | 65.5 | 42.9 | 102.8 |
| Medium, up to 130 | 3:17.0 | 60.7 | 40.3 | 96.0 |
| Brisk, up to 150 | 3:08.2 | 57.0 | 38.8 | 91.7 |
| Fast | 2:59.4 | 53.2 | 37.1 | 87.9 |
| **Bronze, silver, gold** | **3:40, 3:25, 3:12** | **1:09, 1:03, 0:58** | **0:45, 0:42, 0:39.5** | **1:47, 1:40, 1:33.5** |

Bronze is about 4% over the easy driver, silver 4% over the medium one, gold 2% over the brisk one. A medal is worked out from the best time whenever it is shown, so changing a target changes the medals already won.

## How it is built

| File | What |
|---|---|
| `runs.js` | The runs of a world, from its `sections` and `medals`. A world of one section has only the whole lap |
| `laps.js` | The same clock for all of them: `setRun` says from where and how far |
| `ghost.js` | The recording: place, heading, roll and steering 20 times a second, as text. 21 KB for a lap of 3:31. At most 3 mm beside the real drive |
| `runbook.js` | Best time and ghost of every run in the browser: `peregrine.bestLap.<world>.<car>[.<setup>][.run.<name>]`, and the same with `ghost`. The whole lap's key is the old one |
| `ghostcar.js` | Draws the ghost and the finish, with one shader for both |
| `cars/sabre_ghost.bin` | The light car: 5,600 triangles, 119 KB, from `tools/ghost/make_ghost.mjs` |

- **One car, one setup, one ghost.** A best lap driven in Slide is not raced in Standard.
- **A best lap from before has no recording.** Until it is beaten, the fastest lap driven since is the ghost. Then the ghost is always the best lap.
- **The physics never reads any of it** (test 591b). Same inputs, same drive, with or without a ghost.
- **The ghost has no height of its own:** it stands on the road where it was, by the same sums as the car.
- **Why not the look the car has after R:** that is the whole car, 340,000 triangles and about 60 draws. This is 11,200 and two.
- **The mask** (`post.js` `attachGhost`): the ghost counts as car for the smoothing and the motion blur, so it stays sharp.

## Checks

`node test/runs.mjs` (586 to 593), and in the played game `tools/measure/play.mjs`, `screens.mjs` and `together.mjs` (with the replay, a crash and the co-driver).

What it costs: one shader, two draws and 11,200 triangles while a ghost drives, one draw near a finish, 119 KB to download, nothing in free drive. Whole lap on Lite: at most 1.98 M triangles and 429 draws (limits 2 M and 450).

Pictures drawn without a graphics card (Mesa's software driver, Dec 23) show the ghost on Lite and Low: on the mountain, in a city street and before the finish at the market.

## Not known

Whether the medals feel fair, and whether the ghost is easy enough to see on a real screen: `FRAG` in `ghostcar.js` holds its colour and strength in one line.
