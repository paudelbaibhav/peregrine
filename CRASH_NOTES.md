# Crash notes (research and plan). Built Dec 20 2026: tip-over model, his pick

Status: research done, waiting on Baibhav's yes and his choices (section 8) before any code.
His calls on the Dec 20 call (22:36-22:41 UTC): real crash physics, punishment is lost time only (no power cut, no
handling damage), spins and flips must come from physics not animation, R resets the car, the car can drive at
once after R and blinks as a ghost for 1 to 3 s so it can't hit other cars (two-player / multiplayer later).
Smoke, dents, falling parts and a wrecked body wait for the car step.

## 1. What the code does today (branch claude/project-thread-27heau, e2c8e65)

- **Walls, rails, barriers** (`track.js` trackStep, around line 360): when the body box crosses the wall line the car
  is pushed back, the speed into the wall is reversed with a fixed bounce of 0.15, and a scrape cuts speed along
  the wall. The push is applied to the car's centre only: there is no lever arm, so a corner hit can't turn the car.
  Then `car.r *= max(0.3, 1 - vn*0.08)` damps the spin on every knock. That line is made up, not physics, and it
  works against spins. So the guess on the call holds: the wall acts like a soft side barrier, not a hit at a point.
- **Trees and big stones** (`hitSolids`, around line 428) already do it right: impulse at the touching point of the
  body box, the car as a rigid body (mass, yaw inertia Iz), bounce 0.1, friction 0.5. Clipping a trunk with one
  corner already spins the car (checklist case 81).
- **No flips are possible at all.** The car is a flat body that turns about its vertical axis only (x, y, yaw).
  `ride.js` gives the body small heave, pitch and roll on its springs, but nothing lets it tip past its wheels.
  So even with perfect contact the car could spin but never roll.

## 2. What real crashes do (sources at the end)

- **Impulse at the contact point.** A body hitting an immovable wall gets an impulse
  j = -(1+e) v_p.n / (1/m + (r x n)^2 / I) at the contact point p, which changes both its speed and its turning
  [myphysicslab]. A hit on one corner turns the car; a square hit just stops it. That is where real spins come from.
- **Most of the speed into the wall is lost.** Restitution (how much bounces back) falls with impact speed: about
  0.45 at an 18 km/h crash and about 0.12 at 65 km/h in the crash tests analysed in [arxiv 0601168]. So a slow
  bump bounces, a fast head-on hit kills almost all the speed into the wall. That is the real punishment.
- **Scraping along the wall** costs speed by friction. I found no measured value for car body on concrete;
  concrete barrier segments sliding on ground measured 0.2 to 0.9 [Prochowski]. Keep 0.5 (what trees use) as an
  estimate, marked as such.
- **Barriers are built to send the car back along the road**, "parallel or nearly parallel" [Prochowski], and
  guardrails are tested at 5 to 25 degrees and 50 to 100 km/h with their beam at bumper height so cars neither
  climb nor snag [NASEM 28589]. A glancing hit should keep most speed and point the car along the wall.
- **Flips.** NHTSA's static stability factor SSF = half track / centre-of-gravity height is the sideways g at which a
  car tips [FR 2000-06-01]. Sabre: 0.783 / 0.52 = 1.51 g. Its tyres give about 0.99 g, so it can never roll just
  by cornering. "The vast majority of rollovers are tripped": the sliding car's sideways motion is stopped at the
  ground by a kerb, soft shoulder, ditch, loose gravel or a guard rail; untripped rollovers are 4.4% [FR 2000-06-01].
  Cars roll in 13% of police-reported single-vehicle crashes [same].
- **How fast a trip must be** (my sum from the car's own numbers, to check in the build): stopping a sideways
  slide at the tyres needs about 22 km/h sideways to lift the car past its tipping point (cg up 0.42 m, roll
  inertia 520 kg m^2 + m r^2 about the tyre edge). Note the cg height 0.52 m is itself an estimate.
- **What that means on our track:** flips will be rare, as in real life. They can happen when the car slides
  sideways into the gravel verge or the ford's loose ground, or a wheel catches at the foot of a rail or kerb. A
  wall hit at body height mostly spins the car, it does not flip it.

## 3. What good games do

- **EA WRC:** reset to track any time from the pause menu, "usually 5 sec" penalty; players argue it should not
  work while moving [EA forum 8384826]. DiRT 4: resetting to the track is a time penalty, damage itself is not
  penalised [gamepressure dirt4]. DiRT Rally 2.0: resets put you back on the road beside where you went off
  [Steam 3081006600724904565].
- **Gran Turismo Sport:** cars become ghosts (pass through each other) when returning to the track or after spins
  [gamepressure GT Sport; GTPlanet 391965]. No published duration found.
- **BeamNG:** full soft-body crashes; Insert is "Repair / Rewind", Home recovers to a saved point, R restarts
  [BeamNG keyboard docs]. Far too heavy for a browser; reference only.

## 4. The approach (my proposal)

Two parts, both real physics, both inside the 240 Hz step.

**Part A: hits at the point of contact (spins).** Replace the wall code with the same rigid-body contact the trees
use: for each body-box corner past the wall line, an impulse at that corner along the wall's normal, restitution
that falls with impact speed (0.45 at 5 m/s to about 0.1 by 18 m/s, from the crash data), and friction 0.5 along
the wall. Delete the spin-damping line. One shared contact function serves walls, trees, stones and, later, other
cars (two moving bodies instead of one). Small change, big effect: corner hits spin, head-ons stop dead, glancing
hits slide along.

**Part B: tipping over (flips).** Give the body a real roll and pitch that can go past the suspension: when the
force at the tyres (a trip) or a hit below the cg pushes harder than the car's weight can hold (SSF), the car
pivots about the outer tyres' edge with gravity pulling it back. Past the balance point (about 56 degrees for the
Sabre) it falls over. On its side or roof the body slides on the ground with body friction (estimate 0.5) until it
stops. Wheels in the air give no grip. Then R. Option B2 instead is a full 3D rigid body (jumps, air time, any
tumble): more work and more cost per step; I'd keep it for later unless he wants jumps.

**Punishment** is only what physics does: lost speed, a spin, a flip, and the time to get going again. No damage
to power or handling (his call).

## 5. What counts as a crash

Used for the camera shake, the hit effects (already built) and the R hint, never for a penalty:
- a contact with closing speed above 4 m/s (about 15 km/h) into a wall, rail, trunk, stone or car;
- the car rolled past 90 degrees (on its side or roof);
- stuck: under 1 m/s for 3 s while off the road or facing the wrong way.
Then the screen shows "R to reset" softly. Nothing automatic.

## 6. What R does

- Any time, one press. The car goes to the road's centre about 10 m behind where it is now along the lap (never
  ahead), facing along the road, upright, at 0 km/h, gearbox in 1st. No fade or hold: he can drive at once.
- Ghost for 2 s (his range 1 to 3 s): the car blinks (about 4 times a second, half see-through). It passes through
  other cars but still hits walls, trees and stones. The ghost lasts until 2 s are up and it no longer overlaps
  another car.
- Lap mode: a reset never counts as progress past a checkpoint; the clock keeps running (the lost time is the cost).
- Multiplayer-ready: R is an input on a numbered physics tick, the ghost end is a tick number, the reset spot comes
  only from the car's own lap position, so the same inputs give the same result on every machine [Gaffer on Games:
  deterministic lockstep needs fixed step, same inputs, same results].

## 7. Checks to add to the physics bundle (PHYSICS_CHECKLIST.md + test/crash.mjs)

1. Head-on into a city wall at 100 km/h: under 15 km/h left, car not through the wall.
2. Slow bump at 10 km/h: bounces back at about 0.4 of its speed.
3. Glancing 10 degrees at 120 km/h: keeps over 80% of its speed and turns along the wall, no spin.
4. Front corner into a wall at 30 degrees, 100 km/h: the car spins (yaw rate past a set value) with no help.
5. No contact ever adds energy (speed and spin after a hit never exceed before).
6. Cornering at the grip limit on flat asphalt never tips the car (SSF 1.51 > 0.99 g).
7. Sliding sideways into a trip edge: tips at about 22 km/h sideways, not at 12 km/h.
8. Rolled past the balance point: lands on its side or roof and slides to a stop; no wheel grip while upside down.
9. Rails at 100 km/h, 25 degrees: the car comes back along the road, not over the rail.
10. R: lands on the road behind, upright, 0 km/h; never ahead; no checkpoint gained.
11. Ghost: passes through a second car for 2 s, still stopped by a wall; stays ghost while overlapping.
12. Same inputs (including R on a tick) twice: identical state, tick for tick.
13. Old cases 63 (walls hold) and 81 (trunk corner spin) still pass; contact costs well under 0.1 ms a step.

## 8. His choices

1. Flips: Part B tip-over model now (my pick), or the full 3D body (jumps too), or spins only for now.
2. R cost: lost time only (my pick), or an added 5 s like EA WRC.
3. Ghost length: 2 s (my pick) within his 1 to 3 s.
4. R any time (my pick: it always loses time, so it can't be used to gain), or only when slow or crashed.

## Sources

- myphysicslab, Rigid Body Collisions: https://www.myphysicslab.com/collision.html
- Restitution in car crashes vs speed: https://arxiv.org/pdf/physics/0601168
- NHTSA rollover / SSF, Federal Register June 1 2000: https://www.govinfo.gov/content/pkg/FR-2000-06-01/html/00-13443.htm
- Concrete barrier friction and redirection (Prochowski): https://yadda.icm.edu.pl/baztech/element/bwmeta1.element.baztech-article-BUJ7-0017-0092/c/httpwww_bg_utp_edu_plartjok42010jokones2010no4vol17prochowski.pdf
- Guardrail impact conditions (NASEM 28589 ch.2): https://www.nationalacademies.org/read/28589/chapter/4
- EA WRC reset: https://forums.ea.com/discussions/wrc-general-discussion-en/reset-to-track-functionality-in-clubs-mode/8384826
- DiRT 4 penalties: https://gamepressure.com/dirt4/penalties/z59d62
- DiRT Rally 2.0 resets: https://steamcommunity.com/app/690790/discussions/0/3081006600724904565
- GT Sport ghosting: https://www.gamepressure.com/gran-turismo-sport/ghosting/z6b211
- BeamNG keys: https://documentation.beamng.com/modding/input/default-keyboard-bindings/
- Deterministic lockstep: https://gafferongames.com/post/deterministic_lockstep/
