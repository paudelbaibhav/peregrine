# The camera's views (Dec 22 2026)

Susheel's ask: "different camera angle on V". Code: `cameras.js` (the places), `camfeel.js` (shake, the springy arm, the view
widening with speed), `camera.js` (keeping out of walls), `cockpit.js` (the driver's eye). Test: `node test/cameras.mjs`.

## What V goes through
| View | What it is | How it feels |
|---|---|---|
| chase | behind the car, C changes the lens | as it was, to the millimetre |
| first person | the driver's eye | as it was |
| bonnet | just ahead of the windscreen, 1.24 m up | the bonnet nods in front of you; the camera takes 65 % of the body's nod and turns a little into the corner |
| bumper | in the nose, 68 cm up, no car in the picture | the widest lens, the most shake, the most speed |
| far | 7.8 m back, 3 m up, a long lens | lazy arm, calm, aimed 3.5 m ahead of the car: the road and the land |
| beside the car | low by the rear wheel, past the flank | almost fixed to the car, wide: suspension, dust, the wall going by. Changes sides by itself where a wall leaves no room |

The first press of V still goes from chase to first person. The chosen view is remembered (`view` in `ui/settings.js`); `?cam=bumper`
starts with one (names: chase, cockpit, hood, bumper, far, side).

**Looking about, in every view.** Hold Z: left, X: right, both: behind. From a view behind the car, looking behind is taken from ahead of the
nose, over the car; from a view on or in it, from over the boot (so also for reversing). Drag the mouse: round the car, the wheel goes closer
or further; in the driver's seat it turns the head. It stays while the car stands, and goes home 1.2 s after you drive on.

## Where the choice comes from
Gran Turismo 7 has four (cockpit, bumper, hood, chase) and a held key to look back ([guide](https://www.gamepressure.com/gran-turismo-7/slecting-the-optimal-camera-mode/zaf866)).
F1 22 has near and far chase, cockpit, nose and wing, each with its own field of view, offsets, shake and near clip
([EA](https://www.ea.com/able/resources/f1-22/steam/camera)): that is why every view here is a list of numbers. EA WRC players complain that a
chase camera which turns too late hides the road in hairpins ([forum](https://forums.ea.com/discussions/wrc-general-discussion-en/wrc-chase-camera-rotation-improvements/8392439)):
`far` aims ahead and `side` turns with the car. The numbers themselves were set by eye, on pictures.

## A new car
It gets all six from its size (`viewsFor`: `bodyHalf`, `height`). To set one by hand, add a `views` block to its file in `cars/`, only with what differs:

    views: {
      cockpit: { eye: [-0.24, 1.17, -0.37], pitch: 4, fov: 10 },   // eye: forward, up, right of the model's middle, m
      hood: { eye: [0.72, 1.24, 0], pitch: 5 },                    // 20 cm over the bonnet, ahead of the glass
      bumper: { eye: [1.91, 0.68, 0], near: 0.28 },                // 30 cm inside the nose; near hides the nose itself
      far: { back: 7.8, up: 3.0 }, side: { lat: 1.7, back: 3.55 }, tail: { eye: [-2.05, 1.3, 0] },
    }

The driver's eye always needs setting: it depends on the seat. A view on the car must stay inside `bodyHalf`, the box that hits the walls:
then no wall can ever be in front of the lens (the test checks it).

## For the rest of the game
- `cams.inside`: true only when the eye is in the driver's head. The cabin's sound, the mirrors and the driver's hidden head go by it (looking behind from the seat is outside).
- `cams.next(1 or -1)`: step the view; returns the words for the screen. `cams.setStick(x, y)`: a controller's right stick, each frame (x right, y down).
- `moveCamera(dt, true)`: the game is paused; the mouse and the stick still turn round the car (`dt` real time). `cams.drag(dx, dy, close)` does it from code.
- `cams.snap(pose)` after putting the car somewhere else. The benchmark lap always uses the chase view, so its numbers compare.
