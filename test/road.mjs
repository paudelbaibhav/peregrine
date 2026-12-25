// Layer 5, the road's look (road.js): what you see must match what you drive. Run from the game folder:
//   node test/road.mjs        (part of node test/all.mjs)
// The road layer only paints and dresses the road; these cases make sure it never disagrees with track.js.
import { makeTrack, locate, groundAt, BRIDGE } from '../track.js';
import { BASE } from '../trackmesh.js';
import { roadPlan, buildRoadSurface, buildEdges, PROFILES, POST, HAIRPINS, BANNER_FOR, GREY_KINDS, wallFacePoint, FORD_OPEN } from '../road.js';
import { loadWorld } from './world.mjs';
import { computeSigns } from '../signs.js';
import { isRockWall } from '../rockwall.js';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));   // the wall line on one side (front yards)

let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
const track = makeTrack(), P = track.points, n = P.length;
const KEYS = ['h', 'bank', 'width', 'wall', 'wallH', 'grip', 'slip', 'slide', 'roll', 'bumps', 'surface', 'section'];
const before = JSON.stringify(P.map((p) => KEYS.map((k) => p[k])));
const W = await loadWorld(track);
const heightAt = W ? W.world.heightAt : null;
const plan = roadPlan(track, heightAt);
const S = buildRoadSurface(track, plan), E = buildEdges(track, plan);

// points at least 20 m from any change of surface (inside the 15 m grip blend the paint blends too)
const steady = (i) => { for (let k = -20; k <= 20; k++) if (P[(i + k + n) % n].surface !== P[i].surface) return false; return true; };

// (where another road leaves the lap its edge stands open: net.js; what stands there then is looked at in test/net.mjs)
const open = (i, sgn) => [-1, 0, 1].some((k) => { const q = P[(i + k + n) % n]; return sgn > 0 ? q.openL : q.openR; });
// 90. the painted surface is the driven surface
{
  const paint = (i) => { const w = plan.w, v = { asphalt: w.asphalt[i], brick: w.herringbone[i], slabs: w.slabs[i], gravel: w.gravel[i] }; return Object.keys(v).reduce((a, b) => (v[b] > v[a] ? b : a)); };
  let bad = 0, tried = 0;
  for (let i = 0; i < n; i++) if (steady(i)) { tried++; if (paint(i) !== P[i].surface || Math.max(plan.w.asphalt[i], plan.w.herringbone[i], plan.w.slabs[i], plan.w.gravel[i]) < 0.98) bad++; }
  check('the painted surface is the surface you drive on (brick, slabs, gravel and asphalt)', bad === 0, `${tried} points away from changes, ${bad} wrong`);
}
// 91. yellow lines only on asphalt (the painter multiplies the paint by the asphalt weight)
{
  let bad = 0;
  for (let i = 0; i < n; i++) if (steady(i) && P[i].surface !== 'asphalt' && plan.w.asphalt[i] > 0.01) bad++;
  check('no road lines on brick, slabs or gravel', bad === 0, `${bad} points with asphalt paint off the asphalt`);
}
// 92. the painted road is where the car drives: road columns at the road's own height
{
  let worst = 0;
  for (let r = 0; r < n; r += 7) {
    const row = r * 13;                       // 13 columns per row (road.js)
    for (let c = 3; c <= 9; c++) {
      const v = row + c, x = S.pos[3 * v], h = S.pos[3 * v + 1] + BASE, y = -S.pos[3 * v + 2];
      const loc = locate(track, x, y, r), g = groundAt(track, loc);
      worst = Math.max(worst, Math.abs(g.height - h));
    }
  }
  check('the painted road sits exactly on the driven road', worst < 0.01, `worst ${(worst * 100).toFixed(2)} cm apart`);
}
// 93. every barrier face stands on the physics' wall line
{
  // (the platform's face is laid in brick on the same line, citywalls.js: test/citywalls.mjs 501)
  const fronts = Object.entries(PROFILES).every(([k, prof]) => (prof[0][0][0] === 0 || k === 'platform') && prof.flat().every(([o, u]) => o >= 0 || u > 1.5));
  let worst = 0;
  for (let i = 0; i < n; i += 3) for (const sgn of [1, -1]) {
    if (track.home && sgn === track.home.side && Math.abs(i - track.home.i) < 9) continue; if (open(i, sgn)) continue;      // (the home's gate stands open there: test/home.mjs)
    const f = wallFacePoint(track, i, sgn), loc = locate(track, f.x, f.y, i), g = groundAt(track, loc);
    if (loc.road) continue;      // (the wedge where another road comes in: past the edge it is that road's ground)
    worst = Math.max(worst, Math.abs(Math.abs(loc.d) - sideWall(g, sgn)));
  }
  check('what you hit is what you see: every edge face is on the wall line', fronts && worst < 0.02,
    `${fronts ? 'all profiles start on the line, nothing pokes toward the road below 1.5 m' : 'a profile pokes toward the road'}; worst ${(worst * 100).toFixed(2)} cm off`);
}
// 94. no gaps: something solid to see wherever the wall line runs
{
  const gaps = [1, -1].map((s) => E.cover[s].reduce((a, v, i) => a + (v || open(i, s) ? 0 : 1), 0));
  check('no gap in the edges, both sides, whole lap', gaps[0] === 0 && gaps[1] === 0, `left ${gaps[0]}, right ${gaps[1]} points uncovered`);
}
// 95. rail posts stand behind the rail, never on the road side
{
  let worst = Infinity;
  for (const p of E.posts) { const x = p.x, y = -p.z, loc = locate(track, x, y), g = groundAt(track, loc); worst = Math.min(worst, Math.abs(loc.d) - POST.size / 2 - sideWall(g, Math.sign(loc.d) || 1)); }
  check('rail posts stand behind the rail', E.posts.length > 200 && worst > 0.05, `${E.posts.length} posts, nearest post edge ${(worst * 100).toFixed(0)} cm behind the line`);
}
// 96. the right barrier in the right place (Dec 21, the whole-map plan: the land decides the boundary, edges.js)
{
  const bad = [];
  for (const name of HAIRPINS) {
    const pts = P.map((q, i) => i).filter((i) => P[i].turn === name);
    const out = P[pts[0]].k > 0 ? plan.rightWas : plan.leftWas;
    if (!pts.every((i) => out[i] === 'parapet')) bad.push(name + ' outside');
  }
  const real = new Set(['rail', 'retain', 'parapet', 'gabion', 'drystone', 'fence', ...GREY_KINDS]);   // (fence: the wooden fences by the city gates, Dec 21)
  for (let i = 0; i < n; i++) for (const side of [plan.leftWas, plan.rightWas]) if (P[i].section !== 'city' && !real.has(side[i])) { bad.push(`${side[i]} in the ${P[i].section} at ${i}`); break; }
  let wallOverDrop = 0;
  if (heightAt) for (let i = 0; i < n; i++) for (const sgn of [1, -1]) {
    const q = P[i]; if (q.section !== 'mountain') continue;
    // (Dec 21: a face backed by a ridge, the land rising behind it before it falls away, is no cut face over a drop:
    // the land's highest point 5-25 m behind the wall decides)
    const w = sideWall(q, sgn); let top = -Infinity;
    for (let t = 5; t <= 25; t += 2.5) { const d = sgn * (w + t); top = Math.max(top, heightAt(q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d)); }
    const fall = q.h - sgn * q.wall * Math.tan(q.bank) - top, k = (sgn > 0 ? plan.leftWas : plan.rightWas)[i];
    if (fall > 5 && (k === 'retain' || k === 'rock')) wallOverDrop++;
  }
  check('hairpin parapets outside, a real boundary everywhere else, no cut face over a drop', bad.length === 0 && wallOverDrop === 0,
    bad.length ? bad.slice(0, 3).join('; ') : `parapets round ${HAIRPINS.length} hairpins, ${wallOverDrop} cut faces over a drop${heightAt ? '' : ' (no terrain bake: drop check skipped)'}`);
}
// 96b. Dec 21: the banners are gone; what stands at each edge outside the city is what the boundary plan says
// (the mountain's rock walls are their own mesh now, rockwall.js, so the grey 'rock' kind need not be drawn here)
{
  let wrong = 0, banners = 0, bridgePts = 0;
  for (let i = 0; i < n; i++) for (const [now, sgn] of [[plan.left, 1], [plan.right, -1]]) {
    if (now[i] === 'banner') banners++;
    const want = sgn > 0 ? P[i].edgeL : P[i].edgeR;
    if (now[i] === 'bridge') { bridgePts++; continue; }   // the old bridge's own railing at the river (waterbridge.js)
    if (P[i].section !== 'city' && now[i] !== want && !open(i, sgn)) wrong++;
  }
  const kinds = new Set(E.kind);
  check('no banners: each edge outside the city is what the boundary plan puts there (the old bridge\'s railing at the river)', wrong === 0 && banners === 0 && !kinds.has(6) && !kinds.has(8) && kinds.has(0) && kinds.size > 3 && bridgePts === 2 * (2 * (FORD_OPEN.half + 1) + 1),
    `${banners} banner points, ${wrong} edge points not as planned, ${bridgePts} points of bridge railing; ${[...kinds].filter((k) => k >= 10).length} grey kinds drawn`);
}
// 96c. Dec 21 (his drive: signs inside the mountain rock): no sign stands where a rock wall's face is, on its side,
// within 4 m along the road either way
{
  const bad = computeSigns(track).filter((g) => { for (let o = -4; o <= 4; o++) if (isRockWall(P[(g.i + o + n) % n], g.side ?? 1)) return true; return false; });
  check('no sign stands inside a rock wall', bad.length === 0, `${computeSigns(track).length} signs, ${bad.length} in rock${bad.length ? ' (' + bad.map((g) => g.turn).join(', ') + ')' : ''}`);
}
// 97. the road layer changes nothing about how the road drives
check('painting the road changes nothing in the physics', JSON.stringify(P.map((p) => KEYS.map((k) => p[k]))) === before, 'track.js numbers identical before and after');
// 98. the layer stays light: triangles and draw calls
{
  const tris = S.idx.length / 3 + E.idx.length / 3 + E.posts.length * 12;
  const km = (track.length + (track.net ? track.net.roads.reduce((t, R) => t + R.length, 0) : 0)) / 1000; check('the road layer is light enough for a laptop', tris < (track.net ? 15000 * km : 350000), `${(tris / 1000).toFixed(0)}k triangles for all ${km.toFixed(0)} km of road, ${(tris / km / 1000).toFixed(0)}k a km`);      // (drawn in squares: only what is near)
}
process.exit(fails ? 1 : 0);
