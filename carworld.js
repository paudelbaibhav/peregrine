// What the car's paint, glass and trims mirror: the street as it streams past, every frame.
//
// Dec 23 (Susheel: the reflection moves too slowly, as if it ran at a low frame rate; "simply reflect that colour so it also moves
// fast as we are moving"). Until then the world was drawn into a cube round the car, one side a frame: each side changed every sixth
// frame (every eighteenth from the driver's seat), and a whole view of the world was paid for in every one of them. Now the world is
// photographed once for each 32 m of road and the photo is laid along it:
//   strips    what stands to the left and to the right, straight from the side, 32 m high, with its distance; and the ground from above
//   far cube  what lies more than 150 m away, sky and clouds: a new one every 30 m, blended into the last
// Each frame a small shader looks from where the car is now, in all directions, into strips, ground and far cube. So every frame has its
// own reflection, houses near the road rush by and hills hardly move, and the world itself is drawn about once in three frames, a small
// piece at a time, instead of in every one.
//
// It needs only a road's centre line (points: x, y, h, heading, grade), so every world has it.
// Dec 27: it only knew the lap. On the roads past it (net.js) the photos were still those of the lap, more than a kilometre off, and seen from there every direction
// ended in the same spot: the whole car took one tint that changed every few metres. Now it lies along the road the car is on; off every road only sky and far land are mirrored.
import * as THREE from 'three';
import { C as if_, CLIMATE } from './sky.js';

export const CARWORLD = { seg: 32, px: 128, high: 32, low: 2, wide: 16, reach: 220, slots: 12, ahead: 4, behind: 2, farNear: 150, farSize: 128, farEvery: 30, farProxy: 400, sill: 0.4, fade: 0.45, idle: 0.5, off: 15 };      // (off: m from the middle of the road where the photos no longer fit)
// where day and night follow each other (climate/index.js sets both): how light it is now, and how often everything had to be taken anew. An older photo is shown as much darker or brighter as the day has become since
export const LIGHT_NOW = { level: () => 1, anew: 0 };
const C = CARWORLD, MOST = C.ahead + C.behind + 3;

// one shader does both jobs (one program): mode 0 lays a photo into the ring of strips, mode 1 paints what a direction sees
const VERT = `varying vec3 vDir; varying vec2 vUv; uniform int mode;
void main() { vUv = uv; vDir = position; if (mode == 0) gl_Position = vec4(position.xy, 0.0, 1.0); else gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `varying vec3 vDir; varying vec2 vUv; uniform int mode;
uniform sampler2D photo, depth, ring; uniform samplerCube farA, farB; uniform vec3 fromA, fromB; uniform vec4 place[${MOST}], lie[${MOST}]; uniform ivec2 which; uniform float kind, blend, slope;${if_(` uniform float lit[${MOST}]; uniform vec2 litFar;`)}
const float SEG = ${C.seg.toFixed(1)}, HIGH = ${C.high.toFixed(1)}, LOW = ${C.low.toFixed(1)}, WIDE = ${C.wide.toFixed(1)}, REACH = ${C.reach.toFixed(1)}, SLOTS = ${C.slots.toFixed(1)}, SILL = ${C.sill.toFixed(2)}, ROWS = ${(C.px * 3).toFixed(1)}, PX = ${C.px.toFixed(1)}, PROXY = ${C.farProxy.toFixed(1)};
// the pieces of road round the car, in order: place = where the middle lies, seen from the car, and its slot in the ring; lie = its heading (cos, sin), its slope,
// how long it is. which: how many there are, and the car's own. A photo is measured on its own piece's straight line, so bends and hills are right by themselves. The lowest
// SILL metres of a side photo are not used: there it looks along the road's own skin or under it
vec4 strip(int j, float a, float row, float v) { return ${if_('vec4(vec3(lit[j]), 1.0) * ')}texture2D(ring, vec2((place[j].w + 0.5 + clamp(a / lie[j].w, -0.5, 0.5)) / SLOTS, (row * PX + clamp(v * PX, 0.6, PX - 0.6)) / ROWS)); }
vec3 spot(int j, vec3 p) { vec3 q = p - place[j].xyz; return vec3(q.x * lie[j].x - q.z * lie[j].y, -q.x * lie[j].y - q.z * lie[j].x, q.y); }          // metres along, to the left, up
vec3 beyond(vec3 r) { r.y = max(r.y, 0.004); return mix(textureCube(farA, r * PROXY + fromA).rgb${if_(' * litFar.x')}, textureCube(farB, r * PROXY + fromB).rgb${if_(' * litFar.y')}, blend); }          // (nothing of the far land is known below the horizon: near land hides it)
void main() {
  if (mode == 0) {
    if (kind > 1.5) { gl_FragColor = vec4(texture2D(photo, vec2(1.0 - vUv.y, vUv.x)).rgb, 1.0); return; }        // the ground: right to left
    // (heights are kept over the road, which may climb)
    vec2 q = vec2(kind < 0.5 ? vUv.x : 1.0 - vUv.x, clamp(vUv.y + slope * (vUv.x - 0.5) * SEG / HIGH, 0.004, 0.996)); float d = texture2D(depth, q).r;
    gl_FragColor = vec4(min(texture2D(photo, q).rgb, vec3(6e4)), d > 0.999 ? 0.0 : 1.0 / max(d * REACH, 0.6)); return;
  }
  vec3 r = normalize(vDir), q; int j = which.y, last = which.x - 1; vec3 p0 = spot(j, vec3(0.0)); float t = 1.2, t0 = 0.0, f0 = -1.0, g0 = p0.z - lie[j].z * p0.x, hit = -1.0, land = -1.0;
  for (int i = 0; i < 18; i++) {
    q = spot(j, r * t); for (int m = 0; m < 2; m++) { float h = 0.5 * lie[j].w; if (q.x > h && j < last) { j++; q = spot(j, r * t); } else if (q.x < -h && j > 0) { j--; q = spot(j, r * t); } }
    if (abs(q.x) > 0.5 * lie[j].w + 6.0) break;                     // past the last photo
    float g = q.z - lie[j].z * q.x, v = (max(g, SILL) + LOW) / HIGH, f = v < 1.0 ? abs(q.y) * strip(j, q.x, q.y > 0.0 ? 0.0 : 1.0, v).a - 1.0 : -1.0;
    float th = f > 0.0 ? mix(t0, t, clamp(-f0 / max(f - f0, 1e-4), 0.0, 1.0)) : 1e6, tg = g < 0.0 ? mix(t0, t, clamp(g0 / max(g0 - g, 1e-4), 0.0, 1.0)) : 1e6;
    if (th < 1e5 || tg < 1e5) { if (th < tg) hit = th; else land = tg; break; }
    if (v > 1.0 && r.y > 0.0) break;
    f0 = max(f, -1.0); g0 = g; t0 = t; t *= 1.32;
  }
  vec3 col;
  if (hit >= 0.0) { q = spot(j, r * hit); col = strip(j, q.x, q.y > 0.0 ? 0.0 : 1.0, (max(q.z - lie[j].z * q.x, SILL) + LOW) / HIGH).rgb; }
  else {
    col = beyond(r); float on = land < 0.0 ? 0.0 : smoothstep(140.0, 70.0, land);
    if (on > 0.0) { q = spot(j, r * land); col = mix(col, strip(j, q.x, 2.0, clamp(q.y / WIDE * 0.5 + 0.5, 0.01, 0.99)).rgb * mix(0.5, 1.0, smoothstep(0.8, 4.0, length(r.xz) * land)), on); }     // (darker beside the car: its own shade)
  }
  gl_FragColor = vec4(min(col, vec3(6e4)), 1.0);
}`;

// draw(camera, target, side, near): the world into a target, as the car's reflection wants it (reflect.js: without the car, grass and sparks, trees as cards;
// near: the far land is not needed). lift: how high over the car's floor the picture is taken
export function createCarWorld({ renderer, track, base, draw, lift, far }) {
  let way = track, P, n, L, count, seg, open;      // (the road under the car, in whole pieces; open: it has two ends)
  function lieOn(R) { way = R; P = R.points; n = P.length; L = R.length; count = Math.max(1, Math.floor(L / C.seg)); seg = L / count; open = R.closed === false; }
  lieOn(track);
  const type = THREE.HalfFloatType, photo = new THREE.WebGLRenderTarget(C.px, C.px, { type, generateMipmaps: false }); photo.depthTexture = new THREE.DepthTexture(C.px, C.px);
  const ring = new THREE.WebGLRenderTarget(C.px * C.slots, C.px * 3, { type, generateMipmaps: false, depthBuffer: false }); ring.texture.wrapS = THREE.RepeatWrapping;
  const cubes = [0, 1, 2].map(() => { const rt = new THREE.WebGLCubeRenderTarget(C.farSize, { type, generateMipmaps: false }); return { rt, at: new THREE.Vector3(), lit: 1 }; }); let anew = 0; const since = (o) => Math.min(1.6, LIGHT_NOW.level() / o.lit);      // (a photo of the night, lit by lamps, says little about the day)
  const farCam = new THREE.CubeCamera(C.farNear, far, cubes[0].rt); let coords = null;
  const make = (mode, side) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: {
    mode: { value: mode }, photo: { value: mode ? null : photo.texture }, depth: { value: mode ? null : photo.depthTexture }, ring: { value: mode ? ring.texture : null }, farA: { value: mode ? cubes[0].rt.texture : null }, farB: { value: mode ? cubes[1].rt.texture : null },
    fromA: { value: new THREE.Vector3() }, fromB: { value: new THREE.Vector3() }, place: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, lie: { value: Array.from({ length: MOST }, () => new THREE.Vector4(1, 0, 0, 1)) }, which: { value: new THREE.Vector2() }, kind: { value: 0 }, slope: { value: 0 }, blend: { value: 0 }, ...(CLIMATE ? { lit: { value: new Array(MOST).fill(1) }, litFar: { value: new THREE.Vector2(1, 1) } } : {}) } });
  const lay = make(0, THREE.DoubleSide), paint = make(1, THREE.DoubleSide), flat = new THREE.Scene(), room = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lay), box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), paint); sheet.frustumCulled = box.frustumCulled = false; flat.add(sheet); room.add(box);
  const cam = new THREE.OrthographicCamera(-seg / 2, seg / 2, C.high - C.low, -C.low, 0, C.reach), top = new THREE.OrthographicCamera(-C.wide, C.wide, seg / 2, -seg / 2, 0, 9);
  const slots = Array.from({ length: C.slots }, () => ({ id: -1, done: 0, when: 0, lit: 1 })), at = new THREE.Vector3(), aim = new THREE.Vector3(), now = () => performance.now() / 1000;
  const wrap = (s) => (open ? Math.max(0, Math.min(L, s)) : ((s % L) + L) % L), point = (s) => P[Math.min(n - 1, Math.floor(wrap(s) / L * n))];
  // piece k lies in slot k mod slots; over the start line the numbers run on, turn after turn
  let near = 0, piece = 0, turn = 0, dir = 1, nextFar = 0, side = 0, fade = 1, last = now(), started = false, rest = 0, lastPiece = 0;

  function find(x, y) {
    const d2 = (i) => { if (open && (i < 0 || i >= n)) return Infinity; const p = P[(i + n) % n]; return (p.x - x) ** 2 + (p.y - y) ** 2; }; let b = near, m = d2(near);
    for (let i = near - 25; i <= near + 25; i++) { const d = d2(i); if (d < m) { m = d; b = i; } }
    if (m > 900) for (let i = 0; i < n; i += 4) { const d = d2(i); if (d < m) { m = d; b = i; } }
    if (!open && (Math.abs(b - near) > n / 2 || b < 0 || b >= n)) turn += b < 0 || b - near > n / 2 ? -1 : 1;
    near = ((b % n) + n) % n; return P[near];
  }
  // the road under the car: the same one as long as the car is on it, else whichever the ground is of (net.js)
  let hint = -1;
  function follow(x, y) {
    if (!track.net) return false; const p = P[near], half = p.half || (p.width || 10) / 2, q = Math.hypot(p.x - x, p.y - y); if (started && q < half + 1) return false;
    const l = track.net.locate(x, y, hint), R = track.net.roadOf(l.i); hint = l.i; if (R === way) return false;
    lieOn(R); near = Math.max(0, Math.min(n - 1, (l.i >= track.net.over ? l.i - track.net.over : l.i) - (R.base || 0))); turn = 0; for (const sl of slots) { sl.id = -1; sl.done = 0; }
    cam.left = -seg / 2; cam.right = seg / 2; cam.updateProjectionMatrix(); top.top = seg / 2; top.bottom = -seg / 2; top.updateProjectionMatrix(); return true;
  }
  const real = (id) => !open || (id >= 0 && id < count);
  const slotOf = (id) => slots[((id % C.slots) + C.slots) % C.slots];
  const has = (id) => { const sl = slotOf(id); return real(id) && sl.id === id && sl.done === 7; };
  function photograph(id, kind) {
    const s = (((id % count) + count) % count + 0.5) * seg, p = point(s), c = Math.cos(p.heading), sn = Math.sin(p.heading), view = kind === 2 ? top : cam, sl = slotOf(id);
    at.set(p.x, p.h - base, -p.y);
    if (kind === 2) { at.y += 5; view.up.set(c, 0, -sn); aim.set(at.x, at.y - 1, at.z); } else { const q = kind === 0 ? 1 : -1; view.up.set(0, 1, 0); aim.set(at.x - sn * q, at.y, at.z - c * q); }
    view.position.copy(at); view.lookAt(aim); view.updateMatrixWorld(true); draw(view, photo, 0, true);
    lay.uniforms.kind.value = kind; lay.uniforms.slope.value = p.grade || 0;
    const k = ((id % C.slots) + C.slots) % C.slots, was = renderer.autoClear, prev = renderer.getRenderTarget(); renderer.autoClear = false;
    ring.viewport.set(k * C.px, kind * C.px, C.px, C.px); renderer.setRenderTarget(ring); renderer.render(flat, eye); renderer.setRenderTarget(prev); renderer.autoClear = was;
    if (sl.id !== id) { sl.id = id; sl.done = 0; } sl.done |= 1 << kind; sl.when = now(); sl.lit = LIGHT_NOW.level();
  }
  function farSide(pos) {          // one side of the next far cube; the last one brings it in
    if (coords !== renderer.coordinateSystem) { farCam.coordinateSystem = coords = renderer.coordinateSystem; farCam.updateCoordinateSystem(); }
    const cube = cubes[2]; if (side === 0) { cube.at.copy(pos); cube.lit = LIGHT_NOW.level(); } farCam.position.copy(cube.at); farCam.updateMatrixWorld(true);
    if (side === 3) side = 4;      // (the side that looks down shows only road, and the road has its own photo)
    draw(farCam.children[side], cube.rt, side, false);
    if (++side < 6) return; side = 0; cubes.push(cubes.shift()); fade = 0; nextFar = now() + 2;          // (0: the one before, 1: this one, 2: free)
  }
  // the most wanted piece of work: a missing photo near the car, then the far cube, then, now and then, a photo taken anew
  function wanted() {
    for (const q of [0, 1, -1, 2, 3, -2, 4]) { const id = piece + q * dir; if (q > C.ahead || -q > C.behind || !real(id)) continue; const sl = slotOf(id); if (sl.id !== id) return [id, 0]; for (let k = 0; k < 3; k++) if (!(sl.done & (1 << k))) return [id, k]; }
    return null;
  }
  const flatMove = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  let stale = 0;
  function work(pos) {
    const w = wanted(); if (w) { photograph(...w); return true; }
    if (side > 0 || flatMove(pos, cubes[1].at) > C.farEvery || now() > nextFar) { farSide(pos); return true; }
    if (now() > rest) { rest = now() + C.idle; const id = piece + (Math.floor(stale / 3) % 4) - 1; if (slotOf(id).id === id) { photograph(id, stale % 3); stale++; return true; } stale++; }
    return false;
  }
  return {
    // pos: the middle of the picture; allowed: a piece of the world may be drawn in this frame. warm: behind the loading
    // text (warmup.js). Paints all six sides of rt
    update(pos, rt, faces, allowed, warm = false) {
      const other = follow(pos.x, -pos.z), p = find(pos.x, -pos.z), s = p.s + (pos.x - p.x) * Math.cos(p.heading) + (-pos.z - p.y) * Math.sin(p.heading) + turn * L, id = open ? Math.max(0, Math.min(count - 1, Math.floor(s / seg))) : Math.floor(s / seg); if (id !== piece) { dir = id > piece ? 1 : -1; piece = id; }
      if (anew !== LIGHT_NOW.anew) { anew = LIGHT_NOW.anew; for (const sl of slots) sl.done = 0; nextFar = side = 0; }      // (another hour, all at once)
      const jumped = !other && Math.abs(id - lastPiece) > 3; lastPiece = id;
      if (warm) { for (let k = 0; k < 3; k++) photograph(piece, k); side = 0; farSide(pos); started = false; for (const sl of slots) sl.id = -1; }      // (one of every kind, so that all is built; none of it is kept)
      else if (!started) { started = true; for (let w = wanted(), k = 0; w && k < 30; w = wanted(), k++) photograph(...w); side = 0; for (let k = 0; k < 2; k++) do farSide(pos); while (side > 0); fade = 1; }      // (behind the loading text: all at once)
      else if (jumped) { side = 0; dir = 1; for (const q of [0, dir]) for (let k = 0; k < 3; k++) if (real(piece + q) && !has(piece + q)) photograph(piece + q, k); }      // (put back at the start: what is beside the car now, the rest in the next frames)
      else if (!has(piece)) { for (let k = 0; k < 3; k++) if (slotOf(piece).id !== piece || !(slotOf(piece).done & (1 << k))) photograph(piece, k); }      // (a very slow computer fell behind: only what is under the car)
      else if (allowed || (real(piece + dir) && !has(piece + dir))) work(pos);
      const t = now(); fade = Math.min(1, fade + Math.min(0.1, t - last) / C.fade); last = t;
      const u = paint.uniforms; let lo = 0, hi = 0; while (lo > -C.behind - 1 && has(piece + lo - 1)) lo--; while (hi < C.ahead + 1 && hi - lo < MOST - 1 && has(piece + hi + 1)) hi++;
      for (let k = lo; k <= hi; k++) { const o = point((((piece + k) % count) + count) % count * seg + seg / 2), sl = (((piece + k) % C.slots) + C.slots) % C.slots;
        u.place.value[k - lo].set(o.x - pos.x, o.h - base - pos.y, -o.y - pos.z, sl); u.lie.value[k - lo].set(Math.cos(o.heading), Math.sin(o.heading), o.grade || 0, seg); if (CLIMATE) u.lit.value[k - lo] = since(slotOf(piece + k)); }
      if (CLIMATE) u.litFar.value.set(since(cubes[0]), since(cubes[1]));
      u.which.value.set(hi - lo + 1, -lo); if (Math.hypot(p.x - pos.x, p.y + pos.z) > (p.half || 0) + C.off) { u.which.value.set(1, 0); u.lie.value[0].w = -1e3; }      // (off the road: only what is far)
      u.farA.value = cubes[0].rt.texture; u.farB.value = cubes[1].rt.texture; u.fromA.value.subVectors(pos, cubes[0].at); u.fromB.value.subVectors(pos, cubes[1].at); u.blend.value = fade * fade * (3 - 2 * fade);
      box.position.copy(pos); box.updateMatrixWorld(true); const prev = renderer.getRenderTarget(); for (let k = 0; k < 6; k++) { renderer.setRenderTarget(rt, k); renderer.render(room, faces[k]); } renderer.setRenderTarget(prev);
    },
    owns: (rt) => rt === photo || cubes.some((c) => c.rt === rt), ring, cubes, slots, material: paint,
  };
}
