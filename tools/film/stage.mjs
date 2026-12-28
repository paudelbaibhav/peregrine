// The stage of the films (Dec 27): the game's own world, cars and light, drawn slowly at the best quality, with people in it and a camera that is led by hand. Runs in the game without a browser (tools/film/film.mjs).
// Places are the physics' own: x east, y north, z up, metres; a "spot" is { x, y, z, yaw, hint }.
import * as THREE from '../../vendor/three/three.module.js'; import fs from 'node:fs'; import path from 'node:path';
import { REST, BONES, POSES, flat, live, key, ease, mix, wob } from './rig.mjs'; import { seated } from '../../carlive.js';
import { unpackTape, ghostAt } from '../../ghost.js';
export const PEOPLE = process.env.PEOPLE || '/tmp/film/people', ROOT = path.resolve(import.meta.dirname, '../..'), LINES = process.env.LINES || '/tmp/film/lines';
const V = (x, y, z) => new THREE.Vector3(x, y, z), three = (g, x, y, z) => [x, z - g.BASE, -y];
export function readPerson(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(4), t = b.readUInt32LE(8), size = b.readFloatLE(12), P = new Float32Array(3 * n), N = new Float32Array(3 * n), C = new Float32Array(3 * n), B = new Uint16Array(4 * n), W = new Float32Array(4 * n), I = new Uint32Array(3 * t);
  for (let i = 0, o = 16; i < n; i++, o += 26) for (let k = 0; k < 4; k++) { if (k < 3) { P[3 * i + k] = b.readFloatLE(o + 4 * k); N[3 * i + k] = b.readInt8(o + 12 + k) / 127; C[3 * i + k] = (b[o + 15 + k] / 255) ** 2; } B[4 * i + k] = b[o + 18 + k]; W[4 * i + k] = b[o + 22 + k] / 255; } for (let i = 0; i < 3 * t; i++) I[i] = b.readUInt32LE(16 + 26 * n + 4 * i);
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['skinIndex', B, 4], ['skinWeight', W, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, size };
}
export async function createStage(g) {
  const { scene, camera, renderer, track, car, trackState, post, BASE } = g, run = g.run, gl = renderer.getContext(); scene.matrixWorldAutoUpdate = false;
  const shapes = new Map(), cast = new Map(), mats = new Map(), things = new Map(); let env = {};
  const cloth = () => { if (!mats.has('cloth')) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }); m.name = 'film-cloth'; m.blending = THREE.NoBlending; m.envMapIntensity = 1; mats.set('cloth', m); } return mats.get('cloth'); };
  const plain = (hex, rough = 0.7, more = {}) => { const k = hex + rough + JSON.stringify(Object.entries(more).map(([a, b]) => [a, b && b.isTexture ? b.uuid : b])); if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0, ...more }); m.blending = more.transparent ? THREE.NormalBlending : THREE.NoBlending; mats.set(k, m); } return mats.get(k); };
  // shadows that begin at the feet: a finer map, looked up closer to the surface than the game needs
  { const sun = scene.children.find((o) => o.isLight && o.castShadow && o.shadow); if (sun) { const m = +(process.env.SHADOW || 4096); sun.shadow.mapSize.set(m, m); sun.shadow.normalBias = 0.12 * 2048 / m * 1.3; sun.shadow.bias = -0.00014; sun.shadow.radius = 2.2; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } else console.log('no sun'); }
  const S = {
    g, THREE, V, key, ease, mix, wob, plain, BASE, track,
    // ---------- places
    road: (on, m, d = 0, up = 0) => { const q = run(`finder.spot(${JSON.stringify(on)}, ${m})`), P = q.R.points || track.points, p = P[q.i], yaw = q.yaw ?? p.heading; return S.off({ x: p.x, y: p.y, z: p.h, yaw: p.heading, hint: q.hint ?? (q.R.base || 0) + q.i }, 0, d, up); },
    // the same between two metres, for whatever moves along it; back: facing the other way
    on: (road, m, l = 0, back = false) => { const a = S.road(road, Math.floor(m)), b = S.road(road, Math.floor(m) + 1), k = m - Math.floor(m), dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)), s = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + dy * k, hint: a.hint }, q = S.ground(S.off(s, 0, l)); q.yaw += back ? Math.PI : 0; return q; },
    off: (s, f, l, up = 0, turn = 0) => ({ ...s, x: s.x + Math.cos(s.yaw) * f - Math.sin(s.yaw) * l, y: s.y + Math.sin(s.yaw) * f + Math.cos(s.yaw) * l, z: s.z + up, yaw: s.yaw + turn * Math.PI / 180 }),
    height: (x, y, hint = -1) => run(`((x,y,h)=>{ const l = locate(track, x, y, h); return groundAt(track, l).height; })(${x}, ${y}, ${hint})`), land: (x, y) => g.heightAt(x, y),
    // the yard of the house on the hill, in its own metres (homestead.js: u along the road, v away from it)
    home: () => { const h = run('track').home, base = Math.atan2(h.axes.uy, h.axes.ux); return (u, v, turn = 0, up = 0) => { const [x, y] = h.toWorld(u, v); return { x, y, z: h.heightAt(u, v) + up, yaw: base + turn * Math.PI / 180, hint: h.i }; }; },
    ground: (s, up = 0) => ({ ...s, z: S.height(s.x, s.y, s.hint ?? -1) + up }), at: (s) => [s.x, s.y, s.z],
    tape: (id) => { const T = unpackTape(fs.readFileSync(`${ROOT}/story/ghosts/${id}.json`, 'utf8')); return { T, at: (t) => { const o = {}; return ghostAt(T, t, o) ? o : null; } }; },
    // ---------- people. who: their file; key: one of several of the same
    person(key_, who = key_) {
      if (cast.has(key_) && cast.get(key_).who === who) return cast.get(key_); if (cast.has(key_)) { cast.set(key_ + '|' + cast.get(key_).who, cast.get(key_)); if (cast.has(key_ + '|' + who)) { cast.set(key_, cast.get(key_ + '|' + who)); return cast.get(key_); } } if (!shapes.has(who)) shapes.set(who, readPerson(`${PEOPLE}/${who}.bin`)); const { g: geo, size } = shapes.get(who), root = new THREE.Group(), bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; root.add(b); return b; }), m = new THREE.SkinnedMesh(geo, cloth()); root.add(m); m.bind(new THREE.Skeleton(bones, BONES.map((n) => new THREE.Matrix4().makeTranslation(...REST[n].map((v) => -v)))), new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.layers.enable(0); m.onBeforeRender = (...a) => { const M = a[4]; if (M && M.uniforms && M.uniforms.wheelId) { M.uniforms.wheelId.value = 0; M.uniformsNeedUpdate = true; } }; root.name = 'film-person'; scene.add(root); root.scale.setScalar(size); root.visible = false;
      const o = { who, root, bones, m, size, seed: [...key_].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 97 / 9.7, hold: {} }; cast.set(key_, o); return o;
    },
    // where somebody is and how they stand: at: spot (z: the ground under the feet), pose: from rig.mjs
    put(key_, who, at, pose, { talk = 0, calm = 1, t = 0, still = false } = {}) {
      const o = S.person(key_, who); if (o.root.parent !== scene) { scene.add(o.root); o.m.layers.disable(5); } o.root.visible = true; const p = still ? pose : live(pose, t, o.seed, { calm, talk }), A = flat(p); o.root.position.set(...three(g, at.x, at.y, at.z)); o.root.rotation.set(-Math.PI / 2, 0, at.yaw, 'YXZ'); o.root.quaternion.setFromAxisAngle(V(0, 1, 0), at.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2));
      BONES.forEach((n, i) => { const b = o.bones[i]; b.position.set(A[7 * i], A[7 * i + 1], A[7 * i + 2]); b.quaternion.set(A[7 * i + 3], A[7 * i + 4], A[7 * i + 5], A[7 * i + 6]); }); return o;
    },
    // somebody in the hero's car: side: -1 at the wheel (the left seat), 1 beside; they ride with it. dx, dy, dz: moved on the seat (forward, up, to the right)
    seat(key_, who, side, pose, { talk = 0, calm = .6, t = 0, dx = 0, dy = 0, dz = 0, back = false } = {}) {
      const o = S.person(key_, who), A = flat(live(typeof pose === 'string' ? POSES[pose] : pose, t, o.seed, { calm, talk })), H = env.hip || (env.hip = (() => { const q = seated([-0.20, 0.55, -0.37]); return q; })()); if (o.root.parent !== g.model) { g.model.add(o.root); o.m.layers.enable(5); } o.root.visible = true; o.root.position.set(H[0] + dx - (back ? .86 : 0), H[1] + dy - .32 * o.size, side < 0 ? H[2] + dz : -H[2] + dz); o.root.quaternion.setFromAxisAngle(V(1, 0, 0), -Math.PI / 2);
      BONES.forEach((n, i) => { const b = o.bones[i]; b.position.set(A[7 * i], A[7 * i + 1], A[7 * i + 2]); b.quaternion.set(A[7 * i + 3], A[7 * i + 4], A[7 * i + 5], A[7 * i + 6]); }); return o;
    },
    // a name for a mesh that stays the same from one run to the next
    idOf(o) { if (o.userData.filmId) return o.userData.filmId; const P = []; let q = o, id = null; while (q) { for (const [k, v] of things) if (v === q) id = 'T:' + k; if (!id) for (const [k, c] of cast) for (const [n, v] of Object.entries(c.hold)) if (v === q) id = 'H:' + k + ':' + n; if (!id && q === g.model) id = 'C:'; if (id) break; P.unshift(q.parent ? q.parent.children.indexOf(q) : 0); q = q.parent; } id = id ? id + '/' + P.join('.') : 'W:' + (o.name || o.parent?.name || '') + '|' + (o.geometry?.attributes.position?.count || 0); return (o.userData.filmId = id); },
    whois(root) { for (const [k, o] of cast) if (o.root === root) return [k.split('|')[0], o.who]; return ['?', '?']; },
    hide(keys) { for (const [k, o] of cast) if (!keys || keys.includes(k)) o.root.visible = false; for (const [k, o] of things) if (!keys || keys.includes(k)) o.visible = false; },
    // something in somebody's hand: made once
    give(key_, bone, name, make, pos = [0, 0, 0], rot = [0, 0, 0]) { const o = cast.get(key_), k = bone + name; if (!o.hold[k]) { const h = make(); h.traverse((q) => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; } }); o.hold[k] = h; o.bones[BONES.indexOf(bone)].add(h); const r = REST[bone]; h.userData.r = r; } const h = o.hold[k]; h.position.set(...pos); h.rotation.set(...rot.map((d) => d * Math.PI / 180)); h.visible = true; return h; },
    // a thing in the world: made once; at: spot
    // something hanging straight down from a hand
    hang(key_, bone, name, make, drop = .3, turn = 0) { const o = cast.get(key_), h = S.thing(name, make); o.root.updateMatrixWorld(true); const v = new THREE.Vector3(0, -.03, -.085).applyMatrix4(o.bones[BONES.indexOf(bone)].matrixWorld); h.position.set(v.x, v.y - drop, v.z); h.rotation.set(0, turn, 0); return h; },
    thing(name, make, at = null) { if (!things.has(name)) { const o = make(); o.traverse((q) => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; } }); things.set(name, o); scene.add(o); } const o = things.get(name); o.visible = true; if (at) { o.position.set(...three(g, at.x, at.y, at.z)); o.rotation.set(0, at.yaw || 0, 0); } return o; },
    box: (l, h, w, mat) => new THREE.Mesh(new THREE.BoxGeometry(l, h, w), mat), tube: (r, h, mat, n = 12, r2 = r) => new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, n), mat),
    canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; },
    // a rope or a wire through some points of the world
    line(name, pts, r, mat) { return S.thing(name, () => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...three(g, ...p)))), pts.length * 8, r, 5), mat)); },
    // ---------- the hero's car: spot, speed (m/s), steer (rad); z by the road under it
    drive(at, v = 0, steer = 0, { ax = 0, ay = 0, rpm = null, gear = null, brake = 0, slip = 0 } = {}) {
      const st = run('standAt')(track, car, { x: at.x, y: at.y, yaw: at.yaw, hint: at.hint ?? env.hint ?? -1 }); Object.assign(trackState, st); env.hint = trackState.hint; car.vx = v; car.vy = slip; car.ax = ax; car.ay = ay; car.steer = steer; car.r = 0; if (rpm) car.rpm = rpm; if (gear) car.gear = gear; car.brake = brake; env.input = { throttle: v > 1 && !brake ? 0.6 : 0, brake, steer: 0 }; env.v = v; env.steer = steer;
    },
    number(n, o) { run('numberOn')(g.model, n, o); }, showDriver(on) { const d = g.model.getObjectByName('Driver'); if (d) d.visible = on; }, fxInput() { return env.input; }, showCar(on) { if (g.model) g.model.visible = on; }, paint(p) { run('paintCar')(g.model, p); },
    // ---------- other cars: k: a place (0 to 11); id: which car; paint
    others: null, async loadOthers(ids) { if (!S.others) S.others = run('createTrafficCars')({ scene, camera, base: BASE, post, name: 'film', most: 12, models: ids.map((_, i) => `p${i}`) }); await Promise.all(ids.map((id, i) => S.others.load(`p${i}`, `${id}_friend`))); const R = run('reflections'); if (R) R.leave(S.others.root); },
    rival(k, at, { v = 0, steer = 0, paint = '#888888', flake = 0.4, spin = 0, brake = false, lean = 0, pitch = 0 } = {}) { const h = at.hint ?? -1, l = run('locate')(track, at.x, at.y, h), G = run('groundAt')(track, l), z = at.fixed ? at.z : G.height, hx = (G.slopeAlong || 0) * l.tx - (G.slopeSide || 0) * l.ty, hy = (G.slopeAlong || 0) * l.ty + (G.slopeSide || 0) * l.tx; env.rivals.push({ model: `p${k}`, x: at.x, y: at.y, z, yaw: at.yaw, vx: v, vy: 0, v, up: [-hx, -hy], pitch, lean, roll: 0, high: 0.5, lift: 0, steer, spin, brake, blink: 0, road: v ? 'on' : 'on', show: 1, paint: new THREE.Color(paint), flake, plate: k % 8 }); },
    get env() { return env; },
  };
  // ---------- focus: what lies before and behind the sharp place goes soft, as through a long lens. After everything else, on the finished picture
  const W = renderer.domElement.width, H = renderer.domElement.height, px = new Uint8Array(W * H * 4), copy = new THREE.DataTexture(px, W, H); copy.minFilter = copy.magFilter = THREE.LinearFilter;
  const lens = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: copy }, tD: { value: post.hdr.depthTexture }, near: { value: 0.1 }, far: { value: 80000 }, focus: { value: 10 }, k: { value: 0 }, most: { value: 0.02 }, asp: { value: W / H }, dark: { value: 0 }, bars: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `uniform sampler2D tC, tD; uniform float near, far, focus, k, most, asp, dark, bars; varying vec2 vUv;
float dist( vec2 u ) { float d = texture2D( tD, u ).r; return ( near * far ) / ( far - d * ( far - near ) ); }
float coc( float z ) { return clamp( k * ( z - focus ) / z, - most, most ); }      // (share of the picture's height; minus: before the sharp place)
vec3 lin( vec3 c ) { return c * c; }
void main() {
  vec3 c0 = lin( texture2D( tC, vUv ).rgb ); float z0 = dist( vUv ), r0 = coc( z0 ); vec3 sum = c0; float w = 1.0;
  if ( k > 0.0 ) for ( int i = 1; i < 72; i ++ ) { float q = sqrt( float( i ) / 71.0 ), a = float( i ) * 2.39996323; vec2 o = vec2( cos( a ) / asp, sin( a ) ) * q; float R = most * q; vec2 u = vUv + o * most; float z = dist( u ), r = coc( z ); 
    // a spot reaches here if its own circle is large enough; what lies behind a sharp thing never bleeds over it
    float reach = r < 0.0 ? - r : min( r, max( abs( r0 ), 0.0 ) ); float s = smoothstep( R - most * 0.09, R + most * 0.03, reach ); vec3 c = lin( texture2D( tC, u ).rgb ); float l = 1.0 + 2.5 * pow( max( c.r, max( c.g, c.b ) ), 6.0 ); sum += c * s * l; w += s * l; }
  vec3 c = sqrt( sum / w ); c *= 1.0 - dark; gl_FragColor = vec4( c, 1.0 );
}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens), over = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(); over.add(quad); quad.frustumCulled = false;
  const EXPO = renderer.toneMappingExposure; let view = null, fresh = true;
  // the eye is settled at each cut (it would open slowly otherwise, and differently in every stretch); then the shot's own setting
  { const wl = window.__worldLight, ad = wl && wl.adapt; if (ad) wl.adapt = (c, dt) => { const ev = ad(c, fresh ? 1e3 : dt); fresh = false; if (view) renderer.toneMappingExposure *= view.expo || 1; return ev; }; } S.cut = () => { fresh = true; };
  S.finish = () => { const v = view; lens.uniforms.near.value = camera.near; lens.uniforms.far.value = camera.far; lens.uniforms.focus.value = v.focus || 10; lens.uniforms.most.value = v.soft || 0.014; lens.uniforms.k.value = v.f || 0; lens.uniforms.dark.value = v.dark || 0; if (!v.f && !v.dark) return; renderer.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); copy.needsUpdate = true; const a = renderer.autoClear, tm = renderer.toneMapping, cs = renderer.outputColorSpace; renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.render(over, flatCam); renderer.autoClear = a; renderer.toneMapping = tm; renderer.outputColorSpace = cs; };
  // the camera of a frame. v: { p, at, fov (degrees, upright), roll, focus (m, or 'at'), f (how shallow, 0 none), near }
  S.look = (v) => { if (globalThis.__camAt) v = { ...v, ...globalThis.__camAt, focus: null, f: 0 }; view = { ...v, focus: Array.isArray(v.focus) || v.focus === 'at' || v.focus == null ? (([a, b, c], d) => { const e = [0, 1, 2].map((i) => v.at[i] - v.p[i]), l = Math.hypot(...e); return ((a - v.p[0]) * e[0] + (b - v.p[1]) * e[1] + (c - v.p[2]) * e[2]) / l; })(Array.isArray(v.focus) ? v.focus : v.at) : v.focus }; camera.position.set(...three(g, ...v.p)); camera.up.set(0, 1, 0); camera.lookAt(...three(g, ...v.at)); if (v.roll) camera.rotateZ(v.roll * Math.PI / 180); camera.near = v.near || 0.12; renderer.toneMappingExposure = EXPO * (v.expo || 1); camera.fov = v.fov || 35; camera.updateProjectionMatrix(); };
  S.begin = () => { env.rivals = []; S.showCar(true); for (const [, o] of cast) { o.root.visible = false; for (const h of Object.values(o.hold)) h.visible = false; } for (const [, o] of things) o.visible = false; };
  S.end = () => { if (S.others) S.others.update({ cars: env.rivals }, 1 / 24, { back: 0, dark: 0 }); };
  return S;
}
