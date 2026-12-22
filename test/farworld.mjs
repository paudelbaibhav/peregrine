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
const fw = buildFarWorld({ meta, heightAt: (x, y) => ground.height(x, y), BASE });
const { rim } = fw, { H, NA, NR, S } = rim;

// 1. the seam: the rim's first row sits just under the baked land's edge (the land covers it), never above, never far below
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
  let rimA = -1, himaA = -1;
  for (let d = 200; d < FAR.rimOut; d += 100) { const y = top.y + d; if (y < meta.bounds.maxY + 50) continue; rimA = Math.max(rimA, Math.atan2(rim.surface(top.x, y) - eye, d)); }
  for (let d = FAR.himaNear; d < FAR.himaFar; d += 250) for (let dx = -8000; dx <= 8000; dx += 1000) {
    const dn = top.y + d - rim.cy;
    himaA = Math.max(himaA, Math.atan2(fw.himaHeight(top.x + dx, dn, rim.cx) - 200 - eye, Math.hypot(d, dx)));
  }
  const deg = (r) => (r * 180 / Math.PI).toFixed(1);
  check('the snow peaks stand well over the northern hills', himaA > rimA + 2 * Math.PI / 180, `peaks at ${deg(himaA)} degrees, the rim at most ${deg(rimA)} degrees`);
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
  const low = Math.atan2(CLOUDS.base, CLOUDS.north[1]) * 180 / Math.PI;
  check('no cloud hangs in front of the snow range', low > 9, `to the north the lowest cloud stands ${low.toFixed(1)} degrees up`);
  const src = fs.readFileSync(new URL('../clouds.js', import.meta.url), 'utf8');
  check('clouds are part of the sky, never drawn over a tree or a hill', !/scene\.add/.test(src) && /CLOUDS_MAIN/.test(src), 'traced into a sky map that the sky dome reads');
  // drifting, and changing shape, fast enough to see: 10 m/s at 1.7 km up is a third of a degree a second overhead
  check('clouds drift and change', Math.hypot(...CLOUDS.wind) > 8 && CLOUDS.churn > 1, `${Math.hypot(...CLOUDS.wind).toFixed(1)} m/s, billows climbing ${CLOUDS.churn} m/s`);
}
console.log(`\nfarworld: ${fails ? fails + ' failed' : 'all passed'}`);
process.exit(fails ? 1 : 0);
