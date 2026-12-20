// Opens one view headless and prints the tree counts and any page errors (for debugging layer 4).
import http from 'http'; import fs from 'fs'; import path from 'path';
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const server = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }).listen(0);
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({ width: 480, height: 270 });
const errs = []; p.on('console', (m) => errs.push(m.type() + ': ' + m.text())); p.on('pageerror', (e) => errs.push('pageerror ' + e));
await p.goto(`http://localhost:${server.address().port}/index.html?view=${process.argv[2] || '05_switchbacks'}`);
try { await p.waitForFunction('window.__shotReady === true', { timeout: 300000 }); } catch { console.log('not ready'); }
console.log(await p.evaluate(() => JSON.stringify({ veg: !!window.__veg, stats: window.__veg && window.__veg.stats,
  kinds: window.__veg && window.__veg.kinds.map((k) => [k.id, k.parts.map((q) => q.count), k.far.count]),
  rocks: window.__veg && window.__veg.world.rocks && window.__veg.world.rocks.map((k) => { const e = k.near.instanceMatrix.array; const g = k.near.geometry; g.computeBoundingBox();
    return [k.id, k.near.count, k.far.count, k.pebbles.count, k.near.count ? [e[12], e[13], e[14], e[0]].map((v) => +v.toFixed(2)) : null, [g.boundingBox.min.toArray().map((v)=>+v.toFixed(2)), g.boundingBox.max.toArray().map((v)=>+v.toFixed(2))]]; }),
 })));
console.log(errs.slice(0, 12).join('\n'));
await b.close(); server.close();
