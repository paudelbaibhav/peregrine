// A picture of the game WHILE DRIVING (with the HUD and the mini map), for checking on-screen things by eye.
// Puts the car at a spot on the lap, rolling, and takes a picture once the camera has settled.
//   npm i --no-save puppeteer-core @sparticuz/chromium     (once)
//   node tools/hud_shot.mjs out.png [metres along the lap] [km/h] [extra=query]
import http from 'http';
import fs from 'fs';
import path from 'path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || 'hud.png');
const AT = +(process.argv[3] || 1700), KMH = +(process.argv[4] || 60);
const EXTRA = process.argv[5] ? '&' + process.argv[5] : '';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const TYPES = { '.webp': 'image/webp', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const port = server.address().port;
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 900000,
  args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${port}/index.html?x=1${EXTRA}`);
await page.waitForFunction('!document.getElementById("loading") && window.__car', { timeout: 600000, polling: 500 });
// put the car on the centre line at AT metres, rolling at KMH (the track's own data, through the page's modules)
await page.evaluate(async (at, kmh) => {
  const { makeTrack } = await import('./track.js');
  const P = makeTrack().points, p = P.reduce((b, q) => (Math.abs(q.s - at) < Math.abs(b.s - at) ? q : b));
  Object.assign(window.__car, { x: p.x, y: p.y, yaw: p.heading, vx: kmh / 3.6, vy: 0, r: 0 });
}, AT, KMH);
// let the camera follow for a while (each frame is slow on a CPU), then the picture
await page.evaluate(() => new Promise((ok) => { let k = 0; const f = () => (++k > 40 ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
await page.screenshot({ path: OUT });
console.log(OUT, errors.length ? 'errors: ' + errors.slice(0, 4).join(' | ') : 'no errors');
await browser.close();
server.close();
