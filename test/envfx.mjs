// The environment effects' logic (envfx_sim.js, drawn by envfx.js): prayer flags, pigeons, far birds, leaves and
// litter, rock slides. Effects only: they read the car and the shared wind (wind.js) and never change the driving.
//   node test/envfx.mjs        (part of node test/all.mjs)
// wind.js imports three.js for its shader uniforms; Node gets the game's own copy (vendor/) for the bare 'three'.
import { register } from 'node:module';
import fs from 'node:fs';
const sideWall = (q, side) => (side > 0 ? (q.wallL ?? q.wall) : (q.wallR ?? q.wall));   // the wall line on one side (front yards)
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true };
  return n(s, c); }`));
const { createWind, updateWind, windAt } = await import('../wind.js');
const { makeTrack } = await import('../track.js');
const { housePlan } = await import('../houses.js');
const { buildTrackMesh } = await import('../trackmesh.js');
const { loadWorld } = await import('./world.mjs');
const { ENVFX, createEnvSim, placeFlags, gustAt, flagLift, IDLE, TAKEOFF } = await import('../envfx_sim.js');

let fails = 0;
function check(name, ok, detail) { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }

const track = makeTrack(), P = track.points, n = P.length, L = track.length;
const before = JSON.stringify(P);
const lw = await loadWorld(track);
const heightAt = lw ? lw.world.heightAt : buildTrackMesh(track).terrain.heightAt;
const kit = JSON.parse(fs.readFileSync(new URL('houses/houses.json', root)));
const houses = { plan: housePlan(track, kit), kit };
const T = Object.fromEntries(track.turns.map((t) => [t.name.split(' ')[0], t.s]));
const at = (s) => P[((Math.round(s) % n) + n) % n];
const roadH = (q, d) => q.h - d * Math.tan(q.bank);
const nearestI = (x, y) => { let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
// the car on the centre line at s, going forward at v (m/s)
const carAt = (s, v) => { const q = at(s); return { x: q.x, y: q.y, z: q.h + 0.55, vx: v * Math.cos(q.heading), vy: v * Math.sin(q.heading), speed: v, yaw: q.heading, length: 4.5, width: 1.8 }; };
const camBehind = (s) => { const q = at(s - 7); return { x: q.x, y: q.y, z: q.h + 2.8 }; };
const sim = (seed = 1, extra = {}) => { const wind = createWind(); return { wind, S: createEnvSim({ track, heightAt, houses, wind, windAt, seed, ...extra }) }; };

// 1. prayer flags: across the city streets only, high enough, the Tibetan order
{
  const { strings, flags } = placeFlags(track, houses, 1);
  let low = Infinity, notCity = 0, order = 0;
  for (const f of flags) {
    const i = nearestI(f.x, f.y), q = P[i];
    if (q.section !== 'city') notCity++;
    const d = -(f.x - q.x) * Math.sin(q.heading) + (f.y - q.y) * Math.cos(q.heading);
    if (Math.abs(d) <= q.wall) low = Math.min(low, f.z - ENVFX.flag.h - roadH(q, d));
  }
  // each flag's colour is its own of the five, faded a little, and the next flag on the string is the next colour
  let worstCol = 0;
  for (const f of flags) { const base = ENVFX.flag.colours[f.ci]; worstCol = Math.max(worstCol, ...base.map((v, k) => Math.abs(v - f.col[k]))); }
  for (let k = 1; k < flags.length; k++) if (flags[k].string === flags[k - 1].string && flags[k].ci !== (flags[k - 1].ci + 1) % 5) order++;
  const spacing = strings.filter((s) => s.clear !== undefined).length;
  check('Prayer flags hang across the city streets only, never lower than 4 m above the road', flags.length > 300 && notCity === 0 && low >= ENVFX.flag.minClear,
    `${strings.length} strings (${spacing} checked), ${flags.length} flags, lowest flag edge ${low.toFixed(2)} m above the road, ${notCity} outside the city`);
  check('Prayer flags keep the Tibetan colour order (blue, white, red, green, yellow) along each string', order === 0 && worstCol < 0.2, `${order} out of order, colours faded at most ${worstCol.toFixed(2)} from the five`);
  const none = placeFlags(track, null, 1);
  check('No houses (?houses=off): no flags, nothing breaks', none.flags.length === 0 && none.strings.length === 0, `${none.flags.length} flags`);
}

// 2. the flags' gust: none when the car is far, strongest as it passes, gone again behind it
{
  const { flags } = placeFlags(track, houses, 1);
  // a flag over the middle of a straight-ish street, and the track point under it
  const f = flags.map((f) => ({ f, i: nearestI(f.x, f.y) })).find(({ f, i }) => Math.hypot(f.x - P[i].x, f.y - P[i].y) < 1.5 && P[i].section === 'city' && Math.abs(P[i].k) < 0.01);
  const w = createWind(), s0 = P[f.i].s, rows = [];
  for (let ds = -120; ds <= 120; ds += 0.5) { updateWind(w, 0.02, [carAt(s0 + ds, 25)]); rows.push({ ds, g: gustAt(windAt, w, f.f.x, f.f.y, f.f.z) }); }
  const far = Math.max(...rows.filter((r) => Math.abs(r.ds) > 40).map((r) => r.g)), peak = rows.reduce((a, b) => (b.g > a.g ? b : a));
  check('Flag gust: none when the car is far, strongest as it passes (within 2 car lengths), gone 40 m behind it', far < 1e-9 && peak.g > 1 && Math.abs(peak.ds) <= 9,
    `at 90 km/h: ${far.toFixed(3)} m/s 40+ m away, peak ${peak.g.toFixed(1)} m/s with the car ${peak.ds.toFixed(1)} m from the flag`);
  check('Flags swing up gently in the breeze, strongly but capped in a car\'s gust (never cartoon-strong)',
    flagLift(2.2) < 0.45 && flagLift(15) > 0.9 && flagLift(60) <= ENVFX.flag.maxLift && flagLift(-15) < -0.9,
    `2.2 m/s: ${(flagLift(2.2) * 57.3).toFixed(0)} deg, 15 m/s: ${(flagLift(15) * 57.3).toFixed(0)} deg, most ${(ENVFX.flag.maxLift * 57.3).toFixed(0)} deg`);
}

// 3. pigeons: time to reach them decides when they fly
{
  const runApproach = (v) => {
    const { wind, S } = sim(3);
    let s = T.T18 - 220;
    for (let t = 0; t < 400 / v && S.firstAlert == null; t += 1 / 60) { s += v / 60; const c = carAt(s, v); updateWind(wind, 1 / 60, [c]); S.step(1 / 60, camBehind(s), c); }
    return S.firstAlert;
  };
  const d8 = runApproach(8), d15 = runApproach(15), d30 = runApproach(30);
  check('Pigeons take off earlier (further away) for a faster car: the time-to-reach rule', d8 < d15 && d15 < d30 && d8 >= 6 && d8 < 25 && d30 > 40,
    `first bird alerted with the car ${d8.toFixed(1)} m away at 8 m/s, ${d15.toFixed(1)} m at 15 m/s, ${d30.toFixed(1)} m at 30 m/s`);
  // a parked car 10 m from the nearest pigeon doesn't scare them (they walk about, so never nearer than 6 m); 4.5 m does
  const parked = (dist) => {
    const { wind, S } = sim(3), b = S.pigeons[0], q = P[nearestI(b.x, b.y)];
    // along the street from bird 0, on the side away from the others, until the nearest bird is `dist` away
    let c = null;
    for (const sg of [1, -1]) for (let a = 0; a < 80 && !c; a += 0.25) {
      const x = b.x + sg * a * Math.cos(q.heading), y = b.y + sg * a * Math.sin(q.heading);
      const near = Math.min(...S.pigeons.map((o) => Math.hypot(o.x - x, o.y - y)));
      if (Math.abs(near - dist) < 0.2 && S.pigeons.every((o) => Math.hypot(o.hx - x, o.hy - y) >= dist - 0.2)) c = { x, y, z: b.z + 0.55, vx: 0, vy: 0, speed: 0, yaw: q.heading };
    }
    for (let t = 0; t < 10; t += 1 / 60) { updateWind(wind, 1 / 60, [c]); S.step(1 / 60, { x: c.x - 7, y: c.y, z: c.z + 2 }, c); }
    return S.firstAlert != null;
  };
  const p10 = parked(10), p45 = parked(4.5);
  check('A parked car only scares the pigeons from closer than 6 m', !p10 && p45, `nearest bird 10 m away: ${p10 ? 'flew' : 'stayed'}, 4.5 m away: ${p45 ? 'flew' : 'stayed'}`);
}

// 4. pigeons go up to rooftop height, stay up while the car is near, land again once it has gone
{
  const { wind, S } = sim(5);
  const sq = S.pigeonCentre.h;
  let s = T.T18 - 150, maxUp = 0, heights = [], landedEarly = 0;
  // drive in at 15 m/s, stop in the square for 25 s, then drive on round the lap
  for (let t = 0; t < 120; t += 1 / 60) {
    const v = t < 10 ? 15 : t < 35 ? 0 : 20;
    s += v / 60; const c = carAt(s, v); updateWind(wind, 1 / 60, [c]); S.step(1 / 60, camBehind(s), c);
    for (const b of S.pigeons) if (b.state >= TAKEOFF) { maxUp = Math.max(maxUp, b.z - sq); if (b.timer > 4 && b.state !== 4) heights.push(b.z - sq); }
    // while the car waits, no bird lands within 40 m of it
    if (t > 12 && t < 35) { const c0 = carAt(s, 0); for (const b of S.pigeons) if (b.state === IDLE && b.timer < 0.05 && S.counts.takeoffs && Math.hypot(b.x - c0.x, b.y - c0.y) <= ENVFX.pigeon.landClear && b.flew) landedEarly++; }
    for (const b of S.pigeons) if (b.state >= TAKEOFF) b.flew = true;
  }
  heights.sort((a, b) => a - b);
  const med = heights[Math.floor(heights.length / 2)] || 0, idle = S.pigeons.filter((b) => b.state === IDLE).length;
  const onGround = S.pigeons.every((b) => b.state !== IDLE || Math.abs(b.z - S.ground.at(b.x, b.y).h) < 0.05);
  check('Pigeons climb to rooftop height and wheel there while the car is near', S.counts.takeoffs >= S.pigeons.length * 0.8 && med >= 9 && med <= 20 && maxUp < 26 && landedEarly === 0,
    `${S.counts.takeoffs} take-offs of ${S.pigeons.length}, flying at ${med.toFixed(1)} m above the square (highest ${maxUp.toFixed(1)} m), ${landedEarly} landed within 40 m of the waiting car`);
  check('Pigeons land back on the square once the car has gone (6-20 s, car over 40 m away)', idle === S.pigeons.length && onGround && S.counts.landings >= S.counts.takeoffs * 0.8,
    `${idle} of ${S.pigeons.length} back on the ground after the car left, ${S.counts.landings} landings`);
}

// 5. leaves and litter: capped, near the camera only, in the city (no trees given), kicked by the car, caps on speed
{
  const { wind, S } = sim(7);
  let s = 3000, worstFar = 0, worstOut = 0, notCity = 0, over = 0, maxH = 0, maxUp = 0, ms = 0, frames = 0, worstFrame = 0;
  const v = 55;     // 200 km/h, a whole lap and on into the city's alley (T16)
  for (let t = 0; s < 3000 + L + (T.T16 - 3000); t += 1 / 60) {
    s += v / 60; const c = carAt(s, v), cam = camBehind(s);
    updateWind(wind, 1 / 60, [c]);
    const t0 = performance.now(); S.step(1 / 60, cam, c); const e = performance.now() - t0; if (t > 1) { ms += e; frames++; worstFrame = Math.max(worstFrame, e); }
    let live = 0;
    for (const Lf of S.leaves) {
      if (!Lf.live) continue; live++;
      if (!Lf.flying) worstFar = Math.max(worstFar, Math.hypot(Lf.x - cam.x, Lf.y - cam.y));
      if (Lf.flying) { maxH = Math.max(maxH, Math.hypot(Lf.vx, Lf.vy)); maxUp = Math.max(maxUp, Lf.vz); }
    }
    if (live > ENVFX.leaf.pool) over++;
    if (Math.floor(t * 60) % 30 === 0) for (const Lf of S.leaves) if (Lf.live && !Lf.flying && !Lf.fromTree) { const q = P[nearestI(Lf.x, Lf.y)]; if (Lf.section !== 'city') notCity++;
      const d = -(Lf.x - q.x) * Math.sin(q.heading) + (Lf.y - q.y) * Math.cos(q.heading); worstOut = Math.max(worstOut, Math.abs(d) - sideWall(q, Math.sign(d) || 1)); }
  }
  check('Leaves and litter: never more than the pool, lying only within ~60 m of the camera', over === 0 && worstFar <= ENVFX.leaf.recycle + 12,
    `pool ${ENVFX.leaf.pool}, farthest lying leaf ${worstFar.toFixed(1)} m from the camera over a lap at 200 km/h`);
  check('Leaves lie only in the city when there are no trees, between the walls', notCity === 0 && worstOut <= 0.05, `${notCity} outside the city, furthest ${worstOut.toFixed(2)} m past a wall line`);
  check('The car\'s air kicks leaves up, speeds capped at 200 km/h', S.counts.kicked > 20 && maxH <= ENVFX.leaf.maxH + 1e-9 && maxUp <= ENVFX.leaf.maxUp + 1e-9,
    `${S.counts.kicked} kicked up, fastest ${maxH.toFixed(1)} m/s sideways, ${maxUp.toFixed(1)} m/s up`);
  check('Light: the environment effects\' logic costs under 1 ms a frame on average (aim 0.3 ms)', ms / frames < 1.0, `${(ms / frames).toFixed(3)} ms average, slowest ${worstFrame.toFixed(2)} ms (Node)`);
}

// 5b. a car hugging the gutter at 60 km/h kicks the leaves there; once it has gone they all lie on the road again
{
  const { wind, S } = sim(7);
  let s = T.T16 - 60;
  const kerb = (s) => { const q = at(s), d = -(q.width / 2 - 1.1); return { x: q.x - Math.sin(q.heading) * d, y: q.y + Math.cos(q.heading) * d, z: q.h + 0.55, vx: 16.7 * Math.cos(q.heading), vy: 16.7 * Math.sin(q.heading) }; };
  const cam = camBehind(T.T16 - 20);
  for (let t = 0; t < 1; t += 1 / 60) { updateWind(wind, 1 / 60, []); S.step(1 / 60, cam, null); }   // leaves laid round the camera first
  for (let t = 0; t < 5; t += 1 / 60) { s += 16.7 / 60; const c = kerb(s); updateWind(wind, 1 / 60, [c]); S.step(1 / 60, cam, c); }
  const kickedNow = S.leaves.filter((Lf) => Lf.kicks > 0).length;
  for (let t = 0; t < 30; t += 1 / 60) { updateWind(wind, 1 / 60, []); S.step(1 / 60, cam, null); }
  const flying = S.leaves.filter((Lf) => Lf.flying).length, kicked = S.leaves.filter((Lf) => Lf.live && Lf.kicks > 0);
  const off = Math.max(...kicked.map((Lf) => Math.abs(Lf.z - S.ground.at(Lf.x, Lf.y).h)));
  check('Kicked leaves settle back on the road surface once the car has gone', kickedNow >= 5 && kicked.length >= 5 && flying === 0 && off < 0.02,
    `${kickedNow} kicked by a car along the gutter at 60 km/h, ${flying} still flying 30 s later, ${kicked.length} lying, furthest ${(off * 100).toFixed(1)} cm off the ground`);
}

// 6. falling leaves: only from trees near the camera, now and then
{
  const tree = { x: at(2000).x + 12, y: at(2000).y, top: at(2000).h + 9, h: 8, r: 4 };
  const { wind, S } = sim(9, { treesNear: (x, y, r) => (Math.hypot(tree.x - x, tree.y - y) < r ? [tree] : []) });
  for (let t = 0; t < 60; t += 1 / 30) { updateWind(wind, 1 / 30, []); S.step(1 / 30, camBehind(2000), null); }
  const fell = S.counts.fallen;
  const { wind: w2, S: S2 } = sim(9, { treesNear: (x, y, r) => (Math.hypot(tree.x - x, tree.y - y) < r ? [tree] : []) });
  for (let t = 0; t < 60; t += 1 / 30) { updateWind(w2, 1 / 30, []); S2.step(1 / 30, camBehind(3300), null); }
  check('Falling leaves: a slow trickle from trees near the camera, none from trees far away', fell >= 0.45 * 60 / ENVFX.leaf.fallEvery && fell <= 2.1 * 60 / ENVFX.leaf.fallEvery && S2.counts.fallen === 0,
    `${fell} leaves fell in 60 s under a tree by the road, ${S2.counts.fallen} with the tree out of reach`);
}

// 7. rock slides: only at their spots, rare, only when seen and far, never near the road
{
  const puffs = [];
  const { wind, S } = sim(11, { puff: (x, y, z, o) => puffs.push({ x, y, z, ...o }) });
  const spots = S.spots;
  const okSpots = spots.every((p) => { let b = Infinity; for (const q of P) b = Math.min(b, Math.hypot(q.x - p.x, q.y - p.y)); return b >= ENVFX.rock.dist[0] - 5 && b <= ENVFX.rock.dist[1] + 5; });
  const cam = camBehind(T.T9);
  const slidesAt = []; let worstRoad = Infinity, far = 0, lastN = 0;
  for (let t = 0; t < 1800; t += 0.1) {
    updateWind(wind, 0.1, []); S.step(0.1, cam, null, () => true);
    if (S.counts.slides > lastN) { lastN = S.counts.slides; slidesAt.push(S.counts.lastSlide); }
    for (const r of S.rocks) { worstRoad = Math.min(worstRoad, S.trackDist(r.x, r.y)); if (Math.hypot(r.x - r.spot.x, r.y - r.spot.y) > 400) far++; }
  }
  const atSpot = slidesAt.every((e) => spots.some((p) => Math.hypot(p.x - e.x, p.y - e.y) < 1e-6));
  const sizes = puffs.map((p) => p.size);
  check('Rock slides: 4-6 spots on steep far slopes 150-800 m from the track', spots.length >= ENVFX.rock.spots[0] && spots.length <= ENVFX.rock.spots[1] && okSpots && spots.every((p) => p.slope >= ENVFX.rock.minSlope),
    `${spots.length} spots, ${spots.map((p) => `${p.slope.toFixed(0)} deg at ${p.dist.toFixed(0)} m`).join(', ')}`);
  check('Rock slides happen only at their spots and rarely (one every 60-120 s), or never when they are off (Dec 21)', ENVFX.rock.on ? atSpot && slidesAt.length >= 14 && slidesAt.length <= 31 : slidesAt.length === 0,
    `${slidesAt.length} slides in 30 minutes, all at a spot: ${atSpot}`);
  check('Rocks stay well off the road and near their slope; each hard landing makes a 3-8 m dust cloud', !ENVFX.rock.on || worstRoad > ENVFX.rock.keepOff && far === 0 && puffs.length > slidesAt.length && Math.min(...sizes) >= 3 && Math.max(...sizes) <= 8 || !ENVFX.rock.on,
    `closest rock ${worstRoad.toFixed(0)} m from the road, ${puffs.length} dust puffs (${Math.min(...sizes).toFixed(1)}-${Math.max(...sizes).toFixed(1)} m)`);
  const { wind: w2, S: S2 } = sim(11, { puff: () => {} });
  for (let t = 0; t < 600; t += 0.1) { updateWind(w2, 0.1, []); S2.step(0.1, cam, null, () => false); }
  const { wind: w3, S: S3 } = sim(11, { puff: () => {} }), sp = S3.spots[0];
  for (let t = 0; t < 600; t += 0.1) { updateWind(w3, 0.1, []); S3.step(0.1, { x: sp.x + 20, y: sp.y, z: sp.z + 2 }, null, (x, y) => Math.hypot(x - sp.x, y - sp.y) < 1); }
  check('No rock slide out of view or right next to the camera', S2.counts.slides === 0 && S3.counts.slides === 0, `out of view: ${S2.counts.slides}, only spot in view 20 m away: ${S3.counts.slides} in 10 minutes`);
}

// 8. same seed, same effects (pictures comparable between versions); another seed, other effects
{
  const run = (seed) => {
    const { wind, S } = sim(seed, { puff: () => {} });
    let s = T.T18 - 150;
    for (let t = 0; t < 40; t += 1 / 60) { s += 18 / 60; const c = carAt(s, 18); updateWind(wind, 1 / 60, [c]); S.step(1 / 60, camBehind(s), c, () => true); }
    const r = (v) => Math.round(v * 1e6) / 1e6;
    return JSON.stringify({ p: S.pigeons.map((b) => [b.state, r(b.x), r(b.y), r(b.z)]), l: S.leaves.map((Lf) => [Lf.live, r(Lf.x), r(Lf.y), r(Lf.z)]), b: S.birds.map((b) => [r(b.x), r(b.y)]), c: S.counts, k: S.rocks.length });
  };
  const a = run(1), b = run(1), c = run(2);
  check('Same seed, same effects; another seed, other effects', a === b && a !== c, `${a.length} characters of state compared`);
}

// 9. effects only: nothing is written to the track, the car or the wind's cars
{
  const { wind, S } = sim(1, { puff: () => {} });
  let s = T.T18 - 100, changed = 0;
  for (let t = 0; t < 20; t += 1 / 60) {
    s += 20 / 60; const c = carAt(s, 20), copy = JSON.stringify(c); updateWind(wind, 1 / 60, [c]); const wc = JSON.stringify(wind.cars);
    S.step(1 / 60, camBehind(s), c, () => true);
    if (JSON.stringify(c) !== copy || JSON.stringify(wind.cars) !== wc) changed++;
  }
  check('Effects never change the driving: the track, the car and the wind are left as they were', JSON.stringify(P) === before && changed === 0, `${changed} frames changed the car or the wind`);
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
