// Step 13 of the whole-map plan: four quality settings and adaptive resolution.
// Rule from the plan: the resolution drops before the scenery does. Each setting fixes what is costly to change while
// driving (shadow map size, cloud steps, MSAA, texture size) at load; while driving, only the render resolution moves,
// between the setting's lowest and highest, to hold 60 frames a second: down a step when frames run long, back up
// slowly when there is room. Trees, houses, the edges and their distances are the same in every setting.
//   ?q=low|medium|high|ultra   (or the O key: next setting, saved, the page reloads)   ?adapt=off  fixed resolution
//   the fps line shows the setting and the resolution
export const QUALITY = {
  // dpr: the most screen pixels per CSS pixel; scale: [lowest, highest] share of that while driving
  low:    { dpr: 1.0, scale: [0.6, 0.85], shadow: 1024, msaa: 2, clouds: 16, ssao: false, shafts: false, tex1024: true },
  medium: { dpr: 1.25, scale: [0.65, 1.0], shadow: 2048, msaa: 4, clouds: 24, ssao: true, shafts: false, tex1024: false },
  high:   { dpr: 1.5, scale: [0.7, 1.0], shadow: 2048, msaa: 4, clouds: 32, ssao: true, shafts: true, tex1024: false },
  ultra:  { dpr: 2.0, scale: [0.75, 1.0], shadow: 4096, msaa: 4, clouds: 40, ssao: true, shafts: true, tex1024: false },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];
export const ADAPT = {
  target: 1000 / 60,       // ms a frame
  over: 1.12,              // frames this much longer than the target (averaged) for `wait` seconds: one step down
  under: 0.78,             // this much shorter for `waitUp` seconds: a small step up
  wait: 1.0, waitUp: 4.0,
  down: 0.1, up: 0.05,     // steps (each change reallocates the screen buffers, so few and spaced)
};
const KEY = 'peregrine.quality';

export function pickQuality(params) {
  const q = params.get('q');
  if (q && QUALITY[q]) { try { localStorage.setItem(KEY, q); } catch { /* private mode */ } return q; }
  try { const s = localStorage.getItem(KEY); if (s && QUALITY[s]) return s; } catch { /* private mode */ }
  return 'high';
}
export function nextQuality(name) {
  const n = ORDER[(ORDER.indexOf(name) + 1) % ORDER.length];
  try { localStorage.setItem(KEY, n); } catch { /* private mode */ }
  return n;
}

// pure logic (test/quality.mjs drives it with made-up frame times): returns the new scale, or the same one
export function makeAdapter(preset, { dpr = 1, on = true } = {}) {
  const [lo, hi] = preset.scale;
  const st = { scale: hi, ema: ADAPT.target, slow: 0, fast: 0, changes: 0 };
  const base = Math.min(dpr, preset.dpr);
  function tick(dtMs) {
    if (!on) return st.scale;
    const ms = Math.min(dtMs, 100);                          // a hitch (a tab switch, a load) is not a trend
    st.ema += (ms - st.ema) * 0.1;
    const dt = ms / 1000;
    if (st.ema > ADAPT.target * ADAPT.over) { st.slow += dt; st.fast = 0; }
    else if (st.ema < ADAPT.target * ADAPT.under) { st.fast += dt; st.slow = 0; }
    else { st.slow = 0; st.fast = 0; }
    if (st.slow > ADAPT.wait && st.scale > lo + 1e-6) { st.scale = Math.max(lo, +(st.scale - ADAPT.down).toFixed(3)); st.slow = 0; st.ema = ADAPT.target; st.changes++; }
    if (st.fast > ADAPT.waitUp && st.scale < hi - 1e-6) { st.scale = Math.min(hi, +(st.scale + ADAPT.up).toFixed(3)); st.fast = 0; st.changes++; }
    return st.scale;
  }
  return { st, tick, ratio: () => base * st.scale, base };
}
