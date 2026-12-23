# Race: driven like a driving game (`race.js`, Dec 24)

Asked (Dec 24): "there are like physics that switches when it's come to actual driving games ... we have to follow what they follow as well because we need to pull the user. User won't be playing long if they have to learn whole driving skill like a F1 racer for a game." And one setting inside Gameplay, for the whole game, not for Race alone: "there will be no race or simulation kind of thing ... it's just a setting".
Still standing from before: no car's file is changed, no number for one car, nothing drives for the player.

## How it works
Every step: the engine, gears, brakes, weight, air and hills are `physics.js`'s own, run along the way the car goes. How it turns and slides is worked out in `race.js` instead of by the tyres. Hits are `crash.js`'s, as hard as in Simulation. All the numbers are `RULES`, the same for every car.

- **Grip.** A key bends the way the car goes, by as much as the grip allows at that speed: 1.8 g for a car that has 1 g, a little more when fast. So steering is limited at speed, and it never spins by itself. Too fast into a bend it runs wide. The turn begins at once and is all there in about 0.4 s.
- **Drift.** Starts only when asked for. The back then goes out to an angle the keys choose, and the way bends with it. It loses or gains little speed.
- **Knocked round** by a hit, the nose comes back to where the car goes within half a second.
- **A car's own character** stays in its power (weak cars get some, a strong one keeps all), a quarter of its difference in grip, its weight (a heavy one answers slower), gears, brakes, air and sound.
- **Walking pace, reversing, sliding backwards:** the real physics on race tyres.
- The front wheels and the hands show the turn, and in a drift they move with the keys.

Settings, Gameplay, **Easy driving**: on is this, off is the real physics, in every mode and for every car. One value for the whole game, whatever card is entered ("Keep one setting on the setting and gameplay setting. That's all. Don't separate them"). It starts on (Claude's choice). It changes where the car stands; a timed run ends by it. Best laps and ghosts with easy driving are kept apart from the real ones; the medal times are the same, made for the real physics, so easy to win here. The replay goes along with every change.

## The drift
| | |
|---|---|
| Start, from about 25 km/h | W and a direction key, then a tap of Space; or tap S with W still down |
| Hold | W alone: 22 degrees, for as long as you like |
| Tighter | the key into the bend: up to 46 degrees, and round quicker |
| End | the key against it (about half a second), or let W go |

## Measured (test/race.mjs)
Eight laps of the whole road by made-up beginners at the keys: the Sabre 15 hard hits, 83 in Simulation, and about 45 s a lap quicker. Every car, the strongest too, has less than half the hits it has in Simulation (`node test/race.mjs all`); with the version before this the Flamberge had 511, now it is one of the calm ones. A drift holds in every car at 50, 100 and 160 km/h.
A robot that drifts through nearly every bend still touches a wall in about half of them: it is easy to hold, not free.

## What was thrown out before (Dec 23), and why this is not that
1. A helper that also braked and steered along the road: "it's auto piloting", "it's slowing it a lot". Here nothing looks at the road and no pedal is touched.
2. The same without the driving, but it straightened every slide: "why it's impossible to drift on helper mode".
3. A drift with its angle set by hand: "its drifting but the handle turn so bad". Its front wheels stood still whatever was pressed, the angle grew by itself, so it had to be fought, and the car's tyres pulled against it. Here the angle settles where the keys put it, the wheels move with them, and no tyre pulls the other way.
4. The real physics on race parts: right for cars up to about 170 W/kg, wild above, and a fast drift lasted under 2 s.

## Another car
Nothing to do but its file. `CAR=cars/<car>.js node test/race.mjs`, or `node test/race.mjs all <car>`. If a car doesn't fit, change `RULES` for all of them and run `all`.
Simulation the same? `node tools/race/same_drive.mjs <folder of the other version> 10 cars/sabre_wrs.js`: ten minutes through both, every number equal.

## Not known
How it feels: only a drive can say. What else Career holds, opponents.
