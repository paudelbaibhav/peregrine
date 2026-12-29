// What the player chose, kept between visits in one place (localStorage 'peregrine.settings'). Only what they changed is kept, so
// a later change of the game's own start values still reaches everyone who never touched that setting.
// (The picture quality, the mini map and the sound volume kept their own places from before: guard.js, minimap.js, sound/sound.js.)
const KEY = 'peregrine.settings';
const one = (...v) => (x) => v.includes(x), bool = (x) => typeof x === 'boolean', num = (a, b) => (x) => Number.isInteger(x) && x >= a && x <= b;
export const FIELDS = { lens: one('long', 'classic'), blur: one('long', 'short', 'off'), grade: num(0, 20), shafts: bool, smooth: bool, gearbox: one('auto', 'manual', 'clutch'),
  stability: bool, easy: bool, sky: (x) => !!x && typeof x === 'object' && !Array.isArray(x), details: bool, shaking: bool, ghost: bool, run: (x) => typeof x === 'string' && /^[a-z]{1,16}$/.test(x), friendsrun: (x) => typeof x === 'string' && /^[a-z]{1,16}$/.test(x), friendslaps: one(1, 2, 3, 5), friendsrule: one('class', 'car', 'any'), full: bool, klass: one('A', 'B', 'C'), maplist: one('story', 'missions', 'laps', 'tracks'), limit: one('auto', '30', '60', 'off'), wiper: num(0, 3), fog: bool, dome: bool, windows: bool, view: (x) => typeof x === 'string' && /^[a-z]{1,16}$/.test(x) };
export const clean = (o) => { const r = {}; if (o && typeof o === 'object') for (const k in FIELDS) if (k in o && FIELDS[k](o[k])) r[k] = o[k]; return r; };

export function createSettings(store = () => localStorage) {
  let kept = {}, seen = null; try { kept = clean(JSON.parse(store().getItem(KEY))); } catch { /* storage blocked, or not ours */ }
  const save = () => { try { store().setItem(KEY, JSON.stringify(kept)); } catch { /* storage blocked */ } };
  return {
    get kept() { return { ...kept }; },
    get: (k, start) => (k in kept ? kept[k] : start),
    set(k, v) { if (!FIELDS[k] || !FIELDS[k](v) || kept[k] === v) return false; kept[k] = v; save(); return true; },
    // the game's settings as they are now, looked at often: whichever moved since the last look, by the menu, a key or a button, is kept
    watch(now) { const was = seen; seen = { ...now }; if (!was) return []; const moved = Object.keys(now).filter((k) => now[k] !== was[k]); for (const k of moved) this.set(k, now[k]); return moved; },
    clear() { kept = {}; save(); },
  };
}
