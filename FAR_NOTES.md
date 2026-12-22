# The far scenery: sky, clouds, Himalaya (Dec 22, 2026)

His ask (Dec 21): an original sky, original clouds that move and are not glitchy and never come in front of trees, and a
Himalaya that is clear, "like without pollution". The research, with sources, was done on Dec 21; this is what was built.

## Sky and air: sky.js, light.js
See LIGHT_NOTES.md, Dec 22.

## Clouds: clouds.js
- **Why clouds came in front of trees:** the tree files mark their leaves as blended, so three.js' loader turned their
  depth off, and the old cloud dome, drawn later, covered them. Fixed in vegetation.js (`depthWrite`). The new clouds
  can't do it at all: they are part of the sky.
- **How:** a small tile of a map of the whole sky is traced each frame (Nubis-style shapes: a weather map, a 128^3
  Perlin-Worley noise, a 32^3 detail noise; light marched towards the sun, three octaves of scattering). The sky dome
  reads the map, so clouds also show in the car and the river. A map takes 64 frames; the picture fades from the last
  to the newest, each moved by the wind and by how far the camera drove.
- **No flicker:** driving at 40 m/s, the sky changes 0.03 % a step on average, the same in the steps where a new map
  takes over (`tools/headless/cloud_live.mjs`). No noise that changes from frame to frame is used, so the blue noise
  texture from the plan is not needed.
- **Moving:** 11 m/s of wind and billows that climb 2 m/s; the same cloud looks different after half a minute.
- **Shadows:** a 30 km map of how much sun gets through, on every lit material (`cloudShade`), at most 72 % darker.
- **North:** cumulus thin out between 2.5 and 9.5 km north, so the range keeps clear sky; only cirrus crosses it.
- Quality setting (O): the sky map's width, 2048 on low to 5120 on ultra.
- Shape them with `tools/headless/cloud_view.mjs`: a picture in a few seconds.
