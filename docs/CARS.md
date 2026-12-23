# The twenty racing cars

One line for each, what the physics gives today, and the rules by which a number that nobody publishes is estimated. The sources are in each car's own file.
The names and the bodies are the game's own.

## 1. The cars
Published in brackets. Braking from 100 km/h, sideways grip on a 50 m circle.

| Car | What it is | 0-100 km/h | Top speed | Stops in | Grip | With the driver |
|---|---|---|---|---|---|---|
| Talwar V10 | mid-engined, all-wheel-drive V10 supercar | 3.10 s (3.1) | 324 km/h (325) | 32.0 m (31.9) | 0.99 g (1.02) | 1628 kg |
| Falcata V8 | mid-engined, rear-drive twin-turbo V8 supercar | 3.00 s (3) | 329 km/h (330) | 30.0 m (30) | 1.03 g (1.02) | 1550 kg |
| Degen 6R | rear-engined flat-six track coupe | 3.40 s (3.4) | 318 km/h (318) | 31.9 m (31.9) | 1.08 g (1.11) | 1510 kg |
| Nodachi T6 | big all-wheel-drive twin-turbo V6 coupe | 3.40 s (3.4) | 315 km/h (315) | 33.1 m (33) | 0.99 g (1.01) | 1840 kg |
| Tanto S6 | 1990s straight-six turbo coupe | 5.50 s (5.5) | 283 km/h | 38.6 m (38.4) | 0.94 g (0.95) | 1654 kg |
| Bowie V8 | front-engined American V8 coupe | 4.49 s (4.5) | 279 km/h | 36.7 m (36.7) | 0.99 g (1.02) | 1801 kg |
| Claymore V12 | 1990s mid-engined V12 with the driver in the middle | 3.49 s; 0-160 6.3 s (6.3) | 372 km/h (372) | 35.4 m | 0.99 g | 1215 kg |
| Flamberge 16 | four-turbo, sixteen-cylinder, all-wheel-drive hypercar | 2.51 s (2.5) | 420 km/h (420) | 31.3 m (31.3) | 1.13 g | 2070 kg |
| Khukuri 4x4 | small all-wheel-drive rally hatchback | 5.88 s (5.7) | 220 km/h (220) | 39.6 m | 0.90 g | 1375 kg |
| Kunai S4 | light rear-drive turbo coupe, made to slide | 5.90 s (5.9) | 242 km/h (244) | 38.9 m | 0.90 g | 1315 kg |
| Glaive V8 | 1960s mid-engined endurance racer | 4.14 s; 0-160 7.6 s (8) | 330 km/h (330) | 33.4 m | 1.03 g | 1282 kg |
| Kaiken S3 | short modern turbo-six coupe | 4.10 s (4.1) | 295 km/h | 35.6 m (35.5) | 1.03 g (1.07) | 1605 kg |
| Zweihander V12 | big mid-engined, all-wheel-drive V12 | 2.90 s (2.9) | 349 km/h (350) | 30.1 m (30) | 1.03 g | 1775 kg |
| Spadone V12 | front-engined V12 grand tourer | 2.98 s (3) | 340 km/h (340) | 33.8 m | 1.03 g | 1819 kg |
| Naginata V10 | front-engined V10 that screams to 9,000 | 3.89 s (3.9) | 324 km/h (325) | 34.7 m (34.7) | 1.03 g (1.02) | 1683 kg |
| Halberd V6 | mid-engined twin-turbo V6 racer for the road | 3.30 s (3.3) | 346 km/h (347) | 34.7 m (34.8) | 1.08 g (1.11) | 1608 kg |
| Dirk V8 | light carbon mid-engined twin-turbo V8 | 2.90 s (2.9) | 342 km/h (341) | 28.9 m (29) | 1.08 g | 1494 kg |
| Kodachi R6 | 1990s all-wheel-drive twin-turbo straight six | 4.93 s (4.9) | 265 km/h | 39.3 m (39.3) | 0.94 g | 1635 kg |
| Bodkin S | very light mid-engined track car | 4.30 s (4.3) | 245 km/h (245) | 32.3 m | 1.13 g | 965 kg |
| Broadsword V8 | front-engined twin-turbo V8 sports car | 3.60 s (3.6) | 313 km/h (314) | 34.7 m | 1.03 g | 1705 kg |

## 2. How the estimates are made (the same rules for every car)
- **Weight**: as it stands ready to drive, plus a driver of 75 kg.
- **Springs**: the body moves 1.65 times a second on the front springs of a mid- or rear-engined car, 1.55 on others, a tenth more behind; 12 % less before 2000. Damped to four tenths of critical.
- **Turning over and round**: `pitchInertia` = mass x a x b x 0.97; `rollInertia` and `yawInertiaFactor` from the track and from where the engine sits (0.92 in the middle, 1.0 behind, 1.03 in front).
- **Engine**: drag 14 Nm a litre (16 with a turbo), inertia 0.10 + 0.02 a litre, clutch 1.45 x the peak torque.
- **Steering**: the angle at full lock from the published turning circle.
- **Set to a published result, one knob for one result**: `gripStatic` to the circle, `longGripFactor` to the braking, `dragArea` to the top speed (from 0.86 to 1.35 of Cd x area),
  `driveGripFactor` and then `drivetrainEfficiency` to 0-100. The check on them is what was not used: `node tools/cars/figures.mjs [id]` prints 0-200 and 0-300 km/h, the gear changes and a donut beside the published figures.

## 3. What the physics learned for these cars
Each is an optional number in a car's file; a car without it drives exactly as before (`node tools/race/same_drive.mjs`, the Sabre and the roadster equal to the last bit).
- `driveGripFactor`: how much harder a tyre pushes than it corners. Traction control used to hold the engine to the cornering grip.
- `downforce { front, rear }`: square metres that press the car down with the square of its speed.
- `rearTyreShare`: how much more the wider rear tyres carry; half of what their widths say.
- `spinHoldRpm`: with its tyres spinning the automatic waits for the road, not for the engine: no 1, 2, 1, 2 at the start, no change up in a donut.
- `brakeWins`: with both pedals down the engine stays cut until one comes up.
- `waterMaxG`: how hard the river may slow it.

Shared with the Sabre and left as it is: whether both front corners are in a wall within the same step is chance, and when they aren't a car bounces back at up to 33 km/h from 100, not 10 (`test/crash.mjs` measures twelve hits).

Still not there: a speed limiter, launch control, a gearbox with two final drives (worked into its ratios), and all-wheel drive with a steered clutch (a fixed share here).

## 4. How they are built
`tools/cars/designs/<car>.py` is a car's body and cabin in numbers. `python3 coach.py <car> ../../<file>.glb` (in `tools/cars`) builds the model in about 80 s, `python3 finish.py <car>` measures it and writes
everything the game must know of it: how it is shown and where its views stand (the end of `cars/<file>.js`), its crash (`cars/<car>_damage.js`), what is behind its skin, its ghost and its card in the garage.
`python3 sketch.py <car>` is a quick look at the shape before anything is built. The Talwar came first and has files of its own (`talwar.py`). A fault mended in `coach.py`, `cabin.py` or `kit.py` is mended in all of
them: build them again. Every car passes [the checklist](CAR_CHECKLIST.md): `node test/cars.mjs`.
