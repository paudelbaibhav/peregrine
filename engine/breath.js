// The page takes a breath: long work at the start is done in pieces, and between two of them the browser may move its loading bar, listen to the player and
// hand in what has arrived. `await breathe()` in a loop costs nothing until `SLICE` ms have gone by since the last breath.
const SLICE = 24, now = () => performance.now(); let last = -1e9; const wait = []; let port = null;
if (typeof MessageChannel === 'function' && !globalThis.setImmediate) { const c = new MessageChannel(); c.port1.onmessage = () => { const f = wait.shift(); last = now(); if (f) f(); }; port = c.port2; }
export const due = () => now() - last > SLICE;
export function breathe() { return due() ? new Promise((yes) => { if (port) { wait.push(yes); port.postMessage(0); } else (globalThis.setImmediate || setTimeout)(() => { last = now(); yes(); }, 0); }) : null; }
// a loop over a list that breathes
export async function each(list, f) { let i = 0; for (const x of list) { f(x, i++); if (due()) await breathe(); } }
