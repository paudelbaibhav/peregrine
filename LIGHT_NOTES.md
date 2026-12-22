# Layer 2: base light (sun, sky, haze)

## Dec 22: a real sky and clean air (sky.js), in place of the Preetham sky and the grey haze
- Sky: Hillaire 2020 (EGSR), our own code: transmittance, multi-scatter and sky-view tables, made when the time of day
  changes, not every frame. The sky is drawn after the solid world, so hidden sky costs nothing.
- Haze: what gets through is exp(-air on the way), with clean air (8 km scale height) and dust (1.5 km) apart; what the
  air adds is the sky's own light in that direction. Checked against a full march through the same air
  (`tools/headless/bench_haze.mjs`): 3 to 95 km, what gets through within 0.03, the added light mostly within 15 %
  (up to 27 % close by and away from the sun, where it is faint).
- Visibility at the valley floor about 210 km (it was 39 km). `AIR.mie` in sky.js is the dust; `LOOK.haze.dust` scales it.
- Two strengths for the sky (LOOK.sky): `gain`, the sky you see, and `light`, what it gives the land. Clean air alone
  makes shade 8 times darker than sun, too dark for him before, so `light` keeps the old balance: sky light on flat
  ground 1.61/2.89/5.94 against 1.29/2.98/5.83 before (`bench_sky.mjs`). Near scenery measured in pictures (road and
  car within 60 m, market and summit): brightness within 4 % of before.
- What follows below is the first version (Dec 19); its sky and haze rows are history.

Dec 19, 2026. Code: `sun.js` (where the sun is), `light.js` (sky, sunlight, shadows, haze, grade; every number in
`LOOK` at the top), `views.js` (fixed snapshot spots). Physics untouched: the 72-case bundle still passes.

## What I chose, and why

| Part | Choice | Why |
|---|---|---|
| Sun | Real position for Bhaktapur (27.67 N, 85.43 E), **Nov 20, 2:15 PM Nepal time**: 31° up, bearing 221° (south-west). NOAA formulas, checked against SunCalc (`test/sun.mjs`). | Open Blend Eye's rule: sun from a real place and time. Late November is the clearest air of the year in the valley (after the monsoon), the time the Himalayas show. A day-night cycle later only moves `hour`. |
| Sun colour | Worked out from the same air the sky uses, so a lower sun is warmer by itself. At 2:15 PM it's a slightly warm white. | Sun and sky never disagree. |
| Sky | three.js `Sky` (Preetham daylight model) with a few clouds. | The standard analytic sky in games and three.js, cheap on a laptop. Upgrade later: a precomputed-scattering sky (Bruneton / Hillaire, as in Unreal and Frostbite) or Forza-style photographed HDR skies, when weather and day-night come. |
| Sky light | An environment map made from that same sky, so shade is lit blue by it and the car reflects it. | Real-world light: one dominant sun plus sky (Open Blend Eye rule 3). |
| Haze | Aerial perspective in every material: air thickest in the valley, thinning with height; distant things fade to the colour of the sky just behind them, plus a glow towards the sun. About 30 km visibility. | Open Blend Eye rule 5 (haze in every outdoor view). The colour comes from the sky itself, so far hills melt into the horizon with no seam. The Himalayas' tops stand above the valley haze, as from Nagarkot. A cheap version of Unreal's aerial-perspective method. |
| Shadows | three.js `SunLight`: two shadow cascades (sharp near the car, coarser further), out to 380 m. Hills, walls, rails and the car cast; road and verges only catch. | How large game worlds do sun shadows (cascaded shadow maps). Two cascades keep the cost low for a laptop. |
| Grade | AgX tone mapping, exposure 0.5. | Open Blend Eye rule 6: film-style view transform, never Standard. AgX keeps hues; ACES shifts them. |

## How the time was picked (a sweep, as Open Blend Eye's lighting skill says)
1:00, 2:15, 3:15 and 4:00 PM, scored by the light eye on the ridge climb: 97, **100**, 96, 87.
1:00 is flat (short shadows). 3:15 and 4:00 give long shadows but the mountain road falls into deep shade and the road
gets hard to read at speed. 2:15 has shape and a clear road.

## The balance the eyes caught
- First try: sky light far too strong next to the sun (sun only 1.6x the shade), everything washed blue-white.
  Cut the sky light to 0.4: sun now about 4x the shade, like a clear day. Light eye on The Drop: 63 -> 97.
- Dec 20: measured on the flat road (sky-only light against sun), 0.4 gave about 6:1, not 4:1; dark steep ground in
  shade went black-blue. Sky light now 0.6, and the ground below the horizon (the bounce light) is no longer scaled
  down with the sky.
- Stripes across the road in low sun: the ground faces were wound facing down, so the shadow test nudged the road
  into its own shadow. Turned them up (`main.js`). Gone.

## Checking it
- `node tools/shoot.mjs shots` takes real snapshots: a headless Chromium draws the game with WebGL on the CPU
  (SwiftShader). Same three.js and shaders as a laptop. `PASSES=depth,nosun` adds the passes the light eye needs.
- `python3 tools/light_eye.py shots` scores them: haze with distance, sun-to-shade ratio, cool shade, exposure.
  These are Open Blend Eye's two missing checks (its study gap 5), built for game snapshots.
- `node test/sun.mjs` checks the sun's position (CI runs it).
- Kaggle GPU snapshots: `kaggle/job.json` + `.github/workflows/kaggle-shots.yml` (on hold, his call).

## Known, for later layers
- The grey ground is very light (no surfaces yet), so hills read pale; surfaces (layer 3) fix that.
- Terrain noise makes a regular ripple on the hills, seen from the overview. That's ground shape (layer 1).
- Shadow edges show a fine dither in stills (three.js' 5-tap soft filter); in motion it blends.
- Cost on a laptop: the terrain is drawn three times a frame (view + two cascades), about 1.5 million triangles.
  Splitting the ground into chunks (layer 7) lets the cascades skip most of it.
