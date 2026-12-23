// What a start costs before the first picture: the page's memory (its peak and what stays), the processor's time by part, files and megabytes in the order they are asked for,
// and how much room the pictures need while they are unpacked. Counted without a graphics card, so the shaders' own building time is not in it (the laptop's driver does that).
//   node --expose-gc tools/measure/loading.mjs [quality] [out.json]
import fs from 'node:fs'; import { Session } from 'node:inspector/promises'; import { setup, net } from './env.mjs';
const Q = process.argv[2] || 'high', OUT = process.argv[3];
setup({ query: '?adapt=off&q=' + Q + (process.env.EXTRA || ''), w: 1366, h: 768 }); process.on('unhandledRejection', (e) => { console.error('REJ', e); process.exit(1); });
const use = () => { const m = process.memoryUsage(); return (m.heapUsed + m.external) / 1048576; }; globalThis.gc(); const zero = use(); let peak = 0; const every = setInterval(() => { peak = Math.max(peak, use() - zero); }, 20);
const ses = new Session(); ses.connect(); if (!process.env.NOPROF) { await ses.post('Profiler.enable'); await ses.post('Profiler.setSamplingInterval', { interval: 1000 }); await ses.post('Profiler.start'); }
const log = console.log; console.log = () => {}; const t0 = performance.now(), c0 = process.cpuUsage(); await import(process.env.GAME + '/main.js'); const g = globalThis.__g; for (let i = 0; i < 900 && !g.model; i++) await new Promise((r) => setTimeout(r, 50));
for (let i = 0; i < 12; i++) { globalThis.__tick(performance.now()); peak = Math.max(peak, use() - zero); await new Promise((r) => setTimeout(r, 5)); }
const c1 = process.cpuUsage(c0), wall = performance.now() - t0; console.log = log; clearInterval(every);
const R = { q: Q, processorSeconds: +((c1.user + c1.system) / 1e6).toFixed(1), wallSeconds: +(wall / 1000).toFixed(1) };
if (!process.env.NOPROF) { const { profile } = await ses.post('Profiler.stop'), by = {}, dt = {}; profile.samples.forEach((id, i) => { dt[id] = (dt[id] || 0) + profile.timeDeltas[i]; }); for (const n of profile.nodes) { const f = n.callFrame, k = f.url.split('/').pop() + ' ' + f.functionName; if (/stubgl|env\.mjs|loading\.mjs/.test(k)) continue; by[k] = (by[k] || 0) + (dt[n.id] || 0) / 1e6; } R.slowest = Object.entries(by).filter(([k]) => !/idle|program/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, +v.toFixed(2)]); }
globalThis.gc(); await new Promise((r) => setTimeout(r, 50)); globalThis.gc(); R.scriptMemory = { peakMB: Math.round(peak), staysMB: Math.round(use() - zero) };
const S = g.renderer.getContext().S, mb = (x) => +(x / 1048576).toFixed(0), sum = (l) => mb([...l].reduce((a, t) => a + (t.bytes || 0), 0)); R.cardMemory = { picturesMB: sum(S.tex), shapesMB: sum(S.buf), screenMB: sum(S.rb) };
const uniq = new Map(net); R.download = { files: uniq.size, MB: +([...uniq.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(1), biggest: [...uniq].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => [k, +(v / 1e6).toFixed(1)]) }; R.shaders = S.progs.length;
if (OUT) fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); log(JSON.stringify(R, null, 1)); process.exit(0);
