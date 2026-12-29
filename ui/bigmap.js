// The big map (M): the whole world from above, where you are on it, and every place there is something to do. It is a page of the menu like the others (ui/menu.js: its rows, keys, mouse and controller),
// with a picture of its own under it, drawn on a plain 2D canvas and only when something on it moved: time stands still and nothing of the 3D world is drawn meanwhile.
// The land is a picture made beforehand from the game's own data (tools/worlds/make_map.mjs) and asked for when the map is first opened; a world without one shows its road alone.
//   places: [{ id, kind, title, x, y (metres), line?: [{ x, y }] the way it leads, end?: true (a finish of its own) }]: one pin each, numbered as in the list beside it.
//   KINDS: what sort of thing a place is. The map shows one list at a time, so that it never gets crowded: a class of missions, the time laps, or the tracks of the wide land (routes.js) (TABS; left and right, or a click).
// Plain maths first (test/bigmap.mjs), then the canvas.
import { esc, rowsHtml } from './menu.js';
import { netPaths } from '../minimap.js';
import { createNames, roadGrid, meet } from './mapnames.js';
import { MEDALS, fmtTarget } from '../runs.js';
import { fmtLap } from '../laps.js';
import { logoHtml, createPinLogos } from './missionlogos.js';
export const KINDS = [{ id: 'mission', title: 'Missions' }, { id: 'lap', title: 'Time laps' }, { id: 'track', title: 'Tracks' }];
export const TABS = [{ id: 'story', title: 'Story', kind: 'story' }, { id: 'A', title: 'A', kind: 'mission' }, { id: 'B', title: 'B', kind: 'mission' }, { id: 'C', title: 'C', kind: 'mission' }, { id: 'laps', title: 'Time laps', kind: 'lap' }, { id: 'tracks', title: 'Tracks', kind: 'track' }];
export const VIEW = { panel: 440, edge: 70, closest: 2.4, furthest: 0.7, wheel: 0.0014, pin: 15, reach: 22, page: '#1b2326', ease: 9 };      // closest: px a metre; furthest: of the zoom that shows everything; reach: px round a pin that still count as on it

// the room beside the list, and the view that shows all of the box in it: { x, y (the metres in the middle of the room), k (px a metre) }
export const roomFor = (w, h) => { const left = Math.min(w * 0.07 + VIEW.panel, w * 0.5); return { x: left, y: 0, w: w - left, h }; };
export function fitView(box, w, h) { const r = roomFor(w, h), e = Math.min(VIEW.edge, r.w * 0.12, r.h * 0.12); return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, k: Math.min((r.w - 2 * e) / (box.x1 - box.x0), (r.h - 2 * e) / (box.y1 - box.y0)) }; }
export const toScreen = (v, w, h, x, y) => { const r = roomFor(w, h); return { x: r.x + r.w / 2 + (x - v.x) * v.k, y: r.y + r.h / 2 - (y - v.y) * v.k }; };
export const toWorld = (v, w, h, px, py) => { const r = roomFor(w, h); return { x: v.x + (px - r.x - r.w / 2) / v.k, y: v.y - (py - r.y - r.h / 2) / v.k }; };
// closer or further with the spot under the pointer staying where it is; never so far that the world is lost
export function zoomAt(v, w, h, px, py, by, least) { const a = toWorld(v, w, h, px, py), k = Math.max(least * VIEW.furthest, Math.min(VIEW.closest, v.k * by)), n = { ...v, k }, b = toWorld(n, w, h, px, py); return { x: v.x + a.x - b.x, y: v.y + a.y - b.y, k }; }
export const keepIn = (v, box) => ({ ...v, x: Math.max(box.x0, Math.min(box.x1, v.x)), y: Math.max(box.y0, Math.min(box.y1, v.y)) });
export const boxOf = (P) => P.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
// the pin under the pointer (the nearest one, if any is near enough): its place in the list, or -1
export function pinAt(places, v, w, h, px, py) { let best = -1, d = VIEW.reach; places.forEach((p, i) => { const s = toScreen(v, w, h, p.x, p.y), e = Math.hypot(s.x - px, s.y - VIEW.pin - 9 - py); if (e < d) { d = e; best = i; } }); return best; }
// how long the bar of the scale is: a round number of metres, about 120 px
export function scaleBar(k) { const m = 120 / k, p = 10 ** Math.floor(Math.log10(m)), n = [5, 2, 1].find((x) => x * p <= m) * p; return { m: n, px: n * k, text: n >= 1000 ? `${n / 1000} km` : `${n} m` }; }
// what can be timed (runs.js) as places: the pin on its start line, the road to its finish
export function runPlaces(runs, points, L) { const n = points.length, at = (s) => points[((Math.round(s * n / L) % n) + n) % n]; return runs.map((r) => { if (r.route) { const P = r.route.points, line = P.filter((_, i) => i % 6 === 0 || i === P.length - 1); return { id: r.id, kind: 'track', title: r.title, x: P[0].x, y: P[0].y, line, end: true }; } const whole = r.len >= L - 1e-6, line = []; for (let m = 0; m < r.len; m += 6) line.push(at(r.from + m)); line.push(at(r.from + r.len)); const p = at(r.from); return { id: r.id, kind: 'lap', title: r.title, x: p.x, y: p.y, line, end: !whole }; }); }

// the missions (missions.js) of a class as places: the pin on the box where one starts, the road to where it ends (wayfind.js), or round the lap
export function missionPlaces(list, cls, points, L) {
  const n = points.length, at = (s) => points[((Math.round(s * n / L) % n) + n) % n];
  return list.map((m) => {
    if (m.way) { const P = m.way.points, e = m.to && m.to[cls], line = P.filter((_, i) => i % 6 === 0 || i === P.length - 1); if (m.to) { line[0] = m.box; line.push(e); } return { id: `${m.id}.${cls}`, kind: 'mission', logo: m.id, title: m.title, x: m.box.x, y: m.box.y, line, end: true }; }
    const end = m.to && m.to[cls], ahead = end ? (((end.s - m.box.s) % L) + L) % L : L, back = end && ahead > L / 2, far = back ? L - ahead : ahead, line = [m.to ? { x: m.box.x, y: m.box.y } : at(m.start.s)]; for (let q = 6; q < far; q += 6) line.push(at((m.to ? m.box.s : m.start.s) + (back ? -q : q)));
    line.push(end ? { x: end.x, y: end.y } : at(m.start.s)); return { id: `${m.id}.${cls}`, kind: 'mission', logo: m.id, title: m.title, x: m.box.x, y: m.box.y, line, end: !!end };
  });
}

// ---------- the list beside it. rows: as every page's; a row of a place has `place` { n, km, best (s or null), won (its medal, -1 none), medals ([s, s, s] or null) }; a mission's `place`: { kind, n, logo (its id, ui/missionlogos.js), best ('Rs 7,000' or null), won, about (html) }. tab: the list that shows (TABS); shut: the tabs of classes that are not open yet
export function mapHtml(rows, at, { where = '', foot = '', tab = '', tabs = TABS, shut = [] } = {}) {
  const r = rows[at], p = r && r.place, dot = (k, more = '') => `<i class="medal ${MEDALS[k]}${more}"></i>`, item = (x, i) => `<button role="menuitem" data-i="${i}"${i === at ? ' aria-current="true"' : ''} class="place${i === at ? ' at' : ''}">${(x.place.logo && logoHtml(x.place.logo, true)) || `<i class="n">${x.place.n}</i>`}<span>${esc(x.label)}${x.place.km ? `<small>${esc(x.place.km)}</small>` : ''}</span><span class="v">${x.place.won >= 0 ? dot(x.place.won) : ''}<em>${x.place.best == null ? '' : typeof x.place.best === 'string' ? esc(x.place.best) : fmtLap(x.place.best)}</em></span></button>`;
  const others = rows.map((x, i) => [x, i]).filter(([x]) => !x.place);
  return `<div class="side"><h2>Map</h2><p class="where">${esc(where)}</p>${tab ? `<div class="tabs">${tabs.some((x) => x.kind === 'mission') && !tabs.some((x) => x.kind === 'story') ? '<span>Missions</span>' : ''}${tabs.map((x) => `<button data-tab="${x.id}" class="${[x.id === tab ? 'on' : '', shut.includes(x.id) ? 'shut' : ''].filter(Boolean).join(' ')}"${x.id === tab ? ' aria-current="true"' : ''}>${esc(x.title)}</button>`).join('')}</div>` : ''}${KINDS.map((k) => { const mine = rows.map((x, i) => [x, i]).filter(([x]) => x.place && x.place.kind === k.id); return mine.length ? `${tab ? '' : `<h3>${esc(k.title)}</h3>`}<div class="rows${mine.length > 10 ? ' long' : ''}" role="menu">${mine.map(([x, i]) => item(x, i)).join('')}</div>` : ''; }).join('')}
<div class="about">${p && p.about ? p.about : p ? `${p.medals ? `<p class="aims">${p.medals.map((t, k) => `<span>${dot(k, k <= p.won ? '' : ' open')}${fmtTarget(t)}</span>`).join('')}</p>` : ''}${p.line ? `<p>${esc(p.line)}</p>` : ''}<p>The car goes to the start line, then 3, 2, 1. After the finish you drive on freely.</p>` : `<p>${esc((r && r.note) || '')}</p>`}</div>
${others.length ? rowsHtml(others.map(([x]) => x), others.findIndex(([, i]) => i === at)).replace(/data-i="(\d+)"/g, (_, i) => `data-i="${others[+i][1]}"`) : ''}${foot}</div>`;
}

// The map is drawn by the processor, not by the graphics card (Dec 27, "when I open the map, it's taking a lot of time"): for a first picture on the card the browser has to build some twenty small programs of its own
// (shapes, shadows, words, the land), and M waited for them. The processor draws the whole map in a hundredth of a second, and the card stays with the 3D world. tools/measure/win/map.mjs measures it
const PLAIN = { willReadFrequently: true, alpha: false };
// ---------- the picture. points: the road; names: [[words, metres round the lap (or [road, share of its length]), metres to the left of the road, what it is worth: 1 always there, 2, 3 (ui/mapnames.js)]]; land: the address of map.webp and map.json without its ending, or null
export function createBigMap({ points, start = 0, places = [], names = [], land = null, net = null }) {
  const canvas = document.createElement('canvas'); canvas.id = 'bigmap'; canvas.style.display = 'none'; document.body.appendChild(canvas); const ctx = canvas.getContext('2d', PLAIN);
  let ways = []; const box = boxOf(net ? [...points, ...net.roads.flatMap((R) => R.points)] : points), others = netPaths(net, 3), n = points.length, road = new Path2D(); for (let i = 0; i < n; i += 3) (i ? road.lineTo(points[i].x, points[i].y) : road.moveTo(points[i].x, points[i].y)); road.closePath();
  const wayOf = (p) => { if (!p.line) return null; const w = new Path2D(); p.line.forEach((q, i) => (i ? w.lineTo(q.x, q.y) : w.moveTo(q.x, q.y))); return w; }; ways = places.map(wayOf);
  const wide = points.reduce((t, p) => t + p.width, 0) / n, roadsOf = net ? net.roads : [], spot = (s) => { if (s && s.x != null) return { ...s, heading: 0 }; if (!Array.isArray(s)) return points[Math.round(s) % n]; const R = roadsOf.find((r) => r.name === s[0]); return R && R.points[Math.round((R.points.length - 1) * s[1])]; };
  const thinned = (P) => P.filter((_, i) => i % 3 === 0 || i === P.length - 1), streets = roadsOf.map((R) => ({ text: R.title || R.name, kind: R.kind, length: R.length, wide: R.K.half * 2, points: thinned(R.points) })), all = [{ P: thinned(points) }, ...streets.map((r) => ({ P: r.points, r }))];
  const words = createNames({ places: [...names.flatMap(([text, s, left, rank]) => { const p = spot(s); return p ? [{ text, x: p.x - Math.sin(p.heading) * left, y: p.y + Math.cos(p.heading) * left, rank }] : []; }), ...(net && net.names ? net.names.filter((l) => !roadsOf.some((R) => (R.title || R.name) === l.text)).map((l) => ({ ...l, rank: l.river ? 1 : 3, water: !!l.river })) : [])], roads: streets });
  let W = 0, H = 0, dpr = 1, on = false, moved = true, view = null, want = null, dim = false, least = 1, coming = false, car = { x: 0, y: 0, yaw: 0 }, pick = 0, led = true, picture = null, meta = null, people = [], peopleAt = '';
  // (unpacked beside the page, not in the picture that first shows it)
  async function fetchLand() { if (!land || picture || meta) return; meta = {}; try { const [m, b] = await Promise.all([fetch(land + '.json').then((r) => r.json()), fetch(land + '.webp').then((r) => r.blob())]); picture = await createImageBitmap(b); meta = m; moved = true; } catch (e) { console.warn('no picture of the land', e); } }
  function size() { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); const f = fitView(box, W, H); least = f.k; moved = true; return f; }
  const at = (x, y) => toScreen(view, W, H, x, y);
  // where the words beside the picked pin stand
  const TITLE = '700 14px system-ui, "Segoe UI", sans-serif'; let youAt = null;
  function titleBox(p) { const s = at(p.x, p.y), r = VIEW.pin + 3; ctx.font = TITLE; const w = ctx.measureText(p.title).width; return { x: s.x + r + 12 + w < W - 12 ? s.x + r + 8 : s.x - r - 8 - w, y: s.y - r - 9, w }; }
  const logos = createPinLogos(() => { moved = true; });
  function pin(p, i, lit) {
    const s = at(p.x, p.y), r = lit ? VIEW.pin + 3 : VIEW.pin, cy = s.y - r - 9; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - r * 0.62, cy + r * 0.78); ctx.arc(s.x, cy, r, Math.PI * 0.72, Math.PI * 0.28); ctx.closePath();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.fillStyle = lit ? '#ffc04d' : dim ? '#a9adad' : '#f4f1ea'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = '#17130a'; ctx.stroke();
    const badge = p.logo && logos.get(p.logo, 2 * r * dpr); if (badge) { ctx.globalAlpha = dim && !lit ? 0.45 : 1; const e = lit ? 3 : 1.5; ctx.drawImage(badge, s.x - r + e, cy - r + e, 2 * (r - e), 2 * (r - e)); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = '#17130a'; ctx.font = `700 ${lit ? 18 : 15}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), s.x, cy + 1); }
    if (lit) { const { x } = titleBox(p); ctx.font = TITLE; ctx.textAlign = 'left'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(16,20,22,.88)'; ctx.strokeText(p.title, x, cy); ctx.fillStyle = '#ffc04d'; ctx.fillText(p.title, x, cy); }
  }
  function flag(q, before) {      // the finish: a chequered bar across the road
    const s = at(q.x, q.y), b = at(before.x, before.y), a = Math.atan2(s.y - b.y, s.x - b.x), c = 5; ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a); ctx.fillStyle = '#17130a'; ctx.fillRect(-c - 1.5, -3 * c - 1.5, 2 * c + 3, 6 * c + 3); ctx.fillStyle = '#fff'; for (let j = 0; j < 6; j++) ctx.fillRect(j % 2 ? 0 : -c, -3 * c + j * c, c, c); ctx.restore();
  }
  let late = 0;      // s since the picture before: names come and go softly
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = VIEW.page; ctx.fillRect(0, 0, W, H); const k = view.k;
    if (picture && meta.w) { const a = at(meta.minX, meta.minY + meta.h); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(picture, a.x, a.y, meta.w * k, meta.h * k); ctx.fillStyle = 'rgba(20,26,28,.16)'; ctx.fillRect(0, 0, W, H); }
    // the road, then the way of the place that is picked, in metres
    const o = at(0, 0); ctx.save(); ctx.transform(k, 0, 0, -k, o.x, o.y); ctx.lineJoin = ctx.lineCap = 'round'; const line = (path, w, c) => { ctx.lineWidth = w / k; ctx.strokeStyle = c; ctx.stroke(path); }, w = Math.max(5, wide * k);
    const quiet = led && places[pick] && places[pick].kind === 'track', wideOf = (q) => Math.max(q.big ? 7 : 4.5, q.wide * k); for (const q of others) line(q.path, wideOf(q) + 4, 'rgba(18,18,18,.72)'); for (const q of others) line(q.path, wideOf(q), quiet ? '#cbc7bc' : '#f1ece0');
    line(road, w + 4, 'rgba(18,18,18,.72)'); line(road, w, quiet ? '#cbc7bc' : '#f1ece0'); const way = led ? ways[pick] : null, p = led ? places[pick] : null; const thin = p && p.kind === 'track' ? Math.max(2.6, 7 * k) : w; if (way) { line(way, thin + (p.kind === 'track' ? 4 : 7), 'rgba(20,16,8,.9)'); line(way, thin + (p.kind === 'track' ? 1 : 2), '#ffb02e'); } ctx.restore();      // (a track's hairpins lie close: thinner, or they run into one)
    if (p && p.line) {      // which way round: small arrows along it
      ctx.fillStyle = '#2a1e06'; const gap = 74; let run = gap * 0.7, a = at(p.line[0].x, p.line[0].y); for (let i = 1; i < p.line.length; i++) { const b = at(p.line[i].x, p.line[i].y), d = Math.hypot(b.x - a.x, b.y - a.y); run += d; if (run >= gap && d > 0) { run = 0; const s = Math.min(6, w * 0.6 + 1.2); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x)); ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.8); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath(); ctx.fill(); ctx.restore(); } a = b; }
      if (p.end) flag(p.line.at(-1), p.line.at(-3) || p.line[0]);
    }
    // the names, where the pins, the car, the picked one's title and the roads leave room (mapnames.js)
    const box4 = (x0, y0, x1, y1) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, a: 0 }), taken = [box4(W - 72, 0, W, 72), box4(W - 180, H - 66, W, H)], me = at(car.x, car.y), grid = roadGrid(), r = roomFor(W, H);
    places.forEach((q, i) => { const s = at(q.x, q.y), R = (led && i === pick ? VIEW.pin + 3 : VIEW.pin) + 2; taken.push(box4(s.x - R, s.y - 2 * R - 9, s.x + R, s.y + 1)); }); taken.push(box4(me.x - 22, me.y - 22, me.x + 22, me.y + 22));
    if (p) { const t = titleBox(p); taken.push(box4(t.x - 3, t.y - 11, t.x + t.w + 3, t.y + 11)); if (p.end) { const e = at(p.line.at(-1).x, p.line.at(-1).y); taken.push(box4(e.x - 16, e.y - 16, e.x + 16, e.y + 16)); } }
    youAt = [[0, 32], [0, -31], [-37, 0], [37, 0]].map(([dx, dy]) => box4(me.x + dx - 14, me.y + dy - 8, me.x + dx + 14, me.y + dy + 8)).find((b) => !taken.some((q, i) => i !== 2 + places.length && meet(b, q))); if (youAt) taken.push(youAt);
    for (const q of all) { const half = (q.r ? Math.max(q.r.kind === 'highway' ? 7 : 4.5, q.r.wide * k) : w) / 2 + 1.5; let a = null; for (const m of q.P) { const s = at(m.x, m.y); if (a) { const d = Math.hypot(s.x - a.x, s.y - a.y), n = Math.ceil(d / 7); if (Math.max(s.x, a.x) > r.x - 40 && Math.min(s.x, a.x) < W + 40 && Math.max(s.y, a.y) > -40 && Math.min(s.y, a.y) < H + 40) for (let i = 1; i <= n; i++) grid.add(a.x + (s.x - a.x) * i / n, a.y + (s.y - a.y) * i / n, half); } a = s; } }
    if (way) for (let i = 1, a = at(p.line[0].x, p.line[0].y); i < p.line.length; i++) { const b = at(p.line[i].x, p.line[i].y), m = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 7); if (b.x > r.x - 40 && b.x < W + 40 && b.y > -40 && b.y < H + 40) for (let j = 1; j <= m; j++) grid.add(a.x + (b.x - a.x) * j / m, a.y + (b.y - a.y) * j / m, thin / 2 + 3); a = b; }
    coming = words.draw(ctx, { zoom: k / least + 1e-6, at, room: { x0: r.x + 6, y0: 8, x1: W - 8, y1: H - 8 }, taken, roads: grid, wideOf: (q) => Math.max(q.big ? 7 : 4.5, q.wide * k) + 4 }, late);
    places.forEach((q, i) => { if (!led || i !== pick) pin(q, i, false); }); 
    // the other players (friends.js), live: the same arrow in their car's paint, with their name
    for (const q of people) { const s = at(q.x, q.y); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 2 - q.yaw); ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8.5, 9.5); ctx.lineTo(0, 5); ctx.lineTo(-8.5, 9.5); ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(12,20,28,.85)'; ctx.stroke(); ctx.fillStyle = q.hex; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore(); ctx.font = '700 13px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,20,28,.85)'; ctx.strokeText(q.name, s.x, s.y - 24); ctx.fillStyle = '#fff'; ctx.fillText(q.name, s.x, s.y - 24); }
    // you: the car's own arrow, as on the small map
    { const s = at(car.x, car.y); ctx.save(); ctx.translate(s.x, s.y); ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fillStyle = 'rgba(63,182,255,.3)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(170,222,255,.9)'; ctx.stroke(); ctx.rotate(Math.PI / 2 - car.yaw); ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(10, 11); ctx.lineTo(0, 5.5); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fillStyle = '#3fb6ff'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
      if (youAt) { ctx.font = '700 12.5px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,20,28,.85)'; ctx.strokeText('You', youAt.x, youAt.y); ctx.fillStyle = '#d6efff'; ctx.fillText('You', youAt.x, youAt.y); } }
    if (p) pin(p, pick, true);
    // north and the scale
    const b = scaleBar(k), x = W - 28 - b.px, y = H - 30; ctx.fillStyle = 'rgba(16,20,22,.62)'; ctx.fillRect(x - 14, y - 26, b.px + 28, 42); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.lineTo(x, y + 5); ctx.lineTo(x + b.px, y + 5); ctx.lineTo(x + b.px, y - 1); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '600 13px system-ui, sans-serif'; ctx.fillText(b.text, x + b.px / 2, y - 11);
    const nx = W - 42, ny = 44; ctx.beginPath(); ctx.arc(nx, ny, 20, 0, Math.PI * 2); ctx.fillStyle = 'rgba(16,20,22,.62)'; ctx.fill(); ctx.beginPath(); ctx.moveTo(nx, ny - 15); ctx.lineTo(nx + 5, ny - 4); ctx.lineTo(nx - 5, ny - 4); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.font = '700 14px system-ui, sans-serif'; ctx.fillText('N', nx, ny + 6);
  }
  const M = {
    canvas, get places() { return places; }, get on() { return on; }, get view() { return view; }, names: words, get drawn() { return M.count; }, count: 0,
    // before it is asked for: the land and the logos are on their way while you drive, so that M shows all of it at once
    warm() { fetchLand(); logos.warm(); },
    // c: the car { x, y, yaw }
    open(c) { on = true; car = { x: c.x, y: c.y, yaw: c.yaw }; canvas.style.display = 'block'; words.fresh(); view = want = size(); fetchLand(); },
    close() { if (!on) return; on = false; people = []; peopleAt = ''; canvas.style.display = 'none'; canvas.width = canvas.height = 1; },      // (and its memory goes back)
    // another list of places. grey: they are not open yet
    show(list, grey = false) { if (grey !== dim) { dim = grey; moved = true; } if (list === places) return; places = list; ways = list.map(wayOf); pick = Math.min(pick, Math.max(0, list.length - 1)); moved = true; },
    // the other players: [{ x, y, yaw, hex, name, z }]
    people(L) { const k = L.map((q) => `${q.name}${q.hex}${(q.x * view.k).toFixed(0)},${(q.y * view.k).toFixed(0)},${q.yaw.toFixed(1)}`).join(); if (k === peopleAt) return; peopleAt = k; people = L.filter((q) => q.z != null && q.hex); moved = true; },
    // which place, and whether you are led to it: its way in gold and its pin larger
    pick(i, lead = true) { lead = !!lead; if (i !== pick || lead !== led) { pick = i; led = lead; moved = true; } }, resize() { if (on) view = want = size(); },
    zoom(px, py, by) { want = keepIn(zoomAt(want, W, H, px, py, by, least), box); }, pan(dx, dy) { want = keepIn({ ...want, x: want.x - dx / want.k, y: want.y + dy / want.k }, box); view = { ...view, x: view.x - dx / view.k, y: view.y + dy / view.k }; view = keepIn(view, box); moved = true; },
    pinAt: (px, py) => (on ? pinAt(places, view, W, H, px, py) : -1),
    frame(dt) {
      if (!on) return false; const d = Math.abs(want.x - view.x) * view.k + Math.abs(want.y - view.y) * view.k + Math.abs(Math.log(want.k / view.k)) * 400; if (d > 0.3) { const f = Math.min(1, dt * VIEW.ease); view = { x: view.x + (want.x - view.x) * f, y: view.y + (want.y - view.y) * f, k: view.k * (want.k / view.k) ** f }; moved = true; } else if (d > 0) { view = want; moved = true; }
      if (!moved && !coming) return false; moved = false; late = dt; M.count++; draw(); return true;
    },
  };
  return M;
}
