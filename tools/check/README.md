Checks of the new road against photos of the real one. The photos are only looked at and never stand in this repository; the tools expect them opened on the machine that runs them (paths at the top of each file).

- `lists.py out`: the differences as written down by eye, to one table a part, `differences.json` and `numbers.json` (openings of the middle strip, crossings, masts, posts, green fields, street trees)
- `cmp.py`, `run2.py`, `sh.py`: photo above game picture, the photo turned level, with a ruler in lap metres on both
- `scan.py s0 s1 out`: the road seen from above out of the photos, 150 m a row. Counts crossings, gaps, lines
- `bev.py`: one photo laid flat. The camera: lens .87 of the picture's width, .87 m over the road, turned 7.5 degrees against the road (4.5 against upright)
- `tone.py`: how bright leaves are against the road, photo and game
- `dump.mjs`: what the game has on the road, as numbers; `job.mjs`: the list of views for the strong PC
