// Two to eight games of driving together in one process, on a clock of their own, joined by a made-up line with the delays of real ones, every car driven by the game's own physics (for test/friends.mjs and test/friendsrace.mjs).
import { realTrack, DT } from './beginner.mjs';
import { specOf } from '../car.js';
import { raceSpec } from '../race.js';
import { createCar } from '../physics.js';
import { trackStep, standAt } from '../track.js';
import { createFriends } from '../friends.js';
import { newRoom } from '../friends/names.js';
import { makeRuns } from '../runs.js';
import { WORLD } from '../world.js';
// bare: no land (for the real room of serve.py alone)
export async function worldOf(bare = false) {
let seed = 5; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
const NETS = { 'one city': [20, 10, 0], 'Nepal and India': [50, 20, 0.005], 'Nepal and Europe': [110, 30, 0.01], 'bad mobile': [150, 80, 0.03] };      // ms one way, ms more by chance, part of the messages lost (sent again, which holds up all behind them)
const T = bare ? { net: { byName: { Rajmarg: { points: [] } } } } : await realTrack(true), FILES = { sabre: await import('../cars/sabre_wrs.js'), khukuri: await import('../cars/khukuri_rally.js') }, CARS = Object.keys(FILES), specFor = (id, setup, easy) => (easy ? raceSpec(specOf(FILES[id])) : specOf(FILES[id]));

const HANDS_OFF = { throttle: 0, brake: 0, steer: 0, handbrake: true }; const clsOf = { sabre: 'B', khukuri: 'B' };
// the made-up world: a clock (ms), what is to happen when, and a room that passes on
function world(net = NETS['one city']) {
  const W = { now: 1000, list: [], room: new Map(), net, bytes: 0, texts: 0, up: true, at(ms, f) { W.list.push({ ms, f }); }, to(ms) { for (;;) { let k = -1; for (let i = 0; i < W.list.length; i++) if (W.list[i].ms <= ms && (k < 0 || W.list[i].ms < W.list[k].ms)) k = i; if (k < 0) break; const [e] = W.list.splice(k, 1); W.now = Math.max(W.now, e.ms); e.f(); } W.now = ms; } };
  const way = (s) => { let d = W.net[0] / 2 + W.net[1] / 2 * rnd(), k = 0; while (rnd() < W.net[2] / 2 && k++ < 3) d += Math.max(200, 2 * W.net[0]); return Math.max(W.now + d, s.last || 0); };      // (half of the way to the room, half on to the other)
  W.Socket = class { constructor() { this.readyState = 0; this.a = {}; this.b = {}; this.n = -1; W.at(W.now + W.net[0], () => { if (!W.up) return this.end(1006); this.readyState = 1; this.onopen(); if (W.room.size >= 8) return this.end(4003); this.n = 0; while (W.room.has(this.n)) this.n++; this.down(JSON.stringify({ you: this.n, here: [...W.room.keys()] })); for (const s of W.room.values()) s.down(JSON.stringify({ came: this.n })); W.room.set(this.n, this); }); }
    send(d) { if (this.dead) return; const at = this.a.last = way(this.a); W.at(at, () => { if (W.room.get(this.n) !== this || this.dead) return; if (typeof d === 'string') { if (d[0] === 't') return this.down(`${d}|${W.now + 5e8}`); W.texts++; d = `${this.n}|${d}`; } else { const u = new Uint8Array(d.length + 1); u[0] = this.n; u.set(d, 1); d = u; W.bytes += u.length; } for (const s of W.room.values()) if (s !== this) s.down(d); }); }
    down(d) { const at = this.b.last = way(this.b); W.at(at, () => { if (this.readyState === 1 && !this.dead) this.onmessage({ data: typeof d === 'string' ? d : d.buffer.slice(0) }); }); }
    end(code) { this.readyState = 3; this.out(); this.onclose({ code }); } out() { if (W.room.get(this.n) === this) { W.room.delete(this.n); for (const s of W.room.values()) s.down(JSON.stringify({ left: this.n })); } }
    close() { if (this.readyState > 1) return; this.readyState = 3; this.out(); } };
  return W;
}
// one player's game: the car, the keys, and the friends as main.js runs them. off: how wrong their computer's clock is, ms
function game(W, id = 'sabre', { easy = false, off = 0, name = null } = {}) {
  const spec = specFor(id, 'stock', easy), G = { id, car: createCar(spec), state: { offRoad: false, hitWall: 0 }, keys: { throttle: 0, brake: 0, steer: 0 }, menu: false, said: [], dressed: [], acc: 0, wild: [], paint: 'colour:7', easy, gentle: easy, track: Object.create(T) };
  globalThis.localStorage = name == null ? undefined : { getItem: () => String(name), setItem() {} };
  G.F = createFriends({ track: G.track, car: G.car, state: G.state, cars: CARS, paints: () => true, specOf: specFor, race: { track: T, runs, clsOf: (id) => clsOf[id], rnd, put(at, soft) { G.put = { at, soft }; G.menu = false; G.gentle = soft; const l = standAt(T, Object.assign(G.car, createCar(specFor(G.id, 'stock', soft))), at); Object.assign(G.state, l); G.acc = 0; }, back() { G.back = (G.back || 0) + 1; G.gentle = easy; } },
    mine: () => ({ car: G.id, setup: 'stock', easy: G.gentle, paint: G.paint }), signs: () => ({ lights: false, horn: !!G.horn, blink: 0 }), url: () => 'x', say: (t) => G.said.push(t), dress: (s, c) => G.dressed.push([s, c]), Socket: W.Socket, clock: () => W.now + off,
    every: (f, ms) => { let on = true; const go = () => { if (on) { f(); W.at(W.now + ms, go); } }; W.at(W.now + ms, go); return () => { on = false; }; }, timer: (f, ms) => W.at(W.now + ms, f) });
  G.stand = (road, i, d, dir = 1, v = 0) => { const p = road.points[i]; standAt(T, G.car, { x: p.x - Math.sin(p.heading) * d, y: p.y + Math.cos(p.heading) * d, yaw: p.heading + (dir > 0 ? 0 : Math.PI), hint: road.base + i }); Object.assign(G.state, { hint: road.base + i }); G.car.vx = v; if (v) { G.car.gear = v > 30 ? 4 : v > 18 ? 3 : 2; G.car.rpm = 4000; } };
  G.push = 0; G.frame = (dt) => { if (G.gone) return; if (G.menu) return G.F.idle(); G.F.frame(W.now + off, G.acc += dt, dt); while (G.acc >= DT - 1e-9) { const R = G.F.race; if (R.held) { G.F.step(HANDS_OFF, true); if (R.step(DT) === 'go') G.went = G.F.now; G.acc -= DT; continue; } const s = trackStep(G.track, G.car, G.keys, DT, G.state); G.state = s || G.state; const v = [G.car.vx, G.car.vy]; G.F.step(G.keys); if (R.step(DT) === 'done') G.done = R.now.R.get(R.pid).time; const j = Math.hypot(G.car.vx - v[0], G.car.vy - v[1]) * spec.mass; if (j > 1) { G.push += j; G.first ??= W.now; } G.acc -= DT; } G.F.pictures(dt); }; return G;
}
const clearInterval0 = globalThis.clearInterval; globalThis.clearInterval = (f) => (typeof f === 'function' ? f() : clearInterval0(f));
const run = (W, games, secs, each = () => {}) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) { W.to(W.now + 1000 / 60); for (const g of games) g.frame(1 / 60); each(i / 60, i); } }, settle = () => new Promise((f) => setImmediate(f));
async function meet(W, games, secs = 2) { const c = newRoom(); for (const g of games) { g.F.join(c); run(W, games, 0.4); await settle(); } run(W, games, secs); await settle(); run(W, games, 0.5); return c; }
const seenBy = (a, b) => a.F.list().find((p) => p.n === b.F.me), offBy = (a, b) => { const s = seenBy(a, b); return s && s.at ? Math.hypot(s.at.x - b.car.x, s.at.y - b.car.y) : NaN; };
const runs = bare ? [] : makeRuns(WORLD, T.length, T);
return { clsOf, NETS, T, CARS, runs, specFor, world, game, run, settle, meet, seenBy, offBy, rnd, reseed: (v) => { seed = v; } };
}
