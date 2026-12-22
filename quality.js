// Step 13 of the whole-map plan: four quality settings and adaptive resolution.
// Rule from the plan: the resolution drops before the scenery does. Each setting fixes what is costly to change while
// driving (shadow map size, the cloud map's size, MSAA, texture size) at load; while driving, only the render resolution moves,
// between the setting's lowest and highest, to hold 60 frames a second: down a step when frames run long, back up
// slowly when there is room (never see-sawing: a change is a hitch of its own, so they are spaced 8 s, and a minute
// after a step down before any step up). Trees, houses, the edges and their distances are the same in every setting.
//   ?q=low|medium|high|ultra   (or the O key: next setting, saved, the page reloads)   ?adapt=off  fixed resolution
//   the fps line shows the setting and the resolution
export const QUALITY = {
  // dpr: the most screen pixels per CSS pixel; scale: [lowest, highest] share of that while driving
  low:    { dpr: 1.0, scale: [0.6, 0.85], shadow: 1024, msaa: 2, clouds: 2048, ssao: false, shafts: false, tex1024: true },
  medium: { dpr: 1.25, scale: [0.65, 1.0], shadow: 2048, msaa: 4, clouds: 3072, ssao: true, shafts: false, tex1024: false },
  high:   { dpr: 1.5, scale: [0.7, 1.0], shadow: 2048, msaa: 4, clouds: 4096, ssao: true, shafts: true, tex1024: false },
  ultra:  { dpr: 2.0, scale: [0.75, 1.0], shadow: 4096, msaa: 4, clouds: 5120, ssao: true, shafts: true, tex1024: false },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];
export const ADAPT = {
  target: 1000 / 60,       // ms a frame
  over: 1.12,              // frames this much longer than the target (averaged) for `wait` seconds: one step down
  under: 0.78,             // this much shorter for `waitUp` seconds: a small step up
  wait: 1.5, waitUp: 20.0,
  down: 0.1, up: 0.05,     // steps (each change reallocates the screen buffers, so few and spaced)
  gap: 8.0,                // s at least between two changes, and after a step down, 60 s before any step up: each
                           // change reallocates every screen buffer (a hitch of its own), so it must never see-saw
  upGap: 60.0,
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
  const st = { scale: hi, ema: ADAPT.target, slow: 0, fast: 0, changes: 0, since: 1e9, sinceDown: 1e9 };
  const base = Math.min(dpr, preset.dpr);
  function tick(dtMs) {
    if (!on) return st.scale;
    const ms = Math.min(dtMs, 100);                          // a hitch (a tab switch, a load) is not a trend
    st.ema += (ms - st.ema) * 0.1;
    const dt = ms / 1000;
    if (st.ema > ADAPT.target * ADAPT.over) { st.slow += dt; st.fast = 0; }
    else if (st.ema < ADAPT.target * ADAPT.under) { st.fast += dt; st.slow = 0; }
    else { st.slow = 0; st.fast = 0; }
    st.since += dt; st.sinceDown += dt;
    if (st.slow > ADAPT.wait && st.scale > lo + 1e-6 && st.since > ADAPT.gap) { st.scale = Math.max(lo, +(st.scale - ADAPT.down).toFixed(3)); st.slow = 0; st.ema = ADAPT.target; st.changes++; st.since = 0; st.sinceDown = 0; }
    if (st.fast > ADAPT.waitUp && st.scale < hi - 1e-6 && st.since > ADAPT.gap && st.sinceDown > ADAPT.upGap) { st.scale = Math.min(hi, +(st.scale + ADAPT.up).toFixed(3)); st.fast = 0; st.changes++; st.since = 0; }
    return st.scale;
  }
  return { st, tick, ratio: () => base * st.scale, base };
}
