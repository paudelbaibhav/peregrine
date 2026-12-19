# Peregrine

A browser racing game, built one small step at a time.

**Step 1 (now):** one car with its controls and real-car physics, on an 8 km loop road over flat ground. Nothing else yet.

## Play it on your laptop

The page loads a 3D model file, which browsers only allow from a web server (not by double-clicking
`index.html`). Any small server works. From this folder:

    python -m http.server 8000

then open http://localhost:8000 in Chrome or Edge. No install or internet needed: Three.js is in `vendor/`.

## Keys

W throttle · S brake (hold at a stop for reverse in automatic) · A/D steer · Space handbrake ·
Q gear up · E gear down · M automatic/manual

## The physics bundle

`PHYSICS_CHECKLIST.md` lists every physics and control case we test. **Rule: every new physics feature or bug fix
adds its case there and a test in `test/`.** Run everything with `node test/all.mjs` (or `node test/all.mjs cars/other.js`
for another car). GitHub runs it on every push.

## Files

| File | What it is |
|---|---|
| `physics.js` | The car's physics. No graphics, so it also runs in Node. Read with `PHYSICS_NOTES.md`. |
| `cars/mx5_nd2.js` | The real car's numbers (Mazda MX-5 ND2), each with its source. Swap this to drive another car. |
| `main.js` | Graphics, keys, camera, speed readout. |
| `road.js` | The 8 km loop road, as plain points (shared by the page and the tests). |
| `index.html` | The page. |
| `car_v3.glb` | The blue car from open-blend-eye (`car_v3`), exported from Blender. |
| `test/all.mjs` | Runs every test below against one car file. |
| `test/edge.mjs`, `test/physics_edge.mjs`, `test/lap.mjs` | Rough driving and controls; physics moves and simulation health; a robot driver lapping the road. |
| `test/check.mjs` | `node test/check.mjs`: drives the car without a browser and checks it against the real car. |
| `tools/` | The Blender scripts that made `car_v3.glb` from the open-blend-eye repo. |
