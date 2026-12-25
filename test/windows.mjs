// What fills the city's openings (windows.js, the kit's "openings"): every opening gets something, the same on every start, nothing
// repeats along the street, the houses themselves did not move, and nothing stands where the car drives.
//   node test/windows.mjs        (part of node test/all.mjs)
import fs from 'node:fs'; import crypto from 'node:crypto'; import { register } from 'node:module';
// fillmesh.js imports three.js: Node gets the game's own copy (vendor/) for the bare 'three' (as test/envfx.mjs does)
{ const v = new URL('../vendor/three/', import.meta.url).href; register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(v + 'three.module.js')}, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(v + 'addons/')} + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)); }
import { makeTrack } from '../track.js'; import { housePlan, allHouses } from '../houses.js'; import { placeProps } from '../props.js';
import { choose, dress, readLook, look, shopOf, setTrades, ROOMS, SHOPS, FLAG } from '../windows.js';
let fails = 0; const check = (n, ok, d) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}: ${d}`); };
const root = new URL('../', import.meta.url).pathname, kit = JSON.parse(fs.readFileSync(root + 'houses/houses.json')), lay = JSON.parse(fs.readFileSync(root + 'houses/tex/layers.json')), L = [...lay.layers, 'black', 'gold'];
const track = makeTrack(), plan = housePlan(track, kit), of = Object.fromEntries([...kit.variants, ...kit.temples].map((v) => [v.id, v]));
const was = housePlan(makeTrack({ noNet: true }), kit), at = crypto.createHash('md5').update(JSON.stringify([was.houses, was.back, was.temples])).digest('hex'), spots = new Set(was.houses.map((h) => JSON.stringify([h.id, h.x, h.y, h.wall, h.depth]))), moved = plan.houses.filter((h) => !spots.has(JSON.stringify([h.id, h.x, h.y, h.wall, h.depth]))).length;
setTrades(plan.houses); setTrades(plan.alley); const all = [...plan.houses, ...plan.back];

// 380. the houses stand where they stood before their windows were done (in Node and Chrome; houses.js' shuffle can differ in other browsers)
check('380. The houses did not move', at === '07744444ddc30698add610ce1090acd4' && moved === 0 && was.houses.length - plan.houses.length < 32, `${at === "07744444ddc30698add610ce1090acd4" ? "" : "NOT THE SAME LIST, "}${moved} moved, ${plan.houses.length} street houses (${was.houses.length - plan.houses.length} fewer, where the new roads leave the city), ${plan.back.length} behind and ${plan.temples.length} temples, same spots, sizes and walls as on Dec 22`);

// 381. nothing black is left: every window, door and shop bay of the kit is an opening, and every opening is drawn, near and far
{
  const nLayer = L.indexOf('rooms'); let openings = 0, empty = 0, bad = 0, tris = 0, most = 0;
  for (const h of [...all, ...plan.temples.map((t) => ({ ...t, tint: 0.3 }))]) {
    const v = of[h.id];
    for (const far of [false, true]) {
      for (const o of v.openings) { if (o.k === 'rail') continue; openings++; const one = dress(h, { ...v, openings: [o] }, L, far); if (!one.idx.length) empty++; }
      const a = dress(h, v, L, far); if (!far) { tris += a.idx.length / 3; most = Math.max(most, a.idx.length / 3); }
      if (a.pos.some((x) => !Number.isFinite(x)) || a.nrm.some((x) => !Number.isFinite(x)) || a.uv.some((x) => !Number.isFinite(x)) || a.pos.length / 3 !== a.look.length / 4 || a.pos.length / 3 !== a.uv.length / 2) bad++;
      for (let i = 0; i < a.look.length; i += 4) if (a.look[i + 2] < -0.5) { const q = readLook(a.look.slice(i, i + 4)); if (q.layer !== nLayer || q.room > 15 || q.w <= 0 || q.h <= 0 || a.uv[i / 2] > q.w + 0.02 || a.uv[i / 2 + 1] > q.h + 0.02) bad++; }
    }
  }
  check('381. No opening is left empty', empty === 0 && bad === 0 && openings > 4000, `${openings} windows, doors and shop bays drawn (near and far), ${empty} empty, ${bad} with a bad number; ${tris} triangles in all, at most ${most} for one house`);
}
// 382. what the pane tells the shader comes back whole, also after the graphics card's rounding
{
  let off = 0;
  for (let k = 0; k < 4000; k++) {
    const room = k % 16, w = 0.3 + (k % 97) / 32, h = 0.4 + (k % 53) / 27, cur = k % 8, cl = (k >> 3) % 8, fl = k % 32, e = 1 + ((k % 3) - 1) * 2.4e-7, a = look(11, room, 0.37, w, h, cur, cl, fl).map((x) => Math.fround(x * e)), q = readLook(a);
    if (q.room !== room || q.curtain !== cur || q.cloth !== cl || q.flags !== fl || Math.abs(q.w - w) > 0.011 || Math.abs(q.h - h) > 0.011) off++;
  }
  // and every paint a frame or a shutter asks for exists (a number past the end of the list reads anything at all on some cards)
  const paints = (fs.readFileSync(root + 'housemat.js', 'utf8').match(/const PAINT = \[(.*)\];/)[1].match(/\[/g) || []).length; for (const h of plan.houses) for (const far of [false, true]) { const a = dress(h, of[h.id], L, far); for (let i = 0; i < a.look.length; i += 4) if (a.look[i + 2] === 0 && a.look[i + 3] < -0.5 && -a.look[i + 3] - 1 >= paints) off++; }
  check('382. The pane\'s numbers survive the trip', off === 0, `4000 panes packed and read back, ${off} wrong`);
}
// 383. no two alike: houses of the same build side by side or anywhere on the street do not get the same set of openings; neighbours sell different things
{
  const sig = plan.houses.map((h) => h.id + JSON.stringify(choose(h, of[h.id]).map((c) => [c.k, c.room, c.curtain, c.cloth, c.open, c.style, c.ajar, c.paint]))), same = sig.length - new Set(sig).size;
  let neighbours = 0, last = null; for (const h of plan.houses) { if (of[h.id].ground === 'door') continue; if (last && last.side === h.side && Math.abs(last.s - h.s) < 20 && shopOf(last) === shopOf(h)) neighbours++; last = h; }
  const again = JSON.stringify(dress(plan.houses[5], of[plan.houses[5].id], L)) === JSON.stringify(dress(plan.houses[5], of[plan.houses[5].id], L)), rooms = new Set(plan.houses.flatMap((h) => choose(h, of[h.id]).map((c) => c.room)));
  check('383. No two houses alike, the same on every start', same === 0 && again && rooms.size >= ROOMS.length - 1 && neighbours <= 6, `${plan.houses.length} houses, ${same} dressed the same; ${rooms.size} of ${ROOMS.length} rooms in use; ${neighbours} neighbours with the same goods`);
}
// 384. nothing new reaches the car: goods, shutters and boards below 2.2 m stay behind the front of the stone step (the line the car hits)
{
  let out = -9; for (const h of plan.houses) { const a = dress(h, of[h.id], L); for (let i = 0; i < a.pos.length; i += 3) if (a.pos[i + 1] < 2.2) out = Math.max(out, a.pos[i + 2]); }
  check('384. Nothing new in the car\'s way', out < 0.0, `the furthest thing below 2.2 m ends ${(-out * 100).toFixed(0)} cm behind the front of the step`);
}
// 385. a shop's sign names what it sells, and faces the street
{
  const P = placeProps(track, plan, kit), wrong = P.signs.filter((s) => { let b = null, d = 1e9; for (const h of allHouses(plan)) { const e = Math.hypot(h.x - s.x, h.y - s.y); if (e < d) { d = e; b = h; } } const a = Math.sin(s.yaw) * b.nx - Math.cos(s.yaw) * b.ny, lane = plan.alley.includes(b); return (s.design !== shopOf(b) && !(lane && Math.abs(a) < 0.1)) || (a > -0.9 && !(lane && Math.abs(a) < 0.1)); }).length;      // (in the alleys boards hang out from the wall too, some of them right at the next house)
  check('385. Signs fit the shops and face the street', wrong <= 2 && P.signs.length > 60, `${P.signs.length} signs, ${wrong} that do not match`);
}
// 386-387: the houses outside the city (villagewindows.js): the village, the farms, the hillside houses, the tea shop, the mill
{
  const { makeFillPlan } = await import('../fill.js'), { riverPath } = await import('../trackmesh.js'), { Builder, buildPiece, FILL_TEX } = await import('../fillmesh.js'), { chooseVillage, dressVillage } = await import('../villagewindows.js');
  const T = makeTrack(); T.ground = await (await import('../ground.js')).loadGroundNode(); const pieces = makeFillPlan(T, T.ground.height, riverPath(T)), dark = FILL_TEX.findIndex((f) => f[0].endsWith('/dark')), homes = [];
  let board = 0; for (const p of pieces) if (['cottage', 'farmhouse', 'teashop', 'mill'].includes(p.kind)) { const b = new Builder(); buildPiece(b, p, (place, q, open) => homes.push([q, open])); board += b.lay.filter((l) => l === dark).length; }
  let openings = 0, empty = 0, bad = 0, tris = 0, most = 0, asleep = 0, rooms = 0; const nLayer = L.indexOf('rooms'), sigs = [];
  for (const [p, open] of homes) {
    const c = chooseVillage(p, open); sigs.push(JSON.stringify(c.map((x) => [x.k, x.style, x.room, x.paint, x.curtain, x.ajar, x.side]))); if (open.some((o) => o.k === 'win') && c.every((x) => x.style === 'shut' || (x.k === 'door' && !x.ajar))) asleep++;
    for (const far of [false, true]) {
      for (const o of open) { openings++; if (!dressVillage(p, [o], L, far).idx.length) empty++; }
      const a = dressVillage(p, open, L, far); if (!far) { tris += a.idx.length / 3; most = Math.max(most, a.idx.length / 3); }
      if ([a.pos, a.nrm, a.uv, a.look].some((x) => x.some((v) => !Number.isFinite(v))) || a.pos.length / 3 !== a.look.length / 4 || a.pos.length / 3 !== a.uv.length / 2) bad++;
      if (a.look.some((v, i) => i % 4 === 3 && a.look[i - 1] === 0 && v < -8.5)) bad++;
      for (let i = 0; i < a.look.length; i += 4) if (a.look[i + 2] < -0.5) { const q = readLook(a.look.slice(i, i + 4)); if (!far) rooms++; if (q.layer !== nLayer || q.room > 15 || q.w <= 0 || q.h <= 0 || a.uv[i / 2] > q.w + 0.02 || a.uv[i / 2 + 1] > q.h + 0.02 || a.uv[i / 2] < -0.001) bad++; }
    }
  }
  check('386. No flat dark window is left outside the city', homes.length >= 30 && board === 0 && empty === 0 && bad === 0 && rooms > 0, `${homes.length} houses, ${openings / 2} windows and doors, ${board / 3} dark boards left, ${empty} empty, ${bad} with a bad number; ${tris} triangles in all, at most ${most} for one house`);
  const same = sigs.length - new Set(sigs).size, again = homes.every(([p, o]) => JSON.stringify(dressVillage(p, o, L)) === JSON.stringify(dressVillage(p, o, L)));
  check('387. The village houses differ, and somebody lives in each', same === 0 && again && asleep === 0, `${same} dressed the same, ${asleep} with every shutter closed, the same on every start: ${again}`);
}
if (fails) process.exit(1);
