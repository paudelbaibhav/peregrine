# Peregrine handover: the new story mode and its nine cutscenes

Written Monday Dec 28 2026, about 21:55 Nepal time (16:10 UTC). Runs were still going then, so check the live state first (section 3).
For the next agent. Everything needed is on GitHub unless this file says otherwise.

## 1. The message to paste to the next agent

> You are taking over Peregrine, my browser racing game: github.com/paudelbaibhav/peregrine, branch `claude/new-story-mode-scb5ic`.
> Read this handover, then `STORY_NOTES.md` and `docs/START_HERE.md` on that branch.
> Your job is to finish the new story mode: bring the nine cutscenes back from Kaggle, check every shot, redraw the bad ones, put them into the game, test it, and give me the PowerShell commands.
> Don't start a second copy of a Kaggle run that is still drawing, and never cancel one.
> Don't message me until it is all done, or until only I can fix something.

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
  - f_secret 34.4-39.8, and the tea shop shots that show a second kettle
- Both runs: a small dark hole in some necks near a collar. Mended in `figure.py` (commits "No holes in the neck…" and "Seated people too…"), after both runs had started. People who SIT have it most, so most of f_secret (the tea shop) and the bench in f_hospital. Look at every neck.
- Two shots in a car stopped with an error, one of them tired Maya: mended in `scene.py` ("Sleepy eyes…", "An open mouth…"). Both are in f_hospital_drive, which films-two leaves out, so nothing is lost.
- **films-two does not draw these at all.** They stood in `tools/film/blender/later.json`, the list of shots still being mended, when that run started:
  - f_hospital_drive: the whole cutscene, 0-31.4
  - f_start 0-6.6 and 47.6-55.5
  - f_bridge 0-14.4 and 17.3-21.4
  - f_call 8.35-11.0 and 14.4-17.6
  - f_end 2.15-5.4 and 36.6-56
  All were out of the game again with the new painting by 15:30 UTC, and the single pictures looked at are right (f_bridge 0, 1.5, 3.3, 7.5, 9.0; f_end 1.5, 3.5, 12, 37; f_hospital_drive 1.5, 4.5, 8, 12.6, 24.9, 28; f_start 47, 50; f_secret 35, 50). Empty that list (`{}`) BEFORE the third run, or it leaves them out again.
- All of this together is about 147 seconds, some 3,500 pictures: roughly 5 to 6 hours on Kaggle's two cards. This is worked out from 11 seconds a picture, not measured.

Also watch the small moving versions first: `tools/film/look/move_<film>.mp4`, made by a push of `tools/film/moving.json`.

Redraw only those seconds, in a third Kaggle run with a new id, `"again": true` and for example `"f_gift": "7:11.9"`. Two GitHub workflows can make small test pictures for free: `prep.json` ("look") and `moving.json`.

### Traps in the drawing code (learned the hard way)

- `later.json` counts only on Kaggle (when `CLAIM` is set). A `kaggle.json` lane with `"branch"` set takes the newest files of the branch at the moment its card comes, not at the push.
- Places are in `tools/film/made/places`. A shot that travels has pictures `p00…` with depth, the car 13 pictures `c0…c12`, held things `held*`. A change in `scenes/`, `perform.js`, `stage.mjs` or `dump.js` needs new places (`prep.json`, `"dump": {"f_x": ["03"]}`, `"at once": 1`); a change under `blender/` does not.
- A crowded shot needs up to 15 GB of memory. For test pictures set `HAIR=4` (fewer hairs) or `CAST=sushil,kid` (only these people). `STEP=n` draws every nth picture.
- One picture by hand: in `tools/film/blender`, with `ACTS=../made/acts PLACES=../made/places WORN=../made/worn GNM=<gnm_body.npz>` as full paths: `python3 film.py f_gift /tmp/x 640 360 8 "30.5,33"`. Needs `pip install bpy==5.3.1 numpy scipy numba pillow`, Python 3.13.
- GitHub gives at most 20 jobs at once, and the job that watches Kaggle is one of them.
- After a push that touches only films, the "Physics checklist" run can be cancelled. Its 3 MX-5 failures are old.

## 5. From pictures to the finished game

1. Write `tools/film/finish.json`, for example `{ "f_gift": ["films-one", "films-three"] }`. Later folders win. Push it.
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

## 6. Drawing on his own PC

Not tried on Windows yet. It needs an NVIDIA card. The command is:

    film.py <film> <folder> 1920 1080 40 "<from>:<to>"

with the environment `GNM` (path of `gnm_body.npz`, from branch `claude/gnm-model`), `GPU=0` and `PYTHONUTF8=1`. It must run from the C: drive with a folder `C:\tmp`. It writes numbered pictures and skips those already there. Best use: the shots of section 4. To join them, make 24-a-second pieces as `put_away` in `tools/kaggle/film_kernel.py` does, into a new folder under `tools/film/out/`.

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
