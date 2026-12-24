# The big map (`ui/bigmap.js`, Dec 24)

The wish: open the game and be in the world, like GTA; a big map; pick a time lap on it and be put on its start line; "don't crowd the map".

## What the player gets
- **M** (view button) opens it from the road and shuts it; also Esc, Map. Time stands still.
- The whole world from above, a blue arrow where you are, a pin on the start line of every time lap, numbered as in the list. The one under the cursor lights its road up in gold, with small arrows the way round and a chequered finish.
- Enter or a click starts it: the car stands on the line, 3, 2, 1. After the finish you drive on freely. In a time lap the map also has "Stop the time lap".
- Wheel zooms, dragging moves (right stick and triggers).

## How it works
- A page of the menu (`looks.map` in `main.js`), so keys, mouse and controller are the menu's own. Under it one 2D canvas, drawn only when something on it moved. The 3D world is not drawn meanwhile, so an open map rests a weak graphics chip.
- The land is a picture made beforehand: `node tools/worlds/make_map.mjs` (ten seconds, Python with Pillow) paints it from the game's own heights, ground, trees, houses, farms and river, to `worlds/<name>/map.webp` (270 KB) and `map.json`. Fetched when the map is first opened. **Make it again when land, houses or trees move.** It fades out away from the road, so a new track opens more of it.
- Road, routes, pins and names are drawn over it, sharp at every size. Names: `names` in the world's file.

## Something new on it
A place is `{ id, kind, title, x, y, line?, end? }`; a time lap's come from `runPlaces`. A new sort of thing: a line in `KINDS`, its places beside `runPlaces` in `main.js`, its rows in `pages.map`. `mapHtml` shows each kind under its own heading; the filter by kind belongs there, once there are two.

## Checks
`node test/bigmap.mjs`; the ways through it on the whole game: `node tools/measure/screens.mjs lite`.
