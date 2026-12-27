// The home: the first house (Dec 24, 2026; his yes: "on the hills beside our road, with a driveway you can drive up", a yard, a garage, four empty places).
// THE ONE PLACE for where everything of it stands. Plain maths, no three.js: the ground the tyres touch (track.js groundAt), the walls the car
// meets, the shape of the land under it (tools/edges/shape_home.mjs), what is drawn (homemesh.js), and the tests all read the same numbers.
// A world has a home when its world.js says so: home: { at: metres round the lap, side: +1 left / -1 right of the road }. Without one nothing changes.
//
// Its own directions, in metres from the middle of the road at the gate: v away from the road, u to the right when you look from the road at the house
// (on the summit: u east, v north). Heights are metres above the road there.
import { contact, restitution, rollKick, sideways, hitHeight, CRASH } from './crash.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dsmooth = (a, b, x) => { const t = (x - a) / (b - a); return t <= 0 || t >= 1 ? 0 : 6 * t * (1 - t) / (b - a); };

export const PLAN = {
  gate: 13,                       // v of the edge line the gate stands in (the boulders' line)
  road: 7,                        // half the road there
  drive: { half: 3.3, bend: 5, from: 17, to: 43, flare: 2.9 },      // half its width; how far it swings to the right on the way up; and how much wider it opens at the road
  yard: { u0: -21, u1: 22, v0: 44, v1: 62, up: 2.2 },               // the paved yard between its walls, and how high it lies over the road
  side: { u0: 3, u1: 22, v1: 66 },                                  // the strip of yard beside the house
  house: { u0: -9, u1: 3, v0: 62, v1: 70, porch: 1.0, step: 0.36 }, // the house's walls; the raised brick step along its front
  garage: { u0: -21.35, u1: -13.2, v0: 49.4, v1: 57.8, wall: 0.36, door: [51.45, 55.75], doorH: 2.75, eave: 3.15, sunk: 0.0 },
  wall: { t: 0.35, h: 0.85, cap: 0.1 }, parapet: { t: 0.34, h: 0.5 },
  pier: { size: 0.8, h: 2.25, at: 3.75 },
  stand: { u: 12.5, v: 53, yaw: 150 },                              // where the car waits when the game opens: degrees from u toward v
  // four empty places, for what he puts there later: squares of earth in a stone frame, level with the paving
  places: [{ u: 18.4, v: 62.4 }, { u: 18.4, v: 47.6 }, { u: -17.4, v: 46.6 }, { u: 7.4, v: 63.4 }], place: 2.6,
};
const Y = PLAN.yard, D = PLAN.drive, G = PLAN.garage, H0 = PLAN.house;
export const driveMid = (v) => D.bend * smooth(D.from, D.to, v);
const driveLean = (v) => D.bend * dsmooth(D.from, D.to, v);
export const driveHalf = (v) => D.half + D.flare * (1 - smooth(PLAN.road, PLAN.gate, v)) ** 1.5;
const rise = (v) => Y.up * smooth(9.7, Y.v0 - 0.5, v);

export function makeHome(track, at) {
  const P = track.points, n = P.length; let i = 0; for (let k = 0; k < n; k++) if (Math.abs(P[k].s - at.at) < Math.abs(P[i].s - at.at)) i = k;
  const q = P[i], side = at.side, vx = -Math.sin(q.heading) * side, vy = Math.cos(q.heading) * side, ux = vy, uy = -vx, z0 = q.h;
  const toLocal = (x, y) => { const dx = x - q.x, dy = y - q.y; return [dx * ux + dy * uy, dx * vx + dy * vy]; };
  const toWorld = (u, v) => [q.x + ux * u + vx * v, q.y + uy * u + vy * v];
  // the road's own height along the mouth of the drive (it falls a little toward one side)
  const roadAt = (() => { const L = []; for (let k = -14; k <= 14; k++) { const p = P[(i + k + n) % n], [u] = toLocal(p.x, p.y); L.push([u, p.h - side * PLAN.road * Math.tan(p.bank)]); } L.sort((a, b) => a[0] - b[0]);
    return (u) => { let k = 0; while (k < L.length - 2 && L[k + 1][0] < u) k++; const [a, ha] = L[k], [b, hb] = L[k + 1]; return mix(ha, hb, clamp((u - a) / (b - a), 0, 1)); }; })();
  const heightAt = (u, v) => mix(roadAt(clamp(u, -13, 13)), z0, smooth(8, 24, v)) + rise(v);

  // is this spot the home's own ground (paving, or what lies inside its walls and the walls themselves)? Past the edge line only here the road's own edge lets you through
  const inYard = (u, v, g = 0) => v >= Y.v0 - g && u >= Y.u0 - g && u <= Y.u1 + g && v <= (u >= PLAN.side.u0 - g ? PLAN.side.v1 : u >= H0.u0 ? H0.v1 : Y.v1) + g;
  const holdsUV = (u, v) => {
    if (v < PLAN.road || v > 72 || u < Y.u0 - 2 || u > Y.u1 + 2) return false;
    if (v < Y.v0) { const w = v < PLAN.gate ? driveHalf(v) + EASE : D.half + 1.5; if (Math.abs(u - driveMid(v)) <= w * Math.hypot(1, driveLean(v))) return true; }
    return inYard(u, v, 1.5);
  };
  // the paving itself (for the grip under the tyres and the grass): not the soft edge beside the mouth
  const pavedUV = (u, v) => (v < Y.v0 ? v >= PLAN.road && Math.abs(u - driveMid(v)) <= driveHalf(v) * Math.hypot(1, driveLean(v)) : inYard(u, v));

  const home = { i, s: q.s, side, x: q.x, y: q.y, z0, axes: { ux, uy, vx, vy }, plan: PLAN, toLocal, toWorld, heightAt, holdsUV, pavedUV, roadAt,
    holds: (x, y) => { const dx = x - q.x, dy = y - q.y; if (dx * dx + dy * dy > 6400) return false; return holdsUV(dx * ux + dy * uy, dx * vx + dy * vy); },
    // does the edge line of the road stand open here? u: along it from the gate
    opening: (u) => Math.abs(u) < PLAN.pier.at + 3.9,
    // where nothing grows and no stone lies: all of it and a margin
    covers: (x, y, m = 0) => { const dx = x - q.x, dy = y - q.y; if (dx * dx + dy * dy > 8100) return false; const u = dx * ux + dy * uy, v = dx * vx + dy * vy;
      if (v < PLAN.road - m || v > 72 + m) return false; if (v < Y.v0 + 1 && Math.abs(u - driveMid(v)) <= driveHalf(v) + 0.5 + m) return true;
      if (Math.abs(v - PLAN.gate) < 1 + m && Math.abs(u) < PLAN.pier.at + 4 + m) return true;
      return u > Y.u0 - 0.6 - m && u < Y.u1 + 0.6 + m && v > Y.v0 - 0.6 - m && v < (u > H0.u0 - 0.5 - m ? 70.6 : 62.6) + m; },
    // the open meadow round it: no tree here, so that the house is seen from the road and the mountains from its yard
    open: (x, y) => { const [u, v] = toLocal(x, y); if (v < 8 || v > 82) return false; const w = 5 * Math.sin(v * 0.21) + 3 * Math.sin(v * 0.47 + 1); return u > -29 + w * 0.6 && u < 30 + w; },
    ground: (x, y, land) => ground(...toLocal(x, y), land),
    boxes: null, solid: null, stand: null, garage: null };
  // the ground at a spot: { h, gx, gy (rise per metre, world), paved 0..1 }. land(): the land's own height there, for the soft edge beside the drive's mouth
  function ground(u, v, land) {
    const e = 0.05, h = heightAt(u, v), du = (heightAt(u + e, v) - heightAt(u - e, v)) / (2 * e), dv = (heightAt(u, v + e) - heightAt(u, v - e)) / (2 * e);
    let paved = 1, z = h; const past = v < PLAN.gate ? Math.abs(u - driveMid(v)) - driveHalf(v) : 0;
    if (past > 0 && land) { paved = 1 - smooth(0, EASE, past); z = mix(land(), h, paved); }
    return { h: z, gx: (du * ux + dv * vx) * paved, gy: (du * uy + dv * vy) * paved, paved };
  }

  // ---------------------------------------------------------------- what a car hits
  // boxes: { what, u, v (middle), hu, hv (half sizes along its own a and b), ang (a's direction from u toward v), lo, hi (m over the road at the gate), kind, chain }
  // chain: a piece of a longer wall: only its long faces count (the next piece goes on where it ends)
  const B = [], box = (what, u0, u1, v0, v1, lo, hi, kind = 'wall', more = {}) => B.push({ what, u: (u0 + u1) / 2, v: (v0 + v1) / 2, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2, ang: 0, lo, hi, kind, ...more });
  const W = PLAN.wall, up = Y.up, top = up + W.h, pz = heightAt(0, PLAN.gate) - z0, pr = PLAN.pier;
  for (const s of [-1, 1]) {
    box('pier', s * pr.at - pr.size / 2, s * pr.at + pr.size / 2, PLAN.gate - 0.2, PLAN.gate - 0.2 + pr.size, pz - 0.6, pz + pr.h);
    const a = s * (pr.at + pr.size / 2), b = s * (pr.at + 4.2); box('wing', Math.min(a, b), Math.max(a, b), PLAN.gate, PLAN.gate + 0.45, pz - 0.8, pz + 1.2);
  }
  home.edges = [];              // the parapets' lines, for drawing: per side [[u, v] ...] along the middle of the wall
  for (const s of [-1, 1]) {
    const off = D.half + PLAN.parapet.t / 2, v0 = PLAN.gate + pr.size - 0.3, v1 = Y.v0 - 0.02, N = 15, L = [];
    for (let k = 0; k <= N; k++) { const v = mix(v0, v1, k / N), l = driveLean(v), c = Math.hypot(1, l); L.push([driveMid(v) + s * off / c, v - s * off * l / c]); }
    L[N][1] = v1; home.edges.push({ side: s, line: L });
    for (let k = 0; k < N; k++) { const [a, b] = [L[k], L[k + 1]], du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), z = heightAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) - z0;
      B.push({ what: 'parapet', u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2, hu: l / 2 + 0.05, hv: PLAN.parapet.t / 2, ang: Math.atan2(dv, du), lo: z - 1.5, hi: z + PLAN.parapet.h, kind: 'barrier', chain: true }); }
  }
  const dm = driveMid(Y.v0), pe = 0.6, gap = [dm - pr.at - pe / 2, dm + pr.at + pe / 2];
  for (const s of [-1, 1]) box('post', dm + s * pr.at - pe / 2, dm + s * pr.at + pe / 2, Y.v0 - 0.48, Y.v0 + 0.12, up - 1.2, top + 0.35);
  box('yardwall', Y.u0 - W.t, gap[0], Y.v0 - W.t, Y.v0, up - 1.4, top, 'wall', { face: 's' }); box('yardwall', gap[1], Y.u1 + W.t, Y.v0 - W.t, Y.v0, up - 1.4, top, 'wall', { face: 's' });
  box('yardwall', Y.u1, Y.u1 + W.t, Y.v0, PLAN.side.v1, up - 1.4, top); box('yardwall', H0.u1, Y.u1 + W.t, PLAN.side.v1, PLAN.side.v1 + W.t, up - 1.4, top);
  box('yardwall', Y.u0 - W.t, Y.u0, Y.v0, G.v0, up - 1.4, top); box('yardwall', Y.u0 - W.t, Y.u0, G.v1, Y.v1, up - 1.4, top); box('yardwall', Y.u0 - W.t, H0.u0, Y.v1, Y.v1 + W.t, up - 1.4, top);
  box('house', H0.u0, H0.u1, H0.v0, H0.v1, up - 1.4, up + 9.6); box('step', H0.u0 - 0.25, H0.u1 + 0.25, H0.v0 - H0.porch, H0.v0, up - 0.4, up + H0.step, 'barrier');
  const g = G.wall; box('garage', G.u0, G.u1, G.v0, G.v0 + g, up - 1.4, up + G.eave); box('garage', G.u0, G.u1, G.v1 - g, G.v1, up - 1.4, up + G.eave); box('garage', G.u0, G.u0 + g, G.v0 + g, G.v1 - g, up - 1.4, up + G.eave);
  box('garage', G.u1 - g, G.u1 + 0.09, G.v0, G.door[0], up - 0.5, up + G.eave); box('garage', G.u1 - g, G.u1 + 0.09, G.door[1], G.v1, up - 0.5, up + G.eave);
  const base = Math.atan2(uy, ux), settle = (b) => { [b.x, b.y] = toWorld(b.u, b.v); const a = b.ang + base; b.ax = Math.cos(a); b.ay = Math.sin(a); b.r = Math.hypot(b.hu, b.hv); return b; };
  for (const b of B) settle(b);
  home.put = (id, list) => { if (!B.some((b) => b.id === id)) for (const b of list) B.push(settle({ ...b, id })); };      // something new that stands in the yard (presents.js)
  home.boxes = B; home.overhead = [{ u0: G.u0, u1: G.u1, v0: G.v0, v1: G.v1, lo: up + G.doorH, hi: up + G.eave + 1.9 }];      // the garage's lintel and roof: nothing the car meets, but the camera does
  // the camera's question: does this point lie inside something of the home's? (z: m above the sea)
  home.solid = (x, y, z) => { const dx = x - q.x, dy = y - q.y; if (dx * dx + dy * dy > 6400) return false; const h = z - z0, M = 0.18;
    for (const b of B) { if (h > b.hi + M || h < b.lo) continue; const ex = x - b.x, ey = y - b.y; if (Math.abs(ex * b.ax + ey * b.ay) < b.hu + M && Math.abs(-ex * b.ay + ey * b.ax) < b.hv + M) return true; }
    const u = dx * ux + dy * uy, v = dx * vx + dy * vy; for (const o of home.overhead) if (h > o.lo - M && h < o.hi && u > o.u0 - 0.5 && u < o.u1 + 0.5 && v > o.v0 - 0.5 && v < o.v1 + 0.5) return true;
    return false; };
  home.near = (x, y, r) => { const out = []; for (const b of B) { const dx = b.x - x, dy = b.y - y, R = b.r + r; if (dx * dx + dy * dy < R * R) out.push(b); } return out; };

  // where the car waits, and the garage: is this spot inside it?
  const [sx, sy] = toWorld(PLAN.stand.u, PLAN.stand.v); home.stand = { x: sx, y: sy, yaw: base + PLAN.stand.yaw * Math.PI / 180 };
  home.inGarage = (x, y) => { const [u, v] = toLocal(x, y); return u > G.u0 && u < G.u1 - 1.2 && v > G.v0 && v < G.v1; };
  // R in here: on the stand; on the drive: its middle, looking up it
  home.reset = (x, y, yaw) => { const v = toLocal(x, y)[1]; if (v > Y.v0 - 1) return home.stand; const c = clamp(v, 15, Y.v0 - 3), [a, b] = toWorld(driveMid(c), c), way = base + Math.atan2(1, driveLean(c));
    return { x: a, y: b, yaw: Math.cos(yaw - way) >= 0 ? way : way + Math.PI }; };
  return home;
}
export const EASE = 0.8;      // m beside the drive's mouth over which the paving's height runs out onto the land

// ---------------------------------------------------------------- the car against its walls
// The body box against each box (separating axes): pushed out the shortest way, and an impulse where they touch (crash.js contact), as at any wall.
// H: the body's half length and width; ahead: its middle in front of the centre of gravity. Returns the hardest hit, m/s.
const REACH = { wall: [0, 9], barrier: [0, 0.7], rail: [0.45, 0.8] };
export function hitHome(car, home, H, ahead, hits = null) {
  let worst = 0; const list = home.near(car.x, car.y, Math.hypot(H.length, H.width) + Math.abs(ahead) + 0.1); if (!list.length) return 0;
  for (let pass = 0; pass < 2; pass++) for (const b of list) {
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw), cx = car.x + c * ahead, cy = car.y + s * ahead, dx = cx - b.x, dy = cy - b.y;
    const cc = Math.abs(c * b.ax + s * b.ay), cs = Math.abs(-c * b.ay + s * b.ax);        // the car's length along the box's a and b
    const da = dx * b.ax + dy * b.ay, db = -dx * b.ay + dy * b.ax, pa = b.hu + H.length * cc + H.width * cs - Math.abs(da), pb = b.hv + H.length * cs + H.width * cc - Math.abs(db); if (pa <= 0 || pb <= 0) continue;
    const dl = dx * c + dy * s, dw = -dx * s + dy * c, pl = H.length + b.hu * cc + b.hv * cs - Math.abs(dl), pw = H.width + b.hu * cs + b.hv * cc - Math.abs(dw); if (pl <= 0 || pw <= 0) continue;
    let pen = pb, k = Math.sign(db) || 1, nx = -b.ay * k, ny = b.ax * k;                  // out of the box, toward the car
    if (!b.chain) {
      if (pa < pen) { pen = pa; k = Math.sign(da) || 1; nx = b.ax * k; ny = b.ay * k; }
      if (pl < pen - 1e-3) { pen = pl; k = Math.sign(dl) || 1; nx = c * k; ny = s * k; }
      if (pw < pen - 1e-3) { pen = pw; k = Math.sign(dw) || 1; nx = -s * k; ny = c * k; }
    }
    // where they touch: the corners of each inside the other, by how deep
    let sum = 0, ax = 0, ay = 0; const add = (x, y, w) => { sum += w; ax += w * (x - car.x); ay += w * (y - car.y); };
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const x = cx + c * H.length * i - s * H.width * j, y = cy + s * H.length * i + c * H.width * j, ex = x - b.x, ey = y - b.y, a = b.hu - Math.abs(ex * b.ax + ey * b.ay), e = b.hv - Math.abs(-ex * b.ay + ey * b.ax);
      if (b.chain ? e > 0 && a > -H.width * 2 : a > 0 && e > 0) add(x, y, Math.min(e, b.chain ? 9 : a) + 1e-4);
      const X = b.x + b.ax * b.hu * i - b.ay * b.hv * j, Z = b.y + b.ay * b.hu * i + b.ax * b.hv * j, fx = X - cx, fy = Z - cy, l = H.length - Math.abs(fx * c + fy * s), w = H.width - Math.abs(-fx * s + fy * c);
      if (!b.chain && l > 0 && w > 0) add(X, Z, Math.min(l, w) + 1e-4);
    }
    if (sum > 0) { ax /= sum; ay /= sum; } else { ax = -nx * H.width + c * ahead; ay = -ny * H.width + s * ahead; }
    car.x += nx * pen; car.y += ny * pen;
    const r = contact(car, ax, ay, nx, ny, restitution, CRASH.wallFriction); if (!(r.vn > 0)) continue;
    rollKick(car, sideways(car, r.jx, r.jy), hitHeight(car.spec, b.kind)); worst = Math.max(worst, r.vn);
    if (hits) hits.push({ kind: 'wall', ax, ay, nx, ny, vn: r.vn, jx: r.jx, jy: r.jy, vt: r.vt, e: restitution(r.vn), low: REACH[b.kind][0], high: REACH[b.kind][1] });
  }
  return worst;
}

// ---------------------------------------------------------------- the paving, for the road's own mesh (road.js buildRoadSurface): the same bricks as the city's streets
// Returns quads of points { u, v, h (m above the sea), kind } : 'brick', 'slab' (stone: the threshold at the road, the edges)
export function homePaving(home) {
  const quads = [], pt = (u, v, dh = 0) => ({ u, v, h: home.heightAt(u, v) + dh }), quad = (a, b, c, d, kind) => quads.push({ pts: [a, b, c, d], kind });
  // the drive: rows across it, a stone at the road, stone edges where no wall stands
  const rows = []; for (let v = PLAN.road; v < PLAN.gate; v += 0.75) rows.push(v); for (let v = PLAN.gate; v < Y.v0; v += 1.55) rows.push(v); rows.push(Y.v0);
  const cols = (v) => { const c = driveMid(v), w = driveHalf(v) + (v > PLAN.gate ? 0.04 : 0), k = Math.hypot(1, driveLean(v)), e = v > PLAN.gate + 0.1 ? 0 : 0.28; return [-w - 0.0, -w + e, -w / 3, w / 3, w - e, w].map((o) => c + o * k); };
  for (let r = 0; r + 1 < rows.length; r++) { const a = cols(rows[r]), b = cols(rows[r + 1]);
    for (let c = 0; c < 5; c++) { if (b[c + 1] - b[c] < 1e-3 && a[c + 1] - a[c] < 1e-3) continue; quad(pt(a[c], rows[r]), pt(a[c + 1], rows[r]), pt(b[c + 1], rows[r + 1]), pt(b[c], rows[r + 1]), c === 0 || c === 4 ? (rows[r] < PLAN.gate ? 'slab' : 'brick') : r === 0 ? 'slab' : 'brick'); } }
  // the mouth's edge stones go down into the ground beside it
  for (let r = 0; rows[r] < PLAN.gate; r++) { const a = cols(rows[r]), b = cols(rows[r + 1]); for (const c of [0, 5]) { const p = [a[c], rows[r]], q = [b[c], rows[r + 1]], L = [pt(...p), pt(...q), pt(...q, -0.35), pt(...p, -0.35)]; quads.push({ pts: c ? L.reverse() : L, kind: 'slab', side: c ? 1 : -1 }); } }
  // the yard, in squares of about 3 m, and the strip beside the house
  // (stone slabs along the walls, and a walk of them in front of the house; brick in the middle)
  const cuts = (list) => list.slice(1).flatMap((b, k) => { const a = list[k], n = Math.ceil((b - a) / 3); return Array.from({ length: n }, (_, i) => mix(a, b, i / n)); }).concat(list.at(-1)), g = PLAN.garage.u1;
  const field = (U, V, stone) => { const A = cuts(U), B = cuts(V); for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j + 1 < B.length; j++) quad(pt(A[i], B[j]), pt(A[i + 1], B[j]), pt(A[i + 1], B[j + 1]), pt(A[i], B[j + 1]), stone((A[i] + A[i + 1]) / 2, (B[j] + B[j + 1]) / 2) ? 'slab' : 'brick'); };
  field([Y.u0 - 0.05, Y.u0 + 0.8, g, H0.u0 - 0.25, H0.u1 + 0.25, Y.u1 - 0.8, Y.u1 + 0.05], [Y.v0, Y.v0 + 0.8, 59.4, 61, Y.v1 + 0.05], (u, v) => (v < Y.v0 + 0.8 && Math.abs(u - driveMid(Y.v0)) > PLAN.pier.at - 0.3) || u > Y.u1 - 0.8 || (u < Y.u0 + 0.8 && v < PLAN.garage.v0) || (v > 59.4 && v < 61 && u > H0.u0 - 1.5 && u < H0.u1 + 0.3));
  field([PLAN.side.u0 - 0.05, PLAN.side.u0 + 1, Y.u1 - 0.8, Y.u1 + 0.05], [Y.v1 + 0.05, PLAN.side.v1 - 0.75, PLAN.side.v1 + 0.05], (u, v) => u < PLAN.side.u0 + 1 || u > Y.u1 - 0.8 || v > PLAN.side.v1 - 0.75);
  return quads;
}
