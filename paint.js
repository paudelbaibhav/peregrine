// The car's paint (Dec 24: "Start the paint"): ready colours, one mixed by the player, and always the way back to the car's first one. Only the look: nothing here
// is read by the physics, and no car's file changes. It costs nothing to draw: the car has one material for its body colour (<name>_Paint), and only its numbers change,
// so no shader, no picture and no draw is added. Stripes, trims, wheels, lamps, glass and cabin have materials of their own and keep them.
//   a paint, as it is kept: null (the first colour), the id of a ready colour, or 'own:<tone 0-355>,<strength 0-100>,<brightness 0-100>'
// Each car keeps its own, for the next visit too. ?paint=<one of these> wins for the car the page opens with. The page: ui/paintshop.js. test/paint.mjs
// hex is a shade darker than the colour looks: the game's film look lifts every colour in the sun, and a bright red or yellow would go pale (looked at on the road, Dec 24).
// metal: how much of it is metal flake (0: a plain solid paint); rough: how soft the light on it is under the clear coat
export const COLOURS = [
  { id: 'snow', title: 'Snow white', hex: '#eceeec', metal: 0, rough: 0.24 }, { id: 'silver', title: 'Silver', hex: '#b9bdc2', metal: 0.7, rough: 0.28 }, { id: 'stone', title: 'Stone grey', hex: '#5c6164', metal: 0, rough: 0.24 },
  { id: 'charcoal', title: 'Charcoal', hex: '#3a3e44', metal: 0.6, rough: 0.26 }, { id: 'night', title: 'Night black', hex: '#0a0b0d', metal: 0.1, rough: 0.2 },
  { id: 'gurans', title: 'Gurans red', hex: '#8c030d', metal: 0.3, rough: 0.22 }, { id: 'wine', title: 'Wine red', hex: '#560a18', metal: 0.5, rough: 0.22 }, { id: 'lotus', title: 'Lotus pink', hex: '#bd2f66', metal: 0.1, rough: 0.24 },
  { id: 'plum', title: 'Plum', hex: '#4a1870', metal: 0.5, rough: 0.22 }, { id: 'midnight', title: 'Midnight', hex: '#0d1c4c', metal: 0.5, rough: 0.22 },
  { id: 'phewa', title: 'Lake blue', hex: '#0850b0', metal: 0.4, rough: 0.22 }, { id: 'air', title: 'Mountain sky', hex: '#66a6d0', metal: 0, rough: 0.24 }, { id: 'tilicho', title: 'Glacier turquoise', hex: '#088f94', metal: 0.3, rough: 0.24 },
  { id: 'danphe', title: 'Danphe green', hex: '#03614e', metal: 0.5, rough: 0.22 }, { id: 'tea', title: 'Tea garden', hex: '#1d4526', metal: 0.4, rough: 0.22 }, { id: 'rice', title: 'Young rice', hex: '#5f9e08', metal: 0.25, rough: 0.22 },
  { id: 'mustard', title: 'Mustard field', hex: '#d99a00', metal: 0, rough: 0.24 }, { id: 'marigold', title: 'Marigold', hex: '#bd4700', metal: 0.25, rough: 0.24 }, { id: 'bronze', title: 'Bronze', hex: '#8f6440', metal: 0.7, rough: 0.26 }, { id: 'sand', title: 'Sand', hex: '#ab9566', metal: 0, rough: 0.26 }];

// the cars' first colours, for their cards in the garage before their models are there (test/paint.mjs holds them against the models)
export const FIRST = { sabre: '#740b17', roadster: '#0c2c66', talwar: '#a83c00', falcata: '#f0c800', degen: '#7fb3a2', nodachi: '#5a5e66', tanto: '#15161f', bowie: '#45260f', claymore: '#a9adb4', flamberge: '#0e7a80', khukuri: '#e4e4de',
  kunai: '#4a1d86', glaive: '#d8cba4', kaiken: '#d8402a', zweihander: '#46502c', spadone: '#5a0a16', naginata: '#a8562a', halberd: '#0a45c8', dirk: '#3fae1c', kodachi: '#9c8350', bodkin: '#12a8a4', broadsword: '#0b3a28' };

const c01 = (x) => Math.max(0, Math.min(1, x)), ease = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const two = (x) => Math.round(255 * c01(x)).toString(16).padStart(2, '0'), linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), curved = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
export const hexOf = (rgb) => '#' + rgb.map(two).join(''), rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// tone (0 to 360), strength and brightness (0 to 100) <-> red, green, blue as a screen has them
export function mixed(h, s, v) { const S = s / 100, V = v / 100, f = (n) => { const k = (n + h / 60) % 6; return V - V * S * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; }
export function unmixed([r, g, b]) { const v = Math.max(r, g, b), d = v - Math.min(r, g, b); return [d ? (60 * (v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360 : 0, v ? 100 * d / v : 0, 100 * v]; }

const OWN = /^own:(\d{1,3}),(\d{1,3}),(\d{1,3})$/;
export const own = (h, s, v) => `own:${((Math.round(h) % 360) + 360) % 360},${Math.round(100 * c01(s / 100))},${Math.round(100 * c01(v / 100))}`;
export const ownOf = (p) => { const m = OWN.exec(p || ''); return m && +m[1] < 360 && +m[2] <= 100 && +m[3] <= 100 ? m.slice(1).map(Number) : null; };
export const known = (p) => !!ownOf(p) || COLOURS.some((c) => c.id === p);      // (a colour that is no longer in the list is forgotten, never an error)
// what a paint looks like: { title, hex, metal, rough }, or null for the first colour. One's own: pale and bright ones are plain, or white would be grey
export function paintLook(p) { const o = ownOf(p); if (!o) return COLOURS.find((c) => c.id === p) || null; const [h, s, v] = o; return { id: p, title: 'Your own', hex: hexOf(mixed(h, s, v)), metal: 0.45 * Math.max(0.5 * ease(40, 90, s), 1 - ease(35, 80, v)), rough: 0.23 }; }

// ---------------------------------------------------------------- each car's own, kept: { <car>: { now, own } }; own: the last one mixed for it, so it is not lost behind a ready colour
const KEY = 'peregrine.paint', kept = (() => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } })();
const lent = {};      // (from the address: not kept)
export function lendPaint(car, p) { if (known(p)) lent[car] = p; }
export function unlendPaint(car) { delete lent[car]; }
const of = (car) => (kept[car] && typeof kept[car] === 'object' ? kept[car] : {});
// the colour somebody chose for it, whatever it is lent just now; null: its first one
export const ownOfCar = (car) => (known(of(car).now) ? of(car).now : null);
export const paintOf = (car) => lent[car] || (known(of(car).now) ? of(car).now : null), mixOf = (car) => (ownOf(of(car).own) ? of(car).own : null);
export function keepPaint(car, p) {
  delete lent[car]; const o = { ...of(car), now: known(p) ? p : null }; if (ownOf(p)) o.own = p; if (o.now || o.own) kept[car] = o; else delete kept[car];
  try { localStorage.setItem(KEY, JSON.stringify(kept)); return true; } catch { return false; }      // (blocked: it holds until the page is closed)
}
// the colour of a car's card and of its first swatch
export const cardColour = (car, p = paintOf(car)) => { const l = paintLook(p); return l ? l.hex : FIRST[car] || ''; };

// ---------------------------------------------------------------- on the car
// How the colour deepens where a panel turns away from the eye (carlook.js): facing it, and edge on. The first colours keep the pair they were made with; every other
// one gets its own, or a white car would turn pink at its edges.
const FACING = [0.98, 0.80, 0.80], EDGE = [0.50, 0.36, 0.40], tones = new WeakMap(), firsts = new WeakMap();
export function tonesOf(m) { let t = tones.get(m); if (!t) tones.set(m, (t = { uFacing: { value: FACING.slice() }, uEdge: { value: EDGE.slice() } })); return t; }
export function deepening(rgb, metal) { const c = rgb.map(linear), most = Math.max(...c, 1e-4), k = 0.85 - 0.35 * c01(metal / 0.45), way = (a, by) => c.map((x) => a * (1 - by + by * x / most)); return [way(0.98, 0.2), way(k, 0.28)]; }
const BODY = /_Paint(_Small|_Jamb)?$/;      // (_Jamb: the old roadster's door frames, half as bright)
// root: a car's model; p: a paint. At once, as often as you like
export function paintCar(root, p) {
  const l = paintLook(p), done = new Set();
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) {
    if (done.has(m) || !BODY.test(m.name)) continue; done.add(m); let f = firsts.get(m); if (!f) firsts.set(m, (f = { color: m.color.clone(), metalness: m.metalness, roughness: m.roughness, clearcoat: m.clearcoat, coatRough: m.clearcoatRoughness }));
    const t = tonesOf(m), coat = f.clearcoat > 0;      // (a paint with a clear coat keeps one and one without gets none: that would be another shader)
    if (!l) { m.color.copy(f.color); m.metalness = f.metalness; m.roughness = f.roughness; if (coat) { m.clearcoat = f.clearcoat; m.clearcoatRoughness = f.coatRough; } t.uFacing.value = FACING.slice(); t.uEdge.value = EDGE.slice(); continue; }
    const rgb = rgbOf(l.hex), [a, b] = deepening(rgb, l.metal), jamb = /_Jamb$/.test(m.name) ? 0.5 : 1; m.color.setRGB(...rgb.map((x) => linear(x) * jamb)); m.metalness = l.metal; m.roughness = l.rough; if (coat) { m.clearcoat = 1; m.clearcoatRoughness = 0.02; } t.uFacing.value = a; t.uEdge.value = b;
  } });
  return done.size;
}
// the first colour of a model as it stands there (however it is painted now)
export const firstOf = (root) => { let c = null; root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (/_Paint$/.test(m.name)) c = (firsts.get(m) || m).color; }); return c ? hexOf([c.r, c.g, c.b].map(curved)) : null; };
