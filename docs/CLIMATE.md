# Days, weather and seasons (Dec 29, 2026)

A world whose file has `climate` (worlds/sudurpashchim) has a sun that goes its whole way, nights, weather and seasons. Every other world keeps the very shaders it had: all of this hangs on one word, `CLIMATE` in sky.js, never on a world's name.

## What the player has
Settings, **Day and weather**: *As in Dhangadhi now* (the real date and clock, the start), *A faster day* (12 minutes to over three hours for a day), or *One fixed hour*; a month; a weather, or as the season has it; and real weather from the internet, off at the start.
Races against the clock and the test lap always have the hour and the weather of the world's file (October 9, 14:36, clear, dry), so times stay comparable. **Rain changes how the road looks, not how it grips**: a wet grip would be the player's choice, and is not built.

## The files, all in climate/
| File | What it does |
|---|---|
| almanac.js | Pure numbers: what kind of day a date is, the weather of an hour, the fields of a month, the moon. The same date gives everybody the same weather |
| air.js | From those to the light: how bright, what colour, how far one sees, how far the eye opens |
| flow.js | Lets the light move on without a hang (below) |
| index.js | The clock and the state; one `update` a frame tells all the others |
| lamps.js, glow.js, windows.js | Street lamps as real lights, the lamps one sees, lit windows, shops and boards |
| wet.js, rain.js, sound.js | The wet road and its puddles, the falling drops, rain and thunder to hear |
| season.js | What stands on the plots, dry grass, dusty or fresh leaves |
| live.js, menu.js | Weather from open-meteo.com, the page in the settings |

## How the light moves without a hang
Making all of the light's pictures at once takes tens of milliseconds on a small chip. So there are two kinds of work. In every frame: the sun's place and strength, how far one sees, how open the eye is: numbers only. In a **round** of about thirty frames: the sky's table in strips, the light's cube two sides at a time, what the sun reaches on the ground in strips beside the one in use, what the ground throws back. A new round begins only when the sun has gone on 0.14 degrees or the weather has changed by a hundredth. The shadows follow in steps of 0.09 degrees. `setTime` still makes everything at once, for the start and for a picked hour. Checked: after rounds alone the picture is the same as made at once (0.02 of 255 off).

## The street lamps
949 of them (street.js `allLamps`). No material may read more than 16 pictures, and three.js would work out every lamp for every pixel. So the air's one picture (sky.js AIR_TEX) is 128 rows taller here and says, for each 8 m round the camera, which three lamps are nearest. The shader leaves out the weakest and works out the other two like the sun: distance, angle, gloss, and whether a house stands in the way (the light's height map).

Beside its own light a lit street gives a low glow (the same three lamps, spread over 90 m, `LAMP.glow`), so its fronts show up to the roofs; near a house the open shops light the footpath (`pgLampAt.w`, from the map of what stands where; not on Lite). Leaves take about half the lamps' light. Two lamps in a hundred are broken (`LAMP.dead`).

## What the car mirrors
The photos of the street that the car's paint shows (carworld.js) are up to minutes old. Each keeps how light it was when it was taken, and is shown darker or brighter by what has changed since (`LIGHT_NOW`); when the hour is picked anew, all are taken again, the nearest first.

## The shade under vehicles
A grey sky throws no shadows, and everything seems to float. The road already has a dark card under each thing, vehicle and walker (province/life.js); under.js lets it reach further and go deeper the less sun there is, and glow.js lays one under the player's car.

## Brightness
Noon is 128,000 lux, dusk one, no screen shows both. `boost` in air.js lifts the daylight as it falls, but not all the way: dusk looks dark and lamps win over it. Lamps, windows and head lights keep the strength they have on the screen. The night's own light is chosen by eye so that a road with no lamps can just be seen.

## For pictures and tools
`?view=...&hour=20&month=7&day=12&sky=rain` (sky: clear, haze, cloud, rain, storm, fog). In a running page: `__climate.still({ hour: 7 }, 'fog')`.
Test: `node test/climate.mjs`.

## Still open
- **The weak laptop:** never run on the Legion's built-in AMD chip. The dearest parts are the lamps at night and the wet road (`lamps.js`, `wet.js`); on Lite both already do less.
- **By ear:** rain, thunder and rain on the roof were never heard by anyone, only measured.
- **Grip:** a wet road drives like a dry one. That is the player's choice to make, `climate.film(x, y)` already says how deep the water lies.
- **Races and the test lap** always run in the light of October 9, 14:36, dry (`race` in index.js, `RACE`).
- **Live weather** (open-meteo.com, no key) is off at the start and only in the real clock.
- **Rain months from above:** the satellite sees next to nothing from July to September, so the rice of those months goes by the farming calendar.
- **A longer road:** nothing here is tied to the first stretch but the place in the world's file (`place`, `climate`). The lamps come from `allLamps`, so a new stretch lights itself. Far to the east the fog, the rain and the dates of the fields change: `MONTHS` and `ROWS` in almanac.js are Dhangadhi's.

## The facts behind it

"Est." = read between the sources, not measured.

| | Sunrise / set (15th) | Sun at noon | High / low C | Rain mm, days | Cloudy share | Wind km/h, from | Humid % | What it looks like |
|---|---|---|---|---|---|---|---|---|
| Jan | 7:18 / 17:46 | 40 deg | 21 / 9 | 27, 3 | 19 % | 8 N | 81 | thick fog till 10 or 11, some days all day; pale sun after |
| Feb | 7:03 / 18:11 | 49 | 24 / 12 | 37, 4 | 21 % | 9 W | 74 | fog ends mid month, hazy blue |
| Mar | 6:34 / 18:30 | 59 | 30 / 15 | 22, 3 | 23 % | 10 W | 62 | haze grows, smoke of forest fires |
| Apr | 5:59 / 18:47 | 71 | 35 / 20 | 14, 3 | 17 % | 11 W | 50 | white, dusty sky, hot wind, first storms |
| May | 5:33 / 19:05 | 80 | 37 / 24 | 34, 6 | 8 % | 10 W | 55 | hottest, glare, dust, evening thunderstorms |
| Jun | 5:25 / 19:21 | 85 | 35 / 26 | 207, 15 | 18 % | 9 S | 70 | monsoon comes about the 13th |
| Jul | 5:36 / 19:21 | 83 | 32 / 26 | 521, 28 | 56 % | 9 S | 86 | grey, rain nearly every day, clean air |
| Aug | 5:53 / 19:01 | 75 | 32 / 26 | 424, 27 | 60 % | 8 S | 87 | the same, breaks of sharp sun |
| Sep | 6:09 / 18:27 | 64 | 32 / 25 | 189, 18 | 28 % | 7 | 84 | big white clouds, showers |
| Oct | 6:25 / 17:52 | 53 | 31 / 20 | 26, 3 | 7 % | 7 W | 77 | clearest month, snow mountains show |
| Nov | 6:47 / 17:28 | 43 | 27 / 14 | 2, 0 | 10 % | 7 N | 77 | haze returns (stubble smoke), first fog |
| Dec | 7:09 / 17:26 | 38 | 23 / 10 | 11, 1 | 17 % | 7 N | 80 | fog in the morning, brown haze |

- **Twilight** is short: 26 to 28 minutes from sunset to dark enough for lamps (sun 6 deg down).
- **Fog:** mid November to mid February, most in December and January, about 30 days a winter (farmers' count); a fog day means sight under 1 km. Est.: thick mornings 100 to 300 m, lifting 10 to 12.
- **Haze:** PM2.5 was 127 at Dhangadhi on Dec 29, 2026, 14:45. In western Nepal the worst smoke is March and April (forest fires). Est. sight: 4 to 7 km in Dec, Jan, Apr, May; 8 to 12 in Feb, Mar, Nov; 25 or more after monsoon rain and in October.
- **Thunderstorms:** April and May are the worst lightning months; est. late afternoon and evening, with a dust wind first.
- **Monsoon:** normal dates for Nepal June 13 to October 2; normal total at Dhangadhi about 1,600 mm. Our 2,144 road photos are from July: nearly all grey sky.

### The fields and the trees
| | Fields | Trees, ground |
|---|---|---|
| Jan | wheat knee high and closed, nearly every field green; mustard in flower on some | dusty, leaves falling |
| Feb | wheat hip high, green everywhere; mustard goes to seed | dry litter under the sal |
| Mar | wheat still green at the start, turns in the middle, gold to brown at the end | sal thin; new leaves from the end of March |
| Apr | wheat cut in the first half, then pale stubble and bare earth | sal fresh light green, cream flowers |
| May | bare, dry, cracked; spring rice at a few | everything dusty |
| Jun | ploughed, first water; planting starts early June, 40 % planted by June 27 | green comes back with rain |
| Jul | flooded plots with rows of young rice | deep wet green |
| Aug, Sep | rice closed, bright green | greenest |
| Oct | rice from green to gold until the middle, brown and half cut by the 22nd | green, clean |
| Nov | cut, sheaves, stubble; wheat sown | first dust |
| Dec | wheat just up, mustard starts to flower | dusty |

The fields' dates were set by twelve clear Sentinel-2 pictures (tile 44RMS, Copernicus open data) of the fields beside the road, October 2025 to November 2026. They were only looked at: nothing of them is in the game.

### Sources
Month values (1991 to 2020): weatherandclimate.com/nepal/dhangadhi. Cloud share, wind: weatherspark.com/y/110261 (Dhangarhi). Station normals: Department of Hydrology and Meteorology, dhm.gov.np (January 2025 and JJAS 2023 summaries). Sun: the game's own sun.js (NOAA formulas). Fog: link.springer.com s00704-022-04262-7; Kathmandu Post, Feb 5, 2018 (Dhangadhi airport, 15 fog days in a row since mid December). PM2.5: iqair.com/nepal/far-western/dhangadhi; smoke: nepjol.info gjn 92139 (Rara). Lightning: link.springer.com s12040-019-1239-x. Fields: ekantipur June 27, 2025 (Kailali planting) and Dec 14, 2025 (mustard at Belauri); ratopati Oct 9, 2026 (harvest); frontiersin.org fpos.2022.969835 (crop calendar, western Tarai). Sal: scialert.net ijb.2012.66.72 (Katerniaghat, just over the border). Not found: fog hours and sight measured at Dhangadhi, monthly PM2.5 there.
