# Racing: one helper for every car (`race.js`, Dec 23)

Asked: "we need something engine that will convert the real car mechanism to racing mechanic ... for every car we will ever made", and "what if it's good in default and our helper worse it".
It is on only inside Play, Race, Career, Free play. Simulation is the real car, untouched: `physics.js`, `crash.js` and the cars' files have no change for it.

## How it works
`raceSetup(spec)` reads the car's own file and works out its racing numbers; no number is written for one car. `raceStep` shapes the player's keys, runs the car's own `physics.js` step
(engine, gears, weight and suspension as they are, with racing tyres and brakes) and eases what is left over into line. `raceHit` comes after `crash.js` has worked out a hit, so damage and sound are the real ones.
What it remembers is plain numbers in `car.race`; the car keeps its real file. So the replay drives a race again to the last bit.

| Part | What it does | Without it, 8 beginner laps (Sabre; the MX-5's laps say the same) |
|---|---|---|
| `grip` | sideways grip toward 1.5 g, keeping 15 % of the car's own difference; loose ground takes half as much; power for each kilo comes closer to 130 W | 12 s a lap slower |
| `steer` | a key asks for a turn, not a wheel angle: the first 28 % at once, the rest over about a second; a heavy car slower | 67 hard hits (0 with it), 21 s a lap slower |
| `road` | leans a held key to what the bend needs, keeps the bend for a moment when the key is let go, lines up on a straight | off the road 7 s in 8 laps (0 with it), 3 s a lap slower |
| `slow` | too fast for the bend ahead: off the throttle, then brakes, more when the nose still points out of it | 83 hard hits, 12 spins |
| `hold` | brings a slide back into line; takes the place of the real stability control, which knows only 0.9 g | 26 s a lap slower; thrown sideways 3.6 s to catch, not 0.4 |
| `drift` | handbrake and a direction: a slide of about 30 degrees, held by the key and the throttle | the real car spins |
| `brakes` | 100 to 0 in 24 m, not 37 | 28 m |
| `bounce` | off the wall, along the road, never on the roof | square into a wall: not away in 8 s, 2 s with it |

(The whole helper: 2:49 a lap, no hard hit; in 48 laps of six kinds of beginner, both cars, no hard hit and no spin.) `drift`, `brakes` and `bounce` do nothing for a beginner's lap time; they stay for what they do when they are needed.

## The rules it keeps
- **Only what is needed.** A car that grips 1.5 g by itself gets no more. The careful driver is braked never; the one who never lifts about a sixth of the lap.
- **It doesn't drive.** With only the throttle held the car misses the next corner. A key held against the bend turns the car that way.
- **Soft.** Everything fades in and out; its brake moves at most a fifth of the pedal in a tenth of a second.

## Another car
Nothing to do. If one car needs a nudge: `export const RACE = { grip: 1.05 }` in its file (`FIX` in `race.js` lists what and how far). Then `CAR=cars/<car>.js node test/race.mjs` (without `CAR` it drives the MX-5); it laps the real car
and the helped one and says which is easier. `node test/race.mjs parts` laps it without each part.
The MX-5 went through it with nothing set by hand: 0 hard hits in 24 laps, 9 to 17 a lap without the helper. It has no body yet, so nobody has driven it.

## Is Simulation still the same?
`node tools/race/same_drive.mjs <folder of the other version> 10 cars/sabre_wrs.js`: ten minutes of made-up keys, slides, rolls, walls, trees and R through both, every number of the car at every step. All equal, both cars.

## Not decided or not known
What else Career holds, opponents, a second car to drive. How it feels: a made-up beginner can count crashes, not fun. The strengths stand in one place, `RACE` in `race.js`.
