// What stands behind the houses is not drawn (Dec 25: the new city lies in the middle of the wide land, and from its streets nearly everything was sent to the graphics card, to be painted over by the wall across the street).
// Round the eye, 720 ways: how high the houses near by rise there and how far off they stand. A piece of the world that lies wholly under that line, in every direction it takes up, cannot be seen.
// It is left out of the main picture and its depth only: shadows and the car's reflection are drawn from elsewhere and keep it.

// The same with the hills (Dec 25: at the long tunnel's mouth the whole valley behind the mountain went to the graphics card), and in a tunnel, where one sees out through its two ends and nowhere else.

export const SKYLINE = { rays: 720, reach: 170, cell: 48, slack: 0.012, least: 60 };      // m the houses are looked at; slack: how much lower the line is taken than it is (a slope); m: nearer things are always drawn
const S = SKYLINE, TAU = Math.PI * 2;

// blocks: [{ x, y, nx, ny, width, depth, top }] a house's front middle, the way into it (nx, ny), its size, the height of its solid wall in the scene. -> { at(x, y, z), hides(x, y, r, top) } in east, north, height
export function makeSkyline(blocks) {
  const grid = new Map(), key = (i, j) => i * 100003 + j, C = S.cell, tan = new Float32Array(S.rays), far = new Float32Array(S.rays); let X = NaN, Y = 0, Z = 0, found = 0;
  for (const b of blocks) { const x = b.x + b.nx * b.depth / 2, y = b.y + b.ny * b.depth / 2, k = key(Math.floor(x / C), Math.floor(y / C)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x, y, ax: -b.ny, ay: b.nx, bx: b.nx, by: b.ny, hu: b.width / 2, hv: b.depth / 2, r: Math.hypot(b.width, b.depth) / 2, top: b.top }); }
  function at(x, y, z) {
    if (Math.abs(x - X) + Math.abs(y - Y) + Math.abs(z - Z) < 0.05) return; X = x; Y = y; Z = z; tan.fill(-1e9); far.fill(0); found = 0; const n = Math.ceil(S.reach / C), ci = Math.floor(x / C), cj = Math.floor(y / C);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) for (const b of grid.get(key(i, j)) || []) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy); if (d > S.reach || b.top <= z) continue;
      const u = -(dx * b.ax + dy * b.ay), v = -(dx * b.bx + dy * b.by); if (Math.abs(u) < b.hu && Math.abs(v) < b.hv) continue;      // (the eye in a house: it hides nothing)
      found++; const half = d > b.r ? Math.asin(b.r / d) : Math.PI, mid = Math.atan2(dy, dx), a0 = Math.ceil((mid - half) / TAU * S.rays), a1 = Math.floor((mid + half) / TAU * S.rays);
      for (let a = a0; a <= a1; a++) { const an = a / S.rays * TAU, c = Math.cos(an), s = Math.sin(an), pu = c * b.ax + s * b.ay, pv = c * b.bx + s * b.by, u1 = (-b.hu - u) / pu, u2 = (b.hu - u) / pu, v1 = (-b.hv - v) / pv, v2 = (b.hv - v) / pv, near = Math.max(Math.min(u1, u2), Math.min(v1, v2)), out = Math.min(Math.max(u1, u2), Math.max(v1, v2));
        if (!(near < out) || near <= 0.1) continue; const k = ((a % S.rays) + S.rays) % S.rays, t = (b.top - z) / near; if (t > tan[k]) { tan[k] = t; far[k] = near; } }
    }
  }
  // a round piece of the land, r wide about (x, y) and no higher than top: is all of it behind houses?
  function hides(x, y, r, top) {
    if (found < 4) return false; const dx = x - X, dy = y - Y, d = Math.hypot(dx, dy), near = d - r; if (near < S.least) return false;
    const up = top - Z, slope = (up > 0 ? up / near : up / (d + r)) + S.slack, half = Math.asin(Math.min(1, r / d)), mid = Math.atan2(dy, dx), a0 = Math.floor((mid - half) / TAU * S.rays) - 1, a1 = Math.ceil((mid + half) / TAU * S.rays) + 1; if (a1 - a0 >= S.rays) return false;
    for (let a = a0; a <= a1; a++) { const k = ((a % S.rays) + S.rays) % S.rays; if (tan[k] < slope || far[k] > near) return false; } return true;
  }
  return { at, hides, count: () => found };
}

// land: { height(x, y): the ground in the scene's height, minX, maxX, minY, maxY, tubes: [[[x, y, z], ...]] the tunnels' middle lines }. Its lowest within a cell and all round it counts, so a hill hides a
// little less than it does; for every way the steepest line up to each of `bands` m is kept, for a piece is hidden only by what stands before it
export const HILLS = { cell: 20, rays: 360, from: 30, grow: 1.07, bands: [90, 160, 280, 480, 800, 1300, 2200], slack: 0.03, move: 3, mouth: 7.5 };
export function hillsOf({ height, minX, maxX, minY, maxY, tubes = [] }) {
  const H = HILLS, nx = Math.ceil((maxX - minX) / H.cell), ny = Math.ceil((maxY - minY) / H.cell), raw = new Float32Array(nx * ny), low = new Float32Array(nx * ny), nb = H.bands.length, tan = new Float32Array(H.rays * nb), eye = [NaN, 0, 0]; let turn = 0, inside = null, near = [], on = true;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = Infinity; for (const a of [0.02, 0.5, 0.98]) for (const b of [0.02, 0.5, 0.98]) m = Math.min(m, height(minX + (i + a) * H.cell, minY + (j + b) * H.cell)); raw[j * nx + i] = m; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = Infinity; for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) m = Math.min(m, raw[b * nx + a]); low[j * nx + i] = Number.isFinite(m) ? m : -1e9; }
  function ray(k, x, y, z) { const a = k / H.rays * TAU, c = Math.cos(a), s = Math.sin(a); let best = -1e9, b = 0, o = k * nb; for (let d = H.from; b < nb; d *= H.grow) { while (b < nb && d > H.bands[b]) tan[o + b++] = best; const i = Math.floor((x + c * d - minX) / H.cell), j = Math.floor((y + s * d - minY) / H.cell); if (i < 0 || j < 0 || i >= nx || j >= ny) { while (b < nb) tan[o + b++] = best; break; } const t = (low[j * nx + i] - z) / d; if (t > best) best = t; } }
  const reach = (T, x, y) => { let d = Infinity; for (const p of T) d = Math.min(d, Math.hypot(p[0] - x, p[1] - y)); return d; };
  return { off: false,
    at(x, y, z) {
      const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]), all = !(d < 15); if (all) { eye[0] = x; eye[1] = y; eye[2] = z; for (let k = 0; k < H.rays; k++) ray(k, x, y, z); } else if (d > H.move || turn) { if (!turn) { eye[0] = x; eye[1] = y; eye[2] = z; } for (let k = turn; k < H.rays; k += 3) ray(k, eye[0], eye[1], eye[2]); turn = (turn + 1) % 3; } else return;
      inside = null; near = []; const g = height(x, y); for (const T of tubes) { if (z < g - 1.5 && reach(T, x, y) < 14) inside = T; if (Math.min(Math.hypot(T[0][0] - x, T[0][1] - y), Math.hypot(T.at(-1)[0] - x, T.at(-1)[1] - y)) < 450) near.push(T); } on = !!inside || z > g - 1.5;
    },
    hides(x, y, r, top) {
      const dx = x - eye[0], dy = y - eye[1], d = Math.hypot(dx, dy), first = d - r - H.move; if (first < S.least || !on) return false; const half = Math.asin(Math.min(1, r / d)), mid = Math.atan2(dy, dx);
      if (inside) { if (reach(inside, x, y) < r + 14) return false; for (const p of [inside[0], inside.at(-1)]) { const ex = p[0] - eye[0], ey = p[1] - eye[1], e = Math.hypot(ex, ey); if (e < 14) return false; const w = Math.atan2(ey, ex) - mid; if (Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) < half + Math.asin(Math.min(1, (H.mouth + H.move) / e))) return false; } return true; }
      for (const T of near) if (reach(T, x, y) < r + 14) return false;
      let b = nb - 1; while (b >= 0 && H.bands[b] > first) b--; if (b < 0) return false; const up = top - eye[2], slope = (up > 0 ? up / first : up / (d + r)) + H.slack, a0 = Math.floor((mid - half) / TAU * H.rays) - 1, a1 = Math.ceil((mid + half) / TAU * H.rays) + 1; if (a1 - a0 >= H.rays) return false;
      for (let a = a0; a <= a1; a++) if (tan[(((a % H.rays) + H.rays) % H.rays) * nb + b] < slope) return false; return true;
    } };
}

// every still mesh of the scene, in the main camera's own pictures. shadow(): is a shadow map being drawn just now
// hills: hillsOf()
export function watchSkyline({ THREE, renderer, camera, line, shadow, hills = null }) {
  let on = false; const draw = renderer.render, was = THREE.Mesh.prototype.intersectsFrustum, box = new THREE.Box3(), stats = { hidden: 0 };
  renderer.render = function (scene, cam) { const before = on; on = cam === camera && !line.off; if (on) { const p = camera.position; line.at(p.x, -p.z, p.y); if (hills) hills.at(p.x, -p.z, p.y); } try { return draw.apply(this, arguments); } finally { on = before; } };
  THREE.Mesh.prototype.intersectsFrustum = function (f) {
    if (!was.call(this, f)) return false; if (!on || this.isInstancedMesh || this.isSkinnedMesh || shadow()) return true;
    const e = this.matrixWorld.elements, g = this.geometry; let B = this.skyBox; if (!B || B.g !== g || B.x0 !== e[12] || B.y0 !== e[13] || B.z0 !== e[14]) { if (g.boundingBox) box.copy(g.boundingBox).applyMatrix4(this.matrixWorld); else { if (!g.boundingSphere || !(g.boundingSphere.radius < 2000)) return true; g.boundingSphere.getBoundingBox(box).applyMatrix4(this.matrixWorld); } B = this.skyBox = { g, x0: e[12], y0: e[13], z0: e[14], x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, r: Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 1, top: box.max.y + 0.5 }; }
    if (!(B.r < 2000) || !(line.hides(B.x, -B.z, B.r, B.top) || (hills && !hills.off && hills.hides(B.x, -B.z, B.r, B.top)))) return true; stats.hidden++; return false;
  };
  return stats;
}
