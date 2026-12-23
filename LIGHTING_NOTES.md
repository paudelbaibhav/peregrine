# Polish, part 1: lighting

Dec 20, 2026. Builds on layer 2 (`LIGHT_NOTES.md`: real sun, Preetham sky, sky light, haze, AgX). Code:
`worldmap.js` (the world seen from above, pure logic), `worldlight.js` (shadows, bounce light, sky blocking,
reflections: shader chunks every material shares), `ssao.js` (ambient occlusion), `reflect.js` (car and river
reflections). Research and the plan he approved: `game-map/lighting/PLAN.md` in the project files.
`?light=base` turns all of this off (layer 2 alone) to compare.

## The full list, and where each part stands
| Part | Done how | Why this way |
|---|---|---|
| Sun + sky | Kept (layer 2). | Already right. |
| Shadows near | Contact-hardening soft shadows (PCSS) on the two sun cascades: a blocker search finds how far the shading object stands above the point, and the soft edge grows with that distance, from the sun's width through valley air (1 degree: disc 0.53 + aureole). The renderer now uses `BasicShadowMap` so shaders can read plain depths. | Real sun shadows are sharp where an object touches the ground and softer where they fall far from it; one fixed blur everywhere looked like 2016. |
| Shadows far | Past the shadow maps (380 m) the land still falls into hill and house shadow: a sun-visibility map worked out on the graphics card from the world height map, 4 m cells, whenever the time of day changes. | A valley half in shade to the horizon is what makes distant land read as land. Re-made in milliseconds, so a day-night cycle later needs nothing new. |
| Bounce light + sky blocking | "World AO", the height-map method of Far Cry 4 / Assassin's Creed Unity: one height map of land + houses + temples (2 m), tree crowns (2 m) and a colour map (4 m, average colour of each surface measured from our own textures). Each point within 220-320 m walks 6 compass directions over it: the sky light is cut by what stands in the way (exact cos-weighted slice integral, `sliceIntegral` in worldmap.js and its GLSL twin), and what stands in the way throws its own light back: sunlit walls (lit if they face the sun), sunlit or shaded ground, roofs, leaves. Hills past 30 m and tree crowns come from per-cell maps. Further away, and for leaves and grass, the per-cell maps alone. | Light probes baked offline would need hours of software rendering on the cloud machine; screen-space GI is WebGPU-only in three.js and too slow for open land; Blender lightmaps can't be used on 1000+ instanced houses. The height map is live, cheap (about 60 texture reads a point), and right where it matters: a street between houses, a valley, under trees. |
| Ambient occlusion | Screen-space, half size: depth pre-pass of the solid world, McGuire's Alchemy estimator (12 samples, 1.1 m), depth-aware blur. Applied inside the materials to sky light and reflections only. | Small-scale contact (car on the road, wall feet, eaves) that the 2 m height map can't see. A pass over the finished picture would darken sunlight too, which real AO never does. |
| Reflections | Car: live cube map round the car, one side redrawn a frame, prefiltered for roughness; it also lights the car. River: a cube map captured at the crossing. Everything else: height-map reflections (a reflection pointing into a house or hillside sees that, not open sky). The sky in captured reflections is dimmed to the sky light's strength. | Planar mirrors render the whole city again; screen-space reflections mainly matter for wet roads (rain, later). |
| Tone mapping, exposure | AgX, exposure 0.5, linear light, sRGB out (kept). New: eye adaptation from the world maps: how walled-in the camera stands (sky open near and far at its spot) opens the exposure by up to 0.8 stops over about a second, deep in a street in shade; none in the open. | Measured, not guessed: the light eye put the main street at 11:1 sun to shade and a mean of 0.19 (dark) with one fixed exposure, while open land scored 92-100. Eyes and cameras adapt walking into a street; reading the world maps costs nothing (no read-back of each frame). |
| Haze | Kept (layer 2). | |

Not lighting (camera effects, a later polish item): bloom, sun glare, lens flare, colour grading, motion blur, depth of
field, grain, anti-aliasing choice, god rays. Lighting would only come back for night (lamps, headlights), rain (wet
roads) and a moving time of day (everything here already follows `light.setTime`).

## Light bounced more than once
One bounce left a street's shade too dark (11:1). Two additions, both standard: the ground map gets the light thrown
down by the walls around it (second bounce: average wall colour 0.15, half the walls facing the sun, two thirds of a
sunlit wall above the street's shade), and the per-point bounce is raised by a geometric series on the walled-in part
(average colour 0.2), as GTAO's multi-bounce does for AO.

## Numbers
- `worldlight.js` `WL`: sun width 1 degree, blocker reach 25 m, least softening 1.2 texels, full bounce within 220-320 m.
- `ssao.js` `AO`: radius 1.1 m, intensity 0.9, bias 0.02 per metre, power 1.25, fades out 50-100 m.
- `reflect.js` `REFLECT`: car cube 128 px, river cube 256 px. `carworld.js` `CARWORLD`: what the car cube is painted from
  (a photo to the left, the right and down for each 32 m of road, and a far cube every 30 m).
- `worldmap.js` `MAP` and `ALBEDO`: cells, eaves, roof height, average colours (from the textures, linear).

## Checking it
- `node test/worldmap.mjs`: the sky integral (open sky = pi, a wall half), a street canyon, the height and colour maps.
- `?ldebug=1` AO only, `2` the light from around (sky + bounce, x0.25), `3` the bounce-source map (x8), `4` the sun /
  sky maps (r sun, g far sky, b near sky).
- `?light=base`: the light layer alone, for side-by-side pictures.
- `node test/carworld.mjs`: the street's photos arrive one at a time and in time; `reflections.truth(camera, target)` draws the
  real surroundings, to compare with what the car mirrors.

## Known, for the optimization step (his call, Dec 20: fps work comes later)
- He saw about 60 fps in places, 80-90 on the mountain, 70 driving fast, up to 190 elsewhere.
- A back-and-forth feel while driving. Likely the physics' fixed 240 steps a second drawn without interpolation at a
  frame rate that now varies more (3 or 4 steps a frame), or the car's reflection catching up one side a frame
  (gone since Dec 23: it is new in every frame).

## Cost (estimate; the cloud machine has no graphics card to time it)
Per pixel near the camera: about 60 texture reads for bounce + reflections, 28 for soft shadows, 4 for AO. Per frame:
a depth pre-pass of the solid world, AO and blur at half size, one side of the car's cube map. Expected +3 to 6 ms on a
laptop graphics card: about 150 fps to 90-110. The fps counter (top right) shows it.
