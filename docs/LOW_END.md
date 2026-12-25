# Weak computers

Dec 23. Other laptops opened the game over the local network (`http://<number>:8000`) and crawled, "the whole PC starts lagging", and one went down. This page says why, what
the game does about it now, what each level costs, and what nobody has tested yet.

## Why it was too heavy

Version 1 started every computer on High, and its Low showed the same world: 5 million triangles a frame on average and 8 million in the jungle, 890 MB on the graphics chip, 334 MB to download,
500 MB for the page itself. A laptop without a graphics card of its own keeps all of that in the 8 GB it shares with Windows. Every point on the screen looked up about 130 to 200 pictures. And over
a network address the browser hides its store for finished pictures, so all 116 big pictures were unpacked and squeezed again at every start, on every processor thread.

## The five levels

| | Lite | Low | Low in version 1 | High |
|---|---|---|---|---|
| Meant for | a built-in chip and 4 to 8 GB, or an old small card | a newer built-in chip with 16 GB, a small card | | a graphics card of its own, 6 GB or more |
| Triangles a frame, average over the lap / most | 1.4 / 2.0 million | 2.5 / 3.4 | 5.1 / 8.0 | 5.7 / 8.7 |
| Draws a frame, average / most | 310 / 420 | 620 / 760 | 860 / 1,050 | 970 / 1,170 |
| On the graphics chip: pictures, shapes, screen | 210 + 150 + about 30 MB | 480 + 180 + 40 | 630 + 260 + 40 | 1,180 + 260 + 75 |
| The page's memory: most while loading / while driving | 420 / 240 MB | 570 / 290 | 630 / 510 | 1,250 / 560 |
| Download | 52 MB | 100 MB | 334 MB | 334 MB |
| Shaders | 76 | 93 | 93 | 100 |
| Pictures looked up for a point on the road, at most | 32 | 191 (far fewer in fact: the long branch is cut off) | 206 | 206 |
| Points drawn at most | 0.8 million | 2.1 million | no limit | no limit |
| Frames a second | 30, and 60 where there is room | 60 | no limit | no limit |

Since the engine (Dec 24, [ENGINE](ENGINE.md)) every level takes less than this table says, and Medium, High and Ultra too keep to 60 frames a second unless the menu says otherwise.

**Medium, High and Ultra were version 1 to the last bit then**: every call to the graphics card is the same (`tools/measure/fingerprint.mjs`, 12 places each, compared with `2121b6f`).
Counted on a machine without a graphics card, chase view, every 80 m, no resolution steps. MB as the card stores them.

**The budget Lite is held to is Peregrine's own choice**, from the makers' figures for an Intel UHD 620 with 8 GB, not from a drive on one: 2 million triangles, 450 draws, 400 MB on the
chip, 250 MB for the page once it drives, 60 MB to download, 35 pictures a point. `node --expose-gc tools/measure/measure.mjs lite lap` counts it.
The wide land (Dec 25) keeps to it but for three: 2.2 million triangles and 510 draws at the tunnel's north mouth, 430 MB on the chip and 61 MB to download. The ground's two maps stand at half size there on Lite, and rails, poles and wires are left out past 900 m on every level.

## What Lite leaves out, and what it never does

One file says it all: `scenery.js` (FULL, LOW, LITE). Leaves in the light model only, flat trees from 48 m, no tree past 460 m, thin grass to 32 m, plain houses from 55 m, sun shadows to 75 m
(past that the baked map of the valley's shade), one shadow reading in place of 28 (`litelight.js`), surfaces painted from two or three pictures in place of thirteen (`litepaint.js`), pictures
at 512 (`small/`), no corner shading, no moving reflection in the paint, no birds and falling leaves, and the picture drawn straight on the screen without glow, motion blur and light shafts (`direct.js`).
Farms and roadside houses end at 1,500 m, rails, poles and stones at 600 m; tea hedges stand to 62 m, and a painted cloth goes on from there.
Its sun, sky, haze, clouds and colours are the same.

**Never different:** the road, the walls, the ground under the car, the water it drives through, the physics, the sound, and every trunk and stone the car can hit. Those are drawn wherever the car can
reach them (`tools/measure/solid.mjs`: 11,399 looked at, none missing). Nothing in `physics.js`, `track.js`, `solids.js` or `vegplace.js` may read `scenery.js`; test 544 says so.

## How the level is picked (`level.js`, before anything is loaded)

1. `?q=lite|low|medium|high|ultra` in the address: for that visit.
2. The player's pick in Settings, Picture quality. **Auto** is the start and shows what it chose and why.
3. Auto (`device.js`): the graphics chip's name, then held down by memory, processor threads and picture formats. A missing fact never counts in the computer's favour.
   A chip nobody here knows gets a test of a moment (`testDraw`), and Medium at most.

| Computer | Level |
|---|---|
| Intel HD, UHD, Iris Plus; Radeon R2 to R7, Vega 3 to 7; GeForce 710 to 940MX; phones; no graphics chip at work | Lite |
| Any built-in chip with 8 GB or less, or 4 threads or fewer; any computer with 4 GB | Lite |
| Iris Xe, Arc in the processor, Radeon Vega 8 and up, 680M, 780M with 16 GB; GeForce MX, GTX 750 to 960M | Low |
| GTX 970, 1050, 1650; RX 570, 6500; Apple M; a stronger card with 8 GB or with memory not told | Medium |
| GTX 1060 6 GB, 1070, 1660, every RTX; RX 5600 and up; Arc A5 and A7; Apple Pro and Max | High |
| Ultra | by hand only |

Which chip belongs where is Peregrine's own choice too. No list of real drives stands behind it.

4. What was learned on this computer (`guard.js`, kept in the browser): a level that ran well for a minute stays, whatever the chip is called, and **version 1's own drive record counts**, so a laptop that
   drove High goes on with High. What version 1 kept as its quality is not read: the key O wrote it, often by accident.

## While it drives

- **Resolution first:** it drops in steps when frames run long, as before.
- **Too slow at the lowest resolution** for 20 seconds: a small window offers the next lighter level, and Auto takes it at the next start anyway. Hardly moving for 8 seconds: it loads again by itself after 12 seconds, unless the player picked the level by hand.
- **Lite rests between frames** (`quality.js` `createPacer`): 30 a second leaves the chip time for Windows, which draws its desktop on the same chip. That is what stops the whole computer from lagging. It tries 60 now and then.
- **After a crash:** the page keeps a mark that it is running. A start that finds the mark open begins on Low (from Low: on Lite), says so, and has a button to go back. A second crash can't lead to a third on the same level.

## Checks

`node test/lowend.mjs` (in the big suite); `node tools/measure/start.mjs`: the whole game started as nine other laptops, without memory, stores and squeezed pictures, after a crash, and crawling;
`shaders.mjs <level>`: every shader through the Khronos compiler; `solid.mjs`, `measure.mjs`, `loading.mjs`, `play.mjs`, `stalls.mjs`, `firstlap.mjs`, `crash.mjs` with `lite` and `low`.
New or changed pictures: `python3 tools/small/make_small.py` makes `small/` again (40 seconds; Pillow, numpy, scipy, fast-simplification).

## Not known

- **Frames a second on any weak laptop.** All of this is counted, none of it was timed on a real chip. Settings, "Copy the drive report", gives the level, the chip's name and the frame rate as text.
- **How Lite looks on a real screen.** On Dec 23 pictures of it were drawn for the first time, without a graphics card (Mesa's software driver): the mountain, the city, the market, the replay. The world looked right. The car didn't: its clear coat mirrored the open sky in the narrowest street, so the red paint was chalky white there. Fixed in `litelight.js` with no picture read more.
- Over a network address the browser gives the game no sound engine (`audioWorklet` needs https or localhost). It was so in version 1.
