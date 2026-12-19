# How the car works (step 1: the car only)

This is what `physics.js` does, in the order it does it, 240 times a second.
The car's numbers (mass, engine, gears, tyres) are all in `cars/mx5_nd2.js`, each with its source.
Nothing here is tuned for drifting. It is a normal road car on normal tyres; it slides only when you
ask more of the tyres than they can give, the same as a real car.

## The reference car

**Mazda MX-5 ND2 2.0, 6-speed manual, rear-wheel drive.** A light, simple car with published numbers,
so we can check our maths against it. The blue car only *looks* like ours; it *drives* like an MX-5.
To make another real car later: copy `cars/mx5_nd2.js`, put in its numbers, change one import in `main.js`.

## The keys

| Key | Automatic | Manual |
|---|---|---|
| W | throttle (in R: brake) | throttle |
| S | brake; hold at a stop to go into R and reverse | brake |
| A / D | steer left / right | same |
| Space | handbrake (locks the rear wheels) | same |
| Q | (the gearbox chooses) | gear up: R → N → 1 → … → 6 |
| E | (the gearbox chooses) | gear down: 6 → … → 1 → N → R (R only when stopped) |
| M | switch to manual | switch to automatic |

## 1. Engine: torque from a curve

An engine doesn't make one fixed push. It makes a **torque** (twisting force, in Nm) that depends on how
fast it spins (rpm). We store the MX-5's curve as a few points and draw straight lines between them.
Two points are published: 205 Nm at 4000 rpm and 135 kW (184 hp) at 7000 rpm. The rest of the shape is my estimate.
At 7500 rpm the **rev limiter** cuts the fuel, so the engine can't spin faster.
With your foot off the throttle the engine **drags** (engine braking), so the car slows without the brake.

## 2. Gears: trading speed for push

The engine's torque goes through the **gear** and then the **final drive** to the rear wheels:

    push at the tyre (N) = engine torque × gear ratio × final drive × efficiency ÷ wheel radius

1st gear (5.087) multiplies the torque a lot, so the car pushes hard but runs out of rpm by about 56 km/h.
6th (1.000) pushes gently but lets the car go fast. Ratios are the real MX-5 ones from Mazda's spec sheet.
The same gears work backwards: from road speed we know how fast the engine must spin (the rpm on screen).

- **Clutch:** there is no clutch pedal. When the car is too slow for the gear (pulling away), the clutch
  slips and holds the engine at a higher rpm, like a driver feeding the clutch out.
- **Gear change:** takes 0.2 s, with no push during it ("shifting" shows on screen).
- **Manual:** a downshift that would send the engine past the redline is refused, like a modern car's
  rev protection. Reverse only goes in when the car is nearly stopped.
- **Automatic:** shifts up late when you press hard and early when you press gently. It won't shift up into a
  weaker gear, so at top speed it stays in 5th, like the real car. Kick-down happens because pressing hard
  raises the rpm it wants.

## 3. Tyres: where everything really happens

A tyre can only push on the road so hard: about **1.0 × the weight on it** (grip, μ = 1.0) for a road tyre.
That one limit is shared between pushing forward/back and pushing sideways. Think of it as a circle
(the **friction circle**): if braking uses most of it, little is left for turning, and the car runs wide.

- **Sideways grip and slip angle.** A tyre turns the car by rolling slightly sideways to where it points.
  That small angle is the **slip angle**. Grip rises with it, peaks around 7°, then falls a little: past
  the peak the tyre is sliding. We use a simple version of the standard tyre formula (Pacejka's).
- **Sliding grip is lower than gripping grip** (0.85 against 1.0). That's why a slide, once started,
  wants to keep going, and why spinning the wheels is slower than not spinning them.
- **Wheelspin.** If the engine asks the rear tyres for more push than they can give (full throttle in 1st),
  they spin: forward push drops to sliding grip and sideways grip shrinks too. In a corner, that's the rear
  stepping out (power oversteer). Ease off and grip comes back.

## 4. Weight moves

The car's weight sits 0.46 m above the road. When you brake, weight moves onto the **front** tyres;
when you accelerate, onto the **rear**. More weight on a tyre = more grip on it. So:

- braking into a corner gives the front lots of grip and the rear little (the car turns in, or the rear goes light);
- accelerating out loads the rear, which helps a rear-drive car put its power down.

(The body dipping and leaning on screen is only a picture of this; it doesn't change the physics.)

## 5. Brakes

The foot brake can make up to 1.1 g of braking, split 62% front, 38% rear (fronts do more because
weight moves forward). Each axle is capped at what its tyres can hold, which is what **ABS** does in a
modern car, so the wheels never lock and you can still steer while braking.

## 6. Handbrake (Space)

The handbrake locks the **rear wheels only**. A locked tyre slides, so its force points straight against the way
it's moving and has sliding grip only. It has no sideways grip left, so if you're turning, the rear swings out.
The clutch is treated as pressed while you hold it, as a driver would. At a standstill it simply holds the car.

## 7. Air and road

**Air drag** grows with the square of speed: at 200 km/h it takes most of the engine's power. That's what sets
top speed. The MX-5's drag figure isn't published, so I set drag × frontal area so the top speed lands on the
published 219 km/h. **Rolling resistance** is a small constant drag from the tyres.

## 8. Putting it together (the "bicycle model")

We treat each axle as one tyre (front pair = one, rear pair = one), which is how most driving games and
engineering textbooks start. Each step: add up the forces from both tyres, drag and rolling, then
**force ÷ mass = acceleration** and **twisting force ÷ yaw inertia = how fast the car starts to rotate**.
Below about 15 km/h the tyre maths gets jumpy, so we blend into simple "wheels roll where they point" geometry.

## 9. Steering with a keyboard

A key is all or nothing, but a real driver turns the wheel less at speed. So full lock (33° at the wheels)
shrinks as speed rises (about 9° at 100 km/h), and the wheels turn at a set rate while the key is held.
This is a driving aid for keys, not part of the car. A steering wheel or controller would skip it.

## How close is it to the real car? (`node test/check.mjs`)

| Check | Ours | Real / target |
|---|---|---|
| 0-100 km/h | 6.9 s | 6.5 s (published) |
| Top speed | 219 km/h, in 5th | 219 km/h (published) |
| Braking 100-0 | 40 m | about 35-40 m, typical road car |
| Most cornering grip | 0.84 g | about 0.85-0.95 g, road car on summer tyres |

0-100 is 0.4 s slow because our launch spins the wheels for the first seconds; a test driver launches with
just enough slip. Top speed is matched on purpose (see drag above), so it isn't an independent check.

## Ready for multiplayer later (nothing built for it yet)

- **Fixed step:** physics always moves in steps of 1/240 s, whatever the screen's frame rate, so two computers
  given the same keys get the same car.
- **State in one plain object:** everything about the car (place, speed, gear, rpm) is in the object `createCar`
  returns. The graphics only read it. That object is what a server would send between players.
- **Keys as plain data:** each step takes `{ throttle, brake, steer, handbrake, shiftUp, shiftDown }`. That's
  what a player would send to the server.
- Car-to-car collisions will need the car's outline and mass, which are already here.

## What is left out on purpose (for later steps)

Suspension springs (the car stays flat on the ground), each wheel on its own (left/right weight transfer,
differential), tyre temperature and wear, bumps and slopes, collisions, sound. Each of these is its own step.
