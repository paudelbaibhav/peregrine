// Driving together (Dec 26, his "Build it"): up to eight players in the one open world, joined by a link. No account, no chat, names from a list, and nothing is kept anywhere: a room is there as long as somebody is in it.
// This is who is in the room and what is said when. One friend's car: friends/friend.js; what goes over the line: friends/wire.js; the line and the clock they share: friends/link.js; the page of the menu and the names over
// the cars: ui/friends.js; drawn by trafficcars.js. The server only passes on (serve.py here, tools/rooms/room.js for Cloudflare). FRIENDS_NOTES.md says why it is done this way, and what was measured.
// Alone nothing of this runs: main.js asks `friends.on` and goes by.
import { createLink } from './friends/link.js';
import { pack, unpack, readHi, sayHi, V } from './friends/wire.js';
import { createFriend, picture, FRIEND } from './friends/friend.js';
import { createRace } from './friends/race.js';
import { NAMES, nameOf, keptName, keepName, freeName, newRoom, ROOM } from './friends/names.js';
import { isGhost } from './crash.js';
export const TOGETHER = { most: 8, near: 12, far: 60, still: 24, soon: 4, gone: 90, away: 5, close: 350 };
// most: players in a room; near, far, still: physics steps between two pieces of news, with somebody within `close` m, with nobody there, standing; soon: steps at the least when a key changed; gone: s without a word (nor from its line) until it is taken off; away: s between two words while the menu is open
export { ROOM, NAMES, nameOf };

// track, car, state: the game's own. cars: the ids there are; paints(p); specOf(id, setup, easy): their numbers; mine(): { car, setup, easy, paint } what others must know of you; signs(): { lights, horn, blink }
// race: what a race between friends needs (friends/race.js): { runs, clsOf, put, back }
// say(words): one line on the screen; dress(slot, id): fetch the light copy of a car for the drawing; changed(): somebody came, went or changed
export function createFriends({ track, car, state, cars, paints, specOf, mine, signs, url, say = () => {}, dress = () => {}, changed = () => {}, race: racing = null, Socket, clock = () => performance.now(), every = (f, ms) => setInterval(f, ms), timer }) {
  let code = null, me = -1, all = new Map(), stepT = 0, since = 0, wasKeys = '', told = [], name = keptName(), saidHi = '', beat = null, awayAt = -Infinity, off = '', lastAt = 0, held = null, wasOn = false, met = false, shown = [];
  const S = { sent: 0, bytes: 0, got: 0, bad: 0 }, bodies = [];
  const say1 = (p, words) => { if (p.hi) say(`${nameOf(p.hi.name)} ${words}`); };
  const link = createLink({ url: () => url(code), Socket, clock, timer, on: {
    state(s, why) {
      if (s === 'open') { saidHi = ''; hello(); if (wasOn) say('Connected again'); wasOn = true; if (R) R.again(); }
      if (s === 'again') { if (wasOn && all.size + 1 && !off) say('Connection lost. Trying again'); clear(); if (R) R.cut(); }
      if (s === 'off') { off = why; clear(); if (why === 'full') say('This room is full'); if (why) { code = null; end(); } } changed();
    },
    you(n, here) { me = n; if (!here.length) met = true; for (const k of here) if (k !== n) come(k); }, came(n) { if (n !== me) { come(n); saidHi = ''; hello(); awayAt = -Infinity; since = 1e6; if (R) R.came(); } },
    left(n) { const p = all.get(n); if (!p) return; drop(p); say1(p, 'left'); if (R) R.left(n); changed(); },
    said(n, text) { const p = come(n); if (!p) return; p.heard = clock(); if (R && R.heard(n, text)) return; const hi = readHi(text, cars, paints); if (!hi) { S.bad++; return; } if (hi.v !== V) { if (!p.odd) { p.odd = true; say('A player here has another version of the game. Load both again'); } return; } greet(p, hi); },
    news(n, u8) { const p = all.get(n); S.got++; if (!p) return; p.heard = clock(); const m = unpack(u8, link.now()); if (!m || m.t > link.now() + 1) { S.bad++; return; } p.last = m; if (R) R.news(n, m.m, Math.hypot(m.vx, m.vy), m.t); if (p.f) p.f.take(m, p.f.T && !paused ? stepT : link.now(), car, me); },
  } });
  let paused = false;
  function come(n) { if (!Number.isInteger(n) || n < 0 || n >= TOGETHER.most || n === me) return null; let p = all.get(n); if (!p) { p = { n, hi: null, f: null, C: null, last: null, heard: clock(), slot: free(), making: 0, odd: false }; all.set(n, p); } return p; }
  const free = () => { const used = new Set([...all.values()].map((p) => p.slot)); let i = 0; while (used.has(i)) i++; return i; };
  function drop(p) { all.delete(p.n); p.f = null; }
  function clear() { all.clear(); told = []; me = -1; bodies.length = 0; delete track.cars; }
  function greet(p, hi) {
    const was = p.hi, is = JSON.stringify(hi); p.hi = hi; if (!was) say1(p, 'is here');
    // two of the same name: the later place takes another
    if (hi.name === name && p.n < me) { name = freeName(name + 1, names()); hello(); }
    if (was && JSON.stringify(was) === is) return; const other = !was || was.car !== hi.car || was.setup !== hi.setup || was.easy !== hi.easy; if (was && was.car !== hi.car) say1(p, 'changed car');
    if (other) { const k = ++p.making; Promise.resolve(specOf(hi.car, hi.setup, hi.easy)).then((spec) => { if (k !== p.making || all.get(p.n) !== p) return; p.f = createFriend({ track, spec }); if (!p.C || p.C.model !== `p${p.slot}` || !was || was.car !== hi.car) { p.C = picture(`p${p.slot}`); dress(p.slot, hi.car); } p.C.spec = spec; if (p.last) p.f.take(p.last, link.now(), car, me); changed(); }).catch((e) => console.warn('no such car', hi.car, e)); }
    changed();
  }
  const names = () => [...all.values()].filter((p) => p.hi).map((p) => p.hi.name);
  function hello() { if (!link.ready) return; const h = sayHi({ name, ...mine() }); if (h === saidHi) return; if (link.send(h)) saidHi = h; }
  const keysOf = (k) => `${k.throttle > 0.5 ? 1 : 0}${k.brake > 0.5 ? 1 : 0}${Math.round(k.steer * 4)}${k.handbrake ? 1 : 0}`;
  // your car's news. t: s, the moment it is of
  function news(t, keys, away) {
    const g = signs(), d = nearest(), fast = Math.abs(car.vx) > 0.5 || keysOf(keys) !== '0000', next = away ? 255 : !fast ? TOGETHER.still : d < TOGETHER.close ? TOGETHER.near : TOGETHER.far;
    const u = pack(car, t, keys, { hint: state.hint, m: R ? R.m : NaN, every: away ? 2.5 : next * FRIEND.dt, ghost: isGhost(car), away, ...g }, told); if (link.send(u)) { S.sent++; S.bytes += u.length; told = []; } since = 0; return next;
  }
  let due = 12; const nearest = () => { let d = Infinity; for (const p of all.values()) if (p.last) d = Math.min(d, Math.hypot(p.last.x - car.x, p.last.y - car.y)); return d; };
  // once a second, also when the page is out of sight: the line, who has gone quiet, and a word from you while your menu is open
  function second() {
    const at = clock(), dt = Math.min(5, (at - lastAt) / 1000); if (paused || at - held > 500) link.tick(dt); lastAt = at; hello(); if (R) R.tick(dt); for (const p of [...all.values()]) if (at - p.heard > TOGETHER.gone * 1000) { drop(p); say1(p, 'is gone'); if (R) R.left(p.n); changed(); }
    if (link.ready && all.size && (paused || at - held > 1500) && at - awayAt > TOGETHER.away * 1000) { awayAt = at; news(link.now(), { throttle: 0, brake: 0, steer: 0 }, true); }
  }
  function begin(c) { code = c; off = ''; wasOn = false; met = false; if (!beat) beat = every(second, 1000); lastAt = held = clock(); link.start(); changed(); }
  function end() { if (beat) { clearInterval(beat); beat = null; } wasOn = false; code = null; clear(); if (R) R.clear(); }
  let R = null; const who = (n) => { const p = all.get(n); return p && p.hi; };
  const F = { S, link, get race() { return R; }, tell: (text) => link.send(text), nameOf: (n) => (n === me ? nameOf(name) : who(n) ? nameOf(who(n).name) : ''), carOf: (n) => who(n) && who(n).car, get on() { return !!code; }, get code() { return code; }, get state() { return link.state; }, get off() { return off; }, get me() { return me; }, get name() { return name; }, get nameNow() { return nameOf(name); }, get size() { return all.size + 1; }, get now() { return stepT; },
    start() { begin(newRoom()); met = true; return code; }, join(c) { if (!ROOM.test(c)) return false; begin(c); return true; }, leave() { if (R) R.leave(); link.stop(); end(); changed(); },
    // another name: the next one that nobody has
    rename(by) { const taken = names(); do name = (name + by + NAMES.length) % NAMES.length; while (taken.includes(name)); keepName(name); hello(); changed(); },
    // everybody else: [{ n, name, car, d (m to you), away, f, C }], the nearest first
    list() { return [...all.values()].filter((p) => p.hi).map((p) => ({ n: p.n, p, name: nameOf(p.hi.name), car: p.hi.car, away: !!(p.last && p.last.away), at: p.f && p.last ? p.f.drawn() : null, d: p.last ? Math.hypot(p.last.x - car.x, p.last.y - car.y) : Infinity })).sort((a, b) => a.d - b.d); },
    // a picture begins. at: its moment (ms, as requestAnimationFrame tells it), acc: s of physics it still has to do, dt: s since the one before
    frame(at, acc, dt) { if (R) R.picture(clock()); if (paused) { paused = false; awayAt = -Infinity; since = 1e6; } held = clock(); link.tick(dt); stepT = link.now(at) - acc; },
    // after each step of the physics
    // stand: your car is held on the grid of a race (race.js): it moves for nobody
    step(input, stand = false) {
      stepT += FRIEND.dt; if (!all.size || !link.ready) return 0; let worst = 0; bodies.length = 0;
      for (const p of all.values()) { const f = p.f; if (!f || !f.news) continue; f.to(stepT); const h = stand ? null : f.touch(car, state, stepT, !!R && R.apart(p.n)); if (h) { told.push({ to: p.n, ...h }); if (told.length > 40) told.splice(0, 20); worst = Math.max(worst, state.hitSolid || 0); } if (!f.soft && !f.far) bodies.push(f.body()); }
      track.cars = bodies;      // (your own ghost after R lasts until you are clear of them: crash.js stepGhost)
      since++; const k = keysOf(input); if (since >= due || (since >= TOGETHER.soon && k !== wasKeys) || told.length > 8) { due = news(stepT, input, false); wasKeys = k; } return worst;
    },
    // while the menu is open your car stands where it is and the others can drive through it; the others go on (the map shows them)
    idle() { const at = clock(); if (!paused) { paused = true; awayAt = -Infinity; second(); } held = at; const t = link.now(); link.tick(Math.min(0.1, (at - lastAt) / 1000)); lastAt = at; for (const p of all.values()) if (p.f && p.f.news && t > p.f.T) p.f.to(t); },
    // what is drawn, heard and shown on the small map
    pictures(dt) { shown.length = 0; const t = paused ? link.now() : stepT; for (const p of all.values()) if (p.f && p.C) { p.f.show(p.C, dt, t); p.C.hi = p.hi; p.C.n = p.n; p.C.slot = p.slot; p.C.away = !!p.last && p.last.away; p.C.name = nameOf(p.hi.name); p.C.place = R ? R.placeOf(p.n) : 0; shown.push(p.C); } return shown; }, get shown() { return shown; },
    // the one to go to when you come by a link: whoever was here first and can be seen. Once
    first() { if (met) return null; const p = [...all.values()].filter((q) => q.f && q.last && q.hi).sort((a, b) => a.n - b.n)[0]; if (p) met = true; return p || null; }, met() { met = true; },
  };
  if (racing) R = createRace({ F, track, cars, car, say, changed, mine: () => { const m = mine(); return { car: m.car, easy: m.easy, cls: racing.clsOf(m.car) }; }, ...racing });
  return F;
}
// a place on the road some way behind somebody: { x, y, yaw, hint }, for standAt (track.js). at: a place of the road (locate); yaw: the way they look; back: m
export function behind(track, at, yaw, back = 16) {
  const R = at.road || null, P = R ? R.points : track.points, n = P.length, closed = !R || R.closed, way = Math.cos(yaw - P[at.a].heading) >= 0 ? 1 : -1; let i = at.a - way * back; i = closed ? ((i % n) + n) % n : Math.max(8, Math.min(n - 9, i)); const p = P[i], half = R ? R.K.half : p.width / 2;
  const d = Math.max(-(half - 1.6), Math.min(half - 1.6, Math.abs(at.d) < half ? at.d : way * half * 0.45)); return { x: p.x - Math.sin(p.heading) * d, y: p.y + Math.cos(p.heading) * d, yaw: p.heading + (way > 0 ? 0 : Math.PI), hint: (R ? R.base : 0) + i };
}
