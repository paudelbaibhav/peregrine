// What the player picked in the garage, kept for the next visit: { car, setup, world }. An address option (?car= ?setup= ?world=) wins over it, and
// something picked long ago that is no longer in the lists is forgotten, never an error.
const KEY = 'peregrine.garage';
export const picked = (() => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })();
export function keepPick(o) { try { localStorage.setItem(KEY, JSON.stringify({ car: o.car, setup: o.setup, world: o.world })); return true; } catch { return false; } }
