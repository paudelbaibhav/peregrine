// The finished roads as the game drives them, for the land maker: node tools/world/roadpts.mjs /tmp/net.json
import fs from 'node:fs'; import { makeTrack } from '../../track.js';
const t = makeTrack(), r = (v, k = 1000) => Math.round(v * k) / k;
const road = (R, name, kind) => ({ name, kind, closed: R === t || R.closed, p: R.points.map((p) => [r(p.x), r(p.y), r(p.h), r(p.heading, 1e5), r(p.bank, 1e5), r(p.width / 2), p.tunnel ? 1 : p.deck ? 2 : 0]) });
fs.writeFileSync(process.argv[2] || '/tmp/net.json', JSON.stringify([road(t, 'today', 'lap'), ...t.net.roads.map((R) => road(R, R.name, R.kind))]));
