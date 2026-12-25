// What stands and moves round the car, for its sound: which stall, farm, shrine, shop, rapid or tree is how near and on which side,
// what just fell, flew up or went by. Read from the game's own plans and effects (fill.js, houses.js, riverflow.js, envfx_sim.js,
// ambient.js); nothing is written back. Plain maths, no browser and no three.js. life.js and nature.js make the sound.
import { edgeOf } from '../track.js';
import { shopOf } from '../windows.js';
import { jungleAt } from '../vegplace.js';
import { readRiver, riverAt, riverGrid, RIVER_GRID } from '../riverflow.js';
import { clamp, smooth } from './kit.js';

// how far each thing carries: at r metres it is half as loud (of its own sound; how loud that is: life.js)
export const REACH = { stall: 17, crowd: 24, stove: 9, cups: 9, clay: 9, farm: 48, goats: 42, mill: 34, shrine: 20, rapid: 11, devil: 34, tree: 18, washing: 12, post: 5 };
const CLOSE = 0.02;                                       // under this it is not there at all

// Worked out once. land: { pieces: fill.js' list, houses: { plan, kit }, washing: props.js' lines, poles: props.js' poles, river: water/river.bin as read by
// riverflow.js (or its bytes) }; any of them may be missing
export function makeAround(track, way = null, land = {}) {
  const P = track.points, n = P.length, at = (kinds) => (land.pieces || []).filter((p) => kinds.includes(p.kind)).map((p) => ({ x: p.x, y: p.y }));
  const A = { track, way, stalls: at(['stall']), goats: at(['goatshed']), mill: at(['mill']), shrine: at(['chorten', 'maniwall']), tree: at(['chautari']),
    flags: [], tea: at(['teashop']), stove: [], clay: [], shops: [], washing: [], posts: [], rapids: [], stones: new Float32Array(n), wood: new Float32Array(n), homes: new Float32Array(n), wash: { t: 99, x: 0, y: 0, a: 0 } };
  // (cottages count for less, and only every other one keeps animals)
  A.farm = (land.pieces || []).filter((p) => p.kind === 'farmhouse' || p.kind === 'shed' || (p.kind === 'cottage' && p.variant % 2 === 0)).map((p) => ({ x: p.x, y: p.y, g: p.kind === 'cottage' ? 0.45 : 1 }));
  // (and what stands by the roads of the wide land: farms, the mud houses of the north, tea stalls, shrines)
  for (const p of (track.side && track.side.items) || []) if (p.piece) { if (p.kind === 'farmhouse' || p.kind === 'shed' || p.kind === 'tharu' || (p.kind === 'mudhouse' && Math.round(p.x) % 3 === 0)) A.farm.push({ x: p.x, y: p.y, g: p.kind === 'farmhouse' ? 1 : 0.6 }); else if (p.kind === 'mudhouse' && Math.round(p.x) % 3 === 1) A.goats.push({ x: p.x, y: p.y, g: 0.8 }); else if (p.kind === 'kiosk') A.tea.push({ x: p.x, y: p.y, g: 0.5 }); else if (p.kind === 'chorten') { A.shrine.push({ x: p.x, y: p.y }); A.flags.push([p.x, p.y]); } if (p.kind === 'mudhouse') A.flags.push([p.x, p.y]); }
  for (const p of land.pieces || []) {
    if (p.kind === 'gate') { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); A.flags.push([p.x, p.y]); A.posts.push({ x: p.x - s * p.wl, y: p.y + c * p.wl, w: 2.4 }, { x: p.x + s * p.wr, y: p.y - c * p.wr, w: 2.4 }); }
    if (p.kind === 'chorten') A.flags.push([p.x, p.y]);
  }
  for (const h of land.houses ? land.houses.plan.houses : []) {
    const t = shopOf(h), spot = { x: h.x, y: h.y };
    if (((h.x * 7.3 + h.y * 3.1) % 1 + 1) % 1 > 0.66) continue;       // about a third have their shutters down (windows.js ODDS)
    A.shops.push(spot); if (t === 1 || t === 3) A.stove.push(spot); if (t === 2) A.tea.push(spot); if (t === 4) A.clay.push(spot);
  }
  for (const w of land.washing || []) A.washing.push({ x: (w.a[0] + w.b[0]) / 2, y: (w.a[1] + w.b[1]) / 2, g: 0.35 });
  for (const p of land.poles || []) A.posts.push({ x: p.x, y: p.y, w: 0.35 });
  for (let i = 0; i < n; i++) {
    let st = 0, wd = 0, ct = 0; for (let k = -40; k <= 40; k += 8) { const q = P[(i + k + n) % n]; st += (edgeOf(q, 1) === 'rock' || edgeOf(q, -1) === 'rock') ? 1 : 0; wd += edgeOf(q, 1) === 'forest' || edgeOf(q, -1) === 'forest' ? 1 : 0; ct += q.section === 'city' ? 1 : 0; }
    A.stones[i] = st / 11; A.wood[i] = Math.max(wd / 11, jungleAt(P[i].s ?? i)); A.homes[i] = ct / 11;
  }
  if (way) A.rapids = findRapids(way, land.river);
  return A;
}
// where the baked river is white and quick: the dozen roughest spots, at least 7 m apart
export function findRapids(way, river) {
  const data = river && river.half ? river : river ? readRiver(river) : null; if (!data) return [];
  const G = riverGrid(way), out = [], c = [], S = 2;
  for (let X = 2; X < RIVER_GRID.nx * RIVER_GRID.step - 2; X += S) for (let Y = 2; Y < RIVER_GRID.ny * RIVER_GRID.step - 2; Y += S) {
    const v = Math.hypot(riverAt(data, 0, X, Y), riverAt(data, 1, X, Y)), f = riverAt(data, 2, X, Y), a = Math.min(1, v / 4) * 0.5 + Math.min(1, f) * 0.8; if (v > 0.6 && a > 0.35) c.push([a, X, Y]);
  }
  c.sort((a, b) => b[0] - a[0]);
  for (const [a, X, Y] of c) { if (out.length > 11) break; const [x, y] = G.toWorld(X, Y); if (out.every((o) => Math.hypot(o.x - x, o.y - y) > 7)) out.push({ x, y, g: Math.min(1, a) }); }
  return out;
}
const near = (list, cam, r) => { let g = 0, x = 0, y = 0; for (const s of list) { const d2 = ((s.x - cam.x) ** 2 + (s.y - cam.y) ** 2) / (r * r); if (d2 > 60) continue; const f = (s.g ?? 1) / (1 + d2); if (f > g) { g = f; x = s.x; y = s.y; } } return g > CLOSE ? { g, x, y } : null; };
// many at once (a row of stalls, a reach of rapids): they add up, and the side is where most of it is
const many = (list, cam, r, top = 1) => { let g = 0, x = 0, y = 0; for (const s of list) { const d2 = ((s.x - cam.x) ** 2 + (s.y - cam.y) ** 2) / (r * r); if (d2 > 40) continue; const f = (s.g ?? 1) / (1 + d2); g += f; x += s.x * f; y += s.y * f; } return g > CLOSE ? { g: Math.min(top, Math.sqrt(g / 3)), x: x / g, y: y / g, sum: g } : null; };

// one picture's worth. env as signals.js hear() has it, with fx: the living world (envfx_sim.js' S), devils, planes. Fills w (the world's
// numbers) and pushes what just happened into ev. pan(cam, x, y): signals.js panTo
export function lookAround(A, h, car, i, input, env, dt, ev, w, pan) {
  const cam = env.cam, L = { pans: {}, wind: env.wind, gust: 0 }, fx = env.fx || {}, v = Math.hypot(car.vx, car.vy);
  // (how squarely to one side: something right on top of the listener has no side)
  const side = (s) => pan(cam, s.x, s.y) * Math.min(1, Math.hypot(s.x - cam.x, s.y - cam.y) / 10);
  const put = (k, s, g = 1) => { if (s) { L[k] = Math.min(1, s.g * g); L.pans[k] = side(s); } };
  const stalls = many(A.stalls, cam, REACH.stall); put('cloth', stalls); put('crowd', many(A.stalls, cam, REACH.crowd));
  const cloths = near(A.washing, cam, REACH.washing); if (cloths && cloths.g > (L.cloth || 0)) put('cloth', cloths);
  const lone = !!(w.off), home = lone ? 0 : A.homes[i]; L.home = home * 0.8; if (home > 0.02) L.crowd = Math.max(L.crowd || 0, home * 0.06);
  const shops = near(A.shops, cam, 9); if (shops && shops.g * 0.42 > (L.crowd || 0)) put('crowd', shops, 0.42);
  put('stove', near(A.stove, cam, REACH.stove)); put('cups', near(A.tea, cam, REACH.cups)); put('clay', near(A.clay, cam, REACH.clay));
  put('farm', near(A.farm, cam, REACH.farm)); put('goats', near(A.goats, cam, REACH.goats)); put('mill', near(A.mill, cam, REACH.mill)); put('shrine', near(A.shrine, cam, REACH.shrine));
  put('rapid', many(A.rapids, cam, REACH.rapid));
  const wood = lone ? (w.wide ? w.wide.jungle : 0) : A.wood[i]; L.stones = lone ? 0 : A.stones[i]; L.wood = wood; L.jungle = wood * (w.place === 'mountain' ? 0.35 : 1) * (1 - (lone ? 0 : w.high));
  // the car's own wind on the stalls' cloth: strongest right beside it
  if (stalls) { let d = 99; for (const s of A.stalls) d = Math.min(d, Math.hypot(s.x - car.x, s.y - car.y)); L.gust = smooth(6, 24, v) * smooth(20, 11, d); }
  // the leaves of the resting tree move even in still air (a pipal's do)
  const pipal = near(A.tree, cam, REACH.tree); if (pipal) w.trees = Math.max(w.trees, pipal.g * 0.9);
  for (const f of A.flags) { const d = Math.hypot(f[0] - cam.x, f[1] - cam.y), g = 1 / (1 + (d / 9) ** 2); if (g > w.flag) { w.flag = g; w.pans.flag = pan(cam, f[0], f[1]); } }
  // --- the river after the car: its wash runs to the banks and slaps there for a while
  const W = A.wash; W.t += dt;
  if (h.water > 0.0015 && v > 2) { W.t = 0; W.x = car.x; W.y = car.y; W.a = Math.min(1, v / 14); }
  if (W.t < 12) { const d = Math.hypot(W.x - cam.x, W.y - cam.y); put('wash', { x: W.x, y: W.y, g: W.a * Math.exp(-W.t / 4) / (1 + (d / 16) ** 2) }); }
  // --- dust devils
  for (const d of fx.devils || []) { const m = Math.hypot(d.x - cam.x, d.y - cam.y), g = Math.min(1, d.age / 1.5, (d.life - d.age) / 1.5) / (1 + (m / REACH.devil) ** 2); if (g > Math.max(CLOSE, L.devil || 0)) put('devil', { x: d.x, y: d.y, g }); }
  // --- the plane: you hear where it was. Sound takes three seconds from a kilometre off, so the drone trails behind the plane you see,
  // and its pitch falls as it goes by, all from the one delay
  const F = h.flight ||= []; h.clock = (h.clock || 0) + dt; const pl = env.planes && env.planes[0];
  if (pl) F.push([h.clock, pl.x, pl.y, pl.z]); while (F.length && F[0][0] < h.clock - 6) F.shift();
  if (F.length) {
    let k = F.length - 1; while (k > 0 && h.clock - F[k][0] < Math.hypot(F[k][1] - cam.x, F[k][2] - cam.y, F[k][3] - cam.z) / 343) k--;
    const a = F[k], d = Math.hypot(a[1] - cam.x, a[2] - cam.y, a[3] - cam.z), b = F[Math.min(F.length - 1, k + 6)], c = F[Math.max(0, k - 6)], el = b[0] - c[0];
    const back = el > 0.05 && Math.abs(b[1] - c[1]) < 80 * el + 5 ? ((b[1] - c[1]) * (a[1] - cam.x) + (b[2] - c[2]) * (a[2] - cam.y) + (b[3] - c[3]) * (a[3] - cam.z)) / d / el : 0;      // m/s away from us
    const old = h.clock - a[0] > d / 343 - 0.2;       // (the first sound of it has reached us)
    w.plane = old ? 0.62 / (1 + (d / 620) ** 1.7) : 0; if (w.plane < 0.02) w.plane = 0; w.pans.plane = pan(cam, a[1], a[2]); w.planeRate = 343 / (343 + clamp(back, -90, 90));
  }
  // --- the traffic (traffic.js): the nearest car as it comes, goes by and is gone, its pitch falling with it; and its horn
  w.pass = w.beep = w.passV = 0; w.passRate = 1;
  for (const c of env.traffic || []) {
    const dx = c.x - cam.x, dy = c.y - cam.y, d = Math.hypot(dx, dy) || 1; if (d > 130) continue; const V = c.road === 'on' ? c.v : 0, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), Y = Math.cos(car.yaw), Q = Math.sin(car.yaw), away = ((V * cy - car.vx * Y + car.vy * Q) * dx + (V * sy - car.vx * Q - car.vy * Y) * dy) / d, g = (0.12 + V / 20) * 0.95 / (1 + (d / 7) ** 1.7);
    if (g > w.pass) { w.pass = Math.min(1, g); w.pans.pass = pan(cam, c.x, c.y) * Math.min(1, d / 6); w.passRate = 343 / (343 + clamp(away, -90, 90)); w.passV = V; }
    if (c.beep > 0) { w.beep = Math.max(w.beep, 0.75 / (1 + (d / 22) ** 1.5)); w.pans.beep = pan(cam, c.x, c.y); }
  }
  // --- fruit off the market's tables: each piece as it lands, rolls on and meets the car
  const Z = h.fruit ||= []; let falls = 0;
  for (const f of fx.fruit || []) {
    const o = Z[f.k] ||= { vz: 0, hit: false }, up = f.on && f.wait <= 0;
    if (up && falls < 4) {
      const d = Math.hypot(f.x - cam.x, f.y - cam.y);
      if (d < 45 && o.vz < -1.2 && f.vz > o.vz + 1) { falls++; ev.push({ type: 'fruit', v: -o.vz, pan: pan(cam, f.x, f.y), far: d }); }
      if (f.hit && !o.hit) { falls++; ev.push({ type: 'fruit', v: Math.min(5, v / 3), pan: pan(cam, f.x, f.y), far: d, car: 1 }); }
    }
    o.vz = up ? f.vz : 0; o.hit = !!f.hit;
  }
  // --- leaves: only where the trees stand over the road, and only when the car itself drives through them
  if (fx.kicked != null) { const k = fx.kicked - (h.kicked ?? fx.kicked); h.kicked = fx.kicked; if (k > 1 && v > 6 && wood > 0.5) ev.push({ type: 'leaves', n: Math.min(8, k), pan: 0 }); }
  // --- what stands close beside the road goes by with a rush of air: trunks, poles, the city gates, the posts of a rail
  if (v > 6 && !(car.tip && car.tip.onBody)) {
    const hx = car.vx * Math.cos(car.yaw) - car.vy * Math.sin(car.yaw), hy = car.vx * Math.sin(car.yaw) + car.vy * Math.cos(car.yaw), fxx = hx / v, fyy = hy / v, step = v * dt, loud = Math.min(1, (v / 32) ** 1.6);
    let k = 0;
    const by = (x, y, wide) => { const dx = x - car.x, dy = y - car.y, along = dx * fxx + dy * fyy; if (along > 0 || along < -step || k > 2) return; const s = -dx * fyy + dy * fxx, d = Math.max(0.6, Math.abs(s) - 0.9); if (d > 12) return; k++; ev.push({ type: 'pass', g: loud * Math.min(1, 0.35 + wide * 0.5) / (1 + (d / 3.2) ** 1.5), pan: -Math.sign(s) * 0.85, w: clamp((0.4 + d * 0.6 + wide * 0.4) / v, 0.02, 0.3) }); };
    for (const t of fx.trees || []) by(t.x, t.y, 1.2); for (const p of A.posts) if (p.w > 1 && Math.abs(p.x - car.x) < 12 && Math.abs(p.y - car.y) < 12) by(p.x, p.y, p.w);
  }
  // --- birds. The ones you see are the ones you hear
  h.birdT -= dt;
  const birds = h.birdT <= 0 ? (typeof fx.birds === 'function' ? fx.birds() : fx.birds) : null;
  if (birds) {
    h.n = (h.n || 0) + 1; const r = hash(h.n); h.birdT = 9 + 16 * r; let best = null, bs = 0;
    // whoever is near and has something to say; a bird that called a moment ago waits (soaring kites call seldom)
    for (const b of birds) { const T = TALK[b.kind]; if (!T) continue; const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z); if (d > T.reach) continue; const s = T.often / (1 + d / 60) * (0.2 + hash(h.n * 7.1 + b.x * 0.37 + b.y * 0.11)); if (s > bs) { bs = s; best = b; h.far = d; } }
    if (best && hash(h.n * 3.3) < TALK[best.kind].say) { const T = TALK[best.kind]; ev.push({ type: 'bird', who: T.who, far: h.far, pan: pan(cam, best.x, best.y) }); }
  }
  for (const e of fx.events || []) if (e.what === 'birds') { const d = Math.hypot(e.x - cam.x, e.y - cam.y); if (d < 70) ev.push({ type: 'bird', who: 'alarm', far: d, pan: pan(cam, e.x, e.y) }); }
  return L;
}
// who says what: how far it carries, how readily it calls, and whether a flock chatters on
const TALK = { kite: { who: 'kite', reach: 260, often: 0.7, say: 0.35 }, pigeon: { who: 'coo', reach: 34, often: 1, say: 0.55 }, dove: { who: 'coo', reach: 45, often: 1.4, say: 0.6 }, myna: { who: 'myna', reach: 240, often: 1.6, say: 0.8, chat: true }, egret: { who: 'egret', reach: 220, often: 0.8, say: 0.5 } };
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
