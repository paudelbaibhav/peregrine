// A worker for housemat.js: block-compresses one texture layer with all its mip levels (bcpack.js), off the main
// thread, so the house textures squeeze on several cores while the rest of the game loads.
// In: { id, rgba (Uint8Array, transferred), size, format: 'bc3' | 'bc5' }. Out: { id, mips: [Uint8Array, ...] }.
import { encodeBC3, encodeBC5, halve } from './bcpack.js';

self.onmessage = (e) => {
  const { id, rgba, size, format } = e.data;
  const enc = format === 'bc3' ? encodeBC3 : encodeBC5;
  const mips = [];
  let m = { data: rgba, width: size, height: size };
  for (;;) {
    mips.push(enc(m.data, m.width, m.height));
    if (m.width === 1 && m.height === 1) break;
    m = halve(m.data, m.width, m.height);
  }
  self.postMessage({ id, mips }, mips.map((x) => x.buffer));
};
