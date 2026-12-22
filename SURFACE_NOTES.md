# Surface feel: how each road should drive (research and plan, Dec 20 2026)

Research only. Nothing in the code changes until Baibhav says yes.
Checked against branch `claude/project-thread-gi3n10` (90b8abd, road layer, 124 checks passing).

## 1. What the game does today

The surfaces already feed the physics (`track.js` SURFACES -> `envFor` -> `physics.js`):

| Surface in physics | Where | grip | slip | slide | extra rolling drag | bumps |
|---|---|---|---|---|---|---|
| asphalt | mountain | 1.00 | 1.00 | 1.00 | 0 | none |
| stone | whole city (bricks AND alley slabs) | 0.93 | 1.05 | 1.00 | 0.003 | grip ripple +/-2.5% |
| gravel | river crossing | 0.78 | 1.35 | 1.06 | 0.012 | none |
| verge | past the road edge | 0.62 | 1.40 | 1.06 | 0.030 | none |

Measured by the existing tests: cornering asphalt 0.85 g, stone 0.84 g, gravel 0.67 g; braking 100-0
asphalt 38.8 m, stone 41.4 m, gravel 48.3 m.

Why it still feels like one plain road:

1. **Grip only shows at the limit.** Below the limit (most of a lap) a lower grip number changes nothing you can
   feel. Stone is 99% of asphalt in cornering, so the city drives exactly like the mountain.
2. **The ground has no roughness.** The road height is smooth everywhere (rolling hills only). The car never moves
   up and down from the surface, so the camera and body never tell you what you are on. The city "buzz" is a 4 mm
   visual wobble in `main.js`, and the stone "bumps" are a made-up grip ripple, not a real bump.
3. **Brick and slabs are the same surface** in physics. The road layer paints them differently, physics doesn't
   know.
4. **Gravel ruts are paint only.** The two wheel tracks and the ridge between them are a texture, not a shape.
5. **No sound at all** in the game yet. In a real car, the ears are half of how you know the surface changed.

## 2. What real roads do (research)

| | Dry asphalt | Clay brick pavers | Stone slabs / setts | Gravel road |
|---|---|---|---|---|
| Peak grip (friction) | 0.80-0.90 (Wong); ~1.0 for a sporty summer tyre | close to asphalt when dry and clean [estimate] | a little lower: stone polishes with traffic [estimate] | 0.60 (Wong) |
| Sliding vs peak | 0.75 / 0.85 = 0.88 | as asphalt | as asphalt | 0.55 / 0.60 = 0.92 (a slide loses less) |
| Rolling resistance | 0.013 (Bosch) | ~0.015 (Bosch, sett paving) | 0.015 small/new, up to 0.03 large/worn | 0.02 rolled, 0.04-0.08 loose |
| Roughness (ISO 8608 class) | A (very good) | B (good) + fine joint texture | B + a small step at each slab edge | C (average), the ridge between ruts higher |
| What a driver feels | quiet, smooth, most grip | fine buzz, louder hum | a rhythmic thud from the joints | floaty, car moves around a bit under you, slides gently, stones ping |

Notes:
- On loose gravel the tyre needs more slip before it reaches its peak (it digs in), and a slide keeps more of its
  grip. Our `slip` and `slide` numbers already do this, and Wong's numbers back the size of it.
- Joint "thuds" come at speed / joint spacing. Brick joints (~0.1 m) give over 100 Hz at city speed: the suspension
  filters that out, you mostly hear it. Slab joints (~0.6-1 m) give about 10-20 Hz at 40-60 km/h, right where
  you feel it through the seat.
- Comfort scale for body vibration (ISO 2631-1, weighted vertical acceleration): under 0.315 m/s^2 "not
  uncomfortable", 0.315-0.63 "a little uncomfortable", 0.5-1.0 "fairly uncomfortable". Good bounds for "gentle".
- Rolling resistance hardly matters at speed (air drag dominates), but on gravel it makes the car slow down a
  little sooner when you lift.

## 3. The plan (gentle, real physics, no fake effects)

### Step A: split the city into brick and slabs; tune grip from the numbers
| Surface | grip | slip | slide | extra roll | Change from today |
|---|---|---|---|---|---|
| asphalt | 1.00 | 1.00 | 1.00 | 0 | same (the reference) |
| brick (city C2-C4) | 0.95 | 1.05 | 1.00 | 0.002 | was "stone" 0.93; ripple removed |
| slabs (alley, T16-T17) | 0.90 | 1.00 | 1.00 | 0.003 | new; smooth worn stone, a little slippier |
| gravel (river) | 0.78 | 1.40 | 1.06 | 0.012 | slip 1.35 -> 1.40 only |

Gravel already sits gentler than the textbook (Wong would say ~0.71 of asphalt); keeping 0.78 follows his rule.

### Step B: give each road a real shape (the main fix)
- Each surface gets a fine road profile, made once from the ISO 8608 roughness spectrum (fixed seed, same every
  lap, same in tests): asphalt class A, brick class B, slabs class B plus a 4 mm step at each slab edge every
  0.8 m, gravel class C plus the two ruts as a real dip (about 3 cm below the ridge between them).
- A simple suspension (front and rear axle, spring + damper, body ~1.5 Hz, wheel ~12 Hz, MX-5 numbers) rides over
  that profile. The tyre load then goes up and down for real, and the existing load sensitivity turns that into
  a small, real grip change. This replaces the made-up stone ripple.
- The body moves from that suspension, and the chase camera already follows the body, so you see and feel the
  ground without any added camera shake.
- Gravel ruts hold the wheels a little (tramlining): drive in them and the car settles, cross the ridge and it
  nudges you. Small on purpose.

### Step C (later, his call): sound and gravel spray
(Built Dec 22 2026: SOUND_NOTES.md.) Not physics, so not in this step. The game has no sound yet; tyre noise per surface (driven by speed and slip),
gravel crunch and stones pinging would be the biggest felt difference after Step B. Dust and gravel spray from the
real wheel slip would be a visual layer. Listed so we don't forget; needs his yes separately.

## 4. What goes into the physics bundle (PHYSICS_CHECKLIST.md)
New cases (each with real-car value vs ours, like the others):
1. **Ride by surface at 50 and 80 km/h**: body vertical vibration in order asphalt < brick < slabs < gravel, and
   inside the ISO 2631 bands: asphalt "not uncomfortable", brick and slabs "a little", gravel at most "fairly".
2. **Wheels never leave the ground** on any surface at the robot's flat-out pace (tyre load stays above 50%).
3. **Rough ground stays gentle**: cornering limit on rough gravel within 3% of smooth gravel; lap time within 2%
   of today; robot lap still 0 spin-outs, 0 wall hits.
4. **Slab joints**: the thud rhythm matches speed / 0.8 m.
5. **Gravel ruts**: a car in the ruts stays in them; crossing the ridge moves the heading less than 1 degree.
6. **Coast-down 80 to 40 km/h**: longest on asphalt, a little shorter on brick and slabs, shortest on gravel.
7. **Brick vs slabs**: painted surface = driven surface, extended to the alley (case 90).
Existing cases updated: 55-57 and 73 (grip and braking order now asphalt > brick > slabs > gravel), 60 (no jitter,
now with the ride layer), 61 (every surface in one lap, four surfaces).

## 5. Order of work, one step at a time
1. Step A (numbers + brick/slabs split), test, he drives it.
2. Step B (road shape + suspension), with Open Blend Eye snapshots of the body and camera per surface, test,
   he drives it.
3. Step C only if he asks.

## Sources
- Friction and rolling resistance tables (Wong, Theory of Ground Vehicles; Bosch Automotive Handbook), via
  https://hpwizard.com/tire-friction-coefficient.html
- Rolling resistance by surface: https://engineeringtoolbox.com/rolling-friction-resistance-d_1303.html
- ISO 8608 road classes and profile generation: https://link.springer.com/article/10.1007/s40534-017-0122-1
- ISO 2631-1 comfort bands: standard values, from memory [check before building].
- Brick vs slab grip: estimates; no clean published number found.

## What was built (Dec 20 2026, his yes on the call)
- `track.js` SURFACES: asphalt, brick, slabs, gravel (numbers in the table in step A; gravel roughness set to 160,
  between class B and C, so the lightest tyre on a flat-out lap still keeps half its weight).
- `ride.js`: the road's fine shape (ISO 8608 waves that fit the lap a whole number of times, slab joints, gravel
  ruts at 0.8 m either side of the centre) and the four-corner suspension. The road is averaged over the tyre's
  footprint and over 1/50 s of travel: the physics runs 240 times a second, so faster buzz is left to the sound.
- `cars/mx5_nd2.js` `ride`: springs, dampers, unsprung mass, tyre stiffness [estimates].
- `physics.js`: each axle's load times `env.loadF` / `env.loadR`. The old stone grip ripple is gone.
- `main.js`: body heave, pitch and roll and each wheel's travel drawn from the suspension; the camera rides with the body.
- Tests: `test/ride.mjs` (cases 99-105 in PHYSICS_CHECKLIST.md).
