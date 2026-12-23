# The twenty racing cars

One line for each, what the physics gives today, and the rules by which a number that nobody publishes is estimated. The sources are in each car's own file.
The names and the bodies are the game's own.

## 1. The cars
Published in brackets. Braking from 100 km/h, sideways grip on a 50 m circle.

| Car | What it is | 0-100 km/h | Top speed | Stops in | Grip | With the driver |
|---|---|---|---|---|---|---|
| Talwar V10 | mid-engined, all-wheel-drive V10 supercar | 3.1 s (3.1) | 324 km/h (325) | 31.9 m (31.9) | 1.02 g (1.02) | 1628 kg |
| Falcata V8 | mid-engined, rear-drive twin-turbo V8 supercar | 4.3 s (3) | 331 km/h (330) | 30.6 m (30) | 1.02 g (1.02) | 1550 kg |
| Degen 6R | rear-engined flat-six track coupe | 3.8 s (3.4) | 319 km/h (318) | 32.3 m (31.9) | 1.11 g (1.11) | 1510 kg |
| Nodachi T6 | big all-wheel-drive twin-turbo V6 coupe | 3.6 s (3.4) | 315 km/h (315) | 33.0 m (33) | 1.01 g (1.01) | 1840 kg |
| Tanto S6 | 1990s straight-six turbo coupe | 5.8 s (5.5) | 285 km/h | 38.5 m (38.4) | 0.95 g (0.95) | 1654 kg |
| Bowie V8 | front-engined American V8 coupe | 5.5 s (4.5) | 279 km/h | 37.0 m (36.7) | 1.02 g (1.02) | 1801 kg |
| Claymore V12 | 1990s mid-engined V12 with the driver in the middle | 4.5 s; 0-160 7.9 s (6.3) | 372 km/h (372) | 35.7 m | 0.99 g | 1215 kg |
| Flamberge 16 | four-turbo, sixteen-cylinder, all-wheel-drive hypercar | 2.8 s (2.5) | 420 km/h (420) | 31.5 m (31.3) | 1.10 g | 2070 kg |
| Khukuri 4x4 | small all-wheel-drive rally hatchback | 5.9 s (5.7) | 220 km/h (220) | 39.5 m | 0.92 g | 1375 kg |
| Kunai S4 | light rear-drive turbo coupe, made to slide | 6.4 s (5.9) | 243 km/h (244) | 39.1 m | 0.93 g | 1315 kg |
| Glaive V8 | 1960s mid-engined endurance racer | 4.1 s; 0-160 7.7 s (8) | 330 km/h (330) | 33.4 m | 1.08 g | 1282 kg |
| Kaiken S3 | short modern turbo-six coupe | 5.0 s (4.1) | 301 km/h | 36.0 m (35.5) | 1.07 g (1.07) | 1605 kg |
| Zweihander V12 | big mid-engined, all-wheel-drive V12 | 3.2 s (2.9) | 350 km/h (350) | 30.0 m (30) | 1.04 g | 1775 kg |
| Spadone V12 | front-engined V12 grand tourer | 4.7 s (3) | 345 km/h (340) | 34.6 m | 1.04 g | 1819 kg |
| Naginata V10 | front-engined V10 that screams to 9,000 | 5.1 s (3.9) | 325 km/h (325) | 35.1 m (34.7) | 1.01 g (1.02) | 1683 kg |
| Halberd V6 | mid-engined twin-turbo V6 racer for the road | 4.3 s (3.3) | 347 km/h (347) | 35.5 m (34.8) | 1.11 g (1.11) | 1608 kg |
| Dirk V8 | light carbon mid-engined twin-turbo V8 | 4.2 s (2.9) | 342 km/h (341) | 29.4 m (29) | 1.08 g | 1494 kg |
| Kodachi R6 | 1990s all-wheel-drive twin-turbo straight six | 4.9 s (4.9) | 265 km/h | 39.2 m (39.3) | 0.98 g | 1635 kg |
| Bodkin S | very light mid-engined track car | 4.2 s (4.3) | 245 km/h (245) | 32.3 m | 1.10 g | 965 kg |
| Broadsword V8 | front-engined twin-turbo V8 sports car | 5.3 s (3.6) | 314 km/h (314) | 35.1 m | 1.03 g | 1705 kg |

## 2. How the estimates are made (the same rules for every car)
- **Weight**: as it stands ready to drive, plus a driver of 75 kg.
- **Springs**: the body moves 1.65 times a second on the front springs of a mid- or rear-engined car, 1.55 on others, a tenth more behind; 12 % less before 2000. Damped to a third.
- **Turning over and round**: `pitchInertia` = mass x a x b x 0.97; `rollInertia` and `yawInertiaFactor` from the track and from where the engine sits (0.92 in the middle, 1.0 behind, 1.03 in front).
- **Engine**: drag 14 Nm a litre (16 with a turbo), inertia 0.10 + 0.02 a litre, clutch 1.45 x the peak torque.
- **Steering**: the angle at full lock from the published turning circle.
- **Set to a published result, one knob for one result**: `gripStatic` to the circle, `longGripFactor` to the braking, `dragArea` to the top speed (from 0.86 to 1.35 of Cd x area),
  `driveGripFactor` and then `drivetrainEfficiency` to 0-100. The check on them is what was not used: 0-200 km/h came out at 9.5 s for the Talwar (tests 8.8 to 9.9),
  8.6 for the Falcata (8.1), 10.2 for the Degen (10.8), 11.7 for the Nodachi (12.2), 5.9 for the Flamberge (6.1 to 6.5), 9.0 for the Zweihander (8.9), 7.3 for the Dirk (7.8).

## 3. What the physics cannot do yet
Nothing in `physics.js` was changed for these cars.
1. **A tyre can push only as hard as it corners.** Traction control holds the engine to the cornering grip (`room` in steps 6b, 7 and 8), though `longGripFactor` already lets the same
   tyre brake harder. So strong rear-drive cars are 0.4 to 1.7 s too slow to 100. The cars' files hold the missing number as `driveGripFactor` (1 where it is absent): multiply `room` and
   `roomF` by it, divide the push by it in `ask` and `askF`, and take the larger of it and `longGripFactor` in the friction ellipse. With that, and nothing else, all of section 1 lands within 10 % of the published times
   but the Spadone (3.5 s against 3.0) and the Broadsword (3.9 against 3.6), and the Sabre and the roadster do not change.
2. **No downforce.** The Flamberge, the Dirk, the Halberd and the Degen grip more the faster they go; here they grip the same at every speed.
3. **One grip for both axles.** Most of these have wider tyres behind.
4. **The automatic can go 1, 2, 1, 2 in a wheelspin start** (Broadsword, Glaive, Halberd), and changes up in a donut.
5. **No speed limiter**, no launch control, one final drive (a gearbox with two is worked into its ratios), and a fixed share for all-wheel drive with a coupling, not a clutch that is steered.

## 4. Where each car stands
The Talwar passes every physics case. The other nineteen have their numbers; a few cases of `test/edge.mjs`, `feel.mjs`, `ride.mjs` and `crash.mjs` still wait for point 1 and 4 above or for their own turn.
