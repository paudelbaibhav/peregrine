// Crash damage, the drawing half: bends the car's own mesh where damage.js says, a little a frame, and lets go of what came loose.
// DAMAGE_NOTES.md has the whole of it. What keeps it from ever costing a freeze:
//   Prepared while loading.  Behind every mesh's own points stands a second, finer copy of its panels, on the graphics card before the
//                            start. A whole car draws the first copy, exactly as it always did. The first hit only changes which part of
//                            the list is drawn; R changes it back. Nothing is made, loaded or compiled in a crash (warmup.js draws the hidden pieces once).
//   A little each frame.     Points are bent for at most BUDGET ms a frame, nearest to the hit first, as a real crash runs through a car
//                            (it takes 0.1 s there too), and only what moved is sent to the card.
//   One mesh for all views.  The mirrors, the reflections, the shadows and the corner shade see the same bent points, for nothing.
import { breathe, due } from './engine/breath.js';
import * as THREE from 'three';
import { createDamage, mend, takeHit, bend, reaches, fold, foldNoise, tent, hurtParts } from './damage.js';
import { pathOf } from './carjoin.js';
import { damageU } from './damagelook.js';

export const VIEW = { now: () => performance.now(), budget: 2.5, slice: 700, edge: 0.07, passes: 5, chunk: 9000 };
// the plain finishes of what is behind the skin, one spot of a small picture each (tools/car_inner/build.py uses the same list)
export const FINISH = [ // colour (sRGB), roughness, metal
  ['steel', 0x6e7276, 0.55, 0.75], ['alu', 0xa9adb2, 0.38, 0.95], ['black', 0x131416, 0.65, 0], ['foam', 0x4a4b4d, 0.95, 0], ['primer', 0x5c1a20, 0.6, 0.1], ['cast', 0x7d7f80, 0.62, 0.85], ['rubber', 0x0c0c0d, 0.85, 0], ['fins', 0x55585b, 0.6, 0.7],
  ['zinc', 0x8f9396, 0.45, 0.85], ['red', 0x8c1216, 0.45, 0.1], ['blue', 0x1c4b8a, 0.45, 0], ['white', 0xc9ccd0, 0.5, 0], ['copper', 0xa0623a, 0.4, 0.95], ['dirt', 0x2a2623, 0.95, 0], ['yellow', 0xc99a18, 0.5, 0], ['glass', 0xb8c4c0, 0.15, 0]];
const spotOf = (name) => { const i = FINISH.findIndex((f) => f[0] === name); return [((i % 4) + 0.5) / 4, (Math.floor(i / 4) + 0.5) / 4]; };
function finishMaterial(like) {
  const n = 4, k = 4, S = n * k, a = new Uint8Array(S * S * 4), o = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const [, c, r, m] = FINISH[Math.floor(y / k) * n + Math.floor(x / k)], q = (y * S + x) * 4; a.set([c >> 16, (c >> 8) & 255, c & 255, 255], q); o.set([255, Math.round(r * 255), Math.round(m * 255), 255], q); }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.needsUpdate = true; return t; };
  const m = like ? like.clone() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), orm = tex(o, false); m.map = tex(a, true); m.roughnessMap = m.metalnessMap = orm; m.color.setRGB(1, 1, 1); m.roughness = m.metalness = 1; m.name = 'Damage_Kit'; m.blending = THREE.NoBlending; return m;
}

// ---------------------------------------------------------------- finer triangles where a sheet has to fold
// tris: corner numbers into P, N, U (points, normals, picture coordinates). Edges longer than most are cut in the middle, on both of
// their triangles alike, so no crack opens. Returns the same, grown.
function finer(P, N, U, tris, most) {
  for (let pass = 0; pass < VIEW.passes; pass++) {
    const mid = new Map(), out = [], n = 1e7, at = (a, b) => {
      const k = a < b ? a * n + b : b * n + a; let m = mid.get(k); if (m !== undefined) return m;
      const l = Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]); if (l <= most) { mid.set(k, -1); return -1; }
      m = P.length / 3; const x = N[3 * a] + N[3 * b], y = N[3 * a + 1] + N[3 * b + 1], z = N[3 * a + 2] + N[3 * b + 2], q = Math.hypot(x, y, z) || 1;
      for (let c = 0; c < 3; c++) P.push((P[3 * a + c] + P[3 * b + c]) / 2); N.push(x / q, y / q, z / q); if (U) U.push((U[2 * a] + U[2 * b]) / 2, (U[2 * a + 1] + U[2 * b + 1]) / 2); mid.set(k, m); return m; };
    let cut = 0;
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2], x = at(a, b), y = at(b, c), z = at(c, a), k = (x >= 0) + (y >= 0) + (z >= 0); if (!k) { out.push(a, b, c); continue; } cut++;
      if (k === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (k === 1) { if (x >= 0) out.push(a, x, c, x, b, c); else if (y >= 0) out.push(a, b, y, a, y, c); else out.push(a, b, z, z, b, c); }
      else if (x < 0) out.push(c, z, y, z, a, b, z, b, y); else if (y < 0) out.push(a, x, z, x, b, c, x, c, z); else out.push(b, y, x, y, c, a, y, a, x);
    }
    tris = out; if (!cut) break;
  }
  return tris;
}

const v3 = () => new THREE.Vector3();
// ground(x, z): [height, slope along x, slope along z] of the ground there, three's axes. edge: the longest side a painted triangle may have (m)
export async function createDamageView({ spec, list, model, scene, inner = null, ground = null, edge = VIEW.edge }) {
  const body = model.getObjectByName('Car_Body') || model, t0 = performance.now(); model.updateMatrixWorld(true);
  const inv = body.matrixWorld.clone().invert(), names = Object.keys(list.parts), chunks = [], meshes = [], moved = [], M4 = new THREE.Matrix4();
  const partOf = (path, x, y, z) => { for (const n of names) { const p = list.parts[n], own = p.nodes.test(path); if (!own && !(p.with && p.with.test(path))) continue; const b = p.box; if (b && !(own && p.with) && ((b.x && (x < b.x[0] || x >= b.x[1])) || (b.y && (y < b.y[0] || y >= b.y[1])) || (b.z && (z < b.z[0] || z >= b.z[1])))) continue; return n; } return 'body'; };

  // ------------------------------------------------------------------ while loading: the finer copy
  const todo = []; body.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !/^(fx-|Driver)/.test(o.name)) todo.push(o); });
  let kit = null; for (const o of todo) { const m = o.material; if (!kit && m.isMeshStandardMaterial && m.map && m.roughnessMap && m.metalnessMap && !m.normalMap && !m.transparent) kit = m; }
  const inside = finishMaterial(kit);
  for (const mesh of todo) { await breathe();
    const g = mesh.geometry, P0 = g.attributes.position, N0 = g.attributes.normal, U0 = g.attributes.uv, I0 = g.index, home = pathOf(mesh, body);
    const pieces = mesh.userData.pieces || [{ path: home, v0: 0, vn: P0.count, i0: 0, in: I0 ? I0.count : P0.count }];
    M4.multiplyMatrices(inv, mesh.matrixWorld); const still = M4.elements.every((x, i) => Math.abs(x - (i % 5 === 0 ? 1 : 0)) < 1e-6);
    if (pieces.every((p) => list.keep.test(p.path.split('/').pop()) || list.keep.test(p.path))) continue;
    if (!still) { moved.push({ mesh, home: mesh.position.clone(), at: v3().setFromMatrixPosition(M4), part: partOf(home, M4.elements[12], M4.elements[13], M4.elements[14]) }); continue; }      // (a thing with a place of its own: moved whole)
    const same = [], groups = new Map(), idx = (i) => (I0 ? I0.getX(i) : i);
    for (const q of pieces) {
      if (list.keep.test(q.path) || list.keep.test(q.path.split('/').pop())) { for (let i = 0; i < q.in; i++) same.push(idx(q.i0 + i)); continue; }
      for (let i = q.i0; i < q.i0 + q.in; i += 3) {
        const a = idx(i), b = idx(i + 1), c = idx(i + 2), x = (P0.getX(a) + P0.getX(b) + P0.getX(c)) / 3, y = (P0.getY(a) + P0.getY(b) + P0.getY(c)) / 3, z = (P0.getZ(a) + P0.getZ(b) + P0.getZ(c)) / 3 + 0.02 * Math.sin(x * 41 + y * 63), n = partOf(q.path, x, y, z);
        // (the bodyshell itself in lengths, so one stretch of it is done in one go)
        const k = n === 'body' ? 'body|' + Math.floor((x + 3) / 0.8) + '|' + q.path : n + '|' + q.path; let G = groups.get(k); if (!G) groups.set(k, (G = { part: n, path: q.path, tris: [] })); G.tris.push(a, b, c);
      }
    }
    const mat = mesh.material.name || '', paint = list.paint.test(mat), clear = mesh.material.transparent; const made = []; let nv = P0.count, ni = (I0 ? I0.count : P0.count) + same.length; const coarse = I0 ? I0.count : P0.count;
    for (const G of [...groups.values()].sort((a, b) => (a.part < b.part ? -1 : 1))) { if (due()) await breathe();
      const map = new Map(), P = [], N = [], U = U0 ? [] : null; let T = new Array(G.tris.length);
      G.tris.forEach((v, i) => { let m = map.get(v); if (m === undefined) { m = P.length / 3; map.set(v, m); P.push(P0.getX(v), P0.getY(v), P0.getZ(v)); N.push(N0.getX(v), N0.getY(v), N0.getZ(v)); if (U) U.push(U0.getX(v), U0.getY(v)); } T[i] = m; });
      const p = list.parts[G.part], glass = p && p.glass; if (paint || glass === 'tempered' || !(clear || glass || list.light.test(mat))) T = finer(P, N, U, T, glass ? 0.035 : paint ? edge : edge * (p && p.with ? 1.3 : 1.7));
      let twin = 0; if (glass === 'laminated') { twin = P.length / 3; const k = T.length; for (let i = 0; i < 3 * twin; i++) { P.push(P[i]); N.push(-N[i]); } if (U) for (let i = 0; i < 2 * twin; i++) U.push(U[i]); for (let i = 0; i < k; i += 3) T.push(T[i] + twin, T[i + 2] + twin, T[i + 1] + twin); }      // (the game draws one side: from the seat a cracked screen needs an inner face)
      made.push({ G, P, N, U, T, twin, v0: nv, i0: ni }); nv += P.length / 3; ni += T.length;
    }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = U0 ? new Float32Array(nv * 2) : null, dmg = new Uint8Array(nv * 4), I = new Uint32Array(ni); for (let i = 0; i < P0.count; i++) { pos[3 * i] = P0.getX(i); pos[3 * i + 1] = P0.getY(i); pos[3 * i + 2] = P0.getZ(i); nrm[3 * i] = N0.getX(i); nrm[3 * i + 1] = N0.getY(i); nrm[3 * i + 2] = N0.getZ(i); if (uv) { uv[2 * i] = U0.getX(i); uv[2 * i + 1] = U0.getY(i); } }
    for (let i = 0; i < coarse; i++) I[i] = idx(i); I.set(same, coarse);
    const geo = new THREE.BufferGeometry(), A = (a, n, norm) => new THREE.BufferAttribute(a, n, norm), at = { position: A(pos, 3), normal: A(nrm, 3), aDamage: A(dmg, 4, true), ...(uv ? { uv: A(uv, 2) } : {}) }; for (const k in at) geo.setAttribute(k, at[k]);
    geo.setIndex(A(I, 1)); geo.setDrawRange(0, coarse); if (!g.boundingSphere) g.computeBoundingSphere(); geo.boundingSphere = g.boundingSphere.clone(); if (!g.boundingBox) g.computeBoundingBox(); geo.boundingBox = g.boundingBox.clone();
    const E = { mesh, geo, at, I, coarse, from: coarse, count: ni - coarse, on: false }; meshes.push(E); mesh.geometry = geo; g.dispose();
    for (const q of made) {
      const n = q.P.length / 3, p = list.parts[q.G.part]; pos.set(q.P, 3 * q.v0); nrm.set(q.N, 3 * q.v0); if (uv) uv.set(q.U, 2 * q.v0); for (let i = 0; i < q.T.length; i++) I[q.i0 + i] = q.T[i] + q.v0;
      const under = p && p.under === 'plastic' ? 255 : 0; for (let i = 0; i < n; i++) dmg[4 * (q.v0 + i) + 2] = q.twin && i >= q.twin ? 255 : under;
      const c = { E, part: q.G.part, path: q.G.path, mat, paint, clear, v0: q.v0, vn: n, i0: q.i0, in: q.T.length, T: Uint32Array.from(q.T), rest: Float32Array.from(q.P), N: Float32Array.from(q.N), lining: !!(p && p.with && p.with.test(q.G.path)) || /^Cabin_/.test(q.G.path), crisp: (p && p.crisp) ?? 1, stiff: (p && p.stiff) || 0, light: list.light.test(mat), lens: list.lens.test(mat), glass: p && p.glass };
      chunks.push(c);
    }
  }
  // what the car has behind its skin (tools/car_inner): In_Front, In_Rear, In_Side are shown where the skin is open, In_Part_<part> goes with that
  // part. An engine or a lamp's back is hard and moves whole; what the builder marked as soft (the spot's right half) bends and folds
  const behind = {}; if (inner) for (const o of inner.children) if (o.isMesh) { await breathe();
    const g = o.geometry, n = g.attributes.position.count, P0 = g.attributes.position.array, N0 = g.attributes.normal.array, U0 = g.attributes.uv.array, T0 = g.index.array, nm = /^In_(Part_)?(\w+)$/.exec(o.name), part = nm[1] ? nm[2] : null, up = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, key = new Map();
    for (let i = 0; i < n; i++) { const k = `${Math.round(P0[3 * i] * 2e3)},${Math.round(P0[3 * i + 1] * 2e3)},${Math.round(P0[3 * i + 2] * 2e3)}`, j = key.get(k); if (j === undefined) key.set(k, i); else up[find(i)] = find(j); }
    for (let i = 0; i < T0.length; i += 3) { up[find(T0[i])] = find(T0[i + 1]); up[find(T0[i + 1])] = find(T0[i + 2]); }
    const bits = new Map(), soft = (i) => (U0[2 * i] * 4) % 1 > 0.55; for (let i = 0; i < T0.length; i += 3) { const k = soft(T0[i]) ? -1 : find(T0[i]); (bits.get(k) || bits.set(k, []).get(k)).push(T0[i], T0[i + 1], T0[i + 2]); }
    const made = []; let nv = 0, ni = 0; for (const [k, tris] of bits) {
      const map = new Map(), P = [], N = [], U = []; let T = tris.map((v) => { let m = map.get(v); if (m === undefined) { m = map.size; map.set(v, m); P.push(P0[3 * v], P0[3 * v + 1], P0[3 * v + 2]); N.push(N0[3 * v], N0[3 * v + 1], N0[3 * v + 2]); U.push(U0[2 * v], U0[2 * v + 1]); } return m; });
      if (k === -1) T = finer(P, N, U, T, 0.16); made.push({ k, P, N, U, T: Uint32Array.from(T), v0: nv, i0: ni }); nv += P.length / 3; ni += T.length; }
    const pos = new Float32Array(3 * nv), nrm = new Float32Array(3 * nv), uv = new Float32Array(2 * nv), I = new Uint32Array(ni), geo = new THREE.BufferGeometry(), at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), uv: new THREE.BufferAttribute(uv, 2) };
    for (const k in at) geo.setAttribute(k, at[k]); geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2.9); const mesh = new THREE.Mesh(geo, inside); mesh.name = 'car-damage-' + nm[2]; mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false;
    const E = { mesh, geo, at, I, coarse: 0, from: 0, count: ni, on: false, inner: true };
    for (const q of made) { pos.set(q.P, 3 * q.v0); nrm.set(q.N, 3 * q.v0); uv.set(q.U, 2 * q.v0); for (let i = 0; i < q.T.length; i++) I[q.i0 + i] = q.v0 + q.T[i];
      chunks.push({ E, part: part || 'body', path: o.name, mat: 'inside', paint: false, clear: false, v0: q.v0, vn: q.P.length / 3, i0: q.i0, in: q.T.length, T: q.T, rest: Float32Array.from(q.P), N: Float32Array.from(q.N), crisp: part && /door/.test(part) ? 0.25 : 0.75, stiff: q.k === -1 ? 0 : 1, light: false, lens: false, inner: true }); }
    if (!part) { body.add(mesh); (behind[nm[2]] ??= []).push(mesh); }
  }
  // what every point needs to be bent and lit again: where it was, how it folds, which points are one, and how the sheet faced there
  for (const c of chunks) { if (due()) await breathe();
    const n = c.vn, R = c.rest, key = new Map(); c.now = R.slice(); c.e = new Float32Array(3 * n); c.w = new Float32Array(2 * n); c.weld = new Uint32Array(n); const seed = c.part === 'body' ? 0 : 1 + names.indexOf(c.part) * 3.7; c.lo = [9, 9, 9]; c.hi = [-9, -9, -9]; let k = 0;
    for (let i = 0; i < n; i++) {
      const x = R[3 * i], y = R[3 * i + 1], z = R[3 * i + 2], h = (c.glass === 'laminated' && i >= n / 2 ? 0.5 : 0) + Math.round(x * 4e3) * 4e8 + Math.round(y * 4e3) * 2e4 + Math.round(z * 4e3); let q = key.get(h); if (q === undefined) key.set(h, (q = k++)); c.weld[i] = q; const [a, b] = foldNoise(x + seed, y, z); c.w[2 * i] = a; c.w[2 * i + 1] = b;
      for (let j = 0; j < 3; j++) { c.lo[j] = Math.min(c.lo[j], R[3 * i + j]); c.hi[j] = Math.max(c.hi[j], R[3 * i + j]); }
    }
    c.welds = k; c.F = faces(c, R, new Float32Array(3 * k)); c.mid = [0, 1, 2].map((j) => (c.lo[j] + c.hi[j]) / 2); c.done = 0; c.dirty = false; c.job = -1;
  }
  const scratch = new Float32Array(3 * Math.max(1, ...chunks.map((c) => c.welds)));
  // each corner's direction, the average of the triangles that meet there
  function faces(c, P, S) {
    S.fill(0, 0, 3 * c.welds); const T = c.T, W = c.weld; for (let i = 0; i < T.length; i += 3) face(P, T[i], T[i + 1], T[i + 2], W, S);
    for (let i = 0; i < c.welds; i++) { const l = Math.hypot(S[3 * i], S[3 * i + 1], S[3 * i + 2]) || 1; S[3 * i] /= l; S[3 * i + 1] /= l; S[3 * i + 2] /= l; } return S;
  }
  function face(P, a, b, d, W, S) {
    const x = P[3 * a], y = P[3 * a + 1], z = P[3 * a + 2], ux = P[3 * b] - x, uy = P[3 * b + 1] - y, uz = P[3 * b + 2] - z, vx = P[3 * d] - x, vy = P[3 * d + 1] - y, vz = P[3 * d + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, d]) { const o = 3 * W[q]; S[o] += nx; S[o + 1] += ny; S[o + 2] += nz; }
  }

  // ------------------------------------------------------------------ the skin that meets a wall (a mirror or a lamp stops nothing), and a few points of every part
  const skinP = [], skinN = [], skinA = []; { const cell = new Map(), G = 0.11;
    for (const c of chunks) { if (due()) await breathe(); const p = list.parts[c.part]; if (c.inner || c.clear || (p && p.breaks != null) || !(c.paint || (p && /bumper|Bumper/.test(c.part)) || c.part === 'body')) continue; if (!c.paint && !/Plastic|Trim|Body/.test(c.mat)) continue; const R = c.rest, T = c.T;
      for (let i = 0; i < T.length; i += 3) { const a = 3 * T[i], b = 3 * T[i + 1], d = 3 * T[i + 2], u = [0, 1, 2].map((k) => R[b + k] - R[a + k]), v = [0, 1, 2].map((k) => R[d + k] - R[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-9) continue;
        const m = [0, 1, 2].map((k) => (R[a + k] + R[b + k] + R[d + k]) / 3), ax = n.map(Math.abs), major = ax[0] > ax[1] ? (ax[0] > ax[2] ? 0 : 2) : ax[1] > ax[2] ? 1 : 2, k = m.map((x) => Math.floor(x / G)).join() + (n[major] > 0 ? '+' : '-') + major; let q = cell.get(k); if (!q) cell.set(k, (q = { p: [0, 0, 0], n: [0, 0, 0], a: 0 })); q.a += l / 2; for (let j = 0; j < 3; j++) { q.p[j] += m[j] * l / 2; q.n[j] += n[j] / 2; } } }
    for (const q of cell.values()) { const l = Math.hypot(...q.n); if (l < 1e-7) continue; skinP.push(...q.p.map((x) => x / q.a)); skinN.push(...q.n.map((x) => x / l)); skinA.push(l); } }
  const D = createDamage(spec, list, { P: Float32Array.from(skinP), N: Float32Array.from(skinN), area: Float32Array.from(skinA) });
  const byPart = {}; for (const c of chunks) (byPart[c.part] ??= []).push(c);
  for (const n of names) { const cs = (byPart[n] || []).filter((c) => !c.inner), all = cs.reduce((s, c) => s + c.vn, 0), step = Math.max(1, Math.floor(all / 26)), P = D.parts[n]; let k = 0; for (const c of cs) for (let i = 0; i < c.vn; i++) if (k++ % step === 0) P.points.push([c.rest[3 * i], c.rest[3 * i + 1], c.rest[3 * i + 2]]); P.rest = P.points.map((p) => p.slice()); if (P.tent) P.ends = [P.tent.from.slice(), P.tent.to.slice()]; }

  // ------------------------------------------------------------------ the other side of the sheets; and the small stuff of a part that can come loose
  // A loose part is drawn in two goes, its paint and the rest: all its plastic, trim and metal is copied into one buffer in the plain finishes above, with
  // the backs of its sheets. Whatever is listed in OWN keeps its own material. So a wreck in pieces costs a few draws more, not a hundred
  const SHEET = 0.0022, OWN = /Paint|Leather|CabinPlastic|Plate$|Mirror_/, like = (m) => (/Reflector/.test(m) ? 'red' : /Lens/.test(m) ? 'glass' : /Leather|Suede|Cabin|Stitch|Carpet/.test(m) ? 'rubber' : /Headliner/.test(m) ? 'foam' : 'black');
  const back = (() => {
    const L = []; for (const c of chunks) { const p = list.parts[c.part], loose = p && !p.glass && !p.stays && (p.loose != null || p.off != null); c.copies = [];
      if (loose && (c.inner || (!OWN.test(c.mat) && !c.clear && !c.light))) L.push({ c, side: 1, spot: c.inner ? null : spotOf(like(c.mat)) });
      if (!c.inner && !c.clear && ((c.paint && (!p || p.back)) || (p && p.back === 'plastic' && /Plastic|Trim|Kit/.test(c.mat)))) L.push({ c, side: -1, spot: spotOf(p && p.back === 'plastic' ? 'black' : 'primer') }); }
    if (!L.length) return null; L.sort((x, y) => (y.c.part === 'body') - (x.c.part === 'body'));      // (the shell's own first: only that is drawn here. A loose part draws its own)
    let nv = 0, ni = 0, bare = 0; for (const { c } of L) { nv += c.vn; ni += c.in; } const pos = new Float32Array(3 * nv), nrm = new Float32Array(3 * nv), uv = new Float32Array(2 * nv), I = new Uint32Array(ni); let a = 0, b = 0;
    for (const q of L) { const { c, side, spot } = q, own = c.E.at.uv; q.v0 = a; q.i0 = b; c.copies.push(q); for (let i = 0; i < c.vn; i++) { uv[2 * (a + i)] = spot ? spot[0] : own.array[2 * (c.v0 + i)]; uv[2 * (a + i) + 1] = spot ? spot[1] : own.array[2 * (c.v0 + i) + 1]; }
      for (let i = 0; i < c.in; i += 3) { I[b + i] = a + c.T[i]; I[b + i + 1] = a + c.T[i + (side > 0 ? 1 : 2)]; I[b + i + 2] = a + c.T[i + (side > 0 ? 2 : 1)]; } a += c.vn; b += c.in; if (c.part === 'body') bare = b; }
    const g = new THREE.BufferGeometry(), at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), uv: new THREE.BufferAttribute(uv, 2) }; for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(I, 1)); g.setDrawRange(0, bare); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2.9);
    const m = new THREE.Mesh(g, inside); m.name = 'car-damage-back'; m.castShadow = false; m.receiveShadow = true; m.visible = false; body.add(m); return { mesh: m, at, I };
  })();
  function copy(c) { const P = c.E.at.position.array, N = c.E.at.normal.array; for (const { v0, side } of c.copies) { const p = back.at.position.array, n = back.at.normal.array, d = side > 0 ? 0 : SHEET, v = 3 * v0, s = 3 * c.v0; for (let i = 0; i < 3 * c.vn; i++) { p[v + i] = P[s + i] - N[s + i] * d; n[v + i] = N[s + i] * side; } } }
  for (const c of chunks) { copy(c); if (due()) await breathe(); }
  // ------------------------------------------------------------------ loose parts: the same points, a list of their own, a place of their own
  const loose = {}; for (const n of names) {
    const p = D.parts[n]; if (p.glass || p.stays || (p.loose == null && p.off == null)) continue; const g = new THREE.Group(); g.name = 'car-loose-' + n; g.matrixAutoUpdate = false; g.visible = false;
    const add = (at, I, mat, was) => { const q = new THREE.BufferGeometry(); for (const k in at) q.setAttribute(k, at[k]); q.setIndex(new THREE.BufferAttribute(I, 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(...mid), rad); const m = new THREE.Mesh(q, mat); m.name = 'car-loose-' + (mat.name || 'part'); m.castShadow = /Paint/.test(mat.name); m.receiveShadow = true; g.add(m); };
    const cs = (byPart[n] || []).filter((c) => !c.light); if (!cs.length) continue; const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const c of cs) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c.lo[k]); hi[k] = Math.max(hi[k], c.hi[k]); } const mid = lo.map((x, k) => (x + hi[k]) / 2), rad = Math.hypot(...hi.map((x, k) => x - lo[k])) / 2 * 1.4 + 0.1;
    const by = new Map(); for (const c of cs) if (!c.copies.some((q) => q.side > 0) && !c.clear) (by.get(c.E) || by.set(c.E, []).get(c.E)).push(c); for (const [E, l] of by) { const I = new Uint32Array(l.reduce((s, c) => s + c.in, 0)); let b = 0; for (const c of l) { I.set(E.I.subarray(c.i0, c.i0 + c.in), b); b += c.in; } add(E.at, I, E.mesh.material, E.mesh); }
    const bs = cs.flatMap((c) => c.copies.map((q) => [c, q])); if (bs.length) { const I = new Uint32Array(bs.reduce((s, [c]) => s + c.in, 0)); let b = 0; for (const [c, q] of bs) { I.set(back.I.subarray(q.i0, q.i0 + c.in), b); b += c.in; } add(back.at, I, inside); }
    body.add(g); loose[n] = { part: p, group: g, lo, hi, mid, home: mid, ang: 0, w: 0, fly: null, hinge: p.hinge || p.hang || null, tilt: new THREE.Quaternion() };
  }
  // the glass panes that fall out leave a few teeth in the frame
  for (const c of chunks) if (c.glass === 'tempered') { const e = new Map(), T = c.T, W = c.weld, k = (a, b) => (W[a] < W[b] ? W[a] * 1e6 + W[b] : W[b] * 1e6 + W[a]); for (let i = 0; i < T.length; i += 3) for (let j = 0; j < 3; j++) { const q = k(T[i + j], T[i + (j + 1) % 3]); e.set(q, (e.get(q) || 0) + 1); } c.teeth = new Uint8Array(T.length / 3); for (let i = 0; i < T.length; i += 3) { let rim = false; for (let j = 0; j < 3; j++) if (e.get(k(T[i + j], T[i + (j + 1) % 3])) === 1) rim = true; c.teeth[i / 3] = rim && (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 < 0.42 ? 1 : 0; } }
  // the windscreen has a crack picture of its own, so its material is its own (the same shader)
  const screen = chunks.find((c) => c.glass === 'laminated'); if (screen) { screen.E.mesh.material = screen.E.mesh.material.clone(); screen.E.mesh.material.userData.cracks = true; }
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((t) => { const node = model.getObjectByName('Wheel_' + t); if (!node) return null; const at = node.getWorldPosition(v3()).applyMatrix4(inv); if (Math.abs(at.x) < 0.1) { const s = model.getObjectByName(`Wheel_${t}_Steer`) || node; s.getWorldPosition(at).applyMatrix4(inv); } return { node, home: node.position.clone(), turn: node.quaternion.clone(), pivot: at, now: at.toArray(), e: [0, 0, 0] }; });
  const readyIn = performance.now() - t0;

  // ------------------------------------------------------------------ a hit
  let queue = [], hits = D.hits, job = null; const events = [], whole = { headL: 1, headR: 1, tailL: 1, tailR: 1 }, open = { front: false, rear: false, side: false };
  function show(E) { if (!E.on) { E.on = true; E.geo.setDrawRange(E.from, E.count); } }
  // q: as takeHit wants it (contactOf in damage.js)
  // from: { m, v }: where the body stood and how fast it went when this hit was taken (the replay puts old hits back, cardamage.js); left out: now
  let from = null; function hit(q, was = null) { from = was; const h = hit1(q); from = null; return h; }
  function hit1(q) {
    if (stale.length) freshen(Infinity); const h = takeHit(D, q); if (!h) return null; if (hits.length >= 64) return h; hits.push(h);
    for (const p of Object.values(D.parts)) if (p.ends) for (const e of p.ends) bend(h, e, [0, 0, 0]);
    for (const c of hurtParts(D, h, q.vn > 5 ? (q.vn - 5) * 0.02 : 0)) change(c.part, c.from, c.to, h, q);
    for (const w of wheels) if (w) { const p = w.now, was = p.slice(); bend(h, p, w.e); for (const k of [0, 2]) p[k] = was[k] + (p[k] - was[k]) * 0.62; p[1] = was[1]; setWheel(w); }
    for (const m of moved) { const p = m.at.toArray(), was = p.slice(); if (bend(h, p, [0, 0, 0])) { m.mesh.position.x += p[0] - was[0]; m.mesh.position.y += p[1] - was[1]; m.mesh.position.z += p[2] - was[2]; m.at.fromArray(p); } }
    if (screen && (h.depth > 0.30 || D.parts.screen?.state === 'broken')) crack(h, q);
    const c0 = q.at || [0, 0.6, 0]; for (const c of chunks) if (reaches(h, c.lo, c.hi)) { show(c.E); c.near = Math.hypot(c.mid[0] - h.n[0] * -2, c.mid[2] - h.n[2] * -1) + 0 * c0[0]; if (!queue.includes(c)) queue.push(c); }
    queue.sort((a, b) => a.near - b.near); if (Math.max(-h.n[0], 0) * h.depth > 0.10) { open.front = true; } if (Math.max(h.n[0], 0) * h.depth > 0.10) open.rear = true; if (Math.abs(h.n[2]) * h.depth > 0.12) open.side = true; showInside();
    events.push({ type: 'crush', depth: h.depth, n: h.n, kind: h.kind }); return h;
  }
  function setWheel(w) {      // pushed back, and turned by the push: the side that was hit goes in
    const d = [0, 1, 2].map((k) => w.now[k] - w.pivot.getComponent(k)), far = Math.hypot(d[0], d[2]), k = far > 0.26 ? 0.26 / far : 1; w.node.position.copy(w.home).add(v3().set(d[0] * k, 0, d[2] * k));
    const s = Math.sign(w.pivot.z) || 1, f = Math.sign(w.pivot.x) || 1, toe = Math.max(-0.5, Math.min(0.5, (-d[0] * f * 1.1 - d[2] * s * 1.6) * k)) * s * f, camber = Math.max(-0.22, Math.min(0.22, (far * k) * 0.8)) * s; w.node.quaternion.copy(w.turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(camber, toe, 0)));
  }
  function showInside() { for (const z in behind) if (open[z.toLowerCase()]) for (const m of behind[z]) m.visible = true; if (back) back.mesh.visible = open.front || open.rear || open.side; }

  // ---- a part changes
  const ZERO = (E, a, n) => { E.I.fill(0, a, a + n); const x = E.geo.index; x.addUpdateRange(a, n); x.needsUpdate = true; };
  function hide(c) { if (c.gone) return; c.gone = true; show(c.E); ZERO(c.E, c.i0, c.in); }
  function thin(c, keep) { if (c.gone) return; show(c.E); for (let i = 0; i < c.in; i += 3) if (!keep(i / 3)) c.E.I.fill(0, c.i0 + i, c.i0 + i + 3); const x = c.E.geo.index; x.addUpdateRange(c.i0, c.in); x.needsUpdate = true; }
  function change(p, from, to, h) {
    const cs = byPart[p.name] || [], rnd = (i, k) => { const x = Math.sin(i * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); };
    if (p.lamp) whole[p.lamp] = 0;
    if (p.glass === 'tempered') { for (const c of cs) { thin(c, (i) => c.teeth[i]); c.gone = true; } events.push({ type: 'glass', at: mid(p), n: h.n, size: size(p) }); return; }
    if (p.glass) return;
    if (from === 'whole' && p.breaks != null) { for (const c of cs) { if (c.light) hide(c); else if (c.lens || c.clear) { const s = p.points.length; thin(c, (i) => { const t = 3 * c.T[3 * i], q = foldNoise(c.rest[t] * 3, c.rest[t + 1] * 3 + s, c.rest[t + 2] * 3)[1]; return q > 0.22 + 0.2 * rnd(i, 1); }); } else if (/Mirror_[LR]/.test(c.mat)) thin(c, (i) => rnd(i, 2) < 0.6); } events.push({ type: 'lamp', at: mid(p), n: h.n, size: 0.3 }); }
    if (to === 'loose' || to === 'off') { const L = loose[p.name]; if (!L) { if (to === 'off') { for (const c of cs) hide(c); events.push({ type: 'part', at: mid(p), n: h.n, name: p.name }); } return; }
      for (const c of cs) hide(c); for (const m of moved) if (m.part === p.name) m.mesh.visible = false; L.group.visible = true; if (from !== 'loose') { L.ang = L.hinge && L.hinge.rest ? 0 : 0.02; L.w = 0; place(L); } if (to === 'off') letGo(L, h); events.push({ type: to === 'off' ? 'part' : 'hang', at: mid(p), n: h.n, name: p.name }); }
  }
  const mid = (p) => { const m = [0, 0, 0]; for (const q of p.points) for (let k = 0; k < 3; k++) m[k] += q[k] / p.points.length; return m; }, size = (p) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of p.points) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return Math.hypot(...hi.map((x, k) => x - lo[k])); };
  // the windscreen: glued glass cracks into a web round where it was struck, and stays
  let webs = 0; function crack(h, q) {
    const P = screen.rest; let best = 0, bd = -9; const side = h.l ? h.q * h.l[2] : 0; for (let i = 0; i < screen.vn; i++) { const s = -(P[3 * i] * h.n[0] + P[3 * i + 1] * 0.8 * (h.n[1] || 0) + P[3 * i + 2] * h.n[2]) - 0.35 * Math.abs(P[3 * i + 2] - side - 0.30 * Math.sin(webs * 2.4 + 1)) - 0.25 * P[3 * i + 1]; if (s > bd) { bd = s; best = i; } }
    const U = damageU.uCracks.value, k = webs % U.length, big = Math.min(1, 0.35 + h.depth * 1.1); U[k].set(P[3 * best] - 0.10 - 0.1 * (webs % 2), P[3 * best + 1] + 0.06, P[3 * best + 2], Math.max(U[k].w, big)); webs++; show(screen.E); if (webs === 1) events.push({ type: 'screen', at: [P[3 * best], P[3 * best + 1], P[3 * best + 2]], n: h.n });
  }

  // ------------------------------------------------------------------ bending, a slice at a time
  const p = [0, 0, 0], e = [0, 0, 0], N = [0, 0, 0];
  function start(c) { c.fresh = D.count; if (!c.dirty) { c.now.set(c.rest); c.e.fill(0); c.done = 0; } c.dirty = true; const t = D.parts[c.part] && D.parts[c.part].tent; let short = 0; if (t) { const E = D.parts[c.part].ends, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); short = d(t.from, t.to) - d(E[0], E[1]); }
    const k = c.stiff, mv = [0, 0, 0]; if (k) { p[0] = c.mid[0]; p[1] = c.mid[1]; p[2] = c.mid[2]; c.at ??= c.mid.slice(); for (let j = c.done; j < hits.length; j++) bend(hits[j], c.at, e); for (let j = 0; j < 3; j++) mv[j] = c.at[j] - c.mid[j]; }
    return { c, i: 0, step: 0, to: hits.length, t, short, mv }; }
  function work(J, until) {
    const { c } = J, P = c.E.at.position.array, NN = c.E.at.normal.array, A = c.E.at.aDamage && c.E.at.aDamage.array, S = scratch;
    while (true) {
      if (J.step === 0) {
        const end = Math.min(c.vn, J.i + VIEW.slice); for (let i = J.i; i < end; i++) {
          const o = 3 * i, x0 = c.rest[o], y0 = c.rest[o + 1], z0 = c.rest[o + 2]; p[0] = c.now[o]; p[1] = c.now[o + 1]; p[2] = c.now[o + 2]; e[0] = c.e[o]; e[1] = c.e[o + 1]; e[2] = c.e[o + 2]; let went = 0; for (let j = c.done; j < J.to; j++) went += bend(hits[j], p, e);
          c.now[o] = p[0]; c.now[o + 1] = p[1]; c.now[o + 2] = p[2]; c.e[o] = e[0]; c.e[o + 1] = e[1]; c.e[o + 2] = e[2]; N[0] = c.N[o]; N[1] = c.N[o + 1]; N[2] = c.N[o + 2];
          const q = 3 * (c.v0 + i), el = Math.hypot(e[0], e[1], e[2]); let f = c.glass || c.stiff === 1 ? 0 : fold([x0, y0, z0], N, e, c.crisp * (1 - 0.8 * c.stiff), c.w[2 * i], c.w[2 * i + 1]), up = 0; if (c.lining && el > 0.01) { const k = 0.075 * Math.min(1, el * 3) / el; f *= 0.15; p[0] += e[0] * k; p[1] += e[1] * k; p[2] += e[2] * k; }      // (it lies on the sheet's inner side, and stays before its folds)
         
          if (J.t && J.short > 0.004) { const T = J.t, L = T.to[0] - T.from[0]; up = tent(Math.abs(L), J.short, (x0 - T.from[0]) / L, T.at + 0.05 * c.w[2 * i], T.most); }
          const k = c.stiff; for (let j = 0; j < 3; j++) { const own = p[j] + N[j] * f; P[q + j] = k ? own * (1 - k) + (c.rest[o + j] + J.mv[j]) * k : own; } P[q + 1] += up;
          if (!A) continue; const a = 4 * (c.v0 + i), head = -(N[0] * e[0] + N[1] * e[1] + N[2] * e[2]) / (el || 1); A[a + 1] = Math.min(255, Math.sqrt(Math.max(0, 1 - head * head)) * el * 300); if (went > 0.004) A[a] = Math.min(255, Math.max(A[a], (head > 0.3 ? 92 * Math.min(1, (head - 0.3) * 2.5) : 0) * Math.min(1, el * 2) * (0.7 + 0.5 * c.w[2 * i + 1]) + 26 * Math.min(1, el)));
        }
        J.i = end; if (end >= c.vn) { J.step = 1; J.i = 0; S.fill(0, 0, 3 * c.welds); }
      } else if (J.step === 1) {
        const T = c.T, W = c.weld, end = Math.min(T.length, J.i + 3 * VIEW.slice), o = c.v0; for (let i = J.i; i < end; i += 3) face3(P, T[i] + o, T[i + 1] + o, T[i + 2] + o, W[T[i]], W[T[i + 1]], W[T[i + 2]], S); J.i = end; if (end >= T.length) { J.step = 2; J.i = 0; }
      } else if (J.step === 2) {
        const end = Math.min(c.vn, J.i + 2 * VIEW.slice), F = c.F; for (let i = J.i; i < end; i++) {
          const w = 3 * c.weld[i], q = 3 * (c.v0 + i), l = Math.hypot(S[w], S[w + 1], S[w + 2]) || 1, bx = S[w] / l, by = S[w + 1] / l, bz = S[w + 2] / l, ax = F[w], ay = F[w + 1], az = F[w + 2], x = c.N[3 * i], y = c.N[3 * i + 1], z = c.N[3 * i + 2], d = ax * bx + ay * by + az * bz;
          if (d > 0.99995 || d < -0.95) { NN[q] = x; NN[q + 1] = y; NN[q + 2] = z; continue; } const sx = ax + bx, sy = ay + by, sz = az + bz, s = (sx * x + sy * y + sz * z) / (1 + d), g = 2 * (ax * x + ay * y + az * z); NN[q] = x - s * sx + g * bx; NN[q + 1] = y - s * sy + g * by; NN[q + 2] = z - s * sz + g * bz;
        }
        J.i = end; if (end >= c.vn) { finish(c, J.to); return true; }
      }
      if (VIEW.now() > until) return false;
    }
  }
  function face3(P, a, b, d, wa, wb, wd, S) {
    const x = P[3 * a], y = P[3 * a + 1], z = P[3 * a + 2], ux = P[3 * b] - x, uy = P[3 * b + 1] - y, uz = P[3 * b + 2] - z, vx = P[3 * d] - x, vy = P[3 * d + 1] - y, vz = P[3 * d + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let o = 3 * wa; S[o] += nx; S[o + 1] += ny; S[o + 2] += nz; o = 3 * wb; S[o] += nx; S[o + 1] += ny; S[o + 2] += nz; o = 3 * wd; S[o] += nx; S[o + 1] += ny; S[o + 2] += nz;
  }
  let sent = 0; const send = (at, from, n) => { const k = at.itemSize; at.addUpdateRange(from * k, n * k); at.needsUpdate = true; sent += n * k * at.array.BYTES_PER_ELEMENT; };
  function copyAndSend(c) { if (!c.copies.length) return; copy(c); for (const q of c.copies) { send(back.at.position, q.v0, c.vn); send(back.at.normal, q.v0, c.vn); } }
  function finish(c, to) {
    c.done = to; const lo = c.lo, hi = c.hi; lo.fill(9); hi.fill(-9); for (let i = 0; i < c.vn; i++) for (let k = 0; k < 3; k++) { const x = c.now[3 * i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    for (const a of ['position', 'normal', 'aDamage']) if (c.E.at[a]) send(c.E.at[a], c.v0, c.vn); copyAndSend(c);
  }
  // ------------------------------------------------------------------ what hangs, and what has come off
  const Q = new THREE.Quaternion(), ax = v3(), t1 = v3(), t2 = v3();
  function place(L) { const H = L.hinge; if (!H) { L.group.matrix.identity(); return; } ax.set(...H.axis).normalize(); Q.setFromAxisAngle(ax, L.ang); L.group.matrix.makeRotationFromQuaternion(Q); t1.set(...H.at); t2.copy(t1).applyQuaternion(Q); L.group.matrix.setPosition(t1.sub(t2)); }
  // a: the car's push in its own frame (m/s2: forward, up, right); v: its speed
  function swing(L, dt, a, g) {
    const H = L.hinge; if (!H) return; const c = L.mid, r = t1.set(c[0] - H.at[0], c[1] - H.at[1], c[2] - H.at[2]); ax.set(...H.axis).normalize(); r.applyAxisAngle(ax, L.ang); const F = t2.set(g[0] - a[0], g[1] - a[1], g[2] - a[2]), I = Math.max(0.05, r.lengthSq() * 1.3), tq = r.cross(F).dot(ax) / I, lim = H.open || [0, H.swing];
    L.w += (tq - (H.rest != null ? (L.ang - H.rest) * 60 : 0)) * dt; L.w *= Math.exp(-dt * (H.rest != null ? 5 : 2.2)); L.ang += L.w * dt; const [lo, hi] = H.open || [Math.min(0, lim[1]), Math.max(0, lim[1])]; const was = Math.abs(L.w); if (L.ang < lo) { L.ang = lo; L.w = Math.abs(L.w) * 0.25; } else if (L.ang > hi) { L.ang = hi; L.w = -Math.abs(L.w) * 0.25; } else { place(L); return; } if (was > 0.8) events.push({ type: 'knock', name: L.part.name, v: was * Math.sqrt(I) }); place(L);
  }
  let practice = null;
  function letGo(L, h) {
    place(L); body.updateWorldMatrix(true, false); { L.lo.fill(9); L.hi.fill(-9); for (const q of L.part.points) for (let k = 0; k < 3; k++) { L.lo[k] = Math.min(L.lo[k], q[k]); L.hi[k] = Math.max(L.hi[k], q[k]); } L.mid = L.lo.map((x, k) => (x + L.hi[k]) / 2); }      // (as it is now, bent)
    const here = from ? new THREE.Matrix4().fromArray(from.m) : body.matrixWorld, M = new THREE.Matrix4().multiplyMatrices(here, L.group.matrix), c = new THREE.Vector3(...L.mid), at = c.clone().applyMatrix4(M), q = new THREE.Quaternion().setFromRotationMatrix(M), n = new THREE.Vector3(...h.n).transformDirection(here), r = dice(L.part.name, D.count);      // (the same throw every time this crash is seen)
    L.fly = { at, q, c, v: v3().copy(from ? pv.set(...from.v) : vel).multiplyScalar(0.75).addScaledVector(n, 1.2 + 1.5 * r()).add(v3().set((r() - 0.5) * 2, 1.4 + 1.6 * r(), (r() - 0.5) * 2)), w: v3().set((r() - 0.5) * 7, (r() - 0.5) * 5, (r() - 0.5) * 7), rest: 0, half: [0, 1, 2].map((k) => (L.hi[k] - L.lo[k]) / 2), feet: L.part.points.filter((_, i, all) => i % Math.ceil(all.length / 16) === 0).map((o) => o.map((x, k) => x - L.mid[k])) };
    (practice || scene).add(L.group); L.group.traverse((o) => { if (o.isMesh) o.layers.disable(5); }); flyTo(L);
  }
  function flyTo(L) { const F = L.fly; L.group.matrix.makeRotationFromQuaternion(F.q).setPosition(t1.copy(F.c).applyQuaternion(F.q).negate().add(F.at)); L.group.matrixWorldNeedsUpdate = true; }
  const ZERO3 = [0, 0, 0], DOWN = [0, -9.81, 0], vel = v3(), corner = v3(), arm = v3(), pv = v3(), dq = new THREE.Quaternion();
  function fall(L, dt) {
    const F = L.fly; if (F.rest > 0.5) return; F.v.y -= 9.81 * dt; F.at.addScaledVector(F.v, dt); dq.set(F.w.x * dt / 2, F.w.y * dt / 2, F.w.z * dt / 2, 0).multiply(F.q); F.q.set(F.q.x + dq.x, F.q.y + dq.y, F.q.z + dq.z, F.q.w + dq.w).normalize();
    // some of its own points against the ground: each that is in pushes back, and drags
    const G = ground ? ground(F.at.x, F.at.z) : [0, 0, 0]; let deep = 0, n = 0, hard = 0; const r2 = (F.half[0] ** 2 + F.half[1] ** 2 + F.half[2] ** 2) / 3 + 0.02; for (const o of F.feet) { corner.set(o[0], o[1], o[2]).applyQuaternion(F.q); const y = F.at.y + corner.y, d = G[0] + G[1] * corner.x + G[2] * corner.z - y; if (d <= 0) continue; n++; deep = Math.max(deep, d);
      pv.crossVectors(F.w, corner).add(F.v); const vn = pv.y; if (-vn > hard) hard = -vn; if (vn < 0) { const j = -vn * 1.18 / (1 + (corner.x ** 2 + corner.z ** 2) / r2); const vt = Math.hypot(pv.x, pv.z), f = vt > 1e-3 ? Math.min(0.55 * j, vt * 0.5) / vt : 0; arm.set(-pv.x * f, j, -pv.z * f); F.v.add(arm); F.w.add(corner.clone().cross(arm).divideScalar(r2)); } }
    F.quiet = (F.quiet || 0) - dt; if (hard > 0.5 && F.quiet <= 0) { F.quiet = 0.07; events.push({ type: 'land', name: L.part.name, v: hard, world: [F.at.x, F.at.y, F.at.z] }); }      // (heard, not drawn)
    if (n) { F.at.y += deep * 0.8; F.w.multiplyScalar(Math.exp(-dt * 4)); if (F.v.lengthSq() < 0.05 && F.w.lengthSq() < 0.3) F.rest += dt; else F.rest = 0; if (F.rest > 0.5) events.push({ type: 'rest' }); }
    flyTo(L);
  }

  // ------------------------------------------------------------------ scraped paint
  // the car's side sliding along something: from: the skin that touches (a wall's face through the car's outermost points), v: m/s
  const dice = (name, n) => { let s = n * 7919 + 17; for (const c of name) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  let onRub = null, rub = null; function scrape(q, dt) { const v = q.slide ? Math.hypot(...q.slide) : 0; if (v < 1) return; if (!rub) rub = { q, sum: 0, t: 0 }; rub.q = q; rub.sum += v * dt; }
  let rubbing = null;      // { q, s0, add, left: the pieces still to do }: a few a frame as well
  function paintRub() {
    const { q, sum } = rub; rub = null; const n = q.n, S = D.skin; let s0 = Infinity; const l = Math.hypot(...n); for (let i = 0; i < S.area.length; i++) { const y = S.P[3 * i + 1]; if (y > (q.high ?? 9) + 0.03 || y < (q.low ?? -9) - 0.03) continue; if (q.kind === 'post' && Math.hypot(S.P[3 * i] - q.at[0], S.P[3 * i + 2] - q.at[2]) > (q.r || 0.2) + 0.45) continue; const s = (S.P[3 * i] * n[0] + y * n[1] + S.P[3 * i + 2] * n[2]) / l; if (s < s0) s0 = s; }
    if (!Number.isFinite(s0)) return; if (onRub) onRub(q, sum); rubbing = { q, s0, add: Math.min(150, 18 + sum * 17), left: chunks.filter((c) => { if (c.inner || c.clear || c.gone && !loose[c.part]) return false; let s = 0; for (let k = 0; k < 3; k++) s += n[k] > 0 ? n[k] * c.lo[k] : n[k] * c.hi[k]; return !(s > s0 + 0.05 || c.lo[1] > (q.high ?? 9) || c.hi[1] < (q.low ?? -9)); }) };
  }
  function rubPiece(c) {
    { const { q, s0, add } = rubbing, n = q.n; show(c.E); if (!c.dirty) { c.now.set(c.rest); c.e.fill(0); c.done = (job && job.c === c) || queue.includes(c) ? 0 : hits.length; c.dirty = true; }
      const P = c.E.at.position.array, A = c.E.at.aDamage.array; let any = false; for (let i = 0; i < c.vn; i++) { const o = 3 * (c.v0 + i), y = P[o + 1]; if (y > (q.high ?? 9) || y < (q.low ?? -9)) continue; const d = P[o] * n[0] + y * n[1] + P[o + 2] * n[2] - s0; if (d > 0.045) continue; if (q.kind === 'post' && Math.hypot(P[o] - q.at[0], P[o + 2] - q.at[2]) > (q.r || 0.2) + 0.4) continue; const a = 4 * (c.v0 + i), k = 1 - Math.max(0, d) / 0.045; A[a] = Math.min(170, A[a] + add * k * (0.7 + 0.5 * c.w[2 * i])); any = true; }
      if (any) send(c.E.at.aDamage, c.v0, c.vn); }
  }

  // ------------------------------------------------------------------ once a frame
  // S: { dt, a: the car's push (forward, up, right), g: gravity in the same frame, v: its speed in the world (three's axes), eye }
  function update(S) {
    sent = 0; const dt = Math.min(0.05, S.dt); if (S.v) vel.set(...S.v); const end = VIEW.now() + (S.budget ?? VIEW.budget); D.cost = 0;
    if (hits.length || queue.length || job) {
      while (VIEW.now() < end) { if (!job) { let c = queue.shift(); while (c && c.done >= hits.length && c.dirty) c = queue.shift(); if (!c) break; job = start(c); } if (work(job, end)) job = null; else break; }
    }
    if (stale.length) freshen(end); if (rub && (rub.t += dt) > 0.1 && !rubbing) { freshen(Infinity); paintRub(); } if (rubbing) { while (rubbing.left.length && VIEW.now() < end) rubPiece(rubbing.left.pop()); if (!rubbing.left.length) rubbing = null; }
    for (const n in loose) { const L = loose[n]; if (!L.group.visible) continue; if (!L.fly) swing(L, dt, S.a || ZERO3, S.g || DOWN); else { fall(L, dt); if (S.eye && L.fly.at.distanceToSquared(S.eye) > 220 * 220) L.group.visible = false; } }
    return events.length ? events.splice(0) : null;
  }
  // a scrape as it was noted (onRub), put on again. at once: every piece now, not a few a frame
  function rubAgain(q, sum, once) { if (rubbing) { while (rubbing.left.length) rubPiece(rubbing.left.pop()); rubbing = null; } if (stale.length) freshen(Infinity); rub = { q, sum, t: 0 }; const f = onRub; onRub = null; paintRub(); onRub = f; if (once && rubbing) { while (rubbing.left.length) rubPiece(rubbing.left.pop()); rubbing = null; } }
  // what came off or hangs, as it is `t` seconds after it was let go
  function settle(L, t) { for (let k = Math.min(400, Math.ceil(t * 60)); k > 0 && (!L.fly || L.fly.rest <= 0.5); k--) if (L.fly) fall(L, 1 / 60); else swing(L, 1 / 60, ZERO3, DOWN); }
  const busy = () => !!job || queue.length > 0;
  // as new: every mesh draws its own first list again. The bent points stay on the card, unseen, and start from new at the next hit
  function repair() {
    if (!stale.length && !D.count && !D.touched() && !Object.values(loose).some((L) => L.group.visible)) return false; const back_ = back && back.mesh;
    mend(D); for (const P of Object.values(D.parts)) { P.points = P.rest.map((q) => q.slice()); if (P.tent) P.ends = [P.tent.from.slice(), P.tent.to.slice()]; } queue = []; job = null; rub = rubbing = null; events.length = 0; webs = 0; for (const u of damageU.uCracks.value) u.set(0, 0, 0, 0); for (const k in whole) whole[k] = 1; open.front = open.rear = open.side = false;
    for (const E of meshes) if (E.on) { E.on = false; E.geo.setDrawRange(0, E.coarse); } if (back_) back_.visible = false; for (const z in behind) for (const m of behind[z]) m.visible = false;
    for (const L of Object.values(loose)) { if (L.fly) { body.add(L.group); L.fly = null; L.group.traverse((o) => { if (o.isMesh) o.layers.enable(5); }); } L.group.visible = false; L.ang = L.w = 0; L.mid = L.home; }
    for (const w of wheels) if (w) { w.node.position.copy(w.home); w.node.quaternion.copy(w.turn); w.now = w.pivot.toArray(); w.e = [0, 0, 0]; } for (const m of moved) { m.mesh.position.copy(m.home); m.mesh.visible = true; m.at.setFromMatrixPosition(M4.multiplyMatrices(inv, m.mesh.matrixWorld)); }
    stale = chunks.filter((c) => c.dirty || c.gone); return true;
  }
  let stale = []; const freshen = (end) => { while (stale.length && VIEW.now() < end) restore(stale.pop()); };      // (put right a few a frame, out of sight)
  function restore(c) { const E = c.E; E.at.position.array.set(c.rest, 3 * c.v0); E.at.normal.array.set(c.N, 3 * c.v0); const A = E.at.aDamage && E.at.aDamage.array; if (A) for (let i = 0; i < c.vn; i++) A[4 * (c.v0 + i)] = A[4 * (c.v0 + i) + 1] = 0; c.now.set(c.rest); c.e.fill(0); c.done = 0; c.dirty = false; c.at = null; c.lo.fill(9); c.hi.fill(-9); for (let i = 0; i < c.vn; i++) for (let k = 0; k < 3; k++) { const x = c.rest[3 * i + k]; if (x < c.lo[k]) c.lo[k] = x; if (x > c.hi[k]) c.hi[k] = x; }
    for (let i = 0; i < c.in; i++) E.I[c.i0 + i] = c.T[i] + c.v0; const x = E.geo.index; x.addUpdateRange(c.i0, c.in); x.needsUpdate = true; for (const a of ['position', 'normal', 'aDamage']) if (E.at[a]) send(E.at[a], c.v0, c.vn); c.gone = false;
    copyAndSend(c); }
  D.touched = () => chunks.some((c) => c.dirty || c.gone);
  // a rehearsal while loading: a function's first runs are ten times slower than its later ones, and the first hit should not pay for that
  // (parts that come off in it stay out of the world, which is being drawn behind the loading picture meanwhile)
  { practice = new THREE.Group(); for (let i = 0; i < 16; i++) takeHit(D, { kind: i % 3 ? 'wall' : 'post', n: i % 2 ? [-1, 0, 0] : [0.3, 0, 1], at: [2, 0.5, 0], r: 0.25, vn: 12, energy: 5e4 }); mend(D);
    for (const [n, kind, energy] of [[[-1, 0, 0], 'wall', 6e4], [[0, 0, 1], 'post', 6e4], [[0.9, 0, -0.4], 'wall', 6e4], [[-1, 0, 0.05], 'post', 1.9e5], [[0.1, 0, -1], 'post', 9e4]]) { hit({ kind, n, at: kind === 'post' && n[0] < -0.5 ? [2.2, 0.5, 0.3] : [0, 0.5, n[2] < -0.5 ? 0.9 : -0.9], r: 0.3, vn: 12, energy }); for (let i = 0; i < 200 && busy(); i++) { update({ dt: 0.02, budget: 12 }); if (due()) await breathe(); } scrape({ n, slide: [9, 0, 0], at: [0, 0.5, 0] }, 0.1); update({ dt: 0.12, budget: 60 }); } repair(); freshen(Infinity); practice = null;
    for (const E of [...meshes, ...chunks.map((c) => c.E), ...(back ? [back] : [])]) for (const a of [...Object.values(E.at), ...(E.geo ? [E.geo.index] : [])]) a.clearUpdateRanges(); }
  const all = { D, hit, rubAgain, settle, set onRub(f) { onRub = f; }, scrape, update, repair, busy, chunks, meshes, loose, behind, back, inside, whole, events, wheels, open, get sent() { return sent; }, readyIn, count: { points: chunks.reduce((s, c) => s + c.vn, 0), chunks: chunks.length } };
  return all;
}
