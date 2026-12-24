// Step 13 of the whole-map plan: the quality settings and adaptive resolution. Dec 23: a fifth one below the four, Lite, for laptops without a graphics
// card of their own, and a start that looks at the computer first (level.js, device.js, guard.js) where every computer used to get High.
// Rule from the plan: the resolution drops before the scenery does. Each setting fixes what is costly to change while
// driving (shadow map size, the cloud map's size, MSAA, texture size) at load; while driving, only the render resolution moves,
// between the setting's lowest and highest, to hold 60 frames a second: down a step when frames run long, back up
// slowly when there is room, or as a trial after a minute on target (never see-sawing: a change is a hitch of its own, so they are spaced 8 s, and a minute
// after a step down before any step up). Medium, High and Ultra show the same world; Low and Lite show less of what the car can't touch (scenery.js).
//   ?q=lite|low|medium|high|ultra   (for this visit; the menu's Picture quality row is what stays)   ?adapt=off  fixed resolution   ?fps=30|60|0  frame limit
//   the fps line shows the setting and the resolution
export const QUALITY = {
  // dpr: the most screen pixels per CSS pixel; scale: [lowest, highest] share of that while driving
  // carRef: a side of the car's own reflection of the world (reflect.js); dents: how fine a sheet folds in a crash, m (damageview.js)
  // pixels: at most this many are drawn, whatever the window; fps: the frame limit it starts with, 0 none ('auto': 30, and 60 when there is room: createPacer);
  // direct: drawn straight to the screen, with none of post.js' pictures in between
  lite:   { dpr: 1.0, scale: [0.6, 1.0], pixels: 0.8e6, shadow: 1024, msaa: 0, clouds: 1024, ssao: false, shafts: false, tex1024: true, carRef: 0, dents: 0.14, fps: 'auto', direct: true },
  low:    { dpr: 1.0, scale: [0.6, 0.85], pixels: 2.1e6, fps: 60, shadow: 1024, msaa: 2, clouds: 2048, ssao: false, shafts: false, tex1024: true, carRef: 128, dents: 0.11 },
  medium: { dpr: 1.25, scale: [0.65, 1.0], fps: 60, shadow: 2048, msaa: 4, clouds: 3072, ssao: true, shafts: false, tex1024: false, carRef: 128, dents: 0.09 },
  high:   { dpr: 1.5, scale: [0.7, 1.0], fps: 60, shadow: 2048, msaa: 4, clouds: 4096, ssao: true, shafts: true, tex1024: false, carRef: 256, dents: 0.07 },
  ultra:  { dpr: 2.0, scale: [0.75, 1.0], fps: 60, shadow: 4096, msaa: 4, clouds: 5120, ssao: true, shafts: true, tex1024: false, carRef: 256, dents: 0.07 },
};
export const ORDER = ['lite', 'low', 'medium', 'high', 'ultra'];
export const ADAPT = {
  target: 1000 / 60,       // ms a frame
  over: 1.12,              // frames this much longer than the target (averaged) for `wait` seconds: one step down
  under: 0.78,             // this much shorter for `waitUp` seconds: a small step up
  wait: 1.5, waitUp: 20.0,
  down: 0.1, up: 0.05,     // steps (each change reallocates the screen buffers, so few and spaced)
  gap: 8.0,                // s at least between two changes, and after a step down, 60 s before any step up: each
                           // change reallocates every screen buffer (a hitch of its own), so it must never see-saw
  upGap: 60.0,
  // A screen never shows frames shorter than its own beat (16.7 ms at 60 Hz), so on most screens `under` never comes and the
  // resolution stayed down for good after one slow spell (Dec 22). So after `tryAfter` seconds of frames on target, one small
  // step up as a trial. If it is too much, back to exactly where it was, and the next trial waits twice as long.
  steady: 1.06, tryAfter: 60.0, tryMost: 960.0, trial: 30.0,
};
// pure logic (test/farworld.mjs drives it with made-up frame times): returns the new scale, or the same one
export function makeAdapter(preset, { dpr = 1, on = true, w = 0, h = 0 } = {}) {
  const [lo, hi] = preset.scale;
  const st = { target: ADAPT.target, scale: hi, ema: ADAPT.target, slow: 0, fast: 0, changes: 0, since: 1e9, sinceDown: 1e9, held: 0, tryWait: ADAPT.tryAfter, from: null };
  // the most screen pixels per CSS pixel: the setting's own, and in a big window no more than its number of pixels
  const baseFor = (w, h) => Math.min(dpr, preset.dpr, preset.pixels && w * h ? Math.sqrt(preset.pixels / (w * h)) / hi : Infinity); let base = baseFor(w, h);
  function tick(dtMs) {
    if (!on) return st.scale;
    const ms = Math.min(dtMs, 100);                          // a hitch (a tab switch, a load) is not a trend
    st.ema += (ms - st.ema) * 0.1;
    const dt = ms / 1000;
    if (st.ema > st.target * ADAPT.over) { st.slow += dt; st.fast = 0; }
    else if (st.ema < st.target * ADAPT.under) { st.fast += dt; st.slow = 0; }
    else { st.slow = 0; st.fast = 0; }
    st.since += dt; st.sinceDown += dt;
    st.held = st.ema <= st.target * ADAPT.steady ? st.held + dt : 0;
    if (st.from != null && st.since > ADAPT.trial) { st.from = null; st.tryWait = ADAPT.tryAfter; }        // the trial held
    if (st.from != null && st.slow > ADAPT.wait) {                                                       // the trial was too much
      st.scale = st.from; st.from = null; st.tryWait = Math.min(ADAPT.tryMost, st.tryWait * 2);
      st.slow = 0; st.held = 0; st.ema = st.target; st.changes++; st.since = 0; st.sinceDown = 0; return st.scale;
    }
    if (st.slow > ADAPT.wait && st.scale > lo + 1e-6 && st.since > ADAPT.gap) { st.scale = Math.max(lo, +(st.scale - ADAPT.down).toFixed(3)); st.slow = 0; st.ema = st.target; st.changes++; st.since = 0; st.sinceDown = 0; }
    if (st.fast > ADAPT.waitUp && st.scale < hi - 1e-6 && st.since > ADAPT.gap && st.sinceDown > ADAPT.upGap) { st.scale = Math.min(hi, +(st.scale + ADAPT.up).toFixed(3)); st.fast = 0; st.changes++; st.since = 0; }
    if (st.held > st.tryWait && st.scale < hi - 1e-6 && st.sinceDown > ADAPT.upGap) { st.from = st.scale; st.scale = Math.min(hi, +(st.scale + ADAPT.up).toFixed(3)); st.held = 0; st.changes++; st.since = 0; }
    return st.scale;
  }
  return { st, tick, ratio: () => base * st.scale, get base() { return base; }, get share() { return hi > lo ? (st.scale - lo) / (hi - lo) : 1; }, fit(w, h) { base = baseFor(w, h); return base; },
    aim(ms) { if (ms === st.target) return; st.target = ms; st.ema = ms; st.slow = st.fast = st.held = 0; } };      // (a new frame limit: the time a frame may take)
}

// A frame limit. A weak graphics chip that never gets a pause takes the whole computer down with it: Windows draws its desktop on the same chip, and
// the browser and every other program wait for it (Dec 23, "the whole PC starts lagging"). So Lite starts at 30 frames a second, evenly spaced, which leaves
// the chip idle part of the time, and tries 60 now and then: kept if every frame comes in time at full resolution, else back to 30, and the next trial waits twice as long.
//   due(now) -> is it time for a frame?   seen(ms, share): the time since the last one drawn, and where the resolution stands (0 to 1)
export const PACE = { after: 25, trial: 4, wait: 60, most: 960 };
// Even steps on any screen (Dec 24): a frame can only show on the screen's own beat. "60" on a 165 Hz screen came out as two beats, then three, then two:
// 60 a second, and never smooth. So the beat is measured, and every frame stands for the same number of beats, the one nearest to the limit and not
// under 50 for 60: 165 Hz gives 55, 144 gives 72, 120 and 240 give 60, 75 and 60 stay as they are.
export function beatsFor(beat, fps) { const rate = 1000 / beat; let k = Math.max(1, Math.round(rate / fps)); while (k > 1 && rate / k < fps * 0.82) k--; return k; }
export function createPacer(limit) {
  const st = { fps: limit === 'auto' ? 30 : limit || 0, auto: limit === 'auto', next: 0, t: 0, held: 0, wait: PACE.after, tryT: -1, late: 0, n: 0, beat: 0, last: 0, call: 0, L: [] };
  // the screen's beat: the usual time between two calls of the browser, the long ones (the page was busy) left out
  function listen(now) {
    const d = now - st.call; st.call = now; if (d < 3 || d > 40) return; st.L.push(d); if (st.L.length < 90) return;
    const s = st.L.slice().sort((a, b) => a - b), low = s[9], mine = s.filter((x) => x < low * 1.25); st.L = []; if (mine.length < 30) return; const b = mine.reduce((x, y) => x + y, 0) / mine.length; if (!(Math.abs(b / st.beat - 1) < 0.03)) st.beat = b;      // (another screen, not a breath of noise)
  }
  const gapOf = () => (st.beat ? st.beat * beatsFor(st.beat, st.fps) : 1000 / st.fps);
  return { st, get target() { return st.fps ? gapOf() : ADAPT.target; },
    set(limit) { st.auto = limit === 'auto'; st.fps = st.auto ? 30 : limit || 0; st.next = 0; st.held = 0; st.tryT = -1; st.wait = PACE.after; },
    due(now) {
      listen(now); if (!st.fps) return true;
      if (st.beat) { if (now - st.last < gapOf() - st.beat * 0.5) return false; st.last = now; return true; }
      const gap = 1000 / st.fps; if (st.next && now < st.next - 4) return false;      // (4 ms: the screen's own beat is never exact)
      st.next = st.next && now - st.next < gap ? st.next + gap : now + gap; return true;
    },
    seen(ms, share) {
      if (!st.auto) return; const dt = Math.min(ms, 100) / 1000, gap = gapOf();
      if (st.fps === 30) { st.held = ms < gap * 1.08 && share > 0.98 ? st.held + dt : ms > gap * 1.35 ? 0 : st.held; if (st.held > st.wait) { st.fps = 60; st.next = 0; st.tryT = st.late = st.n = 0; } return; }
      if (st.tryT >= 0) { st.tryT += dt; if (st.tryT > 0.3) { st.n++; if (ms > gap * 1.26) st.late++; } if (st.tryT > PACE.trial) { const ok = st.late <= st.n * 0.04; st.tryT = -1; if (ok) { st.held = 0; } else back(); } return; }
      st.late = st.late * 0.985 + (ms > gap * 1.26 ? 1 : 0); st.t += dt; if (st.late > 12) back(); else if (st.t > 120) { st.t = 0; st.wait = PACE.after; }      // (it held for a while, then a heavier part of the map: 30 again)
    } };
  function back() { st.fps = 30; st.next = 0; st.held = 0; st.tryT = -1; st.late = 0; st.wait = Math.min(PACE.most, Math.max(PACE.wait, st.wait * 2)); }
}
