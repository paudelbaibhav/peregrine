# Peregrine: what we built so far (outline, Dec 21 2026)

Three levels, agreed with Baibhav on a call: game area, then topic, then what's in it.
Filled from the code, the notes files and the commits (branch claude/project-thread-zerpox, which holds
everything up to the combined crash and effects build).

## How we build: setup and rules
### Open Blend Eye and following its rules
- **The eyes:** scripts that score each layer from pictures: light, ground, tree, grass, stone, house and road eyes.
- **Its rules:** free Blender add-ons first, plan and his yes before building, real scale in metres, big shapes first
  and detail last, look yourself too, not only at the scores.
- **Layer-by-layer method:** reference photos, grey ground and road, base light, surfaces, plants and rocks,
  road furniture, polish last.

## 1. World
### Map and track
- **Track route:** 4.45 km, 20 turns: start straight, city, river ford, ridge climb, switchbacks, the drop, valley hairpin.
- **Terrain and ground textures:** our Blender terrain add-on (land and erosion), five baked grounds, his Poly Haven
  photo textures mixed in random patches.
- **Natural environment:** trees that swap smoothly from flat card to full tree, grass tufts out to 80 m, stones and pebbles.
- **Track features:** road (surfaces per part, lines, kerbs, rails, banners, curve signs, road feel); city (Newari house
  kit, pagodas, temple square); river crossing (about 100 m of flowing water with ripples and reflections, water drag on the tyres); since Dec 21 a 10 m
  waterfall upstream, the ford an old wooden bridge half drowned by the river, a 1.1 ha pond in a meadow downstream
  (WATER_NOTES.md).
### Lighting
- **Sun and sky:** Bhaktapur sun at 2:15 PM, physical sky.
- **Shadows:** soft near shadows, far hill and house shade.
- **Bounce light and ambient occlusion:** world light from a height map, screen-space AO.
- **Reflections:** live car reflections, the river, the world.
- **Exposure and haze:** AgX tone mapping, eye adjusting in streets, height haze.
### Post-processing
- **Bloom and glare:** bloom, sun glare with faint ghosts.
- **Motion blur:** camera blur at 1/50 s, wheel spin blur.
- **Colour grade:** four looks, G cycles them.
- **Lens effects:** vignette, grain.
- **Camera feel:** view widens with speed, swings with the car, shakes on rough roads and wall hits.

## 2. Vehicle
### Car model
- Sabre WRS (the game's car); the old MX-5 files and checks kept, not loaded.
### Car physics
- AWD, tyre grip, gearbox, stability control.
- The physics checklist: 300+ checks, one command, CI on every push.
### Cameras
- Chase camera that keeps out of walls, first person on V.

## 3. Gameplay
### Crashes and reset
- **Crash physics:** corner hits that spin the car, tip-overs and rolls from tripped hits, real wall friction.
- **Reset:** R puts the car 10 m back, drive at once, 2 s see-through ghost.
- **Punishment:** time only, no damage.
### HUD
- Mini map, curve signs, fps counter.
### Timed lap
- Enter starts it, 3-2-1 countdown, best lap always shown.

## 4. Effects
### Car effects
- Tyre smoke, skid marks, dust, stones, ground shadow, dirt, brake glow, sparks, crash bits, exhaust pops,
  gear-shift and launch tyre chirps.
### Water effects
- Spray, rings, mist, body wash, water drops; a bow and rooster tail in the deeper water; the waterfall's spray and mist.
### World effects
- Prayer flags, pigeons, birds, leaves, rock slides, heat shimmer, one shared wind.
