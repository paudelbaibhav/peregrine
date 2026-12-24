# A new car: the template

From an idea to a car the player can choose. How to make it good is in [UPGRADE_MAP.md](UPGRADE_MAP.md) (the path, the bar, the row "Car"); how the Sabre's body
was built, step by step, is in [tools/car_sabre2/README.md](../tools/car_sabre2/README.md). This page is the order of work and what the game wants from it.

**A car is one file in `cars/`, one model, and one line in `cars/index.js`.** `car.js` picks it (`?car=<id>`), checks it, and gives its numbers to everything else.
It must have its own name: no real maker's name, badge or logo anywhere a player can see.

## 1. How it drives (first, before any model)
1. Copy `cars/sabre_wrs.js`. Every number needs its source beside it, as there: the maker's sheet, a road test, or `[estimate]`.
2. `node test/all.mjs cars/<file>.js`: every physics case, for this car. Put what was measured in `published`; the tests hold it to that.
3. `docs/` has none of the sources: write them in the file's head.

The physics knows cars that drive the rear wheels or all four, with any number of gears. **Front-wheel drive is not in it yet** (`physics.js`, step 6b), and `car.js` says so.

## 2. How it looks
**A racing car is built by `tools/cars/` from one page of numbers:** `designs/<car>.py` (body, lamps, openings, wheels, paint, cabin). In `tools/cars`: `python3 sketch.py <car>` shows the shape in half a minute,
`python3 coach.py <car> ../../<file>.glb` builds the model, `python3 finish.py <car>` writes the rest of this section and section 5 by itself (LOOK, views, crash list, inner parts, ghost, garage card).
Copy the page of the car that is nearest in kind (engine in front, behind, a hatchback) and change it; what each number means stands in `coach.py`, what may be left out in `designs/base.py`. The Talwar came first and has files of its own.

1. Study it from photos (for measuring only, never files in the repo), then follow the README's steps: shape, cuts, creases, looks.
2. Keep the names of the parts and the materials. They are the game's own names for things, and everything works by them: wheels, wheel, lever, pedals, needles,
   lamps, mirrors, screens, windscreen. The list is in the README under "The parts that move".
3. Fill in `LOOK` at the end of the car's file: the model's path, where a wheel's middle is, the size of the patch under it, the windscreen's shape.
   All in the model's own metres: x forward, y up, z to the right, 0 halfway between the axles, on the ground.
4. Its ghost: `node tools/ghost/make_ghost.mjs <model>.glb cars/<name>_ghost.bin 4400 300`, and the path in `LOOK.ghost`. The names of the outer parts are in that file (`BODY`). Without it only the gap in seconds shows.
5. `bodyHalf` is the box that hits walls and trees: half the body's length and width.

## 3. How it sounds
`sound` in the car's file: cylinders in firing order with their pipe lengths, exhaust, turbo. [SOUND_NOTES.md](../SOUND_NOTES.md) says what each does.
Listen without the game: `node tools/sound/render_drive.mjs`.

## 4. From the driver's seat
Its own seat, wheel, lever gate and dials. What is measured from the car and where it stands: the lever, pedals, dials, mirrors and lamps in
`cabin`, `mirrors` and `lamps` in the car's `LOOK` (general values: `PARTS`, `MIRRORS`, `LAMPS` in `carlive.js`). A lower car moves driver, wheel, pedals and seat as one block with
`seat: { tilt, at }`; `cabin.paddles: true` leaves the hands on the wheel at a change.

**The camera views** (V) come from the car's size and its windscreen (`LOOK.screen`) by themselves, and `node test/carviews.mjs` looks at your model through each of them:
run it after every change to the body, and look at the six yourself. Only the driver's eye has to be measured; set it, and any view you want different, in a `views`
block in the car's file: `views: { cockpit: { eye: [forward, up, right] } }`. All the numbers: [CAMERA_NOTES.md](../CAMERA_NOTES.md), "A new car".

The person in the seat is one for every car: `driver: './driver/'` in `LOOK`, placed by `seat`. Leave the line out and the seat is empty.

## 5. What a crash does to it
Its own list of parts, `cars/<car>_damage.js`, and what is behind its skin, from `tools/car_inner/build.py`: [DAMAGE_NOTES.md](../DAMAGE_NOTES.md), "A new car". Without a list it stays whole.

## 6. In Race
Nothing to make: how it drives in Race is worked out from the car's file. `CAR=cars/<car>.js node test/race.mjs` checks them. If it doesn't fit, the rules change for every car, never the file. [RACE_NOTES.md](../RACE_NOTES.md)

## 7. Finished
- [The checklist](CAR_CHECKLIST.md): `node test/cars.mjs`, then its lists for eyes, ears and hand.
- The bar, every line, and the budgets: about 335,000 triangles, 95 pieces from outside, 10 MB of pictures.
- Both suites: `node test/all.mjs cars/<file>.js` and `node test/template.mjs`.
- Crash it, roll it, drown it, reset it, drive it in every camera, at every quality.
- At least the stock setup, and one more that makes it another car to drive ([NEW_SETUP.md](NEW_SETUP.md)).
- Its line in `cars/index.js` without `hidden`. Its outline for the garage's card: `python3 -I tools/ui/side_shape.py <its model>` prints it, as `side` in that line.
- Its class and price in `CARS_AT` in `shop.js` (`test/shop.mjs` fails without it).
- Its paint: everything in the body colour is one material, `<name>_Paint`, and nothing else has that name: that is what the player paints (`paint.js`). Its first colour goes in `FIRST` there; `node test/paint.mjs` says which, and that no stripe, trim or lamp takes the paint.
