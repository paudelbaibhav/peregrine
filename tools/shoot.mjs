// Snapshots of the REAL game: opens index.html?view=NAME in a headless Chromium that draws WebGL on the CPU
// (SwiftShader), so this works on a machine with no graphics card. Same three.js, same shaders as on a laptop.
//   npm i --no-save puppeteer-core @sparticuz/chromium     (once; a Chromium built for servers, from npm)
//   node tools/shoot.mjs [out-folder] [view-name-part] [extra=query]
//   PASSES=depth,nosun node tools/shoot.mjs ...   also saves NAME.depth.png and NAME.nosun.png for tools/light_eye.py
// Views are in views.js. Each picture takes about 10-40 s on a CPU.
import http from 'http';
import fs from 'fs';
import path from 'path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || 'shots');
const ONLY = process.argv[3] || '';
const EXTRA = process.argv[4] ? '&' + process.argv[4] : '';
const W = +(process.env.W || 960), H = +(process.env.H || 540);
const TYPES = { '.webp': 'image/webp', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const port = server.address().port;

const { makeTrack } = await import(path.join(root, 'track.js'));
const { buildTrackMesh } = await import(path.join(root, 'trackmesh.js'));
const { makeViews } = await import(path.join(root, 'views.js'));
const track = makeTrack();
const names = Object.keys(makeViews(track, buildTrackMesh(track).terrain.heightAt)).filter((n) => ONLY.split(',').some((o) => n.includes(o)));   // several: a,b,c

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 900000,
  args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
fs.mkdirSync(OUT, { recursive: true });
const PASSES = ['', ...(process.env.PASSES || '').split(',').filter(Boolean)];
for (const name of names) for (const pass of PASSES) {
  const t0 = Date.now();
  const file = name + (pass ? '.' + pass : '') + '.png';
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/index.html?view=${name}${pass ? '&pass=' + pass : ''}${EXTRA}`);
  try { await page.waitForFunction('window.__shotReady === true', { timeout: 300000, polling: 500 }); }
  catch { console.log(`${file}: not ready`, errors.slice(0, 5)); await page.close(); continue; }
  await page.screenshot({ path: path.join(OUT, file) });
  console.log(`${file}  (${((Date.now() - t0) / 1000).toFixed(0)} s)${errors.length ? '  console: ' + errors.slice(0, 3).join(' | ') : ''}`);
  await page.close();
}
await browser.close();
server.close();
