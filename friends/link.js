// The line to the room (Dec 26): a WebSocket to a small server that passes every player's news on to the others and does nothing else (serve.py on this computer, tools/rooms/room.js on Cloudflare). It also gives everybody
// the same clock: `now()` is the room's time in seconds, set by asking a few times and trusting the quickest answers. A line that breaks is taken up again by itself.
//   from the server: text {"you": n} your place, {"here": [n, ...]} who is there, {"came": n}, {"left": n}, `t<yours>|<its clock, ms>` an answer about the time, `<n>|<text>` what player n said; bytes: n, then n's news
export const LINK = { ask: 2, first: 8, quiet: 7, again: [1, 2, 4, 8], slew: 0.01, full: 4003, old: 30 };      // s between two questions about the time, how many at once at the start; s without an answer until the line counts as broken; s before the next tries; s a second that the clock is moved at the most; s an answer is trusted
export function createLink({ url, on, Socket = globalThis.WebSocket, clock = () => performance.now(), timer = (f, ms) => setTimeout(f, ms) }) {
  let ws = null, state = 'off', tries = 0, offset = null, want = null, asked = 0, count = 0, waits = 0, samples = [], life = 0, everOpen = false;
  const set = (s, why = '') => { if (s === state) return; state = s; on.state(s, why); };
  function best(at) { samples = samples.filter((q) => at - q.at < LINK.old * 1000).slice(-24); const least = Math.min(...samples.map((q) => q.trip)), good = samples.filter((q) => q.trip <= least + 6).map((q) => q.offset).sort((a, b) => a - b); return good[good.length >> 1]; }
  function open() {
    const mine = ++life; let w; count = 0; samples = []; waits = clock(); set(everOpen ? 'again' : 'opening'); try { w = new Socket(url()); } catch { return broken(mine); }
    ws = w; w.binaryType = 'arraybuffer'; w.onopen = () => { if (mine !== life) return w.close(); for (let i = 0; i < 3; i++) ask(); };
    w.onclose = (e) => { if (mine === life) (e && e.code === LINK.full ? stop('full') : broken(mine)); }; w.onerror = () => {};
    w.onmessage = (e) => {
      if (mine !== life) return; waits = 0; if (typeof e.data !== 'string') { const u = new Uint8Array(e.data); if (u.length > 1) on.news(u[0], u.subarray(1)); return; } const s = e.data;
      if (s[0] === 't') { const [a, b] = s.slice(1).split('|').map(Number), at = clock(); if (Number.isFinite(a) && Number.isFinite(b)) { samples.push({ at, trip: at - a, offset: b - (a + at) / 2 }); want = best(at); if (++count < LINK.first) ask(); if (count === 4 || (count > 4 && Math.abs(want - offset) > 250)) { offset = want; } if (count === 4) { tries = 0; everOpen = true; set('open'); } } return; }
      const bar = s.indexOf('|'); if (bar > 0 && bar < 4) return on.said(+s.slice(0, bar), s.slice(bar + 1)); try { const o = JSON.parse(s); if ('you' in o) on.you(o.you, o.here || []); else if ('came' in o) on.came(o.came); else if ('left' in o) on.left(o.left); } catch { /* not ours */ }
    };
  }
  function ask() { asked = clock(); if (!waits) waits = asked; if (ws && ws.readyState === 1) ws.send(`t${clock().toFixed(2)}`); }
  function broken(mine) { if (mine !== life) return; const w = ws; ws = null; life++; if (w && w.readyState < 2) try { w.close(); } catch { /* gone */ } if (!everOpen && tries >= 2) return stop('none'); set(everOpen ? 'again' : 'opening'); const next = life; timer(() => { if (next === life && state !== 'off') open(); }, LINK.again[Math.min(tries++, LINK.again.length - 1)] * 1000); }
  function stop(why = '') { life++; const w = ws; ws = null; everOpen = false; tries = 0; if (w) try { w.close(1000); } catch { /* gone */ } set('off', why); }
  return { get state() { return state; }, get ready() { return state === 'open'; }, get trip() { return samples.length ? Math.min(...samples.map((q) => q.trip)) : null; },
    start() { if (state === 'off') { tries = 0; everOpen = false; open(); } }, stop, send(d) { if (state === 'open' && ws && ws.readyState === 1) { ws.send(d); return true; } return false; },
    // s on the room's clock at `at` (ms, of performance.now); offset moves gently, so that no car ever jumps by it
    now: (at = clock()) => (at + (offset || 0)) / 1000,
    // now and then (once a picture, or once a second out of sight): dt s
    tick(dt) { if (state !== 'open' && state !== 'opening') return; const at = clock(); if (ws && waits && at - waits > LINK.quiet * 1000) return broken(life);      // (a page out of sight asks seldom: what counts is how long no answer comes)
      if (state !== 'open') return; if (at - asked > LINK.ask * 1000) ask(); if (offset != null && want != null) offset += Math.max(-LINK.slew * dt * 1000, Math.min(LINK.slew * dt * 1000, want - offset)); } };
}
