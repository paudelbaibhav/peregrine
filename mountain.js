// Dec 21 (his drive, the mountain road): what dresses the new rock walls above the road (edges.js MOUNTAIN, shaped by
// tools/edges/shape_land.mjs): rock pillars standing out of the slope now and then, and one small old landslide on the
// climb after the river: a fan of fallen boulders and stones on the slope above the wall, the biggest lowest down,
// never past the wall (the road stays clear). His scanned boulders (edges/rocks), drawn by the rock kit like the
// stones round the water. Returns pieces as edgekit.js placeKit does: { model, x, y, z (foot, sunk), yaw, sx, sy, sz }.
import { MOUNTAIN } from './edges.js';

export const MOUNTAIN_ROCKS = { pillarEvery: [45, 90], pillarH: [6, 11], slide: { on: false, from: 1560, to: 2100, width: 26, depth: 42, n: 46 } };

export function mountainRocks(track, rocks, height) {
  const P = track.points, n = P.length, out = [];
  const boulders = Object.entries(rocks).filter(([, r]) => r.kind === 'boulder');
  if (!boulders.length) return out;
  let k = 0;
  const rnd = (a, b) => { const x = Math.sin(++k * 91.7 + 12.3) * 43758.5453; return a + (b - a) * (x - Math.floor(x)); };
  const at = (q, side, t) => { const d = side * ((side > 0 ? q.wallL : q.wallR) + t); return [q.x - Math.sin(q.heading) * d, q.y + Math.cos(q.heading) * d]; };
  const put = (x, y, H, wide, sink = 0.22) => {
    const [name, r] = boulders[Math.floor(rnd(0, boulders.length - 1e-9))];
    const sz = H / (r.size[2] * (1 - sink)), sx = wide / r.size[0];
    if (track.net && track.net.roadGap(x, y) < wide * 0.6 + 3) return;      // (never on or beside another road)
    out.push({ model: name, x, y, z: height(x, y) - sink * r.size[2] * sz, yaw: rnd(0, Math.PI * 2), sx, sy: sx * rnd(0.8, 1.2), sz });
  };
  const wallSide = (q) => (q.edgeL === 'rock' ? 1 : q.edgeR === 'rock' ? -1 : 0);
  const onM = (q) => q.section === 'mountain' && q.s >= MOUNTAIN.from && q.s < MOUNTAIN.to;
  // pillars: tall stones standing out of the slope a few metres behind the wall
  for (let i = 0, next = 0; i < n; i++) {
    const q = P[i]; if (!onM(q) || q.s < next) continue;
    const sd = wallSide(q); if (!sd) continue;
    // (his look, Dec 21: tall thin stones read as pointed prisms) broad, low outcrops instead, half in the slope
    const [x, y] = at(q, sd, rnd(9, 16)), H = rnd(2.2, 4.0);
    put(x, y, H, H * rnd(1.4, 2.0), 0.4);
    if (rnd(0, 1) < 0.6) { const [x2, y2] = at(q, sd, rnd(10, 18)); put(x2 + rnd(-3, 3), y2 + rnd(-3, 3), rnd(1.2, 2.2), rnd(2.0, 3.2), 0.35); }
    next = q.s + rnd(...MOUNTAIN_ROCKS.pillarEvery);
  }
  // Dec 21 (his drive: "the second half of the mountain is plain ground with nothing to see"): along the whole
  // mountain, the summit too, where no rock wall stands: clusters of weathered outcrops and boulders in the slope on
  // either side, a big one with smaller ones round it, further down where the land falls away, never in front of a
  // boundary of any road
  {
    const H = 20, grid = new Map();
    P.forEach((q, k) => { const key = Math.floor(q.x / H) + ',' + Math.floor(q.y / H); (grid.get(key) || grid.set(key, []).get(key)).push(k); });
    const clearOf = (x, y, r) => { const cx = Math.floor(x / H), cy = Math.floor(y / H);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of grid.get((cx + a) + ',' + (cy + b)) || []) {
        const q = P[k]; if (Math.hypot(q.x - x, q.y - y) - r < Math.max(q.wallL, q.wallR) + 3) return false; }
      return true; };
    for (let i = 0, next = 0; i < n; i++) {
      const q = P[i]; if (q.section !== 'mountain' || q.s < next) continue;
      const sd = rnd(0, 1) < 0.5 ? 1 : -1; if ((sd > 0 ? q.edgeL : q.edgeR) === 'rock') { next = q.s + 10; continue; }
      const [x0, y0] = at(q, sd, 2), hb = height(x0, y0), [x1, y1] = at(q, sd, 20), falls = height(x1, y1) < hb - 3;
      const t = falls ? rnd(14, 34) : rnd(7, 22), [x, y] = at(q, sd, t), big = rnd(2.0, 3.6);
      if (!clearOf(x, y, big)) { next = q.s + 8; continue; }
      put(x, y, big, big * rnd(1.3, 2.1), 0.4);
      const m = 1 + Math.floor(rnd(0, 3.99));
      for (let c = 0; c < m; c++) { const a = rnd(0, 6.283), d = big * rnd(0.9, 1.8), xx = x + Math.cos(a) * d, yy = y + Math.sin(a) * d, hh = rnd(0.5, 1.6);
        if (clearOf(xx, yy, hh)) put(xx, yy, hh, hh * rnd(1.1, 1.7), 0.3); }
      next = q.s + rnd(28, 60);
    }
  }
  // the landslide: the longest wall run on the climb after the river
  const S = MOUNTAIN_ROCKS.slide; let best = null;
  for (let i = 0; i < n; i++) {
    const q = P[i]; if (q.s < S.from || q.s > S.to || !wallSide(q)) continue;
    let j = i; while (j < n && wallSide(P[j]) === wallSide(q)) j++;
    if (!best || j - i > best.len) best = { i, len: j - i, sd: wallSide(q) };
    i = j;
  }
  if (best && best.len > 40 && MOUNTAIN_ROCKS.slide.on) {   // (Dec 21, his call: the landslide's boulders are gone)
    const mid = P[best.i + Math.floor(best.len / 2)];
    for (let c = 0; c < S.n; c++) {
      const t = 3 + S.depth * Math.pow(rnd(0, 1), 1.4), along = (rnd(-0.5, 0.5)) * S.width * (0.5 + t / S.depth);
      const q = P[(Math.round(mid.s + along) % n + n) % n], [x, y] = at(q, best.sd, t);
      const size = (0.35 + 2.2 * Math.pow(rnd(0, 1), 2.2)) * (1.25 - 0.6 * t / S.depth);   // the big ones rolled furthest, to the foot
      put(x, y, size, size * rnd(1.1, 1.6), 0.3);
    }
  }
  return out;
}

// The landslide's rolling stones (his "two or three boulders rolling down at a spot, never onto the road"; Dec 21, his
// drive: "the rolling looks bad, and they end up on the road"). Each stone's run is worked out once as a real body on
// the land: a rolling sphere (5/7 g along the slope), rolling resistance, ballistic hops where the land falls away
// faster than the stone, bounces with restitution and friction on landing, a knock off a buried rock now and then,
// spin matched to its speed on the ground and kept in the air. The debris above the wall stops it: within 6 m of ANY
// road's boundary it is braked hard and it never comes nearer than 2.5 m (so no stone reaches a road to be driven
// through). Played back near the camera: when you arrive the stones go one after another, then lie where they
// stopped; once you have gone they are put back at the top (never in sight). Impacts and the roll throw dust puffs.
export const ROLLERS = { dt: 1 / 120, rec: 1 / 30, g: 9.81, crr: 0.16, e: 0.32, mu: 0.25, brake: 6, stopAt: 2.5, near: 320, start: [4, 10, 16] };
export function createRollers({ track, height, kit, BASE, THREE, n = 3 }) {
  const P = track.points, N = P.length, S = MOUNTAIN_ROCKS.slide, K = ROLLERS;
  const wallSide = (q) => (q.edgeL === 'rock' ? 1 : q.edgeR === 'rock' ? -1 : 0);
  if (!kit) return null;
  // metres behind the nearest boundary of any road (negative: in front of it)
  const H = 20, grid = new Map();
  P.forEach((q, k) => { const key = Math.floor(q.x / H) + ',' + Math.floor(q.y / H); (grid.get(key) || grid.set(key, []).get(key)).push(k); });
  const behind = (x, y) => {
    let t = Infinity; const cx = Math.floor(x / H), cy = Math.floor(y / H);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const k of grid.get((cx + a) + ',' + (cy + b)) || []) {
      const q = P[k], dx = x - q.x, dy = y - q.y, al = dx * Math.cos(q.heading) + dy * Math.sin(q.heading); if (Math.abs(al) > 1.5) continue;
      const d = -dx * Math.sin(q.heading) + dy * Math.cos(q.heading); t = Math.min(t, Math.abs(d) - (d >= 0 ? q.wallL : q.wallR));
    }
    return t;
  };
  const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // the spot: the longest run of rock wall on the climb whose slope above has no other road on it (in the switchbacks
  // the slope above a wall is the next leg: a stone sent from there would end up on it)
  const cands = [];
  for (let i = 0; i < N; i++) { const q = P[i]; if (q.s < S.from || q.s > MOUNTAIN.to || !wallSide(q)) continue;
    let j = i; while (j < N && wallSide(P[j]) === wallSide(q)) j++; if (j - i >= 40) cands.push({ i, len: j - i, sd: wallSide(q) }); i = j; }
  cands.sort((a, b) => b.len - a.len);
  let mid = null, sd = 0, nx = 0, ny = 0, wall = 0;
  for (const c of cands) {
    const m = P[c.i + Math.floor(c.len / 2)], s2 = c.sd, ax = -Math.sin(m.heading) * s2, ay = Math.cos(m.heading) * s2, w2 = s2 > 0 ? m.wallL : m.wallR;
    let clear = true;
    for (let along = -12; along <= 12 && clear; along += 6) for (let t = 6; t <= S.depth; t += 3) {
      const x = m.x + Math.cos(m.heading) * along + ax * (w2 + t), y = m.y + Math.sin(m.heading) * along + ay * (w2 + t);
      if (behind(x, y) < t - 0.5) { clear = false; break; }          // some other road is nearer than this wall
    }
    if (clear) { mid = m; sd = s2; nx = ax; ny = ay; wall = w2; break; }
  }
  if (!mid) return null;
  const runs = [];
  for (let k = 0; k < n; k++) {
    const r = 0.45 + 0.35 * rnd(k + 1), along = (k - (n - 1) / 2) * 7 + (rnd(k + 9) - 0.5) * 3;
    // it breaks loose where the slope above the wall gets steep (the top of the scree), with a small push down it
    let x = 0, y = 0;
    for (let tt = S.depth; tt >= 8; tt -= 1) {
      x = mid.x + Math.cos(mid.heading) * along + nx * (wall + tt); y = mid.y + Math.sin(mid.heading) * along + ny * (wall + tt);
      if (Math.hypot(height(x + 0.5, y) - height(x - 0.5, y), height(x, y + 0.5) - height(x, y - 0.5)) > 0.55) break;
    }
    let z = height(x, y), vx = -nx * 0.9, vy = -ny * 0.9, vz = 0, still = 0, knock = 0.4 + rnd(k + 3) * 0.5, t = 0, next = 0;
    const q = new THREE.Quaternion(), dq = new THREE.Quaternion(), ax = new THREE.Vector3(), w = new THREE.Vector3();   // w: spin axis * rate
    const frames = [], hits = [];
    for (let step = 0; step < 40 / K.dt; step++) {
      const e = 0.5, gx = (height(x + e, y) - height(x - e, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e);
      const nl = Math.hypot(gx, gy, 1), Nx = -gx / nl, Ny = -gy / nl, Nz = 1 / nl, h = height(x, y);
      let ax_ = 0, ay_ = 0, az_ = -K.g;
      const tb = behind(x, y);
      if (z <= h + 0.002) {
        z = h;
        let vn = vx * Nx + vy * Ny + vz * Nz;
        if (vn < -0.8) {                                         // a landing: bounce, lose some speed along the ground
          hits.push([t, x, y, z, -vn]);
          vx -= (1 + K.e) * vn * Nx; vy -= (1 + K.e) * vn * Ny; vz -= (1 + K.e) * vn * Nz;
          vx *= 1 - K.mu; vy *= 1 - K.mu; vz *= 1 - K.mu * 0.5;
        } else if (vn < 0) { vx -= vn * Nx; vy -= vn * Ny; vz -= vn * Nz; }
        // rolling: 5/7 of gravity along the slope, rolling resistance against the motion, the debris near a road
        const gn = -K.g * Nz;                                    // gravity's normal part (along N)
        ax_ = (5 / 7) * (0 - gn * Nx); ay_ = (5 / 7) * (0 - gn * Ny); az_ = (5 / 7) * (-K.g - gn * Nz);
        const sp = Math.hypot(vx, vy, vz);
        if (sp > 1e-3) { const rr = K.crr * K.g * Nz + (tb < 6 ? K.brake * (1 - Math.max(0, tb - K.stopAt) / (6 - K.stopAt)) : 0); ax_ -= rr * vx / sp; ay_ -= rr * vy / sp; az_ -= rr * vz / sp; }
        // spin from rolling: axis = N x v, rate = |v| / r
        if (sp > 1e-3) { ax.set(Ny * vz - Nz * vy, Nz * vx - Nx * vz, Nx * vy - Ny * vx).normalize(); w.copy(ax).multiplyScalar(sp / r); }
        // a knock off a buried rock: a hop up the slope's normal, now and then while it is quick
        if (sp > 3 && t > knock) { const up = 1.2 + 1.8 * rnd(step + k * 77); vx += Nx * up; vy += Ny * up; vz += Nz * up; hits.push([t, x, y, z, up * 0.6]); knock = t + 0.5 + rnd(step * 3 + k) * 1.1; }
        if (sp < 0.12 && Math.hypot(gx, gy) < 0.9) still += K.dt; else still = 0;
      }
      if (tb < K.stopAt || still > 0.4) { vx = vy = vz = 0; frames.push([x, y, z, q.x, q.y, q.z, q.w]); break; }
      vx += ax_ * K.dt; vy += ay_ * K.dt; vz += az_ * K.dt;
      // keep it from swerving out along the slope toward the road's ends: it follows the land, as a stone does
      const nxp = x + vx * K.dt, nyp = y + vy * K.dt;
      x = nxp; y = nyp; z += vz * K.dt;
      // turn: the spin (in physics coords east, north, up) to drawing coords (x, z = -north, y = up)
      const rate = w.length(); if (rate > 1e-4) { dq.setFromAxisAngle(new THREE.Vector3(w.x / rate, w.z / rate, -w.y / rate), rate * K.dt); q.premultiply(dq); }
      t += K.dt;
      if (t >= next) { frames.push([x, y, Math.max(z, height(x, y)), q.x, q.y, q.z, q.w]); next += K.rec; }
    }
    if (frames.length > 20) runs.push({ r, frames, hits, T: frames.length * K.rec });
  }
  if (!runs.length) return null;
  const name = Object.keys(kit.nearGeo).find((m) => /boulder_c/.test(m)) || Object.keys(kit.nearGeo)[0];
  const im = new THREE.InstancedMesh(kit.nearGeo[name], kit.mat, runs.length);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'edgekit-rollers';
  const size = kit.rocks[name].size, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
  let clock = -1;                                                  // seconds since the camera came near (-1: away)
  function update(dt, cam, puff = null) {
    const near = Math.hypot(cam.x - mid.x, -cam.z - mid.y) < K.near;
    if (!near) clock = -1; else clock = clock < 0 ? 0 : clock + dt;
    runs.forEach((R, k) => {
      const t0 = K.start[k % K.start.length], tt = clock < 0 ? 0 : Math.max(0, clock - t0), f = Math.min(R.frames.length - 1, tt / K.rec);
      const i = Math.floor(f), a = R.frames[i], b = R.frames[Math.min(i + 1, R.frames.length - 1)], u = f - i;
      const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u;
      Q.set(a[3], a[4], a[5], a[6]); Q2.set(b[3], b[4], b[5], b[6]); Q.slerp(Q2, u);
      V.set(x, z - BASE + R.r * 0.8, -y); Sc.set(2 * R.r / size[0], 2 * R.r / size[2], 2 * R.r / size[1]);
      M.compose(V, Q, Sc); im.setMatrixAt(k, M);
      // dust where it lands and while it rolls quick
      if (puff && clock >= 0 && tt > 0) {
        const t1 = tt - dt;
        for (const hh of R.hits) if (hh[0] > t1 && hh[0] <= tt) for (let m = 0; m < 4; m++) puff(hh[1], hh[2], hh[3] + 0.2, { size: 0.8 + hh[4] * 0.4, vz: 0.4 + 0.3 * m, vx: (m - 1.5) * 0.6, vy: (1.5 - m) * 0.5 });
        if (i < R.frames.length - 1 && Math.random() < dt * 6) { const sp = Math.hypot(b[0] - a[0], b[1] - a[1]) / K.rec; if (sp > 2) puff(x, y, z + 0.1, { size: 0.7, vz: 0.25 }); }
      }
    });
    im.instanceMatrix.needsUpdate = true;
  }
  return { mesh: im, update, runs, at: { x: mid.x, y: mid.y } };
}
