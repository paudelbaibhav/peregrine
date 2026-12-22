// Steps 11 and 13 of the whole-map plan: the far world (farworld.js) and the quality settings (quality.js).
// Not physics (nothing here touches the car); they hold the look's promises: no seam or cliff where the baked land meets
// the rim of hills, the snow range stays in sight over the northern rim, villages stand on the ground, and the
// adaptive resolution drops before anything else and comes back.
//   node test/farworld.mjs     (part of node test/all.mjs)
import { register } from 'node:module';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(new URL('vendor/three/addons/', root).href)} + s.slice(13), shortCircuit: true };
  return n(s, c); }`));
const THREE = await import('three');
const { buildFarWorld, FAR } = await import('../farworld.js');
const { QUALITY, ORDER, makeAdapter } = await import('../quality.js');
const { loadGroundNode } = await import('../ground.js');
const { makeTrack } = await import('../track.js');
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

const meta = JSON.parse(fs.readFileSync(new URL('../terrain/terrain.json', import.meta.url)));
const BASE = meta.BASE, ground = await loadGroundNode();
const far = (n) => fs.readFileSync(new URL('../far/' + n, import.meta.url)), bytes = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const hills = { ...JSON.parse(far('hills.json')), heights: new Int16Array(bytes(far('hills.bin'))), material: new THREE.MeshStandardMaterial() };
const info = JSON.parse(far('hima.json')), { decodeHimalaya } = await import('../himalaya.js'), hima = decodeHimalaya(bytes(far('hima.bin')), info);
const fw = buildFarWorld({ meta, heightAt: (x, y) => ground.height(x, y), BASE, hills });
const { rim } = fw, { H, NA, NR, S } = rim;

// 1. the seam: the hills' first row sits just under the baked land's edge (the land covers it), never above, never far below
{
  let worst = 0, above = 0;
  for (let a = 0; a < NA; a++) {
    const v = a * NR, x = rim.XY[v * 2], y = rim.XY[v * 2 + 1], land = ground.height(x, y) - BASE, d = H[v] - land;
    worst = Math.max(worst, Math.abs(d)); if (d > 0.01) above++;
  }
  check('the hills start under the edge of the baked land', above === 0 && worst < 4, `${NA} edge points, ${above} above the land, the farthest ${worst.toFixed(2)} m off`);
}
// 2. no cliff where the land turns into the hills: within the blend the rim climbs no steeper than 45 degrees, row to row
{
  let steep = 0, worst = 0;
  for (let a = 0; a < NA; a++) for (let k = 0; k < NR - 1; k++) {
    const v = a * NR + k; if (S[v] > FAR.rimBlend) break;
    const dr = Math.hypot(rim.XY[(v + 1) * 2] - rim.XY[v * 2], rim.XY[(v + 1) * 2 + 1] - rim.XY[v * 2 + 1]) || 1;
    const g = Math.abs(H[v + 1] - H[v]) / dr; worst = Math.max(worst, g); if (g > 1) steep++;
  }
  check('no cliff where the baked land meets the hills', steep === 0, `steepest row to row ${(Math.atan(worst) * 180 / Math.PI).toFixed(0)} degrees`);
}
// 3. the snow range shows over the northern rim, from the loop's highest point (the vista the trees already leave open)
{
  const P = makeTrack().points, top = P.reduce((a, b) => (b.h > a.h ? b : a)), eye = top.h - BASE + 1.2;
  // the peaks a driver sees looking north to north-east: each mesh point's angle from the eye, in steps of a degree of bearing
  const peak = new Map(), hill = new Map(), put = (m, x, y, h) => { const a = Math.round(Math.atan2(x - top.x, y - top.y) * 180 / Math.PI), e = Math.atan2(h - eye, Math.hypot(x - top.x, y - top.y)); if (a >= -80 && a <= 65 && !(m.get(a) >= e)) m.set(a, e); };
  for (let k = 0; k < hima.pos.length; k += 3) put(peak, hima.pos[k] + rim.cx, -hima.pos[k + 2] + rim.cy, hima.pos[k + 1]);
  for (let v = 0; v < NA * NR; v++) if (S[v] > 200 && Math.hypot(rim.XY[v * 2] - rim.cx, rim.XY[v * 2 + 1] - rim.cy) < hills.cut[0]) put(hill, rim.XY[v * 2], rim.XY[v * 2 + 1], H[v]);
  const over = [...peak].filter(([a, e]) => e > hill.get(a)).length / peak.size, himaA = Math.max(...peak.values()), rimA = Math.max(...hill.values());
  const deg = (r) => (r * 180 / Math.PI).toFixed(1);
  check('the snow peaks stand well over the northern hills', himaA > rimA + 2 * Math.PI / 180 && over > 0.85, `peaks up to ${deg(himaA)} degrees, the hills at most ${deg(rimA)}; the range shows over them in ${(100 * over).toFixed(0)} % of the view from west to east-north-east`);
}
// 3b. it is the real range: the great peaks stand where they do from Bhaktapur, at the height file's own height (it rounds the sharpest tips off by up to 200 m; raised 1.5 times, over the Earth's curve)
{
  // place.json: where it is looked at from (Helambu, in the valley under the range), how the map lies turned, and how
  // heights are shaped (gentler close by, taller from 10 km out)
  const P = info.place, rad = Math.PI / 180, D = [], ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const shape = (r) => (P.near[2] + (1 - P.near[2]) * ss(P.near[0], P.near[1], r)) * (1 + (P.raise[2] - 1) * ss(P.raise[0], P.raise[1], r));
  for (const [name, la, lo, h] of [['Langtang Lirung', 28.2567, 85.5169, 7216], ['Dorje Lakpa', 28.1756, 85.7783, 6771]]) {
    const n = (la - P.lat) * 110850, e = (lo - P.lon) * 111320 * Math.cos(28.15 * rad), r = Math.hypot(n, e), az = Math.atan2(e, n) - P.turn * rad, want = (h - P.floor - r * r / 2 / 6371000 * 0.87) * shape(r);
    let got = -1e9; for (let k = 0; k < hima.pos.length; k += 3) { const q = Math.hypot(hima.pos[k], hima.pos[k + 2]); if (Math.abs(Math.atan2(hima.pos[k], -hima.pos[k + 2]) - az) * r < 700 && Math.abs(q - r) < 1500) got = Math.max(got, hima.pos[k + 1]); }
    D.push([name, (got - want) / shape(r), r, Math.atan2(want, r) / rad]);
  }
  check('the peaks are the real ones, in their real places', D.every((d) => Math.abs(d[1]) < 90), D.map((d) => `${d[0]} ${(d[2] / 1000).toFixed(0)} km away and ${d[3].toFixed(0)} degrees up, ${d[1].toFixed(0)} m off the height file`).join('; '));
  let bad = 0; const last = info.points; for (const i of hima.idx) if (i >= last) bad++;
  check('the range is one light mesh', bad === 0 && info.triangles < 450000, `${info.triangles} triangles, ${bad} broken`);
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  check("the height files' makers are named in the game", page.includes('Copernicus WorldDEM-30') && page.includes('European Union and ESA'), 'in the help panel');
}
// 4. villages stand on the hills: each house's foot within a metre of the rim surface under it, none in the sky or buried
{
  const vil = fw.group.getObjectByName('far-villages'), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  let off = 0; const n = vil.count;
  for (let i = 0; i < n; i++) { vil.getMatrixAt(i, m); m.decompose(p, q, s); const d = p.y + 2 - rim.surface(p.x, -p.z); if (Math.abs(d) > 1) off++; }
  check('far villages stand on the hills', n >= 300 && off === 0, `${n} houses, ${off} off the ground`);
}
// 5. adaptive resolution: frames too slow -> down a step a second to the setting's floor, never under it; room -> back up
{
  const P = QUALITY.high, A = makeAdapter(P, { dpr: 2 });
  let t = 0; while (t < 40) { A.tick(26); t += 0.026; }
  const low = A.st.scale;
  t = 0; while (t < 240) { A.tick(9); t += 0.009; }
  const back = A.st.scale;
  const B = makeAdapter(P, { dpr: 2 }); t = 0; while (t < 10) { B.tick(15.5); t += 0.0155; }
  check('the resolution drops when frames run long and comes back with room', Math.abs(low - P.scale[0]) < 1e-6 && Math.abs(back - P.scale[1]) < 1e-6 && B.st.changes === 0,
    `40 s of 26 ms frames: ${Math.round(low * 100)} % (floor ${Math.round(P.scale[0] * 100)}); then 4 min of 9 ms: ${Math.round(back * 100)} %; steady 15.5 ms: ${B.st.changes} changes`);
  // frames hovering round the line (slow a while, then fast a while): changes stay at least 8 s apart, no see-saw
  const D = makeAdapter(P, { dpr: 2 }); let last = -1e9, minGap = Infinity, tt = 0, prev = 0;
  for (let k = 0; k < 20000; k++) { const ms = Math.floor(tt / 3) % 2 ? 9 : 24; D.tick(ms); tt += ms / 1000; if (D.st.changes !== prev) { minGap = Math.min(minGap, tt - last); last = tt; prev = D.st.changes; } }
  check('the resolution never see-saws', minGap >= 8, `frames swinging between 24 and 9 ms every 3 s for ${tt.toFixed(0)} s: ${D.st.changes} changes, the closest ${minGap === Infinity ? 'none' : minGap.toFixed(0) + ' s'} apart`);
  const C = makeAdapter(P, { dpr: 2 }); for (let k = 0; k < 600; k++) C.tick(k % 60 === 0 ? 90 : 14);
  check('one long frame now and then does not drop the resolution', C.st.changes === 0, `a 90 ms hitch once a second among 14 ms frames: ${C.st.changes} changes`);
}
// 5b. (Dec 22) a 60 Hz screen never shows frames shorter than 16.7 ms: after a slow spell the resolution still comes back; and
// where the higher step is too much, a trial goes straight back to where it was, and trials get rarer
{
  const P = QUALITY.high, run = (A, sec, ms) => { let t = 0; while (t < sec) { const m = typeof ms === 'function' ? ms(A.st.scale) : ms; A.tick(m); t += m / 1000; } };
  const A = makeAdapter(P, { dpr: 2 }); run(A, 40, 33.3); const low = A.st.scale; run(A, 900, 1000 / 60); const back = A.st.scale;
  const B = makeAdapter(P, { dpr: 2 }), card = (s) => (s > 0.81 ? 25 : 1000 / 60); run(B, 120, card); const c0 = B.st.changes, s0 = B.st.scale; let under = 1; run(B, 3600, (s) => { under = Math.min(under, s); return card(s); });
  check('on a 60 Hz screen the resolution comes back after a slow spell', low < 0.71 && back === P.scale[1], `${Math.round(low * 100)} % after 40 slow seconds, ${Math.round(back * 100)} % after 15 min at a steady 60`);
  check('a trial that is too much goes back where it was, and trials get rarer', under >= s0 - 1e-6 && B.st.scale <= 0.86 && B.st.changes - c0 <= 14, `an hour on a card that holds 80 %: from ${Math.round(s0 * 100)} %, never under ${Math.round(under * 100)} %, ${B.st.changes - c0} changes`);
}
// 6. the four settings: more pixels, shadows and cloud steps going up; the scenery is not a setting at all
{
  const up = (k) => ORDER.every((n, i) => i === 0 || QUALITY[n][k] >= QUALITY[ORDER[i - 1]][k]);
  check('each setting asks no less than the one below', up('dpr') && up('shadow') && up('clouds') && ORDER.every((n) => !('trees' in QUALITY[n])),
    ORDER.map((n) => `${n} ${QUALITY[n].dpr}x/${QUALITY[n].shadow}/${QUALITY[n].clouds}`).join(', '));
}
// 7. the air (sky.js): clean enough to see the snow range, and a warm white sun from the same air
{
  const { AIR, sunThrough } = await import('../sky.js'), { sunDirection } = await import('../sun.js');
  const green = AIR.rayleigh[1] * Math.exp(-AIR.mieFrom / AIR.rayleighH) + AIR.mie + AIR.mieAbs, vis = 3.912 / green / 1000;
  const s = sunThrough(sunDirection());
  check('the air is clean: over 150 km of visibility at the valley floor', vis > 150 && vis < 330, `${vis.toFixed(0)} km (perfectly clean air: ${(3.912 / (green - AIR.mie - AIR.mieAbs) / 1000).toFixed(0)} km)`);
  check('the sun is warm white after its way through that air', s[0] > s[1] && s[1] > s[2] && s[2] > 0.5, `red ${s[0].toFixed(2)}, green ${s[1].toFixed(2)}, blue ${s[2].toFixed(2)} of its strength above the air`);
}
// 8. the clouds (clouds.js): part of the sky, never a thing in the scene; fair weather; clear over the snow range
{
  const { CLOUDS, weatherMap } = await import('../clouds.js');
  const w = weatherMap(256); let n = 0; for (let k = 0; k < w.length; k += 4) if (w[k] / 255 > 1 - CLOUDS.coverage) n++;
  const share = n / (w.length / 4);
  check('the weather map holds as much cloud as asked', Math.abs(share - CLOUDS.coverage) < 0.02, `${(100 * share).toFixed(0)} % for ${(100 * CLOUDS.coverage).toFixed(0)} %`);
  const low = Math.atan2(CLOUDS.base, Math.max(CLOUDS.north[1], CLOUDS.range[1])) * 180 / Math.PI;
  let high = 0; for (let k = 0; k < hima.pos.length; k += 3) high = Math.max(high, Math.atan2(hima.pos[k + 1], Math.hypot(hima.pos[k], hima.pos[k + 2])) * 180 / Math.PI);
  check('no cloud hangs in front of the snow range', low > high, `to the north the lowest cloud stands ${low.toFixed(1)} degrees up, the highest peak ${high.toFixed(1)}`);
  const src = fs.readFileSync(new URL('../clouds.js', import.meta.url), 'utf8');
  check('clouds are part of the sky, never drawn over a tree or a hill', !/scene\.add/.test(src) && /CLOUDS_MAIN/.test(src), 'traced into a sky map that the sky dome reads');
  // drifting, and changing shape, fast enough to see: 10 m/s at 1.7 km up is a third of a degree a second overhead
  check('clouds drift and change', Math.hypot(...CLOUDS.wind) > 8 && CLOUDS.churn > 1, `${Math.hypot(...CLOUDS.wind).toFixed(1)} m/s, billows climbing ${CLOUDS.churn} m/s`);
}
console.log(`\nfarworld: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
