// How big the solid part of each tree and stone is, for the car's collisions (solids.js). Reads the baked models
// and writes the sizes into vegetation/trees.json (trunk: radius in m of the stem's foot, 0.2 to 0.5 m up, at scale 1) and
// vegetation/rocks.json (foot: centre offset and radius of the stone's body near the ground, at scale 1).
//   node tools/vegetation/solid_sizes.mjs
import fs from 'node:fs';
const dir = new URL('../../vegetation/', import.meta.url).pathname;

function meshPoints(file, match) {            // world-space vertices of the meshes whose node name matches
  const buf = fs.readFileSync(dir + file), jl = buf.readUInt32LE(12);
  const g = JSON.parse(buf.toString('utf8', 20, 20 + jl)), bin = 20 + jl + 8, pts = [];
  for (const n of g.nodes) {
    if (n.mesh === undefined || !match.test(n.name)) continue;
    const [tx, ty, tz] = n.translation || [0, 0, 0], [sx, sy, sz] = n.scale || [1, 1, 1];
    if (n.rotation && Math.abs(n.rotation[3]) < 0.9999) throw new Error(file + ': rotated node not handled');
    for (const pr of g.meshes[n.mesh].primitives) {
      const a = g.accessors[pr.attributes.POSITION], bv = g.bufferViews[a.bufferView];
      const off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), st = (bv.byteStride || 12) / 4;
      const f = new Float32Array(buf.buffer, buf.byteOffset + off, (a.count - 1) * st + 3);
      for (let k = 0; k < a.count; k++) pts.push([f[k * st] * sx + tx, f[k * st + 1] * sy + ty, f[k * st + 2] * sz + tz]);
    }
  }
  return pts;
}
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

const trees = JSON.parse(fs.readFileSync(dir + 'trees.json'));
for (const v of trees.variants) {
  const pts = meshPoints(v.glb, /trunk_0/);
  const ys = pts.map((p) => p[1]), y0 = Math.min(...ys);
  let band = pts.filter((p) => p[1] > 0.2 && p[1] < 0.5 && Math.hypot(p[0], p[2]) < 0.5);   // the stem where a bumper meets it, above the spread of its roots (higher up, pines carry low branches)
  if (v.kind === 'bush') band = pts.filter((p) => p[1] - y0 < 0.4);
  const cx = band.reduce((s, p) => s + p[0], 0) / band.length, cz = band.reduce((s, p) => s + p[2], 0) / band.length;
  const d = band.map((p) => Math.hypot(p[0] - cx, p[2] - cz));
  v.trunk = { r: +pct(d, 0.9).toFixed(3), cx: +cx.toFixed(3), cz: +cz.toFixed(3) };
  console.log(v.id, 'trunk radius', v.trunk.r, 'm at scale 1 (x', v.scale, 'in game)');
}
fs.writeFileSync(dir + 'trees.json', JSON.stringify(trees, null, 1) + '\n');

const rocks = JSON.parse(fs.readFileSync(dir + 'rocks.json'));
for (const v of rocks.variants) {
  const pts = meshPoints(v.glb, /_rock$/);
  const ys = pts.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  // the stone's body from a sixth to half its height up: what a bumper meets
  const band = pts.filter((p) => p[1] - y0 > (y1 - y0) / 6 && p[1] - y0 < (y1 - y0) / 2);
  const cx = band.reduce((s, p) => s + p[0], 0) / band.length, cz = band.reduce((s, p) => s + p[2], 0) / band.length;
  const r = pct(band.map((p) => Math.hypot(p[0] - cx, p[2] - cz)), 0.6);
  v.foot = { r: +r.toFixed(3), cx: +cx.toFixed(3), cz: +cz.toFixed(3), height: +(y1 - y0).toFixed(3) };
  console.log(v.id, 'foot', v.foot);
}
fs.writeFileSync(dir + 'rocks.json', JSON.stringify(rocks, null, 1) + '\n');
