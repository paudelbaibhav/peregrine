// What the camera's views show of the car itself, measured on the model that is really drawn (not on the box that hits walls): every
// triangle of it is drawn into a small picture for every view, ahead, to both sides and behind, without a graphics card.
// Why (Dec 23 2026): the finished Sabre's nose reaches 11 cm further than the one the bumper view was set on, and the view looked out
// through the back of its grille. Every other check knew only the car's box, and passed.
//   node test/carviews.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { register } from 'node:module';
import { ORDER, VIEWS, createCameras } from '../cameras.js';
import { CARS } from '../cars/index.js';          // (node test/carviews.mjs degen kunai: those cars alone)
import { MX5_ND2 } from '../cars/mx5_nd2.js';
import { specOf } from '../car.js';
import { makeTrack, trackStep, placeOnGrid } from '../track.js';
import { createCar } from '../physics.js';

const root = new URL('../', import.meta.url), W = 160, HT = 90;
let bad = 0; const check = (n, ok, more) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${more}`); };

// the model's triangles in the car's frame (x forward, y up, z right): Float32Array of 9 a triangle, and each one's part
function carTriangles(file) {
  const b = fs.readFileSync(new URL(file, root)), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), o = 28 + n, T = [], part = [], names = [];
  const read = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], s = o + (v.byteOffset || 0) + (a.byteOffset || 0), size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1, 5122: 2, 5120: 1 }[a.componentType], w = { SCALAR: 1, VEC3: 3 }[a.type], st = v.byteStride || size * w, get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE', 5121: 'readUInt8', 5122: 'readInt16LE', 5120: 'readInt8' }[a.componentType], k = a.normalized ? { 5123: 65535, 5121: 255, 5122: 32767, 5120: 127 }[a.componentType] : 1; return { n: a.count, at: (q, c = 0) => b[get](s + q * st + c * size) / k }; };
  const of = (q) => { if (q.matrix) return q.matrix; const [x, y, z, w] = q.rotation || [0, 0, 0, 1], s = q.scale || [1, 1, 1], t = q.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };
  const mul = (a, c) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * c[j * 4 + k]; return r; };
  const walk = (i, up) => {
    const q = J.nodes[i], M = mul(up, of(q)); if (q.mesh != null) for (const p of J.meshes[q.mesh].primitives) {
      const V = read(p.attributes.POSITION), I = p.indices != null ? read(p.indices) : null, P = new Float32Array(V.n * 3), id = names.push(q.name) - 1; for (let k = 0; k < V.n; k++) { const x = V.at(k, 0), y = V.at(k, 1), z = V.at(k, 2); for (let c = 0; c < 3; c++) P[k * 3 + c] = M[c] * x + M[4 + c] * y + M[8 + c] * z + M[12 + c]; }
      for (let k = 0; k < (I ? I.n : V.n); k++) { const v = I ? I.at(k) : k; T.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (k % 3 === 2) part.push(id); }
    } for (const c of q.children || []) walk(c, M);
  };
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (const i of J.scenes[J.scene || 0].nodes) walk(i, I4); return { T: Float32Array.from(T), part, names };
}

// the car drawn from pos to target: the share of the picture it takes, the share seen from behind (the back of a panel: the lens is
// inside the bodywork), how near its nearest seen point is, and how far up the picture it reaches in the middle third (0 foot, 1 top)
function pictureOf(car, v, aspect = W / HT, skip = null) {
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const F = unit(sub(v.target, v.pos)), R = unit(cross(F, v.up)), U = cross(R, F), fy = 1 / Math.tan(v.fov * Math.PI / 360), fx = fy / aspect, D = new Float32Array(W * HT).fill(Infinity), who = new Int32Array(W * HT).fill(-1), back = new Uint8Array(W * HT), { T, part, names } = car, c = [[], [], []];
  for (let t = 0; t < part.length; t++) {
    if (skip && skip.test(names[part[t]])) continue;
    let front = false; for (let k = 0; k < 3; k++) { const x = T[t * 9 + k * 3] - v.pos[0], y = T[t * 9 + k * 3 + 1] - v.pos[1], z = T[t * 9 + k * 3 + 2] - v.pos[2]; c[k] = [x * R[0] + y * R[1] + z * R[2], x * U[0] + y * U[1] + z * U[2], x * F[0] + y * F[1] + z * F[2]]; if (c[k][2] > v.near) front = true; } if (!front) continue;
    const n = cross(sub(c[1], c[0]), sub(c[2], c[0])), away = dot(n, c[0]) < 0, poly = [];                              // (right, up, forward is a mirrored frame, so the sign turns)
    for (let k = 0; k < 3; k++) { const a = c[k], b = c[(k + 1) % 3]; if (a[2] > v.near) poly.push(a); if (a[2] > v.near !== b[2] > v.near) { const q = (v.near - a[2]) / (b[2] - a[2]); poly.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, v.near]); } }
    const S = poly.map((p) => [(p[0] / p[2] * fx * 0.5 + 0.5) * W, (0.5 - p[1] / p[2] * fy * 0.5) * HT, 1 / p[2]]);
    for (let k = 2; k < S.length; k++) {
      const [a, b, e] = [S[0], S[k - 1], S[k]], A = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]); if (Math.abs(A) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], e[0]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(a[0], b[0], e[0]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], e[1]) - 0.5)), y1 = Math.min(HT - 1, Math.floor(Math.max(a[1], b[1], e[1]) - 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, q = ((px - a[0]) * (e[1] - a[1]) - (py - a[1]) * (e[0] - a[0])) / A, r = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / A; if (q < 0 || r < 0 || q + r > 1) continue; const d = 1 / (a[2] + (b[2] - a[2]) * q + (e[2] - a[2]) * r), i = y * W + x; if (d < D[i]) { D[i] = d; who[i] = t; back[i] = away ? 1 : 0; } }
    }
  }
  let n = 0, inside = 0, near = Infinity, top = 0; const count = {}, behind = {};
  for (let i = 0; i < W * HT; i++) if (who[i] >= 0) { n++; const x = i % W, y = i / W | 0, k = names[part[who[i]]]; count[k] = (count[k] || 0) + 1; near = Math.min(near, D[i]); if (back[i]) { inside++; behind[k] = (behind[k] || 0) + 1; } if (x > W / 3 && x < W * 2 / 3) top = Math.max(top, 1 - y / HT); }
  const most = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e[0]).join(', '); return { share: n / (W * HT), inside: inside / (W * HT), near, top, parts: most(count), behind: most(behind), who, back };
}

// ---------------------------------------------------------------- the cars: every one in the list, and the MX-5 with the model it had
const cars = []; for (const c of CARS) { const m = await import('../cars/' + c.file); if (m.LOOK && !c.trial && (process.argv.length < 3 || process.argv.slice(2).includes(c.id))) cars.push({ name: c.title, spec: specOf(m), look: m.LOOK, model: carTriangles(m.LOOK.model.replace('./', '')) }); }
cars.push({ name: 'MX-5', spec: MX5_ND2, look: null, model: carTriangles('car_v3.glb') });
const track = makeTrack(), KEYS = { ahead: {}, left: { left: true }, right: { right: true }, behind: { left: true, right: true } }, pct = (x) => (x * 100).toFixed(1) + ' %';

// the body's matrix on a flat road, nodding and leaning (rad), and the way back into the car's own frame
function bodyOf(car, spec, [roll, pitch]) {
  const mid = spec.wheelbase * (0.5 - spec.frontWeight), c = Math.cos(car.yaw), s = Math.sin(car.yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const f = [c * cp, sp, -s * cp], u0 = [-c * sp, cp, s * sp], w0 = [s, 0, c], u = u0.map((v, k) => v * cr + w0[k] * sr), w = w0.map((v, k) => v * cr - u0[k] * sr);
  return [...f, 0, ...u, 0, ...w, 0, car.x + c * mid, car.z, -(car.y + s * mid), 1];
}
const home = (m, p, w) => { const d = [0, 1, 2].map((k) => p[k] - w * m[12 + k]); return [0, 4, 8].map((o) => d[0] * m[o] + d[1] * m[o + 1] + d[2] * m[o + 2]); };
const seenBy = (q, m, v, aspect) => pictureOf(q.model, { pos: home(m, v.pos, 1), target: home(m, v.target, 1), up: home(m, v.up, 0), fov: v.fov, near: v.near }, aspect);

// standing, flat out, braking hard, sliding round a bend, and into the wall
const MOMENTS = {
  standing: { v: 0 }, 'flat out': { v: 60, lean: [0, 0.01], input: { throttle: 1, brake: 0, steer: 0 } }, braking: { v: 40, lean: [0, -0.035], input: { throttle: 0, brake: 1, steer: 0 } },
  sliding: { v: 20, side: 5, lean: [0.045, 0], input: { throttle: 0.5, brake: 0, steer: 0.6 } }, 'a crash': { v: 28, turn: -0.9, lean: [-0.03, -0.03], input: { throttle: 1, brake: 0, steer: 0 }, steps: 240 },
};
for (const q of cars) {
  const wrong = [], bonnet = [], H = q.spec.bodyHalf; let n = 0, most = 0, near = 9, bare = true;
  for (const [name, M] of Object.entries(MOMENTS)) {
    const car = createCar(q.spec), st = placeOnGrid(track, car, 300); if (M.turn) car.yaw += M.turn; car.vx = M.v; car.vy = M.side || 0; car.gear = M.v > 30 ? 4 : 1;
    const cams = ORDER.flatMap((id) => Object.keys(KEYS).filter((k) => name === 'standing' || k === 'ahead' || k === 'behind').map((k) => { const c = createCameras({ spec: q.spec, look: q.look, track, heightAt: null, start: id }); Object.assign(c.keys, KEYS[k]); return { c, id, k, v: null }; }));
    const input = { handbrake: false, clutch: false, throttle: 0, brake: 0, steer: 0, ...M.input }; let m = null;
    for (let i = 0; i < (M.steps || 120); i++) { if (M.v) trackStep(track, car, input, 1 / 240, st); if (i % 4) continue; m = bodyOf(car, q.spec, M.lean || [0, 0]); for (const o of cams) o.v = o.c.step({ pose: { x: car.x, y: car.y, z: car.z, yaw: car.yaw }, car, ride: 0, body: m, base: 0, lean: M.lean || [0, 0], hint: st.hint }, 1 / 60); }
    for (const { c, id, k, v } of cams) {
      const what = `${id} ${k}, ${name}`, on = VIEWS[id].kind !== 'arm'; if (VIEWS[id].bare && k !== 'behind') { bare &&= !c.carSeen; continue; } if (!c.carSeen) { wrong.push(`${what}: the car is not drawn`); continue; }
      if (c.inside) continue;                                                                         // (the driver's seat: test/cockpit.mjs)
      const r = seenBy(q, m, v, k === 'ahead' && name === 'standing' ? 21 / 9 : 16 / 9); n++; most = Math.max(most, r.inside); near = Math.min(near, r.near);
      if (r.inside > 0.01) wrong.push(`${what}: ${pct(r.inside)} of the picture is the inside of the bodywork (${r.behind})`); if (r.near < 0.16) wrong.push(`${what}: ${r.parts} ${(r.near * 100).toFixed(0)} cm from the lens`);
      if (r.share > 0.45 || (on && r.top > 0.4)) wrong.push(`${what}: the car takes ${pct(r.share)} of the picture, up to ${pct(r.top)} of its height`); if (id === 'hood' && k === 'ahead') bonnet.push(r.share);
    }
  }
  check(`${q.name}: no view looks at the car from inside its bodywork, and none has a part of it before the lens`, !wrong.length, `${n} pictures standing, flat out, braking, sliding and crashing; ${wrong.slice(0, 6).join('; ') || `at most ${pct(most)} seen from behind, nothing nearer than ${(near * 100).toFixed(0)} cm`}`);
  check(`${q.name}: from the bumper the car is left out of the picture, also to the sides`, bare, 'so it does not matter how far a nose reaches');
  check(`${q.name}: the bonnet is in the bonnet view, low in the picture`, bonnet.every((x) => x > 0.06 && x < 0.35), bonnet.map(pct).join(', '));
  if (q.look) { const e = createCameras({ spec: q.spec, look: q.look, track }).views.hood.eye, f = q.look.screen.base, a = q.look.screen.slope * Math.PI / 180, off = (e[0] - f[0]) * Math.sin(a) + (e[1] - f[1]) * Math.cos(a); check(`${q.name}: the wipers never sweep before the bonnet's lens`, e[0] > f[0] + 0.03 && off > 0.18, `${((e[0] - f[0]) * 100).toFixed(0)} cm ahead of the glass's foot, ${(off * 100).toFixed(0)} cm off the glass`); }
}
// the driver's eye is measured by hand for each car: it looks out through the windscreen, not at the dash (glass left out)
const roadSeen = (q) => { const c = createCameras({ spec: q.spec, look: q.look, track, start: 'cockpit' }).views.cockpit, p = c.pitch * Math.PI / 180, e = c.eye, r = pictureOf(q.model, { pos: e, target: [e[0] + Math.cos(p), e[1] - Math.sin(p), e[2]], up: [0, 1, 0], fov: 60 + c.fov, near: 0.1 }, W / HT, /Glass(?!.*Frit)/); let n = 0, open = 0; for (let y = Math.round(HT * 0.34); y < HT * 0.5; y++) for (let x = Math.round(W * 0.35); x < W * 0.65; x++) { n++; if (r.who[y * W + x] < 0) open++; } return open / n; };
{ const L = cars.filter((q) => q.look), free = L.map(roadSeen), other = roadSeen(cars[cars.length - 1]); check('from the driver\'s seat the road ahead is in view', free.every((x) => x > 0.8) && other < 0.5, `${L.map((q, i) => `${q.name} ${pct(free[i])} of it free`).join(', ')}; a car whose seat nobody measured (the MX-5): ${pct(other)}`); }
{ // the picture of Dec 23, as it was: the lens 30 cm inside the nose, all nearer than 28 cm cut away, the car drawn
  const q = cars[0], x = q.spec.bodyHalf.centre + q.spec.bodyHalf.length - 0.3, y = q.spec.height * 0.46, r = pictureOf(q.model, { pos: [x, y, 0], target: [x + 10, y - 0.17, 0], up: [0, 1, 0], fov: 68, near: 0.28 });
  check('this test sees the fault it was made for', r.inside > 0.1, `the old bumper view of the finished Sabre: ${pct(r.inside)} of the picture is the back of ${r.behind}`);
}
{ // left out of the picture, still in the shadow (cull.js), and main.js does so
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true }; return n(s, c); }`));
  const { without, watchShadows } = await import('../cull.js'), thing = { visible: true }, saw = [], r = { shadowMap: { render() { saw.push(['shadow', thing.visible]); } } }; watchShadows(r);
  without(thing, () => { saw.push(['picture', thing.visible]); r.shadowMap.render(); saw.push(['picture', thing.visible]); }); r.shadowMap.render(); let threw = false; try { without(thing, () => { throw 1; }); } catch { threw = thing.visible; }
  const main = fs.readFileSync(new URL('main.js', root), 'utf8');
  check('left out of the picture the car still throws its shadow, and is back after it', saw.join() === 'picture,false,shadow,true,picture,false,shadow,true' && thing.visible && threw && /without\([^\n]*!cams\.carSeen \? model/.test(main), saw.map((a) => a.join(' ')).join(', '));
}
process.exit(bad ? 1 : 0);
