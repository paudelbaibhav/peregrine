// Who is on the road of a province (Dec 29): buses, trucks, cars, motorbikes, e-rickshaws and bicycles that drive on their side of it, and people who walk along the footpaths or stand before the shops. Which
// kinds, how many of each and where it is busy is as the photos of the road show it. Plain logic (tested in Node, test/flow.mjs); life.js draws them. The car meets them as it meets the missions' traffic
// (crash.js carsHit). Nobody on foot is ever hit: they step aside.
// They follow the lap, which runs along both sides of the road one after the other. Each has a place along it (s, m) and a distance from the left kerb (off, m).
import { carsTouch, carsHit, rollKick, sideways, hitHeight, restitution, isGhost } from '../crash.js';

const spec = (mass, l, w, h) => ({ mass, half: { length: l / 2, width: w / 2, centre: 0 }, bodyHalf: { length: l / 2, width: w / 2, centre: 0 }, height: h, cgHeight: h * 0.36, wheelbase: l * 0.6, track: w * 0.85, wheel: 0.3, clearance: 0.13 });
// name in life.bin: how often it is met, its pace (m/s, least and most), how far its middle keeps from the kerb, its measures
export const KINDS = {
  moto_1: { often: 31, pace: [8.5, 14], off: [1.3, 4.2], spec: spec(210, 2.0, 0.72, 1.4) }, moto_2: { often: 13, pace: [8, 12.5], off: [1.3, 3.8], spec: spec(280, 2.0, 0.72, 1.4) }, scoot_1: { often: 11, pace: [7, 11], off: [1.1, 2.6], spec: spec(190, 1.85, 0.7, 1.4) },
  erick_1: { often: 15, pace: [5, 6.8], off: [1.05, 1.5], spec: spec(620, 2.8, 1.0, 1.75) }, erick_2: { often: 9, pace: [5, 6.8], off: [1.05, 1.5], spec: spec(560, 2.8, 1.0, 1.75) }, cycle_1: { often: 9, pace: [3.4, 4.6], off: [0.65, 0.95], spec: spec(95, 1.75, 0.6, 1.5) },
  hatch: { often: 7, pace: [9, 15], off: [3.2, 4.8], spec: spec(960, 3.7, 1.62, 1.5) }, jeep: { often: 6, pace: [9, 15.5], off: [3.2, 4.9], spec: spec(1650, 4.4, 1.78, 1.76) }, microbus: { often: 4, pace: [9, 13.5], off: [3.0, 3.9], spec: spec(1950, 4.75, 1.72, 2.1) },
  bus: { often: 5, pace: [8, 12.5], off: [3.2, 3.8], spec: spec(9200, 8.45, 2.34, 3.0) }, truck: { often: 3, pace: [8, 12], off: [3.2, 3.9], spec: spec(11000, 7.5, 2.36, 2.8) } };
export const PEOPLE = ['man_shirt', 'man_young', 'man_topi', 'man_vest', 'youth', 'woman_sari', 'woman_sari2', 'woman_kurta', 'granny'];
const WHITE = [0.86, 0.86, 0.84], PAINT = { car: [WHITE, WHITE, WHITE, [0.60, 0.62, 0.64], [0.30, 0.31, 0.33], [0.52, 0.05, 0.05], [0.06, 0.16, 0.38], [0.06, 0.06, 0.065]], bus: [WHITE, WHITE, WHITE, [0.72, 0.80, 0.84]], microbus: [WHITE, WHITE, [0.62, 0.64, 0.66]], truck: [[0.62, 0.20, 0.04], [0.05, 0.22, 0.46], [0.60, 0.42, 0.05]],
  moto: [[0.03, 0.03, 0.035], [0.03, 0.03, 0.035], [0.48, 0.03, 0.03], [0.04, 0.10, 0.36], [0.30, 0.31, 0.32]], scoot: [[0.45, 0.04, 0.05], [0.72, 0.72, 0.70], [0.10, 0.10, 0.11], [0.35, 0.50, 0.52]], erick: [[0.05, 0.20, 0.50], [0.04, 0.17, 0.42], [0.02, 0.33, 0.24], [0.58, 0.05, 0.05], [0.07, 0.36, 0.55]], cycle: [[0.10, 0.10, 0.11], [0.30, 0.04, 0.04], [0.05, 0.14, 0.30]] };
const paintOf = (k) => PAINT[k] || PAINT[k.split('_')[0]] || PAINT.car;
// how many at once on each picture quality: [that drive, on foot]; near: m, how far round you they are kept
export const MANY = { lite: [12, 10], low: [20, 20], medium: [34, 40], high: [44, 60], ultra: [54, 76] }, NEAR = { drive: 175, foot: 150 };
// the crowded places: [x, y, how far round, how much more]
export const CROWDS = [[90, -6675, 170, 1], [-1041, 5321, 190, 1], [399, -5612, 85, 0.6], [1750, -6620, 240, 0.7], [440, -4330, 110, 0.4], [-110, -1650, 110, 0.35]];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function createFlow({ track, prov, level = 'medium' }) {
  const P = track.points, N = P.length, { L, homes } = prov, q = L.newAt(), many = MANY[level] || MANY.medium, wrapI = (i) => ((i % N) + N) % N;
  const S = new Float64Array(N + 1); for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; S[i + 1] = S[i] + Math.hypot(b.x - a.x, b.y - a.y); } const len = S[N];
  const indexOf = (s) => { s = ((s % len) + len) % len; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return a; };
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  // how far the paving goes to the left and to the right of the lap's line, every 4 m, reckoned when somebody comes there; openings of side streets are bridged
  const EDGE = new Float32Array(Math.ceil(N / 4) * 2).fill(-1), at = (i, d) => { const p = P[i]; return L.at(p.x - Math.sin(p.heading) * d, p.y + Math.cos(p.heading) * d, q); };
  const raw = (k) => { const m = EDGE.length / 2; k = ((k % m) + m) % m; if (EDGE[2 * k] < 0) { const i = Math.min(N - 1, k * 4); for (const [o, s] of [[0, 1], [1, -1]]) { let d = 0.4; while (d < 13 && at(i, s * d).what === 1) d += 0.4; EDGE[2 * k + o] = d; } } return k; };
  const middle = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  function edge(i, side) { const k = i >> 2, v = (j) => EDGE[2 * raw(k + j) + side]; return middle(v(-3), v(0), v(3)); }
  // how busy it is there, 0 to 1: the houses round it, and the crowded places
  const BUSY = new Map(); function busy(i) { const k = i >> 6; if (!BUSY.has(k)) { const p = P[Math.min(N - 1, k * 64 + 32)]; let n = 0; for (const h of homes.around(p.x, p.y, 45)) if (h.front) n++; let b = 0.05 + Math.min(0.5, n * 0.034); for (const [x, y, r, more] of CROWDS) b += more * clamp(1.5 - Math.hypot(p.x - x, p.y - y) / r, 0, 1) * 0.6; BUSY.set(k, Math.min(1, b)); } return BUSY.get(k); }
  // rows of e-rickshaws wait at the kerb there (place.js): those who drive keep out of them
  // ... and out of the rows at the kerb that the photos show (facts.parked)
  const full = new Float32Array(N); for (const [ri, a, b, side, d] of prov.L.P.facts.parked) { if (d > 0) continue; const R = prov.L.P.roads[ri], c = (a + b) >> 1; for (const [u, v] of strands(R.x[c], R.y[c], (b - a) * R.ds / 2 + 12)) for (let i = u; i < Math.min(N, v + 8); i++) { let e = 1e9; for (let r = Math.max(0, a - 6); r <= Math.min(R.n - 1, b + 6); r += 2) e = Math.min(e, Math.hypot(P[i].x - R.x[r] - R.ty[r] * R.g[r] * side, P[i].y - R.y[r] + R.tx[r] * R.g[r] * side)); if (e < 3.4) full[i] = Math.max(full[i], d < -1.5 ? 2.75 : 1.75); } }
  const kept = (i) => { if (full[i]) return full[i]; const p = P[i]; for (const [x, y, r] of CROWDS.slice(0, 3)) if (Math.hypot(p.x - x, p.y - y) < r) return 1.55; return 0; };
  // the stretches of the lap within r of a place: [first point, last point] each
  function strands(x, y, r) { const o = []; let a = -1; for (let i = 0; i < N; i += 8) { const near = (P[i].x - x) ** 2 + (P[i].y - y) ** 2 < r * r; if (near && a < 0) a = i; else if (!near && a >= 0) { o.push([a, i - 8]); a = -1; } } if (a >= 0) o.push([a, N - 1]); return o; }
  const you = { x: 0, y: 0, yaw: 0, v: 0, i: 0, lat: 0, off: 0, at: false }; let ids = 0, tick = 0, live = true, quiet = false, race = false, laid = false, strandD = [], strandF = [];
  const T = { cars: [], people: [], touched: 0, get on() { return live; }, lanes: null };

  const put = (o, i, lat) => { const p = P[i], n = P[wrapI(i + 1)], f = clamp((o.s - S[i]) / Math.max(0.2, S[i + 1] - S[i]), 0, 1), h = p.heading + wrap(n.heading - p.heading) * f; o.x = p.x + (n.x - p.x) * f - Math.sin(h) * lat; o.y = p.y + (n.y - p.y) * f + Math.cos(h) * lat; return h; };
  // ---- those who drive
  function addCar(i, first) {
    let t = rnd() * 113, name = 'moto_1'; for (const [k, K] of Object.entries(KINDS)) if ((t -= K.often) <= 0) { name = k; break; } const K = KINDS[name], s = S[i] + rnd(), r = rnd(), wide = edge(i, 0) + edge(i, 1); if (wide < 5) return false;
    const off = clamp(K.off[0] + (K.off[1] - K.off[0]) * r + kept(i), 0, wide - K.spec.half.width - 0.5), lat = edge(i, 0) - off; for (const o of T.cars) { let d = Math.abs(o.s - s); d = Math.min(d, len - d); if (d < 9 + K.spec.half.length + o.spec.half.length && Math.abs(o.lat - lat) < 2.4) return false; }
    const c = { id: ++ids, model: name, spec: K.spec, Iz: K.spec.mass * (0.42 * K.spec.wheelbase) ** 2 * 1.05, a: 0, b: 0, tint: paintOf(name)[Math.floor(rnd() * paintOf(name).length)], pace: K.pace[0] + (K.pace[1] - K.pace[0]) * rnd(), pref: r, s, i, lat, want: lat, road: 'on', v: 0, vx: 0, vy: 0, r: 0, x: 0, y: 0, z: null, h: 0, yaw: 0, acc: 0, still: 0, beep: 0, hitAt: 0, pitch: 0, roll: 0, over: 0, steer: 0, brake: 0, blink: 0, show: 1, up: [0, 0, 1] };
    c.v = Math.min(c.pace, top(c, i)); c.yaw = put(c, i, lat); if ((c.x - you.x) ** 2 + (c.y - you.y) ** 2 < (first ? 22 : 140) ** 2) return false; if (inHouse(c.x, c.y, 0.6)) return false; T.cars.push(c); return true;
  }
  const top = (c, i) => { const a = P[wrapI(i - 5)], b = P[wrapI(i + 9)], k = Math.abs(wrap(b.heading - a.heading)) / 14; return Math.min(c.pace, Math.sqrt(2.0 / Math.max(0.004, k))); };
  const inHouse = (x, y, r) => { for (const h of homes.around(x, y, r + 1)) { const dx = x - h.x, dy = y - h.y, c = Math.cos(h.a), s = Math.sin(h.a); if (Math.abs(dx * c + dy * s) < h.d / 2 + r && Math.abs(-dx * s + dy * c) < h.w / 2 + r) return true; } return false; };
  function think(c, dt) {
    const i = c.i, K = KINDS[c.model], hw = c.spec.half.width, hl = c.spec.half.length, wide = edge(i, 0) + edge(i, 1), left = edge(wrapI(i + 6), 0), v0 = Math.max(0.6, Math.min(top(c, wrapI(i + 6)), top(c, wrapI(i + 16))));
    let lead = Infinity, leadV = 0, leadW = 0, leadLat = 0, cross = Infinity; const co = Math.cos(c.yaw), si = Math.sin(c.yaw), look = (gap, v, w, lat) => { if (gap < lead) { lead = gap; leadV = v; leadW = w; leadLat = lat; } };
    const see = (o, v, l, w, s, lat) => { let d = s - c.s; if (d > len / 2) d -= len; else if (d < -len / 2) d += len; if (Math.abs(d) < 90) { if (d > 0 && Math.abs(lat - c.lat) < hw + w + 0.25) look(d - l - hl, v, w, lat); return; } const dx = o.x - c.x, dy = o.y - c.y, u = dx * co + dy * si, e = -dx * si + dy * co; if (u > 0 && u < 13 && Math.abs(e) < hw + 1.5) cross = Math.min(cross, u - hl - l); };
    for (const o of T.cars) if (o !== c && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 90) see(o, o.v, o.spec.half.length, o.spec.half.width, o.s, o.lat);
    if (you.at) { const rel = you.v * Math.cos(you.yaw - c.yaw); if (Math.abs(you.x - c.x) + Math.abs(you.y - c.y) < 90) see(you, Math.max(0, rel), 2.3, 1.0, you.s, you.lat); }
    // past one that is slower: out to the right where there is room, and back again
    const base = clamp(K.off[0] + (K.off[1] - K.off[0]) * c.pref + kept(i), hw + 0.35, wide - hw - 0.5); let off = base;
    if (lead < 26 && leadV < v0 - 0.8) { const o2 = clamp(left - leadLat + leadW + hw + 0.55, hw + 0.35, wide - hw - 0.45), lat2 = left - o2; let room = Math.abs(lat2 - leadLat) > leadW + hw + 0.3; if (room) { for (const o of T.cars) { if (o === c) continue; let d = o.s - c.s; if (d > len / 2) d -= len; else if (d < -len / 2) d += len; if (d > -11 - Math.max(0, o.v - c.v) * 2 && d < 9 && Math.abs(o.lat - lat2) < hw + o.spec.half.width + 0.3 && Math.abs(o.lat - c.lat) > 0.6) { room = false; break; } } if (you.at && room) { let d = you.s - c.s; if (d > len / 2) d -= len; else if (d < -len / 2) d += len; if (d > -16 - Math.max(0, you.v - c.v) * 2.2 && d < 6 && Math.abs(you.lat - lat2) < hw + 1.35) room = false; } } if (room) c.over = 3; if (room || c.over > 0) off = Math.max(base, o2); } else if (c.over > 0) { c.over -= dt; off = Math.max(base, left - c.lat); }
    c.want = left - off;
    const idm = (gap, v) => 1.5 * (1 - (c.v / v0) ** 4 - ((1.6 + Math.max(0, c.v * 1.15 + c.v * (c.v - v) / 3.6)) / Math.max(0.25, gap)) ** 2); let acc = Math.min(1.5 * (1 - (c.v / v0) ** 4), lead < 80 ? idm(lead, leadV) : 9); if (cross < 12 && c.still < 3.5) acc = Math.min(acc, idm(Math.max(0.3, cross - 1), 0));
    c.acc = clamp(acc, -6.5, 1.6); c.brake = c.acc < -0.5 || c.v < 0.2 ? 1 : 0; if (lead < 7 && leadV < 0.4 && c.still > 3 && c.still % 11 < 0.15) c.beep = 0.35;
  }
  function drive(c, dt) {
    c.v = Math.max(0, c.v + c.acc * dt); c.still = c.v < 0.25 ? c.still + dt : 0; c.s += c.v * dt; if (c.s >= len) c.s -= len; while (S[c.i + 1] <= c.s && c.i < N - 1) c.i++; if (S[c.i] > c.s) c.i = indexOf(c.s);
    const side = clamp((c.want - c.lat) * 0.9, -1.5, 1.5) * Math.min(1, c.v / 3.5); c.lat += side * dt; const h = put(c, c.i, c.lat), yaw = h + Math.atan2(side, Math.max(2, c.v)); c.yaw = c.x === undefined ? yaw : c.yaw + wrap(yaw - c.yaw) * Math.min(1, dt * 7); c.vx = c.v; c.vy = 0; c.r = 0; c.h = P[c.i].h;
  }
  // hit: it slides on its wheels till it stands, waits a moment and drives on
  function slide(c, dt) {
    c.vx -= Math.sign(c.vx) * Math.min(Math.abs(c.vx), 5.5 * dt); c.vy -= Math.sign(c.vy) * Math.min(Math.abs(c.vy), 7.6 * dt); c.r -= Math.sign(c.r) * Math.min(Math.abs(c.r), 4.5 * dt); const co = Math.cos(c.yaw), si = Math.sin(c.yaw), x = c.x + (c.vx * co - c.vy * si) * dt, y = c.y + (c.vx * si + c.vy * co) * dt;
    if (inHouse(x, y, c.spec.half.width)) { c.vx = c.vy = c.r = 0; } else { c.x = x; c.y = y; } c.yaw += c.r * dt; c.v = Math.hypot(c.vx, c.vy); c.hitAt += dt; c.still = c.v < 0.25 ? c.still + dt : 0;
    if (c.still > 2.2) { let b = c.i, d = Infinity; for (let k = -60; k <= 60; k++) { const j = wrapI(c.i + k), e = (P[j].x - c.x) ** 2 + (P[j].y - c.y) ** 2; if (e < d) { d = e; b = j; } } c.i = b; c.s = S[b]; const p = P[b]; c.lat = clamp(-(c.x - p.x) * Math.sin(p.heading) + (c.y - p.y) * Math.cos(p.heading), -8, 8); c.want = c.lat; c.v = 0; c.vx = c.vy = c.r = 0; c.road = 'on'; c.still = 0; c.over = 0; }
  }
  // ---- those on foot: beside the kerb, walking or standing in twos. look: how the colours of their clothes are turned round (life.js), so that no two are alike
  function addFoot(i, first) {
    const p = P[i], e = edge(i, 0), stand = rnd() < 0.42, beyond = stand ? 1.3 + 1.9 * rnd() : 1.15 + 0.55 * rnd(), n = stand && rnd() < 0.55 ? 2 : 1, dir = rnd() < 0.5 ? 1 : -1; let did = false;
    for (let k = 0; k < n; k++) { const j = wrapI(i + k), w = { id: ++ids, model: PEOPLE[Math.floor(rnd() * PEOPLE.length)], s: S[j] + 0.35 * k, i: j, dir, off: beyond + (k ? 0.25 : 0), side: 0, v: stand ? 0 : 0.95 + 0.5 * rnd(), pace: 0, amp: 0, phase: rnd() * 6.28, x: 0, y: 0, z: 0, yaw: 0, turn: 0, size: 0.94 + 0.12 * rnd(), look: null }; { const u = rnd(), v = rnd() * 0.35; w.look = [u < 0.4 ? v * 0.5 : u < 0.7 ? 1 - v : v * 0.3, u < 0.4 ? v * 0.5 : u < 0.7 ? v * 0.5 : 1 - v, 0.72 + 0.5 * rnd()]; if (w.look[0] + w.look[1] > 1) w.look[0] = 1 - w.look[1]; } w.pace = w.v; const h = put(w, j, e + w.off), a = L.at(w.x, w.y, q); if (a.what !== 2 && a.what !== 0 || a.water > 0.2 || inHouse(w.x, w.y, 0.3)) break; const d = (w.x - you.x) ** 2 + (w.y - you.y) ** 2; if (d < (first ? 5 : 75) ** 2) break;
      if (stand && n === 2) w.turn = k ? Math.PI : 0; else if (stand) w.turn = rnd() < 0.6 ? -Math.PI / 2 : Math.PI / 2; w.yaw = stand ? h + w.turn : h + (dir > 0 ? 0 : Math.PI); w.z = a.h; T.people.push(w); did = true; } return did;
  }
  function walk(w, dt) {
    let go = w.pace, aside = 0; const dx = w.x - you.x, dy = w.y - you.y, d2 = dx * dx + dy * dy;
    if (d2 < 196 && Math.abs(you.v) > 0.5) { const co = Math.cos(you.yaw), si = Math.sin(you.yaw), u = (dx * co + dy * si) * Math.sign(you.v), e = -dx * si + dy * co; if (u > -3 && u < 3 + Math.abs(you.v) * 1.1 && Math.abs(e) < 2.6) { aside = 1; w.scared = 1.2; } }      // out of the way, towards the houses
    if (w.scared > 0) { w.scared -= dt; if (!aside) go = 0; } w.side += clamp((aside ? 2.4 : 0) - w.side, -0.8 * dt, 4.2 * dt); const run = aside && w.side < 2.3;
    if (go) { w.s += w.dir * go * dt; if (w.s >= len) w.s -= len; else if (w.s < 0) w.s += len; while (S[w.i + 1] <= w.s && w.i < N - 1) w.i++; while (S[w.i] > w.s && w.i > 0) w.i--; if (S[w.i + 1] <= w.s) w.i = indexOf(w.s); }
    const e = edge(w.i, 0); w.e = w.e === undefined ? e : w.e + clamp(e - w.e, -1.2 * dt, 1.2 * dt); const h = put(w, w.i, w.e + w.off + w.side);
    if (!isFinite(w.x)) return; { const X = w.x - you.x, Y = w.y - you.y, co = Math.cos(you.yaw), si = Math.sin(you.yaw), u = X * co + Y * si, v = -X * si + Y * co, hu = 2.55, hv = 1.25; if (Math.abs(u) < hu && Math.abs(v) < hv) { const push = (hv - Math.abs(v)) * (Math.sign(v) || 1); w.x -= si * push; w.y += co * push; w.side += 0.5 * dt; } }      // (never under the car: beside it)
    const yaw = run ? h + Math.PI / 2 : w.pace ? h + (w.dir > 0 ? 0 : Math.PI) : h + w.turn; w.yaw += wrap(yaw - w.yaw) * Math.min(1, dt * (run ? 9 : 4)); const speed = run ? 2.6 : go; w.amp += ((speed ? Math.min(0.62, 0.20 + speed * 0.19) : 0) - w.amp) * Math.min(1, dt * 6); w.phase += speed * 4.1 * dt;
    if ((tick + w.id) % 6 === 0) { w.zt = L.at(w.x, w.y, q).h; if (w.pace && w.off + w.side > 0.6 && inHouse(w.x, w.y, 0.35)) w.off -= 0.12; } if (w.zt !== undefined) w.z += (w.zt - w.z) * Math.min(1, dt * 10);
  }
  // ---- keeps the road round you as full as it is there
  function fill(list, st, most, share, add, first, out) {
    let want = 0; const parts = []; for (const [a, b] of st) for (let i = a; i < b; i += 32) { const d = busy(i) * share(i), e = Math.hypot(P[i].x - you.x, P[i].y - you.y); want += d * 32; if (first || e > out - 20) parts.push([i, d / (1 + (first ? (e / 70) ** 2 : 0))]); } const n = Math.min(most, Math.round(want)); if (!parts.length) return; const sum = parts.reduce((s, p) => s + p[1], 0);
    for (let k = first ? n * 6 : Math.min(14, 2 * (n - list.length)); k > 0 && list.length < n; k--) { let t = rnd() * sum, i = parts[0][0]; for (const [j, d] of parts) if ((t -= d) <= 0) { i = j; break; } add(Math.min(N - 2, i + Math.floor(rnd() * 32)), first); }
  }
  function place(x, y) { let b = you.i, d = Infinity; for (let k = -70; k <= 70; k++) { const j = wrapI(you.i + k), e = (P[j].x - x) ** 2 + (P[j].y - y) ** 2; if (e < d) { d = e; b = j; } } if (d > 1600) { d = Infinity; for (let j = 0; j < N; j += 2) { const e = (P[j].x - x) ** 2 + (P[j].y - y) ** 2; if (e < d) { d = e; b = j; } } } you.i = b; const p = P[b]; you.at = d < 400; you.s = S[b] + (x - p.x) * Math.cos(p.heading) + (y - p.y) * Math.sin(p.heading); you.lat = -(x - p.x) * Math.sin(p.heading) + (y - p.y) * Math.cos(p.heading); }
  function lay(first) {
    strandD = strands(you.x, you.y, NEAR.drive); strandF = strands(you.x, you.y, NEAR.foot); for (const [list, far] of [[T.cars, NEAR.drive + 40], [T.people, NEAR.foot + 25]]) for (let k = list.length - 1; k >= 0; k--) if ((list[k].x - you.x) ** 2 + (list[k].y - you.y) ** 2 > far * far) list.splice(k, 1);
    if (!race) fill(T.cars, strandD, many[0], () => 1 / 12, addCar, first, 140); fill(T.people, strandF, many[1], (i) => (busy(i) < 0.2 ? 0.02 : busy(i) / 5), addFoot, first, 75); laid = true;
  }
  // quiet: they are there, but the car goes through them (the test lap runs on rails); race: against the clock nobody drives, those on foot stay
  Object.defineProperties(T, { quiet: { get: () => quiet, set(v) { quiet = v; } }, race: { get: () => race, set(v) { if (v !== race) { race = v; if (v) T.cars.length = 0; else laid = false; } } } });
  Object.assign(T, {
    start() {}, reroute() {}, stop() { live = false; }, clear() { T.cars.length = T.people.length = 0; laid = false; }, wake() { if (!live) { live = true; laid = false; } },
    // all of them at once, for a place one looks at
    at(x, y, yaw = 0) { Object.assign(you, { x, y, yaw, v: 0 }); place(x, y); seed = 7 + Math.abs(Math.round(x * 13 + y * 7)) % 90000; T.cars.length = T.people.length = 0; lay(true); for (let k = 0; k < 240; k++) T.move(1 / 60); },
    move(dt) { tick++; for (const c of T.cars) { if (c.beep > 0) c.beep -= dt; if (c.road === 'on') { if ((tick + 3 * c.id) % 10 === 0) think(c, 10 * dt); drive(c, dt); } else slide(c, dt); } for (const w of T.people) walk(w, dt); },
    step(car, st, dt) {
      if (!live) return 0; const jump = Math.hypot(car.x - you.x, car.y - you.y) > 60; Object.assign(you, { x: car.x, y: car.y, yaw: car.yaw, v: Math.hypot(car.vx, car.vy) * Math.sign(car.vx || 1) }); if (jump || tick % 6 === 0) place(car.x, car.y); if (jump || !laid) lay(true); else if (tick % 120 === 0) lay(false); T.move(dt);
      let worst = 0; if (!quiet && !isGhost(car)) for (const c of T.cars) { const dx = car.x - c.x, dy = car.y - c.y; if (dx * dx + dy * dy > 64) continue; const t = carsTouch(car, c); if (!t) continue;
        const h = carsHit(car, c, t), a = c.spec.mass / (car.spec.mass + c.spec.mass); car.x += t.nx * t.depth * a; car.y += t.ny * t.depth * a; c.x -= t.nx * t.depth * (1 - a); c.y -= t.ny * t.depth * (1 - a); if (h.vn > 0.25 || c.road !== 'on') { c.road = 'loose'; c.still = 0; c.hitAt = 0; }
        if (h.vn > 0) { rollKick(car, sideways(car, h.jx, h.jy), hitHeight(car.spec, 'wall')); worst = Math.max(worst, h.vn); if (st) { st.hitSolid = Math.max(st.hitSolid || 0, h.vn); if (st.hits) st.hits.push({ kind: 'car', ax: t.x - car.x, ay: t.y - car.y, nx: t.nx, ny: t.ny, vn: h.vn, jx: h.jx, jy: h.jy, vt: h.vt, e: restitution(h.vn), low: 0.25, high: 0.95 }); } } }
      T.touched = worst; return worst;
    },
    save: () => ({ live, laid, race, ids, tick, seed, you: { ...you }, cars: T.cars.map((c) => ({ ...c, up: c.up.slice() })), people: T.people.map((w) => ({ ...w })) }),
    load(s) { ({ live, laid, race, ids, tick, seed } = s); Object.assign(you, s.you); T.cars.length = T.people.length = 0; for (const c of s.cars) T.cars.push({ ...c, up: c.up.slice() }); for (const w of s.people) T.people.push({ ...w }); },
    // once a picture: how high each stands and how the road leans under it
    settle(dt) { for (const c of T.cars) { const co = Math.cos(c.yaw), si = Math.sin(c.yaw), l = c.spec.half.length * 0.6, a = L.at(c.x + co * l, c.y + si * l, q).h, b = L.at(c.x - co * l, c.y - si * l, q).h, z = (a + b) / 2; c.z = c.z == null || dt > 1 ? z : c.z + (z - c.z) * Math.min(1, dt * 12); c.pitch = Math.atan2(a - b, 2 * l) - clamp(c.acc * 0.004, -0.02, 0.02); const lean = c.spec.mass < 300 ? clamp(-wrap(P[wrapI(c.i + 6)].heading - P[c.i].heading) / 6 * c.v * c.v / 9.8, -0.4, 0.4) : 0; c.roll += (lean - c.roll) * Math.min(1, dt * 4); } },
  });
  return T;
}
