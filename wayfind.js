// The shortest way over the roads from where you are to a gold box (Dec 25): the small map draws it, the screen tells the turns, and "how far" is its length. Any way there counts for
// a mission; this is only the one that is shown, and it is made anew when you leave it. Plain maths (tested in Node, test/ways.mjs).
// The network as places where roads meet: some hundreds of them, so a way is found in well under a millisecond.
import { layWay } from './routes.js';
// what a metre of each kind counts: a wide road is taken before a narrow one that is hardly shorter; never an alley where a street goes too
export const COST = { highway: 0.9, main: 1, street: 1, today: 1.05, track: 1.15, lane: 1.3, dirt: 1.6, sand: 2, alley: 2.2 }, GUIDE = { off: 45, wait: 1, turn: 6 };      // off: m from the shown way at which it is made anew; wait: s between two tries; turn: m a join counts more than none

export function createWayfinder(track) {
  const roads = [track, ...(track.net ? track.net.roads : [])], closed = (R) => R === track || R.closed, cost = (R) => (R === track ? COST.today : COST[R.kind] ?? 1);
  const stops = new Map(roads.map((R) => [R, []])), nodes = [];      // R -> its joins in their order along it: { R, i, id, links: [node] }
  const node = (R, i) => { const l = stops.get(R); let q = l.find((x) => x.i === i); if (!q) { q = { R, i, id: nodes.length, links: [] }; nodes.push(q); l.push(q); } return q; };
  for (const R of roads) for (const m of R.mouths || []) { const a = node(R, m.end ? R.points.length - 1 : 0), b = node(m.to, m.at); a.links.push(b); b.links.push(a); }
  for (const l of stops.values()) l.sort((p, q) => p.i - q.i);
  // points from a to b of one road, below 0 against its own way: on a closed one the shorter side
  const along = (R, a, b) => { const n = R.points.length; let d = b - a; if (closed(R) && Math.abs(d) > n / 2) d -= Math.sign(d) * n; return d; }, metres = (R) => (R.mpp ??= (R.length || R.points.at(-1).s) / (closed(R) ? R.points.length : R.points.length - 1));
  // the joins next to a spot of a road, one each way
  function beside(R, i) { const l = stops.get(R), n = l.length; if (!n) return []; const k = l.findIndex((q) => q.i >= i), up = k < 0 ? (closed(R) ? l[0] : null) : l[k], dn = k < 0 ? l[n - 1] : k > 0 ? l[k - 1] : closed(R) ? l[n - 1] : null; return [...new Set([up, dn].filter(Boolean))]; }
  // from, to: { R, i } -> legs for layWay, or null where no road leads
  function legs(from, to) {
    const D = new Float64Array(nodes.length).fill(Infinity), back = new Array(nodes.length).fill(null), done = new Uint8Array(nodes.length), w = (R, a, b) => Math.abs(along(R, a, b)) * metres(R) * cost(R); let best = from.R === to.R ? w(from.R, from.i, to.i) : Infinity, last = null;
    for (const q of beside(from.R, from.i)) D[q.id] = w(from.R, from.i, q.i); const ends = new Map(beside(to.R, to.i).map((q) => [q, w(to.R, q.i, to.i)]));
    for (;;) {
      let u = null; for (const q of nodes) if (!done[q.id] && D[q.id] < (u ? D[u.id] : best)) u = q; if (!u) break; done[u.id] = 1;
      if (ends.has(u) && D[u.id] + ends.get(u) < best) { best = D[u.id] + ends.get(u); last = u; }
      const go = (q, d) => { if (d < D[q.id]) { D[q.id] = d; back[q.id] = u; } }; for (const q of u.links) go(q, D[u.id] + GUIDE.turn);
      const l = stops.get(u.R), k = l.indexOf(u); for (const e of [1, -1]) { const q = l[closed(u.R) ? (k + e + l.length) % l.length : k + e]; if (q && q !== u) go(q, D[u.id] + w(u.R, u.i, q.i)); }
    }
    if (best === Infinity) return null; const hop = []; for (let q = last; q; q = back[q.id]) hop.push(q); hop.reverse(); const pts = [from, ...hop, to], out = [];
    for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; if (a.R !== b.R) continue; const d = along(a.R, a.i, b.i), o = out.at(-1); if (o && o.R === a.R && o.at === k - 1) { o.b = b.i; o.d += d; o.at = k; } else out.push({ R: a.R, a: a.i, b: b.i, d, at: k }); }
    return out.filter((l, k) => l.d || out.length === 1 || k === 0 || k === out.length - 1);
  }
  // the way through all of these places, in their order: a route like a track's (routes.js) -> or null
  function way(places, def = { id: 'way' }) { const all = []; for (let k = 1; k < places.length; k++) { const l = legs(places[k - 1], places[k]); if (!l) return null; for (const q of l) { const o = all.at(-1); if (o && o.R === q.R && o.b === q.a && Math.sign(o.d || q.d) === Math.sign(q.d || o.d)) { o.b = q.b; o.d += q.d; } else all.push({ ...q }); } } return layWay(track, def, all); }
  // a spot of a road by its name and the metre along it -> { R, i }
  const spot = (name, m) => { const R = name === 'today' ? track : track.net && track.net.byName[name]; if (!R) throw new Error(`"${name}" is not a road of this world`); let b = 0; R.points.forEach((p, i) => { if (Math.abs(p.s - m) < Math.abs(R.points[b].s - m)) b = i; }); return { R, i: b }; };
  return { nodes, legs, way, spot };
}

// the way that is shown now. to: null (none), or { R, i, x, y, yaw? } a gold box; via: places it has to go through while it is new
export function createGuide(finder) {
  const G = { way: null, to: null, wait: 0,
    // me: { x, y, z, R, i } where the car is; -> the way, or null
    lead(to, me, dt = 0, via = []) {
      G.wait -= dt; if (!to) { G.way = G.to = null; return null; }
      const fresh = to !== G.to; if (!fresh && G.way) G.way.at(me.x, me.y, me.z);
      if (fresh || !G.way || (G.way.off > GUIDE.off && G.wait <= 0)) { G.wait = GUIDE.wait; G.to = to; const w = finder.way([{ R: me.R, i: me.i }, ...(fresh ? via : []), to]); if (w) { G.way = w; w.at(me.x, me.y, me.z); } }
      return G.way;
    },
    // metres still to go to the box, the last bit off the road too
    left(me) { const w = G.way, t = G.to; if (!w || !t) return null; const e = w.points.at(-1); return Math.max(Math.hypot(t.x - me.x, t.y - me.y), w.len - w.u + Math.hypot(t.x - e.x, t.y - e.y)); },
  }; return G;
}
