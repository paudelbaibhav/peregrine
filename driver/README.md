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
- **Wheel.** Both hands turn with the rim you see. A hand goes 70 degrees over the top or 42 down, then takes a new hold while the other one keeps its own. One hand is always on the wheel. The flat bottom is followed too.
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
