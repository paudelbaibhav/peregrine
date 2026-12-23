# The replay (Dec 23 2026)

Pause menu, Watch the replay: the last timed lap, the last crash or the whole drive (eight minutes at the most), filmed from the roadside. A page of the pause menu, in every mode; it ties up no key of the drive.

| File | What it does |
|---|---|
| `replay.js` | the tape (what is written down while you drive) and the player (drives it again) |
| `replaycam.js` | the film crew: where each camera stands, how long its shot lasts, how it follows the car |
| `replayshow.js` | the film running: pause, jumps, slow motion, which camera, the bar under the picture, its keys and buttons |
| `main.js` | `watchFrame` and the `game` part of `createShow`: what the film needs from the game, and what it puts back afterwards |

## How it can show the same crash
No film of positions is kept. The physics gives the same drive for the same pedals, to the last bit, so the tape holds the pedals and the wheel for every step, and the real car drives again: suspension, slides, smoke, sound. Every 2 s, and wherever something else moved the car (R, a lap's start, coming out of the menu), its whole state is kept too. A jump in time starts from there.

- **Trees and stones** are worked out from their place, not from what is drawn, so they stand where they stood, loaded or not.
- **The damage** is worked out once a picture, so it is not the same at another frame rate. Its hits and scrapes are written on the tape as they were taken, and the replay bends the car by those. After a jump the body is made whole and gets the hits up to that moment, and what flew off lies where it had got to. How a part flies off is drawn from its name and the hit, not from chance.
- **Pots** that stood up again in the drive do so on the tape's word.
- **Tyre marks and smoke** are made anew; the road is clean at the start and after a jump. The drive's own marks come back when you leave.
- **Leaving** puts back car, body, pots, marks and dirt as they were when you paused. A timed lap that was running goes on from the same thousandth.
- **Anything new that changes the car from outside the physics** must call `tape.cut()`, or the replay goes another way; anything that mends it, `tape.note('repair')`. Test 572 and `tools/measure/replay.mjs` find it.

## The cameras
The way the car went is known, so each place is tried before it is used: beside the road, not in a wall, a trunk or a pot, 2.7 m clear of the car's way, and it must see the car, with every wall, house, hill and trunk in between. The longest view wins, never twice from the same side and height. A crash has one camera from 2 s before it to 3.5 s after. Where nothing on the roadside sees enough, the picture rides along for 3.4 s. All numbers: `FILM`. It is planned in pieces of 20 s, 3 ms a picture, and the same drive always gives the same film.

## The sound
The same engine and crash, heard from where the camera stands (`roadBlock` in `sound/mixer.js`): weaker and duller far off, and late by its way through the air, which makes it higher coming and lower going by itself. None of it runs while you drive. The co-driver keeps quiet.

## Not in it
The horn, signals and wipers as they were switched; the glass and splinters on the road after a jump; birds and leaves, which go on with their own life.

Checks: 572 to 585 (`test/replay.mjs`, `test/replayfilm.mjs`), and on the whole game `node tools/measure/replay.mjs lite` and `high`.
