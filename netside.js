// What stands beside the roads past the lap (net.js), and where: barriers at the drops, walls at the foot of the cuts, poles and wires, the tunnel, the two bridges, houses and stalls.
// Plain maths, no three.js: what is drawn (netmesh.js), what the car hits (blocks) and what keeps trees away are the same list.
// Built from photos (Dec 25, his words "use internet hot reference image"): the new Mugling to Pokhara highway (steel rail, gabion and stone walls, poles with cross arms on one side), the BP Highway
// (a row of pale concrete blocks with gaps at the drop), the Nagdhunga tunnel (a round concrete tube cut on a slant with a white rim, sticking out of the slope), the orange steel arch at Mugling,
// and a roadside town and its snack stalls on the Prithvi Highway.
import { madePlan } from './engine/made.js';
import { roadBoards } from './netsigns.js';
import { TUNNEL, DECK, SHOULDER } from './net.js';
import { dryAt, bedAt } from './drynorth.js';
import { WORLD } from './world.js';
import { cliffs, caves, gallery, cliffHolds } from './cliffs.js';
import { housePlan, allHouses } from './houses.js';
import { HOUSE_KIT } from './housekit.js';
import { nayaPlan, NAYA } from './naya.js';

export const SIDE = {
  drop: 2.4, cut: 3.2,                              // m the land lies under or over the road's edge, 15 m out, to count as a drop or a cut
  block: { every: 2.3, hu: 0.48, hv: 0.21, h: 0.64, out: 1.5 },      // concrete blocks: from one to the next, half length, half width, height, m past the paving
  rail: { out: 1.35, every: 4, low: 0.44, high: 0.78 },
  rock: { out: 3.7, min: 24, hv: 2.2 },             // a face of rock at a cut (rockwall.js): m past the paving at the nearest, the shortest one, half its depth as the car meets it
  wall: { out: 6.7, hv: 0.42 },                     // the wall at the foot of a cut
  pole: { every: 44, out: 4.9, h: 9.2, r: 0.13 },
  gate: { out: 2.3, pillar: 0.72, clear: 5.5, beam: 1.25 },      // the welcome gates: m from the paving to a pillar, half its side, how high it is under the beam, the beam's height
  // the bridges over the Karnali (netmesh.js): how many spans one has; a flat pier's half length and half width; the tall tower: how far along the bridge it stands, its height over the road,
  // half the width between its legs at the road and at the top, half a leg's length and width
  spans: (look, len) => (look === 'girder' ? Math.round(len / 28) : look === 'truss' ? Math.round(len / 113) : 1),
  wallpier: { hu: 0.75, hv: 3.1 }, tower: { at: 0.68, h: 78, low: 7.6, top: 5.2, hu: 1.7, hv: 1.05 },
  hang: { d: 3.75, h: 15.5, low: 1.5, back: 24, every: 2.4, half: 2.55 },      // the hanging bridge: from its middle to a tower's leg, a tower's height over the road, how high the cable hangs in the middle, how far behind a tower it goes into the ground, from one hanger to the next, half the deck
  tube: { arc: 14, t: 0.6, out: 6.5, back: 16, step: 4, lamp: 8 },    // the tunnel: sides of its vault, how thick its mouth is, how far it sticks out below, and how far back its outside goes into the hill
};
const hash = (a, b) => { let h = Math.imul(a * 2654435761 + b * 40503, 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// a place by the road: point i, d metres to the left of its middle, up metres over its plane
export const spot = (R, i, d, up = 0) => { const n = R.points.length, f = Math.floor(i); if (f !== i) { const A = spot(R, f, d, up), B = spot(R, f + 1, d, up), e = i - f; return [A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e]; } const q = R.points[R.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)]; return [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d, q.h - d * Math.tan(q.bank) + up]; };
const runs = (list) => { const out = []; let a = 0; for (let k = 1; k <= list.length; k++) if (k === list.length || list[k] !== list[a]) { out.push([a, k - 1, list[a]]); a = k; } return out; };
// the tunnel's inside, seen along the road: from the left wall's foot over the vault to the right one's: [d, up]
export function tubeProfile(grow = 0) {
  const w = TUNNEL.half + grow, s = TUNNEL.side, rise = TUNNEL.rise + grow - s, out = [[w, -0.15], [w, s]]; for (let k = 1; k < SIDE.tube.arc; k++) { const a = Math.PI * k / SIDE.tube.arc; out.push([w * Math.cos(a), s + rise * Math.sin(a)]); } out.push([-w, s], [-w, -0.15]); return out;
}
// every tunnel: { R, a, b: its first and last point }
export const tubesOf = (net) => net.roads.flatMap((R) => runs(R.points.map((p) => p.tunnel)).filter((r) => r[2]).map(([a, b]) => ({ R, a, b })));
export const decksOf = (net) => net.roads.flatMap((R) => runs(R.points.map((p) => p.deck)).filter((r) => r[2]).map(([a, b, look]) => ({ R, a, b, look })));
// is a spot (x, y, z metres above the sea) inside a tunnel's concrete near its mouths? (there the land is left out: terrain.js)
export function mouthCut(net) {
  const ends = tubesOf(net).flatMap(({ R, a, b }) => [[a, -1], [b, 1]].map(([i, dir]) => { const q = R.points[i]; return { x: q.x, y: q.y, h: q.h, c: Math.cos(q.heading), s: Math.sin(q.heading), dir, R, i }; }));
  const T = SIDE.tube, inside = (x, y, z) => ends.some((e) => { const dx = x - e.x, dy = y - e.y; if (dx * dx + dy * dy > 3600) return false; const al = (dx * e.c + dy * e.s) * e.dir; if (al > T.out || al < -34) return false;
    const l = net.at(e.R, e.i - Math.round(al * -e.dir) * 1, x, y), up = z - l.h, w = TUNNEL.half + 0.3; if (Math.abs(l.d) > w || up < -1.5) return false; const k = l.d / w; return up < TUNNEL.side + (TUNNEL.rise + 0.3 - TUNNEL.side) * Math.sqrt(Math.max(0, 1 - k * k)); });
  return { ends, near: (x0, y0, x1, y1) => ends.some((e) => e.x > x0 - 45 && e.x < x1 + 45 && e.y > y0 - 45 && e.y < y1 + 45), inside };
}

function layOut(track, others) {
  const net = track.net, H = track.ground.height, items = [], boxes = [], lamps = [];
  const box = (x, y, yaw, hu, hv, z0, z1, kind = 'wall', chain = false) => boxes.push({ x, y, ax: Math.cos(yaw), ay: Math.sin(yaw), hu, hv, z0, z1, kind, chain });
  const put = (kind, R, i, more) => { const q = R.points[clamp(i, 0, R.points.length - 1)]; items.push({ kind, x: q.x, y: q.y, R, i, ...more }); };
  // Rock where a road is cut into a hill (docs/TRACK_GUIDE.md stage 3: uphill a wall of rock, never under 22 m): its height follows the hill behind it, so the slope runs on over it
  const rocks = [], calm = (R, i) => (R.crossings || []).some((c) => Math.abs(c.i - i) < 70) || (track.wild && track.wild.village[0] === R.name);
  function rockCut(R, ri, i0, i1, side) {
    const P = R.points, M = SIDE.rock, rise = (i) => { const e = side * (P[i].half + M.out), s = spot(R, i, e + side * 9.5); return H(s[0], s[1]) - P[i].h; }; let any = false;
    for (let i = i0 + 3; i < i1 - M.min;) { let j = i; while (j < i1 - 3 && rise(j) > 4.2 && !calm(R, j) && j - i < 150) j++; if (j - i < M.min || hash(i, ri + 91) < 0.12) { i = Math.max(i + 12, j + 4); continue; }
      const h = [], out = []; for (let k = i; k <= j; k++) { const w = 0.5 + 0.5 * Math.sin(k * 0.11 + ri) * Math.cos(k * 0.043 + side); h.push(clamp(rise(k) * (0.46 + 0.30 * w), 1.8, 9.5)); out.push(P[k].half + M.out + 1.1 * (0.5 + 0.5 * Math.sin(k * 0.071 + 2 * side + ri))); }
      const soft = (a, r) => a.map((_, k) => { let s = 0, c = 0; for (let t = Math.max(0, k - r); t <= Math.min(a.length - 1, k + r); t++) { s += a[t]; c++; } return s / c; }); const r = { R, a: i, b: j, side, h: soft(h, 7), out: soft(out, 5) }; rocks.push(r); any = true;
      for (let k = i; k < j; k += 4) { const u = Math.min(j, k + 4), d = (t) => side * (r.out[t - i] + 0.15 + M.hv), A = spot(R, k, d(k)), B = spot(R, u, d(u)), L = Math.hypot(B[0] - A[0], B[1] - A[1]); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), L / 2 + 0.05, M.hv, A[2] - 1.5, A[2] + Math.min(r.h[k - i], r.h[u - i]), 'wall', k > i && u < j); }
      i = j + 6 + Math.floor(26 * hash(j, ri + 93)); }
    return any;
  }
  const G = gallery(track);
  const town = net.roads.some((R) => R.kind === 'alley') ? housePlan(track, HOUSE_KIT) : null;      // the old city's alleys: every house there is a wall to the car
  if (town) for (const h of [...town.alley, ...town.behind]) box(h.x + h.nx * h.depth / 2, h.y + h.ny * h.depth / 2, Math.atan2(-h.nx, h.ny), h.width / 2, h.depth / 2, h.base - 3, h.base + 7, 'wall', !!(h.prev && h.next));
  if (town) for (const g of town.gaps) box(g.x + g.nx * 0.25, g.y + g.ny * 0.25, Math.atan2(-g.nx, g.ny), g.width / 2 + 0.1, 0.2, g.base - 1, g.base + 1.7, 'wall', true);
  if (town) for (const g of town.gaps) if (g.shrine) { const { x, y } = g.shrine; items.push({ kind: 'shrine', piece: true, x, y, yaw: Math.atan2(-g.ny, -g.nx), foot: g.base - 0.6, top: g.base, r: 1 }); box(x, y, Math.atan2(-g.nx, g.ny), 0.52, 0.44, g.base - 1, g.base + 1.6, 'wall'); }
  // the new city (naya.js): every building a wall to the car, lamps, poles and signals by its footpaths
  const naya = nayaPlan(track); if (naya) { for (const h of naya.homes) box(h.x + h.nx * h.depth / 2, h.y + h.ny * h.depth / 2, Math.atan2(-h.nx, h.ny), h.width / 2, h.depth / 2, h.foot, h.kind === 'plot' ? h.base + 1.9 : h.base + 9, 'wall', true);
    for (const p of naya.lamps) { items.push({ kind: 'lamp', ...p, R: undefined, own: 1 }); box(p.x, p.y, p.yaw, 0.1, 0.1, p.z - 1, p.z + 7, 'wall'); } for (const p of naya.poles) { items.push({ kind: 'pole', ...p, R: undefined, own: 1, yaw: p.yaw - Math.PI / 2, to: p.to && { ...p.to, yaw: p.to.yaw - Math.PI / 2 } }); box(p.x, p.y, 0, SIDE.pole.r, SIDE.pole.r, p.z - 1, p.z + 9, 'wall'); }
    for (const p of naya.signals) { items.push({ kind: 'signal', ...p, R: undefined, own: 1 }); box(p.x, p.y, p.yaw, 0.1, 0.1, p.z - 1, p.z + 5, 'wall'); } for (const p of naya.stops) { items.push({ kind: 'busstop', ...p, R: undefined, own: 1 }); for (const e of [-1.9, 1.9]) box(p.x - Math.sin(p.yaw) * e, p.y + Math.cos(p.yaw) * e, p.yaw, 0.5, 0.06, p.z - 0.5, p.z + 2.4, 'wall'); } }
  for (const [ri, R] of net.roads.entries()) {
    if (R.kind === 'alley' || R.kind === 'street') continue;
    const P = R.points, n = P.length, STEP = 6, m = Math.floor(n / STEP);
    // near a junction, in a tunnel, on a bridge nothing of this stands
    const busy = new Uint8Array(n), mark = (i, r) => { for (let k = -r; k <= r; k++) { const j = R.closed ? (i + k + n) % n : i + k; if (j >= 0 && j < n) busy[j] = 1; } }; for (const c of R.crossings || []) mark(c.i, 26); for (const c of R.mouths) mark(c.i, 24);
    for (let i = 0; i < n; i++) if (P[i].tunnel) mark(i, 8); else if (P[i].deck || (G && G.R === R && i > G.a - 8 && i < G.b + 8)) busy[i] = 1;
    for (const side of [1, -1]) {
      const land = []; for (let k = 0; k < m; k++) { const i = k * STEP, q = P[i], e = q.half + SHOULDER; if (busy[i]) { land.push(' '); continue; } const a = spot(R, i, side * e), z = (o) => { const s = spot(R, i, side * (e + o)); return H(s[0], s[1]) - a[2]; }; const far = z(13), more = z(22); if (Math.min(z(1), z(3.5), z(6.5), z(10)) < -3.5) { land.push('D'); continue; }      // (the first track's rule: where the land falls 3.5 m within ten there is a barrier, whatever rises behind)
        land.push(far < -SIDE.drop ? (more < -7.5 ? 'D' : 'd') : far > SIDE.cut ? 'c' : ' '); }
      // short gaps between two of a kind close, short runs go
      for (let pass = 0; pass < 2; pass++) for (const [a, b, k] of runs(land)) if (b - a < 4 && a && b < m - 1 && land[a - 1] === land[b + 1] && !busy[a * STEP] && !busy[b * STEP]) for (let t = a; t <= b; t++) land[t] = land[a - 1]; else if (b - a < 3 && k !== ' ' && k !== 'D') for (let t = a; t <= b; t++) land[t] = ' ';
      for (const [a, b, k] of runs(land)) {
        const i0 = a * STEP, i1 = Math.min(n - 1, b * STEP + STEP);
        if (k === 'D' && R.kind === 'highway') {      // the steel rail
          for (let i = i0; i < i1; i += 40) { const j = Math.min(i1, i + 40), mid = (i + j) >> 1; put('rail', R, mid, { a: i, b: j, side, ends: [i === i0, j === i1] }); }
          for (let i = i0; i < i1; i += 4) { const j = Math.min(i1, i + 4), A = spot(R, i, side * (P[i].half + SIDE.rail.out + 0.12)), B = spot(R, j, side * (P[j].half + SIDE.rail.out + 0.12)), L = Math.hypot(B[0] - A[0], B[1] - A[1]); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), L / 2 + 0.02, 0.12, A[2] - 0.2, A[2] + 0.9, 'rail', i > i0 && j < i1); }
        } else if (R.kind !== 'dirt' && R.kind !== 'sand' && (k === 'D' || (k === 'd' && !R.open))) {      // the row of blocks
          const list = []; for (let i = i0 + 1; i < i1; i += SIDE.block.every) { const f = Math.floor(i), d = side * (P[f].half + SIDE.block.out), s = spot(R, f, d), q = P[f]; if (hash(ri * 977 + f, side + 5) < 0.04) continue; const yaw = q.heading + (hash(f, ri + 3) - 0.5) * 0.09; list.push([s[0], s[1], s[2], yaw, hash(f, 7)]); box(s[0], s[1], yaw, SIDE.block.hu, SIDE.block.hv, s[2] - 0.3, s[2] + SIDE.block.h); }
          for (let c = 0; c < list.length; c += 24) { const L = list.slice(c, c + 24), q = L[L.length >> 1]; items.push({ kind: 'blocks', x: q[0], y: q[1], list: L, painted: hash(a, ri + 50) < 0.35 && R.kind === 'highway' }); }
        } else if (k === 'c') {      // the hill's own rock along the longer and steeper cuts, stone and gabion walls along part of the others
          if (rockCut(R, ri, i0, i1, side)) continue;
          for (let i = i0 + 6; i < i1 - 24;) { const h = hash(i, ri * 7 + side), len = 26 + Math.floor(46 * hash(i, 3)), j = Math.min(i1 - 6, i + len); if (h < 0.5) { const tall = 1.1 + 1.1 * hash(i, 9), gab = hash(i, 13) < 0.45; put('cutwall', R, (i + j) >> 1, { a: i, b: j, side, h: tall, gabion: gab });
            for (let t = i; t < j; t += 5) { const u = Math.min(j, t + 5), d = side * (P[t].half + SIDE.wall.out), A = spot(R, t, d), B = spot(R, u, side * (P[u].half + SIDE.wall.out)), L = Math.hypot(B[0] - A[0], B[1] - A[1]); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), L / 2 + 0.05, SIDE.wall.hv, A[2] - 0.6, A[2] + tall, 'wall', t > i && u < j); } }
            i = j + 8 + Math.floor(50 * hash(i, 17)); }
        }
      }
    }
    // where another road joins right at the end of a bridge nothing of the above stands, and beside it the bank falls to the river: the row of blocks round both corners, open where the roads run
    for (const c of R.crossings || []) if (P.slice(Math.max(0, c.i - 26), c.i + 26).some((p) => p.deck)) for (const [Q, a, b] of [[R, c.i - 26, c.i + 26], c.end ? [c.by, c.by.points.length - 30, c.by.points.length - 1] : [c.by, 0, 30]]) for (const side of [1, -1]) {
      const list = []; for (let i = Math.max(1, a); i < Math.min(Q.points.length - 1, b); i += SIDE.block.every) { const f = Math.floor(i), q = Q.points[f]; if (q.deck || q.tunnel) continue; const s = spot(Q, f, side * (q.half + q.flare + SIDE.block.out)), t = spot(Q, f, side * (q.half + q.flare + 10)); if (net.roadGap(s[0], s[1]) < 0.55 || H(t[0], t[1]) > s[2] - 2) continue; const yaw = q.heading + (hash(f, ri + 3) - 0.5) * 0.09; list.push([s[0], s[1], s[2], yaw, hash(f, 7)]); box(s[0], s[1], yaw, SIDE.block.hu, SIDE.block.hv, s[2] - 0.3, s[2] + SIDE.block.h); }
      if (list.length) { const q = list[list.length >> 1]; items.push({ kind: 'blocks', x: q[0], y: q[1], list, painted: true }); } }
    // poles and their wires along one side; km stones; red and white posts on the outside of bends
    const free = (s) => net.roadGap(s[0], s[1]) > 0.55;      // (never on another road, where one runs in beside this one)
    if (R.kind === 'highway' || R.kind === 'main') {
      const side = ri % 2 ? 1 : -1; let last = null;
      for (let i = 12; i < n - 10; i += SIDE.pole.every) {
        let j = i, ok = false; for (const o of [0, 5, -5, 10, -10, 15]) { j = i + o; if (j > 0 && j < n && !busy[j] && !P[j].tunnel && !P[j].deck && free(spot(R, j, side * (P[j].half + SIDE.pole.out)))) { ok = true; break; } } if (!ok) { last = null; continue; }
        const d = side * (P[j].half + SIDE.pole.out), s = spot(R, j, d), z = Math.min(H(s[0], s[1]), s[2] + 1.5), p = { x: s[0], y: s[1], z, yaw: P[j].heading }; if (z < s[2] - 5) { last = null; continue; }
        items.push({ kind: 'pole', ...p, to: last, R }); box(p.x, p.y, 0, SIDE.pole.r, SIDE.pole.r, z - 1, z + 9, 'wall'); last = p;
      }
      for (let i = 1000; i < n - 60; i += 1000) if (!busy[i] && free(spot(R, i, P[i].half + 1.9))) { const s = spot(R, i, P[i].half + 1.9); items.push({ kind: 'kmstone', x: s[0], y: s[1], z: s[2] - 0.12, yaw: P[i].heading, n: Math.round(i / 1000) }); box(s[0], s[1], P[i].heading, 0.12, 0.2, s[2] - 0.5, s[2] + 0.8); }
      for (let i = 0; i < n; i += 14) { const q = P[i]; if (busy[i] || Math.abs(q.k) < 1 / 330) continue; const side2 = q.k > 0 ? -1 : 1, s = spot(R, i, side2 * (q.half + 0.95)); if (!free(s)) continue; items.push({ kind: 'post', x: s[0], y: s[1], z: s[2] - 0.1, yaw: q.heading }); box(s[0], s[1], q.heading, 0.06, 0.06, s[2] - 0.4, s[2] + 0.9); }
    }
  }
  // ---- the tunnels
  for (const { R, a, b } of tubesOf(net)) {
    const T = SIDE.tube; for (let i = a; i < b; i += 40) put('tube', R, Math.min(b, i + 20), { a: i, b: Math.min(b, i + 40) });
    for (const [i, dir] of [[a, -1], [b, 1]]) { put('portal', R, i, { i, dir }); for (const side of [1, -1]) for (let k = 0; k < T.out; k += 1.3) { const s = spot(R, i + Math.round(dir * (k + 0.6)), side * (TUNNEL.half + 0.3)); box(s[0], s[1], R.points[i].heading, 0.66, 0.3, s[2] - 0.6, s[2] + 6, 'wall', k > 0 && k + 1.3 < T.out); } }
    for (let i = a - 2; i <= b + 2; i += T.lamp) for (const d of [4.6, -4.6]) { const q = R.points[i], up = TUNNEL.side + (TUNNEL.rise - TUNNEL.side) * Math.sqrt(1 - (d / TUNNEL.half) ** 2) - 0.16, s = spot(R, i, d, up); lamps.push([s[0], s[1], s[2], q.heading]); }
  }
  // ---- the bridges, by what the plan says each one is (net.js deck): the highway's concrete beams on tall pillars; the orange steel arch; the Karnali's one tall tower with its fans of
  // cables; the long concrete bridge on flat piers with lamps; the grey steel cage in three spans
  for (const { R, a, b, look } of decksOf(net)) {
    if (look === 'hanging') { for (let i = a; i < b; i += 32) put('hangdeck', R, Math.min(b, i + 16), { a: i, b: Math.min(b, i + 32), first: a, last: b }); for (const [i, dir] of [[a, -1], [b, 1]]) { put('hangtower', R, i, { i, dir }); put('abutment', R, i, { i, dir }); for (const side of [1, -1]) { const s = spot(R, i + dir * 2, side * SIDE.hang.d); box(s[0], s[1], R.points[i].heading, 0.75, 0.62, s[2] - 6, s[2] + 9, 'wall'); } } put('hangcables', R, (a + b) >> 1, { a, b }); continue; }
    if (look === 'flyover') { // solid between two walls where it climbs, on single pillars with wide heads where another road goes through under it
      const len = b - a, g = []; for (let i = a; i <= b; i++) { const z = [-1, 1].map((e) => { const s = spot(R, i, e * (R.K.half + 1.1)); return H(s[0], s[1]); }); g.push(Math.min(...z) - 0.4); } const others2 = net.roads.filter((Q) => Q !== R), open = (i) => R.points[i].h - g[i - a] > 4.4 || [-1, 0, 1].some((e) => { const s = spot(R, i, e * 5); return others2.some((Q) => net.near(Q, s[0], s[1]) < 4.5 && Math.abs(R.points[i].h - g[i - a]) > 3); });
      const kindAt = g.map((_, k) => open(a + k)); for (let i = a; i < b; i += 32) { const j = Math.min(b, i + 32); put('flyover', R, Math.min(b, i + 16), { a: i, b: j, first: a, last: b, g: g.slice(i - a, j - a + 1), open: kindAt.slice(i - a, j - a + 1) }); }
      for (const side of [1, -1]) for (let i = a; i < b; i += 5) { const j = Math.min(b, i + 5); if (kindAt[i - a] || kindAt[j - a]) continue; const A = spot(R, i, side * (R.K.half + 0.75)), B = spot(R, j, side * (R.K.half + 0.75)); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 + 0.03, 0.25, Math.min(g[i - a], g[j - a]) - 1, Math.min(A[2], B[2]) - 0.6, 'wall', true); }
      for (let i = a + 14; i < b - 8; i += 1) { if (!kindAt[i - a]) continue; let k = i; while (k < b - 8 && kindAt[k - a]) k++; const n = Math.max(1, Math.round((k - i) / 24)); for (let p = 0; p <= n; p++) { let m = Math.round(i + 2 + (k - i - 4) * p / n), ok = false; for (const o of [0, 3, -3, 6, -6, 9, -9, 12, -12]) { const s = spot(R, m + o, 0); if (others2.every((Q) => net.near(Q, s[0], s[1]) > 2.4) && kindAt[m + o - a]) { m += o; ok = true; break; } } if (!ok) continue; const s = spot(R, m, 0), foot = g[m - a]; put('flypier', R, m, { i: m, foot }); box(s[0], s[1], R.points[m].heading, 0.95, 1.25, foot - 1, s[2] - 1.9, 'wall'); } i = k; }
      continue; }
    const arch = look === 'arch', len = b - a; for (let i = a; i < b; i += 32) put('deck', R, Math.min(b, i + 16), { a: i, b: Math.min(b, i + 32), first: a, last: b, arch, look, spans: SIDE.spans(look, len) }); if (arch) put('arch', R, (a + b) >> 1, { a: a + 4, b: b - 4 });
    for (const [i, dir] of [[a, -1], [b, 1]]) put('abutment', R, i, { i, dir });
    if (look === 'pillars') { const k = Math.max(1, Math.round(len / 38) - 1); for (let p = 1; p <= k; p++) { const i = Math.round(a + len * p / (k + 1)), s = R.points[i]; for (const d of [4.6, -4.6]) { const f = spot(R, i, d), z = H(f[0], f[1]); put('pier', R, i, { i, d, foot: z - 1.5, other: d > 0 }); box(f[0], f[1], s.heading, 0.75, 1.2, z - 2, s.h - 2.2); } } }
    if (look === 'girder' || look === 'truss') { const k = SIDE.spans(look, len), T = SIDE.wallpier; for (let p = 1; p < k; p++) { const i = Math.round(a + len * p / k), s = R.points[i], f = spot(R, i, 0), z = Math.min(...[-3, 0, 3].map((d) => { const q = spot(R, i, d); return H(q[0], q[1]); })); put('wallpier', R, i, { i, foot: z - 2, look }); box(f[0], f[1], s.heading, T.hu, T.hv, z - 3, s.h - 2.6); }
      if (look === 'truss') for (let p = 0; p < k; p++) put('truss', R, Math.round(a + len * (p + 0.5) / k), { a: a + len * p / k + 0.6, b: a + len * (p + 1) / k - 0.6 }); }
    if (look === 'cables') { const T = SIDE.tower, i = Math.round(a + len * T.at), s = R.points[i], foot = Math.min(...[-1, 1].map((d) => { const q = spot(R, i, d * T.low); return H(q[0], q[1]); })); put('tower', R, i, { i, foot: foot - 3, a: a + 3, b: b - 3 });
      for (const d of [1, -1]) { const q = spot(R, i, d * T.low); box(q[0], q[1], s.heading, T.hu + 0.2, T.hv + 0.3, foot - 4, s.h - 3); } }
  }
  // ---- the cliffs (cliffs.js): the car meets them along their foot; behind the water the inner wall, and at the edge a low wall of stone and concrete
  for (const c of cliffs(track)) for (let i = 0; i + 5 < c.n; i += 5) { const A = c.P[i], B = c.P[i + 5], m = c.P[i + 2]; box((A.x + B.x) / 2 - Math.sin(m.hd) * 1.6, (A.y + B.y) / 2 + Math.cos(m.hd) * 1.6, m.hd, 2.7, 2.6, Math.min(A.foot, B.foot) - 3, A.foot + 12, 'wall', i > 0); }
  for (const q of caves(track)) items.push({ kind: 'cave', x: q.p[0], y: q.p[1], ...q });
  if (G) { const a = Math.max(2, G.a), b = Math.min(G.R.points.length - 3, G.b); for (let i = a; i < b; i += 24) put('parapet', G.R, Math.min(b, i + 12), { a: i, b: Math.min(b, i + 24), side: -1 });
    for (const [side, off, hv, h] of [[1, G.inn + 1.3, 1.3, 8], [-1, G.R.K.half + 1.5, 0.24, 0.95]]) for (let i = a; i < b; i += 5) { const u = Math.min(b, i + 5), A = spot(G.R, i, side * off), B = spot(G.R, u, side * off); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 + 0.05, hv, A[2] - 1, A[2] + h, 'wall', i > a && u < b); } }
  // ---- a welcome gate where a track of the wide land sets out (routes.js; `gate` in the world's list: [road, m])
  const gates = []; for (const g of net.gates || []) { const R = net.byName[g.road]; if (!R) continue; const n = R.points.length, i = clamp(R.points.findIndex((q) => q.s >= g.m), 8, n - 9), q = R.points[i], G = SIDE.gate, w = q.half + q.flare + (R.kind === 'alley' ? 1.05 : G.out); put('dwar', R, i, { i, w });
    for (const side of [1, -1]) { const s = spot(R, i, side * (w + G.pillar)); box(s[0], s[1], q.heading, G.pillar, G.pillar, s[2] - 1.5, s[2] + G.clear + 2, 'wall'); }
    for (const dir of [1, -1]) gates.push({ x: q.x - dir * Math.cos(q.heading) * (G.pillar * 0.86 + 0.07), y: q.y - dir * Math.sin(q.heading) * (G.pillar * 0.86 + 0.07), z: q.h, yaw: q.heading + (dir > 0 ? Math.PI : 0), w: Math.min(6.6, 2 * w - 0.6), h: G.beam * 0.8, up: G.clear + G.beam * 0.1, kind: 'gate', posts: false, text: [`${g.sign}`, g.title], arrow: null }); }
  const boards = [...roadBoards(net), ...gates]; for (const b of boards) if (b.posts) for (const r of [-0.32, 0.32]) box(b.x + Math.sin(b.yaw) * r * b.w, b.y - Math.cos(b.yaw) * r * b.w, b.yaw, 0.08, 0.08, b.z - 1, b.z + 3, 'wall');
  for (const p of others) if (p.kind !== 'gate' && p.kind !== 'bridge') { const K = HOUSE[p.kind] || { hu: p.r * 0.66, hv: p.r * 0.6 }; box(p.x, p.y, p.yaw + Math.PI / 2, K.hu, K.hv, p.foot - 1, p.top + 5); }
  lapEdges(track, box);
  houses(track, items, box, others, rocks, [...(town ? allHouses(town) : []), ...(naya ? naya.homes : [])]);
  const stones = roadStones(track, boxes, box, rocks, put);
  return { items, boxes, lamps, boards, rocks, stones };
}
// others: what the farms' plan has put down already. The long part of it is worked out ahead of time (engine/made.js)
export function planSide(track, others = []) {
  const net = track.net, { items, boxes, lamps, boards, rocks, stones } = track.madeAhead ? madePlan('side.plan', track, () => layOut(track, others)) : layOut(track, others);
  // ---------------------------------------------------------------- found quickly
  const CELL = 16, grid = new Map(), key = (i, j) => i * 100003 + j; for (const B of boxes) { const r = Math.hypot(B.hu, B.hv); for (let i = Math.floor((B.x - r) / CELL); i <= Math.floor((B.x + r) / CELL); i++) for (let j = Math.floor((B.y - r) / CELL); j <= Math.floor((B.y + r) / CELL); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(B); } }
  const NONE = [], blocks = { z: null, all: boxes, nearAny: (x, y, r) => { const L = grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))); return !!L && L.some((B) => { const dx = x - B.x, dy = y - B.y; return Math.abs(dx * B.ax + dy * B.ay) < B.hu + r && Math.abs(-dx * B.ay + dy * B.ax) < B.hv + r; }); }, near(x, y, r) { let out = null; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) { const L = grid.get(key(i, j)); if (L) for (const B of L) { if (Math.abs(B.x - x) > r + B.hu + B.hv || Math.abs(B.y - y) > r + B.hu + B.hv || (blocks.z !== null && (blocks.z > B.z1 + 0.9 || blocks.z < B.z0 - 0.5))) continue; if (!out) out = [B]; else if (!out.includes(B)) out.push(B); } } return out || NONE; } };
  // what keeps plants away: every house, stall, wall and pole with a little room
  const inCliff = cliffHolds(track), holds = (x, y) => net.roadGap(x, y) < 2.8 || inCliff(x, y) || blocks.nearAny(x, y, 1.6);
  return { items, blocks, lamps, holds, boards, rocks, stones };
}

// Boulders beside the roads (docs/TRACK_GUIDE.md stage 3): on open ground a big one in the grass with smaller ones round it, never a row, never in front of a wood's edge; at the foot of a rock face the
// pieces that fell off it. And on the level low dry walls round the farmers' land, in runs. Everything a car could not roll over stops it.
// [{ x, y, z: the stone's foot, yaw, l, w, h: how long, wide and tall (m), m: which of the scanned boulders }], drawn by edgekitmat.js
export function roadStones(track, boxes, box, rocks, put) {
  const net = track.net, H = track.ground.height, out = [], W = track.wild, bare = (R) => R.kind !== 'sand' && R.kind !== 'alley' && R.kind !== 'street' && !(W && W.village[0] === R.name);
  // (the boxes in squares of 24 m, so a stone asks only those round it)
  const sq = new Map(), sk = (x, y) => Math.floor(x / 24) * 8192 + Math.floor(y / 24); let seen = 0; const fresh = () => { for (; seen < boxes.length; seen++) { const B = boxes[seen], r = Math.hypot(B.hu, B.hv) + 6; for (let i = Math.floor((B.x - r) / 24); i <= Math.floor((B.x + r) / 24); i++) for (let j = Math.floor((B.y - r) / 24); j <= Math.floor((B.y + r) / 24); j++) { const k = i * 8192 + j; if (!sq.has(k)) sq.set(k, []); sq.get(k).push(B); } } };
  const clash = (x, y, r) => fresh() || (sq.get(sk(x, y)) || []).some((B) => { const dx = x - B.x, dy = y - B.y; return Math.abs(dx) < 40 && Math.abs(dy) < 40 && Math.abs(dx * B.ax + dy * B.ay) < B.hu + r && Math.abs(-dx * B.ay + dy * B.ax) < B.hv + r; });
  const lay = (x, y, h, a, b, own = false, shore = false) => { const l = h * (1.25 + 0.7 * a), w = h * (1.0 + 0.5 * b), r = l * 0.5; if (net.roadGap(x, y) < 1.7 + r || (!own && clash(x, y, r + 0.3))) return false; const z = H(x, y), yaw = 6.283 * b, lean = Math.abs(H(x + 1, y) - H(x - 1, y)) + Math.abs(H(x, y + 1) - H(x, y - 1)); if (lean > 2.6 || (net.rivers && net.rivers.deep(x, y, z) > (shore ? h * 0.7 : 0.1))) return false;
    out.push({ x, y, z: z - h * (0.2 + 0.1 * lean), yaw, l, w, h: h * 1.2, m: Math.floor(a * 997) }); if (h > 0.42) box(x, y, yaw, l * 0.40, w * 0.40, z - 1, z + h * 0.85, 'wall'); return true; };
  for (const [ri, R] of net.roads.entries()) { const P = R.points, n = P.length; if (!bare(R)) continue;
    const far = (i) => !(R.crossings || []).some((c) => Math.abs(c.i - i) < 30) && !R.mouths.some((c) => Math.abs(c.i - i) < 26) && !P[i].tunnel && !P[i].deck;
    for (const side of [1, -1]) {
      for (let i = 20; i < n - 20; i += 18 + Math.floor(44 * hash(i, ri + 60 + side))) { if (!far(i) || hash(i, ri + 61) < 0.22) continue; const d0 = P[i].half + 2.9 + 4.6 * hash(i, 62) ** 1.4, s = spot(R, i, side * d0), rise = H(s[0], s[1]) - s[2]; if (rise < -1.6 || rise > 2.4) continue; const g = track.ground.weights ? track.ground.weights(s[0], s[1]) : null; if (g && (g.city > 0.3 || g.wet > 0.4)) continue;
        const big = 0.45 + 0.95 * hash(i, 63) ** 1.7, k = 1 + Math.floor(5 * hash(i, 64)); if (!lay(s[0], s[1], big, hash(i, 65), hash(i, 66))) continue;
        for (let c = 0; c < k; c++) { const a = 6.283 * hash(i, 70 + c), r = big * (1.0 + 1.5 * hash(i, 80 + c)); lay(s[0] + Math.cos(a) * r, s[1] + Math.sin(a) * r, big * (0.22 + 0.42 * hash(i, 90 + c)), hash(i, 100 + c), hash(i, 110 + c), true); } }
      // the farmers' walls: on the level, along the road for a while, then none
      if (R.kind !== 'dirt' && !/Chiya|Danda/.test(R.name)) for (let i = 30; i < n - 70;) { const L = 22 + Math.floor(44 * hash(i, ri + 120)); let ok = hash(i, ri + 121 + side) < 0.42; for (let t = i; ok && t <= i + L; t += 4) { const q = spot(R, t, side * (P[t].half + SIDE.wall.out)), z = H(q[0], q[1]) - q[2]; if (!far(t) || Math.abs(z) > 0.55 || clash(q[0], q[1], 1.2)) ok = false; }
        if (ok) { const tall = 0.62 + 0.4 * hash(i, 122); put('cutwall', R, i + (L >> 1), { a: i, b: i + L, side, h: tall, gabion: false }); for (let t = i; t < i + L; t += 5) { const u = Math.min(i + L, t + 5), A = spot(R, t, side * (P[t].half + SIDE.wall.out)), B = spot(R, u, side * (P[u].half + SIDE.wall.out)); box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0]), Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 + 0.05, SIDE.wall.hv, A[2] - 0.6, A[2] + tall, 'wall', t > i && u < i + L); } i += L + 20; } else i += 14; }
    } }
  // the rain shadow: nothing there holds the stones back or covers them. They lie over the whole open ground, in drifts: many the size of a fist or a head, few as big as a chair (photos of the Kali Gandaki's bed)
  for (const [ri, R] of net.roads.entries()) { const P = R.points, n = P.length; if (R.kind === 'highway' || R.kind === 'alley' || R.kind === 'street') continue; for (let i = 6; i < n - 6; i += 5) { if (dryAt(P[i].x, P[i].y) < 0.6 || P[i].deck || P[i].tunnel) continue; for (const side of [1, -1]) { const drift = 0.5 + 0.5 * Math.sin(i * 0.031 + ri * 2 + side) * Math.cos(i * 0.0117 - side), many = 1 + Math.floor(5.5 * drift * hash(i, ri + 300 + side));
    for (let c = 0; c < many; c++) { const a = hash(i * 7 + c, ri + 310 + side), b = hash(i * 7 + c, ri + 320 + side), e = hash(i * 7 + c, ri + 330 + side), d = P[i].half + 1.9 + 30 * a ** 1.9, s = spot(R, i + 5 * (b - 0.5), side * d), big = 0.13 + (0.22 + 0.9 * Math.min(1, d / 14)) * e ** 4.2; lay(s[0], s[1], big, b, hash(i * 7 + c, ri + 340 + side), big < 0.3); } } } }
  // the rivers' shores: round stones of every size in tongues along the water, the biggest at its edge (photos of the Karnali at Chisapani)
  for (const [ri, r] of (net.rivers ? net.rivers.list : []).entries()) for (let i = 2; i < r.P.length - 2; i++) { const p = r.P[i], q = r.P[i + 1], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, tx = (q.x - p.x) / L, ty = (q.y - p.y) / L, many = r.reach > 40 ? 3 : 1;
    for (const side of [1, -1]) for (let c = 0; c < many; c++) { const k = i * 8 + c * 2 + (side > 0 ? 1 : 0); if (hash(k >> 5, ri + 200) < 0.34 || hash(k, 201) < 0.3) continue; let d = p.half * 0.5, x, y; for (; d < r.reach; d += 1.2) { x = p.x - ty * side * d; y = p.y + tx * side * d; if (H(x, y) > p.z - 0.25) break; } if (d >= r.reach) continue;
      const u = 11 * hash(k, 202) ** 2 - 1.2, al = L * (hash(k, 203) - 0.5), X = p.x - ty * side * (d + u) + tx * al, Y = p.y + tx * side * (d + u) + ty * al, z = H(X, Y); if (z > p.z + 3.2 || z < p.z - 0.8) continue; const big = (r.reach > 40 ? 0.35 : 0.3) + 1.25 * hash(k, 204) ** 2.6 * Math.max(0.35, 1 - u / 12); lay(X, Y, big, hash(k, 205), hash(k, 206), false, true);
      for (let e = 0; e < 2; e++) lay(X + (hash(k, 210 + e) - 0.5) * 4, Y + (hash(k, 212 + e) - 0.5) * 4, big * (0.25 + 0.3 * hash(k, 214 + e)), hash(k, 216 + e), hash(k, 218 + e), true, true); } }
  for (const r of rocks) for (let i = r.a + 4; i < r.b - 3; i += 5 + Math.floor(19 * hash(i, r.side + 40))) { const o = r.out[i - r.a], q = r.R.points[i]; for (let c = 0; c < 1 + Math.floor(3 * hash(i, 41)); c++) { const s = spot(r.R, i + 1.6 * (hash(i, 42 + c) - 0.5), r.side * (o + 0.1 - 0.9 * hash(i, 45 + c))); lay(s[0], s[1], 0.16 + 0.36 * hash(i, 48 + c) ** 2, hash(i, 51 + c), hash(i, 54 + c), true); } }
  return out;
}

// the same, as the rock kit's pieces (edgekit.js placeKit): rocks: edges/rocks/rocks.json .rocks
export function sideStones(track, rocks) {
  const B = Object.entries(rocks).filter(([, r]) => r.kind === 'boulder'); if (!track.side || !B.length) return [];
  return track.side.stones.map((p) => { const [model, r] = B[p.m % B.length], S = r.size, k = p.l / Math.max(S[0], S[1]), e = p.w / p.l; return { model, x: p.x, y: p.y, z: p.z, yaw: p.yaw + (S[0] < S[1] ? Math.PI / 2 : 0), sx: k * (0.9 + 0.2 * e), sy: k * (1.12 - 0.2 * e), sz: Math.min(k * 1.15, p.h / S[2] * 1.1) }; });
}

// the lap's own barriers, houses and walls, for a car that comes at them from outside: a strip right behind its edge line, open where a road leaves it and at the home's drive
function lapEdges(track, box) {
  const P = track.points, n = P.length; for (const side of [1, -1]) for (let i = 0; i < n; i += 2) { const a = P[i], b = P[(i + 2) % n], shut = (q) => (side > 0 ? q.openL : q.openR); if (shut(a) || shut(b) || (a.ford && b.ford)) continue;
    const w = (q) => side * ((side > 0 ? q.wallL : q.wallR) + 0.35), at = (q) => [q.x - Math.sin(q.heading) * w(q), q.y + Math.cos(q.heading) * w(q)], A = at(a), B = at(b), L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L > 9) continue; if (track.home && (track.home.holds((A[0] + B[0]) / 2, (A[1] + B[1]) / 2))) continue;
    box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, L > 0.05 ? Math.atan2(B[1] - A[1], B[0] - A[0]) : a.heading, L / 2 + 0.05, 0.28, a.h - 3, a.h + 3, 'wall', true); }
}

// ---------------------------------------------------------------- the roadside: a hamlet at every junction and on the longer straights, single houses between, old farms further off
export const HOUSE = { rchouse: { r: 7.2, hu: 5.2, hv: 4.6 }, kiosk: { r: 1.9, hu: 1.25, hv: 0.95 }, farmhouse: { r: 6.6, hu: 4.8, hv: 3.6 }, cottage: { r: 5, hu: 3.4, hv: 3 }, shed: { r: 3.6, hu: 2.6, hv: 2 }, stack: { r: 1.7, hu: 1.1, hv: 1.1 }, teashop: { r: 4.6, hu: 3.2, hv: 2.6 }, tharu: { r: 7.6, hu: 6.2, hv: 3.6 }, mudhouse: { r: 6.4, hu: 4.9, hv: 3.3 }, chorten: { r: 3.2, hu: 1.6, hv: 1.6 }, machan: { r: 4.4, hu: 2.6, hv: 2.6 } };
const net_wild = (track) => track.net.roads.filter((r) => track.wild.jungle.includes(r.name) || track.wild.sand.includes(r.name)).flatMap((r) => r.points.filter((q, i) => i % 40 === 0).map((q) => [q.x, q.y]));
function houses(track, items, box, others, rocks = [], town = []) {
  const stony = rocks.flatMap((r) => { const out = []; for (let k = r.a; k <= r.b; k += 4) { const s = spot(r.R, k, r.side * (r.out[k - r.a] + 3)); out.push([s[0], s[1]]); } return out; }), inRock = (x, y, r) => stony.some(([u, v]) => Math.abs(u - x) < r + 4 && Math.hypot(u - x, v - y) < r + 4);
  // nobody lives in the forest: true where a jungle road, the sand or a grassland is near
  const wildPts = track.wild ? net_wild(track) : []; const inWild = (q) => q.y < track.wild.plain && (wildPts.some(([x, y]) => Math.hypot(x - q.x, y - q.y) < 150) || track.wild.grass.some(([x, y, r]) => Math.hypot(x - q.x, y - q.y) < r + 60));
  const net = track.net, H = track.ground.plain || track.ground.height, put = town.map((h) => ({ x: h.x + h.nx * h.depth / 2, y: h.y + h.ny * h.depth / 2, r: Math.hypot(h.width, h.depth) / 2 })); const near = (x, y, r) => put.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r) || others.some((p) => Math.hypot(p.x - x, p.y - y) < (p.r || 4) + r);
  const lapNear = (x, y) => { const g = net.near(track, x, y); return g; };
  function fits(x, y, r, spread, gap) { if (net.roadGap(x, y) < r * 0.72 + gap || lapNear(x, y) < 26 + r || near(x, y, r + 0.8) || inRock(x, y, r) || net.wet(x, y, r + 7) || bedAt(x, y) < r + 6) return null; let lo = Infinity, hi = -Infinity; for (let k = 0; k < 12; k++) for (const e of [1, 0.5]) { const h = H(x + r * 0.9 * e * Math.cos(k * 0.5236), y + r * 0.9 * e * Math.sin(k * 0.5236)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo > spread ? null : { lo, hi }; }
  function add(kind, x, y, yaw, f, more = {}) { const K = HOUSE[kind], p = { kind, piece: true, x, y, yaw, foot: f.lo - 0.4, top: f.hi, r: K.r, ...more }; put.push(p); items.push(p); box(x, y, yaw + Math.PI / 2, K.hu, K.hv, f.lo - 3, f.hi + 6); return p; }
  const north = (q) => dryAt(q.x, q.y) > 0.55;      // (there the houses are of stone and mud, with flat roofs)
  function beside(R, i, side, off, kind, more) { i = Math.round(i); const q = R.points[clamp(i, 0, R.points.length - 1)]; if (north(q) && (kind === 'rchouse' || kind === 'farmhouse' || kind === 'cottage')) { kind = 'mudhouse'; off = Math.max(1.6, off - 2); } if (q.tunnel || q.deck) return null; const K = HOUSE[kind], d = side * (q.half + off + K.hv), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d, edge = q.h - side * (q.half + SHOULDER) * Math.tan(q.bank) - 0.3, big = kind === 'rchouse' || kind === 'mudhouse', f = fits(x, y, K.r, big ? 9 : kind === 'kiosk' ? 1.4 : 2.6, kind === 'kiosk' ? 1.6 : 2.5);
    if (!f || (big ? f.hi > edge + 4.6 || f.lo < edge - 6 : Math.abs(f.hi - edge) > (kind === 'kiosk' ? 1 : 3.2))) return null; if (big) f.hi = edge;      // (its floor lies at the road: the back stands in the hill, or the front of the slope below on tall footings)
    return add(kind, x, y, Math.atan2(q.y - y, q.x - x), f, more); }
  let c = 0; const W = track.wild, quiet = new Set([...(W ? [...W.jungle, ...W.sand] : []), ...net.roads.filter((R) => R.kind === 'alley').map((R) => R.name)]);
  if (W) {
    // the watch tower at the edge of the first grassland, and the village: long low houses, mud walled and thatched, their fronts to the lane, a straw stack and a shed behind (photos: netmesh.js tharu)
    const [mx, my] = W.tower; let best = null; for (let k = 0; k < 60 && !best; k++) { const x = mx + 2.2 * Math.sqrt(k) * Math.cos(k * 2.4), y = my + 2.2 * Math.sqrt(k) * Math.sin(k * 2.4), f = fits(x, y, HOUSE.machan.r, 2.5, 4); if (f) best = { x, y, f }; } if (best) { const [gx, gy] = W.grass[0]; add('machan', best.x, best.y, Math.atan2(gy - best.y, gx - best.x), best.f); }
    const R = net.roads.find((r) => r.name === W.village[0]); if (R) { quiet.add(R.name); for (let i = W.village[1], j = 0; i < Math.min(W.village[2], R.points.length - 20); i += 17 + 9 * hash(j, 61), j++) for (const side of [1, -1]) { if (hash(j, 62 + side) < 0.16) continue; const off = 4.5 + 5 * hash(j, 64 + side), at = Math.round(i + 6 * hash(j, 66 + side)), p = beside(R, at, side, off, 'tharu', { variant: c++ }); if (!p) continue;
      for (const [k2, da, dd] of [['stack', 2.5, 10.5], ['shed', -2.5, 11.5]]) { const yaw = p.yaw, u = p.x + Math.cos(yaw + da) * dd, w = p.y + Math.sin(yaw + da) * dd, g = fits(u, w, HOUSE[k2].r, 2, 5); if (g && hash(at, da * 10 + side) < 0.6) add(k2, u, w, yaw + da, g, { variant: c % 3 }); } } }
  }
  // the village at the edge of the wide bed: houses close together on both sides of the road, whitewashed shrines where it begins
  if (WORLD.dry && WORLD.dry.village) { const [name, from, to] = WORLD.dry.village, R = net.byName[name]; if (R) { for (const [k, i] of [['chorten', from - 16], ['chorten', to + 14]]) for (const side of [1, -1]) if (hash(i, side + 90) < 0.8) beside(R, i, side, 2.2, k, { variant: c++ }); for (let i = from, j = 0; i < to; j++) { for (const side of [1, -1]) if (hash(j, 92 + side) > 0.12) beside(R, i + 3 * hash(j, 94 + side), side, 1.8 + 2.6 * hash(j, 96 + side), 'mudhouse', { variant: c++ }); i += 12.6 + 3 * hash(j, 98); } } }
  for (const [ri, R] of net.roads.entries()) { if (quiet.has(R.name)) continue; const n = R.points.length, wildHere = (i) => W && inWild(R.points[i]), hearts = [...(R.crossings || []).map((m) => m.i), ...R.mouths.filter((m) => m.to !== track).map((m) => m.i)]; if (R.kind === 'highway') for (let i = 700; i < n; i += 1450) hearts.push(i); if (W) for (let k = hearts.length - 1; k >= 0; k--) if (wildHere(clamp(Math.round(hearts[k]), 0, n - 1))) hearts.splice(k, 1);
    for (const at of R.stops || []) for (let k = -13, v = 0; k <= 13; k += 5.2, v++) beside(R, at + k, -1, 2.6, 'kiosk', { variant: v * 3 + (v % 2) });      // (a row of stalls, most of them blue)
    for (const h of hearts) for (const side of [1, -1]) for (let k = -150, j = 0; k <= 150; j++) { const a = hash(h + j, ri * 5 + side), i = h + k; if (Math.abs(k) > 24 && a < 0.72) { const v = c++; beside(R, R.closed ? ((i % n) + n) % n : i, side, SHOULDER + 5.2 + 3 * hash(v, 4), 'rchouse', { variant: v }); } k += 11.5 + 9 * hash(j, h + 1) + (Math.abs(k) > 90 ? 14 : 0); }
    for (let i = 60; i < n - 40; i += 120 + Math.floor(150 * hash(i, ri))) { if (wildHere(i)) continue; const side = hash(i, 21) < 0.5 ? 1 : -1, w = hash(i, 23); if (w < 0.32) beside(R, i, side, SHOULDER + 6 + 9 * hash(i, 25), 'rchouse', { variant: c++ }); else if (w < 0.62) { for (let t = 0, m = 1 + Math.floor(3 * hash(i, 27)); t < m; t++) beside(R, i + t * 5, side, 2.9, 'kiosk', { variant: c++ }); } else if (w < 0.7) beside(R, i, side, SHOULDER + 4, 'teashop', { variant: c++ }); }
    // farms off the road, with a shed and straw beside them
    for (let i = 30; i < n - 20; i += 95) for (const side of [1, -1]) { if (hash(i, side + 40 + ri) > 0.62 || wildHere(i)) continue; const q = R.points[i], d = side * (32 + 85 * hash(i, 41 + side)), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d, kind = north(q) ? 'mudhouse' : hash(i, 43) < 0.6 ? 'farmhouse' : 'cottage', f = fits(x, y, HOUSE[kind].r, 3.8, 10); if (!f || Math.abs(f.hi - q.h) > 24) continue; const yaw = Math.atan2(q.y - y, q.x - x) + (hash(i, 47) - 0.5) * 0.9; add(kind, x, y, yaw, f, { variant: c++ % 3 });
      for (const [k2, da, dd] of [['shed', 1.7, 12], ['stack', 2.6, 9.5], ['stack', -2.2, 10.5]]) { const u = x + Math.cos(yaw + da) * dd, w = y + Math.sin(yaw + da) * dd, g = fits(u, w, HOUSE[k2].r, 2, 8); if (g && hash(i, da * 10) < 0.75) add(k2, u, w, yaw + da, g, { variant: c % 3 }); } }
  }
}
