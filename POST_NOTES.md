# Polish, part 2: post-processing and camera feel

Dec 20, 2026. Research and the plan he passed: `game-map/post/PLAN.md` in the project files. Code: `post.js` (the
picture chain), `camfeel.js` (how the chase camera moves), `drawpose.js` (the car drawn between physics steps, the
stutter fix that came first). `?post=off` draws the old way (canvas MSAA, AgX in the materials) to compare.

## The chain (post.js), in order
| Step | Done how | Why |
|---|---|---|
| Picture | Half-float, 4x MSAA, depth kept. Tone mapping moved from every material to one final pass | Bloom, glare and blur need real light values, not finished screen colours |
| Anti-aliasing | MSAA 4x on that picture; alpha-to-coverage on every cut-out material (leaves, grass, signs) | Same sharpness as before; cut-out edges no longer shimmer. FH5 uses MSAA too; TAA would need velocities for every instanced house and tree and ghosts at speed |
| Bloom | Jimenez (Call of Duty: AW): 6 halvings, 13-tap down (Karis average on the first), tent up, 4.5 % mixed in, input capped at 16 after exposure | Only things far brighter than white glow; no grey haze |
| Sun glare | 24 depth taps on the sun's disc = how much is uncovered; a tight halo, a faint wide glow, 3 faint ghosts on the line through the centre | Real lens behaviour; gone when a house or hill covers the sun. Toned down after the first check (view 19_into_the_sun): the big bright patch round the sun is the sky's own haze (light layer), so the glare adds only a little |
| Motion blur | Each pixel's world point (from depth) re-projected with last frame's camera; 14 samples; shutter fixed in time so the look is the same at 70 or 190 fps: short = 1/120 s (the start since his pick on Dec 22), long = 1/50 s (the film look); streak at most 6 % of the screen; the car masked (drawn alone at half size with its distance), so it stays sharp and isn't smeared into the road | A real shutter; the car stays sharp as in chase footage. B cycles short / off / long (as Forza Horizon 6's Short / Long setting) |
| Wheel spin blur | Each wheel's pixels (tagged 1-4 in the car mask, found by the node names Wheel_FL_Spin etc., so any car model works) turned about that wheel's own axle through the angle it really turns while the shutter is open: spin rate from the physics (rolling, wheelspin or locked) x shutter, at most 143 deg; 16 samples; a turned point hidden behind the arch is skipped. wheelblur.js holds the numbers, test/wheelblur.mjs checks them | Plain motion blur smears a spinning wheel along straight lines, which looks wrong; racing games swap in pre-blurred wheels or draw the wheel several times across the shutter. This is the second way, done in one pass, so a locked wheel in a slide stays sharp and wheelspin blurs more. `?wheelspin=80` forces a spin rate to check it in a snapshot |
| Tone map | Exposure (with the eye adaptation from worldlight.js) + AgX, three's own code | Unchanged look |
| Colour grade | A 32^3 table made at start from a few numbers (contrast, saturation, warm highlights, cool shade, lift, gain); 4 looks, G cycles, `?grade=0..3`; soft film is the default (his pick after a lap with each) | No image files to keep; the look is a few numbers to tune |
| Vignette, grain | 9 % darker corners; grain 1.2 %, more in the dark | Lens fall-off; grain mainly stops banding in the sky |

## Camera feel (camfeel.js), all from real values
- FOV 60 deg at rest to 67 deg toward 210 km/h, eased over about a second (a game convention, not physics: no zoom kicks).
- The arm: a 2.2 Hz damped spring toward an offset from the car's accelerations (0.06 m per m/s^2 back when
  accelerating, forward when braking; 0.05 m per m/s^2 to the outside in corners), at most 0.6 m.
- Shake: the tyres' up-and-down (ride.js) high-passed at 3 Hz (gravel and slabs buzz, asphalt calm, max 2 cm);
  engine above 85 % of the redline (1.5 mm); wind from 150 km/h (up to 1.2 cm, a little roll); a wall hit: one 9 Hz
  jolt sized by the hit, gone within a second. `?shake=0` turns it all off.

## Keys and switches
B motion blur short / off / long, G colour look; `?post=off`, `?blur=long|short|off`, `?grade=N`, `?shake=N`.

## Checking it
- `?view=19_into_the_sun`: the stretch heading most toward the sun, camera tilted up so the sun is in the picture.
`node test/camfeel.mjs` (8 cases), `node test/drawpose.mjs` (4), `node test/wheelblur.mjs` (4), all in `node test/all.mjs`.
`node tools/stutter_probe.mjs`: the car-to-camera wobble with and without the stutter fix.

## Cost (estimate; no graphics card on the cloud machine)
Bloom 0.3-0.6 ms, final pass 0.3-0.8 ms (10 blur samples), car mask ~0.1 ms, glare <0.1 ms. The canvas's own MSAA is
off now, so the MSAA cost only moved.

## Dec 21: shimmer

- **TAA (`post.js`):** 8-position Halton jitter, reprojection from the closest depth, the car reprojected with its own
  transform, variance clipping in YCoCg, Catmull-Rom history, feedback 0.9 (0.75 moving), a clamped sharpen after.
  `?taa=off` or the menu (Settings, Picture, Smoothing) turns it off.
- **Specular AA (`specaa.js`):** normal variance from screen derivatives added to roughness (Tokuyoshi-Kaplanyan).
- Anisotropic filtering 16x on every texture; the water's ripples and foam fade with the pixel's footprint.

## Dec 22: the smoothing reads its own pixel, and builds the full picture
- **Bug:** the camera is moved up to half a pixel each frame, and the history was read as if it had not been. So a still picture
  slid about by up to a pixel and was resampled every frame: soft, and moving by about 5 of 255. Now the shift is taken out
  (`q = vUv / cTexel - jit`), and a still pixel reads exactly itself. Checked by `test/smoothing.mjs` (off the true picture by 8.8 of
  255, was 20; moving 0.5, was 5).
- **Drawn small, shown full:** the adaptive resolution (quality.js) now moves only the size the scene is drawn at (`POST.res`). The
  smoothing, bloom and the final pass work at the screen's size, so the history survives a change of resolution.
