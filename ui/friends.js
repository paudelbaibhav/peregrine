// The page 'Play with friends' of the menu, the names over the other cars, and what the two need of the browser (Dec 26). Who is in the room: friends.js.
export const FAR = 1500, NEAR = 5, ROW = 19;      // m: past it, and nearer than this, no name; px between two names
export const farText = (d) => (!Number.isFinite(d) ? '' : d < 995 ? `${Math.max(0, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1)} km`);
// the address that brings somebody into the room; more: { q: 'lite' } what else it says
export const linkTo = (code, at = location, more = {}) => { const q = new URLSearchParams({ ...more, room: code }); return `${at.origin}${at.pathname}?${q}`; };
export const isHere = (host) => /^(localhost|127\.|\[::1\])/.test(host);      // (an address that means this very computer)

// whoever else is there, a row each, the nearest first
export const mateRows = (F, act, titleOf) => F.list().map((p) => ({ label: p.name, value: () => (p.away ? 'in the menu' : farText(p.d)), go: () => act.go(p), note: `${titleOf(p.car)}. ${p.at ? 'Pick it to go there: you stand on the road behind them' : 'Not on the road yet'}` }));
// F: friends.js; act: { start, leave, go(p), copy, second }; titleOf(car id); host: the page's
export function friendRows(F, act, titleOf, host = location.host) {
  const name = { label: 'Your name', value: () => F.nameNow, change: (by) => F.rename(by), note: 'What the others see over your car' }, here = isHere(host);
  if (!F.on) return [{ label: 'Start a room', go: act.start, now: true, note: F.off === 'none' ? 'The room cannot be reached. On your own computer the game has to run with: python serve.py' : F.off === 'full' ? 'That room had 8 players already, which is the most' : 'You get a link to send. Up to 8 drive together in the open world, in any car, and race each other. The missions and the time laps rest meanwhile' }, name];
  if (F.state !== 'open') return [{ label: F.state === 'again' ? 'Connection lost' : 'Looking for the room', value: () => 'Trying', note: 'It goes on by itself as soon as the line is there' }, { label: 'Leave the room', go: act.leave, note: 'You drive on alone from here' }];
  const list = mateRows(F, act, titleOf), race = act.race ? act.race() : []; return [...race, ...(!race.length && list.length ? [{ label: 'Race each other', page: 'race', note: 'One of the 14 tracks, the same start for all, and who is where all the way' }] : []), ...list,
    { label: 'Copy the link', go: act.copy, now: !list.length, note: here ? 'It opens the game in this room, on this computer only. For friends elsewhere the game has to be online first' : 'Whoever opens it comes into this room. No account is needed' },
    ...(here ? [{ label: 'Open a second window', go: act.second, note: 'A second player on this computer, on the lightest picture. Put the two windows side by side' }] : []),
    name, { label: 'Leave the room', go: act.leave, note: 'You drive on alone from here' }];
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard for this page: the old way */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed either */ } t.remove(); return ok;
}

// ---------- the names over the cars: a line of plain text each, moved with the picture. spot(x, y, z, out): where that is on the screen { x, y, d (m from the eye), front }
export function createNames(spot) {
  const box = document.createElement('div'); box.id = 'names'; const map = document.getElementById('minimap'); if (map) map.before(box); else document.body.appendChild(box); const tags = [], at = { x: 0, y: 0, d: 0, front: false };
  return { box,
    // L: friends.js pictures(); on: false hides them all
    draw(L, on) {
      let n = 0; const seen = on ? L.filter((C) => C.z != null && C.show >= 0.05).map((C) => { spot(C.x, C.y, C.z + 1.75 + 0.35 * Math.min(1, C.v / 40), at); return { C, ...at }; }).filter((q) => q.front && q.d <= FAR && q.d >= NEAR).sort((a, b) => a.d - b.d) : [], taken = [];
      for (const q of seen) {
        const C = q.C, t = tags[n] ??= (() => { const e = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); e.append(b, s); box.appendChild(e); return { e, b, s, name: '', far: '', shown: true }; })(), far = C.away ? 'in the menu' : q.d > 40 ? farText(q.d) : ''; n++;
        const name = C.place ? `${C.place}. ${C.name}` : C.name; if (t.name !== name) t.b.textContent = t.name = name; if (t.far !== far) t.s.textContent = t.far = far; if (!t.shown) { t.e.style.display = ''; t.shown = true; }
        // several in a row on the road: the nearest one's name at its car, the others' above it
        const half = 4.6 * name.length + 3.7 * far.length + 8; let y = q.y; for (let k = 0; k < 8 && taken.some((o) => Math.abs(o.x - q.x) < o.half + half && Math.abs(o.y - y) < ROW); k++) y = Math.min(...taken.filter((o) => Math.abs(o.x - q.x) < o.half + half && Math.abs(o.y - y) < ROW).map((o) => o.y)) - ROW; taken.push({ x: q.x, y, half });
        t.e.style.transform = `translate(${q.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; t.e.style.opacity = (C.away || q.d > 400 ? 0.7 : 1).toFixed(2);
      }
      for (let i = n; i < tags.length; i++) if (tags[i].shown) { tags[i].e.style.display = 'none'; tags[i].shown = false; }
    } };
}

// Is the game open in another window of this browser? Two of them share one graphics card, so what the frames teach about this computer (guard.js) doesn't count then
export function watchTwins(clock = () => performance.now()) {
  let heard = -1e9, line = null; try { line = new BroadcastChannel('peregrine'); } catch { return { get there() { return false; } }; }
  const me = Math.random(); line.onmessage = (e) => { if (e.data && e.data.me !== me) heard = clock(); }; const tell = () => line.postMessage({ me }); tell(); setInterval(tell, 3000); return { get there() { return clock() - heard < 9000; } };
}
