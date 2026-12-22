// What fills the city's openings (Dec 22, 2026): glass, curtains, iron grilles, shutters, doors, shop fronts with their goods, and the
// rooms behind. The kit (houses/houses.json "openings") says where each house has a window, a door or a shop bay; here every
// house decides for itself what is in each of them, from its own spot on the map, so two houses of the same build never look the same,
// and the same house looks the same on every computer and every start. Plain numbers, no three.js (housemat.js draws them, props.js
// asks shopOf() so that a shop's sign fits its goods, test/windows.mjs checks them).
//
// A room is not modelled in the game: the opening is one flat pane, and the house material looks through it into a picture of a room
// made in Blender (tools/houses/make_rooms.py), by its depth. What the pane needs to know is packed into its `look`:
//   x  texture layer + 16 x room      y  this opening's own number (0..1)
//   z  -(width in cm + 1024 x (how the curtain hangs + 8 x its cloth))
//   w  -(height in cm + 512 x flags)
// Everywhere else on a house z and w are 0 or 1 (wall, roof), or w = -(1 + paint) for painted wood.

export const ROOMS = ['kirana', 'sweets', 'tea', 'newa', 'pots', 'cloth', 'paper', 'curd', 'bed', 'living', 'kitchen', 'shrine', 'store', 'study', 'old', 'sanctum'];
export const SHOPS = 8;             // the first eight are shops, in the order of the painted signs (propsmat.js SIGNS)
export const FLAG = { glass: 1, lattice: 2, grille: 4, mirror: 8, floor: 16 };   // floor: the opening starts at the room's floor (a door)
export const CURTAIN = { none: 0, closed: 1, left: 2, right: 3, sides: 4, low: 5, gap: 6, half: 7 };
// cells of the 'fronts' picture, in 64ths from its top left corner (tools/houses/make_fronts.py CELLS)
const CELL = { shutter: [0, 16, 16, 16], door: [0, 32, 16, 16], maize: [0, 48, 8, 16], chilli: [8, 48, 4, 16], sachets: [12, 48, 8, 16], shawl0: [20, 48, 8, 16], shawl1: [28, 48, 8, 16],
  toran: [36, 48, 16, 8], burlap: [36, 56, 8, 8], fruit: [44, 56, 8, 8], rice: [52, 48, 4, 4], dal: [56, 48, 4, 4], bean: [60, 48, 4, 4], peas: [52, 52, 4, 4] };
// how often each thing is seen [estimates from photos of Bhaktapur's streets; shops open: a Friday, 2:15 PM]
export const ODDS = { shopOpen: 0.66, steel: 0.35, glazed: 0.72, grille: 0.55, woodShutters: 0.3, openLeaf: 0.16, maize: 0.4, toran: 0.42, shawl: 0.45, doorAjar: 0.3,
  curtain: { win: [0.3, 0.12, 0.1, 0.1, 0.2, 0.08, 0.06, 0.04], lattice: [0.72, 0.16, 0, 0, 0, 0.12, 0, 0] } };
// paint on wooden frames, shutters and doors (housemat.js PAINT): 1 dark oil, 2 green, 3 blue, 4 cream, 5 maroon, 6 turquoise, 7 bare teak
const PAINTS = [1, 1, 2, 2, 3, 3, 4, 5, 6, 7];

export function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seedOf = (h, k) => Math.imul(Math.round(h.x * 20) + 40009, 73856093) ^ Math.imul(Math.round(h.y * 20) + 90001, 19349663) ^ k;
const pick = (r, list) => list[Math.floor(r() * list.length)];
function weighted(r, odds) { let x = r(); for (let i = 0; i < odds.length; i++) { if (x < odds[i]) return i; x -= odds[i]; } return 0; }

// which of the eight trades a house's shop has (0..7: grocer, sweets, tea, Newar kitchen, potter, cloth, stationer, curd)
export const shopOf = (h) => h.trade ?? Math.floor(rng(seedOf(h, 77))() * SHOPS);
// along a street no two neighbours sell the same (houses in the order they stand, side by side)
export function setTrades(houses) { let a = -1, b = -1, side = 0; for (const h of houses) { if (h.side !== side) { side = h.side; a = b = -1; } let t = shopOf(h); while (t === a || t === b) t = (t + 3) % SHOPS; h.trade = t; b = a; a = t; } }

export function look(layer, room, seed, w, h, curtain = 0, cloth = 0, flags = 0) {
  return [layer + 16 * room, seed, -(Math.round(w * 100) + 1024 * (curtain + 8 * cloth)), -(Math.round(h * 100) + 512 * flags)];
}
export function readLook([x, y, z, w]) {       // (what the shader reads back: test/windows.mjs)
  const a = Math.round(x), b = Math.round(-z), c = Math.round(-w), cur = Math.floor(b / 1024);
  return { layer: a % 16, room: Math.floor(a / 16), seed: y, w: (b % 1024) / 100, h: (c % 512) / 100, curtain: cur % 8, cloth: Math.floor(cur / 8), flags: Math.floor(c / 512) };
}

// what is in each opening of house h: one record per opening, the same for the near and the far version
export function choose(h, v) {
  const r = rng(seedOf(h, 11)), old = v.roof !== 'flat', trade = shopOf(h);
  const paint = pick(r, PAINTS), paint2 = pick(r, PAINTS), cloths = [Math.floor(r() * 8), Math.floor(r() * 8)], maize = old && r() < ODDS.maize, steelHouse = !old || r() < ODDS.steel, steel = Math.floor(r() * 4);
  const bays = v.openings.filter((o) => o.k === 'shop').length; let anyOpen = false, bay = 0, last = -1;
  const top = Math.max(...v.openings.map((o) => o.p[1]));
  return v.openings.map((o) => {
    const c = { k: o.k, seed: Math.floor(r() * 1000) / 1000 + 0.0005, flags: r() < 0.5 ? FLAG.mirror : 0, curtain: 0, cloth: pick(r, cloths), paint, room: 8 + Math.floor(r() * 7), hang: null };
    if (c.room === last) c.room = 8 + (c.room - 8 + 1 + Math.floor(r() * 5)) % 7; last = c.room;       // (never the same room side by side)
    const R = r(), Q = r(), S = r();
    if (o.k === 'shop') {
      bay++; c.room = bay > 2 ? (trade + 5) % SHOPS : trade; c.flags = bay % 2 ? FLAG.mirror : 0;      // (a third bay is let to somebody else)
      c.open = R < ODDS.shopOpen || (bay === bays && !anyOpen && Q < 0.6); anyOpen ||= c.open; c.steel = steelHouse; c.shutter = steel; c.first = c.open && !maize; c.side = S < 0.5 ? 0 : 1;
    } else if (o.k === 'win') {
      if (R < ODDS.woodShutters) { c.style = Q < 0.24 ? 'shut' : 'shutters'; c.angle = [0.05 + S * 0.4, 0.05 + r() * 0.4]; if (r() < 0.6) c.flags |= FLAG.glass; else c.flags |= FLAG.grille; }
      else { c.style = 'glazed'; c.flags |= FLAG.glass; if (Q < ODDS.openLeaf) c.leaf = S < 0.5 ? 0 : 1, c.angle = [0.9 + r() * 0.7]; if (r() < ODDS.grille) c.flags |= FLAG.grille; c.bar = r() < 0.5; }
      c.curtain = weighted(r, ODDS.curtain.win);
    } else if (o.k === 'tiki' || o.k === 'three' || o.k === 'bay' || o.k === 'bayside') {
      c.flags |= FLAG.lattice; c.curtain = weighted(r, ODDS.curtain.lattice); if (c.room === 8 || c.room === 13) c.room = 14;
      if (maize && o.k === 'tiki' && o.p[1] > top - 0.6 && R < 0.75) c.hang = { what: Q < 0.68 ? 'maize' : 'chilli', at: S < 0.5 ? -1 : 1, size: 0.75 + r() * 0.3 };
    } else if (o.k === 'door' || o.k === 'sdoor' || o.k === 'bdoor') {
      c.flags |= FLAG.floor; c.style = old && o.k !== 'bdoor' ? (R < 0.6 ? 0 : 1 + Math.floor(Q * 2)) : [3, 1, 2, 1][Math.floor(R * 4)]; c.ajar = S < ODDS.doorAjar ? 1 + Math.floor(r() * 2) : 0; c.room = o.k === 'bdoor' ? c.room : 14; if (c.ajar && r() < 0.4) c.curtain = 1;
      c.toran = o.k !== 'bdoor' && r() < ODDS.toran;
    } else if (o.k === 'rail') { c.cloths = R < ODDS.shawl ? 1 + (Q < 0.35) : 0; c.u = S; c.which = Math.floor(r() * 2); }
    else if (o.k === 'sanctum') { c.room = 15; c.flags |= FLAG.floor; c.toran = true; }
    c.paint2 = paint2; return c;
  });
}

// ---------------------------------------------------------------- building it
export class Builder {
  constructor(L) { this.L = L; this.pos = []; this.nrm = []; this.uv = []; this.look = []; this.idx = []; this.o = null; this.tint = 0.5; }
  at(o) { this.o = o; this.n = [-o.t[1], o.t[0]]; return this; }                      // stand in front of an opening: u along it, v up, d out of the wall
  P(u, v, d) { const { p, t } = this.o, n = this.n; return [p[0] + t[0] * u + n[0] * d, p[1] + v, p[2] + t[1] * u + n[1] * d]; }
  quad(pts, uvs, look, normal = null) {        // pts: four corners [u, v, d], counter-clockwise as you face them
    const Q = pts.map((p) => this.P(...p)), b = this.pos.length / 3; let n = normal;
    if (!n) { const a = Q[1].map((x, i) => x - Q[0][i]), c = Q[3].map((x, i) => x - Q[0][i]); n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; }
    const l = Math.hypot(...n) || 1;
    for (let i = 0; i < 4; i++) { this.pos.push(...Q[i]); this.nrm.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(...uvs[i]); this.look.push(...look); }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  flat(u0, u1, v0, v1, d, look, uvs = null, normal = null) { this.quad([[u0, v0, d], [u1, v0, d], [u1, v1, d], [u0, v1, d]], uvs || [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], look, normal); }
  wood(name, paint = 0) { return [this.L.indexOf(name), this.tint, 0, paint ? -(1 + paint) : 0]; }
  // a box; map (s, v, e) -> [u, v, d] turns it (a shutter on its hinge); skip: which sides nobody sees
  box(s0, s1, v0, v1, e0, e1, look, { map = (s, v, e) => [s, v, e], back = false, ends = true, sides = true } = {}) {
    const q = (a, uv) => { a = a.map((p) => map(...p)); if (map.flip) { a.reverse(); uv = uv.slice().reverse(); } this.quad(a, uv, look); }, w = s1 - s0, h = v1 - v0, t = e1 - e0;
    q([[s0, v0, e1], [s1, v0, e1], [s1, v1, e1], [s0, v1, e1]], [[s0, v0], [s1, v0], [s1, v1], [s0, v1]]);
    if (back) q([[s1, v0, e0], [s0, v0, e0], [s0, v1, e0], [s1, v1, e0]], [[s1, v0], [s0, v0], [s0, v1], [s1, v1]]);
    if (sides) { q([[s0, v0, e0], [s0, v0, e1], [s0, v1, e1], [s0, v1, e0]], [[0, v0], [t, v0], [t, v1], [0, v1]]); q([[s1, v0, e1], [s1, v0, e0], [s1, v1, e0], [s1, v1, e1]], [[0, v0], [t, v0], [t, v1], [0, v1]]); }
    if (ends) { q([[s0, v1, e1], [s1, v1, e1], [s1, v1, e0], [s0, v1, e0]], [[s0, 0], [s1, 0], [s1, t], [s0, t]]); q([[s0, v0, e0], [s1, v0, e0], [s1, v0, e1], [s0, v0, e1]], [[s0, 0], [s1, 0], [s1, t], [s0, t]]); }
  }
  // a piece of the 'fronts' picture: cell name (+ how many cells along), part of it [a0, a1] x [b0, b1]
  card(name, u0, u1, v0, v1, d, { k = 0, a = [0, 1], b = [0, 1], tilt = 0, map = null } = {}) {
    const c = CELL[name], e = 0.12, x = (f) => (c[0] + k * c[2] + e + f * (c[2] - 2 * e)) / 64, y = (f) => 1 - (c[1] + c[3] - e - f * (c[3] - 2 * e)) / 64, lk = [this.L.indexOf('fronts'), this.tint, 0, 0];
    const pts = [[u0, v0, d], [u1, v0, d], [u1, v1, d - tilt], [u0, v1, d - tilt]];
    this.quad(map ? pts.map((p) => map(...p)) : pts, [[x(a[0]), y(b[0])], [x(a[1]), y(b[0])], [x(a[1]), y(b[1])], [x(a[0]), y(b[1])]], lk);
  }
  // a turned thing (sack, pot): [radius, height] points, standing at (u, d) on height v; cell: a 'fronts' cell, or null for a tiled layer
  turned(u, v, d, prof, seg, layer, cell = null, uvScale = 1) {
    const b = this.pos.length / 3, lk = [this.L.indexOf(layer), this.tint, 0, 0], H = prof[prof.length - 1][1] || 1, c = cell && CELL[cell];
    prof.forEach(([R, y], j) => {
      const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)], dr = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dr, dy) || 1;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), P = this.P(u + R * ca, v + y, d + R * sa), O = this.P(ca * dy / l, -dr / l, sa * dy / l), Z = this.P(0, 0, 0);
        this.pos.push(...P); this.nrm.push(O[0] - Z[0], O[1] - Z[1], O[2] - Z[2]);
        const f = Math.abs(((i / seg) * 2) % 2 - 1); this.uv.push(...(c ? [(c[0] + 0.2 + f * (c[2] - 0.4)) / 64, 1 - (c[1] + c[3] - 0.2 - Math.min(1, y / H) * (c[3] - 0.4)) / 64] : [a * R * uvScale, y * uvScale])); this.look.push(...lk);
      }
    });
    const W = seg + 1; for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < seg; i++) { const p = b + j * W + i; this.idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
  }
  disc(u, v, d, R, seg, cell, dome = 0.05) {       // rice, lentils: a low heap in a sack's mouth
    const c = CELL[cell], b = this.pos.length / 3, lk = [this.L.indexOf('fronts'), this.tint, 0, 0], m = (x, y) => [(c[0] + c[2] * (0.5 + 0.46 * x)) / 64, 1 - (c[1] + c[3] * (0.5 + 0.46 * y)) / 64], up = [0, 1, 0];
    this.pos.push(...this.P(u, v + dome, d)); this.nrm.push(...up); this.uv.push(...m(0, 0)); this.look.push(...lk);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * 2 * Math.PI, O = this.P(0.35 * Math.cos(a), 1, 0.35 * Math.sin(a)), Z = this.P(0, 0, 0), l = Math.hypot(0.35, 1); this.pos.push(...this.P(u + R * Math.cos(a), v, d + R * Math.sin(a))); this.nrm.push((O[0] - Z[0]) / l, (O[1] - Z[1]) / l, (O[2] - Z[2]) / l); this.uv.push(...m(Math.cos(a), Math.sin(a))); this.look.push(...lk); }
    for (let i = 0; i < seg; i++) this.idx.push(b, b + 2 + i, b + 1 + i);
  }
}

const DEEP = 0.085;        // m the glass stands back from the wall's face
export const hinge = (u0, dir, angle, d0) => { const c = Math.cos(angle) * dir, s = Math.sin(angle), f = (x, v, e) => [u0 + x * c - e * s * dir, v, d0 + x * s + e * Math.abs(c)]; f.flip = dir < 0; return f; };

// a house's openings as arrays in the kit's own axes (like the kit's parts): near in full, far one flat pane each
export function dress(h, v, L, far = false) {
  const B = new Builder(L), list = choose(h, v), r = rng(seedOf(h, 23)), layer = L.indexOf('rooms'); B.tint = h.tint ?? 0.5;
  v.openings.forEach((o, i) => {
    const c = list[i], w = o.w, H = o.h, pane = (extra = 0, cur = c.curtain) => look(layer, c.room, c.seed, w, H, cur, c.cloth, c.flags | extra); B.at(o);
    const room = (d, fl = 0) => B.flat(0, w, 0, H, d, pane(fl));
    if (far) {
      if (o.k === 'rail') return;
      if (o.k === 'shop') { if (c.open) room(0.012); else if (c.steel) B.card('shutter', 0, w, 0, H, 0.012, { k: c.shutter }); else B.flat(0, w, 0, H, 0.012, B.wood('planks', c.paint)); return; }
      if (o.k === 'win' && c.style === 'shut') return B.flat(0, w, 0, H, 0.012, B.wood('planks', c.paint));
      if (/door$/.test(o.k) && !c.ajar) return B.card('door', 0, w, 0, H, 0.012, { k: c.style });
      return room(o.k === 'bay' || o.k === 'bayside' ? 0 : 0.01);
    }
    if (o.k === 'win') {
      const fr = B.wood('wood', c.paint), f = 0.045, n = Math.max(2, Math.round(w / 0.55)), lw = (w - 2 * f) / n, glass = c.flags & FLAG.glass, d0 = -0.115, d1 = -0.055;
      if (c.style === 'shut') {      // shutters closed: two leaves of boards, a rail across each
        for (const s of [0, 1]) { const a = s * w / 2 + 0.004, b = (s + 1) * w / 2 - 0.004; B.box(a, b, 0.004, H - 0.004, -0.07, -0.03, B.wood('planks', c.paint), { ends: false }); for (const y of [0.16, H - 0.24]) B.box(a + 0.03, b - 0.03, y, y + 0.08, -0.03, -0.012, fr); }
        return;
      }
      const bar = c.bar && H > 0.9 ? H * 0.72 : 0;
      B.box(0, w, 0, f, d0, d1 + 0.012, fr, { sides: false }); B.box(0, w, H - f, H, d0, d1 + 0.012, fr, { sides: false }); B.box(0, f, f, H - f, d0, d1 + 0.012, fr, { ends: false }); B.box(w - f, w, f, H - f, d0, d1 + 0.012, fr, { ends: false });
      for (let k = 0; k < n; k++) {
        const a = f + k * lw, b = a + lw, open = c.leaf != null && k === (c.leaf ? n - 1 : 0);
        if (k) B.box(a - 0.03, a + 0.03, f, H - f, d0, d1 + (k % 2 ? 0.008 : 0.004), fr, { ends: false });
        // each pane sits a little out of true, so the street breaks up in the glass from pane to pane
        for (const [y0, y1] of bar ? [[f, bar], [bar, H - f]] : [[f, H - f]]) { const e = glass && !open ? 0.014 : 0, t = B.o.t, m = B.n, a1 = (r() - 0.5) * e, a2 = (r() - 0.5) * e; const lk = pane(); if (open) lk[3] += 512 * FLAG.glass; B.flat(a, b, y0, y1, -DEEP, lk, null, [m[0] + t[0] * a1, a2, m[1] + t[1] * a1]); }
        if (open) {      // a leaf standing open, hinged at the side
          const M = hinge(c.leaf ? w - f : f, c.leaf ? -1 : 1, c.angle[0], d1), O = { map: M, back: true }, y0 = f, y1 = H - f; B.box(0, 0.045, y0, y1, 0, 0.035, fr, O); B.box(lw - 0.045, lw, y0, y1, 0, 0.035, fr, O);
          for (const y of [y0, (y0 + y1) / 2 - 0.02, y1 - 0.045]) B.box(0.045, lw - 0.045, y, y + 0.045, 0, 0.035, fr, O);
        }
      }
      if (bar) B.box(f, w - f, bar - 0.025, bar + 0.025, d0, d1, fr, { sides: false });
      if (c.style === 'shutters') for (const s of [0, 1]) {      // board shutters standing open, never so flat that they reach the next window's
        const sw = w / 2, M = hinge(s ? w : 0, s ? 1 : -1, Math.acos(Math.min(1, 0.27 / sw)) + c.angle[s], 0.012), O = { map: M, back: true }, pl = B.wood('planks', c.paint);
        B.box(0.01, sw, 0.0, H, 0.012, 0.045, pl, O); for (const y of [0.14, H - 0.22]) B.box(0.03, sw - 0.02, y, y + 0.08, -0.008, 0.012, fr, O);
      }
    } else if (o.k === 'tiki' || o.k === 'three' || o.k === 'bay' || o.k === 'bayside') {
      room(o.k === 'bay' || o.k === 'bayside' ? 0 : 0.005);
      if (c.hang) { const s = c.hang.size, m = c.hang.what === 'maize', cw = (m ? 0.42 : 0.24) * s, u = c.hang.at < 0 ? -0.18 - cw / 2 : w + 0.18 + cw / 2, y1 = H + 0.02; B.card(c.hang.what, u - cw / 2, u + cw / 2, y1 - (m ? 0.84 : 0.96) * s, y1, 0.1); }
    } else if (/door$/.test(o.k)) {
      const d = -0.055, half = w / 2;
      if (!c.ajar) B.card('door', 0, w, 0, H, d, { k: c.style });
      else {             // one leaf stands open into the house
        const s = c.ajar - 1; room(-0.095); B.card('door', s ? half : 0, s ? w : half, 0, H, d, { k: c.style, a: s ? [0.5, 1] : [0, 0.5] });
        const ed = s ? half : half - 0.03; B.box(ed, ed + 0.03, 0, H, d - 0.04, d + 0.012, B.wood('wood', c.style === 0 ? 1 : c.style + 1), { ends: false });
      }
      if (c.toran) B.card('toran', -0.12, w + 0.12, H - 0.3, H + 0.04, 0.17);
    } else if (o.k === 'sanctum') { room(0.01); B.card('toran', -0.05, w + 0.05, H - 0.24, H + 0.02, 0.13); }
    else if (o.k === 'rail') {
      for (let k = 0; k < c.cloths; k++) { const cw = 0.62, u = Math.max(0, w - cw) * ((c.u + k * 0.47) % 1), y1 = H; B.card(`shawl${(c.which + k) % 2}`, u, u + cw, y1 - 0.62 - 0.16 * k, y1 + 0.005, 0.03, { b: [0.0, 1] }); B.card(`shawl${(c.which + k) % 2}`, u, u + cw, y1 - 0.004, y1 + 0.005, 0.03, { b: [0.95, 1], tilt: 0.14 }); }
    } else if (o.k === 'shop') shop(B, o, c, r, room, pane);
  });
  return B;
}

function shop(B, o, c, r, room, pane) {
  const w = o.w, H = o.h, fr = B.wood('wood', c.steel ? 0 : c.paint);
  if (!c.open) {
    if (c.steel) { B.card('shutter', 0, w, 0, H, -0.07, { k: c.shutter }); B.box(0, 0.04, 0, H, -0.1, -0.03, fr, { ends: false }); B.box(w - 0.04, w, 0, H, -0.1, -0.03, fr, { ends: false }); }
    else {               // folding boards, each its own, under a row of turned bars that let air in
      const n = Math.max(4, Math.round(w / 0.27)), bw = w / n, top = H - 0.34; let paint = c.paint;
      for (let k = 0; k < n; k++) { const j = (r() - 0.5) * 0.016; B.tint = r(); B.box(k * bw + 0.004, (k + 1) * bw - 0.004, 0, top, -0.09, -0.05 + j, B.wood('planks', paint), { ends: false }); }
      B.box(0, w, top, top + 0.07, -0.1, -0.02, fr, { sides: false }); B.box(0.02, w - 0.02, 0.92, 1.0, -0.05, -0.028, fr);
      const lk = pane(); B.flat(0, w, top + 0.07, H, -0.12, lk);
      const m = Math.round(w / 0.115); for (let k = 0; k < m; k++) { const u = (k + 0.5) * w / m; B.box(u - 0.016, u + 0.016, top + 0.07, H, -0.085, -0.05, fr, { ends: false }); }
    }
    return;
  }
  room(-0.155);
  const t = c.room, left = c.side === 0;
  if (c.steel) { B.card('shutter', 0, w, H - 0.2, H, -0.04, { k: c.shutter, b: [0.55, 0.65] }); B.box(0, w, H - 0.205, H - 0.18, -0.1, -0.035, B.wood('wood', 0), { sides: false }); }          // rolled up under the lintel
  else for (let k = 0; k < 5; k++) { B.tint = r(); const u = left ? 0.02 + k * 0.045 : w - 0.06 - k * 0.045; B.box(u, u + 0.038, 0, H - 0.34 - 0.02 * k, -0.14, 0.03 + 0.02 * (k % 2), B.wood('planks', c.paint), {}); }   // the boards stacked at the side
  // what stands on the step and hangs from the lintel (the step is behind the line the car can reach)
  const sack = (u, d, f) => { const R = 0.17 + r() * 0.03, hh = 0.36 + r() * 0.12; B.turned(u, 0, d, [[R * 0.8, 0], [R * 1.06, hh * 0.3], [R * 1.0, hh * 0.75], [R * 0.92, hh * 0.94], [R * 1.08, hh], [R * 1.0, hh * 0.97]], 12, 'fronts', 'burlap'); B.disc(u, hh * 0.93, d, R * 0.98, 12, f, 0.045); };
  const crate = (u, d, cw = 0.46) => { const y = 0.3; B.box(u, u + cw, 0, y, d, d + 0.3, B.wood('planks', 0)); B.quad([[u + 0.02, y + 0.012, d + 0.285], [u + cw - 0.02, y + 0.012, d + 0.285], [u + cw - 0.02, y + 0.07, d + 0.02], [u + 0.02, y + 0.07, d + 0.02]], (() => { const k = CELL.fruit, X = (f) => (k[0] + 0.15 + f * (k[2] - 0.3)) / 64, Y = (f) => 1 - (k[1] + k[3] - 0.15 - f * (k[3] - 0.3)) / 64; return [[X(0), Y(0)], [X(1), Y(0)], [X(1), Y(0.66)], [X(0), Y(0.66)]]; })(), [B.L.indexOf('fronts'), B.tint, 0, 0]); };
  const pot = (u, d, R, y = 0) => { const q = R * 1.7; B.turned(u, y, d, [[R * 0.5, 0], [R * 0.86, q * 0.13], [R, q * 0.42], [R * 0.8, q * 0.72], [R * 0.42, q * 0.87], [R * 0.38, q * 0.93], [R * 0.52, q], [R * 0.4, q * 0.97]], 12, 'roof_red2', null, 0.5); };
  const strip = (u, k = 0) => B.card('sachets', u, u + 0.33, H - 0.92, H - 0.03, 0.02 + 0.03 * k), shawl = (u, k) => B.card(`shawl${k}`, u, u + 0.5, H - 1.15, H - 0.02, 0.05 + 0.02 * k);
  const bench = () => { const u = left ? w - 1.15 : 0.1; B.box(u, u + 1.05, 0.36, 0.41, 0.06, 0.32, B.wood('planks', 0), { back: true }); for (const x of [u + 0.06, u + 0.94]) B.box(x, x + 0.05, 0, 0.36, 0.09, 0.29, B.wood('wood', 0), { ends: false }); };
  const from = left ? 0.42 : 0.14;
  if (t === 0) { const n = Math.min(4, Math.floor((w - 0.6) / 0.42)); for (let k = 0; k < n; k++) if (r() < 0.85) sack(from + 0.1 + k * 0.42, 0.16 + r() * 0.05, ['rice', 'dal', 'bean', 'peas'][(k + Math.floor(c.seed * 9)) % 4]); strip(left ? w - 0.36 : 0.03, 1); if (w > 1.5) strip(left ? w - 0.72 : 0.39, 0); }
  else if (t === 1) { B.card('toran', 0, w, H - 0.3, H + 0.02, 0.02); }
  else if (t === 2) { bench(); strip(left ? w - 0.36 : 0.03, 1); }
  else if (t === 3) { bench(); B.card('maize', left ? w - 0.34 : 0.0, left ? w : 0.34, H - 0.74, H, 0.05); B.card('toran', 0, w, H - 0.28, H + 0.02, 0.02); }
  else if (t === 4) { const n = 3 + Math.floor(r() * 4); for (let k = 0; k < n; k++) { const R = 0.11 + r() * 0.08, u = from + 0.05 + (k % 5) * (w - 0.5) / 5; pot(u, 0.12 + r() * 0.12, R); if (r() < 0.35) pot(u, 0.16, R * 0.7, R * 1.55); } }
  else if (t === 5) { shawl(left ? w - 0.52 : 0.02, 0); if (w > 1.3) shawl(left ? w - 1.0 : 0.5, 1); }
  else if (t === 6) { strip(left ? w - 0.36 : 0.03, 0); }
  else if (t === 7) { B.card('toran', 0, w, H - 0.3, H + 0.02, 0.02); for (const [u, n] of [[left ? w - 0.2 : 0.2, 6], [left ? w - 0.46 : 0.46, 4]]) for (let k = 0; k < n; k++) B.turned(u, k * 0.062, 0.17, [[0.065, 0], [0.118, 0.085], [0.108, 0.085], [0.09, 0.05]], 12, 'roof_red2', null, 0.5); }   // curd bowls, stacked
  if ((t === 0 || t === 2) && w > 1.7 && r() < 0.6) crate(left ? w - 0.62 : 0.14, 0.05);
}
