// The loading screen (Dec 22): when something fails while the game loads, it says so instead of "Loading the car..." for good
// (the small script in index.html), and a browser that blocks the page's storage doesn't stop the game (minimap.js).
import fs from 'node:fs';
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), src = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
const page = (gone = false) => {
  const on = {}, small = { textContent: '' }, el = { dataset: {}, innerHTML: 'Loading the car', querySelector: () => small }, win = {};
  new Function('document', 'addEventListener', 'window', src)({ getElementById: (id) => (id === 'loading' && !gone ? el : null) }, (t, f) => { on[t] = f; }, win);
  return { on, small, el, win };
};
{
  const a = page(); a.on.unhandledrejection({ reason: new Error('road/tex/asphalt.webp: 404') });
  const b = page(); b.on.error({ target: b.win, message: 'SyntaxError' });
  const c = page(); c.on.error({ target: { tagName: 'SCRIPT', src: 'http://localhost/main.js' } });
  check('a failed load is said on the screen, with what failed', [a, b, c].every((p) => /could not finish loading/.test(p.el.innerHTML)) && /404/.test(a.small.textContent) && /Syntax/.test(b.small.textContent) && /main\.js/.test(c.small.textContent),
    `"${a.small.textContent}", "${b.small.textContent}", "${c.small.textContent}"`);
  const d = page(); d.on.error({ target: { tagName: 'IMG' } }); const e = page(true); e.on.unhandledrejection({ reason: new Error('late') });
  check('a missing picture on the page or an error once the game runs changes nothing', d.el.innerHTML === 'Loading the car', 'left alone');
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
