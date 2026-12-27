# Physics checklist

**The rule:** every new physics feature, and every physics bug fix, adds its case to this list **and** a test
in `test/`. Nothing gets removed without a reason written here. Then the bundle only grows, and a change that
breaks an old case shows up at once.

**Run all of it:** from the game folder, `node test/all.mjs` (the MX-5), or `node test/all.mjs cars/other.js`
to check a different car. GitHub runs it on every push (`.github/workflows/physics.yml`).

**Scope:** the physics behind our keys (throttle, brake, steering, handbrake, gears, clutch), and since track v1
the ground under the car: the four surfaces, hills, banking and walls (`track.js`). Cases 1 to 45 run on flat
asphalt, as before.

Each line: the case, then what a real car does.

## Real-car figures (test/check.mjs), against the published MX-5 numbers

1. **0 to 100 km/h**: 6.5 s published; we accept 5.9 to 7.2 s
2. **Top speed**: 219 km/h published; we accept 212 to 226 km/h
3. **Braking 100 to 0 km/h**: about 35 to 42 m for a modern road car on summer tyres
4. **Most cornering grip**: about 0.8 to 1.0 g for a road car on summer tyres
5. **Handbrake in a 60 km/h turn**: the rear slides out (15 deg or more)
6. **The same turn without the handbrake**: much less slide (under a third of the handbrake slide)
7. **Hold S at a stop (automatic)**: goes into reverse and backs up
8. **Manual: Q only shifts when pressed**: stays in 1st until Q, then 3rd after two presses, on the rev limiter

## Controls and rough driving (test/edge.mjs)

9. **Automatic upshifts at full throttle, kick-down from a cruise**: shifts up one gear at a time near the redline; flooring it at a cruise drops a gear or two
10. **Manual upshifts 1 to 6 at full throttle**: a short pause in push at each shift, speed keeps rising
11. **Manual downshifts at 130 km/h, down to where it would over-rev**: each downshift raises the revs and slows the car more (engine braking); a downshift past the redline would wreck the engine, modern cars block it
12. **Stuck in 1st at full throttle**: bounces on the rev limiter (7500 rpm) and stops gaining speed at about 58 km/h
13. **6th gear at 20 km/h, full throttle**: the engine lugs at low rpm: weak push, slow to gain speed, no stall if the driver slips the clutch
14. **Pulling away in 3rd (manual)**: it can be done by slipping the clutch, but it is slow and the engine bogs; no stall here because the clutch is automatic
15. **Automatic: hold S to reverse, then hold W**: W while rolling backwards first brakes the car to a stop, then it selects drive and goes forward
16. **Manual: choosing R at 50 km/h, or 1st while rolling back at 15 km/h**: the gearbox grinds and refuses (or breaks); you must stop first
17. **Full brake and full steering at 100 km/h**: with ABS the wheels never lock; the car turns while it slows, a little wide, and does not spin
18. **Handbrake at 150 km/h (straight, and with a little steering)**: straight: it slows on the rear tyres only and stays straight; with any steering the rear swings out and the car spins
19. **W and S together (moving, and from a stop)**: modern cars cut the throttle when you brake while moving; from a stop the brakes are stronger than the engine, so the car stays put
20. **Lift off at 120 km/h**: slows smoothly from engine braking and air; slower to slow down in neutral
21. **Let go of every key at 60 km/h**: coasts down and stops; a manual (and this automated gearbox) does not creep
22. **Switch to manual and back while accelerating**: the gear you are in stays; no jolt
23. **Full throttle in the middle of a 50 km/h corner (2nd gear)**: with traction control on, the rear stays in line; with it off a rear-drive car's rear steps out (power oversteer), and lifting off it grips again *(changed Dec 20: traction control added)*
24. **Handbrake on at a stop, full throttle**: holding the handbrake a driver also presses the clutch: the engine revs, the car stays put
25. **Clutch mode: change gear without pressing the clutch**: the gear lever won't go in (it grinds) unless the clutch is down
26. **Clutch mode: clean start in 1st with revs**: revs up, clutch comes up, the car pulls away (some wheelspin at full throttle)
27. **Clutch mode: clutch up in 1st with no throttle, then press the clutch**: the engine can't pull the car on idle with the clutch let up that quickly: it stalls; clutch down and restart
28. **Clutch mode: pull away in 3rd (on idle, and at full revs)**: on idle it stalls at once; at full revs it bogs down hard and pulls away slowly while the clutch slips (hard on a real clutch)
29. **Clutch mode: brake to a stop in 2nd without the clutch**: the engine is dragged below idle as the car stops and stalls
30. **Clutch mode: coast 4 s from 100 km/h, clutch held vs clutch up**: clutch in = like neutral: no engine braking, engine drops to idle
31. **Clutch mode: drive 1st to 5th, clutch at every shift**: smooth enough: revs drop at each shift, speed keeps rising
32. **One press of Q = one gear, and it stays after letting go**: (complaints: "needs two shifts to change gear", shifts that drop back to neutral when the key is released)
33. **Rolling backwards at 20 km/h in D1, throttle held**: the engine fights the backward roll (clutch slips), the car stops and drives forward; nothing odd with revs (complaint: engine sound and revs going wrong when moving backwards in auto)
34. **Automatic at a steady part throttle: no shifting up and down**: a good automatic picks a gear and stays (complaint: gearboxes "hunting" up and down)
35. **Donuts: full throttle + full steering from a stop (handbrake tap to start)**: *(Dec 20: with stability control switched off first, as on a real MX-5)* a rear-drive car spins its rear tyres and circles round a spot, sliding sideways (stability control off)

## Physics moves and simulation health (test/physics_edge.mjs)

36. **Burnout: W + S at a stop**: the brakes hold the front, the engine overpowers the rear brakes, the rear tyres spin and smoke; the car stays put
37. **Handbrake 180: 50 km/h, steer, pull Space**: the rear swings round and the car ends up facing back the way it came, nearly stopped
38. **Power slide: full throttle in 1st out of a 25 km/h corner**: the rear steps out; countersteer and ease off and it straightens; stability control keeps the slide smaller
39. **Launch: full throttle from a stop to 60 km/h**: about 3.5 to 4 s for an MX-5, with a chirp of wheelspin
40. **J-turn: 35 km/h in reverse, full steering, off the throttle**: the nose swings round; the car ends up facing the other way, ready to drive forward
41. **Scandinavian flick at 70 km/h: steer away, then hard into the turn**: the weight swings across and the rear slides out into the turn, more than a normal turn-in would
42. **Parked for 60 s (and 30 s on the handbrake with some throttle)**: does not move or shiver
43. **Same drive at 30 and 144 frames a second**: the same driving gives the same result on a slow or a fast computer *(Dec 20: now checked two ways: key presses on the same physics step must match exactly; presses up to 1/30 s late may move the end by under 3 m, since a quicker car made the old 1 m bound measure the player's timing, not the physics)*
44. **10 minutes flat out, then 30 minutes of mixed driving**: holds top speed steadily; nothing breaks however long you drive
45. **Weight transfer: hard braking, and accelerating in 1st**: a 50:50 car under 1 g braking puts about 70% of its weight on the front; accelerating puts more on the rear

## The road: a robot lap of track v1 (test/lap.mjs)

46. **Easy lap of track v1**: a robot driver gets round on the real ground (hills, banking, three surfaces) without leaving the road or touching a wall (about 3:35)
47. **Normal-pace lap**: the same, up to 150 km/h (about 3:12)
48. **Fast lap**: for information only (about 3:02; the plan expects about 3:05 for a good human lap)

## Track v1 and its ground (test/track.mjs)

49. **Track closes and matches the plan**: 4.45 km, 20 turns, the end meets the start
50. **Height profile**: river about 1,270 m, summit about 1,360 m, nothing steeper than 18%
51. **No part of the road overlaps another**: walls of different parts stay well apart (the switchbacks are the closest)
52. **Every metre has a part (city, river, mountain) and a surface (stone, gravel, asphalt)**: later layers paint by these
53. **Never plain flat**: banked turns (up to 7 deg on the mountain) and rolling crests and dips everywhere
54. **No steps in the road surface**: the height changes smoothly everywhere, across the whole width
55. **Cornering grip: asphalt > brick > slabs > gravel**: like real roads: dry asphalt grips best, brick paving a little less, worn stone slabs a little less again, loose gravel noticeably less *(changed Dec 20: the city split into brick and slabs)*
56. **The differences stay gentle**: gravel keeps about 80% of asphalt's grip, brick and slabs nearly all of it (his rule: ground physics "should not disturb the driving too much")
57. **Braking 100-0 by surface**: asphalt shortest, then brick, slabs, gravel longest, but never more than 45% longer than asphalt
58. **Gravel lane change at 80 km/h**: a quick lane change on gravel stays under control (loose surfaces grip more progressively, so the car slides more gently)
59. **Crests never launch the car, dips never slam it**: at flat-out pace the tyres always carry at least half their normal weight, at most 1.5 times
60. **No jitter**: over crests, dips, banking and surface changes, tyre load, body height and yaw rate change smoothly from one physics step to the next
61. **Every surface in one lap**: a robot lap crosses gravel, brick, slabs and asphalt
62. **The car sits on the ground**: it follows the road surface's height and slope at every step
63. **Walls hold** (5 cases): city walls, mountain rails, river barriers, a head-on hit and a handbrake spin into a hairpin rail: the car never gets through, loses speed and stays sane
64. **Brakes hold on the steepest slope (17%)**: a real car's brakes hold it easily
65. **Let go of the brake on that slope**: the car rolls back down
66. **Handbrake holds it parked on the slope**
67. **Hill start**: full throttle pulls the car away uphill from a stop
68. **Gravity**: coasting slows the car uphill and speeds it up downhill
69. **Banked turns lean the right way**: gravity helps pull the car into the turn

## Driving feel on keys (test/feel.mjs), from his test drive on Dec 20 2026

Keys are all or nothing here, as on a keyboard. Each case is one thing he felt wrong.

70. **Plain W + full A at low speed (pulling away, and at 30 km/h)**: with traction control on, the car pulls round the bend and never spins round, on every surface
71. **W from a stop in automatic**: shifts out of D1 and up the gears; only a short chirp of wheelspin
72. **Full W + full A in a bend at 50 and 80 km/h**: wheelspin never takes over; the rear grips and the engine does not sit on the limiter
73. **Hard braking from 100 km/h on each surface**: 36 to 38 m on dry asphalt for an MX-5; a little longer on brick and slabs, longer on gravel
74. **A handbrake slide ends by itself** (no drift helps, his call on Dec 20: "just work on actual physics"): tap Space at 60 km/h, let go, then lift, countersteer, hold W or keep A held: on every surface the slide is over within 3 s, within 2 s when you countersteer
75. **Steering keys at speed**: full lock is never more than 1.6x the angle the tyres can use, and takes the same ~0.2 s at any speed
76. **Reverse with S, then W**: R and backing up within a second; W brakes, then D1 straight away and the car pulls forward
77. **A lap of track v1 on keys**: a steady keyboard driver gets round with no spin-outs and no wall hits, and without Space the car never slides (under 15 deg)

## Tree trunks and big stones are solid (test/solids.mjs)

Added Dec 20 2026. The car is its body box; trunks and stones are circles worked out from the same placement the
trees and stones are drawn from (`solids.js`), with sizes measured from the models (`tools/vegetation/solid_sizes.mjs`).
Today every trunk and stone stands outside the walls and rails, so these matter once the walls open (open world).

78. **Head-on into a tree at 100 km/h**: a tree does not give; the car stops at it and never passes through
79. **Top speed into a tree, full throttle**: no passing through even at 200 km/h (240 physics steps a second)
80. **Full throttle against a tree for 5 s**: the car stays in front of it, wheels spinning
81. **Clipping a tree with one corner**: an off-centre hit swings the car round, as a real car spins off a post
82. **Reversing into a big stone**: the car stops at it
83. **Scraping along a row of trees**: costs speed, but the car keeps going (not a dead stop)
84. **Every tree model and stone model has its solid size**: trunk radius at the foot, stone footprint
85. **Every tree trunk you see is solid; bushes are not** (they bend)
86. **Stones standing 0.4 m or more out of the ground are solid**: smaller stones and pebbles the car rolls over
87. **No trunk or stone stands inside the walls**: nothing solid on the road or its verge
88. **A real trunk from the map stops the car**: the real placement and sizes, hit for real
89. **Looking up solids is cheap**: well under a millisecond, 240 times a second

## The road's look matches the road you drive (test/road.mjs)

Added Dec 20 2026 with layer 5 (road.js, roadmat.js). The road layer only paints and dresses the road: surfaces per
part, yellow lines, shoulders, kerbs, crash rails and walls. Grip, width and the wall line still come from track.js.

90. **The painted surface is the surface you drive on**: asphalt looks like asphalt where the grip is asphalt's, brick like brick, slabs like slabs, and so on (away from the 15 m blends)
91. **No road lines on brick, slabs or gravel**: the yellow lines are painted only where the road is asphalt
92. **The painted road sits exactly on the driven road**: same height, same lean, to the centimetre
93. **What you hit is what you see**: every rail and wall face stands on the wall line the car collides with (under 2 cm), and nothing pokes toward the road below 1.5 m
94. **No gap in the edges**: wherever the wall line runs there is a rail or a wall to see, both sides, whole lap (no invisible walls)
95. **Rail posts stand behind the rail**: never on the road side of the line
96. **The right barrier in the right place**: the outside of the three hairpins, rails where the land falls away, walls only where the hill rises, brick walls in the city, the river's barriers by the river
96b. **Plain walls are Peregrine banners** (his call, Dec 20): the retaining walls, hairpin parapets, dry-stone walls and gabions are drawn as racing banners on the same wall line, so the car still can't leave the road; the metal rails and the city's walls stay
97. **Painting the road changes nothing in the physics**: every track.js number is the same before and after
98. **Light enough for a laptop**: the whole lap's road, edges and posts in 3 draw calls and well under 350k triangles

## How each surface feels: road shape and suspension (test/ride.mjs)

Added Dec 20 2026 (his yes on the call, research in SURFACE_NOTES.md). Every surface has its own fine shape, made
from the ISO 8608 road roughness spectrum (asphalt class A, brick class B, slabs between A and B plus their joints,
gravel between B and C plus two tyre ruts). A four-corner suspension (`ride.js`, MX-5 numbers in the car file) rides
over it, so each axle's load goes up and down for real and the body moves on its springs. No made-up shake.

99. **Ride by surface**: at 50 and 80 km/h the body's vertical vibration is least on asphalt, more on brick and slabs, most on gravel, and inside the ISO 2631-1 comfort bands: asphalt "not uncomfortable" (under 0.315 m/s^2), paving under 0.63, gravel under 1.0
100. **Stone slab joints**: the knock comes once per slab (0.8 m), so at 40 km/h about 14 times a second
101. **Gravel ruts**: a car in the ruts stays in them (tramlining); driving across them moves the heading less than 1 degree
102. **Coasting 80 to 40 km/h**: asphalt rolls furthest, then brick, slabs, gravel least (rolling resistance 0.013 / 0.015 / 0.016 / 0.025)
103. **Wheels never leave the ground**: on a flat-out robot lap no tyre lifts and the lightest still carries half its weight
104. **The rough road stays gentle on a lap**: lap time within 2% of a perfectly smooth road, no wall hits, always on the road
105. **No jitter from the suspension**: the load changes curve smoothly from step to step (a wheel bounce, ~13 Hz), never a zig-zag
106. **Lift off W at high revs in automatic** (test/feel.mjs; Dec 20, his test: D4, let go, D6): holds the gear for 1.5 s and more after a quick lift; coasting on, up one gear at a time, never two within 0.7 s

## Chase camera (test/camera.mjs), Dec 20 2026 (his ask: drifting toward a wall put the camera behind it)

107. **Open straight**: the camera keeps its full distance
108. **Car against a city wall, camera swung toward it**: the camera slides along the inside of the wall, behind the car, never behind the wall
109. **Every 10 m round the lap, 8 directions, 3 places across the road**: the camera is never inside a wall or a hillside (real terrain)
110. **Eases back out, snaps in**: never hangs inside a wall, never jumps back out
111. **Something else solid behind the car** (houses add themselves with addCameraBlocker): the camera stops in front of it

## Mini map and curve signboards (test/minimap.mjs), Dec 20 2026 (his asks on a call: round, top right, turns with the car like GTA's; signs big on the real road, not on the map)

112. **Map turns with the car**: the car's arrow always points up, the map turns under it, the compass N sits on the rim where north is
113. **The coming curves show**: 150 m before each of the 20 turns, the turn is inside the round map and on the lit road ahead (600 m lit)
114. **Zooms out with speed**: 170 m to the rim at a stop, up to 380 m at speed
115. **A signboard before every turn**: Nepal-style warning triangles on the left, past the wall (nothing the car can hit), ~45 m before a bend in town and ~90 m out of town; hairpin signs on T7, T8 and T14; close S-bends share one sign
116. **The map and the signs change nothing in the physics**: the same 12 s drive with the map drawn and switched on and off gives the same car to the last digit; the track's numbers are untouched
117. **Light enough for a laptop**: under 1,200 points in the drawn loop, the road ahead worked out in well under a millisecond
118. **Signs readable from the car** (his test drive: they faced away): every board's picture faces the coming car; boards 2.4 m wide with the border (a real one is ~0.9 m), lowest edge 2 m above the road, wholly past the wall line

## The city's houses (test/houses.mjs), Dec 20 2026 (his asks on calls: "there should not be any wall, completely house"; houses thinning out toward the mountain; "one brown and two red" roofs)

The houses stand on the city's wall line, the line the car already collides with, so nothing about driving changes.

119. **What you hit is the house you see**: no house front (its stone step) stands nearer the road than the wall line, and on the bends none stands more than 25 cm behind it
120. **No house stands on a road**: every part of every house, street row and rows behind, is behind the wall line of every road
121. **No invisible walls in the city**: every metre of the city's wall line is a house front or a barrier (a rail or banner where the houses thin out, the low brick platform at the temple square and the signs); the old stand-in walls are gone
122. **Houses thin out toward the city's ends**: none in the first 25 m, about half the street built up, then most, then all of the core; lower houses at the ends
123. **Roofs: one brown, two red**: a third of the roofs brown, never two brown side by side
124. **The car can't drive into a house**: crashes at 100 km/h at 30 deg and 60 km/h at 80 deg stop at the front; no corner of the car gets inside a house (under 2 cm, the wall's own tolerance)
125. **Houses change nothing in the driving**: every track.js number is the same after placing them
126. **No tree or stone inside a house**: the trees and big stones round the city (the same placement the solids use) never land in one
127. **The temple square**: a pagoda on a raised brick platform on the inside of each of the square's two bends; the platform's face is the wall line, the temples well behind it and clear of the houses
128. **A town behind the street**: rows of houses behind the street's own (about two in the core, few toward the ends), none overlapping
129. **Houses are solid for the chase camera**: inside a house is solid, above its roof is not, the road never is (camera.js addCameraBlocker)
130. **Houses light enough for a laptop**: well under 600k triangles in full detail (rows behind use the simple version), under 70 blocks of street, one material
131. **Room for the city's curve signs**: no house where a sign's post stands (a short low brick platform takes the wall line there)

## Stability control on/off key (test/feel.mjs), Dec 20 2026 (his ask: an on/off like manual/automatic)

132. **T: stability control off, a handbrake drift holds on keys**: tap Space at 60 km/h, countersteer and pulse W: with DSC off the drift holds over 3 s without spinning on every surface; with DSC on (the default) the slide is pulled straight within 1.5 s, as before
133. **T pressed twice while driving straight at 100 km/h**: no jolt, the path doesn't change, and it is back on
134. **Stability control off: full W leaves D1, and a wheelspin slide can be caught** (his test on Dec 20: stuck in D1, spinning): full throttle from rest spins the tyres, then they grip and the automatic leaves D1 within 4 s (the spinning wheels have their own speed now, through the engine's and wheels' inertia, and the automatic reads that speed); spin W + A from rest, then countersteer and pulse W: caught under 45 deg and driving on. Donuts in 1st with stability control off still work (case 35)

## Water at the river (test/water.mjs), Dec 20 2026 (his calls: "feel like we are on water, but it should not affect the driving... a bit slower is good, but like dragging us towards the water is really bad"; "drive a while on water", about 80 m)

A thin sheet of water (6 mm, a little more where the road is flatter) covers the gravel straight for about 100 m where
it runs down to the river. The tyres plough through it: one force straight against the car's motion, nothing else.
Plan and research: game-map/river/PLAN.md.

135. **Water drag follows the rule for tyres in standing water**: 1/2 x density x speed^2 x 0.75 x tyre width x depth per tyre, rears half (EASA CS-25 AMC 25.1591), within 5% at 3 depths and 3 speeds
136. **About 80 m or more of water along the road**: 85 to 115 m under water, never deeper than the set depth (6.6 mm on the road, 12 mm where the river stands over the old bridge's deck, Dec 21)
137. **A bit slower than dry, nothing more**: flat out or lifting off at 60, 90 and 110 km/h, the car comes out under 15 km/h (flat out) or 20 km/h (lifting off) slower than on the same road dry
138. **Straight through, hands off**: the water does not turn the car (line within 0.3 m of the dry run, same yaw rate)
139. **One side in deeper water at 110 km/h**: the car does not turn at all (a real car is tugged toward the deeper side; left out on his call)
140. **Grip in the water is gravel's grip at every speed**: cornering at 60 km/h and tyre braking from 110 km/h match dry gravel within 2% (no aquaplaning; left out on his call)
141. **Gentle**: the water's slow-down is under 0.2 g at 110 km/h, always straight back
142. **Flat out into the water at 90 km/h**: the car still picks up speed through it, uphill
143. **A crawl through, a stop in it, pulling away again**: no trouble
144. **Parked in the water on the handbrake for 60 s**: does not move
145. **No jolt going in or coming out**: the water's pull changes by under 4% of its peak in any one physics step
146. **Same drive through the water at 30 and 144 frames a second**: same speed and line
147. **Robot laps still pass with the water**: under 1.5 s slower a lap than dry
148. **What you see is what you drive in**: the drawn water on the road is the physics' depth to the centimetre
149. **Light, and nowhere else**: river, pond and road water under 40k triangles in 2 draw calls (the falls 3 more); no water in the physics away from the river

## A second car: the Sabre WRS, all-wheel drive (cars/sabre_wrs.js), Dec 20 2026 (his ask: "make a good research before making physics... I don't want anyone imaginary AI slop car")

The whole bundle now runs on both cars: `node test/all.mjs` (MX-5) and `node test/all.mjs cars/sabre_wrs.js`.
Where a real rear-drive car and a real all-wheel-drive car behave differently, the case says what each does,
and checks each car against its own. Every number in the car file is from a named source or marked as an
estimate (sources: `game-car-wrx/PHYSICS_RESEARCH.md`).

150. **Real-car figures per car** (test/check.mjs): each car's own published 0-100, braking and skidpad (WRX: 6.3 s, 36.8 m, 0.95 to 0.98 g measured by CarExpert, Car and Driver, Edmunds); without a published figure, the old general bounds
151. **The centre diff's split** (test/awd.mjs): in a straight line on full throttle the front axle gets the spec's share (WRX 50%)
152. **The viscous centre passes push to the axle that grips**: front wheels light over a crest, full throttle in 1st: the front's share drops well under 50%
153. **All-wheel-drive launch**: full throttle from rest, wheels spin under 0.3 s (they don't spin at all on the WRX)
154. **Open axle diffs, stability control off**: full throttle in a tight 2nd-gear bend spins the unloaded inside wheel and its push is lost; with stability control on (it brakes that wheel) no wheel spins
155. **Lift-off mid-corner on the all-wheel-drive car**: tucks the nose in, the tail stays in line (under 8 deg)
156. **Full throttle mid-corner, all-wheel drive** (edge case 15 for AWD): the nose runs wide (turn radius grows over 10%), the tail stays in line, assists on or off. A rear-drive car's rear still steps out with them off
157. **Burnout, all-wheel drive** (W + S): every wheel is driven and braked, the brakes win, nothing spins, the car stays put. A rear-drive car still does its burnout
158. **Donuts, all-wheel drive**: still circles (over 2 turns in 10 s, within 30 m; rear drive within 20 m). With open axle diffs the unloaded inside wheels spin and take the push (the engine revs), so there is no big slide; a rear-drive car still slides over 30 deg
159. **Launch 0-60 km/h, per car**: a share of the car's own 0-100 time (rear drive 46 to 74%, all-wheel drive 40 to 74%, as it loses less to wheelspin)
160. **10 minutes flat out**: the top-speed bound is the car's own (3% over its published figure, else 270 km/h)
161. **Weight transfer, per car**: the load on each axle matches height/wheelbase x g within 4 points, from the car's own static split (a 58:42 car carries about 79% on the front at 1 g braking)
162. **Stability control lets the rear brakes off while it catches a slide**: full brake and full steering at 100 km/h stays under 25 deg on the nose-heavy WRX too (was 34 deg). Real ESP lowers brake pressure at wheels that add to the spin
163. **T key on the all-wheel-drive car**: stability control off, a handbrake slide at 60 km/h is caught with countersteer in under 2.5 s on every surface without spinning (an AWD car pulls itself straight; the rear-drive car's held-drift case 132 stays for rear drive)
164. **Handbrake slide ends by itself** (feel case 5): measured by the rear tyres' slide angle, which a tight slow circle doesn't fool, on both cars
165. **An open diff's spinning inside wheel revs the engine**: the push it can't hold spins the wheel up and the engine with it (donuts on the WRX with stability control off: about 5,000 rpm and the automatic shifts up, not stuck at 3,000)
166. **Each car's own body box hits walls, trees and stones** (spec.bodyHalf; the Sabre WRS 4.52 x 1.83 m body without mirrors, its box set back 0.27 m from the centre of gravity because the heavy engine sits up front; the old roadster 3.9 x 1.74 m): the solids and houses cases place their obstacles from the car's own size, so both cars pass the same scrape, crash and wall cases

The game now loads the Sabre WRS only (his call on Dec 20: "right now that one is the main car we have"; a car picker comes later). The roadster's file, model and every one of its checks stay, and GitHub runs the bundle on both cars.

## Visual effects (test/vfx.mjs, test/envfx.mjs), Dec 20 2026 (his call: "do all eight at once"; plan: game-map/vfx/PLAN.md)
Effects only: they read the physics' own numbers per tyre (vfxsignals.js) and never change the driving.

167. **Effects never change the driving**: a robot lap with every car effect running ends in exactly the same car state
168. **Steady cruise**: on asphalt no smoke, marks or dust; on gravel dust and light ruts, no black rubber, no smoke
169. **The surface decides the effect**: a sliding tyre on asphalt makes smoke and black marks (no dust); on gravel dust and thrown stones (no smoke, no black)
170. **Smoke comes from a HOT tyre**: none in the first second of a slide; the tread heats past the smoke point in a long slide and cools with its 5.5 s time constant
171. **Handbrake stop marks**: straight rear marks the length of the slide (within 0.5 m), none from the front
172. **Marks lie at each tyre's contact point and on the road** (a hard robot lap, banking included): within 5 cm
173. **Wet prints after the river**: the tyre's wetness halves every 25 m rolled; dry within 150 m
174. **Splash**: grows with speed and with water depth; none out of the water
175. **Brake discs**: heat on repeated hard stops (glow only above about 500 C), cool when cruising; disc mass scaled by the car's mass
176. **Sparks only from body contact**, never from tyres alone
177. **Caps never exceeded**: particles (1,500 soft, 500 bright, 300 bits) and the mark buffer (6,000 pieces)
178. **Stones bounce and settle on the ground; puffs drift with the wind and go**
179. **Same drive, same effects** (seeded randomness)
180. **Dirt builds on gravel, the river washes it, the body dries**
181. **Prayer flags** hang across the city streets only, at least 4 m above the road, in the Tibetan colour order; none without houses
182. **A passing car's gust**: none when the car is far, strongest as it passes, gone 40 m behind; flags swing gently in the breeze, strongly but capped in a gust
183. **Pigeons**: take off earlier for a faster car (time to reach them), only from closer than 6 m for a parked car, wheel at rooftop height, land again once the car has gone
184. **Leaves and litter**: never more than the pool, only near the camera, kicked up by the car's air (speeds capped), settle back, a slow trickle from near trees
185. **Rock slides**: 4-6 spots on steep far slopes, rare, never on the road, never out of view or next to the camera
186. **Splash at the ford's real depth** (about 7 mm of water on the road): plenty of drops and white sheets at 36 km/h, more with speed and depth; the ford wets the tyres and the body (first version only counted water over 1 cm, so nothing showed)
187. **Dust on the body fades on the road**: half of it blows and shakes off in about 40 s at speed on a hard surface
188. **First person (V)**: the eye sits in the driver's seat behind the wheel (70 cm above the cushion, inside the body), looks ahead with the car 4 deg down; V is used by nothing else
189. **A faint road-dust wake on straights** (RESEARCH-straight-and-water.md: every road's dust is lifted by a passing car, more with speed and on dusty roads): grows about as speed^1.5, more on old brick than on mountain asphalt, none standing still, never over 10% opacity
190. **Faint tracks now and then on a straight**: tyre tracks only through dusty patches of paving, short chirps on full-throttle upshifts in the low gears (Edmunds' WRX test), faint ABS marks under hard braking; none on a gentle drive
191. **Held at the start line** (countdown): the engine revs with the throttle and bounces off the limiter; a GO from high revs gives a short chirp and a small puff (dust on loose ground), a GO from idle nothing (RESEARCH-donuts-and-launch.md: an all-wheel-drive car can't do a brake-stand burnout)
192. **Donuts with stability control off**: a handbrake tap starts the rotation, then a smoky slide with black marks (over 2 turns in 10 s); throttle alone pushes the all-wheel-drive car wide, as owners say
193. **Where a donut fits**: the circle needs about 11.5 m of road (the WRX turns in 11.2 m kerb to kerb), so with T off, full lock, full throttle and a Space tap it does over 2 turns on the 14 m mountain road and the 12 m river crossing (started 4 m from the middle), while the 10 m city streets are too narrow: the car meets the wall
194. **Held car revving at a standstill stays in 1st** (automatic): with the drive cut (Space = clutch in) the gearbox reads the road, not the free-revving engine (it used to climb to 5th, so a donut from W + A + Space gave nothing); his inputs then give a donut
195. **The river washes the car and leaves drops**: the spray rinses the body dust, more the deeper and faster you go; water drops bead on the paint (low panels, and higher after a fast run); the drops stay on a parked car and the air takes them off at speed (real drops from check 196 on)
196. **Water drops: the air needed to move one matches the wind tunnel**: 125 uL drops start moving below 9.9 m/s, 200 uL below 7.9 m/s (Simon & White); small drops need more air (game-map/vfx/RESEARCH-water-drops.md)
197. **Parked windscreen**: small drops are held, big ones run down (Hooshanginejad & Lee 2022)
198. **Driving**: drops hold at town speed and go up the windscreen at speed, the top of the glass first and the base last
199. **The seat's forces move drops**: braking sends them down the glass, a corner to the outside
200. **Touching drops merge** (water kept) and a merged drop heavy enough runs down as a stream
201. **Drying** (Hu & Larson, Ranz-Marshall): tens of minutes in still air, a few minutes in fast air
202. **A whole windscreen after the ford**: parked keeps its drops; at 110 km/h the air clears the upper glass over the roof; never more than 160 drops
203. **Body beads** stay on a parked car and are blown back at speed, the upper doors before the low sills

## Crashes (test/crash.mjs), Dec 20 2026 (numbered from 300, so the effects list can grow without clashing)

His calls (call, Dec 20): real crash physics, the only punishment is the time you lose (no power or handling
damage), spins and flips come from the physics, R puts the car back on the road and it can drive at once, a blinking
ghost for 2 s so it can't hit other cars. Research and sources: CRASH_NOTES.md. Walls, rails and barriers now hit at
the point of contact, like the trees (`track.js` wallContacts, `crash.js` contact); the old line that calmed the
car's spin on every knock (not physics) is gone. Case 63 (walls hold) and 81 (a trunk corner spins the car) still pass.

300. **Head-on into a city wall at 100 km/h**: about 12 km/h left (crash tests: restitution 0.12 at 65 km/h, arXiv physics/0601168)
301. **Slow bump at 12 km/h**: bounces back at about 0.45 of its speed (the same crash tests at 18 km/h)
302. **Glancing 10 deg at 120 km/h**: keeps over 80% of its speed and runs on along the wall, no spin
303. **A corner hit turns the car, a flat hit through the middle does not**: the impulse lands at the touching point
304. **No hit ever adds energy**
305. **Cornering never tips the car**: SSF (half track / cg height, NHTSA) is 1.51 g for the Sabre, its tyres give about 1 g
306. **Tripped rollover**: sliding sideways into the river's low barrier lifts two wheels at 25 km/h and rolls the car over at 60 km/h
307. **Upside down**: the body slides to a stop on the ground; throttle and steering do nothing
308. **Tall city walls never flip it; a guardrail hit as tested (25 deg, 100 km/h) sends it back along the road on its wheels**
309. **R**: back on the road 10 m behind, in the middle, upright, standing, in 1st
310. **R in a timed lap**: going back never gains a checkpoint (and the game never puts it back over the start line)
311. **Ghost after R**: 2 s, other cars pass through it, walls still stop it, it stays a ghost while still on top of another car
312. **Same inputs, same result**: a run with R on a set step ends identical twice (ready for multiplayer)
313. **Cheap**: a step against a wall costs well under 0.1 ms
314. **Restitution follows the crash tests**: 0.45 up to 18 km/h, 0.12 from 65 km/h
315. **Scraping a wall at full throttle never beats the open road** (his case: 120 km/h at 8 deg, then flat out along the wall): the hit costs speed, friction takes 0.5 x how hard the car presses (crash models use 0.15, steel on steel 0.42-0.57), so a light scrape costs little, as in real life (his call Dec 20: keep real friction)
316. **Up on two wheels: less grip**: the two tyres still down carry the whole car, twice their load, so they grip less by the tyres' own load sensitivity
317. **The ghost after R is see-through** (pulsing between a quarter and half seen), not switched on and off (drawn only, main.js)
318. **Put on the start line after a roll**: a timed lap from the menu (or the benchmark) stands the car on its wheels, and it drives off; the clock runs from GO and never starts again in a run, so a wait, a roll back or a run-up counts (test/crash.mjs, test/laps.mjs)

## The land is the edge: boundaries and driving on the real land (test/edges.mjs), Dec 21 2026 (numbered from 330)

His direction (Dec 21): no invisible walls, no empty space you can see but can't reach, no random walls or filler,
nothing at the edges breaks; the whole map, not only the river. The whole-map plan, steps 2 and 3, which he said yes to
("proceed all"). Outside the city each side's wall line now stands on what the land puts there (edges.js, saved in
edges/plan.js): a rail or parapet over a real drop, a cut face where the hill rises steeply, and open ground out to
terrace walls, a boulder line, goat pens, the river's bank or the forest edge everywhere else. Past the road's shoulder
the car drives on the baked land itself (ground.js), read on the same triangles it is drawn with. Notes: EDGES_NOTES.md.
Cases 63 (walls hold), 95-96b (the road's edges) and 300-315 (crashes) moved to spots where a rail or a plain city wall
still stands.

330. **The saved boundary plan is the plan the land gives** (re-made by tools/edges/make_edge_plan.mjs after a bake)
331. **A real boundary on both sides of every metre outside the city**
332. **Rails only over a real drop** (the land falls 2 m or more within 15 m; a short rail is lengthened to 30 m)
333. **Open ground inside the boundaries is drivable**: under 0.2 % of it steeper than 32 degrees
334. **Every boundary stays nearer its own road than any other part of the lap** (no open ground joins two legs)
335. **The shoulder slopes onto the land with no step**
336. **Off onto open ground**: the car rides on the land (to the millimetre), slows, and the boulder line stops it
337. **The land's own slope pulls a parked car downhill**
338. **The open land is slower than the road**: the same full throttle gains less speed on it
339. **Every metre of a boulder line has a stone on it**: a stone on each spot of the boulder, forest-edge and river-bank lines, none standing in front of the line where the car meets it (test/edges.mjs)
341. **The line across the river is stones you see**: every one stands well out of the water, the next close enough that no car fits between (test/edges.mjs)

## The water at the crossing: waterfall, half-drowned bridge, pond (test/water.mjs, test/terrain.mjs), Dec 21 2026 (numbered from 350)

His calls (Dec 21, voice): a waterfall a little behind the river, the old wooden bridge almost drowned with the water
from the waterfall flowing over it, the river mixing into a big pond in an open field seen from the mountainside, more
water, the flow from the waterfall toward the pond, big splashes but no slip. The river stands 12 mm over the deck's
lowest planks; the car meets that water by the same drag rule (135) and keeps gravel's grip (140). Notes: WATER_NOTES.md.

350. **The old bridge is half drowned**: the river stands over its lowest planks (at least 8 m of the deck under it, 12 mm over the lowest), and the drag there is still under 0.2 g at 110 km/h
351. **Nothing of the bridge stands in the car's way**: the railing stands outside the barrier line, the deck is the road (no point above the deck inside the barrier)
352. **The water runs one way**: its surface never rises downstream from the spring to the end of the river; the fall drops 10 m, leaves the lip at the critical speed (g q)^(1/3) and lands in the plunge pool
353. **A big pond in an open field**: over 0.8 ha of open water, stones round the water and none on a road's boundary
354. **The water's own land shaping stays at least 22 m off every road** (the shelf and cliff, the pool, the pond and its meadow); the road-owned ground is untouched

## The river's current (test/riverflow.mjs), Dec 22 2026 (numbered from 370)

His call (Dec 22): "the river flow is still not that beautiful... how river flows". The current is a water simulation, baked
(water/river.bin); the foam rides on it. Looks only: the car's water (135 to 145, 350) is unchanged. Notes: WATER_NOTES.md.

370. **The baked current belongs to the river that is drawn**: a mark made from the land, the water's levels and the stones; when one of them changes, bake again (tools/water)
371. **Fast, but water**: no broken number, 2.5 to 6.5 m/s at the quickest, standing waves of 8 to 40 cm
372. **From the falls, across the road, to the pond**: drops of water let go in the pool get there; none leaves the river
373. **Round its boulders**: slack or turning back behind them, quick beside them
374. **The waves are in the water's own shape**, under 60,000 triangles, and no water hangs in the air beside the falls
375. **It spurts where it breaks on its stones**, never on the road, 26 a second at most

## Sound (test/sound.mjs), Dec 22 2026

Nobody can listen inside a test, so the sound is measured, from the same code the browser runs. Notes: SOUND_NOTES.md.

377. **The engine sings at its firing speed** (two bangs a turn), half orders 12 to 45 dB under it
378. **Unequal headers give the off-beat boxer rumble**
379. **Opening the throttle at the same revs** makes exhaust and intake at least 9 dB louder
380. **The turbo lags and breathes out on the lift**
381. **The rev limiter stutters at the redline**
382. **Tyre noise grows with speed as on real roads** (7 to 14 dB for double the speed)
383. **Gravel is the loudest and brightest ground**
384. **Stone slabs knock once every 0.8 m**
385. **Sliding squeals on asphalt and only digs on gravel**
386. **The cabin takes the highs away**
387. **No broken sample, never over full scale** in a drift, a wall, a rail and the ford
388. **A crash is heard as what it hit, a few times and not hundreds**
389. **Driving into the river splashes once**
390. **A harder crash is louder**
391. **An upshift with W held: the engine lifts and its revs fall to the next gear**
392. **The sound only listens**: the car is the same after it
393. **Birds belong to their place, and the summit is quiet**
394. **The waterfall roars, the summit almost whispers**
395. **Nothing repeats**
396. **U is silence, and the volume turns it down**
397. **Any car has a voice**, limited at its own redline
398. **Everything at once costs the audio thread under a third of one core**
399. **It runs in the browser's bare audio thread**, at 44.1 kHz too
400. **A recording plays only in its place, with no hole where it starts again**
406. **Everything the map has is heard beside it and not from far off**: every stall, shop, farm, goat shed, mill, shrine and rapid (Susheel, Dec 22: "everything the map has")
407. **Nothing starts or stops at once** round the whole lap (it found the river heard on the mountain road, 45 m above it, and cut off after ten metres)
408. **Market fruit is heard landing**, leaves are heard when the car stirs them, trunks and posts as they rush past
409. **The plane's sound arrives late** and its pitch falls as it goes by
410. **Each of these sounds is there by itself, and none shouts**
411. **The horn**: two notes, loud, softer from the seat, and the street answers
412. **Switches, stalks, the signal's relay and the handbrake** are heard in the seat, not from behind the car
413. **Every control in the cabin has its sound**, and none sounds at rest
488. **Every switch of the Sabre, pressed as its key does it, is heard in the seat**, and nothing sounds at rest

What you really hear while driving (test/soundmix.mjs), Dec 23 2026, after Susheel's first drive by ear:

489. **The engine is what you hear**: 12 dB over tyres, air and world together, 6 at idle and off the gas, from behind and from the seat
490. **Driving, the world speaks at most three times a minute**, and leaves only in the jungle
491. **Nothing comes by the clock**: 7 to 18 s between two random sounds, never the same one within 90 s
492. **A crash is a bang**: over the engine and the scraping, louder the harder the hit
493. **Leaning still against a wall makes no sound**

## The living world: leaves, birds, planes, market, sky (test/envfx.mjs), Dec 22 2026 (numbered from 360)
Looks only: none of it touches the driving.

360. **The flags feel the car**: its height reaches the shaders counted from the same zero as theirs (it was 1,300 m off, so none ever moved for it)
361. **Leaves lie on the road itself**, not only in the gutter, and are laid more than 70 m ahead, where they grow in unseen
362. **The car throws up the leaves in its way**
363. **Birds stay over the land**: soaring ones 20 m or more over what is under them now, flocks clear of it (some flew inside the hills)
364. **Nearly always a bird in the sky ahead** (over 80 % of the time within 350 m), and a flock that crosses every 12 s or so
365. **Birds at the road fly up in time**: every group on a lap, and the car never passes through one
366. **Cloth hangs free**: the gates' flags, the stalls' flaps and scarves move in the shared wind, their roof cloths billow, the wood stands still
367. **Fruit rolls off the market's tables** only when the car rushes by, some of it onto the road, none through the ground; full tables again later
368. **The cloud cover swells and thins** round the look Susheel picked (21 to 53 %, middle 37 %) and never repeats within 10 minutes
369. **White trails** of far airliners hang in the sky over 90 % of the time
370. **The small plane crosses where the camera looks**, clear of the hills

## The new Sabre, what is alive in it (Dec 22 2026)

401. **The steering wheel you see** follows the road wheels at 9 to 1, never faster than a hand (10 rad/s), the same at any frame rate (`test/carlive.mjs`)
402. **The lever goes through its gate** from any gear to any other, with the clutch down and the throttle lifted, and quick changes end in the right gear
403. **The meters tell the truth**: speed, engine speed, fuel, heat; the fuel is only to look at, the car never runs dry
404. **The lamps**: brake lights within a tenth of a second, reverse, handbrake, stability control off, all four corners blinking after a crash
405. **What moves in the car stays its own piece** when the car is joined, each at its turning point (`test/carjoin.mjs`)

## The driver (test/driver.mjs), Dec 22 2026 (Susheel: "while changing the gear, the driver should go on hand on gear and change. While turning the steering should turn with the driver hand")

460. **The driver fits this cabin**: wheel, knob, handbrake and pedals are where `tools/car_sabre2/cabin.json` says; a moved cabin fails here
461. **Hands on the wheel**: lock to lock both arms reach, the flat bottom is followed, one hand always holds, and hands take new holds
462. **Every gear change by hand**: all 56, the hand on the knob while the lever moves, the clutch down, the hand back on the wheel; quick ones end in the right gear
463. **The handbrake** is pulled by the right hand while the left steers; a gear change waits
464. **The feet**: a pedal goes down only when the foot is on it
465. **A crash** throws the driver into the belts and back; after R they sit as at the start
466. **100 seconds of wild driving** at 30, 60 and 144 frames a second: no broken number, the arms stay on
466b. **The helmet is clear of the headrest, the roof and the side**, also with the head thrown: read from the car's own model, so a new body or seat is seen at once

## The city's windows, doors and shops (test/windows.mjs), Dec 22 2026 (Susheel: "proceed to them as well", the list with "City windows: many are plain black holes")

380. **The houses did not move**: same spots, sizes and walls as before their windows were done
381. **No opening is left empty**: every window, door and shop bay of every house is drawn, near and far, with sound numbers
382. **What a pane tells the shader comes back whole**, also after the graphics card's rounding
383. **No two houses alike**, the same on every start and every computer; neighbours sell different things
384. **Nothing new in the car's way**: goods, shutters and boards stay behind the front of the stone step
385. **Signs fit the shops and face the street** (until now every shop sign faced into its house and read backwards)
386. **No flat dark window is left outside the city**: every window and door of the village houses, farms, tea shop and mill is drawn, near and far
387. **The village houses differ, and somebody lives in each**: no two alike, none with every shutter closed, the same on every start

## The hills and the gravel at the ford (test/hills.mjs), Dec 22 2026 (numbered from 420)

420. **Nothing is carved where a car can come**, or in the river
421. **No farm, house or set piece had the ground carved from under it**
422. **The drawn hills have no crack** between fine and coarse
423. **What stands on the land stands on the drawn land**
424. **The hills' scrub grows on earth, on the ground, clear of the road**
425. **Beside the road at the river the wheels stand on the gravel you see** (they floated 25 cm over it)
426. **In deep water beside the ford the car wades**, no deeper than its sills
427. **No kerb between road, gravel and river**, only the slope of the bank
428. **On the ford's approaches the shoulder runs out onto the land**, drawn and driven the same

## Round the game: controls, screens, timed lap (test/controls.mjs), Dec 22 2026 (Susheel: "wrap up everything")

440. **The arrows drive like W A S D**, and keys and a controller work together
441. **A controller**: triggers and stick as far as they are pressed, nothing at rest, a button counts once, pulling it out pauses the game
442. **It shakes** with rough road, slides and hits, never at rest, at most ten times a second, and can be switched off
443. **What the player changes is remembered**, the car's switches and full screen too, only that, and a blocked or broken storage does no harm
444. **The first key drives**; a pedal or steering key still counts as pressed, any other does nothing more; Esc stops time, the menu takes the keys, Esc leads back out; the same with a controller
445. **Only driving has keys**: the game knows no others (the test holds the exact list), all of them are on the menu's page, every setting has a row in one of six sections, and any other key changes nothing, on the start screens, in the menu or on the road (also `tools/measure/play.mjs`, 50 stray keys)
446. **The timed lap**: the gap to the best lap while driving, a time for each third, the parts add up, an older kept best lap still counts
447. **Wrong way** shows only when driving nose first against the lap for a moment
448. **Tyre marks at any frame rate**: unbroken at 60, 20 and 12 frames a second (`test/vfx.mjs`)
449. **The sun's flare stops at a house** and dims in a tree (`test/worldmap.mjs`); the camera jolts on a tree or a stone as on a wall

## The template: worlds, cars and setups as files (test/template.mjs), Dec 22 2026 (Susheel: "complete template of how to make more worlds tunes and cars")

450. **Every world, car and setup in the lists is sound**: nothing missing, nothing misspelt, the model is there
451. **Every setup stays within its limits**, drives, and leaves the car itself as it is
452. **A mistake is said in words**, with where it is, instead of a frozen or black page
453. **No code names one world's turns or one car's file**
454. **A car with any number of gears** changes up to its last
455. **Every world in the list can be driven**: the lap closes and nowhere touches itself, no land in the road, the edges fit, a careful driver gets round (`tools/worlds/check_world.mjs`)

## The camera's views (test/cameras.mjs), Dec 22 2026 (Susheel: "different camera angle on V")

460. **The chase view is as it was**: the old camera's own sums, run beside it for a whole lap, to a thousandth of a metre
461. **Six views, ahead, left, right and behind, round the lap at speed**: never inside the car, a wall, a house, a tree, a stone, the land or water
462. **No view looks straight down on the roof**, also when a wall pushes it in
463. **The views glide**: no jump against the car between two pictures
464. **Reversing into a wall, sliding against it, a hard crash, a roll, a spin, R**, at ten places: never inside anything
465. **Looking round the parked car**, near and far, low and high, also against a wall: the same
466. **A trunk in the camera's way**: it slides round it
467. **The look round stays while the car stands and goes home when you drive**
468. **With the game paused it still turns**, by mouse and by stick
469. **Only the driver's seat is inside the car** (the cabin's sound, the mirrors, the hidden head)
470. **V goes through all and back to the first; the choice is remembered**, and blocked storage does no harm
471. **A car brings its own numbers**, and one that brings none gets them from its size

What the views show of the car itself (test/carviews.mjs), Dec 23 2026 (Susheel's photo of the bumper view, looking out through the grille). It draws the
model that is really in the game, triangle by triangle, for every car in the list:

472. **No view looks at the car from inside its bodywork**, and none has a part of it before the lens: standing, flat out, braking, sliding, crashing; ahead, left, right, behind
473. **From the bumper the car is left out of the picture**, whatever its nose is like, and still throws its shadow
474. **The bonnet is in the bonnet view**, low in the picture
475. **The wipers never sweep before the bonnet's lens**
476. **From the driver's seat the road ahead is in view**: a car whose driver's eye nobody measured fails
477. **The test sees the fault it was made for**: the bumper view as it was on the finished Sabre fails it

## The car's switches and lamps (test/carlive.mjs), Dec 22 2026 (Susheel: "back light hitting headlight horn and all button mechanism of car")

480. **Every switch is one function**: `press(cabin, name)` for a key, a controller button or a test, and a wrong name does nothing
481. **Turn signals** blink together, go off by themselves after the turn, and hazard beats them
482. **Lights** go round: automatic, low, side, off; automatic comes on in the dark and stays steady in a flickering shade
483. **High beam and fog lamps** each on their own switch, each with its own lamp in the meters
484. **The horn and the washer** work while held; the washer makes the wipers sweep
485. **Wipers** finish their sweep and rest at the bottom
486. **The windows** go down and up at a real speed, and stop at the ends
487. **The lamps' light on the world**: brake is brighter than tail, high reaches further than low, and all off is nothing

## The city's small walls (test/citywalls.mjs), Dec 23 2026 (Susheel: "this single thin wall is just thin paper")

500. **Every small wall is a real wall**: at least 30 cm thick, and one wherever two houses don't meet
501. **What you hit is the wall you see**: nothing but fallen bricks at its very foot stands before the wall line
502. **No open slit between the houses** a car could look for a way through
503. **No two walls alike**, and hardly ever the same top twice in a row
504. **The car stops at the wall**, at a slant and nearly square on, and never gets into the bricks
505. **They are cheap**: no draw call or picture of their own

## Crash damage (test/damage.mjs, tools/measure/crash.mjs), Dec 23 2026 (Susheel: "to much crash should look like they are crashed and damage actually")

510. **A real crash test comes out right**: 1,850 kg at 56 km/h into a wall ends about 44 cm shorter
511. **The harder the hit, the deeper**, a bump bends nothing, and it never goes into the cabin
512. **Hits add up**: a second one goes on from the first and is met by harder metal; mended, the car is as new
513. **Damage is where the hit was**: the nose moves most, the wing less, the doors and the tail stay; a tree goes in deep and narrow, a rail at its own height
514. **Lamps break first, then a part hangs, then it is gone**, each by its own numbers
515. **What the physics writes down reaches the right side of the car**: front, side, behind, lying on its side, on its roof
516. **Every car's list fits its own model**, and what hangs has something to hang from
517. **A crash builds no shader, holds no frame up and leaves nothing in memory**, and R makes the car whole (tools/measure/crash.mjs)
518. **A crushed nose is drawn at the wall**, not a nose length before it, and the car gives that back as it rolls away

## Crash sounds (test/soundmix.mjs), Dec 23 2026 ("crash sound are not good")

530. **A crash has no note in it**: no line of its spectrum stands 20 dB over its neighbours, whatever is hit
531. **It is a crush and not a tick**: loud for 0.1 to 0.45 s, over in 2, a light one shorter
532. **The car is in every crash that stops it**, a wooden fence too
533. **What the damage breaks is heard**: a pane in the highs, a part as hard as it lands
534. **At rest on its roof the car is silent**, one slam is one hit, and each broken thing is told once
535. **Scraping catches and lets go**, it is no even hiss
536. **The crash is a recorded one**: light, middle and hard, four takes each, with rail, wood, stone, glass and falling parts; small, and every source written down as CC0
537. **The harder the hit, the louder its recording**, from a bump to a wreck
538. **Never the same take twice running**, thirty hits at once stay sound, and all of it ends

## Weak computers (Dec 23)
539. **Every known graphics chip gets the level that suits it**, the usual weak laptop gets Lite, a strong one still gets High
540. **A missing fact never raises the level**: memory, threads, the chip's name or squeezed pictures not told, in every combination; nothing known at all is Lite
541. **A start that never came to an end starts lighter**, two crashes lead to Lite and no further, the player's pick comes back when they say so, another tab or a sleeping computer is no crash
542. **A computer that ran a level well keeps it**, version 1's drive record included; one that was too slow starts a level lower
543. **A frame limit holds a steady 30** on a weak chip and lets go where there is room; the lighter levels never draw more points than they may
544. **What the car drives on or hits never reads the picture quality**, and every trunk and stone within its reach is drawn at every level (`tools/measure/solid.mjs`)
545. **Every small picture is there** and has its big one; Lite's stay under 20 MB

## The start screens and the garage (Dec 23, test/controls.mjs and tools/measure/screens.mjs)
546. **No stray key and no button but A starts anything** on the title; Enter, Space, a click or A picks; Esc and B go one step back on every screen and stop at the title
547. **The cursor starts on the last choice**, steps over a card that is not ready, and such a card can't be clicked
548. **Every entry of Simulation has a start and pause rows of its own**; only finished games can be picked
549. **The garage is lit by its own strips**, brightest under them and on the car; the camera never leaves the room
550. **The cards' pictures are true**: the world's own lap, the outline of every finished car
551. **The garage leaves the world as it was**: the car on the same spot, the sun as strong, everything drawn again; nothing but the car and its room is drawn in it
552. **Free drive starts behind the line, Time lap on it with 3, 2, 1**; Free drive ends a lap where the car stands, the main menu ends the drive
553. **A setup picked in the garage loads the game once** and comes back to the garage, with the same mode ready

## The co-driver (test/codriver.mjs), Dec 23 2026 (picked from what Simulation still missed)
560. **Every corner has its call**, the same way round as the sign beside the road, hairpin for hairpin
561. **Every word any track can need is recorded**, short, with its licence written down
562. **Every corner is called on every lap**, by a slow, a middling and a fast driver
563. **No call is late**: the words are over before a hard driver has to brake, half a second to spare
564. **The faster the car, the earlier the call**
565. **After R the corner ahead is called again**; without it each is said once
566. **Standing still or the wrong way round it keeps quiet**
567. **The next lap has all its calls again**
568. **While it says nothing the game sounds the same**, to the last bit
569. **The car leads**: pulling, the voice is quieter than the car; at idle it does not shout
570. **Off is off at once**, a word nobody recorded is left out, two recordings of one word take turns
571. **In the page** it loads at the first key, speaks in a drive, not in a replay, and remembers that it was switched off

## The replay (test/replay.mjs, test/replayfilm.mjs), Dec 23 2026 (REPLAY_NOTES.md)
572. **The same drive again, to the last bit**: countdown, gears, handbrake, a wall, a tree, broken pots, R
573. **The driver's inputs alone are enough**: between two jumps nothing has to be put right
574. **Any moment can be jumped to**, forwards or back
575. **It offers the last lap, the last crash with what led to it**, and the whole drive
576. **The tape is small** and recording costs next to nothing
577. **The shots follow each other without a hole**
578. **Most of the film is from the roadside**
579. **No camera stands in the car's way, and each sees it**
580. **A crash is not cut in two**
581. **The same drive gives the same film**, wherever you jump first
582. **The car stays in the picture**
583. **While driving the sound is what it was**, to the last bit
584. **From the roadside the car is loud as it passes**, higher coming than going
585. **Another camera makes no click**

## The ghost and the timed runs (Dec 23, test/runs.mjs)
586. **Four runs, one clock** (runs.js, laps.js): the whole lap, City, River and Mountain, which together are the lap
587. **A short run is timed from its start to its finish and ends there**; backing up first costs time, cutting across is no run, another run in the middle of one ends its clock
588. **Medals:** three times a run, bronze the longest; a mistake in them is said when the world loads
589. **The ghost drives where the car drove**: at most 2 cm beside it, one jump at an R, under 45 KB a lap; a damaged recording is no ghost and no fault
590. **A best lap from before stays where it was**; each run, car and setup has its own, and a browser that keeps nothing still plays
591. **The ghost's light car** is the car's own size and under 6,000 triangles, and **nothing in the physics knows it**
592. **The words of a run**, and no key of its own
593. **On a short run the co-driver calls every corner**, in time, from its standing start
594. **The additions meet** (`tools/measure/together.mjs`): the replay of a run has no ghost in it and changes nothing; Start again after a run, a crash or a replay is a whole car on the line; a best lap from version 1 stays

## Race: driven like a driving game (Dec 24, race.js, test/race.mjs)
595. **The car's own file is only read**; cars keep their order, a strong one keeps all its power
596. **The player drives**: with no key it goes straight on at 144 places and speeds, with W down nothing holds it back
597. **Bends**: tighter than in Simulation at every speed, no slide; flat out from side to side, braking or lifting in a bend it never spins and never drifts by itself
598. **A drift** by Space or by S tapped with W down, from 40 to 180 km/h: holds on W alone, the key into the bend opens it and turns tighter, the key against it or W let go ends it, no swing to the other side, the front wheels move with the keys
599. **Laps by four beginners**: quicker than in Simulation, less than half the hard hits, no drift they didn't ask for; `node test/race.mjs all` does it for every car there is
600. **A hit is as hard as in Simulation**, knocked round it comes back into line; any keys for minutes, all three gearboxes; the replay drives it again to the last bit, also when Gameplay changed in the middle
601. **Simulation is the same car, bit for bit** (`tools/race/same_drive.mjs`, against another version's folder)
602. **Race, Career, Free play in the whole game** (`tools/measure/play.mjs`): on there; its row in Settings, Gameplay turns it off and on where the car stands, in Simulation too, with best laps of its own and the real ones untouched

## The first house (Dec 24, homestead.js, test/home.mjs)
605. **Every car there is** drives from the yard down to the road, up again, into the garage and backwards out of it, and touches nothing; no step under the wheels where road, drive and yard meet
606. **Every wall of it stops a car** at 45 km/h, from every side it can be reached; twelve wild drives of 20 s get out only by the gate
607. **Nothing floats and nothing pokes through**: the land lies under the paving everywhere, every wall goes down into it
608. **R** in the yard: back to where the car waits; on the drive: its middle; on the road as ever
609. **Everywhere else the car is the same to the last bit** (`tools/race/same_drive.mjs`, against the version before)
610. **Four empty places** in the yard, level with the paving, clear of every wall

## Loading (Dec 23, index.html, serve.py, test/loading.mjs)
603. **A file that doesn't arrive**: the page loads again by itself, three times at most, then says what to do; an error in the game is said at once; no endless loop, also with the page's storage blocked or the server gone
604. **Another project's service worker on the same address** is taken off once, before `main.js` is asked for; nothing else of it is touched

## Missions and money (Dec 24, missions.js, test/missions.mjs)
611. **Every gold box lies where a car can stand**, on the road's own height, no corner in a wall, no prop or tree in it
612. **From class to class** less time, more pay, a smaller space; every class has cars, and every car fits every space
613. **A box asks once**, when a car comes into it and stands: not in passing, not one that was put there, not again before it has been outside
614. **Every mission to its end, in every class, easy and real**: held for 3, 2, 1, paid by its time, nothing when it is too late, nothing for driving through the last box
615. **Turning round and crossing the line again is no lap**; parked means all four corners inside, either way round
616. **The wallet** adds up, keeps the best, is there for the next page; two pages open at once lose nothing; one that can't be read is empty, and a browser that keeps nothing still plays
617. **The words and the map** say what the numbers say
618. **On the whole game** (`tools/measure/missions.mjs`): the page, every kind driven to its pay, Start again, stopped, too late, the map's lists by key and click, another car for it, time laps untouched

## The paint (Dec 24, test/paint.mjs)
619. **The colour goes on the body and nothing else**, on every car: no stripe, trim, wheel, lamp or glass takes it, and no shader is added
620. **Back to its first colour is exactly the car as it came**
621. **Each car keeps its own**, also when only looked at; a colour that is gone, broken or can't be kept never stops the game
622. **White and grey stay without a tint** at every angle; the first colours look as before
623. **The page**: the arrows go through every colour once, the bars stop at their ends and begin with what is on the car, the mouse pulls and picks only there

## Driving together (Dec 26, friends.js, test/friends.mjs)
624. **What goes over the line comes back the same**, and 40,000 broken or made-up messages neither stop the game nor put in what no car could do
625. **Another player's car is where it is on their own screen**: within centimetres from one city to Europe, real physics and easy driving
626. **Two cars that touch are felt by both**, about equally hard, on good lines and bad ones; a few seconds later both see the same
627. **Soft when it has to be**: after R, in the menu, on a dead line, on arrival inside another car; hard again once they are clear
628. **One clock for all**; a line that breaks is said, and taken up again by itself
629. **Eight players and no more**, eight names; nobody comes in from another page; one who floods the room is held back

## A race between friends (Dec 27, friends/race.js, test/friendsrace.mjs)
630. **The 14 tracks as they are raced** are as long as alone; eight cars stand on the road behind each start line, a car length apart, none at the edge, in a wall or in another
631. **What is said about a race** is checked like everything from outside: only a track, a car and numbers of ours; 20,000 broken messages are harmless
632. **One moment for GO**, once every computer shows the new place (12 s at most): all cars held to the last step before it, and off in the step after it, also over a bad line; GO, the places, the gaps and the times are the same on every screen
633. **Nobody is in the way**: a car that isn't in the race and one that is drive through each other; those in it touch as always
634. **Which cars may**: the same class, the same car, or any; another car or another way of driving on the way ends the race for whoever changes. No car's physics is touched
635. **Trouble**: a line that breaks and comes back, a menu that is open at the start, somebody who leaves, comes in the middle, never gets there, two who ask at the same moment
