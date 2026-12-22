// Counts, for the main picture, how many times each pixel is shaded and by what: every opaque draw of the frame, in the
// game's own order, against a depth buffer kept here. A pixel a cut-out leaf throws away still ran its shader, so it
// counts as shaded. Also counts whole 2x2 blocks, the unit a graphics card really shades, so tiny triangles show their cost.
// Left out: MSAA's extra edge samples, wind sway, see-through draws' blending, the fade of far cards.
export function raster({ g, THREE, W, H, draws, cat, pixels }) {
  const depth = new Float32Array(W * H).fill(Infinity), shaded = new Uint16Array(W * H), owner = new Uint8Array(W * H), quad = new Uint32Array((W + 1 >> 1) * (H + 1 >> 1)), quadK = new Uint32Array(quad.length);
  const names = [], idOf = (n) => { let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
  const stat = {}; let stamp = 0;
  const cam = g.camera; cam.updateMatrixWorld(); const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cp = cam.position;
  const alphaOf = (tex) => { if (!tex) return null; const im = tex.image; if (!im || !im.src_) return null; const p = pixels(im); return { ...p, flip: tex.flipY }; };
  const M = new THREE.Matrix4(), I = new THREE.Matrix4();
  const flat = (a) => { if (a._f) return a._f; const n = a.count, k = a.itemSize, o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = a.getComponent(i, c); return (a._f = o); };
  // one triangle in screen pixels (x, y, 1/w), with u/w, v/w for cut-outs
  let cur, alpha, cut, cid, writes, cullSide = 0, kept = 0;
  function tri(x0, y0, w0, u0, v0, x1, y1, w1, u1, v1, x2, y2, w2, u2, v2) {
    let ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!ar || !isFinite(ar)) return;
    const X0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), X1 = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), Y0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), Y1 = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    cur.tris++; if (X0 > X1 || Y0 > Y1) return; cur.onScreen++; stamp++; const inv = 1 / ar; let hits = 0;
    for (let y = Y0; y <= Y1; y++) { const py = y + 0.5; for (let x = X0; x <= X1; x++) { const px = x + 0.5;
      const a = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv; if (a < 0) continue; const b = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv; if (b < 0) continue; const c = 1 - a - b; if (c < 0) continue;
      const iw = a * w0 + b * w1 + c * w2, k = y * W + x, z = 1 / iw; if (z >= depth[k]) continue;                    // hidden: the card skips it before shading
      hits++; shaded[k]++; cur.shaded++; const qk = (y >> 1) * (W + 1 >> 1) + (x >> 1); if (quad[qk] !== stamp) { quad[qk] = stamp; cur.quads++; }
      if (cut) { const uu = (a * u0 + b * u1 + c * u2) * z, vv = (a * v0 + b * v1 + c * v2) * z; const s = Math.min(alpha.w - 1, Math.floor((uu - Math.floor(uu)) * alpha.w)), t0 = vv - Math.floor(vv), t = Math.min(alpha.h - 1, Math.floor((alpha.flip ? 1 - t0 : t0) * alpha.h)); if (alpha.d[(t * alpha.w + s) * 4 + 3] < cut) { cur.thrown++; continue; } }
      if (quadK[qk] !== stamp) { quadK[qk] = stamp; cur.full++; }
      if (writes) { depth[k] = z; owner[k] = cid + 1; } } }
    if (hits) cur.lit++;
  }
  const near = 0.1, S = new Float32Array(3e6), UV = [0, 0, 0, 0, 0, 0];
  for (const d of draws) {
    const o = d.cur.obj, geo = d.cur.geo, m = d.cur.m, n = d.name; if (o.name === 'himalaya' || !geo.attributes.position || !d.tri) continue; if (m.transparent) { continue; }
    cid = idOf(cat(n)); cur = stat[names[cid]] ||= { tris: 0, onScreen: 0, lit: 0, shaded: 0, quads: 0, full: 0, thrown: 0 }; writes = m.depthWrite; cullSide = m.side === THREE.DoubleSide ? 0 : (m.side === THREE.BackSide ? -1 : 1) * (o.matrixWorld.determinant() < 0 ? -1 : 1); cur.side ??= m.side;
    const map = m.map || null; alpha = m.alphaTest > 0 ? alphaOf(map) : null; cut = alpha ? m.alphaTest * 255 : 0;
    const P = flat(geo.attributes.position), uvA = geo.attributes.uv ? flat(geo.attributes.uv) : null, nv = geo.attributes.position.count, ix = geo.index ? geo.index.array : null, bytes = ix ? ix.BYTES_PER_ELEMENT : 1, st = ix ? d.start / bytes : d.start, cnt = d.verts;
    const card = /^tree-.*(far|card)$/.test(n) && !/rock/.test(n), grass = /^tree-grass/.test(n) ? grassState(geo, m) : null;
    const im = o.isInstancedMesh ? o.instanceMatrix.array : null;
    for (let q = 0; q < d.inst; q++) {
      let U = uvA;
      if (grass) { if (!grass.at(q)) { cur.tris += d.tri; continue; } }
      if (im) { I.fromArray(im, q * 16); M.multiplyMatrices(o.matrixWorld, I); } else M.copy(o.matrixWorld);
      const e = M.elements, v = VP.elements; let tx, tz, sc, sy, idx;
      if (card) { const dx = cp.x - e[12], dz = cp.z - e[14], l = Math.hypot(dx, dz) || 1; tx = dx / l; tz = dz / l; sc = Math.hypot(e[0], e[1], e[2]); sy = Math.hypot(e[4], e[5], e[6]); const yaw = Math.atan2(-e[2], e[0]), a = Math.atan2(tx, tz) - yaw; idx = ((Math.floor(a / (Math.PI * 2 / 8) + 0.5) % 8) + 8) % 8; }
      for (let i = 0; i < nv; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let wx, wy, wz;
        if (card) { wx = e[12] + tz * x * sc; wz = e[14] - tx * x * sc; wy = e[13] + y * sy; } else if (grass) { wx = grass.x + (x * grass.c - z * grass.s) * grass.size; wz = grass.z + (x * grass.s + z * grass.c) * grass.size; wy = grass.y - 0.03 + y * grass.size * grass.low; } else { wx = e[0] * x + e[4] * y + e[8] * z + e[12]; wy = e[1] * x + e[5] * y + e[9] * z + e[13]; wz = e[2] * x + e[6] * y + e[10] * z + e[14]; }
        const w = v[3] * wx + v[7] * wy + v[11] * wz + v[15]; S[i * 3 + 2] = w; S[i * 3] = v[0] * wx + v[4] * wy + v[8] * wz + v[12]; S[i * 3 + 1] = v[1] * wx + v[5] * wy + v[9] * wz + v[13];
      }
      for (let t = 0; t < cnt; t += 3) {
        const a = ix ? ix[st + t] : st + t, b = ix ? ix[st + t + 1] : a + 1, c = ix ? ix[st + t + 2] : a + 2; const wa = S[a * 3 + 2], wb = S[b * 3 + 2], wc = S[c * 3 + 2];
        const f = (k, j) => { let u = U ? U[k * 2] : 0, vv = U ? U[k * 2 + 1] : 0; if (card) u = (idx + u) / 8; if (grass) { u = (grass.tile % 2 + u) * 0.5; vv = (Math.floor(grass.tile / 2) + vv) * 0.5; } UV[j] = u; UV[j + 1] = vv; };
        if (cut) { f(a, 0); f(b, 2); f(c, 4); }
        if (wa > near && wb > near && wc > near) emit(S[a * 3], S[a * 3 + 1], wa, S[b * 3], S[b * 3 + 1], wb, S[c * 3], S[c * 3 + 1], wc, UV);
        else if (wa > near || wb > near || wc > near) clip([[S[a * 3], S[a * 3 + 1], wa, UV[0], UV[1]], [S[b * 3], S[b * 3 + 1], wb, UV[2], UV[3]], [S[c * 3], S[c * 3 + 1], wc, UV[4], UV[5]]]);
        else cur.tris++;
      }
    }
  }
  function emit(xa, ya, wa, xb, yb, wb, xc, yc, wc, u) {
    if ((xa < -wa && xb < -wb && xc < -wc) || (xa > wa && xb > wb && xc > wc) || (ya < -wa && yb < -wb && yc < -wc) || (ya > wa && yb > wb && yc > wc)) { cur.tris++; return; }
    const p = 1 / wa, q = 1 / wb, r = 1 / wc; if (o_side(m_cur(), xa * p, ya * p, xb * q, yb * q, xc * r, yc * r)) { cur.tris++; return; }
    tri((xa * p * 0.5 + 0.5) * W, (0.5 - ya * p * 0.5) * H, p, u[0] * p, u[1] * p, (xb * q * 0.5 + 0.5) * W, (0.5 - yb * q * 0.5) * H, q, u[2] * q, u[3] * q, (xc * r * 0.5 + 0.5) * W, (0.5 - yc * r * 0.5) * H, r, u[4] * r, u[5] * r);
  }
  function m_cur() { return curMat; }
  function o_side(m, xa, ya, xb, yb, xc, yc) { if (!cullSide) return false; const a = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya); return cullSide > 0 ? a <= 0 : a >= 0; }
  function clip(p) { const o = []; for (let i = 0; i < 3; i++) { const A = p[i], B = p[(i + 1) % 3], ia = A[2] > near, ib = B[2] > near; if (ia) o.push(A); if (ia !== ib) { const t = (near - A[2]) / (B[2] - A[2]); o.push(A.map((v, k) => v + (B[k] - v) * t)); } } for (let i = 1; i + 1 < o.length; i++) emit(o[0][0], o[0][1], o[0][2], o[i][0], o[i][1], o[i][2], o[i + 1][0], o[i + 1][1], o[i + 1][2], [o[0][3], o[0][4], o[i][3], o[i][4], o[i + 1][3], o[i + 1][4]]); }
  // the grass's own placing, as its vertex shader does it (grass.js)
  function grassState(geo) {
    const U = g.veg.grass.uniforms, cell = geo.attributes.pgCell.array, n = Math.sqrt(cell.length / 2), P = n === 200 ? [0.32, 1.0, 0, 30] : [0.75, 1.35, 26, 140], hR = U.pgHRect.value, hT = U.pgHeight.value.image, sR = U.pgSRect.value, sa = U.pgSplatA.value.image, sb = U.pgSplatB.value.image, rT = U.pgRoad.value.image, rR = U.pgRRect.value, tm = U.pgTileM.value;
    const fr = (x) => x - Math.floor(x), h = (x, y) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, k = y - j; f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k); return mix(mix(h(i, j), h(i + 1, j), f), mix(h(i, j + 1), h(i + 1, j + 1), f), k); };
    const smp = (T, u, v, c, ch) => { const x = Math.min(T.width - 1, Math.max(0, Math.floor(u * T.width))), y = Math.min(T.height - 1, Math.max(0, Math.floor(v * T.height))); return T.data[(y * T.width + x) * ch + c] / 255; };
    const G = { live: 0, at(q) {
      const cx = Math.floor(cp.x / P[0]) + cell[q * 2], cz = Math.floor(cp.z / P[0]) + cell[q * 2 + 1], x = (cx + 0.15 + 0.7 * h(cx, cz)) * P[0], z = (cz + 0.15 + 0.7 * h(cx + 17.3, cz + 17.3)) * P[0], e = x, no = -z;
      const fx = (e - hR.x) / hR.z, fy = (no - hR.y) / hR.z; if (fx < 0 || fy < 0 || fx > hT.width - 1 || fy > hT.height - 1) return false; const i = Math.min(hT.width - 2, Math.floor(fx)), j = Math.min(hT.height - 2, Math.floor(fy)), D = hT.data, w = hT.width, a = fx - i, b = fy - j;
      const y = mix(mix(D[j * w + i], D[j * w + i + 1], a), mix(D[(j + 1) * w + i], D[(j + 1) * w + i + 1], a), b); if (y < -1e3) return false;
      const su = (e - sR.x) / sR.z, sv = (no - sR.y) / sR.w, A = (c) => smp(sa, su, sv, c, 4), B = (c) => smp(sb, su, sv, c, 4);
      let de = Math.min(1, Math.max(0, A(0) * 1.15 + A(1) * 0.25 - A(2) * 1.5 - A(3) * 2 - B(0) * 2 - B(1) * 2.5)); de *= 1 - 0.8 * (1 - B(3)); de *= mix(0.45, 1, sm(0.3, 0.7, 0.6 * noise(e / 9, no / 9) + 0.4 * noise(e / 31 + 5, no / 31 + 5)));
      const edge = smp(rT, (e - rR.x) / rR.z, (no - rR.y) / rR.w, 0, 1) * 25.5; de *= sm(1.2, 3.0, edge); const dist = Math.hypot(x - cp.x, z - cp.z); const fade = P[2] > 0 ? sm(P[2] - 4, P[2], dist) * (1 - sm(P[3] * 0.75, P[3], dist)) : 1 - sm(P[3] * 0.75, P[3], dist);
      const kp = sm(0.05, 0.45, de); if (!(kp > 0.001 && h(cx + 3.1, cz + 3.1) < kp) || fade <= 0) return false; G.tile = Math.floor(h(cx + 7.7, cz + 7.7) * 4); G.size = tm[G.tile] * (0.75 + 0.6 * h(cx + 9.9, cz + 9.9)) * P[1] * mix(0.6, 1, de) * fade;
      const yaw = h(cx + 1.3, cz + 1.3) * 6.2831853; G.c = Math.cos(yaw); G.s = -Math.sin(yaw); G.x = x; G.y = y; G.z = z; G.low = mix(1, 0.65, sm(15, 60, dist)); G.live++; return true; } };
    (stat.grassClumps ||= []).push(G); return G;
  }
  var curMat = null;
  const clumps = (stat.grassClumps || []).map((x) => x.live); delete stat.grassClumps;
  let sum = 0, cov = 0, most = 0; const hist = [0, 0, 0, 0, 0]; for (let k = 0; k < shaded.length; k++) { const v = shaded[k]; sum += v; if (v) cov++; most = Math.max(most, v); hist[v <= 1 ? 0 : v <= 2 ? 1 : v <= 4 ? 2 : v <= 8 ? 3 : 4]++; }
  const seen = {}; for (const v of owner) { const n = v ? names[v - 1] : 'sky'; seen[n] = (seen[n] || 0) + 1; } for (const k in seen) seen[k] = +(100 * seen[k] / owner.length).toFixed(1);
  return { perPixel: +(sum / (W * H)).toFixed(2), fullPerPixel: +(Object.values(stat).reduce((a, s) => a + s.full * 4, 0) / (W * H)).toFixed(2), blocksPerPixel: +(Object.values(stat).reduce((a, s) => a + s.quads * 4, 0) / (W * H)).toFixed(2), most, share: hist.map((x) => +(100 * x / shaded.length).toFixed(1)), clumps, seen, by: stat };
}
