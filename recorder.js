// Writes down every freeze while you drive, and what stopped the game if it stops (Dec 23: he saw freezes and a crash that no test
// here can see, for want of a graphics card). Always on, and it costs next to nothing: one comparison a frame, a line of text
// kept in the browser every two seconds. The report is short, made to be copied and pasted: Settings, "Copy the drive report", or the
// panel that comes up when the graphics card gives up, when the game's own code fails, or at the next start after a sudden end.
//
// A freeze: a frame over 50 ms that is also 2.5 times as long as the frames around it. Its cause, from what changed in that frame:
//   shaders, pictures or shapes made; the screen's own pictures made anew (a change of resolution); the game's code (the processor's
//   share of the frame is the bigger one); the browser's memory clean-up; or none of these, and then it was the graphics card or the browser.
export const FREEZE = { ms: 50, times: 2.5, keep: 30, every: 2, key: 'peregrine.flight' };

export function causeOf(f) {
  const w = [], n = (k, one, many) => { if (k > 0) w.push(`${k} ${k === 1 ? one : many} made`); };
  n(f.shaders, 'shader', 'shaders'); n(f.pictures, 'picture', 'pictures'); if (f.shapes > 3) n(f.shapes, 'shape', 'shapes'); if (f.sent > 3) w.push(`${f.sent.toFixed(0)} MB sent to the graphics card`);
  if (f.resized) w.push('resolution changed'); if (f.cpu > 0.5 * f.ms) w.push(`the game's own code${f.parts ? ` (${f.parts})` : ''}`); if (f.freed > 15) w.push(`memory clean-up, ${f.freed.toFixed(0)} MB`);
  return w.length ? w.join(', ') : 'the graphics card or the browser';
}
// tells a freeze from a slow stretch: ms, one frame after the other -> true at a freeze
export function createDetector(F = FREEZE) { let usual = 17; return (ms) => { const yes = ms > F.ms && ms > F.times * usual; usual += (Math.min(ms, 3 * usual) - usual) * 0.05; return yes; }; }
// a chip that shares the laptop's own memory, by the name the browser gives (many laptops have one beside the real graphics card, and Windows may give the browser that one)
export const slowChip = (name) => /Intel|Iris|UHD|HD Graphics|SwiftShader|Basic Render|llvmpipe|Radeon(\(TM\)|™)? (Vega|Graphics|\d{3}M)\b/i.test(name) && !/\bArc\b|\bRX\b|GeForce|RTX|GTX/i.test(name);
export const cleanChip = (s) => String(s || '').replace(/^ANGLE \(\w+, /, '').replace(/ \(0x[0-9A-F]+\)/i, '').replace(/ Direct3D.*| \(?D3D.*/, '').trim();

const row = (f) => `${Math.round(f.ms)} ms at ${f.at} m (${f.place}), ${f.kmh} km/h, ${f.view}: ${causeOf(f)}`;
export function reportText(R) {
  const h = R.info || {}, L = [...(R.freezes || [])].sort((a, b) => b.ms - a.ms);
  return ['Peregrine drive report', `graphics: ${h.chip || 'not told'}${h.chip && slowChip(h.chip) ? ' (the slower chip of a laptop)' : ''}`, `${h.quality || ''} quality, drawn at ${h.drawn || ''}, ${h.browser || ''}`,
    ...(R.stopped ? [`stopped: ${R.stopped}`] : []), `last seen at ${R.at} m (${R.place}), ${R.kmh} km/h, ${R.view}, ${Math.round(R.t)} s after the start, ${R.fps} fps`, `memory: ${R.memory || 'not told'}`, ...(R.loads || []),
    `freezes: ${R.count || 0}${L.length ? ', the longest first:' : ''}`, ...L.slice(0, 12).map((f) => '  ' + row(f))].join('\n');
}

// loads(): the lines on how long it took to open (engine/loadtimes.js)
// where(): { at, place, kmh, view }; info(): { quality, drawn, ... }; made(): what the graphics card holds now, { shaders, pictures, shapes, size }
export function createRecorder({ where, info, made, loads = () => [], store = null, now = () => performance.now() }) {
  const R = { started: Date.now(), t: 0, at: 0, place: '', kmh: 0, view: '', fps: 0, count: 0, freezes: [], stopped: null, closed: false, info: null, memory: '' }, freeze = createDetector(); let last = null, t0 = now(), saved = 0, n = 0, before = null, heap = 0, skip = 30;
  try { before = JSON.parse(store && store.getItem(FREEZE.key)); } catch (e) { /* storage blocked */ }
  const save = () => { try { if (store) store.setItem(FREEZE.key, JSON.stringify(R)); } catch (e) { /* full or blocked */ } };
  const mb = () => (globalThis.performance && performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0);
  // ms: since the last frame began; cpu: how long the page's own work on that last frame took
  function frame(ms, cpu, parts = '') {
    const m = made(), h = mb(), w = last; let f = null; R.t += ms / 1000; n++;
    if (skip > 0) skip--;                                             // (the first frames after the loading text, a pause, another window)
    else if (freeze(ms) && w) {
      f = { ...where(), ms, cpu, t: Math.round(R.t), shaders: m.shaders - w.shaders, pictures: m.pictures - w.pictures, shapes: m.shapes - w.shapes, resized: m.size !== w.size, sent: ((m.sent || 0) - (w.sent || 0)) / 1e6, freed: heap - h, parts };
      R.count++; R.freezes.push(f); if (R.freezes.length > FREEZE.keep) R.freezes.splice(R.freezes.reduce((a, q, i, L) => (q.ms < L[a].ms ? i : a), 0), 1);
    }
    last = m; heap = h;
    if (now() - saved > FREEZE.every * 1000) { const s = (now() - saved) / 1000; R.fps = saved ? Math.round(n / s) : 0; n = 0; saved = now(); Object.assign(R, where()); R.info ||= info(); R.loads = loads(); R.memory = `${h ? Math.round(h) + ' MB of script, ' : ''}${m.pictures} pictures, ${m.shapes} shapes, ${m.shaders} shaders`; save(); }
    return f;
  }
  return { frame, rest() { skip = 30; }, stop(why) { if (R.stopped) return; R.stopped = String(why).slice(0, 500); Object.assign(R, where()); R.info ||= info(); save(); }, close() { R.closed = true; save(); }, open() { R.closed = false; },
    text: () => { Object.assign(R, where()); R.info ||= info(); R.loads = loads(); return reportText(R); }, record: R, before: before && before.t > 5 && (before.stopped || !before.closed) ? before : null, since: () => now() - t0 };
}

// how much is sent to the graphics card, counted where it is sent (shapes; pictures show as made): () -> bytes so far
export function watchSending(gl) {
  let bytes = 0; const count = (k, f) => { const was = gl[k]; gl[k] = function (...a) { bytes += f(a); return was.apply(gl, a); }; };
  count('bufferData', (a) => (typeof a[1] === 'number' ? 0 : a[1] ? a[1].byteLength : 0)); count('bufferSubData', (a) => (a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength));
  return () => bytes;
}

// a small panel over the game with the report to copy. buttons: [[label, () => {}], ...]
export function showReport(title, words, text, buttons = []) {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,90vw);max-height:84vh;overflow:auto;background:#10161ef2;color:#fff;border-radius:12px;padding:20px 24px;font:14px/1.55 system-ui,sans-serif;z-index:20;box-sizing:border-box';
  const h = document.createElement('div'); h.style.cssText = 'font-weight:700;font-size:18px;margin-bottom:6px'; h.textContent = title;
  const w = document.createElement('div'); w.textContent = words; const pre = document.createElement('pre'); pre.style.cssText = 'white-space:pre-wrap;font:12.5px/1.5 ui-monospace,monospace;margin:12px 0;max-height:40vh;overflow:auto'; pre.textContent = text;
  const button = (label, f) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:600 14px system-ui;padding:8px 16px;margin:0 10px 6px 0;border:0;border-radius:8px;cursor:pointer'; b.onclick = (e) => { e.stopPropagation(); f(b); b.blur(); }; return b; };
  for (const t of ['pointerdown', 'click', 'mousemove']) p.addEventListener(t, (e) => e.stopPropagation());
  p.append(h, w, pre, button('Copy the report', (b) => navigator.clipboard?.writeText(text).then(() => { b.textContent = 'Copied'; })), ...buttons.map(([l, f]) => button(l, () => { f(); p.remove(); })), button('Close', () => p.remove())); document.body.appendChild(p); return p;
}
