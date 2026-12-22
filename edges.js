// The boundary plan: what really stands at each edge of the road outside the city, and where (step 2 of the
// whole-map plan, "the land itself is the edge"). Plain maths, no three.js.
// His direction (Dec 21): no invisible walls, no empty space you can see but can't reach, no random walls or filler,
// nothing at the edges breaks. So the boundary at each spot comes from the shape of the land there:
//   the land drops steeply      -> a crash rail (a stone parapet on hairpin outsides and the ridge's drop)
//   the land rises steeply      -> a rock cut face (a retaining wall on the switchbacks), right behind the drain
//   the land rises gently       -> open ground up the bank to where it rises 1.5 m: a terrace wall in the valley,
//                                  a line of rock outcrops on the mountain
//   the land is flat or falls   -> open ground out to a real stop: terrace walls in the valley, the river's bank
//                                  where the river comes close, boulders, goat pens on the summit, the forest edge
//   the ford                    -> gabions on the banks, as before
// The city keeps its houses and yards (track.js). The plan is worked out once from the baked land by
// tools/edges/make_edge_plan.mjs and saved in edges/plan.js, so the game and the tests read the same plan with no
// terrain loaded. track.js turns it into each side's wall line (wallL, wallR) and wall height (wallHL, wallHR).
//
// kinds (index = the id saved in the plan and drawn by roadmat.js, grey shapes until the rock and wall kit):
export const BOUNDARY_KINDS = ['city', 'rail', 'parapet', 'rock', 'retain', 'outcrop', 'terrace', 'riverbank', 'boulders', 'pen', 'forest', 'gabion', 'fence'];
// how tall each stands (m above the ground at its foot); rock, retain and outcrop take the land's own rise
export const BOUNDARY_H = { fence: 1.15, rail: 0.9, parapet: 0.88, rock: 8, retain: 3, outcrop: 1.6, terrace: 1.9, riverbank: 1.2, boulders: 1.3, pen: 1.2, forest: 6, gabion: 1.0 };
export const EDGE_RULES = {
  look: [3, 5, 8, 10, 12, 15, 20, 25, 30, 40],   // m past the road edge where the land is read
  drop: { at10: -3.5, at15: -6 },                // a fall steeper than this needs a rail
  rise: { at10: 4, at15: 6 },                    // a rise steeper than this is a cut face
  bank: { at25: 2.5, toe: 1.5 },                 // a gentle rise: open ground to where it is `toe` m up
  railGap: 1.0, rockGap: 2.0, minGap: 2.6,       // m past the road edge: rail, cut face (drain + shoulder), least open ground (the shoulder)
  open: [4.5, 7.5],                              // m of open ground past the edge on flat land (Dec 21, his drive: was 12-22, an empty run-off with the boundary far off read as an invisible wall)
  falls: [4.5, 7],                               // ... on land that falls away gently
  plot: 34,                                      // m of road per plot (one depth per plot)
  keep: 4,                                       // m a boundary keeps nearer its own road than any other part of the lap
  river: 8,                                      // m a boundary keeps from the river's centre line (the bank, not the water)
  steep: 0.62,                                   // rise per metre (32 deg) past which open land is too steep to drive
  minRun: 20,                                    // runs shorter than this take their neighbour's kind
  railMin: 12, railLen: 30,                      // m: shortest drop that gets a rail, shortest rail
  blend: 9,                                      // points over which the line moves between depths (a diagonal, not a jump)
};
// Dec 21, his drive: what stands right outside the city, set by hand (metres round the lap). Leaving by the gate: a
// wooden fence close to the road with the market behind it, then deep ditches (khalto) behind the fence on both sides,
// then the jungle right up to the road (its first trunks are the barrier) until the river. Coming in from the
// mountain: the same fence and market before the city gate. A rail over a real drop always stays a rail.
export const SETPIECES = [
  { from: 641, to: 762, kind: 'fence', gap: 3.0, market: true },
  { from: 762, to: 905, kind: 'fence', gap: 2.7, ditch: true },
  { from: 905, to: 1178, kind: 'forest', gap: [2.6, 4.2], noStones: true },
  { from: 3598, to: 3721, kind: 'fence', gap: 3.0, market: true },
];
// the ditches behind the fence: how far the land is cut down at t metres behind the fence line, at s round the lap
// (a steep bank under the fence, a muddy bottom, a gentler far side; ends taper so the ditch fades into the land)
export const DITCH = { depth: 3.8, from: 1.1, bank: 3.4, bottom: 6.2, out: 12.0, taper: 14 };
export function ditchDepth(s, t, wobble = 0.5) {
  const sp = SETPIECES.find((p) => p.ditch && s >= p.from - DITCH.taper && s < p.to + DITCH.taper); if (!sp) return 0;
  const sm = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const ends = sm(sp.from - DITCH.taper, sp.from + DITCH.taper, s) * (1 - sm(sp.to - DITCH.taper, sp.to + DITCH.taper, s));
  const D = DITCH.depth * (0.75 + 0.5 * wobble) * ends;
  return D * sm(DITCH.from, DITCH.bank, t) * (1 - sm(DITCH.bottom + 1.5 * wobble, DITCH.out + 2 * wobble, t));
}
// Dec 21 (his drive, the mountain road after the river): no more open slopes running off to boulder lines far out and
// invisible walls. On the climb the uphill side is the mountain itself, rising in a rock wall close to the road (as
// tall as the hill behind it, varied), and the downhill side drops away behind a rail or a stone parapet, the two
// taking turns. Which side is uphill is read from the land 30 m out each way. The summit's open pass stays as it was.
export const MOUNTAIN = { from: 1505, to: 3590, up: 1.5, gap: [2.2, 3.4], h: [7, 24], turn: 120, railGap: 1.0, parapetGap: 1.2, rockMin: 22, notch: 40 };
export const setPieceAt = (s) => SETPIECES.find((p) => s >= p.from && s < p.to) || null;
// stretches named in the plan (metres round the lap)
export const STRETCHES = { switchbacks: [1870, 2203], ridgeDrop: [1675, 1774], summit: [2406, 2922] };
export const HAIRPIN_TURNS = ['T7 Switchback 1', 'T8 Switchback 2', 'T14 Valley hairpin'];

const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const within = (s, [a, b]) => s >= a && s <= b;
const hash = (k, side) => { let h = Math.imul(k * 2654435761 + (side > 0 ? 97 : 31), 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// track: makeTrack(); height(x, y): the baked land (ground.js); river: trackmesh.js riverPath(track).pts
// Returns { 1: [{ kind, off, h }], -1: [...] } per track point: off = metres from the centre line to the boundary's
// face toward the road, h = its height. City points come back as kind 'city' (track.js keeps its own lines).
export function makeEdgePlan(track, height, river = []) {
  const P = track.points, n = P.length, R = EDGE_RULES;
  // spatial hash of centre-line points, to keep each boundary nearer its own road than any other part of the lap
  const H = 30, grid = new Map();
  P.forEach((p, k) => { const key = Math.floor(p.x / H) + ',' + Math.floor(p.y / H); (grid.get(key) || grid.set(key, []).get(key)).push(k); });
  const otherNear = (x, y, i) => {
    const cx = Math.floor(x / H), cy = Math.floor(y / H); let best = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of grid.get((cx + a) + ',' + (cy + b)) || []) {
      const ds = Math.abs(P[k].s - P[i].s), along = Math.min(ds, track.length - ds);
      if (along < 30) continue;
      best = Math.min(best, Math.hypot(P[k].x - x, P[k].y - y) - P[k].width / 2);
    }
    return best;
  };
  const riverDist = (x, y) => { let d = Infinity; for (const r of river) d = Math.min(d, Math.hypot(r.x - x, r.y - y)); return d; };
  const out = { 1: new Array(n), [-1]: new Array(n) };
  // which side is uphill on the mountain road (+ left): the land 30 m past each edge, compared, smoothed over 61 m
  const upRaw = P.map((q) => {
    if (q.section !== 'mountain') return 0;
    const hw = q.width / 2, nx = -Math.sin(q.heading), ny = Math.cos(q.heading);
    const r = (sd) => { const d = sd * (hw + 30); return height(q.x + nx * d, q.y + ny * d) - roadH(q, sd * hw); };
    return r(1) - r(-1);
  });
  const upS = smoothLoop(upRaw, 61);
  for (const side of [1, -1]) {
    const raw = [];
    for (let i = 0; i < n; i++) {
      const q = P[i];
      if (q.section === 'city') { raw.push({ kind: 'city', off: 0, h: 0 }); continue; }
      const hw = q.width / 2, he = roadH(q, side * hw), nx = -Math.sin(q.heading), ny = Math.cos(q.heading);
      const pt = (t) => { const d = side * (hw + t); return [q.x + nx * d, q.y + ny * d]; };
      const rel = (t) => { const [x, y] = pt(t); return height(x, y) - he; };
      // how far out this side may reach: nearer its own road than any other part of the lap, and short of the river
      let reach = R.open[1] + 4;
      for (let t = 1; t <= reach; t += 1) {
        const [x, y] = pt(t);
        if (otherNear(x, y, i) - (hw + t) < R.keep) { reach = t - 1; break; }
        if (riverDist(x, y) < R.river) { reach = Math.min(reach, t - 1); break; }
      }
      const riverStop = reach < R.open[1] + 4 && riverDist(...pt(reach + 1)) < R.river + 1;
      const r10 = rel(10), r15 = rel(15), r25 = rel(25), r40 = rel(40);
      const plot = Math.floor(q.s / R.plot), noise = hash(plot, side);
      let kind, gap, h = 0;
      const hairOut = HAIRPIN_TURNS.includes(q.turn) && (q.k > 0 ? -1 : 1) === side;
      if (q.ford || P[(i + 25) % n].ford || P[(i - 25 + n) % n].ford) { kind = 'gabion'; gap = q.wall - hw; }
      else if (r10 < R.drop.at10 || r15 < R.drop.at15 || hairOut) {
        kind = hairOut || (within(q.s, STRETCHES.ridgeDrop) && !(side > 0 && q.s >= 1575 && q.s <= 1865)) ? 'parapet' : 'rail'; gap = R.railGap;   // (Dec 21: open rails where the pond shows)
      } else if (r10 > R.rise.at10 || r15 > R.rise.at15) {
        kind = within(q.s, STRETCHES.switchbacks) ? 'retain' : 'rock'; gap = R.rockGap;
        // as tall as the land stands 5 m behind the face (shape_land.mjs raises the land there to meet its top)
        h = Math.max(3, Math.min(25, rel(gap + 5)));
      } else if (r25 > R.bank.at25) {
        gap = R.look.find((t) => rel(t) > R.bank.toe) ?? 25;
        kind = q.section === 'river' ? 'terrace' : 'outcrop';
        gap = Math.min(gap, 7.5);                          // (Dec 21: never far off across bare ground)
        h = Math.max(1.2, Math.min(4, rel(gap + 8) - rel(gap)));
      } else if (r25 < -2.5 || r40 < -5) {
        gap = R.falls[0] + (R.falls[1] - R.falls[0]) * noise; kind = 'boulders';
      } else {
        gap = R.open[0] + (R.open[1] - R.open[0]) * noise;
        kind = q.section === 'river' ? 'terrace' : within(q.s, STRETCHES.summit) ? (noise < 0.5 ? 'pen' : 'boulders') : (noise < 0.6 ? 'forest' : 'boulders');
      }
      const sp = setPieceAt(q.s);
      if (sp && kind !== 'gabion' && kind !== 'rail' && kind !== 'parapet') {
        const g = Array.isArray(sp.gap) ? sp.gap[0] + (sp.gap[1] - sp.gap[0]) * noise : sp.gap;
        kind = sp.kind; h = 0; gap = Math.max(R.minGap - 0.4, Math.min(g, reach));
        if (riverStop && gap >= reach && sp.kind === 'forest') kind = 'riverbank';
        raw.push({ kind, off: hw + gap, h: BOUNDARY_H[kind], safe: hw + gap, fixed: true });
        continue;
      }
      if (q.section === 'mountain' && q.s >= MOUNTAIN.from && q.s < MOUNTAIN.to && !within(q.s, STRETCHES.summit) && !hairOut
          && kind !== 'retain' && !(kind === 'parapet' || kind === 'rail')) {
        const u = side * upS[i];
        const fallsAway = Math.max(r10, r15, rel(20), r25, rel(30)) < 1;   // no rise behind it at all, only a drop: no cut face over a drop
        const pondSide = side > 0 && q.s >= 1580 && q.s <= 1860;   // (Dec 21, his "I can't see the big pond": the slope toward it is opened up)
        if (!fallsAway && !pondSide && (u > MOUNTAIN.up || kind === 'rock' || r15 > 3)) {   // the mountain side (or land rising right there): a rock wall close in
          const g = MOUNTAIN.gap[0] + (MOUNTAIN.gap[1] - MOUNTAIN.gap[0]) * noise, n2 = hash(Math.floor(q.s / 47), side + 5);
          const hh = Math.max(MOUNTAIN.h[0], Math.min(MOUNTAIN.h[1], rel(g + 6) + 5 + 12 * n2));
          raw.push({ kind: 'rock', off: hw + g, h: hh, safe: hw + g, fixed: true }); continue;
        }
        if (u < -MOUNTAIN.up || r25 < -1 || fallsAway || pondSide) {                // the valley side: a rail or a stone parapet, turn about
          // (Dec 21) above the pond the valley side is always the open rail, so the water shows through
          const k2 = (q.s >= 1575 && q.s <= 1865) ? 'rail' : (Math.floor(q.s / MOUNTAIN.turn) + (side > 0 ? 0 : 1)) % 2 ? 'parapet' : 'rail';
          const g = k2 === 'rail' ? MOUNTAIN.railGap : MOUNTAIN.parapetGap;
          raw.push({ kind: k2, off: hw + g, h: BOUNDARY_H[k2], safe: hw + g, fixed: true, rise: Math.max(r10, r15, rel(20), r25, rel(30)) }); continue;
        }
      }
      if (kind !== 'gabion' && kind !== 'rail' && kind !== 'parapet' && kind !== 'rock' && kind !== 'retain') {
        if (gap > reach) { gap = Math.max(R.minGap, reach); if (riverStop) kind = 'riverbank'; }
        // the open ground ends where the land gets too steep to drive: the boundary stands at the top of a steep fall
        // or the foot of a steep rise, never with a slope you'd slide down or roll off inside it
        for (let t = 1; t + 0.5 <= gap; t += 0.5) {
          const sl = rel(t + 0.5) - rel(t - 0.5), [x, y] = pt(t);
          const grad = Math.hypot(height(x + 0.5, y) - height(x - 0.5, y), height(x, y + 0.5) - height(x, y - 0.5));
          if (grad > R.steep) {
            gap = Math.max(R.minGap, t - 0.5);
            if (sl < 0) kind = riverDist(...pt(t + 4)) < R.river + 6 ? 'riverbank' : 'boulders';
            break;
          }
        }
      }
      raw.push({ kind, off: hw + gap, h: h || BOUNDARY_H[kind], safe: hw + gap });
    }
    // tidy: runs too short to stand on their own take their neighbour's kind (and its depth); a rail or parapet is
    // never a stub: under `railMin` m it goes (the drop is too short to need one), under `railLen` m it is lengthened
    // Dec 21: on the mountain a rock wall is a long cliff or nothing: a stub of rock (with its land raised behind it)
    // stood up as a lone spike; under `rockMin` m it takes its neighbour's boundary instead
    // first the other way about: a short rail or parapet between two runs of rock, on land that rises behind it, is a
    // notch in one cliff, not a barrier of its own (the rock wall carries on across it)
    for (const [i0, len] of runsOf(raw)) {
      const before = raw[(i0 - 1 + n) % n], after = raw[(i0 + len) % n];
      if (len > MOUNTAIN.notch || before.kind !== 'rock' || after.kind !== 'rock' || P[i0].section !== 'mountain') continue;
      let rises = true; for (let k = 0; k < len; k++) if (!(raw[(i0 + k) % n].rise > 3)) rises = false;
      if (!rises) continue;
      for (let k = 0; k < len; k++) { const own = raw[(i0 + k) % n]; raw[(i0 + k) % n] = { ...before, safe: Math.min(own.safe ?? own.off, before.safe ?? before.off), off: Math.min(before.off, own.safe ?? own.off) }; }
    }
    for (let pass = 0; pass < 3; pass++) for (const [i0, len] of runsOf(raw)) {
      if (raw[i0].kind !== 'rock' || len >= MOUNTAIN.rockMin || P[i0].section !== 'mountain') continue;
      const before = raw[(i0 - 1 + n) % n], after = raw[(i0 + len) % n], nb = before.kind !== 'city' ? before : after;
      for (let k = 0; k < len; k++) { const own = raw[(i0 + k) % n]; raw[(i0 + k) % n] = { ...nb, safe: Math.min(own.safe ?? own.off, nb.safe ?? nb.off), off: Math.min(nb.off, own.safe ?? own.off) }; }
    }
    railRuns(raw, R.railMin, R.railLen);
    cleanRuns(raw, R.minRun);
    // depths move smoothly within a kind's run and across a change of kind (a diagonal wall, never a jump)
    // but never past the spot where that point's own land stops being drivable (its `safe` depth)
    const safe = raw.map((r) => r.safe ?? r.off);
    let off = smoothLoop(raw.map((r) => r.off), R.blend).map((v, i) => Math.min(v, safe[i]));
    off = smoothLoop(off, 3).map((v, i) => Math.min(v, safe[i]));
    const hh = smoothLoop(raw.map((r) => r.h), R.blend);
    // Dec 21: a rock wall's top is never a straight edge (it read as a cut box): it rises and falls with the rock's
    // own buttresses and notches, and each run of wall comes down to the ground over its last 14 m at both ends
    for (const [i0, len] of runsOf(raw)) {
      if (raw[i0].kind !== 'rock') continue;
      for (let k = 0; k < len; k++) {
        const i = (i0 + k) % n, e = Math.min(k, len - 1 - k), end = Math.min(1, e / 14), sE = end * end * (3 - 2 * end);
        const jag = 0.78 + 0.22 * Math.sin(P[i].s / 6.3 + side) + 0.14 * Math.sin(P[i].s / 2.1 + 3 * side) + 0.1 * (hash(Math.floor(P[i].s / 3.5), side + 11) - 0.5);
        hh[i] = Math.max(1.0, hh[i] * jag * (0.12 + 0.88 * sE));
      }
    }
    for (let i = 0; i < n; i++) {
      const r = raw[i];
      out[side][i] = r.kind === 'city' ? r : { kind: r.kind, off: Math.round(Math.max(P[i].width / 2 + 0.6, off[i]) * 100) / 100, h: Math.round(hh[i] * 100) / 100 };
    }
  }
  return out;
}

function smoothLoop(arr, w) {
  const n = arr.length, half = Math.floor(w / 2); let out = arr.slice();
  for (let pass = 0; pass < 2; pass++) {
    const src = out, res = new Array(n); let sum = 0;
    for (let k = -half; k <= half; k++) sum += src[(k + n) % n];
    for (let i = 0; i < n; i++) { res[i] = sum / (2 * half + 1); sum += src[(i + half + 1) % n] - src[(i - half + n) % n]; }
    out = res;
  }
  return out;
}
function runsOf(raw) {
  const n = raw.length, out = [];
  let start = raw.findIndex((r, i) => r.kind !== raw[(i - 1 + n) % n].kind);
  if (start < 0) return out;
  for (let c = 0; c < n;) { const i0 = (start + c) % n; let len = 1; while (len < n && raw[(i0 + len) % n].kind === raw[i0].kind) len++; out.push([i0, len]); c += len; }
  return out;
}
function railRuns(raw, min, want) {
  const n = raw.length, isRail = (r) => r.kind === 'rail' || r.kind === 'parapet';
  for (const [i0, len] of runsOf(raw)) {
    const r = raw[i0];
    if (!isRail(r)) continue;
    if (len < min) {
      const prev = raw[(i0 - 1 + n) % n];
      for (let k = 0; k < len; k++) { const own = raw[(i0 + k) % n]; raw[(i0 + k) % n] = { ...prev, safe: Math.min(own.safe ?? own.off, prev.safe ?? prev.off), off: Math.min(prev.off, own.safe ?? own.off) }; }
    } else if (len < want) {
      const add = Math.ceil((want - len) / 2);
      for (let k = 1; k <= add; k++) for (const j of [(i0 - k + n) % n, (i0 + len - 1 + k) % n]) {
        if (raw[j].kind === 'city' || raw[j].kind === 'gabion' || isRail(raw[j])) continue;
        raw[j] = { ...r, safe: r.off };
      }
    }
  }
}
function cleanRuns(raw, min) {
  const n = raw.length;
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;
    let start = raw.findIndex((r, i) => r.kind !== raw[(i - 1 + n) % n].kind);
    if (start < 0) return;
    for (let c = 0; c < n;) {
      const i0 = (start + c) % n; let len = 1;
      while (len < n && raw[(i0 + len) % n].kind === raw[i0].kind) len++;
      // the city's ends, rails over real drops and the ford's gabions are never swallowed
      const keep = ['city', 'rail', 'parapet', 'gabion'].includes(raw[i0].kind) || raw[i0].fixed;
      if (len < min && !keep) {
        const prev = raw[(i0 - 1 + n) % n], next = raw[(i0 + len) % n];
        const to = prev.kind !== 'city' ? prev : next;
        if (to.kind !== 'city') { for (let k = 0; k < len; k++) { const own = raw[(i0 + k) % n]; raw[(i0 + k) % n] = { ...to, safe: Math.min(own.safe ?? own.off, to.safe ?? to.off), off: Math.min(to.off, own.safe ?? own.off) }; } changed = true; }
      }
      c += len;
    }
    if (!changed) return;
  }
}

// ---------------------------------------------------------------- the saved plan
// Runs of one kind per side: [kind id, first point, last point], plus each point's depth and height at 0.05 m.
export function packPlan(plan, n) {
  const pack = {};
  for (const side of [1, -1]) {
    const runs = []; let cur = null;
    for (let i = 0; i < n; i++) {
      const k = BOUNDARY_KINDS.indexOf(plan[side][i].kind);
      if (!cur || cur[0] !== k) { cur = [k, i, i]; runs.push(cur); } else cur[2] = i;
    }
    pack[side > 0 ? 'L' : 'R'] = { runs, off: plan[side].map((r) => Math.round(r.off * 20)), h: plan[side].map((r) => Math.round(r.h * 20)) };
  }
  return pack;
}
export function unpackPlan(pack, n) {
  const plan = { 1: new Array(n), [-1]: new Array(n) };
  for (const side of [1, -1]) {
    const S = pack[side > 0 ? 'L' : 'R'];
    for (const [k, a, b] of S.runs) for (let i = a; i <= b; i++) plan[side][i] = { kind: BOUNDARY_KINDS[k], off: S.off[i] / 20, h: S.h[i] / 20 };
  }
  return plan;
}
