// The names on the big map (ui/bigmap.js), as a good street map writes them (Dec 26: "the name on maps are too big ... the name should be visible when we zoom on map like real google map").
//   the whole map      the highway, the river, the few places everyone looks for
//   closer             more places, then the main roads, then the lanes and tracks
//   closest            the streets of the new city, last the alleys of the old one
// A name is small, never lies on another name, a pin, the car or a road that isn't its own, and is left out where there is no room for it. A road's name runs along the road, beside it, and
// comes again further on along a long one. What a name is worth is its road's kind (net.js ROAD_KIND), or the number a world gives a place of its own (worlds/<name>/world.js `names`).
// Plain maths first (test/bigmap.mjs), then the pen.
export const NAMES = {
  from: { highway: 0, main: 1.55, lane: 2.1, track: 2.1, dirt: 2.1, sand: 2.1, street: 3.1, alley: 5.2 },      // how many times closer than the whole map a road's name comes in; 0: always there
  short: 900, later: 1.35,      // m: a road shorter than this waits a little longer (times); not for streets and alleys, which are all short
  place: [0, 0, 1.55, 2.1],     // a place's, by its number: 1 always, 2, 3
  px: { place: 12.5, water: 13, highway: 12, road: 11 }, gap: 3.5, road: 16, again: 900,      // px a letter is high; px between a road's edge and its name; px of going round that a place's name takes on rather than lie on a road; px along a road before its name comes again
  most: 3, bend: 4, fade: 0.16,      // times a road is named in one view; px a road may bend away under its name; s a name takes to come or go
};
const turnOf = (a) => (a > Math.PI / 2 ? a - Math.PI : a <= -Math.PI / 2 ? a + Math.PI : a);
// do two boxes meet? A box: { x, y (its middle), w, h, a (its turn) }
export function meet(p, q) {
  const dx = q.x - p.x, dy = q.y - p.y, R = (p.w + p.h + q.w + q.h) / 2; if (Math.abs(dx) > R || Math.abs(dy) > R) return false;
  for (const a of [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2]) { const c = Math.cos(a), s = Math.sin(a), half = (b) => Math.abs(Math.cos(b.a) * c + Math.sin(b.a) * s) * b.w / 2 + Math.abs(-Math.sin(b.a) * c + Math.cos(b.a) * s) * b.h / 2; if (Math.abs(dx * c + dy * s) >= half(p) + half(q)) return false; }
  return true;
}
// the roads as they lie on the screen, in a grid, so that asking what a name would cover is quick
export function roadGrid(cell = 24) {
  const G = new Map(), key = (i, j) => i * 4096 + j;
  return { add(x, y, r) { const k = key(Math.floor(x / cell), Math.floor(y / cell)); let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(x, y, r); },
    // is a point of a road (r: half as wide as it is drawn) under the box?
    under(b, slack = 1) { const c = Math.cos(b.a), s = Math.sin(b.a), e = 14, X = Math.abs(c) * b.w / 2 + Math.abs(s) * b.h / 2 + e, Y = Math.abs(s) * b.w / 2 + Math.abs(c) * b.h / 2 + e;
      for (let i = Math.floor((b.x - X) / cell); i <= Math.floor((b.x + X) / cell); i++) for (let j = Math.floor((b.y - Y) / cell); j <= Math.floor((b.y + Y) / cell); j++) { const L = G.get(key(i, j)); if (!L) continue;
        for (let k = 0; k < L.length; k += 3) { const dx = L[k] - b.x, dy = L[k + 1] - b.y, u = Math.max(0, Math.abs(dx * c + dy * s) - b.w / 2), v = Math.max(0, Math.abs(-dx * s + dy * c) - b.h / 2), r = L[k + 2] - slack; if (u * u + v * v < r * r) return true; } }
      return false; } };
}
// places: [{ text, x, y, rank, water? }] in metres; roads: [{ text, kind, length, points: [{ x, y }], wide (m) }]
// -> the names of a world in the order they get their room, each with the zoom it comes in at
export function namesOf(places, roads) {
  const K = NAMES, list = places.map((p) => ({ text: p.text, x: p.x, y: p.y, from: K.place[p.rank || 3], order: (p.rank || 3) * 10 - (p.water ? 1 : 0), px: p.water ? K.px.water : K.px.place, water: !!p.water }));
  for (const r of roads) { const short = r.length < K.short && !/street|alley/.test(r.kind), base = K.from[r.kind] ?? 2.1; list.push({ text: r.text, P: r.points, wide: r.wide, big: r.kind === 'highway', from: base * (short ? K.later : 1), order: r.kind === 'highway' ? 12 : 30 + 10 * base - Math.min(9, r.length / 1000), px: r.kind === 'highway' ? K.px.highway : K.px.road }); }
  return list.sort((a, b) => a.order - b.order);
}
// Where each name goes in this view -> [{ name, x, y, a (its turn), w }]
//   zoom: how many times closer than the whole map; at(x, y): metres to the screen; k: px a metre; room: { x0, y0, x1, y1 } where a name may stand; taken: boxes that are in use already; roads: roadGrid;
//   wideOf(name): how wide its road is drawn, px; measure(name): px its words are long; last: Map from a name to where it stood in the picture before, tried first, so that names don't jump about while the map moves
export function layNames(list, { zoom, at, room, taken = [], roads, wideOf, measure, last = new Map() }) {
  const K = NAMES, boxes = taken.slice(), out = [];
  const inside = (b) => { const X = Math.abs(Math.cos(b.a)) * b.w / 2 + Math.abs(Math.sin(b.a)) * b.h / 2, Y = Math.abs(Math.sin(b.a)) * b.w / 2 + Math.abs(Math.cos(b.a)) * b.h / 2; return b.x - X > room.x0 && b.x + X < room.x1 && b.y - Y > room.y0 && b.y + Y < room.y1; };
  const free = (b) => inside(b) && !boxes.some((q) => meet(b, q)), take = (n, b, w, spot) => { boxes.push(b); out.push({ name: n, x: b.x, y: b.y, a: b.a, w, spot }); };
  for (const n of list) {
    if (zoom < n.from) { last.delete(n); continue; } const w = measure(n), h = n.px + 3;
    if (!n.P) {      // a place: on its spot, or as near beside it as there is room, off the roads if it can be
      const s = at(n.x, n.y); if (s.x < room.x0 - 60 || s.x > room.x1 + 60 || s.y < room.y0 - 40 || s.y > room.y1 + 40) continue;
      // (the nearest spot wins; one that covers a piece of road counts as further off by NAMES.road px, one where the name stood a moment ago as nearer)
      const u = w / 2, spots = [[0, 0], [0, -14], [0, 14], [0, -26], [0, 26], [u + 16, 0], [-u - 16, 0], [u + 28, 0], [-u - 28, 0], [u + 40, 0], [-u - 40, 0], [u + 14, -16], [-u - 14, -16], [u + 14, 16], [-u - 14, 16], [0, -40], [0, 40]], box = ([dx, dy]) => ({ x: s.x + dx, y: s.y + dy, w: w + 6, h, a: 0 }), was = last.get(n);
      let i = null, far = 60; spots.forEach(([dx, dy], q) => { const b = box([dx, dy]); let d = Math.hypot(Math.max(0, Math.abs(dx) - u), dy) - (q === was ? 6 : 0); if (d >= far || !free(b)) return; if (roads.under(b)) d += K.road; if (d < far) { far = d; i = q; } });
      if (i == null) { last.delete(n); continue; } last.set(n, i); take(n, box(spots[i]), w, i); continue;
    }
    // a road: its points on the screen, and how far along each lies
    const S = n.P.map((p) => at(p.x, p.y)), D = [0]; for (let i = 1; i < S.length; i++) D.push(D[i - 1] + Math.hypot(S[i].x - S[i - 1].x, S[i].y - S[i - 1].y)); const L = D[D.length - 1]; if (L < w + 6) { last.delete(n); continue; }
    const on = (d) => { let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= d) a = m; else b = m; } const f = (d - D[a]) / (D[b] - D[a] || 1); return { x: S[a].x + (S[b].x - S[a].x) * f, y: S[a].y + (S[b].y - S[a].y) * f }; };
    const try_ = (f, side) => {
      const c = f * L; if (c - w / 2 < 2 || c + w / 2 > L - 2) return null; const p = on(c - w / 2), q = on(c + w / 2); if (Math.max(p.x, q.x) < room.x0 || Math.min(p.x, q.x) > room.x1 || Math.max(p.y, q.y) < room.y0 || Math.min(p.y, q.y) > room.y1) return null;
      const a = Math.atan2(q.y - p.y, q.x - p.x), nx = -Math.sin(a), ny = Math.cos(a); let lo = 0, hi = 0; for (let i = 1; i < 8; i++) { const m = on(c - w / 2 + i * w / 8), e = (m.x - p.x) * nx + (m.y - p.y) * ny; lo = Math.min(lo, e); hi = Math.max(hi, e); } if (hi - lo > K.bend) return null;
      const off = (side > 0 ? hi : lo) + side * (wideOf(n) / 2 + K.gap + n.px * 0.42), b = { x: (p.x + q.x) / 2 + nx * off, y: (p.y + q.y) / 2 + ny * off, w: w + 6, h: h - 1, a: turnOf(a) }; return free(b) && !roads.under(b) ? b : null;
    };
    const was = last.get(n) || [], now = [], put = (f, side) => { if (now.length >= K.most || now.some(([g]) => Math.abs(g - f) * L < K.again)) return; const b = try_(f, side); if (b) { take(n, b, w, now.length); now.push([f, side]); } };
    for (const [f, side] of was) put(f, side);
    const steps = Math.min(48, Math.max(8, Math.ceil(L / 60))); for (let i = 0; i <= steps && now.length < K.most; i++) { const f = 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) / (steps + 1); put(f, -1); put(f, 1); }
    if (now.length) last.set(n, now); else last.delete(n);
  }
  return out;
}

// ---------- the pen. A name that comes or goes fades, so that nothing blinks while the map is zoomed
export function createNames({ places = [], roads = [] }) {
  const list = namesOf(places, roads), last = new Map(), seen = new Map(), width = new Map(); let laid = [];
  const fontOf = (n) => (n.water ? `italic 500 ${n.px}px Georgia, "Times New Roman", serif` : `${n.P ? 500 : 600} ${n.px}px system-ui, "Segoe UI", sans-serif`);
  return { list, get laid() { return laid; }, fresh() { last.clear(); seen.clear(); },
    // -> true while a name is still coming or going
    draw(ctx, view, dt = 0) {
      const measure = (n) => { let w = width.get(n); if (w == null) { ctx.font = fontOf(n); w = ctx.measureText(n.text).width; width.set(n, w); } return w; }, first = !seen.size;
      laid = layNames(list, { ...view, measure, last }); const step = first ? 1 : dt / NAMES.fade, here = new Set(); let busy = false;
      for (const l of laid) { const k = `${l.name.text}/${l.spot}/${l.name.P ? 1 : 0}`; here.add(k); const o = seen.get(k), a = Math.min(1, (o ? o.a : 0) + step); seen.set(k, { a, l }); if (a < 1) busy = true; }
      for (const [k, o] of seen) if (!here.has(k)) seen.delete(k);      // (one that has no room any more goes at once: something else stands there now)
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const { a, l } of seen.values()) { const n = l.name; ctx.save(); ctx.globalAlpha = a; ctx.translate(l.x, l.y); if (l.a) ctx.rotate(l.a); ctx.font = fontOf(n); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(16,22,24,.78)'; ctx.strokeText(n.text, 0, 0); ctx.fillStyle = n.water ? '#c3e4fb' : n.big ? '#ffe3a6' : n.P ? '#f1ecdf' : '#fffaf0'; ctx.fillText(n.text, 0, 0); ctx.restore(); }
      ctx.restore(); return busy;
    } };
}
