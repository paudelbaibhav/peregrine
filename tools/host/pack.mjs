// Puts the files the game loads, and nothing else, into dist/, ready for a web host.        node tools/host/pack.mjs [folder]
// Any Node from 18 on, nothing to install. Cloudflare Pages runs this same line at every push to the branch it watches (docs/HOSTING.md).
// Left out: tests, tools, notes, raw pictures, and what only opens with a word in the address (the test roadster, the meadow).
// It stops with an error, and nothing goes online, if a file the game names is missing or a file is too big for the host.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist')), HERE = path.dirname(fileURLToPath(import.meta.url));
const FOLDERS = ['baked', 'cars', 'climate', 'driver', 'edges', 'engine', 'far', 'fill', 'friends', 'houses', 'missions', 'province', 'road', 'shaders', 'small', 'sound', 'story', 'tea', 'terrain', 'ui', 'vegetation', 'vendor', 'water', 'worlds'];
const KINDS = /\.(js|json|css|webp|png|glb|bin|f32|wav|mp3|mp4|svg)$|(^|\/)LICENSE$/;
const NOT = [/^car_v3\.glb$/, /^sabre_wrs_v1\.glb$/, /^cars\/mx5_/, /^worlds\/meadow\//, /^vegetation\/.*_compare\.png$/, /^vendor\/three\/addons\/(environments|objects)\//, /^province\/node\.js$/, /^package\.json$/];
const MOST = 20000, BIGGEST = 25 * 1024 * 1024;      // the host's own limits, free plan (Dec 2026)

const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => { const f = dir ? `${dir}/${e.name}` : e.name; return e.isDirectory() ? walk(f) : [f]; });
const top = fs.readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isFile() && /\.(js|glb)$/.test(e.name)).map((e) => e.name);
const files = ['index.html', 'CREDITS.txt', ...top, ...FOLDERS.flatMap(walk).filter((f) => KINDS.test(f))].filter((f) => !NOT.some((r) => r.test(f)));

// every script named in a packed script, and every file of a car that can be picked, must be there
const have = new Set(files), missing = [], allowed = new Set(['cars/mx5_nd2.js', 'cars/mx5_damage.js']);
for (const f of files.filter((n) => n.endsWith('.js'))) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\(\s*)(['"])(\.{1,2}\/[^'"\n]+?\.js|three(?:\/addons\/[^'"\n]+)?)\1/g)) {
    const to = m[2] === 'three' ? 'vendor/three/three.module.js' : m[2].startsWith('three/') ? 'vendor/three/addons/' + m[2].slice(13) : path.posix.join(path.posix.dirname(f), m[2]); if (!have.has(to) && !allowed.has(to)) missing.push(`${f} asks for ${to}`);
  }
  if (/^cars\/[^/]+\.js$/.test(f)) for (const m of text.matchAll(/(['"])\.\/([^'"\n]+\.(?:glb|bin))\1/g)) if (!have.has(m[2])) missing.push(`${f} asks for ${m[2]}`);
}
const size = new Map(files.map((f) => [f, fs.statSync(path.join(ROOT, f)).size])), big = files.filter((f) => size.get(f) > BIGGEST);
const stop = (why, list) => { console.error(`Not packed: ${why}\n  ${list.slice(0, 20).join('\n  ')}`); process.exit(1); };
if (missing.length) stop('files that the game asks for are missing', missing); if (big.length) stop('too big for the host (25 MB a file)', big); if (files.length > MOST - 10) stop('too many files for the host', [String(files.length)]);

// The cars' files say in their notes which real car each number was measured on. That is for us: online they go without their notes, the numbers are the same (test/pack.mjs)
export function bare(src) {
  let out = '', i = 0; const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "'" || c === '"' || c === '`') { let k = i + 1; while (k < n && src[k] !== c) k += src[k] === '\\' ? 2 : 1; out += src.slice(i, k + 1); i = k + 1; }
    else if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; } else if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2), gone = src.slice(i, e + 2); out += gone.includes('\n') ? '\n' : ' '; i = e + 2; }
    else { out += c; i++; }
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trimStart();
}

// only a folder that this tool made is ever emptied
const MARK = 'packed.json';
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length) { if (!fs.existsSync(path.join(OUT, MARK))) stop('that folder holds something else', [OUT]); fs.rmSync(OUT, { recursive: true }); }
for (const d of new Set(files.map((f) => path.dirname(f)))) fs.mkdirSync(path.join(OUT, d), { recursive: true });
for (const f of files) if (/^cars\/.*\.js$/.test(f)) fs.writeFileSync(path.join(OUT, f), bare(fs.readFileSync(path.join(ROOT, f), 'utf8'))); else fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
for (const d of ['crash', 'codriver']) fs.copyFileSync(path.join(ROOT, `sound/files/${d}/SOURCES.md`), path.join(OUT, `sound/files/${d}/SOURCES.txt`));
for (const f of ['_headers', '404.html']) fs.copyFileSync(path.join(HERE, f), path.join(OUT, f));
const bytes = [...size.values()].reduce((a, b) => a + b, 0), top1 = files.reduce((a, b) => (size.get(a) > size.get(b) ? a : b));
fs.writeFileSync(path.join(OUT, MARK), JSON.stringify({ files: files.length, bytes, commit: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || null }) + '\n');
console.log(`Packed ${files.length} files, ${(bytes / 1e6).toFixed(0)} MB, into ${path.relative(process.cwd(), OUT) || '.'}. The biggest: ${top1}, ${(size.get(top1) / 1e6).toFixed(1)} MB`);
