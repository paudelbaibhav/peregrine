// Tree loading bench: opens tools/tree_bench.html in headless Chromium (SwiftShader, no GPU needed) and prints its numbers.
//   npm i --no-save puppeteer-core @sparticuz/chromium   (once, as for tools/shoot.mjs)
//   node tools/tree_bench.mjs [kmh]
// Numbers: tree update time per frame while driving the lap (CPU), how close a flat tree card gets before it
// turns into a full tree, and triangles / draw calls the GPU is asked for at 8 spots (shadow passes included).
import http from 'http';
import fs from 'fs';
import path from 'path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  // the page sits in tools/, and the game loads ./terrain/ and ./vegetation/ next to the page: serve those from the game folder
  if (!fs.existsSync(file) && file.startsWith(path.join(root, 'tools') + path.sep)) file = path.join(root, path.relative(path.join(root, 'tools'), file));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 1800000,
  args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${server.address().port}/tools/tree_bench.html?kmh=${process.argv[2] || 108}`);
try { await page.waitForFunction('window.__bench', { timeout: 1500000, polling: 1000 }); console.log(JSON.stringify(await page.evaluate(() => window.__bench), null, 1)); }
catch { console.log('bench did not finish', errors.slice(0, 8)); }
await browser.close(); server.close();
