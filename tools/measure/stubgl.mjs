// A WebGL 2 context that draws nothing but keeps the books: draw calls, triangles, passes, programs, memory, uploads.
import fs from 'node:fs';
const C = JSON.parse(fs.readFileSync(new URL('./gl_const.json', import.meta.url)));
const N = Object.fromEntries(Object.entries(C).map(([k, v]) => [v, k]));
const BPP = (ifmt) => { const n = N[ifmt] || ''; return { RGBA8: 4, SRGB8_ALPHA8: 4, RGBA16F: 8, RGBA32F: 16, RG16F: 4, RG8: 2, R8: 1, R16F: 2, R32F: 4, RGB8: 3, SRGB8: 3, RGB16F: 6, R11F_G11F_B10F: 4, RGB10_A2: 4, RG32F: 8, RGBA32UI: 16, R32UI: 4,
  DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4, DEPTH32F_STENCIL8: 8, RGBA: 4, RGB: 3 }[n] ?? 4; };
const CBLOCK = { 0x83F1: 8, 0x83F0: 8, 0x83F3: 16, 0x83F2: 16, 0x8DBB: 8, 0x8DBD: 16, 0x8C4C: 8, 0x8C4D: 8, 0x8C4F: 16, 0x8E8C: 16, 0x8E8D: 16 };
function preprocess(src) {
  src = src.replace(/\\\n/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const def = new Map(), st = [], out = [];
  const on = () => st.every((s) => s.on);
  const ev = (e) => { e = e.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => (def.has(a || b) ? '1' : '0'));
    for (let k = 0; k < 6; k++) e = e.replace(/\b[A-Za-z_]\w*\b/g, (w) => (def.has(w) ? (def.get(w) || '0') : /^\d/.test(w) ? w : '0'));
    try { return !!Function('return (' + e.replace(/(\d)\.(?!\d)/g, '$1.0') + ')')(); } catch { return true; } };
  for (const line of src.split('\n')) {
    const m = line.match(/^\s*#\s*(\w+)\s*(.*)$/);
    if (!m) { if (on()) out.push(line); continue; }
    const [, d, r] = m;
    if (d === 'define') { if (on()) { const q = r.match(/^(\w+)(\([^)]*\))?\s*(.*)$/); if (q && !q[2]) def.set(q[1], q[3].trim()); else if (q) def.set(q[1], '1'); } }
    else if (d === 'undef') { if (on()) def.delete(r.trim()); }
    else if (d === 'ifdef') { const v = def.has(r.trim()); st.push({ on: v, was: v }); }
    else if (d === 'ifndef') { const v = !def.has(r.trim()); st.push({ on: v, was: v }); }
    else if (d === 'if') { const v = ev(r); st.push({ on: v, was: v }); }
    else if (d === 'elif') { const s = st.at(-1); s.on = !s.was && ev(r); s.was ||= s.on; }
    else if (d === 'else') { const s = st.at(-1); s.on = !s.was; s.was = true; }
    else if (d === 'endif') st.pop();
  }
  return { text: out.join('\n'), def };
}
const UT = { float: 0x1406, int: 0x1404, uint: 0x1405, bool: 0x8B56, vec2: 0x8B50, vec3: 0x8B51, vec4: 0x8B52, ivec2: 0x8B53, ivec3: 0x8B54, ivec4: 0x8B55, mat2: 0x8B5A, mat3: 0x8B5B, mat4: 0x8B5C, sampler2D: 0x8B5E, sampler3D: 0x8B5F, samplerCube: 0x8B60, sampler2DShadow: 0x8B62, sampler2DArray: 0x8DC1, sampler2DArrayShadow: 0x8DC4, samplerCubeShadow: 0x8DC5 };
function reflect(src) {
  const { text, def } = preprocess(src); const num = (s) => { s = s.trim(); for (let k = 0; k < 4 && def.has(s); k++) s = def.get(s); const v = Number(s); if (!isNaN(v)) return v; try { return Function('return ' + s.replace(/\b[A-Za-z_]\w*\b/g, (w) => def.get(w) ?? '0'))(); } catch { return 1; } };
  const structs = {}; for (const m of text.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) structs[m[1]] = m[2];
  const uni = [];
  const add = (type, name, size) => { if (structs[type]) { for (let i = 0; i < (size || 1); i++) for (const f of structs[type].split(';')) { const q = f.trim().replace(/\b(highp|mediump|lowp)\b/g, '').trim().match(/^(\w+)\s+(\w+)\s*(?:\[(.+)\])?$/); if (q) add(q[1], `${name}${size ? `[${i}]` : ''}.${q[2]}`, q[3] ? num(q[3]) : 0); } }
    else if (UT[type]) uni.push({ name: size ? name + '[0]' : name, size: size || 1, type: UT[type], s: /^sampler/.test(type) }); };
  for (const m of text.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;{]+);/g)) for (const part of m[2].split(/,(?![^\[]*\])/)) { const q = part.trim().match(/^(\w+)\s*(?:\[([^\]]+)\])?/); if (!q) continue;
    if ((text.match(new RegExp('\\b' + q[1] + '\\b', 'g')) || []).length < 2) continue; add(m[1], q[1], q[2] ? num(q[2]) : 0); }
  const att = []; for (const m of text.matchAll(/\bin\s+(?:(?:highp|mediump|lowp)\s+)?(vec[234]|float|mat4|uvec\d|ivec\d|uint|int|mat3)\s+(\w+)\s*(?:\[[^\]]*\])?\s*;/g)) if ((text.match(new RegExp('\\b' + m[2] + '\\b', 'g')) || []).length > 1) att.push({ name: m[2], type: UT[m[1]] || 0x1406, size: 1 });
  return { uni, att, text, def };
}
export function makeGL(canvas, opts = {}) {
  const S = { frame: null, tex: new Set(), buf: new Set(), rb: new Set(), progs: [], calls: 0, uploads: 0, uploadBytes: 0 };
  const bt = {}, bb = {}; let unit = 0, fb = null, readFb = null, rb = null, prog = null, vp = [0, 0, canvas.width, canvas.height], vao = null, id = 1;
  const caps = new Set(), st = { depthMask: true, colorMask: [true, true, true, true], depthFunc: 515 };
  const T = (t) => { const k = t >= 0x8515 && t <= 0x851A ? 0x8513 : t; return bt[unit + ':' + k]; };
  const lay = (t, w, h, d, levels, bytes, fmt, faces = 1) => { t.w = w; t.h = h; t.d = d; t.fmt = fmt; t.levels = levels; t.bytes = bytes * faces; };
  const chain = (w, h, d, l, f, is3d) => { let b = 0; for (let k = 0; k < l; k++) b += CBLOCK[f] ? Math.ceil(Math.max(1, w >> k) / 4) * Math.ceil(Math.max(1, h >> k) / 4) * CBLOCK[f] * d : Math.max(1, w >> k) * Math.max(1, h >> k) * (is3d ? Math.max(1, d >> k) : d) * BPP(f); return b; };
  const up = (n) => { S.uploads++; S.uploadBytes += n; if (S.frame) { S.frame.uploads++; S.frame.uploadBytes += n; } };
  const draw = (mode, count, inst, start = 0, type = 0) => { S.calls++; if (!S.frame) return; const tri = mode === 4 ? count / 3 : mode === 5 || mode === 6 ? count - 2 : 0;
    S.frame.draws.push({ fb, vp: vp.slice(), prog, tri, verts: count, inst, start, type, name: S.cur?.name || '', mat: S.cur?.mat || '', cur: S.cur, pass: S.pass, depthTest: caps.has(C.DEPTH_TEST), blend: caps.has(C.BLEND), a2c: caps.has(C.SAMPLE_ALPHA_TO_COVERAGE), cull: caps.has(C.CULL_FACE), depthMask: st.depthMask, color: st.colorMask[0], depthFunc: st.depthFunc }); };
  const EXT = new Set(['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_rgtc', 'EXT_texture_compression_bptc', 'EXT_texture_filter_anisotropic', 'WEBGL_multi_draw', 'KHR_parallel_shader_compile', 'EXT_disjoint_timer_query_webgl2']);
  const E = { WEBGL_compressed_texture_s3tc: { COMPRESSED_RGB_S3TC_DXT1_EXT: 0x83F0, COMPRESSED_RGBA_S3TC_DXT1_EXT: 0x83F1, COMPRESSED_RGBA_S3TC_DXT3_EXT: 0x83F2, COMPRESSED_RGBA_S3TC_DXT5_EXT: 0x83F3 },
    WEBGL_compressed_texture_s3tc_srgb: { COMPRESSED_SRGB_S3TC_DXT1_EXT: 0x8C4C, COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT: 0x8C4D, COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT: 0x8C4E, COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT: 0x8C4F },
    EXT_texture_compression_rgtc: { COMPRESSED_RED_RGTC1_EXT: 0x8DBB, COMPRESSED_SIGNED_RED_RGTC1_EXT: 0x8DBC, COMPRESSED_RED_GREEN_RGTC2_EXT: 0x8DBD, COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT: 0x8DBE },
    EXT_texture_compression_bptc: { COMPRESSED_RGBA_BPTC_UNORM_EXT: 0x8E8C, COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT: 0x8E8D },
    EXT_texture_filter_anisotropic: { TEXTURE_MAX_ANISOTROPY_EXT: 0x84FE, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84FF }, EXT_disjoint_timer_query_webgl2: { TIME_ELAPSED_EXT: 0x88BF, GPU_DISJOINT_EXT: 0x8FBB }, WEBGL_debug_renderer_info: { UNMASKED_RENDERER_WEBGL: 0x9246 }, KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR: 0x91B1 } };
  const P = { [C.MAX_TEXTURE_IMAGE_UNITS]: 16, [C.MAX_VERTEX_TEXTURE_IMAGE_UNITS]: 16, [C.MAX_COMBINED_TEXTURE_IMAGE_UNITS]: 32, [C.MAX_TEXTURE_SIZE]: 16384, [C.MAX_CUBE_MAP_TEXTURE_SIZE]: 16384, [C.MAX_ARRAY_TEXTURE_LAYERS]: 2048, [C.MAX_VERTEX_ATTRIBS]: 16, [C.MAX_VERTEX_UNIFORM_VECTORS]: 4096, [C.MAX_FRAGMENT_UNIFORM_VECTORS]: 1024, [C.MAX_VARYING_VECTORS]: 30, [C.MAX_SAMPLES]: 8, [C.MAX_UNIFORM_BUFFER_BINDINGS]: 24, 0x84FF: 16, [C.VERSION]: 'WebGL 2.0', [C.SHADING_LANGUAGE_VERSION]: 'WebGL GLSL ES 3.00', [C.VENDOR]: 'stub', [C.RENDERER]: 'stub', [C.MAX_3D_TEXTURE_SIZE]: 2048 };
  const gl = { ...C, canvas, drawingBufferColorSpace: 'srgb', S, stat: S,
    get drawingBufferWidth() { return canvas.width; }, get drawingBufferHeight() { return canvas.height; },
    getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: true }), isContextLost: () => false, getError: () => 0,
    getExtension: (n) => (EXT.has(n) && !globalThis.__without?.includes(n) ? E[n] || {} : null), getSupportedExtensions: () => [...EXT],
    getParameter: (k) => ((k === 0x9246 || k === 0x1F01) && globalThis.__chip != null ? globalThis.__chip : k === C.SCISSOR_BOX || k === C.VIEWPORT ? new Int32Array([0, 0, canvas.width, canvas.height]) : P[k] ?? 0), getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    checkFramebufferStatus: () => C.FRAMEBUFFER_COMPLETE, getInternalformatParameter: () => new Int32Array([8, 4, 2]),
    createTexture: () => { const t = { id: id++, bytes: 0 }; S.tex.add(t); return t; }, deleteTexture: (t) => S.tex.delete(t), activeTexture: (u) => { unit = u; }, bindTexture: (t, x) => { bt[unit + ':' + t] = x; },
    texStorage2D: (t, l, f, w, h) => { const x = T(t); lay(x, w, h, 1, l, chain(w, h, 1, l, f), f, t === 0x8513 ? 6 : 1); }, texStorage3D: (t, l, f, w, h, d) => { const x = T(t); lay(x, w, h, d, l, chain(w, h, d, l, f, t === 0x806F), f); },
    texImage2D: (...a) => { const t = T(a[0]); if (a.length === 6) { const s = a[5]; lay(t, s.width, s.height, 1, 1, s.width * s.height * BPP(a[2]) * 1.333, a[2]); up(s.width * s.height * 4); } else if (a[1] === 0) { lay(t, a[3], a[4], 1, 1, a[3] * a[4] * BPP(a[2]), a[2], a[0] >= 0x8515 && a[0] <= 0x851A ? 6 : 1); if (a[8]) up(a[8].byteLength || 0); } },
    texSubImage2D: (...a) => { const s = a.length === 7 ? a[6] : a[8]; up(s?.byteLength ?? (s ? s.width * s.height * 4 : 0)); }, texSubImage3D: (...a) => up(a[10]?.byteLength ?? 0), texImage3D: (...a) => { const t = T(a[0]); lay(t, a[3], a[4], a[5], 1, a[3] * a[4] * a[5] * BPP(a[2]), a[2]); up(a[9]?.byteLength || 0); },
    compressedTexSubImage2D: (...a) => up(a[7]?.byteLength || 0), compressedTexSubImage3D: (...a) => up(a[9]?.byteLength || 0), compressedTexImage2D: (...a) => { const t = T(a[0]); if (a[1] === 0) { lay(t, a[3], a[4], 1, 1, 0, a[2]); } t.bytes += a[6].byteLength; up(a[6].byteLength); }, compressedTexImage3D: (...a) => { const t = T(a[0]); t.bytes += a[7].byteLength; up(a[7].byteLength); },
    generateMipmap: (t) => { const x = T(t); if (x && x.levels === 1 && !x.mip) { x.bytes *= 1.333; x.mip = true; } }, 
    createBuffer: () => { const b = { id: id++, bytes: 0 }; S.buf.add(b); return b; }, deleteBuffer: (b) => S.buf.delete(b), bindBuffer: (t, b) => { bb[t] = b; }, bufferData: (t, d) => { const n = typeof d === 'number' ? d : d.byteLength; bb[t].bytes = n; up(n); },
    bufferSubData: (t, o, d, so, len) => up(len ? len * d.BYTES_PER_ELEMENT : d.byteLength),
    createRenderbuffer: () => { const r = { id: id++, bytes: 0 }; S.rb.add(r); return r; }, deleteRenderbuffer: (r) => S.rb.delete(r), bindRenderbuffer: (t, r) => { rb = r; }, renderbufferStorage: (t, f, w, h) => { Object.assign(rb, { bytes: w * h * BPP(f), w, h, s: 1, fmt: f }); }, renderbufferStorageMultisample: (t, s, f, w, h) => { Object.assign(rb, { bytes: w * h * BPP(f) * s, w, h, s, fmt: f }); },
    createFramebuffer: () => ({ id: id++ }), bindFramebuffer: (t, f) => { if (t !== C.READ_FRAMEBUFFER) fb = f; if (t !== C.DRAW_FRAMEBUFFER) readFb = f; }, deleteFramebuffer() {}, blitFramebuffer: (...a) => { if (S.frame) S.frame.blits.push([a[2], a[3], N[a[8]] || a[8]]); },
    framebufferTexture2D: (t, a, tt, x) => { if (fb && x) fb.tex = x; }, framebufferTextureLayer: (t, a, x) => { if (fb && x) fb.tex = x; }, framebufferRenderbuffer: (t, a, tt, r) => { if (fb && r) (fb.rbs ||= new Set()).add(r); },
    clear: () => { if (S.frame) S.frame.clears++; }, viewport: (...a) => { vp = a; }, enable: (c) => caps.add(c), disable: (c) => caps.delete(c), depthMask: (v) => { st.depthMask = v; }, colorMask: (...a) => { st.colorMask = a; }, depthFunc: (v) => { st.depthFunc = v; },
    createShader: (t) => ({ t }), shaderSource: (s, x) => { s.src = x; }, getShaderParameter: () => true, getShaderInfoLog: () => '', getShaderSource: (s) => s.src, createProgram: () => ({ id: id++, sh: [] }), attachShader: (p, s) => p.sh.push(s), linkProgram: (p) => { const v = reflect(p.sh.find((s) => s.t === C.VERTEX_SHADER).src), f = reflect(p.sh.find((s) => s.t === C.FRAGMENT_SHADER).src); const m = new Map(); for (const u of [...v.uni, ...f.uni]) m.set(u.name, u); p.uni = [...m.values()]; p.att = v.att; p.frag = f.text; p.vert = v.text; p.samplers = f.uni.filter((u) => u.s).reduce((n, u) => n + u.size, 0); p.pictures = p.uni.filter((u) => u.s).reduce((n, u) => n + u.size, 0); S.progs.push(p); },
    getProgramParameter: (p, k) => (k === C.ACTIVE_UNIFORMS ? p.uni.length : k === C.ACTIVE_ATTRIBUTES ? p.att.length : k === C.ACTIVE_UNIFORM_BLOCKS ? 0 : true), getProgramInfoLog: () => '', getActiveUniform: (p, i) => p.uni[i], getActiveAttrib: (p, i) => p.att[i], getUniformLocation: (p, n) => ({ n }), getAttribLocation: (p, n) => p.att.findIndex((a) => a.name === n), useProgram: (p) => { prog = p; if (S.frame) S.frame.switches++; },
    createVertexArray: () => ({ id: id++ }), bindVertexArray: (v) => { vao = v; }, deleteVertexArray() {}, createQuery: () => ({}), beginQuery: () => { if (S.q) throw new Error('timer inside a timer'); S.q = true; }, endQuery: () => { if (!S.q) throw new Error('no timer open'); S.q = false; }, getQueryParameter: (q, k) => (k === C.QUERY_RESULT_AVAILABLE ? true : 1e6), createSampler: () => ({}), fenceSync: () => ({}), clientWaitSync: () => 0x911A, getSyncParameter: () => 0x9119,
    drawArrays: (m, f, c) => draw(m, c, 1, f), drawElements: (m, c, t, o) => draw(m, c, 1, o, t), drawArraysInstanced: (m, f, c, i) => draw(m, c, i, f), drawElementsInstanced: (m, c, t, o, i) => draw(m, c, i, o, t), readPixels: (...a) => { if (S.frame) S.frame.reads++; const d = a[6]; if (d && d.fill && opts.readFill != null) d.fill(opts.readFill); } };
  const noop = () => {};
  return new Proxy(gl, { get: (o, k) => { if (k in o) return o[k]; if (typeof k === 'string' && /^(uniform|vertexAttrib|delete|detach|tex|pixel|blend|scissor|clear|compile|cullFace|stencil|front|cull|polygon|line|draw|invalidate|sampleCov|enable|disable|flush|finish|bind|copy|validate|begin|end|read|hint|sampler)/.test(k)) return (o[k] = noop); return undefined; } });
}
