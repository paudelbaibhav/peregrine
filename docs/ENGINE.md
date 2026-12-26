# The engine

Dec 24, 2026, branch `claude/world-engine-zbo8w8`, on top of the twenty cars (`27e85c6`). It changes how the game is loaded, kept and drawn, never what it looks like or how a car drives.
The aim: one car and one loop today, a much bigger land tomorrow, for the same memory and the same work a frame.

## What it does, in five parts

1. **A light start.** The picture where the game last started stands at once (`ui/startpic.js`). What takes long is done ahead of time (`engine/made.js`, `baked/`), away from the page
   (`engine/worker.js`, `bcworker.js`) or in pieces with a breath between them (`engine/breath.js`), and the first drawing of every paint goes bit by bit (`warmup.js`). You drive as soon as
   the pictures round the start are there; the others get their full size while you drive. Medium, High and Ultra keep to 60 frames a second unless the menu says otherwise.
   Another car comes in where you stand (`main.js` `takeCar`, `car.js` `onCar`): only the car is loaded.
2. **Pieces.** The still world is 84 squares of 256 m (`engine/squares.js`); those within 2,600 m are open, nearest first. Where trees and stones stand is noted down (`engine/known.js`), and small things
   are asked for by place (`engine/spots.js`).
3. **The picture shelf** (`engine/library.js`, `engine/near.js`). Every surface picture at 1024, and 10 to 16 places at 2048 for those right before the eye. The size of the shelf is fixed, whatever the map. The models' own pictures are squeezed too (`engine/modelpics.js`).
4. **Draw once.** The car is one shape for its shadow, depth and mask (`engine/carshell.js`), and the far shadow map is drawn every second frame (`engine/shadows.js`).
   Since Dec 26 there is a fast start on top of all this: next section.
5. **It grows.** `tools/measure/grow.mjs` sets this world ten times one after another and drives past at 300 km/h.

## Counted (Medium, 1424 x 695, no graphics card)

| | Before | Now | Aim |
|---|---|---|---|
| Longest freeze at the start | 3.8 s | about 0.15 s | 0.1 s, **missed** |
| Download before you drive | 334 MB | about 125 MB (135 since the game opens at the house) | 100 MB, **missed** |
| Pictures on the graphics card | 1,136 MB | 689 MB | 700 MB |
| Draws a frame, average of the lap | 884 | 538 | about 550 |
| Another car | the whole game again | the car alone, about 3 s | the car alone |
| 44 km at 300 km/h | could not be tried | 800 MB on the card from first to last, shapes counted in | constant |
| Shader programs | 100 | 112 | |

Physics: the same files, the same numbers. The list of everything in the scene, corner by corner, is the same as in `27e85c6` on Medium and Lite.
**Not known:** frames a second on a real graphics card, and how it looks in a real browser. Only the test lap (Esc, Settings, Checks) shows that.

## The fast start (Dec 26)

The wish: "waiting for 2 min for just game load", every time, the first time worst, and the same again for another car or picture quality. What a start waited for, and what was done:

| It waited for | Now |
|---|---|
| Shaders: about 120, a quarter of a second to four seconds each on Windows, one after another, with the other processor threads idle | **The shader book** (`engine/shaderbook.js`, `shaders/*.json`): the whole list goes to the browser in the first second, and it builds them side by side while the page goes on. A shader that is not in the book is built when asked for, as before |
| 170 to 220 million triangles that nobody saw: everything was drawn once in full, to have it ready | One triangle of each thing, one copy of each set (`warmup.js` `little`). The graphics card gets the same shaders, pictures and shapes ready with it |
| Another car: that same work for the whole world | Only the car (`onlyOnce`) |
| Pictures squeezed anew when the browser had not kept them, and small copies never kept | Squeezed 3.5 times as fast, as machine code (`bcfast.js`, made by `tools/bake/bcfast.mjs` from `bcpack.c`; the same bytes), and every finished picture is kept |
| The plans of the roadsides, the old town and the new city, worked out at every start | Made ahead (`madePlan`, `engine/graph.js`); the biggest answers lie in files of their own (`APART` in `engine/made.js`), so the first ones are there at once |
| One file after another | Far land, car, driver, squares and models are sent for at once, the engine's own files from the list in the shader book (`engine/files.js` `openEarly`) |
| Medium, High and Ultra: the page loaded again | The game goes on where it is (`takeLevel` in `main.js`; `resize` in clouds, shadows and reflections, `refit` in the picture shelf). Low and Lite show another world: there it still loads again |

Measured on GitHub's Windows computer (4 threads, no graphics card), old and new game one after the other. The first four rows leave the drawing itself out. The computers differ by half; each pair was measured on one of them:

| | Before | Now |
|---|---|---|
| First start, Medium (three computers) | 49.0, 57.6, 71.5 s | 31.0, 36.9, 43.4 s |
| Every later start, Medium | 15.9, 18.9 s; by chance (first point below) 57.8 s | 8.2, 10.0, 12.3 s |
| First and later start, Low | 59.7 and 15.9 s | 38.2 and 10.6 s |
| Another car; Medium, High and Ultra | the whole world drawn again; a new start | 1.3 to 2 s; 1 to 2 s |
| Low, drawn by the processor: first, later, another car | 113, 76, 32 to 35 s | 76, 50, 11 to 19 s |

**Not known:** the times on a laptop with a graphics chip. The report of a drive says them:

Esc, Settings, Checks, Copy the drive report: every step of the last start in seconds, the starts before it, and how long a car or quality change took (`engine/loadtimes.js`).

**Three things found on the way, each worth knowing:**
- `carlamps.js` and `worldlight.js` both add to the same piece of three.js, and chance decided at each start which came first: half of all shaders were other ones each time. `carlamps.js` now asks for `worldlight.js` first. Whoever adds to `THREE.ShaderChunk` when a file is read must fix its order in the same way.
- The crash rehearsal at the start (`damageview.js`) broke parts off into the world, which was being drawn at that moment.
- From the second start on, the far hills showed the picture of their shapes where that of their brightness in the sun belonged: both were kept under one name (`himalaya.js`).

**Asking the graphics card anything makes the page stand still** until the browser's last shader is built (10 to 18 s here). `createShaderBook` asks for all it will need beforehand. New code asks nothing of `gl` while the game loads, and never `getProgramParameter`, `getError` or `readPixels`.

## After a change

| Changed | Do |
|---|---|
| a world, its land, houses, edges, plants, or a file that builds them (`tools/bake/sources.mjs` lists them) | `node tools/bake/bake.mjs` (about five minutes), commit `baked/` |
| a model of the world, `far/hima.bin`, `water/river.bin` | `node tools/bake/shapes.mjs` as well |
| a surface picture | `python3 tools/small/make_small.py` if it is new, so the 512 copy exists |
| a paint, a light, a material, a new car's paint | `node tools/bake/shaders.mjs lite low full` (about a minute), commit `shaders/`. `node test/shaderbook.mjs` says whether the book still fits. An old one is never wrong, only slower |
| anything | `node test/engine.mjs` says whether `baked/` still fits |

Without `baked/`, or with `?baked=off`, the game works everything out itself: slower to start, the same world. A new world needs its name in the list in `bake.mjs`.
Commit `baked/` once, when a piece of work is finished: it is 60 MB, and every version stays in the repository for good.

## Rules for what is built on it

- Something still goes through `made(name, make)`, or into a square; many small things go through `createSpots`. Nothing may walk over a whole list of the map every frame.
- Work of more than a few milliseconds at the start goes in a worker or takes breaths (`await breathe()`).
- A new surface picture takes a place on the shelf (48 places); it is not a texture of its own.
- What depends on the car reads `CAR` and `SPEC` when it needs them, or listens with `onCar(f)`; it keeps no copy from the start. What makes something for the graphics card can also let go of it.
- A new car needs nothing here.

## Limits

- The land's height grid and its light and paint maps are still one set for a whole map: 46 MB on the first land; since the wide land (Dec 25, two and a half times) its shape is in squares of 512 m (`landgrid.js`), light and paint maps still one. A much bigger land needs them cut into squares when it is made.
- A part of the car that a crash has bent is drawn by itself again until it is mended.
- The cars' models are not squeezed: `node tools/bake/shapes.mjs cars` does it, for about 80 MB more in the repository. Worth it only on a public server.
- A browser that can't use squeezed pictures (some phones; every PC can) has no sharp places: its surfaces stay at 1024.
- If a car can't be put in place, the page loads again with it, as before.

## Tools

- `node tools/measure/fingerprint.mjs medium > a.txt` on two versions, then `diff`: every call to the graphics card at ten places and on a drive. No difference: the same picture, bit for bit. `GAME=` another copy of the game, `TO=ultra` changes the quality first.
- `tools/measure/win/win.mjs`: first start, later start, car and quality change in a real browser; `.github/workflows/windows-load.yml` runs it on Windows, the old game beside the new one.
- `node test/engine.mjs`: files, squares, shelf, near map, squeezed models, pacing.
- `node tools/measure/grow.mjs medium 10`: the growth test.
- `node tools/measure/swap.mjs sabre talwar medium`: after a change of car nothing of the old one is left, and the new one is what a fresh start gives.
- `node --expose-gc tools/measure/loading.mjs medium`: memory, time and files of a start.
