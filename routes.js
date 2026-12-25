// The tracks of the wide land (Dec 25): each one is a way from here to there over the roads that lie there, and several share the same road ("only separate the track, like from here
// to here"). Plain maths (tested in Node, test/routes.mjs); the clock itself is laps.js, which is told how far along its way the car is.
// A world's list (worlds/<name>/world.js, `routes`): { id, title, sign, from: [road, m], via: [road, ...], to: [road, m] }; the joins between two roads are found here (a via of [road, m]: enter that road by the join nearest to m). 'today' is the lap. whole: once round a ring, on one road.
import { laneOf } from './track.js';
export const ROUTE = { back: 30, ahead: 60, wide: 32, high: 4.5, lost: 45, tail: 400, turn: 0.42, say: 260 };
// back, ahead: points round the last place where the car is looked for (it can't cut across to a later part); wide, high: m beside and over the way that still count as on it; lost: m off it when it says so;
// tail: m that the clock knows past the finish and before the start; turn: rad, a join that bends more than this is told; say: m before it
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function makeRoute(track, def) {
  const net = track.net, road = (n) => { const R = n === 'today' ? track : net.byName[n]; if (!R) throw new Error(`the track ${def.id} runs over "${n}", which is not built`); return R; };
  const via = (def.via || []).map((v) => (Array.isArray(v) ? v : [v])), enter = [null, ...via.map((v) => v[1] ?? null), null], names = !via.length && def.from[0] === def.to[0] ? [def.from[0]] : [def.from[0], ...via.map((v) => v[0]), def.to[0]], list = names.map(road), at = (R, m) => { const n = R.points.length; let b = 0; for (let i = 0; i < n; i++) if (Math.abs(R.points[i].s - m) < Math.abs(R.points[b].s - m)) b = i; return b; };
  const closed = (R) => R === track || R.closed, far = (R, a, b) => { const n = R.points.length, d = Math.abs(a - b); return closed(R) ? Math.min(d, n - d) : d; };
  // where road A meets road B, seen from point `a` of A: the nearest join
  // (a road is never left at the join it was entered by, if there is another: a loop off a road and back onto it)
  const join = (A, B, a, first, m) => { let all = [...(A.mouths || []).filter((m) => m.to === B).map((m) => ({ a: m.end ? A.points.length - 1 : 0, b: m.at })), ...(B.mouths || []).filter((m) => m.to === A).map((m) => ({ a: m.at, b: m.end ? B.points.length - 1 : 0 }))]; if (!all.length) throw new Error(`${def.id}: two roads that do not meet`); if (!first) { const on = all.filter((q) => far(A, a, q.a) > 12); if (on.length) all = on; } const how = m == null ? (q) => far(A, a, q.a) : (q) => far(B, m, q.b); return all.reduce((p, q) => (how(q) < how(p) ? q : p)); };
  const legs = []; let i = at(list[0], def.from[1]); for (let k = 0; k < list.length; k++) { const R = list[k]; if (k === list.length - 1) legs.push({ R, a: i, b: at(R, def.to[1]) }); else { const j = join(R, list[k + 1], i, k === 0, enter[k + 1]); legs.push({ R, a: i, b: j.a }); i = j.b; } }
  return layWay(track, def, legs);
}
// legs: [{ R, a, b, d? (points from a to b, below 0 against the road's own way; none: the shorter way) }] -> the way as it is driven, with its turns and its own clock
export function layWay(track, def, legs) {
  const closed = (R) => R === track || R.closed, names = legs.map((l) => (l.R === track ? 'today' : l.R.name));
  const P = [], turns = []; for (const [k, { R, a, b, d: given }] of legs.entries()) {
    const n = R.points.length; let d = def.whole && legs.length === 1 ? n + b - a : given ?? b - a; if (!def.whole && given == null && closed(R) && Math.abs(d) > n / 2) d -= Math.sign(d) * n; const dir = Math.sign(d) || 1;
    for (let q = 0; q <= Math.abs(d); q++) { const i = (((a + dir * q) % n) + n) % n, p = R.points[i], o = P.at(-1); if (o && Math.hypot(p.x - o.x, p.y - o.y) < 0.4) continue; P.push({ x: p.x, y: p.y, h: p.h, yaw: p.heading + (dir > 0 ? 0 : Math.PI), R, i, dir, s: o ? o.s + Math.hypot(p.x - o.x, p.y - o.y) : 0 }); }
    if (k < legs.length - 1) turns.push({ p: P.length - 1, to: names[k + 1] }); }
  const n = P.length, len = P[n - 1].s;
  for (const t of turns) { const a = P[Math.max(0, t.p - 26)], b = P[Math.min(n - 1, t.p + 26)]; t.s = P[t.p].s; t.angle = wrap(b.yaw - a.yaw); t.side = Math.abs(t.angle) < ROUTE.turn ? 0 : Math.sign(t.angle); }
  const N = { id: def.id, title: def.title, sign: def.sign || '', points: P, legs, turns, len, hint: 0, u: 0, off: 0,
    start: (() => { const p = P[0], d = p.R === track ? 0 : laneOf(p.R); return { x: p.x - Math.sin(p.yaw) * d, y: p.y + Math.cos(p.yaw) * d, yaw: p.yaw, hint: (p.R === track ? 0 : p.R.base) + p.i }; })(),
    reset() { N.hint = 0; N.u = 0; N.off = 0; },
    // how far along the way a car at (x, y, z) is, m from its start (a little below 0 before it, past `len` after the finish). Off the way it stays where it was
    at(x, y, z = null) {
      let b = -1, d = Infinity; for (let i = Math.max(0, N.hint - ROUTE.back); i <= Math.min(n - 1, N.hint + ROUTE.ahead); i++) { const q = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (q < d) { d = q; b = i; } }
      d = Math.sqrt(d); const p = P[b]; N.off = d; if (d > ROUTE.wide || (z != null && Math.abs(z - p.h) > ROUTE.high)) { N.off = Math.max(d, ROUTE.lost + 1); return N.u; }
      N.hint = b; N.u = p.s + (x - p.x) * Math.cos(p.yaw) + (y - p.y) * Math.sin(p.yaw); return N.u;
    },
    // the way's own direction where the car is, for the wrong-way sign
    way: () => ({ tx: Math.cos(P[N.hint].yaw), ty: Math.sin(P[N.hint].yaw) }),
    // the next join that has to be told: { side: 1 left, -1 right, 0 straight on, to: the road's name, left: m }
    next() { const t = turns.find((q) => q.s > N.u - 4); return t && t.s - N.u < ROUTE.say ? { side: t.side, to: t.to, left: Math.max(0, t.s - N.u) } : null; },
  };
  return N;
}
// the road ahead of the car along the way, for the small map: [{ x, y }]
export function routeAhead(route, len = 600, step = 4) { const P = route.points, out = []; for (let i = route.hint; i < P.length && P[i].s - P[route.hint].s < len; i += step) out.push(P[i]); return out; }
