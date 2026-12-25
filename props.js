// Steps 4-5 of the city plan (Dec 21): what stands in front of the houses, and what breaks when the car hits it.
// His asks (call, Dec 21): no barrier round a house, but "the pot and other things, so that there is something
// workable: if I smash into a house a pot falls, a fence gets broken"; the street life of a 2000s Bhaktapur street.
// Plain numbers, no three.js, so the physics tests (test/props.mjs) see the same props the game draws (propsmat.js).
//
//   In the front yards (track.js YARDS: where a house stands back from the road): clay pots in twos and threes by the
//   door (Bhaktapur's potters dry hundreds in the streets round Potters' Square), a doko (the conical carrying
//   basket), a crate, a stack of firewood, and on some plots a low wooden fence along the yard's front with a gap at
//   the door. A street of deep yards in the core is the potters' street: rows of pots drying.
//   On the stone steps of the houses with no yard: a pot or two, behind the wall line (the car can't reach them).
//   Electric poles at the house fronts, with sagging cables from pole to pole and down to the houses; shop signs over
//   the shop fronts; washing on lines on the flat roofs. These are looks only.
//
// Breaking: a prop the car can reach is a circle (or a few, for a fence) on the ground. When the car's body box
// touches it, the prop takes an impulse as a free body of its own mass (no wall: j = (1 + e) vn / (1/M + 1/m +
// (r x n)^2 / I), crash.js's rigid-body contact with a finite mass on the other side), so a 9 kg pot at 60 km/h
// costs the car about half a km/h at 60 km/h, a 22 kg fence section about 1.2 (test/props.mjs). Then it is broken: it no longer collides, and
// propsmat.js throws its pieces from that impulse. Broken props come back once the car is far away (propsmat.js).

import { shopOf } from './windows.js';

export const PROPS = {
  // kind: radius (m, the circle the car meets), height (m), mass (kg) [estimates: a 20-litre clay water pot (gagri)
  // ~6-9 kg empty, a big storage jar ~20 kg, a loaded doko ~3-5 kg, a fruit crate ~10 kg, firewood ~400 kg/m3],
  // e: how much the car bounces off it (clay and wood shatter: almost nothing)
  kinds: {
    pot: { r: 0.26, h: 0.5, mass: 8, e: 0.05 },
    potS: { r: 0.17, h: 0.32, mass: 3, e: 0.05 },
    potL: { r: 0.38, h: 0.78, mass: 20, e: 0.05 },
    doko: { r: 0.3, h: 0.72, mass: 4, e: 0.05 },
    crate: { r: 0.34, h: 0.5, mass: 10, e: 0.08 },
    wood: { r: 0.55, h: 0.75, mass: 70, e: 0.05 },
    fence: { r: 0.11, h: 1.0, mass: 22, e: 0.08, len: 1.9 },
  },
  yardMin: 0.9,          // m of yard before anything stands in it (a shallower yard gets only things on the step)
  fenceShare: 0.45,      // of yard houses with a fence along the yard's front
  potters: 0.18,         // share of deep-yard houses (2.4 m or more) that are potters: rows of pots drying
  pole: { every: [26, 40], height: 7.5, wires: [3, 5], sag: [0.012, 0.03], drop: [4.0, 5.6] },
  sign: { share: 0.6, height: [2.58, 2.72] },
  washing: { share: 0.45 },
  restoreAfter: 45, restoreDist: 90,   // s, m: a broken prop comes back after this long, once the car is this far away
};

const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const wallOf = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));
function rng(seed) {             // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function nearestPoint(P, x, y, hint = 0) {
  const n = P.length; let best = hint, bd = Infinity;
  for (let k = -80; k <= 80; k++) { const i = (hint + k + n) % n, d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
// the road's ground at (x, y) beside point q (the yard carries on from the road at its lean)
function groundZ(q, x, y) {
  const d = -(x - q.x) * Math.sin(q.heading) + (y - q.y) * Math.cos(q.heading);
  return roadH(q, d);
}

// plan: housePlan()'s result; kit: houses.json (variants with ground, roof, height)
// Returns { items: [...], poles: [...], wires: [...], signs: [...], washing: [...] }
//   item { id, kind, x, y, z (foot, m above sea level), yaw, s (scale), reach (can the car meet it), circles: [{x, y, r}], mass, e }
export function placeProps(track, plan, kit, seed = 5) {
  const P = track.points, n = P.length, R = rng(seed), R1 = R;
  const K = PROPS.kinds, items = [], poles = [], wires = [], signs = [], washing = [];
  const kitVar = {}; for (const v of kit.variants) kitVar[v.id] = v;
  const houses = plan.houses;
  let hint = 0; const nextPole = { 1: 0, [-1]: 0 }, first = {}, late = [];
  // How far along the city a house stands, from the first house on its side. The city runs over the start of the lap, where the
  // distance s starts again at 0: counted in s, no house after that line ever got a pole (Dec 22). What stands past it is
  // drawn from dice of its own (R2), so everything that stood before stays exactly as it was.
  const R2 = rng(seed + 100), along = (h) => ((h.s - (first[h.side] ??= h.s)) % track.length + track.length) % track.length;
  // the stretch with the deepest yards in the core: the potters' street
  // a grid of the road's points: a prop must stand past every road's verge, and (if the car can reach it) inside
  // that road's wall line on its side (in the yard, not in the house)
  const G = new Map(), C = 12;
  P.forEach((p, i) => { const k = Math.floor(p.x / C) + ',' + Math.floor(p.y / C); if (!G.has(k)) G.set(k, []); G.get(k).push(i); });
  const fits = (x, y, r, reach) => {
    let lane = null, best = Infinity;
    for (let a = Math.floor((x - 16) / C); a <= Math.floor((x + 16) / C); a++) for (let b = Math.floor((y - 16) / C); b <= Math.floor((y + 16) / C); b++)
      for (const i of G.get(a + ',' + b) || []) {
        const q = P[i], tx = Math.cos(q.heading), ty = Math.sin(q.heading), dx = x - q.x, dy = y - q.y;
        if (Math.abs(dx * tx + dy * ty) > 0.75) continue;
        const d = -dx * ty + dy * tx;
        if (Math.abs(d) - r < q.wall + 0.05) return false;                        // on a road or its verge
        if (Math.abs(d) < best) { best = Math.abs(d); lane = { q, d }; }
      }
    if (reach && lane && Math.abs(lane.d) + r > wallOf(lane.q, Math.sign(lane.d) || 1) - 0.03) return false;   // past the house front
    return true;
  };
  const offNet = (x, y, r) => !track.net || track.net.roadGap(x, y) > r;      // (the roads past the lap: net.js)
  const add = (kind, x, y, z, yaw, s, reach) => {
    const k = K[kind], id = items.length;
    const circles = [];
    if (kind === 'fence') { const tx = Math.cos(yaw), ty = Math.sin(yaw); for (const u of [-0.8, -0.27, 0.27, 0.8]) circles.push({ x: x + tx * u * s, y: y + ty * u * s, r: k.r }); }
    else circles.push({ x, y, r: k.r * s });
    if (!circles.every((c) => fits(c.x, c.y, c.r, reach) && offNet(c.x, c.y, c.r + 0.3))) return;
    items.push({ id, kind, x, y, z, yaw, s, reach, circles, mass: k.mass * s * s * s, e: k.e });
  };
  for (const h of houses) {
    const v = kitVar[h.id]; if (!v) continue;
    hint = nearestPoint(P, h.x, h.y, hint);
    const q = P[hint], side = h.side, yard = wallOf(q, side) - q.wall;
    const tx = -h.ny, ty = h.nx, hw = h.width / 2;                  // along the front; n points away from the road
    const at = (u, out) => ({ x: h.x + tx * u - h.nx * out, y: h.y + ty * u - h.ny * out });   // out: m toward the road
    const door = v.ground === 'door' ? (v.door || 0) * Math.max(0, hw - 1.3) * (h.width / v.width) : 0;
    const keepDoor = (u, w) => Math.abs(u - door) > 0.8 + w;
    if (yard >= PROPS.yardMin) {
      const potter = yard >= 2.4 && R() < PROPS.potters;
      if (potter) {     // rows of pots drying in the yard
        for (let row = 0; row < Math.floor((yard - 0.4) / 0.7); row++) for (let u = -hw + 0.4; u < hw - 0.3; u += 0.62 + R() * 0.15) {
          if (!keepDoor(u, 0.2)) continue;
          const kind = R() < 0.25 ? 'potS' : R() < 0.85 ? 'pot' : 'potL', p = at(u + (R() - 0.5) * 0.1, 0.55 + row * 0.7 + (R() - 0.5) * 0.08);
          add(kind, p.x, p.y, groundZ(q, p.x, p.y), R() * 6.28, 0.85 + R() * 0.3, true);
        }
      } else {
        const fence = yard >= 1.3 && R() < PROPS.fenceShare;
        if (fence) {    // a low fence along the yard's front, a gap at the door
          const out = yard - 0.25, L = K.fence.len;
          for (let u = -hw + L / 2 + 0.05; u <= hw - L / 2 + 0.01; u += L + 0.05) {
            if (!keepDoor(u, L / 2 - 0.5)) continue;
            const p = at(u, out);
            add('fence', p.x, p.y, groundZ(q, p.x, p.y), Math.atan2(ty, tx), 1, true);
          }
        }
        // pots by the door, in twos and threes
        const groups = 1 + Math.floor(R() * 2.4);
        for (let g = 0; g < groups; g++) {
          const u0 = (R() - 0.5) * (h.width - 1.6), cnt = 1 + Math.floor(R() * 3);
          if (!keepDoor(u0, 0.3)) continue;
          for (let c = 0; c < cnt; c++) {
            const kind = R() < 0.3 ? 'potS' : R() < 0.8 ? 'pot' : 'potL', p = at(u0 + c * 0.55 + (R() - 0.5) * 0.1, 0.45 + R() * Math.min(0.6, yard - 0.9));
            add(kind, p.x, p.y, groundZ(q, p.x, p.y), R() * 6.28, 0.85 + R() * 0.3, true);
          }
        }
        if (R() < 0.3) { const u = (R() < 0.5 ? -1 : 1) * (hw - 0.5), p = at(u, 0.45); add('doko', p.x, p.y, groundZ(q, p.x, p.y), R() * 6.28, 0.9 + R() * 0.2, true); }
        if (R() < 0.22 && yard >= 1.2) { const u = (R() - 0.5) * (h.width - 1.4), p = at(u, 0.5); if (keepDoor(u, 0.4)) add('crate', p.x, p.y, groundZ(q, p.x, p.y), Math.atan2(ty, tx) + (R() - 0.5) * 0.4, 0.9 + R() * 0.2, true); }
        if (R() < 0.2 && yard >= 1.5) { const u = (R() < 0.5 ? -1 : 1) * (hw - 0.9), p = at(u, 0.7); add('wood', p.x, p.y, groundZ(q, p.x, p.y), Math.atan2(ty, tx), 0.9 + R() * 0.2, true); }
      }
    } else if (R() < 0.35) {   // no yard: a pot or two on the stone step, behind the wall line
      const u = (R() - 0.5) * (h.width - 1.2);
      if (keepDoor(u, 0.2)) { const p = at(u, -0.22); add(R() < 0.5 ? 'potS' : 'pot', p.x, p.y, h.base + 0.35, R() * 6.28, 0.75, false); }
    }
    // electric poles at the house fronts with no yard, every 26-40 m along each side
    // Dec 21 (his drive: poles standing inside the houses): a pole stood 8 cm inside the front, through the projecting
    // windows and the eaves. Now it stands at the corner between two houses, its foot 14 cm out on the step, and never
    // taller than the eaves above it (they reach about a metre out over the street)
    const u0 = along(h), past = h.s < first[side], D = past ? R2 : R;
    if (yard < 0.05 && u0 >= nextPole[side]) {
      const p = at((D() < 0.5 ? -1 : 1) * (hw - 0.12), 0.14), eave = (v.height || 9) - 0.4;
      (past ? late : poles).push({ x: p.x, y: p.y, z: h.base, h: Math.min(PROPS.pole.height * (0.92 + D() * 0.16), eave), side, s: h.s, u: u0, past });
      nextPole[side] = u0 + PROPS.pole.every[0] + D() * (PROPS.pole.every[1] - PROPS.pole.every[0]);
    }
    // a shop sign over a shop front; washing on a flat roof
    if (v.ground !== 'door' && R() < PROPS.sign.share) {
      // (Dec 22: they faced into the house, so every name read backwards and the lintel hid half of it. Now they face the street, in front of
      // the lintel, or stand on the front edge of a concrete shade)
      const shade = v.roof === 'flat' && !(v.overhang > 0), p = at((R() - 0.5) * Math.max(0, h.width - 3), shade ? 0.24 : -0.25), up = R();
      signs.push({ x: p.x, y: p.y, z: h.base + (shade ? 2.85 : PROPS.sign.height[0] + up * (PROPS.sign.height[1] - PROPS.sign.height[0])), yaw: Math.atan2(-ty, -tx),
        w: Math.min(2.6, h.width - 1.0), h: 0.5, design: (R(), shopOf(h)) });      // (the sign of the trade its shop is dressed for: windows.js)
    }
    if (v.roof !== 'gable' && R() < PROPS.washing.share) {
      const top = h.base + v.height + 0.15, p0 = at(-hw * 0.6, -(0.6 + R() * 1.5 + (v.overhang || 0) * 0)), p1 = at(hw * 0.6, -(1.4 + R() * 2.5));
      washing.push({ a: [p0.x, p0.y, top + 1.5], b: [p1.x, p1.y, top + 1.45], n: 4 + Math.floor(R() * 5), seed: Math.floor(R() * 1e6) });
    }
  }
  // cables: from each pole to the next on the same side (several, at their own heights and sags), and from the pole
  // down to the houses either side; a few across the street
  poles.push(...late); if (track.net) for (let k = poles.length - 1; k >= 0; k--) if (!offNet(poles[k].x, poles[k].y, 0.9)) poles.splice(k, 1);
  for (const side of [1, -1]) {
    const ps = poles.filter((p) => p.side === side).sort((a, b) => a.u - b.u);
    for (let k = 0; k + 1 < ps.length; k++) {
      const a = ps[k], b = ps[k + 1], R = b.past ? R2 : R1, span = Math.hypot(b.x - a.x, b.y - a.y);
      if (span > 60) continue;
      const nw = PROPS.pole.wires[0] + Math.floor(R() * (PROPS.pole.wires[1] - PROPS.pole.wires[0] + 1));
      for (let w = 0; w < nw; w++) {
        const za = a.z + a.h - 0.2 - w * 0.28 - R() * 0.1, zb = b.z + b.h - 0.2 - w * 0.28 - R() * 0.1;
        wires.push({ a: [a.x, a.y, za], b: [b.x, b.y, zb], sag: span * (PROPS.pole.sag[0] + R() * (PROPS.pole.sag[1] - PROPS.pole.sag[0])) + 0.15, r: 0.008 + R() * 0.008 });
      }
      for (const d of [-1, 1]) {   // service drops to the house fronts either side of the pole
        if (R() < 0.4) continue;
        const ex = a.x + (b.x - a.x) * 0.15 * d, ey = a.y + (b.y - a.y) * 0.15 * d;   // 15% of the span along the fronts
        wires.push({ a: [a.x, a.y, a.z + a.h - 0.6], b: [ex, ey, a.z + PROPS.pole.drop[0] + R() * (PROPS.pole.drop[1] - PROPS.pole.drop[0])], sag: 0.25, r: 0.007 });
      }
    }
  }
  for (const a of poles.filter((p) => p.side === 1)) {   // across the street, now and then, to a pole on the other side
    if ((a.past ? R2 : R)() > 0.35) continue;
    let best = null, bd = 30;
    for (const b of poles) if (b.side === -1) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < bd) { bd = d; best = b; } }
    if (best) wires.push({ a: [a.x, a.y, a.z + a.h - 0.4], b: [best.x, best.y, best.z + best.h - 0.5], sag: bd * 0.02 + 0.2, r: 0.009, across: true });
  }
  if (plan.alley && plan.alley.length) alleyLife(track, plan, kitVar, { items, wires, signs, washing }, rng(seed + 900));
  return { items, poles, wires, signs, washing };
}

// The old city's alleys (galli.js, Dec 25), from photos of Patan's and Bhaktapur's: no pole has room there. The cables hang from house to house on iron brackets under the first
// floor's windows, in black bundles, and swing across to the other side again and again; a grey waste pipe comes down where two houses meet; the shops' boards hang over their doors and
// stick out into the lane, one behind the other; clothes dry on a line from window to window, high over the bikes; pots, baskets and crates stand on the stone step.
export const ALLEY = { bracket: [3.7, 4.5], wall: -0.45, out: -0.22, across: 0.6, wires: [3, 6], board: 0.62, blade: 0.4, blades: { w: 0.95, h: 0.42, z: 2.75 }, pipe: 0.34, line: 0.16, step: 0.62, kinds: ['pot', 'potS', 'pot', 'potL', 'potS', 'crate', 'doko', 'pot', 'wood'] };
function alleyLife(track, plan, kitVar, out, R) {
  const A = ALLEY, K = PROPS.kinds, net = track.net, by = new Map(); for (const h of plan.alley) { const k = h.alley + (h.side > 0 ? '+' : '-'); if (!by.has(k)) by.set(k, []); by.get(k).push(h); }
  const hooks = [], bundle = (a, b, n, tag) => { const span = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let w = 0; w < n; w++) out.wires.push({ a: [a[0], a[1], a[2] - w * 0.05 - R() * 0.05], b: [b[0], b[1], b[2] - w * 0.05 - R() * 0.05], sag: span * (0.012 + 0.022 * R()) + 0.05 + 0.10 * R(), r: 0.007 + 0.008 * R(), alley: true, tag }); };
  for (const [name, row] of by) { row.sort((p, q) => p.s - q.s); let last = null, wait = 0;
    for (const h of row) { const v = kitVar[h.id]; if (!v) continue; const tx = -h.ny, ty = h.nx, hw = h.width / 2, at = (u, o) => ({ x: h.x + tx * u - h.nx * o, y: h.y + ty * u - h.ny * o }), door = v.ground === 'door' ? (v.door || 0) * Math.max(0, hw - 1.3) * (h.width / v.width) : 0, yaw = Math.atan2(-ty, -tx);
      // the brackets and what hangs between them
      if (--wait < 0) { const u = (R() - 0.5) * h.width * 0.7, p = at(u, A.out), z = h.base + A.bracket[0] + R() * (A.bracket[1] - A.bracket[0]), H = { x: p.x, y: p.y, z, side: h.side, alley: h.alley, s: h.s }; hooks.push(H);
        if (last && Math.hypot(last.x - p.x, last.y - p.y) < 24) bundle([last.x, last.y, last.z], [p.x, p.y, z], A.wires[0] + Math.floor(R() * (A.wires[1] - A.wires[0] + 1)), 'along');
        if (R() < 0.7) { const q = at(u + (R() - 0.5) * 2.4, A.wall); bundle([p.x, p.y, z - 0.1], [q.x, q.y, h.base + 2.75 + 0.5 * R()], 1 + Math.floor(R() * 2), 'drop'); } last = H; wait = R() < 0.5 ? 1 : 2; }
      // the trade's board over the shop, and one that sticks out into the lane
      if (v.ground !== 'door' && R() < A.board) { const shade = v.roof === 'flat' && !(v.overhang > 0), p = at((R() - 0.5) * Math.max(0, h.width - 3), shade ? 0.24 : -0.25); out.signs.push({ x: p.x, y: p.y, z: h.base + (shade ? 2.85 : PROPS.sign.height[0] + R() * (PROPS.sign.height[1] - PROPS.sign.height[0])), yaw, w: Math.min(2.6, h.width - 1.0), h: 0.5, design: shopOf(h), alley: true }); }
      if (v.ground !== 'door' && v.roof !== 'flat' && R() < A.blade) { const B = A.blades, u = (R() < 0.5 ? -1 : 1) * (hw - 0.35), p = at(u, A.wall + 0.12 + B.w / 2), z = h.base + B.z + 0.3 * R(), f0 = at(u, A.wall), f1 = at(u, A.wall + 0.14 + B.w), up = z + B.h / 2 + 0.05; out.wires.push({ a: [f0.x, f0.y, up], b: [f1.x, f1.y, up], sag: 0, r: 0.016, alley: true, tag: 'arm' }); for (const t of [0, Math.PI]) out.signs.push({ x: p.x, y: p.y, z, yaw: Math.atan2(h.ny, h.nx) + t, w: B.w, h: B.h, design: shopOf(h), alley: true }); }
      if (R() < A.pipe) { const p = at((R() < 0.5 ? -1 : 1) * (hw - 0.09), A.wall + 0.06), top = h.base + v.height - 0.5; out.wires.push({ a: [p.x, p.y, top], b: [p.x, p.y, h.base + 0.22], sag: 0, r: 0.05, layer: 'stone', alley: true, tag: 'pipe' }); }
      // on the step, clear of the door and of the paving
      if (R() < A.step) { const u0 = (R() - 0.5) * (h.width - 1.4), many = 1 + Math.floor(R() * 3), first = A.kinds[Math.floor(R() * A.kinds.length)]; for (let c = 0; c < many; c++) { const u = u0 + c * 0.52, kind = c ? (R() < 0.5 ? 'potS' : 'pot') : first, k = K[kind], s = (kind === 'wood' ? 0.6 : 0.78) + 0.2 * R(), r = k.r * s; if (Math.abs(u - door) < 0.8 + r || Math.abs(u) > hw - r) continue;
          const p = at(u, r + 0.03); if (net.roadGap(p.x, p.y) < r - 0.12) continue; out.items.push({ id: out.items.length, kind, x: p.x, y: p.y, z: h.base, yaw: kind === 'crate' || kind === 'wood' ? Math.atan2(ty, tx) + (R() - 0.5) * 0.2 : R() * 6.28, s, reach: true, circles: [{ x: p.x, y: p.y, r }], mass: k.mass * s * s * s, e: k.e, alley: true }); } }
    } }
  // over the lane to the other side
  for (const a of hooks) { if (a.side < 0) continue; let best = null, bd = 13; for (const b of hooks) if (b.side < 0 && b.alley === a.alley) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < bd) { bd = d; best = b; } } if (best && R() < A.across) bundle([a.x, a.y, a.z + 0.45], [best.x, best.y, best.z + 0.45], A.wires[0] + Math.floor(R() * 4), 'across'); }
  const upper = (h) => kitVar[h.id] && kitVar[h.id].storeys > 2; for (const h of plan.alley) { if (h.side < 0 || !upper(h) || R() > A.line) continue; let best = null, bd = 9.5; for (const o of plan.alley) if (o.side < 0 && o.alley === h.alley && upper(o)) { const d = Math.hypot(o.x - h.x, o.y - h.y); if (d < bd) { bd = d; best = o; } } if (!best) continue;
    const z = h.base + 5.35 + 0.5 * R(); out.washing.push({ a: [h.x - h.nx * A.wall, h.y - h.ny * A.wall, z], b: [best.x - best.nx * A.wall, best.y - best.ny * A.wall, best.base + 5.35 + 0.4 * R()], n: 5 + Math.floor(R() * 5), seed: Math.floor(R() * 1e6), alley: true }); }
}

// The physics side: which props the car can still hit, and hitting them.
// makePropHits(items) -> { hit(car, carHalf, ahead) -> [events], isBroken(id), restore(id), events: [] (drained by the drawing) }
export function makePropHits(items, cell = 8) {
  const grid = new Map(), broken = new Uint8Array(items.length), events = [];
  for (const it of items) {
    if (!it.reach) continue;
    for (const c of it.circles) {
      const k = Math.floor(c.x / cell) + ',' + Math.floor(c.y / cell);
      if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ it, c });
    }
  }
  function near(x, y, reach) {
    const out = [];
    for (let i = Math.floor((x - reach) / cell); i <= Math.floor((x + reach) / cell); i++)
      for (let j = Math.floor((y - reach) / cell); j <= Math.floor((y + reach) / cell); j++) for (const e of grid.get(i + ',' + j) || []) out.push(e);
    return out;
  }
  // car: physics car (x, y, yaw, vx, vy body frame, r, spec.mass, Iz); H: { length, width } half sizes; ahead: box centre ahead of the cg
  function hit(car, H, ahead) {
    let any = null;
    const L = H.length, W = H.width, m = car.spec.mass, Iz = car.Iz;
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    for (const { it, c: o } of near(car.x, car.y, L + Math.abs(ahead) + 1)) {
      if (broken[it.id]) continue;
      const dx = o.x - car.x, dy = o.y - car.y;
      const lx = dx * c + dy * s - ahead, ly = -dx * s + dy * c;
      const qbx = Math.max(-L, Math.min(L, lx)), qy = Math.max(-W, Math.min(W, ly));
      const ex = qbx - lx, ey = qy - ly, d = Math.hypot(ex, ey);
      if (d >= o.r && !(Math.abs(lx) < L && Math.abs(ly) < W)) continue;
      // normal from the prop to the car (world), and the touching point's arm from the cg
      let nxl = d > 1e-6 ? ex / d : -Math.sign(lx) || -1, nyl = d > 1e-6 ? ey / d : 0;
      const nx = nxl * c - nyl * s, ny = nxl * s + nyl * c;
      const qx = qbx + ahead, ax = qx * c - qy * s, ay = qx * s + qy * c;
      let vx = car.vx * c - car.vy * s, vy = car.vx * s + car.vy * c;
      const pvx = vx - car.r * ay, pvy = vy + car.r * ax, vn = pvx * nx + pvy * ny;
      if (vn >= 0) continue;                                       // moving apart (or resting against it)
      const an = ax * ny - ay * nx;
      const j = -(1 + it.e) * vn / (1 / it.mass + 1 / m + an * an / Iz);
      vx += j * nx / m; vy += j * ny / m;
      car.vx = vx * c + vy * s; car.vy = -vx * s + vy * c; car.r += (ax * j * ny - ay * j * nx) / Iz;
      broken[it.id] = 1;
      // the prop flies off along -n with the speed the impulse gives it (it is thrown, it does not push back)
      const ev = { id: it.id, kind: it.kind, x: o.x, y: o.y, z: it.z, vx: -j * nx / it.mass, vy: -j * ny / it.mass, speed: -vn, impulse: j };
      events.push(ev); any = ev;
    }
    return any;
  }
  // what still stands within 1.5 m of a point, with its top (m above the sea): for the camera (cameras.js)
  const all = new Map(); for (const it of items) for (const c of it.circles || []) { const k = Math.round(c.x / 3) + ',' + Math.round(c.y / 3); if (!all.has(k)) all.set(k, []); all.get(k).push({ id: it.id, x: c.x, y: c.y, r: c.r, top: it.z + PROPS.kinds[it.kind].h * it.s }); }
  const tops = (x, y) => { const out = [], i = Math.round(x / 3), j = Math.round(y / 3); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const o of all.get(a + ',' + b) || []) if (!broken[o.id]) out.push(o); return out; };
  return { hit, tops, events, isBroken: (id) => !!broken[id], restore: (id) => { broken[id] = 0; }, count: items.length,
    save: () => broken.slice(), load: (b) => { broken.set(b); events.length = 0; } };      // (for the replay's tape, replay.js)
}
