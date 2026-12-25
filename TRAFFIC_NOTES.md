# The traffic in the missions (Dec 25)
What was asked for: traffic only in missions, "not crowded", cars only, light copies of our own 20 cars, none in a race against the clock.

## What there is
- Eight of our own cars (`traffic.js` `MODELS`): khukuri and sabre most often, then kunai, kodachi, kaiken, tanto, bodkin, nodachi; never the one you drive. Everyday paints, dust low on the body, red Nepali plates with made-up numbers.
- **Who comes** (`TRAFFIC`): one towards you about every 12 s in class A, 9 in B, 7 in C at an ordinary pace, and a slower one your way every 450 to 640 m; ten at most. The same on every picture level.
- **Where:** highway, main roads, city streets and the lap; the narrow hill lanes in B and C only, half as many (`few`), and there a slow one that you follow blinks, draws to the left and lets you by (`let`); never alleys, sand, dirt, the ford, the hanging bridge, timed laps or the ten tracks.
- **How they drive:** on the left, along the way the mission shows, both ways; slower in bends, behind others and behind you; they brake and blow the horn when you stand in their way, and go round what stands at the kerb. Where a side road meets a big one at a sharp angle they swing out as a real car must (`roundIt`), and one waits for the other there (`tight`).
- **Hit one** and both are thrown by their weights (`crash.js` `carsHit`), your car dents, the other lies there with its hazard lights; after 6 s standing it fades and can be driven through. Crashes still cost nothing.
- Parked cars: `cars` of a mission (Bazaar parking has four beside its space).

## How it is built
| File | What |
|---|---|
| `traffic.js` | All of it but the drawing: plain logic, stepped with the physics. `save`/`load` belong to the replay's tape, so a replay shows the same cars |
| `trafficcars.js` | The drawing: per model three sizes (27,000 triangles up to 26 m, 6,900 up to 90 m, 1,250 beyond), one instanced draw each and one material for all; two smaller sizes throw the shadows |
| `cars/<id>_traffic.bin` | The copies, about 0.5 MB each, fetched once the game is on the road. Made from the cars' own models: `sh tools/traffic/all.sh` (`tools/traffic/make_cars.mjs` says how). No car's own file is touched |
| `sound/around.js`, `sound/nature.js` | The nearest one going by (its pitch falls with it) and its horn |
| `main.js` `trafficStep` | Starts it with a mission, gives it the new way when you leave the old one, lets it drive off afterwards. `?traffic=off` |

**Another car in it:** its line in `MODELS` and `OFTEN`, and its model in `tools/traffic/all.sh`.

## What it costs
Ten cars ahead of you at once, as close as they come (`BUSY=1 node --expose-gc tools/measure/measure.mjs lite market`): about 70,000 triangles and 13 to 19 draws, 3 to 5 % of a frame on Lite; the thinking takes 0.04 ms a picture. No new picture but the plates, 3.9 MB more to download.

It is paid for many times over: **what a hill hides is no longer drawn** (`skyline.js` `hillsOf`, on every level), and in the tunnel only what its two ends show. On Lite the tunnel's north mouth went from 2.6 M triangles and 530 draws to 1.5 M and 260, the climb from 1.9 to 1.6 M.

## Times
The missions' times have room for it: `BUSY=1 node tools/missions/times.mjs kunai` drives them in the traffic, three times each, beside an empty road. 3 to 5 s on the lap, up to 22 s from the village to the temples in class C. Still a guess until somebody drives them.

## Checks
`node test/traffic.mjs`: sizes and weights as the cars' files have them, how many come, that they keep left and apart, never jump, stop for you, a crash that keeps its push and wins nothing, the replay to the last bit. `node test/skyhills.mjs`: 9,800 pieces that hills hide, none of them in sight after all.
Pictures of a mission with its traffic: looked at on Lite and Low. Not seen on a real graphics card; the plates' writing and the sound were not seen or heard here.
- **A round** (missions with stops): the traffic lies along the whole way from the start, not only up to the next box; leave the way and it follows the one that is shown (`trafficStep` in `main.js`).
