# Peregrine handover: the new story mode and its nine cutscenes

Written Monday Dec 28 2026; brought up to date at 22:50 Nepal time (17:05 UTC). Both Kaggle runs were still going then, so check the live state first (section 3).
For the next agent. Everything needed is on GitHub unless this file says otherwise.

## 1. The message to paste to the next agent

> You are taking over Peregrine, my browser racing game: github.com/paudelbaibhav/peregrine, branch `claude/new-story-mode-scb5ic`.
> First read `docs/HANDOVER_STORY.md` on that branch, all of it, then `STORY_NOTES.md` and `docs/START_HERE.md`.
> Your job is to finish the new story mode. Two Kaggle runs are already drawing the cutscenes. My own PC (Windows, 8 GB graphics card) draws the shots that must be redrawn: section 6 has every command, so start there with the one test picture and go on from its result.
> Then bring the Kaggle files back, check every shot, put the nine cutscenes into the game, test it, and give me the PowerShell commands to play.
> Never cancel a Kaggle run and don't start a third one unless my PC can't do the job.
> Give me commands one per line. After that, message me only when it is all done or when only I can fix something.

## 2. What is done and what is left

Done, all on `claude/new-story-mode-scb5ic`:
- The whole story, parts one to five: 56 steps, 35 drives, races, calls, scenes.
- All 353 Nepali voice lines, with English subtitles.
- The sound of all nine cutscenes: `tools/film/mix/*.opus`, words and seconds in the `.json` beside each.
- No yellow line while driving freely. The maps point at nothing until a job is picked.
- All game checks passed, except three old MX-5 feel checks that failed long before this work.
- Places, acting and clothes for all shots: `tools/film/made`.

Left:
1. The nine cutscenes as finished videos in `story/films/`.
2. The last look in Chrome with those videos in.
3. Clean the branch, final commit, commands to the owner.
4. The story Doc: parts two to five are not written into it yet.

Until a video is there, the game goes past that cutscene. Nobody gets stuck.

## 3. The two Kaggle runs

| Run | Notebook | Cutscenes | Started (Nepal time) |
|---|---|---|---|
| films-one | peregrine-films | f_hospital, f_gift, f_arrive, f_secret | 6:38 PM, Dec 28 |
| films-two | peregrine-films-b | f_end, f_start, f_bridge, f_call, f_hospital_drive | 8:21 PM, Dec 28 |

Both showed RUNNING at the last look. Each was expected to need about 6 to 7 hours, and was given at most 11. Kaggle hands over files only when a run ends.

See the state: `tools/kaggle/state_a.json` (films-one) and `state_b.json` (films-two) on the branch.
Results land in `tools/film/out/films-one/` and `tools/film/out/films-two/`: pieces named `<film>_<first picture>.mkv`, plus `result.json` and logs.

**State at 22:55 UTC, Dec 28 (4:40 AM Nepal time, Dec 29):** both runs still RUNNING, slower than expected. They stop drawing after 11 hours at the latest: films-one about 23:55 UTC, films-two about 01:40 UTC. Shots they didn't reach must then be added to `again.json` (compare the pieces with the seconds of each film). Two fetch jobs wait for them until about 04:20 UTC and bring the files to `tools/film/out/films-one-fetch-2/` and `tools/film/out/films-two-fetch/` by themselves. Use these folder names in `finish.json`.

**Likely catch:** the GitHub job that watches a run gives up after about 5.5 hours, while the run goes on at Kaggle. The state then reads `STILL ...` and no files arrive. Once the run is over, fetch them: in `tools/film/kaggle.json` give that lane a NEW id and `"mode": "fetch"`, then push:

    { "a": { "id": "films-one-fetch", "mode": "fetch" }, "b": { ...leave exactly as it is... } }

The files then land in `tools/film/out/films-one-fetch/`. Fetch BEFORE starting any new run in the same notebook, or the older result is hard to reach. A lane whose id did not change does nothing.

The key is the repo secret `KAGGLE_API`. Never print it. About 30 free card hours a week; all nine cutscenes need about 16.

## 4. Shots that must be drawn again

Both runs started before some mistakes were mended, so these are known in advance.

- Drawn by films-one with older code (seconds):
  - f_hospital 36.8-42.6
  - f_gift 7.0-11.9, 23.9-32.2, 38.4-41.2, 48.6-61
  - f_arrive 0-10.7, 13.2-17
  - f_secret 34.4-39.8, and the other tea shop shots that show a second kettle
- Both runs: a small dark hole in some necks near a collar. Mended in `figure.py` (commits "No holes in the neck…" and "Seated people too…"), after both runs had started. People who SIT have it most, so most of f_secret (the tea shop) and the bench in f_hospital. Look at every neck.
- Two shots in a car stopped with an error, one of them tired Maya: mended in `scene.py` ("Sleepy eyes…", "An open mouth…"). Both are in f_hospital_drive, which films-two leaves out, so nothing is lost.
- **films-two does not draw these at all.** They stood in `tools/film/blender/later.json`, the list of shots still being mended, when that run started:
  - f_hospital_drive: the whole cutscene, 0-31.4
  - f_start 0-6.6 and 47.6-55.5 (and 22.4-25.2, 30.9-41.4 again: small jumps, mended after the run started)
  - f_bridge 0-14.4 and 17.3-21.4
  - f_call 8.35-11.0 and 14.4-17.6
  - f_end 2.15-5.4 and 36.6-56
  All were out of the game again with the new painting by 15:30 UTC, and the single pictures looked at are right (f_bridge 0, 1.5, 3.3, 7.5, 9.0; f_end 1.5, 3.5, 12, 37; f_hospital_drive 1.5, 4.5, 8, 12.6, 24.9, 28; f_start 47, 50; f_secret 35, 50). Empty that list (`{}`) BEFORE the third run, or it leaves them out again.
- All of this together is about 175 seconds, some 4222 pictures: roughly 6 to 7 hours on Kaggle's two cards. This is worked out from 11 seconds a picture, not measured.

Also watch the small moving versions first: `tools/film/look/move_<film>.mp4`, made by a push of `tools/film/moving.json`.

**His PC draws these (section 6).** Only if it can't: redraw those seconds in a third Kaggle run with a new id, `"again": true` and for example `"f_gift": "7:11.9"`. Two GitHub workflows can make small test pictures for free: `prep.json` ("look") and `moving.json`.

### What was already looked at

All nine films were watched as small moving versions (`tools/film/look/move_*.mp4`, drawn before the last fixes). Everything seen there is mended in the code and stands in `again.json`. What only the big Kaggle pictures can show, and what to look at when they are there:

- f_secret 8.6-13.9: in the last half second Bikram's hand passes before his face.
- necks of seated people: all of f_secret, the bench in f_hospital (16.4-32).
- f_hospital 3.1: Kaji, far away, turns round in one picture. Small, left as it is.
- f_gift 38.4-41.2 and f_arrive 0-4 were too dark; the new code lights them.

### Traps in the drawing code (learned the hard way)

- `later.json` counts only on Kaggle (when `CLAIM` is set). A `kaggle.json` lane with `"branch"` set takes the newest files of the branch at the moment its card comes, not at the push.
- Places are in `tools/film/made/places`. A shot that travels has pictures `p00…` with depth, the car 13 pictures `c0…c12`, held things `held*`. A change in `scenes/`, `perform.js`, `stage.mjs` or `dump.js` needs new places (`prep.json`, `"dump": {"f_x": ["03"]}`, `"at once": 1`); a change under `blender/` does not.
- A crowded shot needs up to 15 GB of memory. For test pictures set `HAIR=4` (fewer hairs) or `CAST=sushil,kid` (only these people). `STEP=n` draws every nth picture.
- One picture by hand: in `tools/film/blender`, with `ACTS=../made/acts PLACES=../made/places WORN=../made/worn GNM=<gnm_body.npz>` as full paths: `python3 film.py f_gift /tmp/x 640 360 8 "30.5,33"`. Needs `pip install bpy==5.3.1 numpy scipy numba pillow`, Python 3.13.
- GitHub gives at most 20 jobs at once, and the job that watches Kaggle is one of them.
- After a push that touches only films, the "Physics checklist" run can be cancelled. Its 3 MX-5 failures are old.

## 5. From pictures to the finished game

1. Write `tools/film/finish.json`, for example `{ "f_gift": ["films-one-fetch-2", "pc-one"] }`. Later folders win. Push it.
2. "Story finish" adds film light, grain and sound, and saves `tools/film/done/<film>.mp4` (under 25 MB) with its words.
3. Watch each whole cutscene, with sound: faces, hair, necks, sleeves, hands, lips, darkness.
4. Put the `.mp4` and `.json` into `story/films/`. The nine names: f_start, f_call, f_bridge, f_hospital_drive, f_hospital, f_secret, f_gift, f_arrive, f_end.
5. `tools/film/watch.json` set to `9` and pushed opens the story in Chrome and plays the cutscenes.
6. Checks: `node test/all.mjs`, `node test/story.mjs`, `node tools/measure/story.mjs lite 1 1`, then `2 3`, then `4 5`, and `node test/pack.mjs`.
7. Clean the working files out (`tools/film/out`, `made`, `look`, voice takes) only after the videos are safe in `story/films/`. Then squash onto e5fb5da, the last finished version. Keep a backup branch before that squash.
8. Give the owner the commands, one per line (PowerShell has no &&):

    cd <his peregrine folder>
    git fetch origin
    git checkout claude/new-story-mode-scb5ic
    git pull
    python serve.py

   Then http://localhost:8123. Never ports 8000 or 8080. After a squash `git pull` will refuse; he then needs `git reset --hard origin/claude/new-story-mode-scb5ic`, which throws away his own unsaved changes in that folder, so say that first.

## 6. Drawing on his own PC (decided Dec 28, 21:55 Nepal time: the next agent starts this)

**The PC:** Windows 11, 8 GB graphics memory (looks like NVIDIA, not confirmed), 6 cores, about 32 GB memory.
**Not tried yet:** nothing below has run on Windows. The same code runs on Linux on Kaggle and GitHub, and the download part was checked. He had not started any command when this was written.

### Step 1: set up (once; Git must be there)

    winget install --id astral-sh.uv -e
    winget install --id Gyan.FFmpeg -e

Close PowerShell, open it again:

    mkdir C:\tmp -Force
    cd C:\tmp
    git clone --depth 1 --filter=blob:none --sparse -b claude/new-story-mode-scb5ic https://github.com/paudelbaibhav/peregrine films
    cd films
    git sparse-checkout set tools/film/blender tools/film/made tools/film/scenes terrain story/faces voice
    curl.exe -L -o C:\tmp\gnm_body.npz https://raw.githubusercontent.com/paudelbaibhav/peregrine/claude/gnm-model/gnm_body.npz
    uv venv --python 3.13 C:\tmp\env
    uv pip install --python C:\tmp\env\Scripts\python.exe bpy==5.3.1 numpy scipy numba pillow

The clone is about 2.4 GB, the body file 79 MB.

### Step 2: one test picture

`tools/film/pc.py` does everything by itself: it finds the body file (C:\tmp\gnm_body.npz), puts the pictures into C:\tmp\pictures and uses the graphics card. No settings to type.

    cd C:\tmp\films\tools\film
    C:\tmp\env\Scripts\python.exe pc.py test

It must print `draws on OPTIX <card name>` (or CUDA) and end with a line like `8.000 4.2 s`: the second number is the time for one picture. The first run also builds the place, one to three minutes. Look at C:\tmp\pictures\test\t8.png.

- `no graphics card to draw on`: not an NVIDIA card, or an old driver. The code knows only OptiX and CUDA.
- Out of memory: 8 GB may be too little for the most crowded shots (start line, tea shop). Then the drawing of that shot stops with an error, `pc.py` goes on with the next and tries it once more at the end. Two ways out: set `$env:GPU_KIND="CUDA"` (CUDA can borrow the computer's own memory better than OptiX), or leave that shot to a third Kaggle run.
- Keep it on drive C:.
- Seconds a picture times the number of pictures is the whole job (about 4222 for the list below). Kaggle's two cards need 11 seconds each a picture, so under about 5.5 seconds the PC is faster than both together.

### Step 3: the shots

The list is `tools/film/again.json` (seconds of each film). Get the newest code and list first, then start it. Close games and the browser, keep the PC awake.

    git -C C:\tmp\films pull
    C:\tmp\env\Scripts\python.exe C:\tmp\films\tools\film\pc.py

Ctrl+C stops it, the same line goes on where it was: pictures that are there are skipped, a half-saved one is drawn again. To add shots, change `again.json` on the branch, he pulls and starts the same line again. To draw a shot anew, its old pictures must be deleted first (picture number = seconds x 24).

What stands in the list now, with the reason:

| Film | Seconds | Why |
|---|---|---|
| f_hospital_drive | 0-31.4 | films-two leaves it out |
| f_gift | 7-11.9, 23.9-32.5, 38.4-41.2, 48.6-61 | old painting, the key in Kriti's hand, a dark Kaji shot |
| f_arrive | 0-10.7, 13.2-17 | old painting, Riya's face; at 10.2-10.7 Kriti stood in front of the camera and the picture went black |
| f_hospital | 36.8-42.6 | the doctor's arm |
| f_bridge | 0-14.4, 17.3-21.4 | films-two leaves it out |
| f_bridge | 29.6-33.2 | the waistcoat was pulled up by the raised arm |
| f_call | 8.35-17.6 | films-two leaves 8.35-11 and 14.4-17.6 out; at 11-14.4 the jacket tore under a raised arm |
| f_end | 2.15-14, 18.6-18.8, 22.8-23, 36.6-56 | films-two leaves 2.15-5.4 and 36.6-56 out; at 5.4-14 the jacket tore under raised arms. 44.6-56 has new places since 16:46 UTC (the banner's red lay on the bridge tower) |
| f_start | 0-6.6, 47.6-55.5 | films-two leaves it out |
| f_start | 22.4-25.2, 30.9-41.4 | people jumped in the last pictures of two shots; the telephone. new acting and places are on the branch since 16:20 UTC: pull first |
| f_gift 32.2-32.5, f_end 18.6-18.8 and 22.8-23 | (in the rows above) | the camera jumped a little at the start of these shots; only these few pictures are drawn again. After joining, look whether they fit to the pictures that follow, else draw the whole shot: f_gift 32.2-38.4, f_end 18.6-28.4 |
| f_secret | 34.4-39.8 | the second kettle |

`again.json` on the branch is always the newer list. Still to be added after looking at the Kaggle files: more of f_secret (dark holes in the necks of people who sit, and the kettle in the other tea shop shots; very likely the whole film, 0-53) and the bench in f_hospital. `later.json` plays no part on the PC.

### Step 4: bring the pictures into the game

    cd C:\tmp\films
    C:\tmp\env\Scripts\python.exe tools\film\pc.py pieces pc-one
    git sparse-checkout add tools/film/out/pc-one
    git add -f --sparse tools/film/out/pc-one
    git commit -m "Shots drawn on the PC"
    git pull --rebase
    git push https://paudelbaibhav@github.com/paudelbaibhav/peregrine HEAD:claude/new-story-mode-scb5ic

`pieces` makes the files that "Story finish" reads, `<film>_<number of the first picture>.mkv`, 240 pictures at most (GitHub takes no file over 100 MB). It needs FFmpeg from step 1. His Git signs in as another account by default, so his name in that address matters. In `finish.json` the PC's folder stands last, so it wins: `{ "f_gift": ["films-one-fetch-2", "pc-one"] }`.

`pc.py` was tried on Linux only: the list, going on after a stop, and the pieces work there.

## 7. The look he said yes to

- Real film look: natural light, shallow focus, film grain. The test shot he approved is "kaji-test-shot.mp4", drawn again from `tools/film/out/bench_*.mkv`.
- People look real but are recognisable from their game portraits (`story/faces/`). Never faceless, never cartoon.
- Kriti is 18, young, fresh and natural, soft closed smile. He approved the last version ("Film them all").
- No image-to-3D and no asset packs. Only Google's GNM body and face shape is from outside (Apache 2.0).

## 8. Rules

- Plan first, and the owner's yes before anything new. Nothing half finished.
- Check your own work in pictures at every step before you show it.
- Never push to main. Never change `claude/project-thread-mqncxt` (version 1, locked). The repo is public: nothing private in it.
- Real physics only, one rule set for all cars. No real maker names or logos. Place names are made up.
- While the story runs, no other job can be taken.

## 9. Waiting, not to be started without his word

- Putting the game online (Cloudflare Pages, branch `claude/online-hosting-0g3l9t`, `docs/HOSTING.md`). On hold. Ask before it goes public.
- The rooms for playing with friends are not online either (`FRIENDS_NOTES.md`).
- Speed ideas: skipping hidden buildings in the old city, smaller car models for online.
- Mission ideas: R without repair, damage lowers pay, a passenger whose fear ends the job.
- Known and not fixed: alone, changing car out on the new roads puts the car back on the first lap (`placeOf` in `home.js`).

## 10. The story in five lines

Kaji, car number seven, is eight seconds ahead in the Ghumti Cup when his wife Maya calls from home, in labour. He leaves the race. She dies giving birth to Kriti, and the village keeps his racing past from the girl. At 18 she gets his old car, repainted, drives jobs, and races in secret as "Maya". She finds the seven under the paint, and then the truth. In the final, on the same bridge: "This time, don't stop."
Every line of dialogue is in `story/script.js`.
