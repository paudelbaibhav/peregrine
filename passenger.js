// The person beside you (Dec 27; the plan's step "a passenger who sits in the car"): one of twelve people (tools/passenger, story/people/<name>.bin and .webp), our own models, in the free seat while a job takes somebody along.
// They lean with the car, look into the bends, at you now and then, and ahead. Light and shape only: no weight, no collision, nothing the physics reads.
// Costs: about 7,600 triangles and two pictures of 1024 x 512 for the one who sits there, nothing else; fetched when a job's page opens or it starts, gone after it.
import * as THREE from 'three';
import { seated } from './carlive.js';

// who comes along on which job: their file, and from which stop on (0: from the start)
export const RIDERS = {
  passenger: 'granny', lap: 'kancha', parking: 'kancha', milkround: 'uncle', safariguests: 'mangal', villagetemple: 'granny', late: 'bikram', tealeaves: 'sister', marigold: 'sister', mechanic: 'kancha', groomscar: 'dawa', towerguests: 'guest',
  sharedjeep: 'uncle', caveparking: 'binu', behindfalls: 'guest', appleharvest: 'pema', doctor: 'nirmala', grandtour: 'binu', highwaylap: 'bikram',
  // the story's own drives (story/drives.js)
  eggs: 'aama', samundra: 'guest', siddharth: 'mangal', purnika: 'sister', karuna: 'dawa', tararide: 'binu', bridge: 'pema', photo: 'aama', bikram: 'bikram', pema: 'pema', nirmala: 'nirmala', awake: 'mangal', garlands: 'sister', truth: 'aama',
};
export const NAMES = [...new Set(Object.values(RIDERS))];
export const RIDE = { beside: 0.37, stay: 2.6, lean: 0.10, nod: 0.06, stiff: 38, soft: 7.5, turn: 3.2, glance: [6, 15], look: [1.2, 2.6] };
// beside: m from the car's middle to the seat; stay: s they sit on when the job is done; lean, nod: radians of the body for 1 g sideways and lengthwise; stiff, soft: the spring they lean with; turn: 1/s, how quickly the head follows; glance: s between two looks at you, and how long one lasts

// is there a free seat beside the driver? (a car with its driver in the middle has none)
export const freeSeat = (look) => !!look && !!look.driver && Math.abs(RIDE.beside - ((look.seat && look.seat.at && look.seat.at[2]) || 0)) > 0.2;
// where the seat is: the driver's own place, across the car
export function placeBeside(seat) { const q = seated([0, 0, 0], seat || null); return { x: q[0], y: q[1], z: RIDE.beside - q[2], tilt: ((seat && seat.tilt) || 0) * Math.PI / 180 }; }

// the file of tools/passenger/thin.py -> { body, head: geometry (the head's own zero is the neck), neck: [x, y, z] } in the car's axes: x forward, y up, z right
export function readPerson(buf) {
  const D = new DataView(buf); if (buf.byteLength < 28 || D.getUint32(0, false) !== 0x50415331) throw new Error('not a person'); const n = D.getUint32(4, true), a = D.getUint32(8, true), h = D.getUint32(12, true); if (buf.byteLength !== 28 + 16 * n + 6 * (a + h)) throw new Error('a person that is cut short');
  const neck = [D.getFloat32(16, true), D.getFloat32(24, true), -D.getFloat32(20, true)], I = new Uint16Array(buf.slice(28 + 16 * n));
  const part = (from, count, at) => {
    const map = new Map(), idx = new Uint16Array(count * 3); for (let k = 0; k < idx.length; k++) { const i = I[3 * from + k]; let j = map.get(i); if (j === undefined) map.set(i, j = map.size); idx[k] = j; }
    const P = new Float32Array(3 * map.size), N = new Int8Array(4 * map.size), T = new Uint16Array(2 * map.size); for (const [i, j] of map) { const o = 28 + 16 * i; P[3 * j] = D.getInt16(o, true) / 1e4 - at[0]; P[3 * j + 1] = D.getInt16(o + 4, true) / 1e4 - at[1]; P[3 * j + 2] = -D.getInt16(o + 2, true) / 1e4 - at[2]; N[4 * j] = D.getInt8(o + 8); N[4 * j + 1] = D.getInt8(o + 10) || (D.getInt8(o + 8) || D.getInt8(o + 9) ? 0 : 127); N[4 * j + 2] = -D.getInt8(o + 9); T[2 * j] = D.getUint16(o + 12, true); T[2 * j + 1] = D.getUint16(o + 14, true); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
  };
  return { body: part(0, a, [0, 0, 0]), head: part(a, h, neck), neck };
}

// how they move: plain numbers (test/passenger.mjs). ax, ay: what the car does, in g, forward and to the left; bend: how it turns (rad/s, left +)
export function createSway(rnd = Math.random) {
  const S = { roll: 0, pitch: 0, vr: 0, vp: 0, yaw: 0, nod: 0, in: 4, for: 0, t: 0,
    step(dt, { ax = 0, ay = 0, bend = 0 } = {}) {
      dt = Math.min(dt, 0.1); S.t += dt; const c = (x, m) => Math.max(-m, Math.min(m, x)), n = Math.ceil(dt / 0.02), h = dt / n; for (let i = 0; i < n; i++) { S.vr += ((c(ay, 1.6) * RIDE.lean - S.roll) * RIDE.stiff - S.vr * RIDE.soft) * h; S.vp += ((c(-ax, 1.6) * RIDE.nod - S.pitch) * RIDE.stiff - S.vp * RIDE.soft) * h; S.roll += S.vr * h; S.pitch += S.vp * h; }
      if (S.for > 0) S.for -= dt; else if ((S.in -= dt) <= 0) { const [a, b] = RIDE.look, [p, q] = RIDE.glance; S.for = a + (b - a) * rnd(); S.in = p + (q - p) * rnd(); }
      const to = S.for > 0 ? 0.85 : c(bend * 0.55, 0.5), k = 1 - Math.exp(-RIDE.turn * dt); S.yaw += (to - S.yaw) * k; S.nod += ((S.for > 0 ? 0.03 : 0.05 + 0.02 * Math.sin(S.t * 0.7)) - S.nod) * k; return S;
    } }; return S;
}

export function createPassenger({ renderer = null } = {}) {
  let who = null, group = null, upper = null, head = null, mat = null, coming = null, left = 0, sway = createSway(), last = null; const files = new Map();
  const get = (name) => { if (!files.has(name)) files.set(name, Promise.all([fetch(`story/people/${name}.bin`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), fetch(`story/people/${name}.webp`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })]).catch((e) => { files.delete(name); throw e; })); return files.get(name); };
  async function make(name) {
    const [bin, pic] = await get(name), P = readPerson(bin), im = await createImageBitmap(pic, { imageOrientation: 'none', colorSpaceConversion: 'none' }), W = im.width, H = im.height / 2, half = async (y) => createImageBitmap(im, 0, y, W, H, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const tex = async (y, srgb) => { const t = new THREE.Texture(await half(y)); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; }, [map, face] = await Promise.all([tex(0, true), tex(H, false)]); if (im.close) im.close();
    // (facing: of the points as they were made, forward, left, up: the shader's own axes are forward, up, right)
    const m = new THREE.MeshStandardMaterial({ map, normalMap: face, normalMapType: THREE.ObjectSpaceNormalMap, roughness: 0.82, metalness: 0 }); m.name = 'Passenger'; m.blending = THREE.NoBlending; m.envMapIntensity = 1.5; const game = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) { game.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '{ vec3 q = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; normal = normalize( normalMatrix * vec3( q.x, q.z, - q.y ) ); }'); }; m.customProgramCacheKey = () => 'peregrine-passenger-1';
    const g = new THREE.Group(), u = new THREE.Group(), h = new THREE.Mesh(P.head, m), b = new THREE.Mesh(P.body, m); g.name = 'Passenger'; u.position.set(-0.26, 0.55, 0); b.position.set(0.26, -0.55, 0); h.position.set(P.neck[0] + 0.26, P.neck[1] - 0.55, P.neck[2]); u.add(b, h); g.add(u); for (const o of [b, h]) { o.castShadow = false; o.receiveShadow = true; o.name = 'Passenger'; }
    return { g, u, h, m, drop() { P.body.dispose(); P.head.dispose(); map.dispose(); face.dispose(); m.dispose(); for (const t of [map, face]) if (t.image && t.image.close) t.image.close(); } };
  }
  function out() { if (group) { group.g.removeFromParent(); group.drop(); } group = upper = head = mat = null; who = null; left = 0; last = null; }
  const T = {
    get who() { return who; }, get root() { return group && group.g; }, get material() { return mat; }, sway,
    // a job's page is open: their files may come already
    soon(name) { if (name) get(name).catch(() => {}); },
    // sits down in a car. look: the car's own (cars/, LOOK); into: its body; ready(g): the game's own care for a new thing in the car
    async sit(name, look, into, ready = null) {
      if (who === name && group && group.g.parent === into) { left = 0; return true; } out(); if (!name || !into || !freeSeat(look)) return false; who = name; const mine = (coming = {});
      try { const p = await make(name); if (coming !== mine || who !== name || !into.parent) { p.drop(); return false; } group = p; upper = p.u; head = p.h; mat = p.m; const s = placeBeside(look.seat); p.g.position.set(s.x, s.y, s.z); p.g.rotation.z = s.tilt; p.g.visible = false; into.add(p.g); if (ready) await ready(p.g); if (group === p) p.g.visible = true; return true; } catch (e) { console.warn('nobody comes along', e); if (coming === mine) out(); return false; }
    },
    // the job is over: they get out a little later; now: at once
    leave(now = false) { coming = null; if (now || !group) out(); else if (!left) left = RIDE.stay; },
    // once a picture. car: the physics'
    step(dt, car) {
      if (!group || !(dt > 0)) return; if (left && (left -= dt) <= 0) return out(); const g = 9.81; sway.step(dt, { ax: (car.ax || 0) / g, ay: (car.ay || 0) / g, bend: car.r || 0 });
      upper.rotation.set(sway.roll, 0, -sway.pitch); head.rotation.set(-sway.roll * 0.7, sway.yaw, sway.pitch * 0.6 - sway.nod, 'YXZ');      // (outwards in a bend, back when it pulls; the head stays more upright)
    },
  }; return T;
}
