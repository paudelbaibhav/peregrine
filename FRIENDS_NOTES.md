# Driving together

Dec 26, his "Both" (drive together and race a friend) and "Build it". This is the first step: **up to eight players in the one open world, joined by a link**. No account, no chat, names from a list. Racing each other came on Dec 27, after his "Build everything" (below). Nothing is online yet.

## How to play it on one computer

```
python serve.py
```
Open http://localhost:8123, press Esc, **Play with friends**, **Start a room**, **Open a second window**. The second window is a second player, on the lightest picture. Put the two side by side: a window that is fully covered counts as out of sight, and its driver as being in the menu.
Another computer in the same house can join too: it opens `http://<this computer's address>:8123/?room=<the letters in the link>`, if Windows lets it through. From outside it needs the rooms online (below).

## A race

In a room: Esc, **Play with friends**, **Race each other**. Pick the track, the cars, **Ask everybody**. The others see it over the road and press **Enter** to join; whoever asked presses **Enter** to go to the start line. Then 3, 2, 1.

- **The 14 tracks** are the time laps: the whole lap (1, 2, 3 or 5 times round), City, River, Mountain and the ten of the wide land.
- **Which cars**: the same class (whoever asks sets it with their own car), the same car, or any car. All drive the same way, easy or real, as whoever asked does; yours comes back afterwards.
- **The grid**: places drawn by lot, two rows, 7 m from one to the next. All are held until the same moment.
- **On the screen**: your place, the time, turns, the finish; at the left everybody with how many seconds they are ahead or behind; the place stands at each name over the road.
- **The time** runs on the room's clock. R costs what it costs, and so does an open menu.
- **The end**: when all are in or out, or 60 to 120 seconds after the first (half of the winner's time). The result stands for 20 seconds.
- **Out of it**: Leave the race, Back to base, going to somebody, another car, or another way of driving. The others go on.
- No money, no best times, no ghost: a race changes nothing that is kept.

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
| `friends/race.js` | a race: the way, the grid, the start, places, gaps, the result |
| `friends/names.js` | the names and the rooms' letters |
| `ui/friends.js` | the page in the menu, the names over the cars |
| `ui/friendsrace.js` | the words of a race: rows in the menu, the question, the clock, the list, the result |
| `trafficcars.js` | draws them, with the traffic's own material: no new shader |
| `cars/<id>_friend.bin` | the light copy of each car with its wing, three sizes, about 0.5 MB, fetched when somebody comes with it. Made by `bash tools/friends/all.sh` **after any change to a car's model** |
| `serve.py`, `/room` | the room on this computer: Python alone, nothing to install |
| `tools/rooms/` | the same room for Cloudflare. **Not online** |

## Why it is done this way

**The keys are sent, not only the place.** News of another car is a twentieth to a third of a second old. Showing it that late puts it 5 to 16 m behind where it is, and nobody could race or touch. So each computer drives the other's car on with the game's own physics and the keys that are held. Measured on drives at the keys (`test/friends.mjs`): half of the time under 1 cm off, 95 of 100 looks within 1 cm in one city, 2 cm to India, 8 cm to Europe, half a metre on a bad mobile line. It costs about 3 ms of work a second for each player.

**Everybody is the boss of their own car.** Both computers work a crash out at the same moment by the same rule (`crash.js carsHit`) and each keeps what it did to its own car. News from before the hit gets the hit done to it again. A graze that only one saw is told to the other. In the test both feel every touch, about equally hard.

**One clock.** The room is asked for its time every two seconds, and the quickest answers count. 10 ms of error would be 0.3 m at 100 km/h.

**When a car is soft** (seen through, driven through): two seconds after R, while its driver is in the menu, when no news comes, and for somebody who arrives; and then until the two are clear of each other, so nobody is ever thrown.

**News that is late.** On a full computer the browser passes news on up to a second late (seen on the Windows test computer, about 3 s after both windows drive off). Past 0.6 s the other car turns soft, and it drives on with its keys for 0.8 s more before it stands still; then it is put right.

**The server only passes on.** It knows no cars and keeps nothing. Everything that arrives is a stranger's word: read by its length, and what no car could do is thrown away.

**A race is the players' own.** The server knows nothing of it. Whoever asks says what is raced; they draw the places by lot; every game puts its car there and says when its picture runs (a new place takes some computers seconds to load); then one moment is sent, 4 s ahead, on the clock all share. Nobody is waited for longer than 12 s. Each game holds its own car until that moment and times its own finish to a step of the physics. How far along each car is comes with its news (4 bytes), so a race costs the line next to nothing and Cloudflare no more messages.

**Whoever isn't in it is air to it.** A car in the race and one that isn't drive through each other, or anybody could park on the line. Those in it crash as always.

**A racer has a number of their own**, not their place in the room: a line that breaks and comes back finds its racer again. Without a word for 20 s they count as out, until they are heard again.

**A picture that takes long is caught up with** (0.4 s at most) in a room. Alone the game slows down for a moment instead, as it always did.

**Two windows on one computer** share one graphics card. While another window of the game is open the game does not learn from slow frames (`guard.js`), or it would start lower the next day.

## The rooms online (not done; his own yes first)

A small project of its own beside the game's on Cloudflare: `tools/rooms/room.js`, a Worker with one Durable Object for each room. On the free plan 20 messages from players count as one request, 100,000 requests a day, so about 27 hours of driving a day, all players added together. Past it nobody can join until 5:45 in the morning in Nepal, and nothing is charged. To do then: set `GAME` to the game's address, `url` in main.js to the rooms' address.

## Checks

- `node test/friends.mjs`: two to eight games in one process on made-up lines, and serve.py's own room.
- `node test/friendsrace.mjs`: whole races between two to four of them.
- `node tools/friends/two.mjs`: two windows in one real browser, in real time, joined through the menu as a player does it. On a Windows computer without a graphics chip, nothing drawn (`.github/workflows/two-windows.yml`): half of the time 2 to 5 cm off at over 100 km/h; each window makes about half of the pictures a second that one alone makes.
- The Cloudflare room in Cloudflare's own runtime: `npx wrangler dev` in `tools/rooms`, then `ROOM_AT=localhost:8787 node test/friends.mjs serve`.
