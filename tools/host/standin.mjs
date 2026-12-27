// A web host on this computer that answers the way Cloudflare Pages does, for trying dist/ before it goes online.      node tools/host/standin.mjs [folder] [port] [key.pem cert.pem]
// Copied from what Cloudflare's own test server and its pages say (Dec 26, 2026): a file is known by its content, unchanged it is not sent again (304), what is missing is a 404, /index.html leads to /,
// words and code go out squeezed and pictures, models and sounds as they are. With a key and a certificate it speaks https.
import fs from 'node:fs'; import http from 'node:http'; import https from 'node:https'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
const TYPES = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', webp: 'image/webp', png: 'image/png', glb: 'model/gltf-binary', wav: 'audio/wav', mp3: 'audio/mpeg', mp4: 'video/mp4' }, SQUEEZE = /^(html|js|css|json|txt)$/;
export function serve(dir, port, tls = null) {
  const seen = new Map(), log = { sent: 0, bytes: 0, same: 0, head: 0, missing: [], names: [] }; dir = path.resolve(dir);
  const file = (p) => { let f = seen.get(p); const at = path.join(dir, p); if (!at.startsWith(dir + path.sep) || !fs.existsSync(at) || !fs.statSync(at).isFile()) return null; const when = fs.statSync(at).mtimeMs; if (!f || f.when !== when) { const body = fs.readFileSync(at), kind = path.extname(p).slice(1); f = { when, kind, body, etag: `"${crypto.createHash('md5').update(body).digest('hex')}"`, zip: SQUEEZE.test(kind) ? zlib.gzipSync(body) : null }; seen.set(p, f); } return f; };
  const answer = (q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/index.html') { r.writeHead(308, { Location: '/' }); return r.end(); } if (p === '/') p = '/index.html';
    const f = p === '/_headers' ? null : file(p), H = { 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
    if (!f) { log.missing.push(p); r.writeHead(404, { 'Content-Type': TYPES.html, 'Cache-Control': 'no-store' }); return r.end(q.method === 'HEAD' ? undefined : file('/404.html')?.body); }
    H['Content-Type'] = TYPES[f.kind] || (p.endsWith('/LICENSE') ? TYPES.txt : 'application/octet-stream'); H.ETag = f.etag;
    if (q.headers['if-none-match'] === f.etag) { log.same++; r.writeHead(304, H); return r.end(); } const zip = f.zip && /gzip/.test(q.headers['accept-encoding'] || ''); if (zip) H['Content-Encoding'] = 'gzip';
    if (q.method === 'HEAD') { log.head++; r.writeHead(200, H); return r.end(); } const body = zip ? f.zip : f.body; log.sent++; log.bytes += body.length; log.names.push([p, body.length]); r.writeHead(200, H); r.end(body);
  };
  const s = tls ? https.createServer(tls, answer) : http.createServer(answer); s.keepAliveTimeout = 60000; return new Promise((yes) => s.listen(port, '127.0.0.1', () => yes({ log, close: () => s.close(), zero: () => Object.assign(log, { sent: 0, bytes: 0, same: 0, head: 0, missing: [], names: [] }) })));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [, , dir = 'dist', port = '8123', key, cert] = process.argv; await serve(dir, +port, key ? { key: fs.readFileSync(key), cert: fs.readFileSync(cert) } : null); console.log(`${key ? 'https' : 'http'}://localhost:${port}`); }
