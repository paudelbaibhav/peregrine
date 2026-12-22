// White water that lives in the current (the river between the falls and the pond). Twenty times a second a small pass
// on the graphics card carries the foam along the baked current (riverflow.js): it starts where water falls, breaks,
// piles on a stone or shears, drifts off downstream, turns in the eddies behind the boulders, thins to a net of threads
// and is gone after some seconds. Nothing here counts from when the game was opened, so it looks the same after hours.
//
// What is kept for each quarter metre of river, in one picture of two halves:
//   lower half   how far the water there has come since it last started over, for two layers (east, north; east, north).
//                The foam's and the ripples' patterns are drawn at 'where this water came from', so they move, turn and
//                stretch with the water itself (advected texture coordinates: Max & Becker 1995, Neyret 2003). Each layer
//                starts over every CYCLE seconds while the other one shows, so a pattern never stretches for long.
//   upper half   fresh white water and old thin foam (0..1 and more), and how badly each layer of the pattern is stretched by
//                now: the water shows whichever is less so, and never one combed into stripes
// The car leaves its own mark here: two white tracks and a churned strip between them, which the river then carries off.
import * as THREE from 'three';
import { RIVER_GRID, riverGrid } from './riverflow.js';

export const FOAM = {
  every: 1 / 20,          // s between two passes (the drawing in between slides on with the current)
  cycle: 2.2,             // s before a layer of the pattern starts over
  fresh: 1.0,             // s: beaten-in air rises out of white water
  old: 5.5,               // s: how long the thin foam it leaves lasts
  eddy: 1.5,              // how strongly small eddies stir it
  near: 500,              // m from the crossing within which it runs
  warm: [220, 0.1],       // passes and seconds each, run once while loading, so the river is already flowing
};
// shared by this pass and the water's own shader: the pattern's cycle is shifted from place to place, so the layers never
// all start over together (a pulse you would see)
export const FOAM_GLSL = `
float rvShift(vec2 P) { return 0.5 * sin(P.x * 0.19 + 1.3 * sin(P.y * 0.11)) + 0.5 * sin(P.y * 0.23 + 1.1 * sin(P.x * 0.13)); }
vec2 rvPhase(vec2 P, float ph) { float a = fract(ph + rvShift(P)); return vec2(a, fract(a + 0.5)); }`;

export function createRiverFoam({ renderer, way, data, pattern }) {
  const { nx, ny, step } = RIVER_GRID, G = riverGrid(way), N = nx * ny, zero = 0;
  const pack = (c) => { const a = new Uint16Array(N * 4); for (let q = 0; q < 4; q++) { const s = c[q] == null ? null : data.half[c[q]]; for (let k = 0; k < N; k++) a[k * 4 + q] = s ? s[k] : zero; }
    const t = new THREE.DataTexture(a, nx, ny, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const flow = pack([0, 1, 2, 3]), slope = pack([4, 5, 6, 7]);
  const exact = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear');
  const target = () => new THREE.WebGLRenderTarget(nx, ny * 2, { type: exact ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const rt = [target(), target()]; let at = 0, t = 0, owed = 0;
  const place = { rvO: { value: new THREE.Vector4(G.o[0], G.o[1], G.ex[0], G.ex[1]) }, rvSize: { value: new THREE.Vector2(G.size[0], G.size[1]) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...place, tWas: { value: null }, tFlow: { value: flow }, tPat: { value: pattern }, dt: { value: 0 }, ph: { value: 0 }, dph: { value: 0 }, drift: { value: new THREE.Vector4() }, track: { value: new THREE.Vector4() }, churn: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
varying vec2 vUv; uniform vec4 rvO; uniform vec2 rvSize; uniform sampler2D tWas, tFlow, tPat; uniform float dt, ph, dph; uniform vec4 drift, track; uniform float churn;
${FOAM_GLSL}
vec4 was(vec2 q, float up) { q = clamp(q / rvSize, vec2(${(0.5 / nx).toFixed(7)}, ${(0.5 / ny).toFixed(7)}), vec2(${(1 - 0.5 / nx).toFixed(7)}, ${(1 - 0.5 / ny).toFixed(7)})); return texture2D(tWas, vec2(q.x, (q.y + up) * 0.5)); }
vec2 swirl(vec2 p) { float e = 0.06; vec2 q = p / 9.0; float a = textureLod(tPat, q, 3.0).b, b = textureLod(tPat, q + vec2(e / 3.0, 0.0), 3.0).b, c = textureLod(tPat, q + vec2(0.0, e / 3.0), 3.0).b; return vec2(c - a, a - b) / (e * 3.0); }
void main() {
  float up = step(0.5, vUv.y); vec2 q = vec2(vUv.x, fract(vUv.y * 2.0)) * rvSize;             // metres in the grid
  vec2 ex = rvO.zw, ey = vec2(-ex.y, ex.x), P = rvO.xy + ex * q.x + ey * q.y;                  // east, north
  vec4 F = texture2D(tFlow, q / rvSize), d = was(q, 0.0);
  vec2 a = rvPhase(P, ph), w = 1.0 - abs(a * 2.0 - 1.0);
  vec2 v = F.xy + F.w * ${FOAM.eddy.toFixed(2)} * (swirl(P - d.xy) * w.x + swirl(P - d.zw + 4.1) * w.y);
  vec2 go = vec2(dot(v, ex), dot(v, ey)) * dt;
  if (up < 0.5) {
    // carried along; where the current pulls a pattern apart too fast it slips a little, as torn foam does, and stays foam
    vec2 b0 = q - go, e = vec2(0.5, 0.0); vec4 c = was(b0, 0.0), l = was(b0 - e, 0.0), r = was(b0 + e, 0.0), o = was(b0 - e.yx, 0.0), u = was(b0 + e.yx, 0.0), hx = r - l, hy = u - o;
    vec2 pull = vec2(dot(hx.xy, hx.xy) + dot(hy.xy, hy.xy), dot(hx.zw, hx.zw) + dot(hy.zw, hy.zw));
    vec4 n = mix(c, (l + r + o + u) * 0.25, clamp(pull.xxyy * 0.35 - 0.25, 0.0, 0.7)) + vec4(v, v) * dt;
    vec2 b = fract(a - dph + 1.0);                          // a moment ago: a layer that has just gone round starts over
    if (a.x < b.x) n.xy = vec2(0.0); if (a.y < b.y) n.zw = vec2(0.0);
    gl_FragColor = n;
  } else {
    vec4 n = was(q - go, 1.0);
    // falls and breakers come in surges, each place in its own time
    float pulse = texture2D(tPat, P / 11.0 + drift.xy, 2.0).b * 0.6 + texture2D(tPat, P / 5.0 + drift.zw, 2.0).b * 0.6; pulse = clamp((pulse - 0.6) * 3.2 + 1.0, 0.15, 2.2);
    float lose = 1.0 - exp(-dt / ${FOAM.fresh.toFixed(2)});
    float fresh = n.r * (1.0 - lose) + F.z * pulse * dt, old = n.g * exp(-dt / ${FOAM.old.toFixed(2)}) + n.r * lose * 0.55;
    if (churn > 0.0) {                                      // where the car has just run: from track.xy to track.zw
      vec2 l = track.zw - track.xy, m = q - track.xy; float on = clamp(dot(m, l) / max(dot(l, l), 1e-4), 0.0, 1.0), off = length(m - l * on);
      float side = (off - 0.8) / 0.38; fresh = max(fresh, churn * (exp(-side * side) + 0.35 * exp(-off * off)));
    }
    vec2 e = vec2(0.5, 0.0); vec4 dx = was(q + e, 0.0) - was(q - e, 0.0), dy = was(q + e.yx, 0.0) - was(q - e.yx, 0.0);
    gl_FragColor = vec4(min(fresh, 2.0), min(old, 1.2), dot(dx.xy, dx.xy) + dot(dy.xy, dy.xy), dot(dx.zw, dx.zw) + dot(dy.zw, dy.zw));
  }
  // this picture feeds itself: one broken number would spread through the river and stay
  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.0);
}`, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad);
  scene.matrixWorldAutoUpdate = false;
  let from = null, to = null, much = 0;          // the car since the last pass (metres in the grid)
  function pass(dt) {
    const u = mat.uniforms, one = (x) => x - Math.floor(x); t += dt;
    u.dt.value = dt; u.dph.value = dt / FOAM.cycle; u.ph.value = one(t / FOAM.cycle); u.drift.value.set(one(t * 0.083), one(t * 0.047), one(-t * 0.071), one(t * 0.129));
    u.churn.value = from && to ? much : 0; if (from && to) u.track.value.set(from[0], from[1], to[0], to[1]); from = to; to = null;
    u.tWas.value = rt[at].texture; at = 1 - at; renderer.setRenderTarget(rt[at]); renderer.render(scene, cam);
  }
  function hold(fn) { const was = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; fn(); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = sh; renderer.toneMapping = tm; }
  const uniforms = { ...place, rvWas: { value: null }, rvFlow: { value: flow }, rvSlope: { value: slope }, rvPat: { value: pattern }, rvPh: { value: 0 }, rvSince: { value: 0 } };
  const show = () => { uniforms.rvWas.value = rt[at].texture; uniforms.rvSince.value = owed; const x = (t + owed) / FOAM.cycle; uniforms.rvPh.value = x - Math.floor(x); };
  hold(() => { for (const r of rt) { renderer.setRenderTarget(r); renderer.clear(); } for (let k = 0; k < FOAM.warm[0]; k++) pass(FOAM.warm[1]); });
  show();
  // dt: seconds since the last frame; steps only as many passes as that time asks for (three at most after a hitch)
  function update(dt) {
    owed = Math.min(owed + Math.max(0, dt), FOAM.every * 3.99);
    if (owed >= FOAM.every) hold(() => { while (owed >= FOAM.every) { pass(FOAM.every); owed -= FOAM.every; } });
    show();
  }
  // the car at (east, north), running through water at so many m/s; null when it is dry
  function car(x, y, speed) { if (x == null) { from = to = null; return; } to = G.toGrid(x, y); if (!from || Math.hypot(to[0] - from[0], to[1] - from[1]) > 8) from = to;   // (R or Enter: a jump draws no line)
     much = Math.min(1.1, speed / 14); }
  return { uniforms, update, car, time: () => t, targets: rt, exact };
}
