// Writes the lap and the stream as numbers for the road and land makers (tools/world/*.py):  node tools/world/loop.mjs out.json
import fs from 'node:fs';
import { makeTrack } from '../../track.js';
import { makeWaterway } from '../../waterway.js';
const t = makeTrack({ noNet: true }), w = makeWaterway(t), stream = [];
for (let u = -235; u <= 1000; u += 4) { const a = w.frame.at(u); if (a && Number.isFinite(a.x)) stream.push([u, a.x, a.y, w.surface(u), w.channel(u).half]); }
fs.writeFileSync(process.argv[2], JSON.stringify({ length: t.length, points: t.points.map((p) => [p.x, p.y, p.h, p.heading, p.bank, p.width, p.s, p.wallL, p.wallR, p.k, p.grade].map((v) => +v.toFixed(5))), edges: t.points.map((p) => [p.edgeL, p.edgeR, p.section, p.surface]), stream }));
