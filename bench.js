// The benchmark lap (Dec 22, the optimization round): the car drives itself once round the loop on rails, at a fixed
// resolution, and the page writes down what every part of the frame cost. Esc, Settings, Checks, Test lap (or open the game with ?bench=1).
// Made to be run before and after a change: same car, same line, same speed, same pixels, so only the game differs.
//
// What it writes (a .json file in the Downloads folder, and a short text for the clipboard):
//   - for each place on the lap: frames a second, the slow frames, the processor's time, the graphics card's time for each
//     pass (WebGL's own timer, EXT_disjoint_timer_query_webgl2: Chrome and Edge; Firefox has none), draw calls, triangles
//   - every freeze with its place and its cause (recorder.js), the worst frames and where on the lap they were, the graphics card the browser used, the screen, the memory, loading
// Nothing here runs, and nothing is wrapped, until the lap starts; it all comes off again at the end.
// The parts that need no browser (the speed along the lap, the places, the sums) are tested in test/bench.mjs.

import { WORLD } from './world.js';
import { causeOf } from './recorder.js';
export const BENCH = {
  version: 1,
  scale: 1.0,          // share of the full resolution the lap is drawn at (the game's own adaptive resolution is held)
  top: 36,             // m/s on the straights (130 km/h)
  side: 7.5,           // m/s2: how hard the corners may be taken
  accel: 5, brake: 8,  // m/s2
  settle: 1.5,         // s at the start left out of the sums
  worst: 25,           // how many of the slowest frames are listed
};
// places by metres along the lap (the last one that starts at or before the car); far enough apart to compare
export const PLACES = WORLD.spots || [[0, WORLD.name]];
export const placeAt = (s, L) => { const u = ((s % L) + L) % L; let n = PLACES[0][1]; for (const [from, name] of PLACES) if (u >= from) n = name; return n; };

// the speed at every point of the lap: corners by their radius, then no faster than the brakes and the engine allow
export function speedLine(points, B = BENCH) {
  const n = points.length, v = new Float32Array(n);
  for (let i = 0; i < n; i++) { let k = 0; for (let j = -6; j <= 6; j++) k = Math.max(k, Math.abs(points[(i + j + n) % n].k || 0)); v[i] = Math.min(B.top, Math.sqrt(B.side / Math.max(k, 1e-5))); }
  const ds = (i) => points[i].ds || 1;
  for (let r = 0; r < 2; r++) {        // (twice round, so the end of the lap meets its start)
    for (let i = n - 1; i >= 0; i--) { const b = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[b] * v[b] + 2 * B.brake * ds(i))); }
    for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n; v[i] = Math.min(v[i], Math.sqrt(v[a] * v[a] + 2 * B.accel * ds(a))); }
  }
  return v;
}
// where the car is after d metres from point `from`: a smooth spot between two points of the track
export function spotAt(points, s) {
  const n = points.length, L = points[n - 1].s + (points[n - 1].ds || 1); let u = ((s % L) + L) % L, i = Math.min(n - 1, Math.floor(u * n / L));
  while (i > 0 && points[i].s > u) i--; while (i < n - 1 && points[i + 1].s <= u) i++;
  const a = points[i], b = points[(i + 1) % n], t = Math.min(1, Math.max(0, (u - a.s) / (a.ds || 1)));
  const dh = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
  return { i, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, up: ((b.h ?? 0) - (a.h ?? 0)) * t, heading: a.heading + dh * t, s: u };
}
const pick = (a, q) => (a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : null);
export function sums(list) {           // of a list of numbers: the average, the middle one, the one 95 % and 99 % stay under
  const a = list.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); if (!a.length) return null;
  const r = (x) => Math.round(x * 100) / 100;
  return { avg: r(a.reduce((x, y) => x + y, 0) / a.length), mid: r(pick(a, 0.5)), p95: r(pick(a, 0.95)), p99: r(pick(a, 0.99)), n: a.length };
}
// frames: [{ s, ms, cpu, draws, tris, gpu: { pass: ms } | null }]
export function report(frames, L) {
  const of = (F) => {
    const ms = sums(F.map((f) => f.ms)), time = F.reduce((a, f) => a + f.ms, 0), passes = {}, gpu = [];
    for (const f of F) if (f.gpu) { let t = 0; for (const [k, v] of Object.entries(f.gpu)) { (passes[k] ||= []).push(v); t += v; } gpu.push(t); }
    const slow = [...F].map((f) => f.ms).sort((a, b) => b - a).slice(0, Math.max(1, Math.round(F.length / 100)));   // the slowest hundredth
    return { frames: F.length, seconds: +(time / 1000).toFixed(1), fps: +(1000 * F.length / time).toFixed(1), low1: +(1000 * slow.length / slow.reduce((a, b) => a + b, 0)).toFixed(1), frameMs: ms, processorMs: sums(F.map((f) => f.cpu)),
      graphicsMs: sums(gpu), graphicsPasses: Object.fromEntries(Object.entries(passes).map(([k, v]) => [k, sums(v)])), draws: sums(F.map((f) => f.draws))?.mid, triangles: sums(F.map((f) => f.tris))?.mid };
  };
  const by = {}; for (const f of frames) (by[placeAt(f.s, L)] ||= []).push(f);
  return { whole: of(frames), places: Object.fromEntries(PLACES.map(([, n]) => n).filter((n) => by[n]).map((n) => [n, of(by[n])])),
    worst: [...frames].sort((a, b) => b.ms - a.ms).slice(0, BENCH.worst).map((f) => ({ at: Math.round(f.s), place: placeAt(f.s, L), ms: +f.ms.toFixed(1), processorMs: +f.cpu.toFixed(1) })) };
}
// the few lines to paste
export function shortText(R) {
  const g = (p) => (p.graphicsMs ? `, graphics ${p.graphicsMs.mid} ms` : ''), W = R.lap.whole;
  const Z = R.freezes || [];
  return [`Peregrine benchmark ${R.when}`, `${R.graphicsCard}${R.slowerChip ? ' (the slower chip of a laptop)' : ''}`, `${R.quality}, drawn at ${R.drawn.join(' x ')} (screen ${R.screen.join(' x ')} x ${R.pixelRatio})`,
    `whole lap: ${W.fps} fps, slowest 1%: ${W.low1} fps, processor ${W.processorMs.mid} ms${g(W)}`,
    `freezes: ${Z.length}${Z.length ? ' (frames over 50 ms that stand out), the longest first:' : ''}`, ...Z.slice(0, 8).map((f) => `  ${Math.round(f.ms)} ms at ${f.at} m (${f.place}): ${f.cause}`),
    ...Object.entries(R.lap.places).map(([n, p]) => `${n}: ${p.fps} fps (slowest 1% ${p.low1}), processor ${p.processorMs.mid} ms${g(p)}`),
    ...(W.graphicsMs ? ['graphics by part: ' + Object.entries(W.graphicsPasses).sort((a, b) => b[1].mid - a[1].mid).map(([k, v]) => `${k} ${v.mid}`).join(', ') + ' ms'] : ['no graphics timer in this browser'])].join('\n');
}

// ---------------------------------------------------------------- in the browser
// deps: renderer, scene, post, ssao, reflections, clouds, points (the track's), place(spot, speed) puts the car there,
// resize(share | null) holds the resolution (null: back to the game's own), info() what the page knows (quality, ...)
export function createBench({ renderer, scene, post, ssao, reflections, clouds, points, length, place, resize, info, freezes = () => [], slowChip = () => false }) {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const v = speedLine(points), [from, till] = WORLD.testLap || [0, length];      // (a world with a long way round names the part that is measured)
  let on = false, t = 0, s = 0, start = 0, gone = 0, frames = [], cur = null, open = null, waiting = [], spare = [], undo = [], cpu0 = 0, lost = 0, depth = 0, back = null, panel = null, line = null, before = new Set();

  // the graphics card's timer: one part of the frame at a time (the timer can't be nested); its answers come some frames later
  function mark(pass) {
    if (!ext || !cur) return;
    if (open) gl.endQuery(ext.TIME_ELAPSED_EXT);
    open = pass ? { q: spare.pop() || gl.createQuery(), pass, frame: cur } : null;
    if (open) { gl.beginQuery(ext.TIME_ELAPSED_EXT, open.q); waiting.push(open); cur.asked++; }
  }
  function collect() {
    if (!ext) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { lost += waiting.length; for (const w of waiting) { w.frame.bad = true; if (w !== open) spare.push(w.q); } waiting = waiting.filter((w) => w === open); return; }   // (the card changed its clock: those answers mean nothing)
    while (waiting.length && waiting[0] !== open && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const w = waiting.shift(); (w.frame.gpu ||= {})[w.pass] = (w.frame.gpu[w.pass] || 0) + gl.getQueryParameter(w.q, gl.QUERY_RESULT) / 1e6; w.frame.got++; spare.push(w.q);
    }
  }
  const wrap = (o, k, f) => { const was = o[k]; o[k] = f(was); undo.push(() => { o[k] = was; }); };
  function hook() {
    // which part of the frame a draw belongs to, from where it is drawn
    wrap(renderer, 'render', (was) => function (sc, cam) {
      if (!cur) return was.call(this, sc, cam);
      // (a drawing inside a drawing: the car reflection's blur, some 40 small passes made when the car is drawn: timed as one)
      if (depth) { if (open && open.pass !== 'reflection blur') { back = open.pass; mark('reflection blur'); } }
      else {
        const rt = renderer.getRenderTarget(), p = sc !== scene ? null : ssao && rt === ssao.depthRT ? 'depth for AO' : post && rt === post.hdr ? 'main picture' : reflections && reflections.ofCar(rt) ? 'car reflection' : 'car mask';
        if (p) mark(p); else if (open && open.pass !== 'effects and smoothing' && open.pass !== 'clouds' && open.pass !== 'AO') mark(open.pass === 'depth for AO' ? 'AO' : 'effects and smoothing');
      }
      depth++; const r = was.call(this, sc, cam); depth--; return r;
    });
    wrap(renderer, 'renderBufferDirect', (was) => function (...a) { if (back && depth === 1) { const p = back; back = null; mark(p); } return was.apply(this, a); });
    wrap(renderer.shadowMap, 'render', (was) => function (...a) {
      if (!cur || !open || !(renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate) || !a[0].length) return was.apply(this, a);
      const back = open.pass; mark('shadows'); const r = was.apply(this, a); mark(back); return r;
    });
    if (clouds) wrap(clouds, 'update', (was) => function (...a) { mark('clouds'); const r = was.apply(this, a); mark(null); return r; });
  }
  function begin() {
    if (on) return stop('stopped');
    if (panel) { panel.remove(); panel = null; }
    on = true; before = new Set(freezes()); t = 0; gone = from; frames = []; cur = null; lost = 0; s = start = points[0].s; depth = 0; back = null; resize(BENCH.scale); hook();
    renderer.info.autoReset = false; undo.push(() => { renderer.info.autoReset = true; });      // (count the whole frame, not its last pass)
    line = document.createElement('div'); line.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);color:#fff;font:600 16px system-ui,sans-serif;text-shadow:0 1px 3px #000a;pointer-events:none'; document.body.appendChild(line);
  }
  function stop(why = null) {
    mark(null); on = false; cur = null; for (const u of undo.reverse()) u(); undo = []; resize(null); line?.remove(); line = null;
    if (why) return; const wait = performance.now();
    (function last() { collect(); if (waiting.length && performance.now() - wait < 1500) return setTimeout(last, 50); finish(); })();
  }
  // each frame while the lap runs, in place of the driver and the physics. False: the lap is not running
  function drive(dt) {
    if (!on) return false;
    const n = points.length, i = Math.min(n - 1, Math.floor(gone * n / length)), sp = v[i];
    gone += sp * dt; t += dt; s = start + gone;
    if (gone >= till) { place(spotAt(points, start + till - 0.01), sp); stop(); return true; }
    place(spotAt(points, s), sp);
    if (line) line.textContent = `Benchmark lap: ${Math.round(100 * (gone - from) / (till - from))}%. Leave the window in front. Esc stops it.`;
    return true;
  }
  const frameStart = (ms) => { if (!on) return; back = null; collect(); renderer.info.reset(); cpu0 = performance.now(); cur = { s: gone, ms: null, cpu: 0, draws: 0, tris: 0, gpu: null, asked: 0, got: 0, skip: t < BENCH.settle }; const last = frames.at(-1); if (last) last.ms = ms; frames.push(cur); };
  const frameEnd = () => { if (!on || !cur) return; mark(null); cur.cpu = performance.now() - cpu0; cur.draws = renderer.info.render.calls; cur.tris = renderer.info.render.triangles; cur = null; };
  function finish() {
    const F = frames.filter((f) => f.ms != null && !f.skip); for (const f of F) if (f.bad || f.got < f.asked) f.gpu = null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'), res = performance.getEntriesByType('resource');
    const R = { bench: BENCH.version, when: new Date().toLocaleString('sv-SE').slice(0, 16), graphicsCard: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), graphicsTimer: !!ext, timerAnswersLost: lost, ...info(),
      screen: [innerWidth, innerHeight], pixelRatio: devicePixelRatio, drawn: [gl.drawingBufferWidth, gl.drawingBufferHeight], browser: navigator.userAgent, processorThreads: navigator.hardwareConcurrency,
      memory: { textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, shaders: renderer.info.programs.length, scriptMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null },
      loading: { files: res.length, megabytes: +(res.reduce((a, r) => a + (r.decodedBodySize || 0), 0) / 1e6).toFixed(1), lastFileAtSeconds: +(Math.max(0, ...res.map((r) => r.responseEnd)) / 1000).toFixed(1) }, lap: report(F, length), freezes: freezes().filter((f) => !before.has(f)).sort((a, b) => b.ms - a.ms).map((f) => ({ ...f, cause: causeOf(f) })) }; R.slowerChip = slowChip(R.graphicsCard);
    const text = shortText(R), file = `peregrine-benchmark-${R.when.replace(/[: ]/g, '-')}.json`;
    globalThis.__benchResult = R;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(R, null, 1)], { type: 'application/json' })); a.download = file; a.click();
    panel = document.createElement('div'); panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(760px,92vw);max-height:86vh;overflow:auto;background:#10161eee;color:#fff;border-radius:12px;padding:20px 24px;font:14px/1.55 system-ui,sans-serif;z-index:9';
    const h = document.createElement('div'); h.style.cssText = 'font-weight:700;font-size:18px;margin-bottom:6px'; h.textContent = 'Benchmark lap done';
    const p = document.createElement('div'); p.textContent = `Saved in your Downloads folder as ${file}. Send that file, or press Copy and paste the text.`;
    const pre = document.createElement('pre'); pre.style.cssText = 'white-space:pre-wrap;font:12.5px/1.5 ui-monospace,monospace;margin:12px 0'; pre.textContent = text;
    const button = (label, f) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:600 14px system-ui;padding:8px 16px;margin-right:10px;border:0;border-radius:8px;cursor:pointer'; b.onclick = () => { f(b); b.blur(); }; return b; };
    panel.append(h, p, pre, button('Copy', (b) => navigator.clipboard?.writeText(text).then(() => { b.textContent = 'Copied'; })), button('Close', () => { panel.remove(); panel = null; })); document.body.appendChild(panel);
  }
  return { toggle: begin, drive, frameStart, frameEnd, get on() { return on; } };
}
