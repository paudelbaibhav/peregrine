// Dec 21 (his drive, the mountain road): what dresses the new rock walls above the road (edges.js MOUNTAIN, shaped by
// tools/edges/shape_land.mjs): rock pillars standing out of the slope now and then, and one small old landslide on the
// climb after the river: a fan of fallen boulders and stones on the slope above the wall, the biggest lowest down,
// never past the wall (the road stays clear). His scanned boulders (edges/rocks), drawn by the rock kit like the
// stones round the water. Returns pieces as edgekit.js placeKit does: { model, x, y, z (foot, sunk), yaw, sx, sy, sz }.
import { MOUNTAIN } from './edges.js';

export const MOUNTAIN_ROCKS = { pillarEvery: [45, 90], pillarH: [6, 11], slide: { from: 1560, to: 2100, width: 26, depth: 42, n: 46 } };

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
  // the landslide: the longest wall run on the climb after the river
  const S = MOUNTAIN_ROCKS.slide; let best = null;
  for (let i = 0; i < n; i++) {
    const q = P[i]; if (q.s < S.from || q.s > S.to || !wallSide(q)) continue;
    let j = i; while (j < n && wallSide(P[j]) === wallSide(q)) j++;
    if (!best || j - i > best.len) best = { i, len: j - i, sd: wallSide(q) };
    i = j;
  }
  if (best && best.len > 40) {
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

// The landslide's rolling stones (his "two or three boulders and stones rolling down at a spot, never onto the road"):
// a few stones leave the top of the slide one after another, roll and hop down the slope along the land's own fall
// line, gathering speed, turning as they roll, and stop in the debris above the wall (never past it), then lie a
// while; once out of sight up the slope a stone is sent again. Only near the camera. Kinematic, no physics engine:
// each stone's path is worked out once from the land (steepest way down, 0.5 m steps).
export function createRollers({ track, height, kit, BASE, THREE, n = 3 }) {
  const P = track.points, S = MOUNTAIN_ROCKS.slide;
  let best = null;
  const wallSide = (q) => (q.edgeL === 'rock' ? 1 : q.edgeR === 'rock' ? -1 : 0);
  for (let i = 0; i < P.length; i++) { const q = P[i]; if (q.s < S.from || q.s > S.to || !wallSide(q)) continue;
    let j = i; while (j < P.length && wallSide(P[j]) === wallSide(q)) j++; if (!best || j - i > best.len) best = { i, len: j - i, sd: wallSide(q) }; i = j; }
  if (!best || best.len < 40 || !kit) return null;
  const mid = P[best.i + Math.floor(best.len / 2)], sd = best.sd;
  const nx = -Math.sin(mid.heading) * sd, ny = Math.cos(mid.heading) * sd, wall = sd > 0 ? mid.wallL : mid.wallR;
  const tOf = (x, y) => (x - mid.x) * nx + (y - mid.y) * ny - wall;       // m behind the wall line
  const paths = [];
  for (let k = 0; k < n; k++) {
    const along = (k - (n - 1) / 2) * 6 + Math.sin(k * 3.1) * 2;
    let x = mid.x + Math.cos(mid.heading) * along + nx * (wall + S.depth * 0.95), y = mid.y + Math.sin(mid.heading) * along + ny * (wall + S.depth * 0.95);
    const pts = [[x, y, height(x, y)]];
    for (let st = 0; st < 400; st++) {
      const e = 0.6, gx = (height(x + e, y) - height(x - e, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e), gl = Math.hypot(gx, gy);
      if (gl < 0.05) break;
      // down the fall line, pulled a little toward the road's side so stones don't wander along the slope
      let dx = -gx / gl * 0.8 - nx * 0.2, dy = -gy / gl * 0.8 - ny * 0.2; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
      x += dx * 0.5; y += dy * 0.5;
      if (tOf(x, y) < 2.5) break;                                     // the debris above the wall stops it
      pts.push([x, y, height(x, y)]);
    }
    let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (pts.length > 10) paths.push({ pts, L, r: 0.45 + 0.35 * ((k * 0.618) % 1), t: -k * 4.5 });
  }
  if (!paths.length) return null;
  const name = Object.keys(kit.nearGeo).find((m) => /boulder_c/.test(m)) || Object.keys(kit.nearGeo)[0];
  const im = new THREE.InstancedMesh(kit.nearGeo[name], kit.mat, paths.length);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'edgekit-rollers';
  const size = kit.rocks[name].size, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qr = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), AX = new THREE.Vector3();
  function update(dt, cam) {
    const near = Math.hypot(cam.x - mid.x, -cam.z - mid.y) < 320;
    paths.forEach((p, k) => {
      if (near) p.t += dt;
      const g = 9.81 * 0.35, run = Math.max(0, p.t), dist = Math.min(p.L, 0.5 * g * run * run + 0.4 * run);   // speeds up down the slope
      if (p.t > 0 && dist >= p.L && p.t > 20 + 6 * k) p.t = -6 - 5 * k;              // lain a while: sent again later
      let acc = 0, i = 1; for (; i < p.pts.length; i++) { const sg = Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]); if (acc + sg >= dist) break; acc += sg; }
      i = Math.min(i, p.pts.length - 1);
      const a = p.pts[i - 1], b = p.pts[i], sg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(1, (dist - acc) / sg);
      const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f;
      const moving = p.t > 0 && dist < p.L, speed = moving ? g * run + 0.4 : 0;
      const hop = moving ? Math.abs(Math.sin(dist * 0.9 + k)) * Math.min(0.7, speed * 0.08) : 0;
      AX.set(-(b[1] - a[1]) / sg, 0, -(b[0] - a[0]) / sg);                          // roll about the axis across its path
      Qr.setFromAxisAngle(AX.normalize(), dist / p.r); Q.copy(Qr);
      const hidden = p.t <= 0 ? -60 : 0;                                              // waiting at the top: out of sight under the land
      V.set(x, z - BASE + p.r * 0.75 + hop + hidden, -y); Sc.set(2 * p.r / size[0], 2 * p.r / size[2], 2 * p.r / size[1]);
      M.compose(V, Q, Sc); im.setMatrixAt(k, M);
    });
    im.instanceMatrix.needsUpdate = true;
  }
  return { mesh: im, update, at: { x: mid.x, y: mid.y } };
}
