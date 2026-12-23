// What kind of computer this is, looked at before anything heavy is loaded, and which picture quality it gets (Dec 23: other laptops opened the
// game over the local network, every laptop got High, and one of them went down).
//
// A browser tells little, and at http://<number>:8000 less still: that is not a "secure" page, so navigator.deviceMemory isn't there, nor the browser's
// store for finished pictures (texarray.js). So every fact here may be missing, and a missing one never counts in the computer's favour:
//   the graphics chip by its name          the best sign there is; a few browsers round it off ("Intel(R) HD Graphics")
//   memory                                 deviceMemory (2 to 32, rounded, only on https and localhost); else from the size the browser allows a page's
//                                          script: Chrome and Edge give a quarter of the computer's memory, 4 GB at most, so 4 GB there means about 16 GB or more
//   processor threads, the screen's size, whether pictures can stay squeezed on the graphics card
//   a drive already made here              how fast this very computer ran a level counts more than any name (guard.js keeps it)
//   a short test                           only for a chip nobody here knows: a small picture with a known amount of sums, timed (testDraw)
// Which chip belongs where is Peregrine's own choice, from the makers' figures and what the levels cost (docs/LOW_END.md); no list of real drives stands behind it yet.
export const RANK = ['lite', 'low', 'medium', 'high', 'ultra'];
export const lower = (a, b) => (RANK.indexOf(a) <= RANK.indexOf(b) ? a : b);
export const step = (name, by) => RANK[Math.max(0, Math.min(RANK.length - 1, RANK.indexOf(name) + by))];

// the name without the browser's wrapping: "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "Intel(R) UHD Graphics 620"
export const cleanName = (s) => String(s || '').replace(/^ANGLE \([^,]+, /, '').replace(/^ANGLE Metal Renderer: /, '').replace(/ \(0x[0-9A-F]+\)/i, '').replace(/ Direct3D.*| \(?D3D.*/, '').replace(/, (OpenGL|Vulkan|Unspecified).*$/, '').replace(/, or similar$/, '').trim();

// name -> { kind, shared, level }. shared: the chip lives in the processor and uses the computer's own memory. level null: not known by its name
export function chipOf(name) {
  const n = cleanName(name), is = (re) => re.test(n), out = (kind, shared, level) => ({ name: n, kind, shared, level });
  if (!n) return out('hidden', true, null);
  if (is(/SwiftShader|llvmpipe|softpipe|Basic Render|Software|Mesa OffScreen/i)) return out('none', true, 'lite');                 // the processor draws: no graphics chip at work at all
  if (is(/Mali|Adreno|PowerVR|VideoCore|Tegra|Xclipse|Apple GPU|Immortalis/i)) return out('phone', true, 'lite');                    // (Safari calls every Apple chip "Apple GPU")
  if (is(/NVIDIA|GeForce|Quadro|\b(RTX|GTX)\b/i)) {
    const m = /\b(?:GTX|GT|GTS|MX|RTX|T)?\s?(\d{3,4})(M|MX)?\b/i.exec(n.replace(/NVIDIA|GeForce|Quadro|\(TM\)/gi, '')), k = m ? +m[1] : 0;
    if (is(/\bRTX\b/i)) return out('own', false, 'high');
    if (is(/\bMX\s?\d{3}/i)) return out('own', false, 'low');                                                                        // MX110 to MX570: 2 GB, narrow memory
    if (is(/\bGTX?\b|\bGTS\b|GeForce \d/i)) {
      if (k >= 1660 || (k >= 1060 && k < 1100)) return out('own', false, 'high'); if (k >= 1050) return out('own', false, 'medium');       // (1050, 1630, 1650)
      if (k >= 970 && k < 1000) return out('own', false, 'medium');
      return out('own', false, k >= 750 && k < 1000 && k % 100 >= 50 ? 'low' : 'lite');                                                 // 750 to 965M low; GT 710, 820M, 940MX, GTX 650 and older lite
    }
    return out('own', false, null);                                                                                                  // a workstation card: the test decides
  }
  if (is(/\bIntel\b|\bIris\b|\bUHD\b|HD Graphics/i)) {
    if (is(/Arc.*\b(A5\d\d|A7\d\d|B5\d\d|B7\d\d|A750|A770)\b/i)) return out('own', false, 'high');
    if (is(/Arc.*\bA3\d\dM?\b/i)) return out('own', false, 'medium');
    if (is(/\bArc\b/i)) return out('built in', true, 'low');                                                                         // Core Ultra: "Arc Graphics", 140V, 140T
    if (is(/Iris(\(R\))?\s*Xe|Xe Graphics/i)) return out('built in', true, 'low');
    return out('built in', true, 'lite');                                                                                            // HD, UHD, Iris Plus and older
  }
  if (is(/AMD|ATI|Radeon|FirePro/i)) {
    if (is(/\bRX\s?(Vega\s?(56|64)\b|[5-9]\d{3})/i)) return out('own', false, is(/RX\s?(5300|5500|6300|6400|6500)/i) ? 'medium' : 'high');
    if (is(/\bRX\s?(4[78]0|5[789]0)\b/i)) return out('own', false, 'medium'); if (is(/\bRX\s?(4[56]0|5[4-6]0)X?\b/i)) return out('own', false, 'low');
    if (is(/\b(66|68|76|78|86|88|89)0M\b/i)) return out('built in', true, 'low');                                                    // RDNA 2 and 3 in the processor
    if (is(/Vega\s?(8|9|10|11)\b/i)) return out('built in', true, 'low');
    if (is(/Radeon(\(TM\))? Graphics$/i)) return out('built in', true, 'low');                                                       // Ryzen 4000 to 7000: Vega 6 to 8; the smallest are caught by memory and threads
    if (is(/\b\d{3}M\b|Vega\s?\d\b|\bR[2-7]\b|\bHD \d{4}/i)) return out('built in', true, 'lite');
    return out('own', false, null);
  }
  const apple = /Apple (M\d+)\s*(Pro|Max|Ultra)?/i.exec(n); if (apple) return out('built in', true, apple[2] ? 'high' : 'medium');
  return out('unknown', true, null);
}

// about how much memory the computer has, in GB, or null; and how we know
export function memoryOf({ deviceMemory, heapLimit }) {
  if (deviceMemory === 8 && heapLimit > 3.2e9) return { gb: 16, from: 'script' };      // (browsers before 2026 say 8 for 8 and everything above; the page's own limit tells them apart)
  if (deviceMemory > 0) return { gb: deviceMemory, from: 'browser' };
  if (heapLimit > 0) return { gb: heapLimit > 3.2e9 ? 16 : heapLimit > 1.6e9 ? 8 : 4, from: 'script' };
  return { gb: null, from: null };
}

// what a computer gets before it ever drove. f: { chip (its name), deviceMemory, heapLimit, threads, width, height, squeezed, power (testDraw) }
// Returns { level, most (what its memory, threads and picture formats allow at the most, whatever the chip), chip, memory, why: [short reasons in plain words] }
export function judge(f) {
  const chip = chipOf(f.chip), memory = memoryOf(f), why = [], gb = memory.gb; let level = chip.level;
  if (chip.kind === 'none') why.push('the browser draws without the graphics chip');
  else if (level) why.push(chip.name);
  if (!level) {                                          // a name nobody here knows, or none: by the test, and never above Medium
    const p = f.power; level = !(p > 0) ? 'lite' : p < POWER.low ? 'lite' : p < POWER.medium ? 'low' : 'medium';
    why.push(chip.name ? `${chip.name}, not known here` : 'the browser hides the graphics chip'); why.push(p > 0 ? 'a short test' : 'no test possible, so the safe side');
  }
  let most = 'ultra'; const cap = (to, reason) => { most = lower(most, to); if (lower(to, level) !== level) { level = to; why.push(reason); } };
  if (!f.squeezed) cap('lite', 'no squeezed pictures on this graphics chip');
  if (gb != null && gb <= 4) cap('lite', `about ${gb} GB of memory`);
  else if (gb != null && gb <= 8) cap(chip.shared ? 'lite' : 'medium', `about ${gb} GB of memory`);                                  // (shared: pictures and shapes take their room out of the same 8 GB as Windows and the browser)
  else if (gb == null && chip.shared) cap('low', 'memory not told');
  else if (gb == null) cap('medium', 'memory not told');
  if (f.threads > 0 && f.threads <= 2) cap('lite', `${f.threads} processor threads`);
  else if (f.threads > 0 && f.threads <= 4) cap(chip.shared ? 'lite' : 'medium', `${f.threads} processor threads`);
  else if (!(f.threads > 0)) cap(chip.shared ? 'low' : 'medium', 'processor not told');
  return { level, most, chip, memory, why };
}

// ---------------------------------------------------------------- the short test
// A 256 x 256 picture, every point 96 rounds of plain sums, drawn again and again until it takes long enough to time (at most about 60 ms in all).
// The result is millions of points a millisecond x rounds: figures of the size a weak built-in chip and a laptop's own card should give are POWER,
// reckoned from the makers' sums a second (a UHD 620 makes about 400 billion, an Iris Xe 1,700, a GTX 1050 1,900), a third of which a page really gets.
export const POWER = { low: 0.35, medium: 1.6 };
export function testDraw(gl, now = () => performance.now()) {
  const made = [];
  try {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); made.push(() => gl.deleteShader(o)); return o; }, p = gl.createProgram(); made.push(() => gl.deleteProgram(p));
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; gl_Position = vec4(q, 0.0, 1.0); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 o; void main() { vec4 a = gl_FragCoord.xyxy * 0.0039, b = a.wzyx + 0.3; for (int i = 0; i < 96; i++) { a = a * b + 0.11; b = fract(b * 1.7 + a.yzwx); a = fract(a); } o = a + b; }'));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const S = 256, tex = gl.createTexture(), fb = gl.createFramebuffer(), va = gl.createVertexArray(), px = new Uint8Array(4); made.push(() => { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); gl.deleteVertexArray(va); });
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindVertexArray(va); gl.useProgram(p); gl.viewport(0, 0, S, S);
    const run = (n) => { const t = now(); for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return now() - t; };
    run(1); let best = 0, spent = 0;                                   // (the first draw also finishes the shader)
    for (let n = 1; n <= 4096 && spent < 60; n *= 2) { const ms = run(n); spent += ms; if (ms >= 4) best = Math.max(best, n * S * S / 1e6 / ms * 96 / 1e1); if (ms >= 14) break; }
    return best || null;
  } catch { return null; } finally {
    try { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null); gl.useProgram(null); for (const f of made) f(); } catch { /* the graphics card is gone */ }
  }
}

// what this browser tells. gl: the game's own (level.js makes it), G: the page (tests hand in their own)
export function look(gl, G = globalThis) {
  const nav = G.navigator || {}, perf = G.performance || {}; let chip = '';
  try { const d = gl.getExtension('WEBGL_debug_renderer_info'); chip = gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''; if (/^(WebKit WebGL|Mozilla|WebGL)$/.test(chip)) chip = ''; } catch { /* not told */ }
  let squeezed = false; try { squeezed = !!(gl.getExtension('WEBGL_compressed_texture_s3tc') && gl.getExtension('EXT_texture_compression_rgtc')); } catch { /* no */ }
  const num = (x) => (Number.isFinite(x) && x > 0 ? x : undefined);
  return { chip, deviceMemory: num(nav.deviceMemory), heapLimit: num(perf.memory && perf.memory.jsHeapSizeLimit), threads: num(nav.hardwareConcurrency), width: num(G.innerWidth), height: num(G.innerHeight), ratio: num(G.devicePixelRatio) || 1, squeezed, secure: G.isSecureContext !== false };
}
