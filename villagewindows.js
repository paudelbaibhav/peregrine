// The windows and doors of the houses outside the city (Dec 22, 2026): the village past the gates, the farms, the hillside houses, the tea shop
// and the water mill. fillmesh.js says where each house has an opening; here each house decides, from its own spot on the map, what is in it.
// It is the city's work (windows.js: panes that look into a room, painted wood, doors, maize) in the houses' own material, so it adds no
// picture and no shader. What differs is the house: small wooden windows with a sill and a lintel that reach past the frame, plain board
// shutters, wooden bars where a town house has an iron grille, seldom any glass, and the dark rooms of a farm behind them.
// Plain numbers, no three.js. test/windows.mjs checks them.
import { Builder, hinge, look, rng, FLAG } from './windows.js';

// how often each thing is seen [estimates from photos of mid-hill farms and the villages round Bhaktapur, on a mild afternoon]
import { rcHalf } from './netmesh.js';
export const VILLAGE = { frame: 0.075, near: 120,          // m the frames stand out of the wall; m to where the full versions are drawn
  // shut: both board leaves closed; half: one of them open; open: both open, wooden bars and the room behind; glazed: small panes
  farm: { shut: 0.32, half: 0.24, open: 0.44, glazed: 0 }, house: { shut: 0.26, half: 0.2, open: 0.3, glazed: 0.24 },
  bars: 0.55, curtain: 0.3, maize: 0.5, chilli: 0.3, doorAjar: 0.4, toran: 0.3 };
// paint (housemat.js PAINT; 0: bare wood): most village woodwork is oiled dark or left bare, some of it blue, green or turquoise
const PAINTS = { farm: [0, 0, 6, 7, 7, 6, 2, 1], house: [0, 7, 7, 6, 6, 2, 2, 1, 5, 3] };
const ROOMS_AT = { farm: [12, 10, 14, 14], house: [14, 10, 12, 8, 14, 11] };      // store, kitchen, old upper room, bedroom, shrine
const HOUSES = { cottage: 'house', farmhouse: 'farm', teashop: 'house', mill: 'farm', tharu: 'farm', mudhouse: 'farm' };
const WALL = (p) => p.kind === 'rchouse' ? rcHalf(p) : p.kind === 'farmhouse' ? 4.5 : p.kind === 'tharu' ? 5.2 : p.kind === 'mudhouse' ? 3.7 : p.kind === 'machan' ? 2.05 : p.kind === 'cottage' && p.variant % 4 !== 3 ? 4 : 3.4;         // m from the middle of the front to its corners (fillmesh.js)
const seedOf = (p, k) => Math.imul(Math.round(p.x * 20) + 40009, 73856093) ^ Math.imul(Math.round(p.y * 20) + 90001, 19349663) ^ k;

// what is in each opening of piece p (a fill.js piece); `list`: its openings in its own axes, as Builder.at() takes them
export function chooseVillage(p, list) {
  const r = rng(seedOf(p, 31)), kind = HOUSES[p.kind] || 'house', odds = VILLAGE[kind], paint = PAINTS[kind][Math.floor(r() * PAINTS[kind].length)], rooms = ROOMS_AT[kind];
  const doorPaint = r() < 0.7 ? paint : PAINTS[kind][Math.floor(r() * PAINTS[kind].length)], frame = paint > 0 && paint < 6 && r() < 0.6 ? (r() < 0.5 ? 0 : 7) : paint, cloth = Math.floor(r() * 8), maize = r() < VILLAGE.maize, top = Math.max(...list.map((o) => o.p[1]));
  let last = -1, open = 0, ground = 0;
  return list.map((o) => {
    const c = { k: o.k, seed: Math.floor(r() * 1000) / 1000 + 0.0005, paint, frame, cloth, curtain: 0, flags: r() < 0.5 ? FLAG.mirror : 0, room: rooms[Math.floor(r() * rooms.length)], hang: null, swing: [0.12 + r() * 0.5, 0.12 + r() * 0.5], side: r() < 0.5 ? 0 : 1 };
    if (c.room === last) c.room = rooms[(rooms.indexOf(c.room) + 1) % rooms.length]; last = c.room;
    const R = r(), Q = r(), S = r();
    if (o.k === 'win') {
      c.style = R < odds.shut ? 'shut' : R < odds.shut + odds.half ? 'half' : R < odds.shut + odds.half + odds.open ? 'open' : 'glazed';
      if (o.front && o.p[1] < 1.4) { ground++; if (ground === 2 && !open && c.style === 'shut') c.style = Q < 0.5 ? 'open' : 'half'; }            // (somebody lives here: of the two windows by the door, never both closed)
      if (c.style !== 'shut') open++;
      c.bars = c.style !== 'glazed' && Q < VILLAGE.bars; if (c.style === 'glazed') c.flags |= FLAG.glass;
      if (S < VILLAGE.curtain && kind === 'house') c.curtain = [1, 5, 5, 6, 2, 3][Math.floor(r() * 6)];
      const x = o.p[0] + o.w / 2, room = WALL(p) - Math.abs(x) - o.w / 2 - 0.52;         // between an open shutter and the corner of the house, never past it
      if (maize && o.front && o.p[1] > top - 0.6 && Math.abs(x) > 1 && r() < 0.7) { const what = r() < VILLAGE.chilli ? 'chilli' : 'maize'; c.hang = { what, at: Math.sign(x), size: Math.min(0.8 + r() * 0.25, room / (what === 'maize' ? 0.42 : 0.24)) }; }
    } else if (o.k === 'door') { c.paint = doorPaint; c.flags |= FLAG.floor; c.ajar = p.kind === 'mill' || Q < VILLAGE.doorAjar; c.room = p.kind === 'mill' ? 12 : c.room === 8 ? 14 : c.room; c.toran = p.kind === 'cottage' && S < VILLAGE.toran; if (c.room === 11) c.room = 14; }
    else if (o.k === 'tea') { c.room = 2; c.flags = c.side ? FLAG.mirror : 0; }
    return c;
  });
}

// a piece's openings as arrays in its own axes: near in full, far one flat pane each
export function dressVillage(p, list, L, far = false) {
  const B = new Builder(L), chosen = chooseVillage(p, list), r = rng(seedOf(p, 47)), rooms = L.indexOf('rooms'), fronts = L.indexOf('fronts'), F = VILLAGE.frame;
  list.forEach((o, i) => {
    const c = chosen[i], w = o.w, H = o.h, start = B.pos.length / 3; B.at(o); B.tint = r();
    const fr = B.wood('wood', c.frame), ledge = B.wood('wood', c.paint), bare = B.wood('wood', 0), boards = () => { B.tint = r(); return B.wood('planks', c.paint); }, f = o.k === 'tea' ? 0.09 : o.k === 'door' ? 0.1 : 0.085;
    // the hole inside the frame: from (f, y0) to (w - f, H - f); the room is seen through it
    const y0 = o.k === 'win' ? f : 0, a0 = f, a1 = w - f, b1 = H - f, iw = a1 - a0, ih = b1 - y0;
    const pane = (d, n = null, u0 = a0, u1 = a1, fl = 0) => B.flat(u0, u1, y0, b1, d, look(rooms, c.room, c.seed, iw, ih, c.curtain, c.cloth, c.flags | fl), [[u0 - a0, 0], [u1 - a0, 0], [u1 - a0, ih], [u0 - a0, ih]], n);
    const hang = (full) => { const s = c.hang.size, m = c.hang.what === 'maize', cw = (m ? 0.42 : 0.24) * s, u = c.hang.at < 0 ? -0.49 - cw / 2 : w + 0.49 + cw / 2, v1 = H + 0.12; B.card(c.hang.what, u - cw / 2, u + cw / 2, v1 - (m ? 0.84 : 0.96) * s, v1, 0.05); if (full) B.box(u - cw * 0.55, u + cw * 0.55, v1 - 0.03, v1 + 0.005, 0.01, 0.07, bare); };
    if (far) {
      B.flat(0, w, 0, H, 0.03, fr);                                                                       // the frame, then what fills it
      if (o.k === 'win' && c.style === 'shut') B.flat(a0, a1, y0, b1, 0.045, boards());
      else if (o.k === 'win' && c.style === 'half') { pane(0.045); B.flat(c.side ? a0 + iw / 2 : a0, c.side ? a1 : a0 + iw / 2, y0, b1, 0.06, boards()); }
      else if (o.k === 'door' && !c.ajar) B.flat(a0, a1, y0, b1, 0.045, boards());
      else pane(0.045);
      if (o.k === 'win' && (c.style === 'open' || c.style === 'half')) for (const s of c.style === 'half' ? [1 - c.side] : [0, 1]) { const len = iw / 2 * Math.cos(c.swing[s]); B.flat(s ? a1 + 0.02 : a0 - 0.02 - len, s ? a1 + 0.02 + len : a0 - 0.02, y0, b1, 0.1, boards()); }   // its open shutters, so that nothing changes when the full window takes over
      if (c.hang) hang(false);
      return;
    }
    // the frame: two posts, and a sill and a lintel that reach out past them into the wall, as a village carpenter builds them
    const ear = o.k === 'win' ? 0.1 : 0.12;
    B.box(0, f, y0 ? f : 0, H - f, 0, F, fr, { ends: false }); B.box(w - f, w, y0 ? f : 0, H - f, 0, F, fr, { ends: false });
    B.box(-ear, w + ear, H - f, H + 0.02, 0, F + 0.018, fr);
    if (o.k === 'win') B.box(-ear, w + ear, -0.03, f, 0, F + 0.035, fr);
    // a leaf of upright boards with two ledges across its back; M puts it on its hinge (null: closed)
    const leaf = (s0, s1, d, M = null) => {
      const n = Math.max(2, Math.round((s1 - s0) / 0.17)), bw = (s1 - s0) / n, O = { map: M || undefined, back: !!M, ends: true }, lo = y0 + 0.006, hi = b1 - 0.006;
      for (let k = 0; k < n; k++) { const j = (r() - 0.5) * 0.006; B.box(s0 + k * bw + 0.002, s0 + (k + 1) * bw - 0.002, lo + r() * 0.008, hi - r() * 0.008, d, d + 0.024 + j, boards(), O); }
      for (const y of [lo + 0.16 * ih, hi - 0.16 * ih - 0.06]) B.box(s0 + 0.02, s1 - 0.02, y, y + 0.06, M ? d - 0.018 : d + 0.028, M ? d : d + 0.044, ledge, O);
    };
    // hinged at the frame's outer face, standing open against the wall (side 0: the left one)
    const swung = (side, len, open) => leaf(0.004, len, 0, hinge(side ? a1 + 0.02 : a0 - 0.02, side ? 1 : -1, open, F + 0.024));
    if (o.k === 'win') {
      const half = iw / 2;
      if (c.style === 'shut') { B.flat(a0, a1, y0, b1, 0.008, [L.indexOf('black'), 0.5, 0, 0]); leaf(a0 + 0.004, a0 + half - 0.003, 0.02); leaf(a0 + half + 0.003, a1 - 0.004, 0.02); }
      else if (c.style === 'glazed') {       // two leaves of small panes: each a little out of true, so the light breaks up in them
        const g = 0.04, my = y0 + ih * 0.5;
        for (const s of [0, 1]) {
          const u0 = a0 + s * half, u1 = u0 + half, m = B.n, t = o.t, t1 = (r() - 0.5) * 0.02, t2 = (r() - 0.5) * 0.02; pane(0.018, [m[0] + t[0] * t1, t2, m[1] + t[1] * t1], u0, u1);
          B.box(u0, u0 + g, y0, b1, 0.012, 0.05 + s * 0.004, fr, { ends: false }); B.box(u1 - g, u1, y0, b1, 0.012, 0.05 + s * 0.004, fr, { ends: false });
          for (const y of [y0, my - 0.014, b1 - g]) B.box(u0 + g, u1 - g, y, y + (y === my - 0.014 ? 0.028 : g), 0.012, 0.045, fr, { sides: false });
        }
      } else {
        pane(0.008);
        const from = c.style === 'half' && !c.side ? a0 + half : a0, to = c.style === 'half' && c.side ? a0 + half : a1;
        if (c.bars) { const n = Math.max(2, Math.round((to - from) / 0.12)); for (let k = 1; k < n; k++) { const u = from + (to - from) * k / n; B.box(u - 0.012, u + 0.012, y0, b1, 0.03, 0.054, fr, { ends: false }); } B.box(from, to, y0 + ih * 0.5 - 0.016, y0 + ih * 0.5 + 0.016, 0.026, 0.05, fr, { sides: false }); }
        if (c.style === 'half') leaf(c.side ? a0 + half + 0.003 : a0 + 0.004, c.side ? a1 - 0.004 : a0 + half - 0.003, 0.02);
        for (const s of c.style === 'half' ? [1 - c.side] : [0, 1]) swung(s, half, c.swing[s]);
      }
      if (c.hang) hang(true);
    } else if (o.k === 'door') {
      const half = iw / 2; B.box(a0, a1, 0, 0.09, 0, F + 0.02, fr, { sides: false });                      // the doorstep, which keeps the hens out
      if (!c.ajar) { B.flat(a0, a1, 0, b1, 0.008, [L.indexOf('black'), 0.5, 0, 0]); leaf(a0 + 0.004, a0 + half - 0.003, 0.02); leaf(a0 + half + 0.003, a1 - 0.004, 0.02); B.box(a0 + half - 0.06, a0 + half + 0.06, 0.98, 1.02, 0.045, 0.075, fr); }
      else {                                                                                             // a leaf stands open into the house (the mill's door has only one)
        const one = w < 0.9, ed = c.side ? a1 - 0.03 : a0; pane(0.008); B.box(ed, ed + 0.03, 0.09, b1, 0.01, F - 0.012, boards(), { ends: false });
        if (!one) leaf(c.side ? a0 + 0.004 : a0 + half + 0.003, c.side ? a0 + half - 0.003 : a1 - 0.004, 0.02);
      }
      if (c.toran) B.card('toran', -0.06, w + 0.06, H - 0.27, H + 0.03, F + 0.03);
    } else if (o.k === 'tea') {
      pane(0.008);
      for (let k = 0; k < 4; k++) { const u = c.side ? a0 + 0.015 + k * 0.05 : a1 - 0.055 - k * 0.05; B.box(u, u + 0.04, 0.96, b1 - 0.03 * k, 0.02, 0.2 + 0.02 * (k % 2), boards()); }    // the boards that close it at night, stacked at the side
      for (const k of [0, 1, 2]) { const u = (c.side ? w - 0.5 : 0.16) + (c.side ? -1 : 1) * k * 0.36; B.card('sachets', u, u + 0.33, H - 0.62 - 0.1 * (k % 2), H - 0.09, 0.05 + 0.025 * k, { b: [0.3, 1] }); }
      const pot = (u, d, R, layer, cell = null) => { const q = R * 1.5; B.turned(u, 0.95, d, [[R * 0.8, 0], [R, q * 0.2], [R * 0.95, q * 0.6], [R * 0.5, q * 0.82], [R * 0.3, q * 0.9], [R * 0.32, q]], 12, layer, cell, 0.5); };
      pot(w * 0.3, 0.3, 0.11, 'black'); pot(w * 0.42, 0.26, 0.085, 'roof_red2');                         // the kettle and the milk pot on the counter
      for (let k = 0; k < 7; k++) B.turned(w * 0.56 + 0.1 * k, 0.95, 0.24 + 0.05 * (k % 2), [[0.028, 0], [0.034, 0.075]], 8, 'plaster');       // cups
    }
    // wood is weathered by its height above the ground, not above its own sill
    for (let q = start; q < B.pos.length / 3; q++) { const l = B.look[q * 4]; if (B.look[q * 4 + 2] === 0 && l !== fronts) B.uv[q * 2 + 1] += o.p[1]; }
  });
  return B;
}
