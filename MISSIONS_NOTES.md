# Missions and money (`missions.js`, Dec 24)

The wish (call, Dec 24): places on the map that you drive to, not a list of stages; "paid according to their time lapse, no punishment on crash"; classes A, B and C, A the first; "we can do like boxes, and if the car goes on boxes ... we just notified them the person is picked up"; nobody on foot. His yes to the plan: nine missions, **without buying**: every car and every class is open, the money adds up and is kept.

## What the player gets
- **Gold boxes on the road.** Stop in one and its page opens: what to do, three times and what each pays, Start, Class, Change car, Not now. Driving through does nothing.
- **Timed lap** (start line, once round), **Passenger** (from the market to the yard of the house), **Parking** (from the summit into a marked space in the old city; all four corners inside, standing still). Each in A, B and C: the same work with less time, more pay and a smaller space.
- 3, 2, 1 with the car held, then the clock, the pay it stands at and until when, where to and how far. Late: no pay, nothing lost. Then the sum, the next better time and all your money.
- **The map (M)** shows one list at a time: class A, B, C, or the time laps (left and right, or a click). Enter on a mission: the small map leads to its box.
- Start again and Stop the mission in the pause menu. A time lap, Back to base, another car or a change of Easy driving end a mission.

## The numbers, each in one place
| What | Where |
|---|---|
| Places, words and times | `missions/<world>.js`. A file of its own, because the baked land depends on `worlds/`: a time can change without baking |
| What a class pays (Rs 10,000, 30,000, 80,000), the shares for the three times (all, 70 %, 40 %), the tenth for a car above the class, more time for the real physics (12 %) | `RULE` in `missions.js` |
| A car's class: under 350 hp A, from 350 B, from 600 C | `RULE.from`; the car's own file is only read |

The times come from `node tools/missions/times.mjs`: made-up beginners in every car, with seconds added for stopping and parking (**a guess**). In a car of the class a normal one gets the best pay, a careful one the middle. Nobody has driven for them yet.

## How it is built
| File | What |
|---|---|
| `missions.js` | The rules and the clock, stepped with the physics (240 a second), and the wallet (`peregrine.wallet` in the browser: the sum, and the best time and pay of every mission). The lap is counted by `laps.js` |
| `missionboxes.js` | The boxes' light, with the ghost's shader (`ghostcar.js`, `tint`): no new shader, no picture, one to three draws |
| `ui/missionhud.js` | Every word on the screen and the page |
| `ui/bigmap.js` | `TABS`, `missionPlaces`; `show(list)` puts another list on the map |
| `main.js` | `startOn`, `missionStep`, `offerMission` |

**Another mission** of these kinds is a line in `missions/<world>.js`. Another kind: its end in `stepMissions`, its words in the list. **For buying cars** later: the wallet has the money, `classOf` the class.

- A page that opens by itself (`menu.open(page, 'itself')`) ignores what is still held down from driving, or the brake would run down the list.
- The physics never reads any of it.

## Checks
`node test/missions.mjs` (611 to 618); on the whole game `node tools/measure/missions.mjs lite`.
