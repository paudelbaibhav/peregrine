Checks of the new road against photos of the real one. The photos are only looked at and never stand in this repository; the tools expect them opened on the machine that runs them (paths at the top of each file).

- `lists.py out`: the differences as written down by eye, to one table a part, `differences.json` and `numbers.json` (openings of the middle strip, crossings, masts, posts, green fields, street trees)
- `cmp.py`, `run2.py`, `sh.py`: photo above game picture, the photo turned level, with a ruler in lap metres on both
- `scan.py s0 s1 out`: the road seen from above out of the photos, 150 m a row. Counts crossings, gaps, lines
- `bev.py`: one photo laid flat. The camera: lens .87 of the picture's width, .87 m over the road, turned 7.5 degrees against the road (4.5 against upright)
- `tone.py`: how bright leaves are against the road, photo and game
- `dump.mjs`: what the game has on the road, as numbers; `job.mjs`: the list of views for the strong PC
- `elev.py out s0 s1 v`: the row of houses from the front, photo above game, in true lap metres (v: how far the fronts stand from the lap line, less than 0 for the other side). Use this, not the kerb rulers, for anything behind the kerb
- `az.py out s...`: photos with the angle to the road along the top; two of them give a tower's place
- `sat.py`: strength of wall colors, photo and game
- `plots.py job pre`, `plots_seen.py`: the fair sample for the score, 131 plots at even steps, photo above game, and what was seen in each
- `marks.py job out`: every crossing and opening from above, photo beside game; `gap.mjs`, `gg.py`: the game's openings out of its own data against the measured ones
- `sat4.py job`: strength and brightness of wall colors over whole rows
- `th.py`, `th2.py`: how high trees reach in the middle strip and on the footpath, measured 12 to 34 m ahead in photo and game alike. Never read heights by eye close to the camera
- `plots_new.py`, `plots_fresh.py`: a fresh sample at places the builder was not told about; the score goes by this one
- `plots_seen2.py`, `untouched.py`: the second count, and whether plots got better that nobody had pointed at
- `plots_third.py`, `plots_seen3.py`: a third sample of 45 plots, and the count of all 125 fresh plots in b7f0d34 (run it for the totals); the score goes by these now
- `plots_grey.py`, `elev_grey.py`, `sat_grey.py`: the same comparison with the run under a grey sky, the light of the photos, for colors
- `plots_fourth.py`, `plots_seen4.py`: a fourth sample of 65 plots, and the count of all 190 in d1fd41b
