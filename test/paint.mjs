// The cars' paint (paint.js, ui/paintshop.js): only the body colour changes, on every car, the first colour comes back exactly, each car keeps its own, nothing kept wrongly
// stops the game, and the page does what its arrows, swatches and bars say.
//   node test/paint.mjs     (part of node test/all.mjs)
import fs from 'node:fs'; import { register } from 'node:module';
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true }; return n(s, c); }`));
const store = { 'peregrine.paint': '{"sabre":{"now":"phewa"},"talwar":{"now":"no such colour","own":"own:900,1,1"},"degen":7,"bowie":{"now":"own:210,80,60","own":"own:210,80,60"}}' }; let blocked = false;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { if (blocked) throw new Error('full'); store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } });
const THREE = await import('three'), P = await import('../paint.js'), S = await import('../ui/paintshop.js'), { CARS } = await import('../cars/index.js'), { carArt } = await import('../ui/art.js');
let fails = 0; const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };
const lin = (h) => P.rgbOf(h).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));

{ // 1. the colours
  const C = P.COLOURS, ids = new Set(C.map((c) => c.id)), near = []; for (const a of C) for (const b of C) if (a.id < b.id && Math.hypot(...P.rgbOf(a.hex).map((x, i) => x - P.rgbOf(b.hex)[i])) < 0.13) near.push(`${a.title}, ${b.title}`);
  check('the ready colours can be told apart, each with a name of its own', ids.size === C.length && new Set(C.map((c) => c.title)).size === C.length && C.every((c) => /^#[0-9a-f]{6}$/.test(c.hex) && c.metal >= 0 && c.metal <= 1 && c.rough > 0.1) && !near.length, near.join('; ') || `${C.length} colours`);
  const off = []; for (let h = 0; h < 360; h += 7) for (const s of [0, 30, 100]) for (const v of [5, 50, 100]) { const a = P.mixed(h, s, v), b = P.mixed(...P.unmixed(a)); if (Math.max(...a.map((x, i) => Math.abs(x - b[i]))) > 1e-9) off.push([h, s, v]); }
  check('a mixed colour is found again in its three numbers', !off.length && P.hexOf(P.mixed(0, 100, 100)) === '#ff0000' && P.hexOf(P.mixed(120, 100, 100)) === '#00ff00' && P.hexOf(P.mixed(240, 100, 100)) === '#0000ff', `${off.length} wrong`);
  check('what is no colour is none', ['own:400,1,1', 'own:1,200,1', 'own:1,1', 'x', '', null, undefined, '<b>', 'own:1,1,1"'].every((p) => !P.known(p) && P.paintLook(p) === null) && P.known('own:0,0,0') && P.own(-30, 120, -4) === 'own:330,100,0');
}
{ // 2. what is kept
  check('each car has the colour kept for it; a colour that is gone, or broken, is its first one', P.paintOf('sabre') === 'phewa' && P.paintOf('talwar') === null && P.mixOf('talwar') === null && P.paintOf('degen') === null && P.paintOf('bowie') === 'own:210,80,60' && P.paintOf('dirk') === null);
  P.keepPaint('dirk', 'own:20,50,50'); P.keepPaint('dirk', 'gurans'); const a = JSON.parse(store['peregrine.paint']); P.keepPaint('sabre', null); const b = JSON.parse(store['peregrine.paint']);
  check('a car painted is kept, the others stay; the mixed colour is not lost behind a ready one; the first colour leaves nothing behind', a.dirk.now === 'gurans' && P.mixOf('dirk') === 'own:20,50,50' && a.sabre.now === 'phewa' && !b.sabre && b.dirk.now === 'gurans' && P.paintOf('sabre') === null);
  blocked = true; const said = P.keepPaint('sabre', 'rice'); blocked = false; check('where the browser keeps nothing it still holds until the page is closed', said === false && P.paintOf('sabre') === 'rice'); P.keepPaint('sabre', null);
  P.lendPaint('kunai', 'snow'); const l = P.paintOf('kunai'); P.keepPaint('sabre', 'rice'); const c = JSON.parse(store['peregrine.paint']); P.keepPaint('kunai', null); check('a colour from the address is not kept, and picking another one ends it', l === 'snow' && !c.kunai && P.paintOf('kunai') === null); P.keepPaint('sabre', null); P.lendPaint('kunai', 'nonsense'); check('and nonsense there is no colour', P.paintOf('kunai') === null);
}
{ // 3. on every car
  const bad = [], first = [], left = [], pairs = []; let n = 0;
  for (const c of CARS) {
    const look = (await import(`../cars/${c.file}`)).LOOK, b = fs.readFileSync(new URL(look.model, root)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), car = new THREE.Group(), mats = j.materials.map((m) => {
      const p = m.pbrMetallicRoughness || {}, k = (m.extensions || {}).KHR_materials_clearcoat, q = new (k ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ name: m.name, metalness: p.metallicFactor ?? 1, roughness: p.roughnessFactor ?? 1 }); q.color.fromArray(p.baseColorFactor || [1, 1, 1]); if (k) { q.clearcoat = k.clearcoatFactor ?? 0; q.clearcoatRoughness = k.clearcoatRoughnessFactor ?? 0; } car.add(new THREE.Mesh(new THREE.BufferGeometry(), q)); return q; });
    const all = () => mats.map((m) => [m.name, ...m.color.toArray(), m.metalness, m.roughness, m.clearcoat, m.clearcoatRoughness].join()), was = all(), body = mats.filter((m) => /_Paint$/.test(m.name)); if (body.length !== 1) bad.push(`${c.id}: ${body.length} body paints`);
    if (P.firstOf(car) !== P.FIRST[c.id]) first.push(`${c.id} ${P.firstOf(car)}, not ${P.FIRST[c.id]}`);
    for (const k of [...P.COLOURS.map((x) => x.id), 'own:200,70,70', 'own:0,0,0', 'own:0,0,100']) {
      P.paintCar(car, k); n++; const now = all(), other = now.filter((x, i) => x !== was[i]).filter((x) => !/^\w+_Paint(_Small|_Jamb)?,/.test(x)); if (other.length) bad.push(`${c.id} ${k}: ${other[0]}`);
      const want = lin(P.paintLook(k).hex); if (Math.max(...body[0].color.toArray().map((x, i) => Math.abs(x - want[i]))) > 1e-6) bad.push(`${c.id} ${k}: another colour`); if (mats.some((m, i) => (m.clearcoat > 0) !== (Number(was[i].split(',')[6]) > 0))) bad.push(`${c.id} ${k}: another shader`);
      if (P.firstOf(car) !== P.FIRST[c.id]) bad.push(`${c.id} ${k}: forgets its first colour`);
    }
    P.paintCar(car, null); if (all().join() !== was.join()) left.push(c.id); const t = P.tonesOf(body[0]); pairs.push([...t.uFacing.value.toArray(), ...t.uEdge.value.toArray()].join() === '0.98,0.8,0.8,0.5,0.36,0.4');
  }
  check('the colour goes on the body and on nothing else, on every car: no stripe, trim, wheel, lamp or glass takes it, and no shader changes', !bad.length, bad.slice(0, 4).join('; ') || `${CARS.length} cars, ${n} paints`);
  check('the first colours on the cards are the models\' own', !first.length, first.join('; ')); check('back to its first colour is exactly the car as it came', !left.length && pairs.every(Boolean), left.join(', '));
}
{ // 4. how a colour deepens where the panel turns away
  const [w0, w1] = P.deepening([1, 1, 1], 0), [r0, r1] = P.deepening(P.rgbOf(P.FIRST.sabre), 0.6), even = (v) => Math.max(...v) - Math.min(...v) < 1e-6, close = (a, b, by) => a.every((x, i) => Math.abs(x - b[i]) < by);
  check('white and grey stay without a tint at every angle, red keeps the look it was made with', even(w0) && even(w1) && w1[0] > 0.8 && P.COLOURS.filter((c) => ['snow', 'silver', 'stone', 'charcoal'].includes(c.id)).every((c) => P.deepening(P.rgbOf(c.hex), c.metal).every((v) => Math.max(...v) - Math.min(...v) < 0.09)) && close(r0, [0.98, 0.8, 0.8], 0.02) && close(r1, [0.5, 0.36, 0.4], 0.05), `white ${w1.map((x) => x.toFixed(2)).join(' ')}, red ${r1.map((x) => x.toFixed(2)).join(' ')}`);
}
{ // 5. the page
  let at = 0, puts = 0; const id = 'halberd', put = (p) => { puts++; P.keepPaint(id, p); }, rows = () => S.paintRows(id, put, () => { at = -1; }), row = (n) => rows().find((r) => r.label === n), html = () => S.paintHtml(id, 'Halberd V6', rows(), at), seen = [];
  for (let i = 0; i <= P.COLOURS.length; i++) { seen.push(P.paintOf(id)); row('Colour').change(1); } check('the arrows go through every colour once and come back to the first', new Set(seen).size === P.COLOURS.length + 1 && seen[0] === null && P.paintOf(id) === null); row('Colour').change(-1); check('and the other way round', P.paintOf(id) === P.COLOURS.at(-1).id); put(null);
  const h0 = html(), sw = [...h0.matchAll(/data-paint="([^"]*)"/g)].map((m) => m[1]); check('a swatch for each, the first colour first and marked', sw.length === P.COLOURS.length + 1 && sw[0] === '' && /data-paint="" title="Its first colour" class="at"/.test(h0) && h0.includes(`background:${P.FIRST[id]}`), `${sw.length} swatches`);
  row('Tone').change(1); const t = P.ownOf(P.paintOf(id)), f = P.unmixed(P.rgbOf(P.FIRST[id])); check('mixing begins with the colour that is on the car', !!t && Math.abs(t[0] - f[0]) <= 7.5 && Math.abs(t[1] - f[1]) < 1.5 && Math.abs(t[2] - f[2]) < 1.5, `${f.map(Math.round)} to ${t}`);
  for (let i = 0; i < 80; i++) row('Tone').change(1); for (let i = 0; i < 30; i++) row('Strength').change(-1); const grey = P.ownOf(P.paintOf(id)); for (let i = 0; i < 30; i++) row('Brightness').change(-1); const black = P.ownOf(P.paintOf(id)); for (let i = 0; i < 30; i++) row('Brightness').change(1); const white = P.ownOf(P.paintOf(id)); row('Tone').change(1); const again = P.ownOf(P.paintOf(id));
  check('every bar stops at its ends, and the tone goes round', grey[1] === 0 && black[2] === 0 && white[2] === 100 && again[1] > 30 && again[0] < 360, [grey, black, white, again].join(' | '));
  P.keepPaint(id, 'own:10,0,0'); row('Tone').change(1); const lit = P.ownOf(P.paintOf(id)); check('out of black a tone can be seen', lit[1] > 30 && lit[2] > 30, String(lit)); const mix = P.paintOf(id); row('Colour').change(1); row('Colour').change(-1); check('one\'s own colour stays in the list, with a swatch', P.paintOf(id) === mix && html().includes(`data-paint="${mix}"`) && /<em>Your own<\/em>/.test(html()));
  check('a mix can be set along the bar', P.ownOf(S.mixTo(id, 'tone', 0.5))[0] === 180 && P.ownOf(S.mixTo(id, 'strength', 1))[1] === 100 && P.ownOf(S.mixTo(id, 'tone', 1))[0] === 359); row('Back to its first colour').go(); row('Done').go(); check('back to the first colour, and done', P.paintOf(id) === null && at === -1); at = 0;
  const r = S.paintRow(id, put); r.change(1); check('the row in the garage names the colour, turns it and leads to the page', r.page === 'paint' && r.value() === P.COLOURS[0].title && P.cardColour(id) === P.COLOURS[0].hex && carArt(CARS[0].side, P.cardColour(id)).includes(P.COLOURS[0].hex));
  // the mouse
  const on = {}, win = {}, bar = { dataset: { mix: 'tone' }, getBoundingClientRect: () => ({ left: 100, width: 200 }) }, el = { addEventListener: (k, g) => { on[k] = g; }, querySelector: () => bar }, had = globalThis.addEventListener; globalThis.addEventListener = (k, g) => { win[k] = g; }; const got = []; let there = true; S.wirePaint(el, { on: () => there, put: (p) => got.push(p), mix: (p, x) => got.push(`${p} ${x}`) }); globalThis.addEventListener = had;
  const ev = (q, x) => ({ clientX: x, preventDefault() {}, target: { closest: (k) => (k === q ? (q === '[data-mix]' ? bar : { dataset: { paint: 'rice' } }) : null) } }); on.pointerdown(ev('[data-mix]', 150)); win.pointermove({ clientX: 400 }); win.pointerup(); win.pointermove({ clientX: 120 }); on.click(ev('[data-paint]', 0)); there = false; on.click(ev('[data-paint]', 0)); on.pointerdown(ev('[data-mix]', 150));
  check('the mouse pulls along a bar and picks a swatch, and only on this page', got.join() === 'tone 0.25,tone 1,rice', got.join());
}
process.exit(fails ? 1 : 0);
