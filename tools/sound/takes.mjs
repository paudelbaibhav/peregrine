// The game's own recordings, read from sound/files the way the browser gets them, for the tests and the tools: the messages that load them into a SoundCore.
import fs from 'node:fs';
const at = new URL('../../sound/files/', import.meta.url);
// a 16-bit wav: { rate, data: [left, right?] }
export function readWav(b) {
  let p = 12, rate = 0, ch = 1; while (p < b.length) { const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); } if (id === 'data') { const m = n / 2 / ch, data = Array.from({ length: ch }, () => new Float32Array(m)); for (let i = 0; i < m; i++) for (let c = 0; c < ch; c++) data[c][i] = b.readInt16LE(p + 8 + (i * ch + c) * 2) / 32768; return { rate, data }; } p += 8 + n + (n & 1); }
  throw new Error('no sound in it');
}
let kept = null;
export const takes = () => (kept ||= JSON.parse(fs.readFileSync(new URL('list.json', at))).filter((t) => t.slot === 'crash').map((t) => ({ type: 'tape', slot: t.slot, as: t.as, gain: 1, ...readWav(fs.readFileSync(new URL(t.file, at))) })));
export const withTakes = (core) => { for (const e of takes()) core.event(e); return core; };
// the co-driver's recordings the same way, and how long each is (s)
let mate = null;
export function calls() {
  if (mate) return mate; const V = JSON.parse(fs.readFileSync(new URL('codriver/voice.json', at))), seconds = {}, events = [];
  for (const [as, files] of Object.entries(V.clips)) for (const f of files) { const w = readWav(fs.readFileSync(new URL('codriver/' + f, at))); events.push({ type: 'tape', slot: 'codriver', as, ...w }); seconds[as] = Math.max(seconds[as] || 0, w.data[0].length / w.rate); }
  return (mate = { events, seconds });
}
export const withCalls = (core) => { for (const e of calls().events) core.event(e); return core; };
