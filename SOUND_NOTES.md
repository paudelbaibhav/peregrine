# The game's sound (Dec 22 2026)

Susheel's ask (call, Dec 22): the Sabre's own sound, "not any other car", throttle and all; the sound of the world (birds as they
fly, forest, wind, mountain, and places with none); and the sound of the car meeting it (each ground, drifting, crashes).

**No recording ships.** Every sound is worked out while you drive, by code in the browser's audio thread. Nothing to download, nothing
that can be heard repeating, no licence to keep, and the throttle answers at once. U: off / on. - and =: volume. ?sound=off leaves it out.
Browsers allow no sound before the first key or click: that key turns the starter.

**The car leads** (Susheel, first drive, Dec 23: "I can't even hear car sound", "every sound are loud", "everywhere on map"). The engine is 12 dB or more over
tyres, air and world together while it pulls, 6 at idle and off the gas. World sounds are local, small and rare: random ones take turns (`Turns` in `kit.js`,
7 to 18 s apart standing, about three times that at speed, never the same kind within 90 s), and all of them sink as the car gets faster.

## 1. The files (`sound/`)
| File | What |
|---|---|
| `kit.js` | noise, filters, delays, ringing bodies, `Turns` (whose turn it is among the world's random sounds) |
| `engine.js` | the engine: cylinders, pipes, turbo, intake, limiter, starter, gearbox whine |
| `ground.js` | tyres on five grounds, sliding, water, the air past the car |
| `crash.js` | `Hits`: a crash, what breaks in it and what lands after it; `Scrape`: the body dragged along something (3b) |
| `nature.js` | wind, trees, river, waterfall, thirteen birds, wings, temple bell, flags, the plane |
| `life.js` | the market, people, kitchens, tea shops, farm animals, goat bells, the mill, the chorten's bell, cicadas, rapids, falling stones, leaves, fruit, what rushes past |
| `around.js` | which of those is how near, on which side, and what just happened: read from the map's own plans and the living world |
| `controls.js` | horn, signal relay, stalks, switches, wipers, handbrake; `readControls` is the one place that knows the cabin's names |
| `mixer.js` | outside and inside, echo and street, limiter, `MIX` (how loud each part is) |
| `signals.js` | the car and the place turned into the numbers above. Tyres from `vfxsignals.js`, wind from `wind.js`. Never writes back |
| `tape.js`, `files/` | real recordings, when there are any (section 6) |
| `worklet.js`, `sound.js` | the browser side |

`main.js` only makes it, calls `sound.step` after each physics step and `sound.frame` once a picture.

## 2. The engine
How racing games do it: most record a car on a rolling road and fade between loops made at different revs, on and off the throttle.
Gran Turismo 7 also builds engines it can't record: a virtual crank fires each cylinder into virtual pipes and a muffler [gtplanet].
We do the second, after the published model of Baldan and others [baldan]: exhaust valve, pressure pulse, header pipe, turbo, main pipe,
muffler, tailpipe; air rushing in through the airbox; the block; the turbo.

- A flat-four fires twice a turn: 100 Hz at 3,000 rpm, 203 Hz at the 6,100 limiter. Tested (377).
- **The boxer rumble.** The famous off-beat burble came from headers of unequal length on the older cars. The car the Sabre is based on (2022
  on) has equal ones and a twin-scroll turbo [thinktuning, grimmspeed], so the true Sabre is smoother and tighter. `?rumble=on` plays the old
  burble (`rumble` in `cars/sabre_wrs.js`). Susheel's ears decide.
- Turbo: lags, whistles faintly, breathes out when you lift. The physics has no boost, so this one is only for the ear [estimate].
- During a gear change the driver lifts and the revs go to the next gear's, even with W held.
- **Another car:** give its file a `sound` block: cylinders (firing angle, header length), pipes, airbox, turbo or `null`. Idle and redline come
  from the car's own numbers. With no block it gets an ordinary four-cylinder.

## 3. The ground, hits and the world
- Asphalt: a rush round 800 Hz, about 35 dB more per tenfold speed. Brick: joints 11 cm apart, uneven. Slabs: a knock each 0.8 m, front axle
  then rear. Gravel: separate stones, some on the floor of the car. Sliding: rubber sticks and slips, so it squeals on hard ground and digs on loose.
- Hits and scraping: 3b. The engine steps back for about a second. Hardly anything lies under 150 Hz: a laptop can't play it.
- Birds of the Kathmandu valley and Helambu: sparrow, crow, myna, bulbul, pigeon in the city; great barbet, tit, Indian cuckoo ("kafal pakyo"),
  laughingthrush in the wood; blue whistling thrush by the river; kite over the mountain. The calls' shapes are ours, not measured. Kites and crows call from birds you see; pigeons' wings clap as they go up.
- **Everything the map has** (Susheel, Dec 22). `around.js` reads the map's own plans, so a stall or a farm that moves takes its sound along:

| Where | What you hear |
|---|---|
| City | talk in the street, tea glasses, pans and sizzling, a pressure cooker, a dog in a lane, potters' clay, washing flapping, crows, sparrows, pigeons cooing and clapping up, the temple bell |
| Market | many voices and a seller's call (sounds of speech, no words), cloth roofs flapping, more as you pass; each fruit as it lands, and as it meets the car |
| Jungle | cicadas in three choirs that swell and fade, cuckoo, barbet, laughingthrushes, a woodpecker, trunks creaking in wind, trunks rushing by, now and then a soft brush of leaves the car stirs (only here, not in the streets) |
| River | the fall (lumps of water landing, spray only close by), each white rapid where the baked current is rough, the still pond quiet, the car's wash slapping the banks after it, the mill's wheel, its water and its creak |
| Mountain, pass | wind in the rocks, a few stones coming down a rock face, goats and their bells, the chorten's bell and flags, kites and barbets, the far side of the valley answering the horn and the engine |
| Farms | hens, a rooster, cattle and a cow bell, a dog, tits and cuckoo |
| In the air | mynas chatter and egrets croak from the flock you see; roadside birds scold and whirr up; the plane is heard late, from where it was, and drops in pitch |

- Silent on purpose: the airliners (26 to 52 km off), butterflies, clouds, mist. Rolling boulders and rock slides are off in the game.
- Controls: the cabin (`carlive.js`) says what is pressed, `readControls` turns it into clicks, the signal's tick and tock, wipers, washer pump, window motor. A window
  that is down lets the world, the tyres and the exhaust in. `node tools/sound/cabin.mjs out.wav` presses them all.
- Horn: 415 and 511 Hz, two steel discs [the usual pair, textbook, not measured on this car].
- Quiet: the summit has few calls and only wind, and now and then everything goes still for 10 to 20 s.
- Echo: each side of the road sends sound back by what stands there and how far off (`EDGE_SOUND`).

## 3b. Crashes (built anew Dec 23, after the second complaint: "crash sound are not good")
**What was wrong**, found by playing the whole game's crashes (`game_crash.mjs`) to a trained sound classifier (`ear.py`): it heard "music, drum machine, xylophone", a roll was "toilet flush" and scraping
"waterfall". The reasons, each seen in the pictures of the sound:
- One small set of tones was struck again and again (blows, glass and falling bits): that is an instrument. A tone sliding from 370 to 125 Hz lay under it: a drum machine's drum.
- The loudest moment was the very first sample, and it fell from there. A real crash shoves the car for 60 to 130 ms while beams and sheets fold.
- **A wooden fence that stops the car cracked like a crate**, with no car in the sound. **A car at rest on its roof banged at every step**, up to 60 times a second. A row of pots was 25 full hits.
- The sound knew the speed, not what broke: a pane that fell out was silent, and glass was heard where none broke.

**How it works now** (`crash.js`): the hit, a hard front and then the body shoved in uneven lumps; the crush, up to 2,500 snaps a second in seven bands of noise, many small and few big (crumpled sheets
click with energies that follow 1/E [kramer]); the car's sheets, 56 tones spread evenly and new in every hit, so none is a note; the thing hit; all pressed together, as a recording of a crash is.
Every splinter, crumb and bit has its own pitch. How long and how much: from the speed and from the metres the body gave.

| Met | What you hear beside the car |
|---|---|
| House, rock | dead and hard, then crumbs of brick |
| Rail | a short clang that buzzes on its bolts |
| Stones, gabions, river edge | a knock, stones that roll on |
| Tree | a deep knock, splinters |
| Wooden fence that holds | planks cracking |
| Road, rolling over | each corner as hard as it really comes down; silent at rest |
| Pots, baskets, crates | their own clatter; the first of a row loud, the rest behind it |

- **What the damage does is heard** (`cardamage.js` `heard`, `broke` in `crash.js`): a side pane into crumbs that patter down after, the windscreen cracking, lamps, a part tearing half off or away, each time it
  meets the road and how hard, a hanging part knocking against the car, the open radiator for some seconds. With `?damage=off`, or in a test without the damage, light and heavy hits guess the glass.
- **Scraping** catches and lets go, by what it is on (`RUB`): brick joints and a groan, a rail's bolts and a screech, stones, planks, the road.
- From the seat it is deeper and closer. The street throws it back.
- `LEVEL` in `crash.js` is the mix of the crash's own parts, set by trying some 400 mixes on the classifier, for "smash, breaking, crushing" and against "drum, gunshot, explosion, music". After: "shatter, breaking, glass,
  crushing"; the hardest head-on ones still score as "gunshot" too. It is no person: **only a drive with the sound on tells whether it is right.** No real recording could be reached from here to hold it against.
- Costs the audio thread what it did before (`cost.mjs`).

## 4. Checking without ears
`node test/sound.mjs` (377 to 400, 406 to 413, 488) and `node test/soundmix.mjs` (489 to 493 and 530 to 535: what leads, at the game's own mix, and the crashes). `node --expose-gc tools/sound/game_crash.mjs out [seat]` crashes the whole real game nine ways and writes what the player hears; `tools/sound/ear.py` says what it sounds like to a trained classifier. `node tools/sound/world.mjs out.wav [city market jungle river mill plane summit goats farm temple]` drives
past each place with the engine low, with the real land and the living world. `node tools/sound/render_drive.mjs out.wav launch` writes a drive as a sound file (scenes in `scenes.mjs`: launch,
limiter, city, alley, gravel, ford, drift, wall, rail, summit, tour, lap; then `inside`, `rumble`). Look at it as a picture:
`ffmpeg -i out.wav -lavfi showspectrumpic=s=900x300 out.png`. That picture found most faults: a steady bright line is a note that shouldn't be there.
**Judge loudness at the game's own mix, one part against the others**, as an ear behind laptop speakers gets it: `tools/sound/layers.mjs` does that along the lap,
`crash.mjs` for hits, `drive_clip.mjs out.wav [seat]` writes a drive nobody turned up or down. Clips with the engine low are for looking at one sound, never for judging the mix.
**Whether it sounds right, only a person can say.**

## 5. A new car, a new map
- **Car:** a `sound` block in its file (section 2). The horn's two notes are `HORN` in `controls.js`.
- **Map:** nothing to place by hand. `around.js` `makeAround(track, way, land)` takes the map's plans: `pieces` (kind, x, y), `houses`, `washing`, `poles`, `river`.
  A new kind of thing needs a line there, its reach in `REACH`, and a sound of that name in `life.js` (`BEDS`, `block`, `sample`).
  Road edges get their echo and crash sound in `EDGE_SOUND`, birds their place in `HABITAT`. Then case 407 finds what starts too suddenly.

## 6. Real recordings (Susheel downloads; the cloud machine can't reach these sites)
Put a file in `sound/files/` and a line in `list.json`: `[{ "slot": "forest", "file": "forest.ogg", "gain": 1 }]`. Slots: city, forest, river, fall,
mountain, asphalt, gravel, crash. It plays under the made sound, in its place only, from random spots that fade into each other.
Trim, level and save as Ogg first (a minute is about 1 MB; the whole download must stay under 350 MB).
All CC0 on their own pages (read Dec 22): any use, no credit needed. Freesound needs a free account to download.

| Slot | Recording | Page |
|---|---|---|
| forest | "Silent forest", ZHRO, 39 s | freesound.org/people/ZHRØ/sounds/753418 |
| mountain | "Ambiance montagne printemps oiseaux", indieground, 1:14 | freesound.org/people/indieground/sounds/223818 |
| fall | "Waterfall", lohmann333, 38 s | freesound.org/people/lohmann333/sounds/432798 |
| city | "Town Ambience during the day", 1:57 | freesound.org/people/serøutōnin--deprivəd/sounds/882906 |
| gravel | "Driving a Truck in Gravel", nvisiblesound, 1:58 | freesound.org/people/nvisiblesound/sounds/571437 |
| asphalt | "Car rolling on asphalt", orlandorizo, 1:29 | freesound.org/people/orlandorizo/sounds/591079 |
| crash | "Car Crash", squareal, 4 s | freesound.org/people/squareal/sounds/237375 |

The engine: no free recording of the right car was found. "WRX - Exhaust sounds" (ulose2piranha, CC0, 35 s, freesound 273334) is a 2003 car with
the old engine and another exhaust; the Sonniss "Subaru Impreza WRX" library costs 119 USD and is an Impreza too. Both would make it another car.

## Sources
- gtplanet: https://www.gtplanet.net/polyphony-digital-explains-how-gran-turismo-7-engine-sounds-work-reveals-lotus-evora-and-amg-one-20260925/
- baldan: S. Baldan, H. Lachambre, S. Delle Monache, P. Boussard, physically informed engine model: https://core.ac.uk/download/53578982.pdf
- thinktuning: https://thinktuning.com/wrx-unequal-length-headers/ ; grimmspeed: https://www.grimmspeed.com/blogs/tech-talk/2022-wrx-header-upgrade-is-it-necessary
- kramer: E. Kramer, A. Lobkovsky, Universal power law in the noise from a crumpled elastic sheet: https://arxiv.org/abs/cond-mat/9510090
- Tyre noise peaking near 800 to 1,000 Hz, bubbles (Minnaert), bell partials: textbook knowledge, not looked up.
