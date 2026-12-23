# Racing: one helper for every car (`race.js`, Dec 23)

Asked: "we need something engine that will convert the real car mechanism to racing mechanic ... for every car we will ever made", and "what if it's good in default and our helper worse it".
It is on only inside Play, Race, Career, Free play. Simulation is the real car, untouched: `physics.js`, `crash.js` and the cars' files have no change for it.

## How it works
`raceSetup(spec)` reads the car's own file and works out its racing numbers; no number is written for one car. `raceStep` shapes the player's keys, runs the car's own `physics.js` step
(engine, gears, weight and suspension as they are, with racing tyres and brakes) and eases what is left over into line. `raceHit` comes after `crash.js` has worked out a hit, so damage and sound are the real ones.
What it remembers is plain numbers in `car.race`; the car keeps its real file. So the replay drives a race again to the last bit.

| Part | What it does | Without it, 8 laps of four beginners, two of whom never or hardly brake (Sabre; the MX-5's say the same) |
|---|---|---|
| `grip` | sideways grip toward 1.5 g, keeping 15 % of the car's own difference; loose ground takes half as much; power for each kilo comes closer to 130 W | 130 hard hits (90 with it), 10 s a lap slower |
| `steer` | a key asks for a turn, not a wheel angle: 42 % at once, the rest in about 0.35 s; a heavy car slower | 146 hard hits, 33 s a lap slower |
| `hold` | catches a slide nobody asked for; takes the place of the real stability control, which knows only 0.9 g | twice as slow; thrown sideways 3.6 s to catch, not 0.5 |
| `drift` | the player's own drift, below | the real car spins |
| `brakes` | 100 to 0 in 24 m, not 37 | 28 m |
| `bounce` | off the wall, along the road, never on the roof | 8 times stuck (never with it), 8 s a lap slower |

A usual beginner, three laps: 6 hard hits (the real Sabre 35), 37 s a lap quicker; with a controller none (31).

## The first two versions were wrong (Dec 23)
- **It drove for the player.** It also had `road` (leaned a held key to the bend, kept the bend after the key, lined up on straights) and `slow` (lifted and braked before a bend). No beginner crashed in 48 laps, and the player said "it's auto piloting", "it should be like some helper not all", "it's slowing it a lot", "it's choking on helper on". With only W down it held the car back for 4 to 13 s of every minute. Both parts are gone: `race.js` never sees the road.
- **It killed every drift.** `hold` straightened a slide from 6 degrees and a countersteer ended the handbrake's. "Why it's impossible to drift on helper mode", "without drift and good control it's no fun".
The lesson: a robot that never crashes is no proof of a good helper. Take away what makes it hard, never what the player does.

## The drift
- **Start**, with a direction key down and W: a tap of the handbrake; a stab of the brake (S) with W down or back at once; or W let go and pressed again while turning hard, below about 100 km/h. A slide past 13 degrees with W and the key into it counts as well.
- **Hold.** The key into the slide opens the angle, the key against it closes it, W keeps it going. With no key it opens slowly, so it wants to be driven. From 32 degrees it opens less and less, at 54 it stops: no spin.
- **End.** W off for a third of a second, the brake, or the key against it until the car is straight. It never swings past straight by more than 5 degrees.
- **Not by accident:** beginners who never asked for one got 1 to 4 short ones in two laps.

## The rules it keeps
- **The player drives.** With no steering key it turns nothing, the pedals are the player's, it never looks at the road.
- **Only what is needed.** A car that grips 1.5 g by itself gets no more.
- **Smooth.** With only W down nothing holds the car back, and it shakes less than the real one.

`test/race.mjs` fails on both old versions for each of these.

## Another car
Nothing to do. If one car needs a nudge: `export const RACE = { grip: 1.05 }` in its file (`FIX` in `race.js` lists what and how far). Then `CAR=cars/<car>.js node test/race.mjs` (without `CAR` it drives the MX-5); it laps the real car
and the helped one and says which is easier. `node test/race.mjs parts` laps it without each part.
The MX-5 went through it with nothing set by hand: a usual beginner has 7 hard hits in three laps, 28 without the helper. It has no body yet, so nobody has driven it.

## Is Simulation still the same?
`node tools/race/same_drive.mjs <folder of the other version> 10 cars/sabre_wrs.js`: ten minutes of made-up keys, slides, rolls, walls, trees and R through both, every number of the car at every step. All equal, both cars.

## Not decided or not known
What else Career holds, opponents, a second car to drive. How it feels: a made-up beginner can count crashes, not fun. The player's "why the screen is so bubbly and lagging a lot" (first version, helper on): not seen here. The helper costs nothing measurable (a step takes 33 millionths of a second with it, 37 without; a picture 10 to 11 thousandths either way, 30 and 60 a second), draws nothing and sends nothing; the drive report now says whether it was on. The strengths stand in one place, `RACE` in `race.js`.
