# Driving together

Dec 26, his "Both" (drive together and race a friend) and "Build it". This is the first step: **up to eight players in the one open world, joined by a link**. No account, no chat, names from a list. Racing comes after he has driven this. Nothing is online yet.

## How to play it on one computer

```
python serve.py
```
Open http://localhost:8123, press Esc, **Play with friends**, **Start a room**, **Open a second window**. The second window is a second player, on the lightest picture. Put the two side by side: a window that is fully covered counts as out of sight, and its driver as being in the menu.
Another computer in the same house can join too: it opens `http://<this computer's address>:8123/?room=<the letters in the link>`, if Windows lets it through. From outside it needs the rooms online (below).

## What is shared, and what rests

- Shared: where everybody is, their car, setup, paint, name, plate, lights and horn; the live maps; crashes.
- In a room the missions, the time laps, the traffic, the test lap and the replay rest. Money and best times are untouched. Leave the room and they are back.
- A car change or a reload in a room leaves you where you stand, on any road.
- Not sent: dents (each player sees their own), pots and fruit that were knocked over, birds and leaves. Those are each computer's own.
- **Alone nothing changes**: main.js asks `mates.on` and goes by. The physics files were not touched.

## The files

| File | What it does |
|---|---|
| `friends.js` | who is in the room, what is said when |
| `friends/friend.js` | one other car: driven on from the last news to this moment, crashes with it, when it is soft |
| `friends/wire.js` | what goes over the line, about 60 bytes, and the check of everything that comes in |
| `friends/link.js` | the line, the shared clock, taking a broken line up again |
| `friends/names.js` | the names and the rooms' letters |
| `ui/friends.js` | the page in the menu, the names over the cars |
| `trafficcars.js` | draws them, with the traffic's own material: no new shader |
| `cars/<id>_friend.bin` | the light copy of each car with its wing, three sizes, about 0.5 MB, fetched when somebody comes with it. Made by `bash tools/friends/all.sh` **after any change to a car's model** |
| `serve.py`, `/room` | the room on this computer: Python alone, nothing to install |
| `tools/rooms/` | the same room for Cloudflare. **Not online** |

## Why it is done this way

**The keys are sent, not only the place.** News of another car is a twentieth to a third of a second old. Showing it that late puts it 5 to 16 m behind where it is, and nobody could race or touch. So each computer drives the other's car on with the game's own physics and the keys that are held. Measured on drives at the keys (`test/friends.mjs`): half of the time under 1 cm off, 95 of 100 looks within 1 cm in one city, 2 cm to India, 8 cm to Europe, half a metre on a bad mobile line. It costs about 3 ms of work a second for each player.

**Everybody is the boss of their own car.** Both computers work a crash out at the same moment by the same rule (`crash.js carsHit`) and each keeps what it did to its own car. News from before the hit gets the hit done to it again. A graze that only one saw is told to the other. In the test both feel every touch, about equally hard.

**One clock.** The room is asked for its time every two seconds, and the quickest answers count. 10 ms of error would be 0.3 m at 100 km/h.

**When a car is soft** (seen through, driven through): two seconds after R, while its driver is in the menu, when no news comes, and for somebody who arrives; and then until the two are clear of each other, so nobody is ever thrown.

**The server only passes on.** It knows no cars and keeps nothing. Everything that arrives is a stranger's word: read by its length, and what no car could do is thrown away.

**A picture that takes long is caught up with** (0.4 s at most) in a room. Alone the game slows down for a moment instead, as it always did.

**Two windows on one computer** share one graphics card. While another window of the game is open the game does not learn from slow frames (`guard.js`), or it would start lower the next day.

## The rooms online (not done; his own yes first)

A small project of its own beside the game's on Cloudflare: `tools/rooms/room.js`, a Worker with one Durable Object for each room. On the free plan 20 messages from players count as one request, 100,000 requests a day, so about 27 hours of driving a day, all players added together. Past it nobody can join until 5:45 in the morning in Nepal, and nothing is charged. To do then: set `GAME` to the game's address, `url` in main.js to the rooms' address.

## Checks

- `node test/friends.mjs`: two to eight games in one process on made-up lines, and serve.py's own room.
- `node tools/friends/two.mjs`: two windows in one real browser, in real time, joined through the menu as a player does it. On a Windows computer without a graphics chip, nothing drawn (`.github/workflows/two-windows.yml`): half of the time 2 to 5 cm off at over 100 km/h; each window makes about half of the pictures a second that one alone makes.
- The Cloudflare room in Cloudflare's own runtime: `npx wrangler dev` in `tools/rooms`, then `ROOM_AT=localhost:8787 node test/friends.mjs serve`.
