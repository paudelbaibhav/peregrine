// A small PNG reader for the terrain's ground maps (8-bit RGBA, not interlaced), shared by the game and the tests.
// Why not a canvas: a canvas multiplies colour by alpha, and the ground maps keep a whole ground (gravel) in the
// alpha channel, so every spot without gravel would read as no grass and no soil.
// inflate(bytes) -> Promise<Uint8Array> undoes the zlib packing (Node's zlib, or the browser's DecompressionStream).
// Returns { w, h, px } with rows from the SOUTH (row 0 = the bottom of the image), as the world grids are.
export async function readPNG(bytes, inflate) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let o = 8, w = 0, h = 0; const idat = [];
  while (o < d.length) {
    const len = dv.getUint32(o), type = String.fromCharCode(d[o + 4], d[o + 5], d[o + 6], d[o + 7]), body = d.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = dv.getUint32(o + 8); h = dv.getUint32(o + 12);
      if (body[8] !== 8 || body[9] !== 6 || body[12]) throw new Error('pngread: only 8-bit RGBA, not interlaced');
    }
    if (type === 'IDAT') idat.push(body);
    if (type === 'IEND') break;
    o += 12 + len;
  }
  const all = new Uint8Array(idat.reduce((n, b) => n + b.length, 0));
  let k = 0; for (const b of idat) { all.set(b, k); k += b.length; }
  const raw = await inflate(all), bpp = 4, stride = w * bpp, px = new Uint8Array(w * h * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    px.set(cur, (h - 1 - y) * stride); prev = cur;
  }
  return { w, h, px };
}

// the browser's way to undo zlib packing
export async function inflateBrowser(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
