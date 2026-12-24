# The checklist every car passes before a player sees it

Everything that once went wrong on the Sabre, turned into a line. What a machine can check is in `node test/cars.mjs` (part of `node test/all.mjs`): it measures the model that is
really drawn against the car's own file. The rest needs eyes and ears, and is below. A new mistake becomes a new line here, and a check there if it can be one.

## 1. By itself: `node test/cars.mjs [id]`

| The check | The mistake behind it |
|---|---|
| Every part that moves, lights up or is written on is there | A renamed node fails silently: a needle stands still, a lamp stays dark |
| No maker, model or badge that exists | Names are read in the title, the badge, every node, finish and picture |
| Within its budget: 335,000 triangles, 10 MB of pictures | The first cut of the Sabre had 526,000 outside alone |
| Its body fills the box that hits walls; its height, axles and wheels are the physics' | The nose once stood 11 cm out of the box, and the bumper view looked through the grille |
| All four tyres touch the ground, none stands out of the body | |
| Hands and feet on the wheel, pedals and lever; the seat view at the driver's eyes | The hands once held air beside the wheel. In a lower car the whole block moves as one: `LOOK.seat` |
| Nothing of the cabin comes out through the body; room over the helmet | Lining came through the paint like torn metal |
| Its lamps light the world from where they are | The numbers were the last car's |
| Its dials reach its red line and top speed; needles turn about their own dial, square to it | |
| Between the driver and each door there is air | The Talwar's first doors grew a loose shelf half a door wide along the sill, and its torn end showed at the dash |
| No daylight below the windows: a look from the driver's eyes, every five degrees round, always ends on the cabin | The skins are drawn from one side only. A floor that narrowed under the nose left a hole by the feet, in the Talwar as well |
| A wing is closed, seen from both sides | Half of its blades were invisible from the right |
| No crack of daylight: in a picture all round the driver, in quarter degrees, no hole lies in the middle of the cabin | Beside the dash and behind the shoulder the road showed through in nearly every new car, too narrow for the look every five degrees. (The Sabre still has two at the dash corners: known) |
| No gap above the eye: up to 50 degrees up, every look ends on the lining, a pillar or the glass | The look for cracks stopped at 2 degrees up. Above it the Glaive had two holes at the top of its windscreen, and the Bodkin's roof scoop hung through the lining |
| No dark sliver of the cabin in the paint: every point of its linings and dark sheets has paint or glass over it | A sheet drawn between two far points cut across the hollow of a door's shoulder and came out a few millimetres: a black splinter in the paint |
| Three quarters of each dial can be read past the steering wheel | In the lowest cars the wheel's flat top hid half of them |
| The drops and the wipers lie on this car's glass, through the whole sweep | Blades floated over the glass, or cut into it. The Talwar's first ones left it at the corner |
| Three mirrors that face back | |
| A crash knows every painted piece, and something is behind the skin | A door that isn't in the list never opens |
| A garage card, a ghost, a sound of its own | |
| Only the chosen car is loaded | Twenty cars are 200 MB: one is 10 |
| A whole number in the car's file still makes a sound shader | A dome box that ended in `1.0` was written as `1`, and the whole world stopped drawing |

Also for each car: `node test/all.mjs cars/<file>.js` (drives as published, awkward cases, six views from every side, sound), `node test/controls.mjs` (the garage with it),
`python3 tools/car_sabre2/check.py <model> <car>_body` while building.

## 2. In the real game, by eye

Every one of these once looked right in a viewer and wrong in the game.

- **From outside,** all round, close and from the chase view, in sun and in shade: one skin without steps, reflections that run through (`shiny` in sdfkit.py keeps the points they need: a fold in the shine is a missing point, not a wrong shape), no jagged edge at a narrow strip (add it to `FINE`),
  gaps all of one width, no tyre standing out from ahead, nothing hanging under the tail, no bright slot between a tyre and the arch behind it, paint that is still its colour in the sun.
- **From the seat,** ahead, down, to both sides: no light between the dash and the glass, no flap along the car's middle line, the pillar's cover ends under the roof and not in the window, black bands seen from inside too, dials whole inside the wheel's
  upper half, the inside mirror in the picture, no bright tube or strip that pulls the eye off the road.
- **Two skins never lie within a centimetre of each other:** they show through one another. The lining once hid the leather of every door. Borders between two materials are cut lines (`cut`), never a choice triangle by triangle.
- **Hands at full lock** and in a change; the foot on the right pedal.
- **A crash** head on, at a corner, from the side and on the roof: the bonnet folds, the doors hang, the glass cracks, nothing floats, the driver stays whole.
- **At night:** head, tail, brake, turn, reverse; the cabin's lamp.
- **Lite:** the same car, only simpler light.

## 3. By ear

- Idle, pull away, full throttle to the limiter, lift off: it must be another engine than the car before it, not the same one faster.
- From the seat and from outside. No hiss, no click at a change.

## 4. In the hand

- Two cars of one kind must not drive alike. Drive them after one another, on the same bend.
- Simulation with keys and with a controller, then Race. Nothing in the car's file is changed for either.
