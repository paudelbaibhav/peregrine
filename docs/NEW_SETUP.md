# A new setup ("tune") for a car: the template

The same car, set up another way, as a workshop would: springs, gears, brakes, where the push goes. **A setup is one small file in `cars/setups/`**
and one line in `cars/index.js`. It takes an hour, and most of that is driving.

## 1. What is it for?
Say it in one line the player understands ("Short gears and a firm ride for the switchbacks"). One idea per setup. If you can't feel the difference in the first
two corners, it isn't a setup yet.

## 2. The file
```js
export default {
  title: 'Mountain', line: 'Short gears and a firm ride for the switchbacks',
  times: { finalDrive: 1.1, 'ride.springF': 1.2 },     // times the car's own number
  set: { brakeFront: 0.64 },                           // a number of its own
};
```
`setup.js` lists everything that can be changed and how far. Past those limits it would be another car. What each does:

| Number | More of it |
|---|---|
| `power` | the whole torque curve. Keep it for a real upgrade, not to fix a slow gear |
| `finalDrive`, `gear1` to `gear6` | shorter gears: quicker out of corners, less top speed |
| `ride.springF`, `ride.springR` | stiffer: sharper, but it skips on gravel and stone. Stiffer at the back turns in more and slides sooner |
| `ride.damperF`, `ride.damperR` | settles sooner after a bump. Move them with the springs (about the square root of the spring's change, or a little more) |
| `cgHeight` | a lower car rolls less and holds more. A lowered car also gets stiffer springs |
| `brakeFront` | more to the front is safe and pushes wide; less turns in on the brakes and can spin |
| `frontDriveShare`, `viscousTransfer`, `axleDiffs` | only with four driven wheels. More to the back slides under power; `locked` keeps both wheels of an axle pushing |
| `gripStatic`, `gripSliding`, `peakSlipDeg` | the tyre. More grip with a smaller angle is a track tyre: fast, and gone all at once |
| `maxSteerDeg` | more lock to hold a slide |
| `stability: false` | the car starts with stability control off |

## 3. Drive it and measure it
- `http://localhost:8000/?setup=<id>`, against the stock car on the same corners.
- `node test/template.mjs`: it must stay inside the limits and still drive. It prints 0 to 100 and top speed beside stock.
- A timed lap each way (Esc, Timed lap). Best laps are kept apart for each setup.
- Then the awkward things: a full stop from top speed, a kerb in mid corner, gravel, lifting off in a fast bend, the ford.

## 4. Finished
Add the line to `cars/index.js` with `hidden: true`, and take that off when it is right. The setup's `title` and `line` are what the player reads.
No published figures belong to a setup: what was measured was the car as it left the factory.
