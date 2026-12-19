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

## Files

| File | What it is |
|---|---|
| `physics.js` | The car's physics. No graphics, so it also runs in Node. Read with `PHYSICS_NOTES.md`. |
| `cars/mx5_nd2.js` | The real car's numbers (Mazda MX-5 ND2), each with its source. Swap this to drive another car. |
| `main.js` | Graphics, keys, camera, speed readout. |
| `road.js` | The 8 km loop road, as plain points (shared by the page and the tests). |
| `index.html` | The page. |
| `car_v3.glb` | The blue car from open-blend-eye (`car_v3`), exported from Blender. |
| `test/edge.mjs`, `test/lap.mjs` | 26 rough-driving cases; a robot driver timing a lap of the road. |
| `test/check.mjs` | `node test/check.mjs`: drives the car without a browser and checks it against the real car. |
| `tools/` | The Blender scripts that made `car_v3.glb` from the open-blend-eye repo. |
