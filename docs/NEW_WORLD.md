# A new world: the template

From an idea to a world the player can choose. This page is the order of work and what each file wants. How to make each part good
is in [TRACK_GUIDE.md](TRACK_GUIDE.md) (stages 1 to 14); the bar it must meet is in [UPGRADE_MAP.md](UPGRADE_MAP.md). Neither is repeated here.

**A world is a folder: `worlds/<name>/`.** Everything that belongs to one place stands in it. No other file of the game changes: `world.js`
picks the world, checks it and hands its numbers to everything else. `worlds/meadow/` is the smallest one that works. Copy it to begin.
`worlds/bhaktapur/world.js` has everything a world can have, with a comment on each number.

## 1. The idea
From Susheel: where it is, what the lap drives through, the mood, the season and the hour. Write one page: the lap, its parts, what stands beside each.

## 2. The lap drives (an hour, no pictures yet)
1. Copy `worlds/meadow/world.js` to your folder and add one line to `worlds/index.js`, with `hidden: true` until it is finished.
2. Set `place`, `time`, `base` (the height that is 0 in the scene), `layout`, `adjust`, `heights`, `sections`, `start`. `home` (`{ at, side }`: where along the road the player's house stands) can be left out: then the base is the start line.
3. Make its first land and check it:
```
node tools/worlds/first_land.mjs <name>
WORLD=<name> node tools/edges/make_land.mjs
WORLD=<name> node tools/worlds/check_world.mjs
```
4. Drive it: `http://localhost:8000/?world=<name>`. Change the lap until it is fun. After each change run the three lines again (10 s).

A mistake in the file is said in words ("hairpins names "T9", which is no turn of the layout"), in the page and in the check.

| In `world.js` | What it is | Leave it out |
|---|---|---|
| `layout`, `adjust` | straights and arcs; the two straights and the one `'CLOSE'` arc are solved so the lap closes | never |
| `sections` | which kind of land each part is: `city`, `river` (valley, farms, forest) or `mountain`. Edges, trees, houses, sound and light follow from it. One part from 0 to 0 is the whole lap | never |
| `heights` | height above the sea by metre of the lap. It ends as high as it began | never |
| `alley`, `square`, `noYards`, `hairpins` | turns, by their names in the layout | nothing special there |
| `setpieces`, `stretches`, `mountain`, `puddles` | what stands at the edges by hand; the rest the land decides (stage 3) | the land decides all |
| `ford` with `river`, `roadWater` | where the lap crosses the river, and the whole water: fall, pool, pond, outlet | a dry world |
| `jungle`, `views`, `chautari`, `noFarms`, `spots` | the thick wood; open views; resting places; no farms here; names for the benchmark lap | none, or the world's name |
| `routes` | the tracks over the roads past the lap: `{ id, title, sign, about, from: [road, m], via: [road, ...], to: [road, m] }`; `'today'` is the lap (`routes.js`) | no tracks |
| `medals` | bronze, silver and gold for the whole lap (`lap`) and for each section, in seconds ([RUNS_NOTES](../RUNS_NOTES.md)). Each section is a short run by itself | runs without medals |
| `garage` | a sunny, open spot on the lap: the garage's room stands there, so the sun can light the car in it (the room hides the world; the second number is not used any more) | where the player stopped |
| `files.far` | the real mountains in the distance (stage 9) | sky down to the hills |

## 3. The real land
`first_land.mjs` gives rolling hills with grass, earth and rock. It is for driving, not for keeping. For the finished world bake it in Blender (stage 2) into
the same folder with the same file names. **Do not run `tools/build_terrain.py` here as it stands: it always writes into `terrain/` and would replace the first world's land.** The way round it: [recipe/PASSES](recipe/PASSES.md), pass 3. Then `WORLD=<name> node tools/edges/make_land.mjs`: it notices a new bake and does the rest.

The big map's picture (last, once the land, houses and trees stand): `WORLD=<name> node tools/worlds/make_map.mjs`, then `map: './worlds/<name>/map'` in `files` and a few `names` ([MAP_NOTES](../MAP_NOTES.md)). Without it the map shows the road alone.
With a river: `WORLD=<name> node tools/water/river_grid.mjs /tmp/river`, then `python3 tools/water/bake_river.py /tmp/river worlds/<name>/river.bin`, and name that file in `files.river`.

## 4. What makes it this place
In this order, each finished before the next, looking at it in the game all the way (stages 4 to 11): road, edges, buildings, ground, trees, water, sky and far
land, life, sound. What is still shared by all worlds, and what to do when yours needs its own:

| Shared now | When a world needs its own |
|---|---|
| the house kit (`houses/`, Newari houses) and the shops | give `files` a `houses` folder and read it in `housemat.js` where `./houses/` stands; a new kit comes from `tools/houses/` |
| the ground pictures (`terrain/*.webp`) | name others in your `land/terrain.json` under `grounds`; three of them (soil, rock, field) are set in `terrain.js` `OWN` |
| the trees and plants (`vegetation/`, `vegplace.js` ZONES and SPECIES) | a list of species per world, read by `vegplace.js` |
| stalls, farms, shrines (`fillmesh.js`) | new builders beside the old ones; `fill.js` places by the kind of land |
| the light and colour look (`light.js`, `post.js`) | the hour and the date alone change it a lot: try those first |

Whatever you loosen, loosen it for every world: a field in `world.js` with a value for "none" in `world.js`' `MAY` list, never an `if` on a world's name.

## 5. Finished
- Worked out ahead of time: its name in the list in `tools/bake/bake.mjs`, then `node tools/bake/bake.mjs <name>` and commit `baked/<name>` ([ENGINE](ENGINE.md)). Without it the world drives too, but starts slowly.
- The bar in UPGRADE_MAP.md, every line, and the budgets, measured in this world.
- `node test/all.mjs` for both cars. `test/template.mjs` checks every world in the list, yours too.
- The first world has not changed: `node tools/measure/fingerprint.mjs` gives the same lines before and after.
- Take `hidden: true` off its line in `worlds/index.js`. Best laps are kept for each world and car by themselves.
