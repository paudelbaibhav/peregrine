// The big map (ui/bigmap.js): everything on it shows at every size of window, zooming and dragging never lose the world, each time lap has its pin on its own start line, the
// list says what the book says, the picture of the land is the land the game has, and nothing is drawn while nothing moves.
//   node test/bigmap.mjs     (part of node test/all.mjs)
import fs from 'node:fs';
import { VIEW, boxOf, fitView, roomFor, toScreen, toWorld, zoomAt, keepIn, pinAt, scaleBar, runPlaces, mapHtml, createBigMap } from '../ui/bigmap.js'; import { meet } from '../ui/mapnames.js'; import { seeRow } from '../ui/menu.js';
import { makeTrack, locate } from '../track.js'; import { makeRuns } from '../runs.js'; import { WORLD } from '../world.js';
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const T = makeTrack(), P = T.points, box = boxOf(P), runs = makeRuns(WORLD, T.length), places = runPlaces(runs, P, T.length), SIZES = [[1920, 1080], [1536, 730], [1366, 657], [1280, 600], [1024, 700], [2560, 1300]];

{ // 1. the view
  const lost = [], near = []; for (const [w, h] of SIZES) { const v = fitView(box, w, h), r = roomFor(w, h); for (const p of P) { const s = toScreen(v, w, h, p.x, p.y); if (s.x < r.x + 8 || s.x > w - 8 || s.y < 8 || s.y > h - 8) lost.push(`${w} x ${h}`); } for (const p of places) if (toScreen(v, w, h, p.x, p.y).y < 45) near.push(`${w} x ${h} ${p.title}`); }
  check('the whole road shows beside the list in every window, with room for its pins', !lost.length && !near.length, [...new Set([...lost, ...near])].join(', ') || SIZES.map((s) => s.join(' x ')).join(', '));
  const [w, h] = [1536, 730], v = fitView(box, w, h), a = toWorld(v, w, h, 900, 300), z = zoomAt(v, w, h, 900, 300, 2, v.k), b = toWorld(z, w, h, 900, 300), back = toScreen(v, w, h, a.x, a.y);
  check('zooming keeps the spot under the pointer', Math.hypot(a.x - b.x, a.y - b.y) < 1e-6 && Math.hypot(back.x - 900, back.y - 300) < 1e-6 && z.k === v.k * 2, `${a.x.toFixed(0)}, ${a.y.toFixed(0)} m`);
  let q = v; for (let i = 0; i < 60; i++) q = zoomAt(q, w, h, 1500, 20, 1.3, v.k); const most = q.k; for (let i = 0; i < 90; i++) q = zoomAt(q, w, h, 10, 700, 0.8, v.k); const far = keepIn({ x: 1e6, y: -1e6, k: 1 }, box);
  check('it stops zooming at both ends, and dragging never loses the road', most === VIEW.closest && Math.abs(q.k - v.k * VIEW.furthest) < 1e-9 && far.x === box.x1 && far.y === box.y0, `${(1 / q.k).toFixed(1)} to ${(1 / most).toFixed(1)} m a pixel`);
  const bars = [0.2, 0.55, 1, 2.4].map((k) => scaleBar(k)); check('the scale is a round length that fits', bars.every((x) => x.px <= 120 && x.px > 45 && /^\d+(\.\d)? k?m$/.test(x.text)), bars.map((x) => x.text).join(', '));
}
{ // 2. the time laps on it
  const off = places.filter((p, i) => { const s = locate(T, p.x, p.y).s; return Math.abs(s - runs[i].from) > 1.5; }), end = places.slice(1).map((p, i) => { const e = p.line.at(-1), s = locate(T, e.x, e.y).s; return Math.abs((((s - runs[i + 1].from - runs[i + 1].len) % T.length) + 1.5 * T.length) % T.length - T.length / 2); });
  check('every pin stands on its start line and its way ends at its finish', !off.length && end.every((d) => d < 2) && places[0].end === false && places.slice(1).every((p) => p.end), places.map((p) => p.title).join(', '));
  const bad = []; for (const [w, h] of SIZES) { const v = fitView(box, w, h); places.forEach((p, i) => { const s = toScreen(v, w, h, p.x, p.y); if (pinAt(places, v, w, h, s.x, s.y - VIEW.pin - 9) !== i) bad.push(`${w}: ${p.title}`); }); if (pinAt(places, v, w, h, 20, 20) !== -1) bad.push(`${w}: empty land`); }
  check('the pointer finds each pin and only a pin', !bad.length, bad.join(', ') || `${places.length} pins in ${SIZES.length} windows`);
  const row = (i, best, won) => ({ label: runs[i].title, place: { kind: 'lap', n: i + 1, km: runs[i].line, best, won, medals: runs[i].medals } }), html = mapHtml([row(0, 203.25, 1), row(1, null, -1), { label: 'Stop the time lap', note: 'Drive on.' }], 0, { where: 'A <place>' });
  check('the list: number, length, best, medal and what the medals ask; a row that is no place stands apart', /3:23\.250/.test(html) && (html.match(/class="place/g) || []).length === 2 && /medal silver"/.test(html) && /medal gold open"/.test(html) && /data-i="2"[^>]*><span>Stop the time lap/.test(html) && /Time laps/.test(html) && /A &lt;place&gt;/.test(html), `${html.length} letters`);
  { // a long list: the row with the cursor is always in sight, all the way down, up again and round the end; what the hand has scrolled stays
    const n = 24, h = 33, many = mapHtml(Array.from({ length: n }, (_, i) => row(i % 2, null, -1)), 0, { tab: 'C' }), list = { clientHeight: 300, scrollTop: 0, at: 0, querySelector: () => ({ offsetTop: list.at * h, offsetHeight: h }) }, bad = []; const go = (i) => { list.at = i; const was = list.scrollTop; list.scrollTop = 0; seeRow(list, was); const y = i * h - list.scrollTop; if (y < 0 || y + h > list.clientHeight) bad.push(i); };
    for (let i = 0; i < n; i++) go(i); go(0); go(n - 1); for (let i = n - 1; i >= 0; i--) go(i); go(6); const was = list.scrollTop; go(5); seeRow(null, 0);
    check('a long list scrolls by itself and keeps the picked row in sight; a short one stays as it is', !bad.length && list.scrollTop === was && /class="rows long"/.test(many) && !/rows long/.test(html), bad.join(', ')); }
  const names = WORLD.names.filter(([, s]) => !Array.isArray(s)).map(([t, s, left]) => { const p = P[Math.round(s) % P.length], x = p.x - Math.sin(p.heading) * left, y = p.y + Math.cos(p.heading) * left; let d = 1e9; for (const q of P) d = Math.min(d, Math.hypot(q.x - x, q.y - y)); return [t, d]; });
  check('no name lies on the road', names.every(([, d]) => d > 45), names.map(([t, d]) => `${t} ${d.toFixed(0)} m`).join(', '));
}
if (T.net) { // 2b. the names (ui/mapnames.js): few and small from afar, more as one zooms in, each with room of its own
  const real = (t, px) => String(t).length * px * 0.56, S = { font: '' }, text = [], ctx = new Proxy({ measureText: (t) => ({ width: real(t, +(/(\d+(\.\d+)?)px/.exec(S.font) || [0, 12])[1]) }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { if (k === 'font') S.font = v; return true; } });
  Object.assign(globalThis, { devicePixelRatio: 1, Path2D: class { moveTo() {} lineTo() {} closePath() {} }, document: { createElement: () => ({ style: {}, getContext: () => ctx }), body: { appendChild() {} } } });
  const bad = [], few = [], shown = new Map(), counts = [], sizes = new Set(); let looked = 0;
  for (const [w, h] of [[1920, 950], [1536, 730], [1280, 600]]) { Object.assign(globalThis, { innerWidth: w, innerHeight: h }); const m = createBigMap({ points: P, places: runPlaces(makeRuns(WORLD, T.length, T), P, T.length).filter((p) => p.kind === 'track'), names: WORLD.names, net: T.net }), r = roomFor(w, h);
    const look = (x, y, by) => { m.close(); m.open({ x: P[0].x, y: P[0].y, yaw: 0 }); if (by > 1) { m.pan(-(x - m.view.x) * m.view.k, (y - m.view.y) * m.view.k); m.zoom(r.x + r.w / 2, r.h / 2, by); } for (let i = 0; i < 9 && m.frame(5); i++); looked++;
      const L = m.names.laid; for (const l of L) { shown.set(l.name.text, Math.min(by, shown.get(l.name.text) || 99)); sizes.add(l.name.px); } const B = L.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.name.px, a: l.a })); for (let i = 0; i < B.length; i++) for (let j = 0; j < i; j++) if (meet(B[i], B[j])) bad.push(`${w}, ${by} times: ${L[i].name.text} on ${L[j].name.text}`); return L; };
    const all = look(0, 0, 1); few.push(all.length); for (const by of [1, 1.6, 2.2, 3.2, 5.5, 9]) counts.push(look(-60, 220, by).length); for (const R of T.net.roads) for (const by of [2, 4, 8, 14]) { const q = R.points[R.points.length >> 1]; look(q.x, q.y, by); } }
  const never = [...T.net.roads.map((R) => R.title), ...WORLD.names.map((q) => q[0])].filter((t) => !shown.has(t)), early = T.net.roads.filter((R) => /street|alley/.test(R.kind) && shown.get(R.title) < 3);
  check('names on the map: a handful for the whole of it, and none ever lies on another', Math.max(...few) <= 11 && Math.min(...few) >= 5 && !bad.length, bad.slice(0, 4).join('; ') || `${few.join(', ')} at first, ${looked} views`);
  check('zoomed in, every road and place has its name; streets and alleys only then', !never.length && !early.length && Math.max(...sizes) <= 13, never.join(', ') || early.map((R) => R.title).join(', ') || `${shown.size} names, ${[...sizes].sort((a, b) => a - b).join(', ')} px`);
}
if (WORLD.files.map) { // 3. the picture of the land
  const root = new URL('../', import.meta.url).pathname, meta = JSON.parse(fs.readFileSync(root + WORLD.files.map + '.json')), file = fs.readFileSync(root + WORLD.files.map + '.webp'), land = JSON.parse(fs.readFileSync(root + WORLD.files.land + 'terrain.json')).bounds;
  const size = file.toString('latin1', 12, 16) === 'VP8 ' ? [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff] : [1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)];
  check('the picture covers the land the game has, undistorted, and is small', size.join() === meta.px.join() && Math.abs(meta.w / size[0] - meta.h / size[1]) < 0.01 && Math.abs(meta.minX - land.minX) < 2 && Math.abs(meta.minY + meta.h - land.maxY) < 2 && file.length < 600e3, `${size.join(' x ')}, ${(file.length / 1024).toFixed(0)} KB, fetched beside the loading`);
}
{ // 4. drawn only when something moved, and nothing left behind
  let plain = true; const calls = { n: 0, deep: 0 }, ctx = new Proxy({ measureText: () => ({ width: 80 }), save() { calls.deep++; }, restore() { calls.deep--; } }, { get: (o, k) => (k in o ? o[k] : () => { calls.n++; }), set: () => true }); let fetched = 0;
  Object.assign(globalThis, { devicePixelRatio: 1, innerWidth: 1366, innerHeight: 657, Path2D: class { moveTo() {} lineTo() {} closePath() {} }, document: { createElement: () => ({ style: {}, getContext: (k, o) => { plain &&= !!(o && o.willReadFrequently); return ctx; } }), body: { appendChild() {} } }, fetch: async () => { fetched++; return { json: async () => ({ minX: 0, minY: 0, w: 100, h: 100 }), blob: async () => ({}) }; }, createImageBitmap: async () => ({ width: 50, height: 50 }), Image: class { set src(v) { this.onload(); } } });
  const m = createBigMap({ points: P, places, names: WORLD.names, land: 'map' }), none = fetched === 0 && !m.frame(0.016); m.open({ x: P[0].x, y: P[0].y, yaw: 0 }); const first = m.frame(0.016); await new Promise((r) => setTimeout(r, 5)); const land = m.frame(0.016); let idle = 0; for (let i = 0; i < 100; i++) if (m.frame(0.016)) idle++;
  m.pick(2); const picked = m.frame(0.016), k0 = m.view.k; m.zoom(900, 300, 1.5); let n = 0; while (m.frame(0.016) && n < 500) n++; const zoomed = m.view.k / k0; m.close(); const shut = !m.on && m.canvas.width === 1 && !m.frame(0.016); m.open({ x: 0, y: 0, yaw: 0 }); await new Promise((r) => setTimeout(r, 5)); 
  check('it draws when it opens, when the land arrives, when another row is picked and while it zooms, never for nothing, and on no graphics card (the first picture there takes seconds)', none && first && land && idle === 0 && picked && n > 5 && n < 200 && Math.abs(zoomed - 1.5) < 1e-6 && shut && fetched === 2 && plain && calls.deep === 0, `${n} pictures for a turn of the wheel, ${idle} while it stands`);
}
process.exit(fails ? 1 : 0);
