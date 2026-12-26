# The big map (`ui/bigmap.js`, Dec 24)

The wish: open the game and be in the world, like GTA; a big map; pick a time lap on it and be put on its start line; "don't crowd the map".

## What the player gets
- **M** (view button) opens it from the road and shuts it; also Esc, Map. Time stands still.
- The whole world from above, a blue arrow where you are, a pin on the start line of every time lap, numbered as in the list; a mission's pin carries its logo instead (`ui/missionlogos.js`, Dec 26). The one under the cursor lights its road up in gold, with small arrows the way round and a chequered finish.
- Enter or a click starts it: the car stands on the line, 3, 2, 1. After the finish you drive on freely. In a time lap the map also has "Stop the time lap".
- Wheel zooms, dragging moves (right stick and triggers).

- Since the missions (Dec 24, [MISSIONS_NOTES](MISSIONS_NOTES.md)) it shows one list at a time, so it stays uncrowded: missions of class A, B or C, or the time laps. Left and right or a click turn the list; a mission picked is led to, not jumped to.

## How it works
- A page of the menu (`looks.map` in `main.js`), so keys, mouse and controller are the menu's own. Under it one 2D canvas, drawn only when something on it moved. The 3D world is not drawn meanwhile, so an open map rests a weak graphics chip.
- The land is a picture made beforehand: `node tools/worlds/make_map.mjs` (ten seconds, Python with Pillow) paints it from the game's own heights, ground, trees, houses, farms and river, to `worlds/<name>/map.webp` (270 KB) and `map.json`. Fetched when the map is first opened. **Make it again when land, houses or trees move.** It fades out away from the road, so a new track opens more of it.
- Road, routes, pins and names are drawn over it, sharp at every size. Names: `names` in the world's file.
- Since the wide land (Dec 25, [WORLD_ROADS_NOTES](WORLD_ROADS_NOTES.md)) the picture holds all of it (2432 x 2176, 498 KB), and every road past the lap is drawn over it by its width, dashed in the tunnel, with its name (`names` in `net.js`).

## The names (Dec 26, `ui/mapnames.js`)
The wish: "the name on maps are too big ... the name should be visible when we zoom on map like real google map". Small letters (11 to 13 points) that stay the same size at every zoom; far out only the big places and the highways, the smaller roads and rivers as you come closer, a road's name along the road. No name lies on another, on a pin or on the arrow: the more important one stays. When a kind of road or place comes in, and how big: `NAMES` in that file; a place's own number stands beside it in the world's file.

## Something new on it
A place is `{ id, kind, title, x, y, line?, end? }`; a time lap's come from `runPlaces`. A new sort of thing: a line in `KINDS` and in `TABS`, its places in `mapLists` in `main.js`, its rows in `pages.map`.

## Checks
`node test/bigmap.mjs`; the ways through it on the whole game: `node tools/measure/screens.mjs lite`.
