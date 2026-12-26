// How long the game takes to open, to change car and to change picture quality, in a real browser.        node win.mjs <plan> [port]
//   plan, comma separated:  fresh:<level>[:<more for the address>]   a browser that has never seen the game
//                           start:<level>[:...]   opened again in the same browser        car:<id>   another car, from the garage        quality:<name>   Settings, Picture quality
//                           shot:<name>   the game's own picture as it stands, to shots/<name>.png
//                           report:   what the player's drive report says
//   env: CHROME (the browser's file; else the one of @sparticuz/chromium), ANGLE, ND=1 (everything but the drawing itself: a computer without a graphics card draws a hundred times slower), WEB (where puppeteer-core lies)
import fs from 'node:fs'; import { createRequire } from 'node:module'; import os from 'node:os'; import path from 'node:path';
const need = createRequire((process.env.WEB || process.cwd()) + '/x.js'), m0 = await import('file://' + need.resolve('puppeteer-core')), pup = m0.default || m0;
const [, , PLAN, PORT = '8123'] = process.argv, HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), inj = fs.readFileSync(HERE + '/inject.js', 'utf8'), T0 = Date.now(), log = (...a) => console.log(`@@${((Date.now() - T0) / 1000).toFixed(0)}`, ...a), sec = (t) => (t / 1000).toFixed(1);
const exe = process.env.CHROME || await (async () => { const c = await import(need.resolve('@sparticuz/chromium')); return (c.default.default || c.default).executablePath(); })(), T = +(process.env.T || 900000), W = (ms) => new Promise((r) => setTimeout(r, ms));
const args = ['--no-sandbox', `--use-angle=${process.env.ANGLE || 'swiftshader'}`, '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-dev-shm-usage', ...(process.env.ANGLE ? [] : ['--use-gl=angle'])]; let b = null, p = null;
async function fresh() { if (b) await b.close(); p = null; b = await pup.launch({ executablePath: exe, headless: process.env.CHROME ? true : 'shell', userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'chr-')), args, defaultViewport: { width: +(process.env.VW || 640), height: +(process.env.VH || 360) }, protocolTimeout: 1500000 }); }
async function start(name, level, more = '') {
  if (p) await p.close(); p = await b.newPage(); p.on('pageerror', (e) => log('PAGEERROR', String(e).slice(0, 300))); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /warming|could not/.test(t)) log('CONSOLE', t.slice(0, 300)); });
  await p.evaluateOnNewDocument(() => { const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r((t) => { f(t); if (!window.__want || --window.__want) return; const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); window.__got = o.toDataURL('image/png'); }); });
  await p.evaluateOnNewDocument(`window.__nodraw=${+(process.env.ND || 0)};` + inj); await p.goto(`http://localhost:${PORT}/?q=${level}&adapt=off${more}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m && window.__m.done, { timeout: T, polling: 200 }).catch(() => log('TIMEOUT', name)); await say(name);
}
async function say(name) {
  const m = await p.evaluate(async () => { const g = window.__renderer && __renderer.getContext(), d = g && g.getExtension('WEBGL_debug_renderer_info'); __m.chip = g && g.getParameter(d.UNMASKED_RENDERER_WEBGL); try { const { BOOK } = await import('/engine/shaderbook.js'); if (BOOK) __m.book = { ...BOOK.st, unused: BOOK.unused().length }; } catch { /* an older game */ } return __m; });
  log(`== ${name}: ${sec(m.done || 0)} s, ${m.prog} shaders built, page busy ${sec(m.long.reduce((a, x) => a + x[1], 0))} s, ${(m.texBytes / 1e6).toFixed(0)} MB sent to the card, ${((m.tri || 0) / 1e6).toFixed(0)} million triangles in ${m.draws || 0} draws`); log('steps', m.steps.map(([n, t]) => `${n} @${sec(t)}`).join(' | '));
  log('gl', Object.entries(m.gl).sort((a, b) => b[1][1] - a[1][1]).slice(0, 7).map(([k, v]) => `${k} ${v[0]}x ${(v[1] / 1000).toFixed(2)}s`).join(', ')); if (m.book) log('book', JSON.stringify(m.book)); log('chip', m.chip);
}
const zero = () => p.evaluate(() => { const m = __m; m.long = []; m.gl = {}; m.prog = 0; m.texBytes = 0; m.t0 = performance.now(); }), read = async () => { const r = await p.evaluate(() => { const m = __m; return { s: (performance.now() - m.t0) / 1000, shaders: m.prog, busy: m.long.reduce((a, x) => a + x[1], 0) / 1000, MB: m.texBytes / 1e6 }; }); for (const k in r) r[k] = +r[k].toFixed(1); return JSON.stringify(r); };
const press = (words) => p.evaluate((w) => { const x = [...document.querySelectorAll('#menu button')].find((q) => q.textContent.includes(w)); if (x) x.click(); return !!x; }, words), shows = (words) => p.waitForFunction((w) => [...document.querySelectorAll('#menu button')].some((q) => q.textContent.includes(w)), { timeout: T, polling: 50 }, words);
const origin = () => p.evaluate(() => performance.timeOrigin).catch(() => 0);
await fresh();
for (const [i, s] of PLAN.split(',').entries()) {
  const [kind, v, more] = s.split(':');
  if (kind === 'fresh') { if (i) await fresh(); await start('first start ' + v + (more || ''), v, more); } else if (kind === 'start') await start('start again ' + v + (more || ''), v, more);
  else if (kind === 'car') {
    const o = await origin(); await zero(); await p.keyboard.press('Escape'); await shows('Change car'); await press('Change car'); await p.waitForFunction(() => document.querySelector('#menu.garage'), { timeout: T, polling: 50 });
    await p.waitForSelector(`[data-car="${v}"]`, { timeout: T }); await p.evaluate((id) => document.querySelector(`[data-car="${id}"]`).click(), v); await W(600); await p.waitForFunction(() => !document.querySelector('.ring'), { timeout: T, polling: 50 }); log(`${v} stands in the garage`, await read()); await W(1500);
    await zero(); await press('Drive'); await p.waitForFunction(() => document.getElementById('loading'), { timeout: 60000, polling: 20 }).catch(() => log('no loading picture')); await p.waitForFunction(() => !document.getElementById('loading') && window.__m, { timeout: T, polling: 50 }); log(`== car ${v}`, await read(), (await origin()) === o ? 'in place' : 'the page loaded again');
  } else if (kind === 'quality') {
    const o = await origin(); await p.keyboard.press('Escape'); await shows('Settings'); await press('Settings'); await shows('Picture'); await press('Picture'); await shows('Picture quality'); let is = '';
    for (let k = 0; k < 9 && is !== v; k++) { await press('Picture quality'); await W(150); is = await p.evaluate(() => { const x = [...document.querySelectorAll('#menu button')].find((q) => q.textContent.includes('Picture quality')); return x.textContent.replace('Picture quality', '').replace(/[^A-Za-z]/g, ''); }); }
    // back through the pages of the menu to the road: the last of them makes the change
    await zero(); const open = () => p.evaluate(() => !!document.getElementById('menu').className).catch(() => false); let t = Date.now(); for (let k = 0; k < 6 && (await open()); k++) { t = Date.now(); await p.keyboard.press('Escape').catch(() => {}); await W(120); }
    let gone = false; for (let k = 0; k < 15 && !gone; k++) { gone = (await origin()) !== o; if (!gone && is !== 'Low' && is !== 'Lite') break; if (!gone) await W(200); }
    if (gone) { await p.waitForFunction(() => window.__m && window.__m.done, { timeout: T, polling: 200 }); await say('quality ' + v + ', the page loaded again'); } else { await p.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 5 ? r() : requestAnimationFrame(f)); f(); })); log(`== quality ${v} in place after ${((Date.now() - t) / 1000).toFixed(1)} s`, await read()); }
  } else if (kind === 'shot') {      // (taken in the frame itself: the browser clears it afterwards)
    await p.evaluate(() => { window.__got = null; window.__want = 8; }); await p.waitForFunction(() => window.__got, { timeout: T, polling: 200 });
    fs.mkdirSync('shots', { recursive: true }); fs.writeFileSync(`shots/${v}.png`, Buffer.from((await p.evaluate(() => window.__got)).split(',')[1], 'base64')); log('picture', v);
    if (process.env.PICLOG) { const small = await p.evaluate(async () => { const i = new Image(); i.src = window.__got; await i.decode(); const c = document.createElement('canvas'), k = Math.min(1, 960 / i.width); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', 0.85).split(',')[1]; }); for (let i = 0, n = 0; i < small.length; i += 6000, n++) console.log(`@@PIC ${v} ${n} ${small.slice(i, i + 6000)}`); }      // (into the log as well, for whoever can read only that)
  } else if (kind === 'report') for (const line of (await p.evaluate(() => window.__recorder.text())).split('\n')) log('  ' + line);
}
await b.close();
