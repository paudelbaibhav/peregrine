// Has this browser never held the game before? Looked at once, before anything of the game is written into it. Whoever is new begins in the Khukuri, the car of the story (car.js, story/play.js).
// ?story=off in the address: the game without its story, nothing asked (the tests and the tools play it that way)
export const askedFor = typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search).get('story') : null;
const PLAYED = ['peregrine.settings', 'peregrine.garage', 'peregrine.wallet', 'peregrine.story', 'peregrine.story2', 'peregrine.paint'];      // whoever drove, chose or earned anything has one of these
export const newHere = (() => { try { return askedFor !== 'off' && typeof document !== 'undefined' && !PLAYED.some((k) => localStorage.getItem(k) != null); } catch { return false; } })(), FIRST_CAR = 'khukuri';
