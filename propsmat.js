// Draws the street props of props.js (steps 4-5 of the city plan, Dec 21): pots, doko baskets, crates, firewood and
// fences in the front yards; electric poles and their sagging cables; shop signs; washing on the flat roofs. When the
// car breaks a prop (props.js makePropHits), its pieces fly from the impulse, tumble, bounce and lie where they land
// (a small debris step of our own: gravity, a bounce, friction on the yard; no physics engine), with a puff of dust.
// A broken prop comes back after a while, once the car is far away.
// Pots, baskets, crates, fences, poles and cables use the houses' own material and texture array (housemat.js), so
// they pick up the same light, wear and haze; signs and washing are painted at start on one canvas (no image files).
import { createSpots } from './engine/spots.js';
import { made } from './engine/made.js';
import * as THREE from 'three';
import { nearShadow } from './cull.js';
import { PROPS } from './props.js';
import { S as SCENE } from './scenery.js';

const G = 9.81, POLE_H = 7.5;   // the pole model's height (each pole scaled to its own)
// debris: pieces each kind breaks into, and their look (layer from the houses' texture array)
const PIECES = {
  pot: { n: 9, size: [0.16, 0.12, 0.025], layer: 'roof_red2', tint: [1.1, 0.95, 0.8] },
  potS: { n: 6, size: [0.11, 0.09, 0.02], layer: 'roof_red2', tint: [1.1, 0.95, 0.8] },
  potL: { n: 14, size: [0.22, 0.16, 0.03], layer: 'roof_red2', tint: [1.1, 0.95, 0.8] },
  doko: { n: 6, size: [0.24, 0.2, 0.012], layer: 'lattice', tint: [1, 1, 1] },
  crate: { n: 7, size: [0.55, 0.12, 0.02], layer: 'planks', tint: [1.2, 1.1, 1] },
  wood: { n: 10, size: [0.55, 0.08, 0.08], layer: 'wood', tint: [1.6, 1.4, 1.2] },
  fence: { n: 9, size: [0.85, 0.11, 0.025], layer: 'planks', tint: [1, 1, 1] },
};
const DEBRIS = { max: 700, bounce: 0.25, friction: 0.55, spin: 14, up: [1.2, 3.2], spread: 0.45, sleep: 0.15 };

// a geometry from parts: each part { geo (three BufferGeometry, non-indexed or indexed), layer } -> merged with
// hsUv (metres) and hsLook (layer, tint, wall flag, roof flag), as housemat.js' material wants
const kitGeometry = (parts, L) => kitShape(kitNumbers(parts, L));
function kitNumbers(parts, L) {
  const pos = [], nrm = [], uv = [], look = [], idx = [];
  for (const { geo, layer, uvScale = 1 } of parts) {
    const g = geo.index ? geo : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = pos.length / 3;
    const li = L.indexOf(layer);
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U ? U.getX(i) * uvScale : 0, U ? U.getY(i) * uvScale : 0); look.push(li, 0.5, 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
  }
  const f = (a) => new Float32Array(a); return { pos: f(pos), nrm: f(nrm), uv: f(uv), look: f(look), idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
}
function kitShape({ pos, nrm, uv, look, idx }) {
  const g = new THREE.BufferGeometry(), set = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k));
  set('position', pos, 3); set('normal', nrm, 3); set('hsUv', uv, 2); set('hsLook', look, 4); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
// UVs in metres for a box (each face: its two long axes)
function box(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z);
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i));
    U.setXY(i, ax > 0.5 ? P.getZ(i) : P.getX(i), ay > 0.5 ? P.getZ(i) : P.getY(i));
  }
  return g;
}
// a lathe (pot, basket) from (radius, height) points, UVs in metres round and up
function lathe(profile, seg = 14, open = false) {
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
  const P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, Math.atan2(P.getZ(i), P.getX(i)) * Math.hypot(P.getX(i), P.getZ(i)), P.getY(i));
  return g;
}
// a pot of radius r and height h: foot, round belly, shoulder, neck, rolled lip (a Bhaktapur gagri)
const potProfile = (r, h) => [[0.001, 0], [r * 0.5, 0], [r * 0.85, h * 0.12], [r, h * 0.42], [r * 0.82, h * 0.72], [r * 0.42, h * 0.86], [r * 0.36, h * 0.92], [r * 0.48, h], [r * 0.4, h * 1.0], [r * 0.34, h * 0.95]];

function shapes(L) {
  const K = PROPS.kinds, out = {};
  for (const k of ['pot', 'potS', 'potL']) out[k] = kitGeometry([{ geo: lathe(potProfile(K[k].r, K[k].h), k === 'potL' ? 14 : 10), layer: 'roof_red2', uvScale: 0.5 }], L);
  const dk = K.doko;   // conical basket, woven (the lattice cut-out), a wooden rim; inside drawn too
  const outer = lathe([[0.12, 0], [dk.r, dk.h]], 12), inner = lathe([[dk.r * 0.97, dk.h], [0.115, 0.01]], 12);
  out.doko = kitGeometry([{ geo: outer, layer: 'lattice', uvScale: 0.5 }, { geo: inner, layer: 'lattice', uvScale: 0.5 },
    { geo: lathe([[dk.r * 1.03, dk.h - 0.04], [dk.r * 1.03, dk.h + 0.01], [dk.r * 0.95, dk.h + 0.01]], 12), layer: 'wood' }, { geo: lathe([[0.001, 0.005], [0.13, 0.005]], 12), layer: 'wood' }], L);
  out.crate = kitGeometry([{ geo: box(0.62, 0.42, 0.44, 0, 0.21, 0), layer: 'planks' }], L);
  // firewood: a stack of split logs (a block of wood, the ends showing grain), on two cross pieces
  out.wood = kitGeometry([{ geo: box(1.1, 0.62, 0.55, 0, 0.36, 0), layer: 'wood' }, { geo: box(0.08, 0.06, 0.62, -0.42, 0.03, 0), layer: 'wood' }, { geo: box(0.08, 0.06, 0.62, 0.42, 0.03, 0), layer: 'wood' }], L);
  // fence section 1.9 m: three posts, two rails, pickets with gaps (some missing)
  const fp = [];
  for (const x of [-0.92, 0, 0.92]) fp.push({ geo: box(0.08, 1.0, 0.08, x, 0.5, 0), layer: 'wood' });
  for (const y of [0.25, 0.8]) fp.push({ geo: box(1.9, 0.07, 0.035, 0, y, 0.05), layer: 'planks' });
  [-0.75, -0.52, -0.29, 0.29, 0.52, 0.75, 0.06].forEach((x, i) => fp.push({ geo: box(0.13, i === 6 ? 0.7 : 0.88, 0.02, x, i === 6 ? 0.4 : 0.48, 0.08), layer: 'planks' }));
  out.fence = kitGeometry(fp, L);
  // the electric pole: a tapered concrete post, a cross-arm and two insulators
  out.pole = kitGeometry([{ geo: lathe([[0.11, 0], [0.07, POLE_H]], 8), layer: 'plaster' }, { geo: box(1.1, 0.08, 0.08, 0, POLE_H - 0.5, 0), layer: 'wood' }], L);
  return out;
}

export function createProps({ scene, houses, placed, hits, BASE, spawnDust = null }) {
  const L = houses.L, mat = houses.mat, geo = shapes(L);
  const group = new THREE.Group(); group.name = 'props';
  const items = placed.items;
  const kinds = Object.keys(PROPS.kinds);
  const slot = new Array(items.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const place = (it, scale) => { Q.setFromAxisAngle(Y, it.yaw); V.set(it.x, it.z - BASE, -it.y); S.setScalar(scale * it.s); M.compose(V, Q, S); return M; };
  // in cells of CELL m, each its own instanced meshes, drawn only within NEAR m of the camera (a pot is a few pixels
  // past that, and the whole city's pots would be ~100k triangles drawn twice with the shadows)
  const CELL = 60, NEAR = 170 * SCENE.props.near, cells = new Map();
  for (const it of items) { const key = Math.floor(it.x / CELL) + ',' + Math.floor(it.y / CELL); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(it); }
  const blocks = [];
  for (const [key, list] of cells) {
    const g = new THREE.Group(); g.name = 'props-cell';
    for (const k of kinds) {
      const mine = list.filter((it) => it.kind === k);
      if (!mine.length) continue;
      const im = new THREE.InstancedMesh(geo[k], mat, mine.length);
      mine.forEach((it, i) => { im.setMatrixAt(i, place(it, 1)); slot[it.id] = { im, i }; });
      im.castShadow = SCENE.props.shadow || /^(stall|bench|fence)/.test(k); im.receiveShadow = true; im.name = 'props-' + k; im.userData.solid = true;
      if (/^(pot|potS|wood|doko|crate)$/.test(k)) nearShadow(im);        // (knee-high: past 88 m their shadow is finer than the second shadow map can show)
      im.computeBoundingSphere(); g.add(im);
    }
    const cx = list.reduce((a, it) => a + it.x, 0) / list.length, cy = list.reduce((a, it) => a + it.y, 0) / list.length, cz = list[0].z - BASE;
    blocks.push({ g, centre: new THREE.Vector3(cx, cz, -cy) });
    group.add(g);
  }
  const cellSpots = createSpots(blocks, (b) => [b.centre.x, -b.centre.z], 60), shown = blocks.slice();
  // poles
  if (placed.poles.length) {
    const im = new THREE.InstancedMesh(geo.pole, mat, placed.poles.length);
    placed.poles.forEach((p, i) => { Q.setFromAxisAngle(Y, (i * 0.37) % 0.3); V.set(p.x, p.z - BASE, -p.y); S.set(1, p.h / POLE_H, 1); M.compose(V, Q, S); im.setMatrixAt(i, M); });
    im.castShadow = true; im.receiveShadow = true; im.name = 'props-poles'; group.add(im);
  }
  // cables: thin tubes along each wire's hanging curve (a parabola: close enough to a catenary at these sags)
  const wireShapes = made('props.wires', () => {
    const sets = [];
    const sagged = (a, b, sag, m = 12) => { const pts = []; for (let k = 0; k <= m; k++) { const t = k / m; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t - 4 * sag * t * (1 - t) - BASE, -(a[1] + (b[1] - a[1]) * t))); } return pts; };
    // (the city's street in one piece, the alleys in blocks of 90 m, so only what is in the picture is drawn)
    const set = (p) => { const k = p.alley ? 1 + Math.abs(Math.floor(p.a[0] / 90) * 31 + Math.floor(p.a[1] / 90) + 200) : 0; return (sets.find((q) => q.k === k) || sets[sets.push({ k, tubes: [] }) - 1]).tubes; };
    for (const w of placed.wires) { const m = w.alley ? (w.sag ? 7 : 1) : 12; set(w).push({ geo: new THREE.TubeGeometry(m === 1 ? new THREE.LineCurve3(...sagged(w.a, w.b, 0, 1)) : new THREE.CatmullRomCurve3(sagged(w.a, w.b, w.sag, m)), m, w.r, w.sag || !w.alley ? (w.alley ? 3 : 4) : 7, false), layer: w.layer || 'black' }); }
    for (const wsh of placed.washing) set(wsh).push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sagged(wsh.a, wsh.b, 0.12, 6)), 6, 0.006, 3, false), layer: 'black' });
    return sets.map((q) => kitNumbers(q.tubes, L));
  });
  for (const wires of wireShapes || []) { const wm = new THREE.Mesh(kitShape(wires), mat); wm.name = 'props-wires'; wm.castShadow = false; wm.receiveShadow = false; group.add(wm); }
  // signs and washing: one painted canvas
  const atlas = paintAtlas();
  const smat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  const sg = [], sIdx = [], sUv = [], sN = [];
  const quad = (c, ax, ay, hw, hh, u0, v0, u1, v1, nx, ny, nz) => {   // c: centre (three), ax, ay: unit axes (three)
    const b = sg.length / 3;
    for (const [s, t, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) {
      sg.push(c.x + ax.x * s * hw + ay.x * t * hh, c.y + ax.y * s * hw + ay.y * t * hh, c.z + ax.z * s * hw + ay.z * t * hh); sUv.push(u, v); sN.push(nx, ny, nz);
    }
    sIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  for (const s of placed.signs) {
    const ax = new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw)), ay = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3().crossVectors(ax, ay);
    const c = new THREE.Vector3(s.x, s.z - BASE, -s.y).addScaledVector(n, 0.03);
    const col = s.design % 2, row = Math.floor(s.design / 2);
    quad(c, ax, ay, s.w / 2, s.h / 2, col * 0.5 + 0.005, 1 - (row + 1) * 0.125 + 0.004, col * 0.5 + 0.495, 1 - row * 0.125 - 0.004, n.x, n.y, n.z);
  }
  for (const w of placed.washing) {    // clothes pegged along the line
    let r = w.seed;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    const a = new THREE.Vector3(w.a[0], w.a[2] - BASE, -w.a[1]), b = new THREE.Vector3(w.b[0], w.b[2] - BASE, -w.b[1]);
    const ax = b.clone().sub(a).normalize(), ay = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3().crossVectors(ax, ay).normalize();
    for (let k = 0; k < w.n; k++) {
      const t = (k + 0.5) / w.n, cloth = Math.floor(rnd() * 8), hw = 0.22 + rnd() * 0.2, hh = cloth >= 6 ? 0.6 : 0.3 + rnd() * 0.15;
      const c = a.clone().lerp(b, t); c.y -= 4 * 0.12 * t * (1 - t) + hh;
      const cc = cloth % 4, rr = Math.floor(cloth / 4);
      quad(c, ax, ay, hw, hh, cc * 0.25 + 0.01, 0.5 - (rr + 1) * 0.25 + 0.01, cc * 0.25 + 0.24, 0.5 - rr * 0.25 - 0.01, n.x, n.y, n.z);
    }
  }
  if (sg.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(sg, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(sN, 3)); g.setIndex(sIdx); g.computeBoundingSphere();
    const sm = new THREE.Mesh(g, smat); sm.name = 'props-signs'; sm.castShadow = true; sm.receiveShadow = true; group.add(sm);
  }

  // ---- debris
  const dGeo = {}, dMesh = {};
  for (const [k, p] of Object.entries(PIECES)) {
    if (dGeo[p.layer + p.size.join()]) { dMesh[k] = dMesh[Object.keys(PIECES).find((q) => PIECES[q].layer === p.layer && PIECES[q].size.join() === p.size.join())]; continue; }
    const g = kitGeometry([{ geo: box(...p.size), layer: p.layer }], L);
    const im = new THREE.InstancedMesh(g, mat, Math.ceil(DEBRIS.max / 3));
    im.count = 0; im.castShadow = true; im.receiveShadow = true; im.name = 'props-debris-' + k; im.frustumCulled = false;
    dGeo[p.layer + p.size.join()] = g; dMesh[k] = im; group.add(im);
  }
  const pieces = [];   // { mesh, prop, x, y, z, vx, vy, vz, q (quaternion), w (spin axis * rate), ground, rest }
  const broken = [];   // { id, t }
  const E = new THREE.Euler();
  function breakProp(ev) {
    const it = items[ev.id], sl = slot[ev.id];
    if (sl) { sl.im.setMatrixAt(sl.i, M.makeScale(0, 0, 0)); sl.im.instanceMatrix.needsUpdate = true; }
    broken.push({ id: ev.id, t: 0 });
    const p = PIECES[it.kind], im = dMesh[it.kind];
    const sp = Math.hypot(ev.vx, ev.vy);
    for (let k = 0; k < p.n; k++) {
      if (pieces.length >= DEBRIS.max) break;
      const a = Math.random() * Math.PI * 2, rr = Math.random() * PROPS.kinds[it.kind].r;
      const spread = DEBRIS.spread * (0.5 + Math.random());
      pieces.push({ mesh: im, prop: ev.id, x: it.x + Math.cos(a) * rr, y: it.y + Math.sin(a) * rr, z: it.z + Math.random() * PROPS.kinds[it.kind].h,
        vx: ev.vx * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5) * sp * spread, vy: ev.vy * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5) * sp * spread,
        vz: DEBRIS.up[0] + Math.random() * (DEBRIS.up[1] - DEBRIS.up[0]) + sp * 0.12, q: new THREE.Quaternion().setFromEuler(E.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
        w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(DEBRIS.spin * Math.random()), ground: it.z, rest: false, s: it.s });
    }
    if (spawnDust) spawnDust(it, ev);
  }
  // whole again
  function back(id) {
    hits.restore(id); const sl = slot[id]; if (sl) { sl.im.setMatrixAt(sl.i, place(items[id], 1)); sl.im.instanceMatrix.needsUpdate = true; }
    for (let j = pieces.length - 1; j >= 0; j--) if (pieces[j].prop === id) pieces.splice(j, 1);
    const k = broken.findIndex((b) => b.id === id); if (k >= 0) broken.splice(k, 1);
  }
  // the picture as makePropHits has it, after the replay jumped in time (its pieces are gone; the pots stand or don't). since: [{ id, t }] how long each has been broken
  function sync(since = null) {
    hits.events.length = 0; pieces.length = 0; const was = new Set(broken.map((b) => b.id)); broken.length = 0;
    for (let id = 0; id < items.length; id++) { const b = hits.isBroken(id), sl = slot[id]; if (b) broken.push({ id, t: since?.find((x) => x.id === id)?.t ?? 0 }); if (sl && b !== was.has(id)) { sl.im.setMatrixAt(sl.i, b ? M.makeScale(0, 0, 0) : place(items[id], 1)); sl.im.instanceMatrix.needsUpdate = true; } }
  }
  const dq = new THREE.Quaternion();
  function update(dt, carPos, camera) {
    for (const ev of hits.events.splice(0)) breakProp(ev);
    if (camera) { for (const b of shown) b.g.visible = false; shown.length = 0; for (const k of cellSpots.near(camera.position.x, -camera.position.z, NEAR)) { const b = blocks[k]; if ((b.g.visible = b.centre.distanceTo(camera.position) < NEAR)) shown.push(b); } }
    // debris: fly, bounce, slide, lie still
    for (const p of pieces) {
      if (p.rest) continue;
      p.vz -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const wl = p.w.length(); if (wl > 0) { dq.setFromAxisAngle(V.copy(p.w).divideScalar(wl), wl * dt); p.q.premultiply(dq); }
      if (p.z < p.ground + 0.012) {
        p.z = p.ground + 0.012;
        if (p.vz < 0) p.vz = -p.vz * DEBRIS.bounce;
        const f = Math.max(0, 1 - DEBRIS.friction * G * dt / Math.max(0.05, Math.hypot(p.vx, p.vy)));
        p.vx *= f; p.vy *= f; p.w.multiplyScalar(0.9);
        if (Math.hypot(p.vx, p.vy, p.vz) < DEBRIS.sleep) {   // lie flat where it landed
          p.rest = true; p.vx = p.vy = p.vz = 0;
          E.setFromQuaternion(p.q); p.q.setFromEuler(E.set(Math.round(E.x / Math.PI) * Math.PI, E.y, Math.round(E.z / Math.PI) * Math.PI));
        }
      }
    }
    // broken props come back once their time is up and the car is far away (their debris goes with them)
    if (!all.hold) for (let k = broken.length - 1; k >= 0; k--) {      // (hold: the replay's tape says when)
      const b = broken[k]; b.t += dt;
      const it = items[b.id];
      if (b.t < PROPS.restoreAfter || (carPos && Math.hypot(it.x - carPos.x, it.y - carPos.y) < PROPS.restoreDist)) continue;
      back(b.id); if (all.onBack) all.onBack(b.id);
    }
    // write the debris instances
    const count = new Map();
    for (const p of pieces) {
      const i = count.get(p.mesh) || 0; count.set(p.mesh, i + 1);
      if (i >= p.mesh.instanceMatrix.count) continue;
      V.set(p.x, p.z - BASE, -p.y); S.setScalar(p.s); M.compose(V, p.q, S); p.mesh.setMatrixAt(i, M);
    }
    for (const im of new Set(Object.values(dMesh))) { im.count = Math.min(count.get(im) || 0, im.instanceMatrix.count); im.instanceMatrix.needsUpdate = true; }
  }
  scene.add(group);
  const stats = { props: items.length, reachable: items.filter((i) => i.reach).length, poles: placed.poles.length, wires: placed.wires.length, signs: placed.signs.length, washing: placed.washing.length };
  console.log('props: ' + JSON.stringify(stats));
  const all = { update, group, stats, back, sync, hold: false, onBack: null, get broken() { return broken.map((b) => ({ ...b })); } }; return all;
}

// signs (top half: 2 columns x 4 rows) and clothes (bottom half: 4 x 2) on one canvas, painted at start.
// Shop names are made up in the way Bhaktapur's own signs read (Nepali, with English under it); none is a real shop.
const SIGNS = [
  ['श्री गणेश किराना पसल', 'SHREE GANESH KIRANA PASAL', '#b81d1d', '#fff6e0'],
  ['भक्तारपुर मिठाई भण्डार', 'BHAKTARPUR SWEETS', '#1f4f9c', '#fff'],
  ['चिया तथा खाजा घर', 'TEA & SNACKS', '#f2c230', '#5a1a0a'],
  ['नेवाः भोजन', 'NEWA KITCHEN', '#2c6a35', '#fff8e8'],
  ['माटोका भाँडा पसल', 'POTTERY SHOP', '#7a3b1c', '#ffe9c8'],
  ['लक्ष्मी स्टोर्स', 'LAXMI STORES', '#e8e2d4', '#a0141c'],
  ['फोटोकपी तथा स्टेशनरी', 'PHOTOCOPY & STATIONERY', '#173a5e', '#f7e36a'],
  ['जुजु धौ पसल', 'JUJU DHAU - KING CURD', '#fbf4e4', '#1b3f8b'],
];
function paintAtlas() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  SIGNS.forEach(([np, en, bg, fg], k) => {
    const x = (k % 2) * 512, y = Math.floor(k / 2) * 128;
    g.fillStyle = bg; g.fillRect(x + 2, y + 2, 508, 124);
    g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 10, y + 10, 492, 108);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 46px "Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Devanagari Sangam MN", Mangal, sans-serif';
    g.fillText(np, x + 256, y + 52, 470);
    g.font = 'bold 22px "Arial Narrow", Arial, sans-serif';
    g.fillText(en, x + 256, y + 100, 470);
    // dust and sun fade: a few pale streaks
    g.globalAlpha = 0.12; g.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) g.fillRect(x + Math.random() * 500, y + 2, 2 + Math.random() * 8, 124);
    g.globalAlpha = 1;
  });
  // clothes: shirts, a towel, a kurta, two long cloths (sari, shawl)
  const cloth = [['#c8202f', 'shirt'], ['#f1e9d8', 'towel'], ['#2f5fa8', 'shirt'], ['#e7b52c', 'kurta'], ['#2d7d4a', 'towel'], ['#6b2a7a', 'shirt'], ['#d8326e', 'long'], ['#e86a1c', 'long']];
  cloth.forEach(([col, shape], k) => {
    const x = (k % 4) * 256, y = 512 + Math.floor(k / 4) * 256;
    g.fillStyle = col;
    g.beginPath();
    if (shape === 'shirt') { g.moveTo(x + 60, y + 12); g.lineTo(x + 196, y + 12); g.lineTo(x + 246, y + 70); g.lineTo(x + 200, y + 92); g.lineTo(x + 196, y + 244); g.lineTo(x + 60, y + 244); g.lineTo(x + 56, y + 92); g.lineTo(x + 10, y + 70); g.closePath(); }
    else if (shape === 'kurta') { g.moveTo(x + 70, y + 12); g.lineTo(x + 186, y + 12); g.lineTo(x + 230, y + 60); g.lineTo(x + 200, y + 80); g.lineTo(x + 214, y + 248); g.lineTo(x + 42, y + 248); g.lineTo(x + 56, y + 80); g.lineTo(x + 26, y + 60); g.closePath(); }
    else g.rect(x + 14, y + 10, 228, 240);
    g.fill();
    g.globalAlpha = 0.25; g.fillStyle = '#000'; for (let i = 0; i < 5; i++) g.fillRect(x + 20 + i * 45, y + 12, 3, 236); g.globalAlpha = 1;   // folds
    if (shape === 'long') { g.fillStyle = '#f3d04a'; g.fillRect(x + 14, y + 220, 228, 18); }   // a sari's border
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = SCENE.pictures.sharp; t.flipY = true;
  return t;
}
