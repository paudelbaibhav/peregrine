// The replay's tape: what the driver did, step by step, so that the physics can drive it again. Plain logic, no Three.js: test/replay.mjs.
//
// Why not a film of positions: the same inputs give the same drive, to the last bit (the road's bumps, every trunk and stone and every pot are worked out from
// their place, never from chance or from what is drawn). So the tape holds only the pedals and the wheel, and the real car drives again: the suspension, the
// slides, the sound, the smoke and the crash are all the real ones, not a copy of how they looked.
//
// What the physics does not know is written down beside it: the damage (the drawing works it out once a picture, so its hits are kept as they were taken), pots
// that were put back, R, the start of a lap. Every 2 s, and wherever something from outside changed the car (R, the line, the menu), the whole state is kept too:
// that is where a jump in time starts from, and it is put back while playing, so nothing can ever drift.

export const TAPE = { every: 480, keep: 480 * 240, path: 24, hard: 5, apart: 720 };      // steps between two whole states, kept at most (8 minutes), between two points of the way; m/s that count as a crash; steps before the next one counts as another
const BITS = [['handbrake', 1], ['clutch', 2], ['shiftUp', 4], ['shiftDown', 8], ['toggleMode', 16], ['toggleDsc', 32]], HELD = 64;

// a copy of plain data. The car's `spec` is its description and never changes: kept as it is, not copied (which one it drives by, real or race.js's, can change)
export function copy(v, skip = null) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { const o = new Array(v.length); for (let i = 0; i < v.length; i++) o[i] = copy(v[i]); return o; }
  if (ArrayBuffer.isView(v)) return v.slice();
  if (v.isRoad) return v;      // (a road of the land, net.js: where the car is on it is the car's, the road is not)
  const o = {}; for (const k in v) if (k !== skip && typeof v[k] !== 'function') o[k] = copy(v[k]); return o;
}
// makes `to` exactly what `from` was, what it has grown since included (the gearbox remembers its last pedal in a field of its own)
export function putBack(to, from, skip = null) { for (const k of Object.keys(to)) if (k !== skip && !(k in from) && typeof to[k] !== 'function') delete to[k]; for (const k in from) to[k] = copy(from[k]); return to; }

// car, state (track.js), watch (crash.js createWatch), props (track.props, or null), traffic (traffic.js, or null): what the physics changes
export function createTape({ car, state, watch, props = null, traffic = null }, T = TAPE) {
  const t = { n: 0, segs: [], old: [], on: true }, last = new Float64Array(4); let seg = null, want = true, crash = null;
  const save = () => ({ car: copy(car, 'spec'), spec: car.spec, state: copy(state), watch: { ...watch }, pots: props && props.save ? props.save() : null, traffic: traffic && traffic.save() });
  t.load = (s) => { putBack(car, s.car, 'spec'); car.spec = s.spec; putBack(state, s.state); putBack(watch, s.watch); if (s.pots) props.load(s.pots); if (s.traffic) traffic.load(s.traffic); };
  t.save = save;
  // the first step after this begins with a whole state of its own: something other than the driver changed the car
  t.cut = () => { want = true; };
  t.clear = () => { t.n = 0; t.segs.length = t.old.length = 0; seg = crash = null; want = true; };      // (another car: its drive starts here)
  function begin() {
    const p = seg && seg.path.length ? seg.path : null, jump = !seg || !p || Math.hypot(p[p.length - 7] - car.x, p[p.length - 6] - car.y) > 3 + Math.abs(car.vx) * T.path / 240 * 1.5;
    seg = { from: t.n, snap: save(), jump: want && jump, R: [], E: [], path: [] }; t.segs.push(seg); want = false;
    while (t.segs.length > 2 && t.n - t.segs[1].from >= T.keep) for (const e of t.segs.shift().E) if (e.kind === 'repair') t.old.length = 0; else if (e.kind === 'hit' || e.kind === 'rub') t.old.push(e);      // (the car stays as bent as it was)
  }
  // before every physics step: what the driver holds. held: the countdown, when only the engine runs
  t.step = (input, held = false) => {
    if (!t.on) return; if (want || t.n - seg.from >= T.every) begin();
    let bits = held ? HELD : 0; for (const [k, b] of BITS) if (input[k]) bits |= b; const R = seg.R;
    if (!R.length || last[0] !== input.throttle || last[1] !== input.brake || last[2] !== input.steer || last[3] !== bits) { R.push(t.n, input.throttle, input.brake, input.steer, bits); last[0] = input.throttle; last[1] = input.brake; last[2] = input.steer; last[3] = bits; }
    if ((t.n - seg.from) % T.path === 0) seg.path.push(car.x, car.y, car.z || 0, car.yaw, state.s || 0, Math.hypot(car.vx, car.vy), car.tip && car.tip.onBody ? 1 : 0);
    t.n++;
  };
  // after it: was that a crash?
  t.after = () => {
    if (!t.on) return; const v = Math.max(state.hitWall || 0, state.hitSolid || 0, car.tip && car.tip.onBody ? T.hard + 1 : 0); if (v < T.hard) return;
    if (crash && t.n - crash.last < T.apart && t.segs.some((s) => s.E.includes(crash))) { crash.last = t.n; if (v > crash.v) crash.v = v; return; }
    crash = t.note('crash', { v, last: t.n });
  };
  // what else happened, between two steps: 'hit' (the damage took one), 'pot' (put back), 'repair', 'go' (a lap's clock starts), 'lap' (done: its time)
  t.note = (kind, more = {}) => { if (!t.on || !seg) return null; const e = { n: t.n, kind, ...more }; seg.E.push(e); return e; };
  t.first = () => (t.segs.length ? t.segs[0].from : t.n);
  t.at = (n) => { const S = t.segs; let a = 0, b = S.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (S[m].from <= n) a = m; else b = m - 1; } return S[a]; };
  t.events = (kind, a = -Infinity, b = Infinity) => { const out = []; for (const s of t.segs) for (const e of s.E) if (e.n >= a && e.n <= b && (!kind || e.kind === kind)) out.push(e); return out; };
  // the hits and scrapes the car's body has taken up to n since it was last whole
  t.hits = (n) => { let H = t.old.slice(); for (const s of t.segs) for (const e of s.E) if (e.n <= n) { if (e.kind === 'repair') H = []; else if (e.kind === 'hit' || e.kind === 'rub') H.push(e); } return H; };
  // the way it went from a to b: [{ n, x, y, z, yaw, s, v, down, jump }], ten points a second
  t.way = (a, b) => { const out = []; for (const s of t.segs) for (let i = 0, k = s.from; i < s.path.length; i += 7, k += T.path) if (k >= a - T.path && k <= b) { const p = s.path; out.push({ n: k, x: p[i], y: p[i + 1], z: p[i + 2], yaw: p[i + 3], s: p[i + 4], v: p[i + 5], down: p[i + 6], jump: i === 0 && s.jump }); } return out; };
  // what there is to watch: [{ id, from, to, ... }], the best first
  t.offers = () => {
    const A = t.first(), Z = t.n, out = [], S = (s) => Math.round(s * 240); if (Z - A < S(2)) return out;
    const laps = t.events('lap'), lap = laps[laps.length - 1], go = lap && t.events('go', A, lap.n).pop(); if (go) out.push({ id: 'lap', from: Math.max(A, go.n - S(1.5)), to: Math.min(Z, lap.n + S(2.5)), time: lap.time, best: !!lap.best, name: lap.name || '' });
    const c = t.events('crash').pop(); if (c) { const R = t.events('repair', c.n).find((e) => e.n > c.last); out.push({ id: 'crash', from: Math.max(A, c.n - S(7)), to: Math.min(Z, c.last + S(6), R ? R.n : Infinity), v: c.v, at: c.n }); }
    out.push({ id: 'drive', from: A, to: Z }); return out;
  };
  return t;
}

// Plays from a to b. world: { step(input, held): one physics step; event(e): what was noted, when it comes; damage(hits, n): the car's body as it was then, after a jump in time }
export function createPlayer(tape, a, b, world) {
  const p = { n: a, from: a, to: b, input: null, jumped: false, drift: 0, done: false }; let seg = null, r = 0, e = 0;
  const input = { throttle: 0, brake: 0, steer: 0 }; for (const [k] of BITS) input[k] = false; p.input = input; p.held = false;
  function read() { const R = seg.R; while (r + 5 < R.length && R[r + 5] <= p.n) r += 5; input.throttle = R[r + 1]; input.brake = R[r + 2]; input.steer = R[r + 3]; const bits = R[r + 4]; for (const [k, b] of BITS) input[k] = R[r] === p.n || b < 4 ? !!(bits & b) : false; p.held = !!(bits & HELD); }
  const enter = (s) => { seg = s; r = 0; e = 0; };
  // one step. false: that was the end
  p.next = () => {
    p.jumped = false; if (p.n >= p.to) { p.done = true; return false; }
    const s = tape.at(p.n); if (s !== seg) { flush(); if (p.n === s.from) { if (!s.jump) p.drift = Math.max(p.drift, world.away ? world.away(s.snap) : 0); tape.load(s.snap); p.jumped = s.jump; } enter(s); }
    while (e < seg.E.length && seg.E[e].n <= p.n) world.event(seg.E[e++]);
    read(); world.step(input, p.held); p.n++; return true;
  };
  function flush() { if (seg) while (e < seg.E.length) world.event(seg.E[e++]); }      // (what was noted after a part's last step)
  // to any moment: from the whole state before it, the steps in between without a picture
  p.seek = (n) => {
    n = Math.max(p.from, Math.min(p.to, Math.round(n))); const s = tape.at(Math.min(n, tape.n - 1)); enter(s); tape.load(s.snap); p.n = s.from; p.done = false;
    while (p.n < n) { while (e < s.E.length && s.E[e].n <= p.n) { const x = s.E[e++]; if (x.kind === 'pot') world.event(x); } read(); world.step(input, p.held, true); p.n++; }
    while (e < s.E.length && s.E[e].n <= n) e++;
    p.jumped = true; world.damage(tape.hits(n), n); return p;
  };
  return p;
}
