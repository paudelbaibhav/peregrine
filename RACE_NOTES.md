# Race: every car's second physics (`race.js`, Dec 23)

Asked: "remove this nonsense helper and give it a simulation physics or race physics that's all every car will have it", "so we still be real and we never alter a car".
Every car has two: **Simulation**, its own file as it is, and **Race**, the same car on race parts. The card that is entered picks which. There is no helper and no switch.

## How it works
- `raceSpec(spec)` reads the car's own file and works out the race car's numbers by one set of rules, `RULES`. No car has a line of its own for Race and `cars/` is never changed.
- That car goes through the same `physics.js`, `crash.js` and replay as in Simulation. Nothing touches its motion before or after: it goes where its tyres, engine, brakes and weight take it.
- `raceKeys` says how far a pressed key turns the front wheels. A key is all or nothing, so Simulation needs such a rule as well (`steerLock`). With no key the wheels go straight. The wheel and the hands show the steering that is really used.

| Race part | What it is | Why |
|---|---|---|
| Tyre | about 1.7 g instead of 1.0, 87 % of it left when it slides, and its best 1.84 times as far into the slip; 15 % of the cars' own difference stays | tighter bends; the wide best is what lets a slide be held and not snap |
| Power | weak cars brought toward 128 W for each kg at the wheels, 40 % of the difference stays, never less than the car's own | the throttle can keep a drift going |
| Drive | an all-wheel drive car sends nearly everything to the back, its axles locked | with 40 % in front no drift holds |
| Weight | its middle 0.7 times as high | with these tyres the real height tips the car over |
| Brakes | 0.95 of the tyre's grip, 70 % in front | 100 to 0 in 24 m, not 37 to 39 |
| Steering | 43 degrees of lock, there in 0.07 s | the answer to a key, and room to countersteer |
| Stability control | none, and no traction control | either ends every drift |

A key asks for three quarters of the tightest bend the tyres allow. Against a slide it turns the wheels to three quarters of the slide's angle with the throttle down, which holds a drift, and past the whole angle without it, which ends one.

## The drift
W and a direction key, then **Space until the back steps out**. Then W stays down: the key **into** the bend opens the angle, the key **against** it closes it. Let W go and steer against it to end it. At speed a stab of S with the direction key held starts one as well. Letting W go for a moment does not.

## Measured (test/race.mjs; keys tapped as a person does, seen 0.17 s late)
| | Sabre | MX-5's physics |
|---|---|---|
| Circle at 80 km/h, key held (Simulation) | 45 m (57) | 42 m (45) |
| Nine tenths of the turn there after, 80 km/h | 0.26 s | 0.29 s |
| Handbrake drift held out of 4.8 s at 50, 80, 110 km/h | 4.8, 1.6, 1.8 s | 3.5, 1.6, 1.5 s |
| Brake drift held at 80, 110 km/h | 3.9, 4.6 s | 2.0, 3.7 s |
| Eight laps of beginners: hard hits (Simulation) | 62 (83) | 69 (73) |
| Spins with nothing hit before, same laps | 2 | 5 |
| Quicker than Simulation, a lap | 16 to 27 s | 11 to 35 s |

A fast handbrake drift is short: the car straightens by itself. It never turned right round in any of these drifts.

## What was thrown out before (Dec 23)
1. A helper that also braked and steered along the road: "it's auto piloting", "it's slowing it a lot".
2. The same without the driving, but it straightened every slide: "why it's impossible to drift on helper mode".
3. A drift whose angle and path were set by hand: "its drifting but the handle turn so bad", "we cant just tune a car again and again it should be copletly based on physcs and a system".
The lesson: a robot that never crashes proves nothing about the feel, and a number written over the car's motion is always felt.

## Found on the way
- Nearly every spin nobody asked for came from S and a full key together above 80 km/h. More brake in front, or less steering while braking, hardly helped; a key that countersteers fully with the throttle up took 35 of them down to 5.
- Traction control makes it safe and ends every drift. Asking for 90 % of the bend in place of 75 is nicer on the Sabre and turns the MX-5 round after the handbrake.
- **A very strong car is wilder.** The Sabre with 2.2 times its power drifts well, but the beginners hit far more. Look at that with the first such car, in the rules, not in the car.

## Another car
Nothing to do but its file. `CAR=cars/<car>.js node test/race.mjs` checks it (without `CAR` it drives the MX-5). If a car doesn't fit, change `RULES` for all of them and run it for every car.
Simulation the same? `node tools/race/same_drive.mjs <folder of the other version> 10 cars/sabre_wrs.js`: ten minutes through both, every number equal.

## Not known
How it feels: only a drive can say. What else Career holds, opponents. The player's "why the screen is so bubbly and lagging a lot" was not seen here; the drive report says whether Race was on.
