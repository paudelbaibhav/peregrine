// Snapshots of the track without a browser or a GPU: a small software renderer (depth buffer, sun + sky light,
// distance haze) that draws the SAME geometry the game draws (trackmesh.js) and the blue car (car_v3.glb).
// No shadows or reflections: it's for judging grey shapes (layer 1), not the final look.
//   node tools/snapshot.mjs [out-folder]          -> one PNG per view below
import fs from 'fs';
import zlib from 'zlib';
import path from 'path';
import { makeTrack, locate, groundAt } from '../track.js';
import { buildTrackMesh, BASE } from '../trackmesh.js';

const OUT = process.argv[2] || 'snapshots';
const W = 960, H = 540, SS = 2;            // render at 2x, then average down (smooth edges)
const SKY = [0.79, 0.80, 0.82], FOG = [400, 3000];
const SUN = norm([0.45, 0.75, 0.35]);

function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------------- the car (a minimal GLB reader: meshes, node transforms, base colours) ----------------
function readGLB(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8;
  const acc = (i) => {
    const a = gltf.accessors[i], bv = gltf.bufferViews[a.bufferView];
    const off = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const Arr = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const stride = bv.byteStride ? bv.byteStride / Arr.BYTES_PER_ELEMENT : comps;
    const all = new Arr(buf.buffer, buf.byteOffset + off, (a.count - 1) * stride + comps);
    const out = new Float64Array(a.count * comps);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < comps; c++) out[k * comps + c] = all[k * stride + c];
    return out;
  };
  const tris = [];
  const mat4 = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
  const visit = (ni, parent) => {
    const n = gltf.nodes[ni], M = mul(parent, mat4(n));
    if (n.mesh !== undefined) for (const pr of gltf.meshes[n.mesh].primitives) {
      const pos = acc(pr.attributes.POSITION), idx = pr.indices !== undefined ? acc(pr.indices) : null;
      const mat = gltf.materials?.[pr.material]?.pbrMetallicRoughness?.baseColorFactor || [0.7, 0.7, 0.7, 1];
      const col = mat.slice(0, 3).map((c) => Math.sqrt(c)); // linear -> display, roughly
      const P = (k) => { const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
        return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
      const count = idx ? idx.length : pos.length / 3;
      for (let k = 0; k < count; k += 3) tris.push([P(idx ? idx[k] : k), P(idx ? idx[k + 1] : k + 1), P(idx ? idx[k + 2] : k + 2), col]);
    }
    for (const c of n.children || []) visit(c, M);
  };
  for (const r of gltf.scenes[gltf.scene || 0].nodes) visit(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return tris;
}

// ---------------- rasteriser ----------------
function render(tris, cam) {
  const w = W * SS, h = H * SS;
  const col = new Float32Array(w * h * 3), depth = new Float32Array(w * h).fill(Infinity);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = y / h, k = (y * w + x) * 3; col[k] = SKY[0] + 0.06 * t - 0.03; col[k + 1] = SKY[1] + 0.05 * t - 0.03; col[k + 2] = SKY[2] + 0.03 * t - 0.02; }
  const f = norm(sub(cam.target, cam.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const focal = (h / 2) / Math.tan(cam.fov * Math.PI / 360), NEAR = 0.15;
  const toCam = (p) => { const d = sub(p, cam.pos); return [dot(d, r), dot(d, u), dot(d, f)]; };
  for (const [A, B, C, c, opt] of tris) {
    let n = norm(cross(sub(B, A), sub(C, A)));
    if (!isFinite(n[0])) continue;
    const ctr = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
    if (dot(n, sub(cam.pos, ctr)) < 0) n = n.map((v) => -v);   // two-sided: light the side we see
    const lit = 0.42 + 0.62 * Math.max(0, dot(n, SUN)) + 0.08 * n[1];
    const dist = Math.hypot(...sub(ctr, cam.pos));
    const fog = opt?.noFog || cam.noFog ? 0 : Math.max(0, Math.min(1, (dist - FOG[0]) / (FOG[1] - FOG[0])));
    const shade = [0, 1, 2].map((i) => Math.min(1, c[i] * lit) * (1 - fog) + SKY[i] * fog);
    // clip against the near plane
    let poly = [toCam(A), toCam(B), toCam(C)];
    if (poly.every((p) => p[2] < NEAR)) continue;
    if (poly.some((p) => p[2] < NEAR)) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        if (p[2] >= NEAR) out.push(p);
        if ((p[2] >= NEAR) !== (q[2] >= NEAR)) { const t = (NEAR - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR]); }
      }
      poly = out;
    }
    const sp = poly.map((p) => [w / 2 + focal * p[0] / p[2], h / 2 - focal * p[1] / p[2], 1 / p[2]]);
    for (let k = 1; k < sp.length - 1; k++) raster(sp[0], sp[k], sp[k + 1], shade);
  }
  function raster(a, b, c, shade) {
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), maxX = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), maxY = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9 || minX > maxX || minY > maxY) return;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
      const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const iz = w0 * a[2] + w1 * b[2] + w2 * c[2], z = 1 / iz, k = y * w + x;
      if (z >= depth[k]) continue;
      depth[k] = z; col[k * 3] = shade[0]; col[k * 3 + 1] = shade[1]; col[k * 3 + 2] = shade[2];
    }
  }
  // average SSxSS blocks down to the output size
  const img = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let ch = 0; ch < 3; ch++) {
    let s = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) s += col[((y * SS + j) * w + x * SS + i) * 3 + ch];
    img[(y * W + x) * 3 + ch] = Math.round(255 * Math.max(0, Math.min(1, s / (SS * SS))));
  }
  return img;
}

function writePNG(file, rgb) {
  const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------------- the scene ----------------
const track = makeTrack();
const world = buildTrackMesh(track);
const sceneTris = [];
for (const p of world.parts) {
  for (let k = 0; k < p.idx.length; k += 3) {
    const v = (i) => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
    const g = (p.col[p.idx[k] * 3] + p.col[p.idx[k + 1] * 3] + p.col[p.idx[k + 2] * 3]) / 3;
    sceneTris.push([v(p.idx[k]), v(p.idx[k + 1]), v(p.idx[k + 2]), [g, g, g], { noFog: p.noFog }]);
  }
}
const here = path.dirname(new URL(import.meta.url).pathname);
const carTris = readGLB(path.join(here, '..', 'car_v3.glb'));

// the car on the road at distance s (m) round the lap, d metres left of centre, tilted to the ground like main.js
function carAt(s, d = 0) {
  const P = track.points, n = P.length, i = Math.round(s) % n, q = P[i];
  const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
  const loc = locate(track, x, y, i), g = groundAt(track, loc);
  const hx = g.slopeAlong * loc.tx - g.slopeSide * loc.ty, hy = g.slopeAlong * loc.ty + g.slopeSide * loc.tx;
  const up = norm([-hx, 1, hy]), c = Math.cos(q.heading), sn = Math.sin(q.heading);
  let fw = [c, hx * c + hy * sn, -sn]; fw = norm(sub(fw, up.map((v) => v * dot(fw, up))));
  const sd = cross(fw, up), o = [x, g.height - BASE, -y];
  const tf = (p) => [o[0] + fw[0] * p[0] + up[0] * p[1] + sd[0] * p[2], o[1] + fw[1] * p[0] + up[1] * p[1] + sd[1] * p[2], o[2] + fw[2] * p[0] + up[2] * p[1] + sd[2] * p[2]];
  return { tris: carTris.map(([a, b, cc, col]) => [tf(a), tf(b), tf(cc), col]), pos: o, heading: q.heading };
}
// a chase camera like the game's: 6.8 m behind, 2.3 m up, looking at the car
function chase(s, d = 0, back = 6.8, up = 2.3, fov = 60) {
  const car = carAt(s, d), c = Math.cos(car.heading), sn = Math.sin(car.heading);
  const pos = [car.pos[0] - c * back, car.pos[1] + up, car.pos[2] + sn * back];
  pos[1] = Math.max(pos[1], world.terrain.heightAt(pos[0], -pos[2]) - BASE + 1);
  return { car, cam: { pos, target: [car.pos[0], car.pos[1] + 0.9, car.pos[2]], fov } };
}
function pointAt(s, d = 0) { const q = track.points[Math.round(s) % track.points.length]; const x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d; return [x, q.h - q.h * 0 - d * Math.tan(q.bank) - BASE, -y]; }

const T = Object.fromEntries(track.turns.map((t) => [t.name.split(' ')[0], t.s]));
const views = [
  ['01_start_straight', chase(120)],
  ['02_city_temple_square', chase(T.T18 - 25)],
  ['03_river_ford', chase(T.T4 + 50)],
  ['03b_ford_from_the_bank', (() => { const F = track.points.filter((p) => p.ford); const m = F[Math.floor(F.length / 2)];
    const tgt = pointAt(m.s); const pos = pointAt(m.s - 70, -45); pos[1] += 9; return { car: carAt(m.s - 15), cam: { pos, target: tgt, fov: 55 } }; })()],
  ['04_ridge_crest_climb', chase(T.T6 - 50)],
  ['05_switchbacks', { car: carAt(T.T7 + 40), cam: { pos: (() => { const p = pointAt(T.T7 - 60, -40); p[1] += 35; return p; })(), target: pointAt(T.T8 + 5), fov: 60 } }],
  ['06_the_drop', chase(T.T11 - 30)],
  ['07_valley_hairpin', chase(T.T14 - 60)],
  ['08_overview', { car: null, cam: { pos: [250, 1150, -(-700)], target: [250, 0, -450], fov: 55, noFog: true } }],
];
fs.mkdirSync(OUT, { recursive: true });
const only = process.env.VIEW;
for (const [name, v] of views) {
  if (only && !name.includes(only)) continue;
  const t0 = Date.now();
  const img = render(v.car ? sceneTris.concat(v.car.tris) : sceneTris, v.cam);
  writePNG(path.join(OUT, name + '.png'), img);
  console.log(`${name}.png  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
