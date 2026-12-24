// The car on the garage's ring that is looked at and not driven (Dec 24: "I cannot even preview the car at the garage"). Plain logic, no picture: which car
// is wanted, which one is being fetched and which one stands ready. main.js brings the three things that need the game:
//   open(id, signal)          its file and its numbers
//   dress(id, files, wanted)  puts it together, ready to be drawn; wanted(): false once the player has gone on to another one (then it may give up: null)
//   drop(car)                 lets go of all it had on the graphics card
//   changed()                 something the page shows is different now
// Turning quickly through twenty cars fetches only the one the player rests on, never two at a time, and at most one more car than the one that is driven is kept.
// test/controls.mjs
export const REST = 220;      // ms on a car before it is fetched
export function createGuest({ open, dress, drop, changed = () => {}, rest = REST, later = setTimeout, never = clearTimeout }) {
  let want = null, busy = null, here = null, failed = null, timer = null;
  async function bring() {
    timer = null; if (busy || !want || failed === want || (here && here.id === want)) return;
    const id = want, call = new AbortController(), wanted = () => want === id; busy = { id, call }; let car = null;
    try { const files = await open(id, call.signal); if (wanted()) car = await dress(id, files, wanted); }
    catch (e) { if (wanted()) { failed = id; console.warn(`the ${id} could not be shown:`, e); } }
    busy = null;
    if (car && !wanted()) { drop(car); car = null; }
    if (car) { const old = here; here = { id, car }; changed(); if (old) drop(old.car); return; }      // (the old one goes only now: what both are drawn with is not made twice)
    changed(); if (want && !timer) bring();
  }
  return {
    // id: the car the page is on; null: none, and nothing is kept (the garage is left)
    look(id) {
      if (id === want) return; want = id; failed = null; if (timer) { never(timer); timer = null; } if (busy && busy.id !== id) busy.call.abort();
      if (id && !(here && here.id === id)) timer = later(bring, rest); changed();
    },
    clear() { const had = want || here, old = here; want = here = failed = null; if (timer) { never(timer); timer = null; } if (busy) busy.call.abort(); if (had) changed(); if (old) drop(old.car); },
    get want() { return want; },
    get car() { return here && here.id === want ? here.car : null; },      // what stands on the ring; null: the driven car, or nothing yet
    get coming() { return !!want && !(here && here.id === want) && failed !== want; }, get failed() { return !!want && failed === want; },
  };
}
