// Has this browser never held the game before? Looked at once, before anything of the game is written into it. Whoever is new begins in the grandfather's Khukuri, and the story starts by itself (car.js, story/play.js).
// ?story=off in the address: the game without its story, nothing asked (the tests and the tools play it that way)
export const askedFor = typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search).get('story') : null;
const PLAYED = ['peregrine.settings', 'peregrine.garage', 'peregrine.wallet', 'peregrine.story', 'peregrine.paint'];      // whoever drove, chose or earned anything has one of these
export const newHere = (() => { try { return askedFor !== 'off' && typeof document !== 'undefined' && !PLAYED.some((k) => localStorage.getItem(k) != null); } catch { return false; } })(), FIRST_CAR = 'khukuri';
