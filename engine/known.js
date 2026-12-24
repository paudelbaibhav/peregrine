// Which places of a cell hold something: one bit for each place, in the order the dice are thrown (vegplace.js). Noted down once by tools/bake/bake.mjs,
// read in the page. A cell that is not in the list is simply worked out as before, so a missing or partial list can never move a tree.
//   note: what `keepKnown` collects        packed: { what: { at: [i, j, i, j...], from: [first byte of each], bits } }
export function keepKnown() {
  const all = {};
  return { all, keep(what, i, j) { const L = []; (all[what] ??= new Map()).set(i + ',' + j, L); return { no() { L.push(0); return false; }, yes() { L[L.length - 1] = 1; } }; },
    packed() { const out = {}; for (const [what, m] of Object.entries(all)) { const at = [], from = [], bits = []; for (const [k, L] of m) { if (!L.some(Boolean)) { const [i, j] = k.split(',').map(Number); at.push(i, j); from.push(-1); continue; } at.push(...k.split(',').map(Number)); from.push(bits.length); for (let a = 0; a < L.length; a += 8) { let b = 0; for (let c = 0; c < 8; c++) if (L[a + c]) b |= 1 << c; bits.push(b); } } out[what] = { at: Int32Array.from(at), from: Int32Array.from(from), bits: Uint8Array.from(bits) }; } return out; } };
}
const EMPTY = { no: () => true, yes() {} };
export function readKnown(packed) {
  const by = {}; for (const [what, p] of Object.entries(packed)) { const m = (by[what] = new Map()); for (let k = 0; k < p.from.length; k++) m.set(p.at[2 * k] * 65536 + p.at[2 * k + 1], p.from[k]); }
  return { of(what, i, j) { const from = by[what] && by[what].get(i * 65536 + j); if (from === undefined) return null; if (from < 0) return EMPTY; const B = packed[what].bits; let n = 0; return { no() { const k = n++; return !((B[from + (k >> 3)] >> (k & 7)) & 1); }, yes() {} }; } };
}
