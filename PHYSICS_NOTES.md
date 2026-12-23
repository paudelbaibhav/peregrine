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
| Left Shift | (unused) | clutch, in manual + clutch only |

Automatic, manual or manual + clutch is picked in the menu (Esc, Settings, Driving, Gears), and kept.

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

**How the automatic decides** (Dec 20 2026): like a real torque-converter automatic it shifts by road speed
and how hard you press, but it reads the pedal through a slow memory: pressing counts at once, lifting fades
over about 1.5 s. After a quick lift it holds the gear for 2 s (unless the engine is near the limiter), and after
any shift it waits 0.8 s before the next. Before this, letting go of W at 5,000 rpm in D4 looked like "cruising"
and it jumped straight to D6. Kick-down still reads the pedal directly, so pressing hard drops gears at once.

## 3. Tyres: where everything really happens

A tyre can only push on the road so hard: about **1.0 × the weight on it** (grip, μ = 1.0) for a road tyre.
That one limit is shared between pushing forward/back and pushing sideways. Think of it as a circle
(the **friction circle**): if braking uses most of it, little is left for turning, and the car runs wide.

- **Sideways grip and slip angle.** A tyre turns the car by rolling slightly sideways to where it points.
  That small angle is the **slip angle**. Grip rises with it, peaks around 7°, then falls a little: past
  the peak the tyre is sliding. We use a simple version of the standard tyre formula (Pacejka's).
- **Sliding grip is lower than gripping grip** (0.85 against 1.0). That's why a slide, once started,
  wants to keep going, and why spinning the wheels is slower than not spinning them.
- **Wheelspin.** If the engine asks the rear tyres for more push than they can give, they spin.
  Just over the limit, sliding grip is shared between push and cornering, so in a corner the rear steps out
  a little (power oversteer). Far over the limit (1st gear, full throttle) the wheels spin much faster than
  the road goes by; like the locked handbrake tyre, the force then points against the way the rubber slides,
  which is almost all backwards, so almost nothing is left for cornering. Ease off and grip comes back.
- **Donuts** come out of that by themselves: from a stop, hold **W + A** (or W + D), tap **Space** to break the
  rear loose, and keep W held. The front wheels hold their spot while the spinning rear swings round them.
  It works best in automatic (it stays in 1st) or manual in 1st.

## 4. Weight moves

The car's weight sits 0.46 m above the road. When you brake, weight moves onto the **front** tyres;
when you accelerate, onto the **rear**. More weight on a tyre = more grip on it. So:

- braking into a corner gives the front lots of grip and the rear little (the car turns in, or the rear goes light);
- accelerating out loads the rear, which helps a rear-drive car put its power down.

(The body dipping and leaning on screen is only a picture of this; it doesn't change the physics.)

## 5. Brakes, ABS and stability control

The foot brake can make up to 1.1 g of braking, split 68% front, 32% rear (fronts do more because
weight moves forward). **ABS** never lets a tyre lock: each axle brakes only as hard as its tyres can hold,
and while the tyre is also cornering, ABS leaves it some grip for steering. The rear backs off more than
the front (**EBD**, brake distribution), so the car stays straight under hard braking.

**Load sensitivity:** a tyre pressed down harder grips more in total but less per kilo. Without this, braking
moves so much grip to the front that the car spins under brakes; real tyres don't do that.

**Stability control (DSC):** the real MX-5 has it as standard. If the car rotates faster than the steering asks,
or the rear slides out more than 6°, it brakes one front wheel to turn the car back and holds back the
throttle ("stability control" shows on screen). It does not act while you hold the handbrake, and **it stands back below 25 km/h**: that's my choice so
donuts work. A real MX-5's DSC would try to stop them at any speed, so real drivers switch it off first.
Both can be changed in `cars/mx5_nd2.js` (`stabilityControl`, `stabilityMinKmh`).

**Traction control** (added Dec 20 2026, part of the MX-5's DSC): once the car is rolling, the engine is held
back to what the rear tyres can take on top of cornering. On a keyboard W is always full throttle, and in 1st
or 2nd that is far more push than the rear tyres hold; before this, plain W + A spun the car round, and the
spinning tyres kept the engine on the limiter so the automatic stayed in D1 (it shifts by road speed).
A launch from a stop still chirps the tyres (traction control starts at walking pace), and W + S at a stop still
does a burnout.

**Spinning wheels have their own speed** (Dec 20 2026): once the rear tyres spin, the wheels (and the engine
with them) speed up or slow down by what the engine pushes minus what the tyre passes to the road, through the
engine's and wheels' inertia (about 380 kg at the tyre in 1st, 130 kg in 2nd). A big surplus revs them to the
limiter; a small one lets them come back to road speed and grip. The automatic reads that wheel speed (a real
automatic reads its output shaft, which turns with the driven wheels), so it shifts up out of a wheelspin instead
of sitting in 1st. Before this, with stability control off, full W stayed in D1 on the limiter and kept spinning.

**No drift helps** (Dec 20 2026, his call: "just work on actual physics"): Space is a plain rear handbrake.
Stability and traction control stand back only while it is held. A slide then comes and goes with the tyres
alone: countersteer and it is over in about a second, lift and let go and it swings round and stops. A short-lived
drift help (holding the slide angle) was tried and removed the same morning, because its slides never ended.
Donuts and held drifts need stability control switched off: Esc, Settings, Driving, Stability control (like the MX-5's DSC OFF button; on by default, the screen shows when it is off).

Both pedals together: modern cars cut the throttle when you brake while moving (brake override). At a
standstill the brakes hold the car, because they are stronger than the engine.

## 5b. Manual with clutch (M twice, then Left Shift)

In the other two modes the clutch is automatic, like a perfect driver. In **manual + clutch** you work it:

- **To change gear you must hold the clutch.** Without it the gear won't go in.
- The engine becomes a **spinning weight with its own speed**. The clutch joins it to the wheels and can pass
  at most 300 Nm (less while the pedal is partly down). If engine and wheels turn at different speeds it
  **slips**; once their speeds match it **grips**.
- **Stalling:** if the engine is dragged below 450 rpm it stops. Pull away in 1st without throttle, pull
  away in 3rd on idle, or brake to a stop without the clutch, and it stalls, as in a real car.
  Press the clutch to restart.
- The key is on or off, so the pedal drops fast and comes up over half a second, like a lifting foot.
- Holding the clutch while coasting is like neutral: no engine braking, revs fall to idle.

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

A key is all or nothing, but a real driver turns the wheel only as far as the grip allows. So full lock
(33° at the wheels) shrinks as speed rises to about the angle the tyres can use there (the angle for 1 g on a
bend, wheelbase × g / speed², times 1.3): about 6° at 60 km/h, 2.7° at 90, 1.5° at 120. Before Dec 20 2026 it
was 3 to 5 times that at speed, so one tap of A scrubbed the front tyres and twitched the car, and a keyboard
driver weaved into the walls. The wheels reach full lock in 0.22 s at any speed and come back to centre 1.5×
as fast. When a key turns the wheels against a slide (countersteer), they may also turn through the slide
angle, so they can point down the road the car is travelling, as a driver's hands would.
This is a driving aid for keys, not part of the car. A steering wheel or controller would skip it.

## How close is it to the real car? (`node test/check.mjs`)

| Check | Ours | Real / target |
|---|---|---|
| 0-100 km/h | 6.9 s | 6.5 s (published) |
| Top speed | 219 km/h, in 5th | 219 km/h (published) |
| Braking 100-0 | 40 m | about 35-40 m, typical road car |
| Most cornering grip | 0.98 g | about 0.9-1.0 g, road car on summer tyres |

0-100 is 0.4 s slow because our launch spins the wheels for the first seconds; a test driver launches with
just enough slip. Top speed is matched on purpose (see drag above), so it isn't an independent check.

## Edge cases (`node test/edge.mjs`; every case is listed in PHYSICS_CHECKLIST.md)

27 rough-driving cases, each printed with what a real car does and what ours did: shifting at full throttle,
over-revving downshifts, stuck in a low or high gear, reverse to forward, R or 1st while rolling the wrong way,
full brake with full steering, handbrake at 150 km/h, both pedals, lifting off, letting go of everything,
switching modes while moving, full throttle mid-corner, handbrake with throttle at a stop, six clutch cases,
donuts, and three from player complaints about other games:

- One press = one gear, and the gear stays after letting go. From [BeamNG forum: manual keyboard shifting](https://beamng.com/threads/manual-keyboard-shifting.105661) (gears dropping back to neutral on key release). Forza forum threads titled "car starts in reverse or needs two shifts" and "manual gear shifting by itself" came up in search, but their pages wouldn't open, so only the titles were read.
- Rolling backwards in a forward gear with auto shifting: [Randomation Vehicle Physics issue #3](https://github.com/JustInvoke/Randomation-Vehicle-Physics/issues/3) (revs going wrong moving backwards with auto shift).
- Automatic gearbox hunting between gears at a steady throttle.

From the same search, handled in the page rather than the physics:
- **Stuck keys:** [Roblox: car throttle stuck](https://devforum.roblox.com/t/car-throttle-getting-stuck-at-1/318515) (a menu opened while holding a key left the throttle on). We let go of every key when the page loses focus, the tab is hidden or fullscreen changes.
- **Inputs dropping when several keys are held:** [F1 22 keyboard](https://forums.ea.com/discussions/f1-games-franchise-discussion-en/pc-driving-with-keyboard-issue/8451668), [NFS Hot Pursuit handbrake](https://forums.ea.com/discussions/need-for-speed-franchise-discussion-en/nfs-hot-pursuit-remastered--handbrakes-dont-work-on-the-same-turns-every-time-/12390453), [NFS Unbound Shift key](https://forums.ea.com/discussions/need-for-speed-unbound-tech-issues-en/unresponsive-shift-key-during-races/9415111). Often the keyboard itself can't report some 3- or 4-key combinations ("ghosting"); a page can't fix that. Parked: key rebinding, so a player can move keys to a combination their keyboard handles.

## Full screen (Esc, Settings, Camera and screen)

Fullscreen, plus the **Keyboard Lock** API in Chrome and Edge, which lets the page catch keys the browser
normally keeps (like Ctrl+W). Other browsers can't block their own shortcuts. Esc always leaves fullscreen
(hold it in Chrome/Edge). Outside full screen, the game's own keys (Space, Shift, arrows, Tab) still have their
browser action blocked, so Space doesn't scroll the page.

## Track v1 and the ground (`track.js`)

The first map from `game-map/track/TRACK_PLAN.md`: one closed loop, anticlockwise, 4.45 km, 20 turns. City
(stone setts, 10 m wide, house walls close by) -> river crossing (gravel, 12 m, a ford 14 m wide, low barriers
past a 6 m run-off) -> mountain (asphalt, 14 m, guardrails on a 1 m shoulder) climbing from 1,270 m to
1,360 m -> back down to the city. `track.js` builds it from the same layout as `track_design.py`.

What the ground does to the car (all of it goes into `physics.js` as `env`; with no env the car is on flat
asphalt exactly as before, so cases 1 to 45 didn't change):

- **Grip per surface.** Asphalt 1.00, stone 0.93, gravel 0.78 of the tyre's grip. Gravel also builds grip more
  slowly (its peak slip angle is 35% larger) and loses less when it slides, which is how loose surfaces feel:
  less grip, but softer and easier to catch. Stone has a faint grip ripple (plus or minus 2.5%) for the setts,
  and a little buzz in the body on screen; nothing that jolts. Gravel adds a little rolling drag. Surfaces blend
  over about 15 m, so grip never changes in one step (T3 turns from asphalt to gravel mid-corner).
- **The verge** between the road edge and the wall is loose (62% grip, more drag): leaving the road costs time.
- **Hills.** Gravity along the slope pushes the car (uphill slows, downhill speeds up). Weight transfer comes
  from the tyre forces only, as in a real car. The brakes and the handbrake hold the car on the steepest slope.
- **Crests and dips.** The tyres are pressed down by (1 + v^2 x road curvature / g): over a crest the car gets
  lighter and grips less, in a dip it's pressed down. Kept gentle: at the robot's flat-out pace the load stays
  between about 80% and 110%. The car never leaves the ground (no jumps in this game yet).
- **Banking.** Turns lean in, more for tighter turns: up to 7 deg on the mountain, 3 on gravel, 2 in the city.
  Gravity across the slope helps the car into the turn.
- **Walls.** The car's corner nearest the wall may not pass it. Hitting it stops the speed into the wall with a
  little bounce (15%), scrubs some speed along it, and calms the spin.
- **Finding the car on the track** (`locate`): nearest centreline point, then the exact spot between two points
  with the road's direction blended, so the distance along the road never jumps on the inside of a hairpin.

`node test/lap.mjs` has a robot driver lap track v1 with all of this:

| Pace | Lap |
|---|---|
| Easy (gentle corners, up to 110 km/h) | 3:35 |
| Normal (up to 150 km/h) | 3:12 |
| Fast (near the limit; for information only) | 3:02 |

The plan expected about 3:05 for a good human lap.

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
