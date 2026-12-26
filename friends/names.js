// The drivers' names (Dec 26): picked from a list, never typed, so nobody can write something to a stranger and nobody gives away who they are. Lakes, peaks, rivers, birds and places of Nepal.
export const NAMES = ['Himal', 'Danphe', 'Gurans', 'Koshi', 'Tilicho', 'Phewa', 'Rara', 'Trishuli', 'Mustang', 'Manang', 'Dolpa', 'Langtang', 'Ilam', 'Chitwan', 'Gokyo', 'Bandipur', 'Nagarkot', 'Jomsom', 'Pokhara', 'Bardia', 'Dhading', 'Machhapuchhre', 'Sagar', 'Toofan'];
const KEY = 'peregrine.name';
export const nameOf = (i) => NAMES[i] || NAMES[0];
export const isName = (i) => Number.isInteger(i) && i >= 0 && i < NAMES.length;
// the one this browser had before, or any
export function keptName(store = () => localStorage) { try { const i = +store().getItem(KEY); if (store().getItem(KEY) != null && isName(i)) return i; } catch { /* storage blocked */ } return Math.floor(Math.random() * NAMES.length); }
export function keepName(i, store = () => localStorage) { try { store().setItem(KEY, String(i)); } catch { /* storage blocked */ } }
// the first one from `i` on that nobody in the room has
export function freeName(i, taken) { for (let k = 0; k < NAMES.length; k++) { const j = (i + k) % NAMES.length; if (!taken.includes(j)) return j; } return i; }

// a room's name: eight letters and numbers that cannot be guessed, none of them easily taken for another
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const ROOM = /^[a-hjkmnp-z2-9]{8}$/;
export const newRoom = (rnd = (n) => crypto.getRandomValues(new Uint8Array(n))) => { let s = ''; while (s.length < 8) for (const b of rnd(16)) if (b < 248 && s.length < 8) s += LETTERS[b % 31]; return s; };
