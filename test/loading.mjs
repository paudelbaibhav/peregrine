// The loading screen (Dec 22): when something fails while the game loads, it says so instead of "Loading the car..." for good
// (the small script in index.html), and a browser that blocks the page's storage doesn't stop the game (minimap.js).
import fs from 'node:fs';
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), src = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
// a browser of its own: the page's storage, its loading text, and a service worker if the test wants one. waits: what setTimeout was given
const page = ({ gone = false, store = {}, sw = null, blocked = false, server = true, host = 'localhost' } = {}) => {
  const on = {}, small = { textContent: '' }, text = { textContent: '' }, el = { dataset: {}, innerHTML: 'Loading the car', querySelector: () => small }, win = {}, p = { on, small, text, el, win, store, reloads: 0, started: [], waits: [] };
  const ss = { getItem: (k) => { if (blocked) throw new Error('blocked'); return store[k] ?? null; }, setItem: (k, v) => { if (blocked) throw new Error('blocked'); store[k] = String(v); } };
  new Function('document', 'addEventListener', 'window', 'sessionStorage', 'location', 'navigator', 'setTimeout', 'fetch', src)({ getElementById: (id) => (gone ? null : id === 'loading' ? el : id === 'loadtext' ? text : null), createElement: () => ({}), body: { append: (s) => p.started.push(s) } },
    (t, f) => { on[t] = f; }, win, ss, { hostname: host, reload: () => { p.reloads++; } }, sw ? { serviceWorker: sw } : {}, (f, ms) => { p.waits.push([f, ms]); return 0; }, async () => { if (!server) throw new TypeError('Failed to fetch'); });
  p.wait = async () => { for (const [f] of p.waits.splice(0)) f(); await new Promise((r) => setTimeout(r, 5)); }; return p;
};
const SCRIPT = { target: { tagName: 'SCRIPT', src: 'http://localhost/main.js' } }, FAILED = /could not finish loading/;
{
  const a = page(); a.on.error({ target: a.win, message: 'SyntaxError' }); await a.wait();
  check('an error in the game itself is said at once, never tried again', FAILED.test(a.el.innerHTML) && a.small.textContent === 'SyntaxError' && a.reloads === 0, `"${a.small.textContent}"`);
  const store = {}, seen = []; let p; for (let i = 0; i < 6; i++) { p = page({ store }); await p.on.DOMContentLoaded(); p.on.error(SCRIPT); p.on.unhandledrejection({ reason: new Error('Failed to fetch') }); await p.wait(); seen.push(p.reloads); if (!p.reloads) break; }
  check('a file that stays away: the page loads again by itself three times, then says it, with what to do', seen.join() === '1,1,1,0' && FAILED.test(p.el.innerHTML) && /serve\.py/.test(p.el.innerHTML) && /main\.js/.test(p.small.textContent), `loaded again ${seen.join(', ')}; "${p.small.textContent}"`);
  const w = page({ blocked: true, host: 'peregrine.example' }); w.on.error(SCRIPT); await w.wait(); check('online it speaks of the internet connection, not of our own server', FAILED.test(w.el.innerHTML) && /internet/.test(w.el.innerHTML) && !/serve\.py/.test(w.el.innerHTML));
  const q = page({ store }); q.on.error(SCRIPT); await q.wait(); check('reloaded by hand after that it tries again', q.reloads === 1 && !FAILED.test(q.el.innerHTML), q.text.textContent);
  const r = page(); r.on.unhandledrejection({ reason: new TypeError('Failed to fetch') }); r.on.error(SCRIPT); r.on.error(SCRIPT); await r.wait(); check('many failures of one load are one new try', r.reloads === 1, '1');
  const b = page({ blocked: true }); b.on.error(SCRIPT); await b.wait(); check('with the page\'s storage blocked it can\'t count, so it says it and never goes round', b.reloads === 0 && FAILED.test(b.el.innerHTML), 'said');
  const x = page({ server: false }); x.on.error(SCRIPT); await x.wait(); check('with the server gone the page stays and says so', x.reloads === 0 && /doesn't answer/.test(x.small.textContent), `"${x.small.textContent}"`);
  const d = page(); d.on.error({ target: { tagName: 'IMG' } }); const e = page({ gone: true }); e.on.unhandledrejection({ reason: new Error('Failed to fetch late') }); await e.wait();
  check('a missing picture on the page or an error once the game runs changes nothing', d.el.innerHTML === 'Loading the car' && e.reloads === 0 && !e.waits.length, 'left alone');
}
{ // another project's service worker on the same address
  let off = 0; const store = {}, sw = { controller: {}, getRegistration: async () => ({ unregister: async () => { off++; return true; } }) };
  const a = page({ store, sw }); await a.on.DOMContentLoaded(); const first = [off, a.reloads, a.started.length];
  const b = page({ store, sw }); await b.on.DOMContentLoaded();
  check('a service worker that controls the page is taken off and the page loads again, once, before main.js is asked for', first.join() === '1,1,0' && off === 1 && b.reloads === 0 && b.started.length === 1, `then main.js: ${b.started[0].src}`);
  const c = page({ sw: { controller: null, getRegistration: async () => { off++; } } }); await c.on.DOMContentLoaded(); const d = page(); await d.on.DOMContentLoaded(); const e = page({ sw: { controller: {}, getRegistration: async () => { throw new Error('no'); } } }); await e.on.DOMContentLoaded();
  check('without one, or where it can\'t be taken off, the game just loads', off === 1 && [c, d, e].every((p) => p.started.length === 1 && p.started[0].type === 'module' && p.reloads === 0), '3 ways');
}
{
  const { createMiniMap } = await import('../minimap.js'), { makeTrack } = await import('../track.js');
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} }; globalThis.devicePixelRatio = 1;
  const canvas = { style: {}, getContext: () => ctx }; globalThis.document = { createElement: () => canvas, getElementById: () => canvas, body: { appendChild() {} } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage blocked'); } });
  let m = null, why = ''; try { m = createMiniMap(makeTrack(), 150); m.toggle(); m.toggle(); m.draw({ x: 0, y: 0, yaw: 0, vx: 10 }, 0, 0.016); } catch (e) { why = e.message; }
  check('the mini map works with the page\'s storage blocked', !!m && m.on && !why, why || 'on, and switches');
}
process.exit(fails ? 1 : 0);
