# Missions and money (`missions.js`, Dec 24)

The wish (call, Dec 24): places on the map that you drive to, not a list of stages; "paid according to their time lapse, no punishment on crash"; classes A, B and C, A the first; "we can do like boxes, and if the car goes on boxes ... we just notified them the person is picked up"; nobody on foot. His yes to the plan: nine missions, first without buying; since the same evening the money buys cars ("Buying cars" below).

## What the player gets
- **Gold boxes on the road.** Stop in one and its page opens: what to do, three times and what each pays, Start, Class, Change car, Not now. Driving through does nothing.
- **Timed lap** (start line, once round), **Passenger** (from the market to the yard of the house), **Parking** (from the summit into a marked space in the old city; all four corners inside, standing still). Each in A, B and C: the same work with less time, more pay and a smaller space.
- **On the new roads (Dec 25, branch `claude/project-thread-zto2f3`):** Safari guests, Village to temple (over the Karnali bridge, whose gold box you only drive through), Late for work, Bazaar parking, and two timed laps, New city and Karnali. Each in A, B and C.
- **Rounds (Dec 25):** several stops in their order, one gold box at a time ("Stop 2 of 4"); at each you stand still for a moment. From class A: King curd, Milk round, Tea leaves. From B: Marigold run, Shared jeep. From C: Apple harvest, Grand tour (9.4 km past the sand canyon, the waterfall, both bridges, to the watch tower). A mission that comes with B or C has no box and no place in the lists before (`from`, `inClass`).
- **The rest (Dec 25):** from class B Groom's car (all twelve hairpins to the tea hills), Tower guests (through the jungle on earth), The mechanic (to a car that broke down on the ridge) and Cave parking; from C Behind the falls, Doctor (into the alleys), Alley parking and Highway lap (once round the ring, `loop.whole`). So A has 12 missions, B 18, C 24: 54 in all.
- **Names and logos (Dec 26, branch `claude/story-mode-4cmmbt`).** His wish: "like gta we should give them logo of there own", for the missions, not for the game. Each of the 24 jobs has a name of its own and a round badge, the same in all its classes. The words above are the jobs' plain names as they were asked for; the player reads: Timed lap **One Good Lap**, Passenger **Room for One**, Parking **Four Corners**, Safari guests **Mud House, Five Stars**, Village to temple **First Time Across**, Late for work **Any Minute Now**, Bazaar parking **Kerb Appeal**, New city lap **Over and Under**, Karnali lap **Two Bridges**, King curd **Don’t Spill the King**, Milk round **Before It Turns**, Tea leaves **Only the Top Leaves**, Marigold run **A Hundred Garlands**, Shared jeep **Room for Ten**, Groom’s car **Twelve Bends to I Do**, Tower guests **Eyes in the Grass**, The mechanic **A Bad Place to Stop**, Cave parking **Mind the Cliff**, Apple harvest **Handle Like Eggs**, Grand tour **Show Them Everything**, Behind the falls **Windows Up**, Doctor **Make Way**, Alley parking **Breathe In**, Highway lap **All the Way Round**. Red are laps, orange people, green goods, blue parking. On the map's pins and in its list, on the page, at 3, 2, 1 and in the result. The ids are as before, so money and best times stay.
- **The way there.** The small map draws the shortest road to the box you picked, and to the end while a mission runs; the screen tells the turns, and "how far" is metres of road. Leave it and it is made anew. Any other way counts too, except on a lap over other roads: that one is driven as shown, and says Wrong way or Back to the way.
- **The first time** a mission is done in a class it pays half as much again, once.
- 3, 2, 1 with the car held, then the clock, the pay it stands at and until when, where to and how far. Late: no pay, nothing lost. Then the sum, the next better time and all your money.
- **The map (M)** shows one list at a time: class A, B, C, or the time laps (left and right, or a click). Enter on a mission: the small map leads to its box.
- Start again and Stop the mission in the pause menu. A time lap, Back to base, another car or a change of Easy driving end a mission.

## The numbers, each in one place
| What | Where |
|---|---|
| Places, words and times | `missions/<world>.js`. A file of its own, because the baked land depends on `worlds/`: a time can change without baking |
| What a class pays (Rs 10,000, 30,000, 80,000), the shares for the three times (all, 70 %, 40 %), the tenth for a car above the class, more time for the real physics (12 %) | `RULE` in `missions.js` |
| A car's class: under 350 hp A, from 350 B, from 600 C | `RULE.from`; the car's own file is only read |

The times come from `node tools/missions/times.mjs`: made-up beginners in every car, with seconds added for stopping and parking (**a guess**). In a car of the class a normal one gets the best pay, a careful one the middle. Nobody has driven for them yet. Past the lap a steadier driver goes the way that is shown (`test/waydriver.mjs`), in all 20 cars; the best pay is about 6 % slower than the slowest car of the class driven quickly, the least about 40 %. A round adds a few seconds for every stop. Lay the stops so that the way never turns back on itself: `node test/ways.mjs` drives it, and the way's length is shown there.

## How it is built
| File | What |
|---|---|
| `missions.js` | The rules and the clock, stepped with the physics (240 a second), and the wallet (`peregrine.wallet` in the browser: the sum, and the best time and pay of every mission). The lap is counted by `laps.js` |
| `wayfind.js` | The shortest way over all roads between two places (some 170 joins, a few ms), wide roads before narrow ones, as a route like a track's (`routes.js` `layWay`); `createGuide`: the way that is shown now |
| `missionboxes.js` | The boxes' light, with the ghost's shader (`ghostcar.js`, `tint`): no new shader, no picture, one to three draws |
| `ui/missionhud.js` | Every word on the screen and the page |
| `ui/missionlogos.js`, `ui/logos/` | Which missions have a logo, its two files (`<id>.svg`, and `<id>_pin.svg` without the inner ring, for small sizes), and the badges for the map: each drawn once for each size and kept. When this is joined with the online build (`claude/online-hosting-0g3l9t`), add `svg` to `KINDS` in `tools/host/pack.mjs`, or the logos stay behind |
| `ui/bigmap.js` | `TABS`, `missionPlaces`; `show(list)` puts another list on the map |
| `main.js` | `startOn`, `missionStep`, `offerMission` |

**Another mission** of these kinds is a line in `missions/<world>.js`: a box on the lap is `{ s, d }`, on any other road `{ on: 'Mandir road', m: 300 }` (left lane, facing the way that is driven); `stops` are boxes on the way (`pass`: drive through, else stand still), `from` is its first class (its `times` are for those classes only; a list goes A, B, C, so that numbers on the map stay), `loop` is a lap over other roads, `cars` stand parked at its end. `node test/ways.mjs` drives it from box to box. Its logo: two drawings in `ui/logos/` and its id in `ui/missionlogos.js`; without them it shows its number. Another kind: its end in `stepMissions`, its words in the list.

- A page that opens by itself (`menu.open(page, 'itself')`) ignores what is still held down from driving, or the brake would run down the list.
- The physics never reads any of it.

The other cars on the road in a mission: [TRAFFIC_NOTES](TRAFFIC_NOTES.md).

## Buying cars (`shop.js`, Dec 24)
The plan the player said yes to ("Yes, build it"): a new player owns the Sabre, Khukuri and Kunai; the other 18 are for sale in the garage, about Rs 40,000 for the first ones and Rs 2,000,000 for the Flamberge; B and C missions open with a car of that class; one switch opens every car for trying. The starters and prices were our picks and may change.

- **Prices and starters: `CARS_AT` in `shop.js`, nowhere else** (0: yours from the start). The class stands there too, because a car's file is only fetched when it is looked at; `test/shop.mjs` holds it to `classOf`. A new car needs its line. How many missions each car takes: `node tools/missions/prices.mjs` (driven well: 5 for the first, 11 for the first B, 12 for the first C, 27 for the Flamberge).
- **Kept** in `peregrine.cars` (`cars`: bought; `all`: the switch; `last`: your own car you drove last), apart from the wallet, so that an older version of the game, which rewrites the wallet, loses no car. Money goes only through `wallet.pay`; both are read again before a purchase, so two open pages or a double press never pay twice.
- **Garage:** the cars stand in the order of their price, your own three first. All can be looked at and painted. Not yours: `Buy it`, then a question with the sum that is left; too little money: `Earn Rs ... more`, which leads to the missions on the map. After buying you stay there and the button drives.
- **Classes:** A is always open; a car opens its own class and those below. A closed class can be looked at on the map (padlock, grey pins) and in a gold box, says what opens it, and leads to the first car for it; bought from there, the car comes and the mission's page opens again. The class that is only looked at is `peek` in `main.js`; `missions.cls` is always an open one.
- **Settings, Gameplay, Every car open:** all cars and classes, nothing is paid for a car. Money earned meanwhile is kept. Off: when you leave the page a car that isn't yours goes, your own last one comes to where you stand (`endTrying`).
- **A game from before** keeps its money. If the car it opened with is for sale now, one of your own comes and a line says so. `?car=` in the address still opens any car (every tool uses it); such a car is never taken away.
- Time laps are driven with the car you have, as before. Paint and easy driving are as they were. No car file changed.

## Checks
`node test/missions.mjs`, `node test/ways.mjs`, `node test/shop.mjs`; on the whole game `node tools/measure/missions.mjs lite` and `node tools/measure/shop.mjs lite`. The older whole-game checks start with every car open (`peregrine.cars` `{"all":true}`).
