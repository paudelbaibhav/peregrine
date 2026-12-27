# The story

Built Dec 27, 2026. His words: "Build all the chapters of story mode", then "Build everything and provide me the command of final version". The plan he said yes to: five chapters, twelve people, a grandfather's book of roads, one last race.

## What it is, in short

You come home to sell your grandfather Kirti's house. Under the seat of his old Khukuri lie a book, with one page for every road of the valley and his time on it, and a box of tapes. Twenty-four years ago he was far ahead in the valley race
and then he was not there. The five chapters find out why. In the last race his ghost stops on the tall Karnali bridge, and he speaks to you there.

| | Chapter | What is in it | It ends with |
|---|---|---|---|
| 1 | The stopped clock | Sign It and Go, Room for One, the first pages | the whole lap |
| 2 | Everybody's driver | jobs for Prakash, Mangal, Nirmala, Bikram, Tara | Bikram's Seat |
| 3 | Wedding month | Dawa's wedding in the tea hills | The Last Guest |
| 4 | The bridge that isn't there | the north, the radio, Tara's four minutes | Four Minutes, What Kancha Saw |
| 5 | The blank page | the nurse's papers, the grand tour | Aama Comes Home, The Last Page |

24 jobs in all (17 of the missions that were there, 7 drives of the story's own) and 14 pages (the timed tracks).

## The rules

- Two to four things are open at a time. Any three jobs and one page bring on a chapter's big drive. In the story nobody is ever too late and class and car do not matter; medals and money are as everywhere.
- **While the story runs it is alone** (Dec 27, "the story mode should be completely story mode ... should not be able to accept another mission"): only the jobs it asks for have a gold box, a logo on the mini map and a row on the map; the tabs of the classes are gone, and a job that is done is not there again. Time laps and Tracks stay on the map: they are no missions, and his pages are driven there. **Settings, Gameplay, Story: Off** opens every job at once, as before the story, and keeps your place in it; so does the end of the story.
- Whoever starts new is in the story at once, in the Khukuri. Whoever has played before is asked once. The story has a save of its own (`peregrine.story`); cars, money and best times are not touched.
- The phone rings while you drive. Stand still, or press Enter, and you hear it. Esc puts it into the book (B).
- Bikram gives the Bowie at the end of chapter 2. Tara lends the Talwar in chapter 4, and it is yours after the last race. Who has the car already gets its price.
- In a room with friends the story rests.

- The places have made-up names since Dec 27 ([docs/PLACE_NAMES.md](docs/PLACE_NAMES.md)); four of Kirti's recordings still say the old ones.
- The story itself, its cutscenes and all voices are to be made anew with the player (Dec 27): spend nothing on the present words.

## Where things are

| | |
|---|---|
| The rules, no drawing in it | `story.js`, tested by `test/story.mjs` (300 random ways through it all reach the end) |
| **Every word that is said** | `story/words.js`; Kirti's lines in Nepali and English: `story/kirti.js` |
| The seven drives: way, times, pay | `story/drives.js`; times measured by `tools/missions/times.mjs` with `STORY=1` |
| What ties it to the game | `story/play.js`; the hooks in `main.js` are named `tale` |
| How it looks | `ui/story.js`, the end of `ui/ui.css`; the pictures of the people `story/faces/` (cut from his sheet by `tools/story/faces.py`) |
| The ghost that keeps a few car lengths ahead and stops | `story/companion.js` |
| Kirti's drives | `story/ghosts/`, made by a test driver (`tools/story/ghosts.mjs`) until real laps stand in |
| Voices | `story/voice/`; `hi_<name>` is a hello on the telephone |
| The person beside you | `passenger.js`, the people in `story/people/`, their maker `tools/passenger/` |
| The whole story played in the whole game, from the first call to the last page | `node tools/measure/story.mjs lite` (about eight minutes) |
| Presents in the yard, the board at the ford | `presents.js`, tested by `test/presents.mjs` |

`?story=off`, `?rider=off` leave the story, the passenger out (the tests and tools that drive missions use the first).

## Your own laps as Kirti's

1. Drive his pages, and Four Minutes and The Last Page, as well as you can, all in one car. Your best of each is kept by itself.
2. Esc, Settings, Checks, **Save my laps as Kirti's**. The browser saves `kirti-laps.json`.
3. `node tools/story/laps.mjs "$HOME\Downloads\kirti-laps.json"` puts them in the place of the test driver's, and their times into the book.

## The voices

A free GitHub computer speaks them (`.github/workflows/kirti-voice.yml`, his "Yes, start it"): it fetches the model `nepalgetonline/ngo-nepali-tts-v1` (Apache 2.0, trained on AI4Bharat's Rasa, CC BY 4.0), speaks what stands in
`tools/story/voice/lines.json`, makes it older and puts it on tape or on the telephone (`finish.py`), and saves the mp3 files in the branch. It runs only when `lines.json` changes. Whoever wants a real voice instead: an mp3 with the same name, and its length in
`story/voice/lengths.json`.

## The people in the seat

Twelve people, each about 7,600 triangles and one picture of 1024 x 1024, 230 to 280 KB. Built from soft shapes in numbers (`tools/passenger/body.py`), dressed in `people.py`, made light in Blender. Our own models: no scans, no asset packs.
They sit where the driver's seat is, mirrored across the car, lean in bends, look into them, and look at you now and then. They get out a moment after the job is done. The Claymore has its driver in the middle, so nobody sits there.
A new one: a row in `people.py`, `python tools/passenger/build.py <name>`, `python tools/passenger/see.py <name>` for a picture, and its name in `RIDERS` (`passenger.js`).

## Different from the plan

- **Aama is picked up in the south village**, not beside the bridge: there is no room to turn a car on the tall bridge. The drive goes over it once.
- **He stands in the middle of the tall bridge**, where the road is straight and you see him in time.
- The presents and the seated passenger were offers in the plan; "Build everything" made them part of it.
