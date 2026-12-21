// Step 11 of the whole-map plan: the far world. The baked land is only about 3 x 3 km; past it the valley used to end
// on a flat grey floor with one sawtooth ridge of "Himalaya" 40 km out. Here the valley is closed in by the mid-hills
// all round (ridges 1-1.5 km above the floor at 6-15 km, as round the Kathmandu valley: Shivapuri, Phulchowki,
// Chandragiri stand 2200-2800 m over a 1300 m floor), lower to the north so the snow range shows over them, with
// villages speckled on the gentler slopes, and the high Himalaya 35-70 km to the north: a real range of ridged peaks
// with snow above about 4600 m (the snow line in the central Himalaya in November, south faces higher).
// Pure geometry, made once at load: no textures, vertex colours in linear light, the haze does the rest.
//   ?far=old  keeps the old sawtooth ridge and no rim
import * as THREE from 'three';

export const FAR = {
  rimOut: 30000,          // the rim reaches 30 km out
  rimRings: 96, rimAround: 540,
  rimBlend: 1400,         // metres over which the baked land's edge turns into the rim's ridges
  rimRise: 1150,          // ridge crests above the valley floor (m) at 6-15 km
  northGap: 0.6,          // the rim is this much lower to the north (the snow range must show over it)
  himaNear: 34000, himaFar: 72000, himaHalf: 80000,   // the snow range: from 34 to 72 km north, 160 km wide
  himaCrest: 47000, himaTop: 6200,                   // its main crest line and highest tops above BASE (~7500 m)
  snow: 3500,             // snow line above BASE (about 4800 m above the sea)
  villages: 22,
};

// ---------- noise (a fixed seed: the same world on every machine) ----------
function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) { let s = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < oct; k++) { s += a * vnoise(x * f + k * 17.3, y * f - k * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; }
// ridged multifractal (Musgrave): sharp crests, rounded valleys, each octave weighted by the one before
function ridged(x, y, oct = 6) {
  let s = 0, w = 1, a = 0.5, f = 1, n = 0;
  for (let k = 0; k < oct; k++) {
    let r = 1 - Math.abs(vnoise(x * f + k * 31.7, y * f + k * 11.3) * 2 - 1); r *= r;
    s += r * a * w; n += a; w = Math.min(1, r * 1.6); a *= 0.5; f *= 2.1;
  }
  return s / n;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// colours in linear light, from the same scans the near land uses (TERRAIN_NOTES.md means)
const COL = {
  forest: [0.030, 0.045, 0.022],   // chir pine and sal on the far slopes, a dark mass
  scrub: [0.075, 0.075, 0.040],
  terrace: [0.17, 0.135, 0.080],   // harvested terraces in November
  dry: [0.21, 0.165, 0.095],
  rock: [0.12, 0.115, 0.105],
  dark: [0.06, 0.058, 0.055],      // steep shaded rock high up
  snow: [0.80, 0.82, 0.86],
};

// the rim's ridges above BASE at a world point (x east, y north), s metres past the baked land
export function rimHeight(x, y, s, cx, cy) {
  const d = Math.hypot(x - cx, y - cy) || 1, north = (y - cy) / d;
  const gap = 1 - FAR.northGap * smooth(0.45, 0.9, north);
  // domain warp: ridges bend and branch instead of lying in rows
  const wx = x + 1800 * (fbm(x / 5200, y / 5200, 3) - 0.5), wy = y + 1800 * (fbm(x / 5200 + 7, y / 5200 - 3, 3) - 0.5);
  const r = ridged(wx / 3800, wy / 3800);
  const amp = FAR.rimRise * gap * (0.25 + 0.75 * smooth(0, 6500, s)) * (1 - 0.35 * smooth(16000, 30000, s));
  return 60 + amp * (0.3 + 0.85 * r) + 140 * (fbm(x / 900, y / 900, 3) - 0.5) * smooth(0, 2000, s);
}

// the snow range above BASE: a crest envelope with ridged peaks on it and a few great massifs standing above the rest
export function himaHeight(x, dn, cx) {
  const env = Math.exp(-(((dn - FAR.himaCrest) / 8000) ** 2));
  const fore = smooth(FAR.himaNear, FAR.himaNear + 6000, dn);
  const r = ridged((x - cx) / 7000, dn / 7000, 7);
  let h = 500 * fore + FAR.himaTop * env * (0.42 + 0.58 * r) + 900 * fore * ridged((x - cx) / 2200 + 5, dn / 2200, 4);
  for (const [mx, md, mh] of [[-31000, 48500, 1300], [9000, 46000, 1600], [42000, 49500, 1100], [-62000, 47000, 900]]) {
    h += mh * Math.exp(-(((x - cx - mx) / 5500) ** 2) - (((dn - md) / 4500) ** 2));
  }
  return h * (1 - smooth(FAR.himaFar - 8000, FAR.himaFar, dn)) * (1 - smooth(FAR.himaHalf - 15000, FAR.himaHalf, Math.abs(x - cx)));
}

// a grid's normals from its heights (for colours: slope and facing)
function slopeAt(H, i, j, ni, nj, dx, dy) {
  const a = H[Math.min(ni - 1, i + 1) * nj + j] - H[Math.max(0, i - 1) * nj + j];
  const b = H[i * nj + Math.min(nj - 1, j + 1)] - H[i * nj + Math.max(0, j - 1)];
  return [a / (2 * dx), b / (2 * dy)];
}

// the rim: a ring of rows round the baked land, from its edge out to 30 km
function buildRim(meta, heightAt, BASE) {
  const b = meta.bounds, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const NA = FAR.rimAround, NR = FAR.rimRings;
  const pos = new Float32Array(NA * NR * 3), col = new Float32Array(NA * NR * 3), H = new Float32Array(NA * NR);
  const XY = new Float32Array(NA * NR * 2), S = new Float32Array(NA * NR), R0 = new Float32Array(NA);
  for (let a = 0; a < NA; a++) {
    const th = (a / NA) * Math.PI * 2, ux = Math.cos(th), uy = Math.sin(th);
    // where the ray from the middle leaves the baked land (one far cell inside it, so the land covers the seam)
    const tx = ux > 0 ? (b.maxX - cx) / ux : ux < 0 ? (b.minX - cx) / ux : Infinity;
    const ty = uy > 0 ? (b.maxY - cy) / uy : uy < 0 ? (b.minY - cy) / uy : Infinity;
    const r0 = Math.min(tx, ty) - 18; R0[a] = r0;
    const edge = heightAt(cx + ux * r0, cy + uy * r0) - BASE - 1.5;
    for (let k = 0; k < NR; k++) {
      const s = FAR.rimOut * Math.pow(k / (NR - 1), 2.1), x = cx + ux * (r0 + s), y = cy + uy * (r0 + s);
      const h = edge + (rimHeight(x, y, s, cx, cy) - edge) * smooth(0, FAR.rimBlend, s);
      const v = a * NR + k; H[v] = h; XY[v * 2] = x; XY[v * 2 + 1] = y; S[v] = s;
      pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = -y;
    }
  }
  // colours: forest on the shaded (north-facing) and steep slopes, terraces and dry grass on the gentle sunny ones
  for (let v = 0; v < NA * NR; v++) {
    const a = Math.floor(v / NR), k = v % NR;
    const vp = ((a + 1) % NA) * NR + k, vm = ((a + NA - 1) % NA) * NR + k, kp = a * NR + Math.min(NR - 1, k + 1), km = a * NR + Math.max(0, k - 1);
    const ddx = XY[vp * 2] - XY[vm * 2], ddy = XY[vp * 2 + 1] - XY[vm * 2 + 1], dh1 = H[vp] - H[vm];
    const edx = XY[kp * 2] - XY[km * 2], edy = XY[kp * 2 + 1] - XY[km * 2 + 1], dh2 = H[kp] - H[km];
    // normal from the two tangents
    const nx = ddy * dh2 - dh1 * edy, ny = dh1 * edx - ddx * dh2, nz = ddx * edy - ddy * edx;
    const nl = Math.hypot(nx, ny, nz) || 1, up = Math.abs(nz) / nl, facingN = (ny / nl) * Math.sign(nz || 1);
    const x = XY[v * 2], y = XY[v * 2 + 1], n1 = fbm(x / 700, y / 700, 3), n2 = fbm(x / 2600 + 3, y / 2600, 3);
    const steep = 1 - up;
    let c = mix3(COL.terrace, COL.dry, smooth(0.35, 0.7, n1));
    c = mix3(c, COL.scrub, smooth(0.12, 0.3, steep) * 0.7);
    const forest = Math.min(1, smooth(0.42, 0.6, n2 + 0.25 * facingN + 0.8 * steep) + smooth(0.55, 0.9, H[v] / FAR.rimRise) * 0.5);
    c = mix3(c, COL.forest, forest);
    c = mix3(c, COL.rock, smooth(0.45, 0.7, steep));
    if (S[v] < 40) c = mix3(c, COL.dry, 0.0);
    col.set(c, v * 3);
  }
  const idx = [];
  for (let a = 0; a < NA; a++) for (let k = 0; k < NR - 1; k++) {
    const p = a * NR + k, q = ((a + 1) % NA) * NR + k;
    idx.push(p, p + 1, q, q, p + 1, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  // the mesh's own surface at a world point (bilinear in the ring's rows: what you see, not the formula)
  function surface(x, y) {
    const af = ((Math.atan2(y - cy, x - cx) / (Math.PI * 2)) * NA + NA) % NA, a0 = Math.floor(af), a1 = (a0 + 1) % NA, fa = af - a0;
    const at = (a, f) => {
      const s = Math.max(0, Math.hypot(x - cx, y - cy) - R0[a]), kf = Math.min(NR - 1.001, (NR - 1) * Math.pow(s / FAR.rimOut, 1 / 2.1));
      const k = Math.floor(kf), t = kf - k; return H[a * NR + k] * (1 - t) + H[a * NR + k + 1] * t;
    };
    return at(a0) * (1 - fa) + at(a1) * fa;
  }
  return { geo, H, XY, S, NA, NR, cx, cy, surface };
}

function buildHima(cx, cy) {
  const NX = 460, NZ = 72, x0 = cx - FAR.himaHalf, dx = (2 * FAR.himaHalf) / (NX - 1), dz = (FAR.himaFar - FAR.himaNear) / (NZ - 1);
  const pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), H = new Float32Array(NX * NZ);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = x0 + i * dx, dn = FAR.himaNear + j * dz, v = i * NZ + j;
    H[v] = himaHeight(x, dn, cx) - 200;
    pos[v * 3] = x; pos[v * 3 + 1] = H[v]; pos[v * 3 + 2] = -(cy + dn);
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const v = i * NZ + j, [gx, gy] = slopeAt(H, i, j, NX, NZ, dx, dz), slope = Math.hypot(gx, gy);
    const x = x0 + i * dx, n = fbm(x / 1500, j * dz / 1500, 3), h = H[v];
    // south faces (towards the valley) keep less snow; snow slides off past about 45 degrees
    const line = FAR.snow + 450 * (n - 0.5) + 250 * Math.max(0, -gy);
    const snow = smooth(line - 150, line + 250, h) * (1 - smooth(0.5, 0.95, slope));
    let c = mix3(COL.scrub, COL.rock, smooth(1200, 2600, h));
    c = mix3(c, COL.dark, smooth(0.35, 0.8, slope) * smooth(1500, 2800, h));
    c = mix3(c, COL.snow, snow);
    col.set(c, v * 3);
  }
  const idx = [];
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NZ - 1; j++) {
    const p = i * NZ + j, q = (i + 1) * NZ + j;
    idx.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// villages: whitewashed and ochre houses with tin and tile roofs in clusters on the gentle slopes of the rim, 2-10 km out
function buildVillages(rim) {
  const { H, XY, S, NA, NR } = rim, spots = [];
  let tries = 0;
  for (let c = 0; c < FAR.villages && tries < 4000; tries++) {
    const a = Math.floor(hash2(tries, 7) * NA), k = Math.floor(hash2(tries, 9) * NR), v = a * NR + k;
    if (S[v] < 1800 || S[v] > 11000) continue;
    const kp = a * NR + Math.min(NR - 1, k + 1), dr = Math.hypot(XY[kp * 2] - XY[v * 2], XY[kp * 2 + 1] - XY[v * 2 + 1]) || 1;
    if (Math.abs(H[kp] - H[v]) / dr > 0.25) continue;               // gentle ground only (terraced spurs)
    spots.push(v); c++;
  }
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const n = spots.length * 30, mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), colr = new THREE.Color();
  const WALLS = [[0.62, 0.6, 0.55], [0.55, 0.42, 0.25], [0.5, 0.3, 0.2], [0.62, 0.55, 0.45]];
  let u = 0;
  for (const [ci, v] of spots.entries()) {
    const x0 = XY[v * 2], y0 = XY[v * 2 + 1];
    for (let h = 0; h < 30; h++) {
      const r = 220 * Math.sqrt(hash2(ci * 97 + h, 3)), t = hash2(ci * 97 + h, 5) * Math.PI * 2;
      const x = x0 + r * Math.cos(t), y = y0 + r * Math.sin(t);
      // stand each house on the rim's surface: nearest ring vertex height is close enough at this distance
      const w = 7 + 5 * hash2(ci, h), d = 5 + 3 * hash2(h, ci), tall = 5 + 4 * hash2(ci + h, 11);
      e.set(0, hash2(ci, h + 50) * Math.PI, 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, rim.surface(x, y) - 2, -y), q, new THREE.Vector3(w, tall + 2, d));
      mesh.setMatrixAt(u, m);
      const wc = WALLS[Math.floor(hash2(ci * 5, h) * WALLS.length)];
      mesh.setColorAt(u, colr.setRGB(wc[0], wc[1], wc[2]));
      u++;
    }
  }
  mesh.count = u; mesh.frustumCulled = false;
  return mesh;
}

// heightAt: the baked land's height (above the sea) at x east, y north; BASE: the world's zero
export function buildFarWorld({ meta, heightAt, BASE }) {
  const group = new THREE.Group(); group.name = 'far-world';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const rim = buildRim(meta, heightAt, BASE);
  const rimMesh = new THREE.Mesh(rim.geo, mat); rimMesh.name = 'rim'; rimMesh.frustumCulled = false;
  const hima = new THREE.Mesh(buildHima(rim.cx, rim.cy), mat); hima.name = 'himalaya'; hima.frustumCulled = false;
  const villages = buildVillages(rim); villages.name = 'far-villages';
  group.add(rimMesh, hima, villages);
  return { group, rim, rimHeight, himaHeight };
}
