// A plain PNG writer for the tools: 8-bit RGBA, rows from the north, each row filtered Sub or Up, whichever packs smaller
import fs from 'node:fs'; import zlib from 'node:zlib';
export function writePNG(file, img) {
  const { w, h, px } = img, stride = w * 4, raw = Buffer.alloc((stride + 1) * h);
  const row = (y) => px.subarray((h - 1 - y) * stride, (h - y) * stride);
  for (let y = 0; y < h; y++) {
    const cur = row(y), prev = y ? row(y - 1) : null, o = y * (stride + 1) + 1;
    let sSub = 0, sUp = 0;
    for (let i = 0; i < stride; i++) { const a = (cur[i] - (i >= 4 ? cur[i - 4] : 0)) & 255, b = (cur[i] - (prev ? prev[i] : 0)) & 255; sSub += a < 128 ? a : 256 - a; sUp += b < 128 ? b : 256 - b; }
    const up = sUp < sSub; raw[o - 1] = up ? 2 : 1;
    for (let i = 0; i < stride; i++) raw[o + i] = up ? (cur[i] - (prev ? prev[i] : 0)) & 255 : (cur[i] - (i >= 4 ? cur[i - 4] : 0)) & 255;
  }
  const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, body) => { const len = Buffer.alloc(4); len.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(type), body]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([len, tb, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
