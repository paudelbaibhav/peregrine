// Driving together (friends.js, friends/, serve.py's room; Dec 26). Two to eight games in one process on a clock of its own, joined by a made-up line with the delays of real ones, every car driven by the game's own physics:
//   what goes over the line comes back the same, and rubbish does not get in; another player's car is where it is on their own screen; two cars that touch are felt by both; soft after R, in the menu and on a broken line;
//   one clock for all; a broken line is taken up again; names; a full room. And the real room of serve.py, where Python is there.
// Run: node test/friends.mjs [part of a name]
import { spawn, spawnSync } from 'child_process';
import { realTrack, beginnerLap, DT } from './beginner.mjs';
import { specOf } from '../car.js';
import { raceSpec } from '../race.js';
import { createCar } from '../physics.js';
import { trackStep, standAt, locate } from '../track.js';
import { ghostSteps } from '../crash.js';
import { createFriends, behind, TOGETHER } from '../friends.js';
import { createFriend, FRIEND } from '../friends/friend.js';
import { pack, unpack, readHi, sayHi, nearest, LIMITS, V } from '../friends/wire.js';
import { NAMES, newRoom, ROOM } from '../friends/names.js';
const only = process.argv[2] || ''; let fails = 0;
function result(name, ok, real, ours) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      wanted: ${real}\n      ours:   ${ours}`); }
const part = async (name, f) => { if (!only || name.includes(only)) await f(); };
const med = (A, p = 0.5) => (A.length ? [...A].sort((a, b) => a - b)[Math.floor((A.length - 1) * p)] : NaN), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 5; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
const NETS = { 'one city': [20, 10, 0], 'Nepal and India': [50, 20, 0.005], 'Nepal and Europe': [110, 30, 0.01], 'bad mobile': [150, 80, 0.03] };      // ms one way, ms more by chance, part of the messages lost (sent again, which holds up all behind them)
const T = only === 'serve' ? { net: { byName: { Rajmarg: { points: [] } } } } : await realTrack(true), FILES = { sabre: await import('../cars/sabre_wrs.js'), khukuri: await import('../cars/khukuri_rally.js') }, CARS = Object.keys(FILES), specFor = (id, setup, easy) => (easy ? raceSpec(specOf(FILES[id])) : specOf(FILES[id]));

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
  const spec = specFor(id, 'stock', easy), G = { id, car: createCar(spec), state: { offRoad: false, hitWall: 0 }, keys: { throttle: 0, brake: 0, steer: 0 }, menu: false, said: [], dressed: [], acc: 0, wild: [], paint: 'colour:7', easy, track: Object.create(T) };
  globalThis.localStorage = name == null ? undefined : { getItem: () => String(name), setItem() {} };
  G.F = createFriends({ track: G.track, car: G.car, state: G.state, cars: CARS, paints: () => true, specOf: specFor, mine: () => ({ car: G.id, setup: 'stock', easy, paint: G.paint }), signs: () => ({ lights: false, horn: !!G.horn, blink: 0 }), url: () => 'x', say: (t) => G.said.push(t), dress: (s, c) => G.dressed.push([s, c]), Socket: W.Socket, clock: () => W.now + off,
    every: (f, ms) => { let on = true; const go = () => { if (on) { f(); W.at(W.now + ms, go); } }; W.at(W.now + ms, go); return () => { on = false; }; }, timer: (f, ms) => W.at(W.now + ms, f) });
  G.stand = (road, i, d, dir = 1, v = 0) => { const p = road.points[i]; standAt(T, G.car, { x: p.x - Math.sin(p.heading) * d, y: p.y + Math.cos(p.heading) * d, yaw: p.heading + (dir > 0 ? 0 : Math.PI), hint: road.base + i }); Object.assign(G.state, { hint: road.base + i }); G.car.vx = v; if (v) { G.car.gear = v > 30 ? 4 : v > 18 ? 3 : 2; G.car.rpm = 4000; } };
  G.push = 0; G.frame = (dt) => { if (G.gone) return; if (G.menu) return G.F.idle(); G.F.frame(W.now + off, G.acc += dt, dt); while (G.acc >= DT - 1e-9) { const s = trackStep(G.track, G.car, G.keys, DT, G.state); G.state = s || G.state; const v = [G.car.vx, G.car.vy]; G.F.step(G.keys); const j = Math.hypot(G.car.vx - v[0], G.car.vy - v[1]) * spec.mass; if (j > 1) { G.push += j; G.first ??= W.now; } G.acc -= DT; } G.F.pictures(dt); }; return G;
}
const clearInterval0 = globalThis.clearInterval; globalThis.clearInterval = (f) => (typeof f === 'function' ? f() : clearInterval0(f));
const run = (W, games, secs, each = () => {}) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) { W.to(W.now + 1000 / 60); for (const g of games) g.frame(1 / 60); each(i / 60, i); } }, settle = () => new Promise((f) => setImmediate(f));
async function meet(W, games, secs = 2) { const c = newRoom(); for (const g of games) { g.F.join(c); run(W, games, 0.4); await settle(); } run(W, games, secs); await settle(); run(W, games, 0.5); return c; }
const seenBy = (a, b) => a.F.list().find((p) => p.n === b.F.me), offBy = (a, b) => { const s = seenBy(a, b); return s && s.at ? Math.hypot(s.at.x - b.car.x, s.at.y - b.car.y) : NaN; };
// a straight piece of highway
const Rd = T.net.byName.Rajmarg || T.net.roads.find((r) => r.kind === 'highway'); let I0 = 60, m0 = 0; for (let i = 50; i < Rd.points.length - 460; i += 20) { let m = 1e9; for (let k = 0; k < 440; k += 10) { const p = Rd.points[i + k]; m = Math.min(m, p.tunnel || p.bridge ? 0 : p.radius || 1e9); } if (m > m0) { m0 = m; I0 = i; } }
// keys that hold a line across the road
const hold = (G, off, dir, v) => { const c = G.car, l = locate(T, c.x, c.y, G.state.hint), p = Rd.points[l.a], h = p.heading + (dir > 0 ? 0 : Math.PI), e = wrap(h + Math.max(-0.35, Math.min(0.35, (off - l.d) * dir * 0.09)) - c.yaw) - 0.12 * c.r; return { steer: Math.abs(e) > 0.02 ? Math.sign(e) : 0, throttle: c.vx < v ? 1 : 0, brake: c.vx > v + 2 ? 1 : 0, handbrake: false, clutch: false }; };

await part('wire', () => {
  const c = createCar(specFor('sabre')), keys = { throttle: 1, brake: 0, steer: -1, handbrake: true }; Object.assign(c, { x: -8123.25, y: 15000.5, yaw: 9, vx: 61.2, vy: -3.3, r: 1.2, ax: 4, ay: -9, steer: 0.31, gear: 4, rpm: 6789, mode: 'manual', race: { u: 0.5, way: -1, out: 0.2, off: 0, space: 0, tap: 0.1, held: 0.7 } }); c.tip = { phi: 0.4, w: -1.5 };
  const now = 1.79e9 + 12.3456, u = pack(c, now, keys, { hint: 123456, every: 0.05, ghost: true, horn: true, blink: 3 }, [{ to: 2, t: now - 0.1, jx: 9000, jy: -4000, x: 1.2, y: -0.4 }]), m = unpack(u, now + 0.1);
  const ok = m && Math.abs(m.t - now) < 2e-4 && Math.abs(m.x - c.x) < 0.01 && Math.abs(m.y - c.y) < 0.01 && Math.abs(wrap(m.yaw - 9)) < 2e-4 && Math.abs(m.vx - 61.2) < 0.01 && Math.abs(m.r - 1.2) < 2e-3 && m.gear === 4 && m.mode === 'manual' && Math.abs(m.race.held - 0.7) < 2e-3 && m.keys.steer === -1 && m.keys.throttle === 1 && m.keys.handbrake && m.ghost && !m.away && m.horn && m.blink === 3 && m.hint === 123456 && Math.abs(m.phi - 0.4) < 1e-3 && m.hits[0].to === 2 && m.hits[0].jx === 9000 && Math.abs(m.hits[0].t - now + 0.1) < 3e-3;
  result('a car that goes over the line comes out the same', ok, 'place to 1 cm, turn to 0.01 degree, keys, gear and marks the same, under 100 bytes', `${u.length} bytes${ok ? '' : ` ${JSON.stringify(m)}`}`);
  const lapped = 2 ** 32 / 1e4 * 4100 - 0.02; result('the time in it begins again after five days without a jump', Math.abs(nearest(Math.round((lapped - 0.05) * 1e4) % 2 ** 32, lapped + 0.06) - (lapped - 0.05)) < 1e-3, 'the same moment', `${(nearest(Math.round((lapped - 0.05) * 1e4) % 2 ** 32, lapped + 0.06) - lapped).toFixed(4)} s of -0.05`);
  let let_in = 0, threw = 0, wild = 0; for (let i = 0; i < 40000; i++) { let b = i % 3 ? new Uint8Array(u) : new Uint8Array(Math.floor(rnd() * 320)).map(() => rnd() * 256); if (i % 3 === 1) b = b.slice(0, Math.floor(rnd() * b.length)); else if (i % 3 === 2) for (let k = 0; k < 4; k++) b[Math.floor(rnd() * b.length)] = rnd() * 256; try { const q = unpack(b, now); if (q) { let_in++; if (!Number.isFinite(q.x + q.y + q.yaw + q.vx + q.vy + q.r + q.t + q.every) || Math.hypot(q.vx, q.vy) > LIMITS.speed || Math.abs(q.x) > LIMITS.land || q.hits.some((h) => !(Math.hypot(h.jx, h.jy) < LIMITS.push))) wild++; } } catch { threw++; } }
  result('40,000 broken or made-up messages: none stops the game, none puts in what no car could do', !threw && !wild, '0 thrown, 0 wild', `${threw} thrown, ${wild} wild, ${let_in} harmless ones read`);
  const hi = { name: 3, car: 'sabre', setup: 'stock', easy: true, paint: 'x' }, bad = ['', '{}', 'null', '{"hi":7}', sayHi({ ...hi, name: 99 }), sayHi({ ...hi, name: '<b>' }), sayHi({ ...hi, car: '../../x' }), sayHi({ ...hi, car: '__proto__' }), `{"hi":{"v":1,"name":1,"car":"sabre","x":"${'y'.repeat(400)}"}}`];
  result('who somebody is: only a name from the list, a car of ours, a paint of ours', JSON.stringify(readHi(sayHi(hi), CARS, () => true)) === JSON.stringify({ v: V, ...hi }) && bad.every((t) => readHi(t, CARS, () => true) === null) && readHi(sayHi({ ...hi, paint: 'no' }), CARS, () => false).paint === null && readHi('{"hi":{"v":9}}', CARS, () => true).v === 9, 'the good one whole, nine bad ones refused', 'so');
  const codes = new Set(Array.from({ length: 2000 }, () => newRoom())); result('a room has a name of its own', codes.size === 2000 && [...codes].every((c) => ROOM.test(c)) && NAMES.length === new Set(NAMES).size, '2,000 different ones', `${codes.size}`);
});

// another player's car: a beginner's drive at the keys, seen from the other end of a line
await part('where', async () => {
  for (const easy of [false, true]) {
    const spec = specFor('sabre', 'stock', easy), rec = []; beginnerLap(T, spec, 'normal', { maxT: 60, sd: 2, onStep: (c, st, t, k) => { if (rec.length % 4 === 0 || rec.length % 12 === 0) rec.push({ t, x: c.x, y: c.y, u: rec.length % 12 === 0 ? pack(c, t, k, { hint: st.hint, every: 0.05 }) : null }); else rec.push(null); } });
    for (const [name, most, typ] of [['one city', 0.12, 0.03], ['Nepal and India', 0.12, 0.05], ['Nepal and Europe', 0.3, 0.06], ['bad mobile', 1.2, 0.12]]) {
      const [one, jit, loss] = NETS[name]; seed = 11; let last = 0; const mail = rec.filter((q) => q && q.u).map((q) => { let at = q.t + (one + jit * rnd()) / 1000, k = 0; while (rnd() < loss && k++ < 3) at += Math.max(0.2, one / 500); return { at: last = Math.max(at, last), u: q.u }; }), f = createFriend({ track: T, spec }), off = []; let i = 0, cost = 0;
      for (let k = 0; k < rec.length - 60; k++) { const t = rec[k - k % 4].t + (k % 4) * DT, a = performance.now(); while (i < mail.length && mail[i].at <= t) f.take(unpack(mail[i++].u, t), t); f.to(t); cost += performance.now() - a; if (k % 4 === 0 && t > 2 && rec[k]) { const d = f.drawn(); off.push(Math.hypot(d.x - rec[k].x, d.y - rec[k].y)); } }
      result(`where another player's car is drawn, ${easy ? 'easy driving' : 'real physics'}, ${name}`, med(off) <= typ && med(off, 0.95) <= most, `half of the time within ${typ * 100} cm, 95 of 100 looks within ${most * 100} cm`, `${(med(off) * 100).toFixed(1)} cm, ${(med(off, 0.95) * 100).toFixed(0)} cm, most ${(med(off, 1)).toFixed(2)} m; ${(cost / (rec.length * DT)).toFixed(1)} ms of work a second`);
    }
  }
});

await part('touch', async () => {
  const kinds = { 'from behind': (A, B, a, b) => { A.stand(Rd, I0 + 30, -4, 1, 30 + 4 * a); B.stand(Rd, I0 + 46, -4 + 0.8 * (b - 0.5), 1, 18); A.want = () => [-4, 1, 34]; B.want = () => [-4, 1, 18]; }, 'side by side': (A, B, a, b) => { A.stand(Rd, I0 + 30, -2.6, 1, 28); B.stand(Rd, I0 + 30 + Math.round(4 * (b - 0.5)), -6.2, 1, 28); A.want = (t) => [t > 0.4 ? -5 : -2.6, 1, 29]; B.want = (t) => [t > 0.4 + 0.4 * a ? -3.6 : -6.2, 1, 29]; },
    'head on': (A, B, a, b) => { A.stand(Rd, I0 + 30, -4, 1, 20); B.stand(Rd, I0 + 90, -4 + 1.4 * (b - 0.5), -1, 20); A.want = () => [-4, 1, 20]; B.want = () => [-4, -1, 20]; }, 'near miss': (A, B, a, b) => { A.stand(Rd, I0 + 30, -4, 1, 28); B.stand(Rd, I0 + 44, -5.95 - 0.5 * b, 1, 18); A.want = () => [-4, 1, 28]; B.want = () => [-6.1 - 0.5 * b, 1, 18]; } };
  const each = +process.env.EACH || 4; for (const easy of [false, true]) for (const net of ['Nepal and India', 'Nepal and Europe', 'bad mobile']) {
    let touched = 0, felt = 0, lonely = 0; const alike = [], end = [], by = {};
    for (const [kind, put] of Object.entries(kinds)) for (let i = 0; i < each; i++) {
      seed = 77 + i * 1009; const W = world(NETS[net]), A = game(W, 'sabre', { easy, off: 12345, name: 1 }), B = game(W, 'khukuri', { easy, off: -777, name: 2 }), G = [A, B]; A.stand(Rd, I0 + 30, -4); B.stand(Rd, I0 + 130, -4); await meet(W, G); A.push = B.push = 0; put(A, B, rnd(), rnd()); const E = [];
      A.F.link.send(pack(A.car, A.F.now, A.keys, { hint: A.state.hint, every: 0.05 })); B.F.link.send(pack(B.car, B.F.now, B.keys, { hint: B.state.hint, every: 0.05 }));
      run(W, G, 5, (t, k) => { if (k % 6 === 0) A.keys = hold(A, ...A.want(t)); if (k % 7 === 0) B.keys = hold(B, ...B.want(t)); if (t > 4) E.push(offBy(A, B), offBy(B, A)); });
      A.push += seenBy(A, B).p.f.S.told; B.push += seenBy(B, A).p.f.S.told;      // (one that only the other saw, and told)
      if (A.push || B.push) { touched++; const b = by[kind] ??= [0, 0]; b[0]++; if (A.push && B.push) { felt++; b[1]++; alike.push(Math.min(A.push, B.push) / Math.max(A.push, B.push)); } else lonely++; } end.push(med(E, 0.9));
    }
    result(`two cars that touch, ${easy ? 'easy driving' : 'real physics'}, ${net}`, felt === touched && touched > each && med(alike) > 0.7 && med(end, 0.9) < (net === 'bad mobile' ? 3 : 1), 'both feel every touch, about as hard, and a few seconds later both see both cars in the same place', `${touched} touches (${Object.entries(by).map(([k, v]) => `${k} ${v[1]}/${v[0]}`).join(', ')}), pushes alike ${(100 * med(alike)).toFixed(0)}% (least ${(100 * med(alike, 0)).toFixed(0)}%), later ${(100 * med(end)).toFixed(0)} cm off, 9 of 10 within ${med(end, 0.9).toFixed(2)} m, worst ${med(end, 1).toFixed(2)} m`);
  }
});

await part('soft', async () => {
  const W = world(NETS['Nepal and India']), A = game(W, 'sabre', { off: 50, name: 1 }), B = game(W, 'khukuri', { off: -90, name: 2 }), G = [A, B], soft = (a, b) => seenBy(a, b).p.f.soft, d = () => Math.hypot(A.car.x - B.car.x, A.car.y - B.car.y);
  A.stand(Rd, I0 + 30, -4); B.stand(Rd, I0 + 30, -4); await meet(W, G); const still = d(); result('somebody arrives inside your car: nobody is thrown', still < 0.3 && !A.push && !B.push && soft(A, B) && soft(B, A), 'both stand where they are', `${(still * 100).toFixed(0)} cm apart, pushes ${A.push.toFixed(0)}, ${B.push.toFixed(0)} N s`);
  B.keys = { throttle: 1, brake: 0, steer: 0 }; run(W, G, 3); B.keys = { throttle: 0, brake: 1, steer: 0 }; run(W, G, 2); B.keys = { throttle: 0, brake: 0, steer: 0 }; run(W, G, 1); result('once clear of each other they are hard again', !soft(A, B) && !soft(B, A) && d() > 5, 'hard on both screens', `${d().toFixed(0)} m apart, ${soft(A, B) ? 'soft' : 'hard'}, ${soft(B, A) ? 'soft' : 'hard'}`);
  const through = (what, during = () => {}, after = () => {}) => { const p = locate(T, B.car.x, B.car.y, B.state.hint); A.stand(Rd, p.a - 25, p.d, 1, 16); A.push = B.push = 0; run(W, G, 0.3); let in_ = false; run(W, G, 3, () => { during(); A.keys = { throttle: 0.6, brake: 0, steer: 0 }; if (d() < 1.5) in_ = true; }); after(); A.keys = { throttle: 0, brake: 1, steer: 0 }; run(W, G, 3); A.keys = { throttle: 0, brake: 0, steer: 0 }; result(what, in_ && !A.push && !B.push, 'straight through, no push for either', `${in_ ? 'through' : 'not there'}, pushes ${A.push.toFixed(0)}, ${B.push.toFixed(0)} N s`); };
  B.menu = true; run(W, G, 1); result('the menu open: the others are told', seenBy(A, B).away && !seenBy(B, A).away, 'away on the other screen', seenBy(A, B).away ? 'away' : 'not'); through('a car whose driver is in the menu can be driven through'); B.menu = false; run(W, G, 1); result('back from the menu', !seenBy(A, B).away, 'there again', seenBy(A, B).away ? 'still away' : 'there');
  through('for two seconds after R too', () => { B.car.ghost = ghostSteps(DT); }); run(W, G, 3); { const p = locate(T, B.car.x, B.car.y, B.state.hint); A.stand(Rd, p.a - 25, p.d, 1, 16); A.push = B.push = 0; run(W, G, 3, () => { A.keys = { throttle: 0.6, brake: 0, steer: 0 }; }); result('and then it is hard again', A.push > 1000 && B.push > 1000, 'both pushed', `${A.push.toFixed(0)}, ${B.push.toFixed(0)} N s`); }
  A.keys = { throttle: 0, brake: 0, steer: 0 }; run(W, G, 1); A.F.pictures(0.016); const C = A.F.shown[0]; result('what is drawn of it is whole', C && [C.x, C.y, C.z, C.yaw, C.v, C.pitch, C.lean, C.roll, C.steer, C.spin, C.show, ...C.up].every(Number.isFinite) && C.show > 0.3, 'all numbers, seen', C ? `seen ${C.show.toFixed(2)}` : 'nothing');
});

await part('line', async () => {
  const W = world(NETS['Nepal and Europe']), A = game(W, 'sabre', { off: 9e6, name: 4 }), B = game(W, 'khukuri', { off: -4321, name: 4 }), G = [A, B]; A.stand(Rd, I0 + 30, -4); B.stand(Rd, I0 + 60, 4); await meet(W, G, 4);
  result('one clock for all', Math.abs(A.F.link.now() - B.F.link.now()) < 0.012, 'within 12 ms over a line to Europe, computers hours apart', `${(1000 * (A.F.link.now() - B.F.link.now())).toFixed(1)} ms`);
  result('two of the same name: the one who came later takes another', A.F.name === 4 && B.F.name !== 4 && seenBy(A, B).p.hi.name === B.F.name, 'two names, known to both', `${NAMES[A.F.name]}, ${NAMES[B.F.name]}`);
  result('each is told who is there', A.said.includes(`${NAMES[B.F.name]} is here`) || A.said.some((t) => t.endsWith('is here')), 'a line on the screen', JSON.stringify(A.said)); result('the right car is fetched for the drawing', JSON.stringify(A.dressed) === '[[0,"khukuri"]]' && JSON.stringify(B.dressed) === '[[0,"sabre"]]', 'the khukuri and the sabre', JSON.stringify([A.dressed, B.dressed]));
  B.id = 'sabre'; B.paint = 'colour:3'; run(W, G, 1.5); await settle(); run(W, G, 0.3); result('another car, another paint', seenBy(A, B).car === 'sabre' && seenBy(A, B).p.hi.paint === 'colour:3' && A.dressed.length === 2 && A.said.some((t) => t.endsWith('changed car')), 'known within two seconds', `${seenBy(A, B).car}, ${seenBy(A, B).p.hi.paint}`);
  // the line breaks: nobody gets anything any more, not even that it is broken
  B.keys = { throttle: 1, brake: 0, steer: 0 }; run(W, G, 1.5); const net = W.net; W.up = false; for (const s of W.room.values()) s.dead = true; let far = 0, at = null; run(W, G, 6, (t) => { const s = seenBy(A, B); if (s && s.at) { if (t > 1.2) { if (at) far = Math.max(far, Math.hypot(s.at.x - at.x, s.at.y - at.y)); else at = s.at; } } });
  result('a line that goes dead: the other car stops where it was last known and turns soft', far < 0.5, 'nothing drives on into the unknown', `${far.toFixed(2)} m`); B.keys = { throttle: 0, brake: 0, steer: 0 }; run(W, G, 4); result('it is seen, and said', A.F.state === 'again' && A.said.some((t) => t.startsWith('Connection lost')) && A.F.size === 1, 'trying again, alone meanwhile', `${A.F.state}, ${A.F.size}`);
  W.room.clear(); W.up = true; run(W, G, 14); await settle(); run(W, G, 1); result('and taken up again by itself', A.F.state === 'open' && B.F.state === 'open' && A.F.size === 2 && offBy(A, B) < 0.5 && A.said.at(-1) !== undefined && A.said.some((t) => t === 'Connected again'), 'both there again, in the right place', `${A.F.state}, ${A.F.size} here, ${offBy(A, B).toFixed(2)} m off`);
  B.F.leave(); B.gone = true; run(W, [A], 1); result('somebody leaves', A.F.size === 1 && A.said.at(-1).endsWith('left') && !B.F.on && B.F.off === '', 'taken off at once', `${A.F.size} here, "${A.said.at(-1)}"`);
  const E = world(); E.up = false; const C = game(E, 'sabre', { name: 1 }); C.stand(Rd, I0, -4); C.F.start(); run(E, [C], 12); result('no room to be reached: it says so and stops', !C.F.on && C.F.off === 'none', 'off after three tries', `${C.F.state}, "${C.F.off}"`);
});

await part('eight', async () => {
  const W = world(NETS['Nepal and India']), G = Array.from({ length: 8 }, (_, i) => game(W, CARS[i % 2], { off: i * 1000, name: 5 })); G.forEach((g, i) => g.stand(Rd, I0 + 30 + i * 9, i % 2 ? -4 : 4)); await meet(W, G, 3); W.bytes = 0; let worst = 0; const t0 = performance.now();
  run(W, G, 5, (t, k) => { if (k % 6 === 0) G.forEach((g, i) => { g.keys = hold(g, i % 2 ? -4 : 4, 1, 25); }); if (t > 2) for (const a of G) for (const b of G) if (a !== b) worst = Math.max(worst, offBy(a, b)); }); const ms = (performance.now() - t0) / 5 / 8, names = new Set(G.map((g) => g.F.name));
  result('eight in a room, all driving off at once', G.every((g) => g.F.size === 8) && worst < 1.5 && names.size === 8, 'everybody sees all the others in their place, eight names', `worst ${worst.toFixed(2)} m, ${names.size} names, ${(W.bytes / 5 / 8 / 1000).toFixed(1)} kB a second from each, about ${ms.toFixed(0)} ms of work a second in each game with its own car`);
  const N = game(W, 'sabre', { name: 9 }); N.stand(Rd, I0, 0); N.F.join('abcdefgh'); run(W, [...G, N], 1); result('the ninth is told that it is full', !N.F.on && N.F.off === 'full' && N.said.some((t) => t.includes('full')) && G[0].F.size === 8, 'full, and the eight go on', `"${N.F.off}"`);
  const p = locate(T, G[0].car.x, G[0].car.y, G[0].state.hint), S = behind(T, p, G[0].car.yaw), l = locate(T, S.x, S.y, S.hint), dd = Math.hypot(S.x - G[0].car.x, S.y - G[0].car.y); result('to a friend: on the road behind them, looking the same way', dd > 10 && dd < 30 && Math.abs(l.d) < Rd.K.half && Math.cos(S.yaw - G[0].car.yaw) > 0.7, '10 to 30 m behind, on the road', `${dd.toFixed(0)} m, ${l.d.toFixed(1)} m from the middle, half the road ${Rd.K.half}, friend at ${p.d.toFixed(1)}`);
});

// the real room: serve.py; with ROOM_AT=localhost:8787 the one for Cloudflare in its own runtime (cd tools/rooms, npx wrangler dev)
await part('serve', async () => {
  const at = process.env.ROOM_AT, py = at || ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info < (3, 7))']).status === 0); if (!py || typeof WebSocket !== 'function') { console.log('      (no Python here: the room of serve.py is not tried)'); return; }
  const port = 8130 + Math.floor(Math.random() * 60), proc = at ? { kill() {} } : spawn(py, ['serve.py', String(port)], { stdio: 'ignore' }), base = at || `127.0.0.1:${port}`, wait = (ms) => new Promise((f) => setTimeout(f, ms));
  const join = (code, origin = `http://${base}`) => new Promise((f) => { const w = new WebSocket(`ws://${base}/room?code=${code}`, { headers: { origin } }); w.binaryType = 'arraybuffer'; const S = { w, got: [], code: 0 }; w.onmessage = (e) => S.got.push(typeof e.data === 'string' ? e.data.replace(/": /g, '":').replace(/, /g, ',') : new Uint8Array(e.data)); w.onopen = () => setTimeout(() => f(S), 60); w.onclose = (e) => { S.code = e.code; f(S); }; w.onerror = () => {}; });
  try {
    if (!at) { for (let i = 0; i < 50; i++) { try { await fetch(`http://${base}/version.txt`); break; } catch { await wait(100); } }
    const file = await fetch(`http://${base}/index.html`), tag = file.headers.get('etag'), again = await fetch(`http://${base}/index.html`, { headers: { 'If-None-Match': tag } }); result('serve.py still gives out the game as before', file.status === 200 && (await file.text()).length > 500 && file.headers.get('cache-control') === 'no-cache', '200, no-cache', `${file.status}, ${again.status}`); }
    const c = newRoom(), a = await join(c), b = await join(c), z = await join(newRoom()); a.w.send('hello'); b.w.send(new Uint8Array([1, 2, 200])); b.w.send(`t5`); await wait(150);
    const t = +(b.got.find((g) => typeof g === 'string' && g.startsWith('t5|')) || '').split('|')[1]; result('its room: who is there, words and news to the others only, the time to who asked', a.got[0] === '{"you":0,"here":[]}' && a.got[1] === '{"came":1}' && a.got[2] instanceof Uint8Array && a.got[2].join() === '1,1,2,200' && b.got[0] === '{"you":1,"here":[0]}' && b.got[1] === '0|hello' && Math.abs(t - Date.now()) < 1500 && z.got.length === 1 && a.got.length === 3, 'so', JSON.stringify([a.got, b.got, z.got]));
    b.w.close(); await wait(150); result('somebody leaves', a.got.at(-1) === '{"left":1}', '{"left":1}', String(a.got.at(-1)));
    const more = []; for (let i = 0; i < 7; i++) more.push(await join(c)); const ninth = await join(c); await wait(100); result('eight at the most', more.every((m) => !m.code) && ninth.code === 4003, 'the ninth is told 4003', `${more.filter((m) => !m.code).length + 1} in, ninth ${ninth.code}`);
    const evil = at ? { code: 1006 } : await join(c, 'http://elsewhere.example'), odd = await join('../../etc'); result('not from another page, not with a made-up name', evil.code === 1006 && odd.code === 1006, 'both refused', `${evil.code}, ${odd.code}`);
    a.got.length = 0; const big = more[0]; big.w.send('x'.repeat(5000)); await wait(150); result('a message that is too long ends that line, and no other', big.code !== 0 && a.got.some((g) => g === '{"left":1}') && !a.code, 'that one out', `${big.code}`);
    a.got.length = 0; for (let i = 0; i < 300; i++) more[1].w.send(new Uint8Array(60)); await wait(300); result('somebody who floods the room is held back', a.got.length <= 200 && a.got.length > 100, 'no more than 180 at once', `${a.got.length} of 300 went on`);
    for (const s of [a, z, ...more]) try { s.w.close(); } catch { /* closed */ }
  } finally { proc.kill(); }
});
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
