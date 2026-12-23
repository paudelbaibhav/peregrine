# The driver

A person in the Sabre's seat: race suit, gloves, boots, helmet and belts. `?driver=off` leaves the seat empty.

| File | What it holds |
|---|---|
| `driver.glb` | One skeleton (58 bones) and three meshes, no pictures. `Driver_Body` 32,700 triangles, `Driver_Helmet` 16,400, `Driver_Far` 9,400 (all of it, for the chase camera and the mirrors) |
| `albedo.webp`, `normal.webp` | One picture set for everything: colour + shine; relief x, y + metal + shade. Packed like the houses' (`texarray.js`): 12 MB on the card, 3 MB on Low |
| `driver.json` | Where the wheel, knob, handbrake and pedals are, and the shape of the hand on the knob and on the handbrake |
| `../driver.js` | What hands, feet, back and head do. Plain maths on the bones, tested in Node (`test/driver.mjs`) |
| `../driverseat.js` | Puts the person in the car: material, which mesh is drawn, the tie to the cabin |

## How it moves
Nothing is a recording. Each frame `carview.js` calls `move()` between the cabin's numbers and its drawing.
- **Wheel.** Both hands turn with the rim you see. A hand goes 48 degrees over the top or 40 down, then takes a new hold while the other one keeps its own. One hand is always on the wheel; turned faster than hands can follow, the rim slides through the glove that stays. The flat bottom is followed too.
- **Wrist and elbow on the wheel** (`grip()`). Going up, the rim rolls in the palm, so the wrist drops towards the driver and the elbow swings out and up; going down, the hand lies a little across the rim. So the wrist stays within about 40 degrees of the forearm and the arm is never pulled straight. At quarter to three the pose is the model's own.
- **Wheel held still away from the middle**, full lock too: after half a second a hand that ended more than 30 degrees from quarter to three (15 with the wheel turned past 90) goes back there, one at a time. On the way back to straight ahead a new hold is taken where it will be right when the wheel is straight.
- **Sleeve.** The upper arm's turn about itself is spread from the shoulder to the elbow (`SHOULDER`), so the cloth doesn't wring at the seam.
- **Gears.** Every change: clutch foot down, right hand to the knob, through the gate, a moment's rest, back. 0.8 s in all, 0.16 s for the lever. **The lever moves because the hand moves it** (`hands.lever`), so they never come apart. Quick changes end in the right gear.
- **Handbrake.** The right hand pulls it, the left one steers. A gear change waits until it is down.
- **Feet.** Right foot between throttle and brake; a pedal goes down when the foot has arrived.
- **Body.** Leans with the forces, is thrown into the belts by a knock, breathes, looks into the bend, to the mirror in reverse, and to a side now and then.

## What is drawn when
- Eye in the driver's head (`inside`, given to `carView.update`): body without helmet. Nearer than 4.5 m from outside: everything. Else, and in the mirrors: the light version. **The one place that decides is `view()` and its call in `move()`.** Any new camera outside the head shows the helmet by itself.
- Close by, `Driver_Shade` throws the shadow. It is the light version, never drawn itself.

## Another car
0. `driver: './driver/'` in the car's `LOOK` (`cars/`) names this folder; without it the seat stays empty.
1. Give the car its own `cabin.json` (as `tools/car_sabre2/cabin.json`) and `PARTS` in `carlive.js`.
2. Build the driver with those sizes. The build scripts and the finished cloth are in the project's shared files, `research/driver/build/` (they need Blender's Python and MakeHuman's add-on, so they are not part of the game). 1.5 minutes; 10 more if the seat moves by more than a few centimetres and the cloth has to fall again.
3. `node test/driver.mjs` says so when a driver doesn't fit its cabin.

## Where it comes from
Body and suit cut: MakeHuman's own base mesh, CC0. Cloth folds: simulated in Blender on that body. Helmet, belts, gloves' leather, all pictures and all movement: made for this game. No maker's name, no credit needed.

## If the arms ever look wrong
`node test/driver.mjs` measures, on the real mesh, at slow, quick and held steering, also while the right hand is away at the lever or the handbrake, and at 30, 60 and 144 frames a second: the wrist's bend, how straight the arm is, how far the shoulder blade is pulled, how much the cloth is stretched, and that nothing jumps.
Until December 23 the hand was fixed square to the rim for 70 degrees over the top: a hand was on the wheel in every test, but the wrist was folded up to 79 degrees, the arm was longer than it is and the sleeve at the shoulder drawn out to five times its length. A test that only asks whether the hand reaches the rim doesn't see that.
