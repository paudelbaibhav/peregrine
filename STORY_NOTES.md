# The story

Built Dec 27, 2026, in the place of the first story (the grandfather's book). Its plot, its people and every line were worked out with the player; the words stand in `story/script.js` and nowhere else.

## What it is, in short

You are Kriti (कृति). Your father Kaji drove number seven once and was eight seconds ahead when his telephone rang on the bridge. That is the beginning: a day of films with three drives between them. Eighteen years later he gives you a car. On weekdays you drive slowly, for
everybody who needs a driver. On Saturdays you race, as somebody called Maya. Under the paint of your car there is a number, and nobody wants to talk about it.

| | Part | What is in it | It ends with |
|---|---|---|---|
| 1 | The bridge | eight films, three drives that begin by themselves, then the first jobs: eggs, momo, four of six passengers | a drive with Tara |
| 2 | Saturdays | the first three races, milk, curd, tea, the far bridge between them, another car | the workshop |
| 3 | Number seven | a photo, Bikram, Pema; an old tape; a race driven angry | Sister Nirmala |
| 4 | Home | he waits in the yard; two quiet jobs; the tea shop | the table where you sign |
| 5 | This time, don't stop | two qualifying races, a third, and the Ghumti Cup with your father on the radio | the last film |

35 drives of its own, 9 films, calls and scenes: 56 steps in all. After the end every job of the world is open, and its races and films wait in the book.

## The rules

- **It goes on by itself.** A film, then the drive after it. The telephone rings while you drive and is answered by itself; nothing asks you to stop. Whatever is asked for has a gold box with its logo on the maps. No way leads there by itself (his word, Dec 27: "a yellow line that drives me to the highway without any reason"): it shows only after you pick the job on the map or in the book, and while a mission runs. Up to three things are open at a time.
- **It is alone while it runs** (his rule of Dec 27): no other job has a box, a logo or a row on the map. Settings, Gameplay, Story: Off opens everything at once and keeps your place. In a room with friends it rests.
- **It asks once** at every new start of the page when a film comes next, because a browser gives a film its sound only after a key.
- **Jobs are never too late.** Quicker pays more. With somebody who minds (`slow` in `story/drives.js`) the clock does not count but how often they were frightened: more than 4.8 m/s2 sideways or 5.2 under the brakes, or a knock (`CALM` in `story/play.js`). Up to 2 is a smooth ride, up to 6 a few bumps.
- **Race days.** The others are times, no cars: there are no robot drivers in this game. One of them, Tara, drives ahead as a car of light. Your place and the gap stand on the screen all the way. The place that is enough is `pass` in `story/drives.js`. Not enough: it says so, and Enter drives it
  again. Each try makes the others 3 % slower, 18 % at the most, and a car of class B or C and hard driving move their times too (`RACE` in `story/race.js`). **The car's physics is never touched.** No traffic in a race.
- Enter (A on a controller, in a film or a scene) goes to the next line, or past a film.
- The save is `peregrine.story2`. Money, cars, paint and best times are not touched. The first story's save is left alone and not read.

## Where things are

| | |
|---|---|
| **Every word that is said** | `story/script.js`: scene, then who, Nepali, English. The films' words stand there too |
| The order of everything | `PARTS` in `story/plot.js`; there too who the people are and which lines a job uses (`SAID`) |
| The drives: way, times, pay, races | `story/drives.js` |
| The rules, no drawing in it | `story.js` (`createStory`: step, open, finish, fail, skipTo) |
| Places and gaps in a race | `story/race.js` |
| What ties it to the game | `story/play.js`; the hooks in `main.js` are named `tale` |
| The films' player | `story/film.js`, the element `#film` in `index.html` |
| How it looks | `ui/story.js`, the story's part of `ui/ui.css`; the faces in `story/faces/` are cut by `tools/story/faces.py` |
| The number on the car | `story/number.js`: `numberOn(model, '7', { strength })`, painted on the car's own skin, so it bends with it; faint for the one under the paint |
| What Tara drives, and the pace of every race | `story/ghosts/`, driven by a test driver: `node tools/story/ghosts.mjs [ids]`. It prints the seconds for `pace` in `story/drives.js` |
| The logos | `ui/logos/<id>.svg` and `<id>_pin.svg`, then `node tools/ui/logos.mjs` |
| The person beside you | `passenger.js`, `story/people/`, `tools/passenger/` |
| Presents in the yard | `presents.js` |

`?story=off` and `?rider=off` leave the story, the passenger out.

## A film

`story/films/<id>.mp4` (H.264, 1280 x 720 or more, less than 25 MB, made with `-movflags +faststart`) and `story/films/<id>.json`:

    { "length": 41.5, "cues": [[1.2, 3.4, "kaji", "English words", "Nepali words"], ...] }

From and to in seconds, in their order. The English is shown, the Nepali is heard. The names: `f_start`, `f_call`, `f_bridge`, `f_hospital_drive`, `f_hospital`, `f_secret`, `f_gift`, `f_arrive`, `f_end`. A film that is not there, or that the browser cannot play, is gone past: nobody is ever stuck.

How they are made (`tools/film/`). Clothes, hair, skin, places and cars are our own; only the bare shape of a human body and face is Google's GNM (Apache 2.0, its file is not in this branch: `gnm_body.npz` on `claude/gnm-model`).

1. **The scenes:** `scenes/<id>.mjs`: where everybody stands, what they do, every shot of the camera, by the second. `stage.mjs` puts them into the game's own world, `rig.mjs` moves their bones, `kit.mjs` has the small things. `perform.js` writes the acting down, picture by picture.
2. **The places:** `dump.js` and `pack.py` take what a shot sees out of the game: shapes, and pictures of the bare colours, directions and gloss from the film's camera. A shot that travels gets many such pictures along its way, the car thirteen from all sides, things that are held their own.
3. **The people:** `blender/gnm.py` and `person.py` make a face for each, `hair.py`, `wardrobe.py` and `tailor.py` their hair and clothes, `scene.py` lets them move, look, speak and hold things.
4. **The films:** `blender/films/<id>.py` has the shots again with film lenses and light; `film.py <film> <folder> 1920 1080 40 "0:51"` draws them with Blender's Cycles: about 5 minutes a picture on a processor, about 11 seconds on a graphics card.
5. **The drawing:** a change of `kaggle.json` starts `.github/workflows/story-kaggle.yml`, which gives the job to the owner's private Kaggle notebooks (two cards) and brings the results back. `prep.json` starts the places, the clothes and single pictures to look at, `moving.json` small moving versions.
6. **Sound:** `mix.py` has the voices, the crowd, the world and the engines, and writes the words with their seconds.
7. **Finishing:** `finish.json` starts `.github/workflows/story-finish.yml`: `finish.py` gives the pictures their film light and grain, `join.py` puts picture and sound into one file under 25 MB.
8. **Looking:** `watch.mjs` opens the story in Google Chrome and lets every film run (`.github/workflows/story-watch.yml`, a change of `watch.json`).

## The voices

`story/voice/<scene>_<n>.mp3` (n from 1) and `story/voice/lengths.json`: `{ "<scene>_<n>": seconds }`. A line that is not in `lengths.json` stands on the screen in both languages for as long as it takes to read. While somebody speaks the engine is a little softer. How they are made: `tools/story/voice/`
and `.github/workflows/story-voices.yml` (it runs only when `ask.json` changes).

## The people in the seat

Twelve people, each about 7,600 triangles and one picture of 1024 x 1024, 230 to 280 KB, built from soft shapes in numbers (`tools/passenger/body.py`), dressed in `people.py`, made light in Blender. Our own models: no scans, no asset packs. A new one: a row in `people.py`, `python tools/passenger/build.py <name>`,
`python tools/passenger/see.py <name>` for a picture, and its name in `RIDERS` (`passenger.js`).

## Checks

- `node test/story.mjs`: the plan, every line used, 200 random ways to the end, the races, the whole flow with a pretend game.
- `node tools/measure/story.mjs lite 1 1`, `2 3`, `4 5`: the whole story in the whole game, about two minutes each.
- `STORY=1 node tools/missions/times.mjs khukuri`: how long made-up drivers take for its jobs.

## Not built, on purpose

Ideas that were spoken of and wait for a yes: R without repair, pay that shrinks with damage, a passenger whose fear ends the job, walking about on foot.
