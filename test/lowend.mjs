// The picture qualities for weak computers (Dec 23): which computer gets which level (device.js), what a start learns from the last one (guard.js), the frame
// limit and the resolution (quality.js), what a lighter level may leave out (scenery.js), and the small pictures it loads (small/).
//   node test/lowend.mjs          (the whole game at Lite, started as another laptop would: tools/measure/start.mjs)
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'); let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`); };
const { RANK, chipOf, judge, memoryOf, cleanName, look, testDraw, step } = await import('../device.js'), { createGuard, createWatch, KEYS } = await import('../guard.js');
const { QUALITY, ORDER, makeAdapter, createPacer } = await import('../quality.js'), { FULL, LOW, LITE, S } = await import('../scenery.js'), { START, LEVEL } = await import('../level.js');
const angle = (maker, name) => `ANGLE (${maker}, ${name} (0x00001234) Direct3D11 vs_5_0 ps_5_0, D3D11)`, at = (l) => RANK.indexOf(l);

// ---------- the chip's name
const CHIPS = { lite: ['Intel(R) HD Graphics 520', 'Intel(R) HD Graphics 4000', 'Intel(R) UHD Graphics 620', 'Intel(R) UHD Graphics', 'Intel(R) Iris(R) Plus Graphics 640', 'AMD Radeon(TM) R5 Graphics', 'AMD Radeon(TM) Vega 3 Graphics', 'AMD Radeon HD 7500M', 'NVIDIA GeForce 940MX', 'NVIDIA GeForce GT 710', 'NVIDIA GeForce 820M', 'Mali-G78', 'Google SwiftShader', 'Microsoft Basic Render Driver'],
  low: ['Intel(R) Iris(R) Xe Graphics', 'Intel(R) Arc(TM) Graphics', 'AMD Radeon(TM) Graphics', 'AMD Radeon(TM) Vega 8 Graphics', 'AMD Radeon(TM) 780M', 'NVIDIA GeForce MX250', 'NVIDIA GeForce MX450', 'NVIDIA GeForce GTX 960M'],
  medium: ['NVIDIA GeForce GTX 1050 Ti', 'NVIDIA GeForce GTX 1650', 'AMD Radeon RX 580', 'AMD Radeon RX 6500M', 'Apple M1'], high: ['NVIDIA GeForce RTX 3050 Laptop GPU', 'NVIDIA GeForce RTX 4060', 'NVIDIA GeForce GTX 1660 Ti', 'NVIDIA GeForce GTX 1070', 'AMD Radeon RX 6600M', 'Apple M2 Pro'] };
const wrong = []; for (const [l, L] of Object.entries(CHIPS)) for (const n of L) { const got = chipOf(/Swift|Mali|Apple/.test(n) ? n : angle('x', n)).level; if (got !== l) wrong.push(`${n} ${got}, not ${l}`); }
check('each known graphics chip belongs to its level', !wrong.length, wrong.join('; ') || Object.values(CHIPS).flat().length + ' chips');
check('the browser\'s wrapping comes off the name', cleanName(angle('Intel', 'Intel(R) UHD Graphics 620')) === 'Intel(R) UHD Graphics 620' && cleanName('ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1050/PCIe/SSE2, OpenGL 4.5.0)') === 'NVIDIA GeForce GTX 1050/PCIe/SSE2');

// ---------- the whole computer
const pc = (chip, o = {}) => judge({ chip: angle('x', chip), deviceMemory: 16, threads: 12, squeezed: true, width: 1536, height: 730, ...o }).level;
check('a strong laptop still gets High', pc('NVIDIA GeForce RTX 3060 Laptop GPU') === 'high' && pc('NVIDIA GeForce RTX 3060 Laptop GPU', { deviceMemory: undefined, heapLimit: 4294705152 }) === 'high');
check('the usual weak laptop (built-in chip, 8 GB) gets Lite, on a network address too', pc('Intel(R) UHD Graphics 620', { deviceMemory: 8, threads: 8 }) === 'lite' && pc('Intel(R) UHD Graphics 620', { deviceMemory: undefined, heapLimit: 2.2e9, threads: 8 }) === 'lite' && pc('Intel(R) Iris(R) Xe Graphics', { deviceMemory: undefined, heapLimit: 2.2e9 }) === 'lite');
check('a newer built-in chip with 16 GB gets Low; with memory unknown never more', pc('Intel(R) Iris(R) Xe Graphics') === 'low' && pc('Apple M1') === 'medium' && judge({ chip: 'Apple M1', threads: 8, squeezed: true }).level === 'low');
check('8 told by an older browser counts as 16 where the page\'s limit says so', memoryOf({ deviceMemory: 8, heapLimit: 4294705152 }).gb === 16 && memoryOf({ deviceMemory: 8, heapLimit: 2.2e9 }).gb === 8 && memoryOf({ deviceMemory: 8 }).gb === 8);
check('little memory, few threads or no squeezed pictures hold any chip down', pc('NVIDIA GeForce RTX 3060', { deviceMemory: 4 }) === 'lite' && pc('NVIDIA GeForce RTX 3060', { deviceMemory: 8 }) === 'medium' && pc('NVIDIA GeForce RTX 3060', { threads: 4 }) === 'medium' && pc('NVIDIA GeForce RTX 3060', { squeezed: false }) === 'lite' && pc('AMD Radeon(TM) Graphics', { threads: 4 }) === 'lite');
{ // take any of the facts away, in every combination: never a higher level than with them, and High needs all it takes
  const F = { chip: angle('x', 'NVIDIA GeForce RTX 3060'), deviceMemory: 16, heapLimit: 4.29e9, threads: 12, squeezed: true, power: 9 }, keys = Object.keys(F); let up = 0, high = [];
  for (const chip of [...Object.values(CHIPS).flat(), '']) for (let m = 0; m < 1 << keys.length; m++) { const f = { ...F, chip }, all = judge({ ...F, chip }).level; keys.forEach((k, i) => { if (m >> i & 1) delete f[k]; }); const l = judge(f).level;
    if (at(l) > Math.max(at(all), f.chip ? 0 : at('medium'))) up++; if (at(l) >= at('high') && (!f.chip || !f.threads || !f.squeezed || !(f.deviceMemory || f.heapLimit))) high.push(chip); }
  check('a missing fact never raises the level, and nothing unknown gets High', !up && !high.length, `${up} raised, ${high.length} high`); check('nothing known at all: Lite', judge({}).level === 'lite' && judge({ chip: '', squeezed: true, threads: 16, deviceMemory: 32 }).level === 'lite'); }
check('a chip nobody here knows goes by the short test, to Medium at most', ['lite', 'low', 'medium'].every((l, i) => judge({ chip: 'Zhaoxin C-1190', deviceMemory: 32, threads: 16, squeezed: true, power: [0.1, 0.8, 50][i] }).level === l));
{ const G = { innerWidth: 1366, innerHeight: 768, performance: {} }, gl = { getExtension: () => null, getParameter: () => 'WebKit WebGL', RENDERER: 1 }, f = look(gl, G), dead = look({ getExtension() { throw new Error('lost'); } }, {});
  check('the look round survives a browser that tells nothing', f.chip === '' && f.deviceMemory === undefined && f.threads === undefined && f.squeezed === false && judge(f).level === 'lite' && judge(dead).level === 'lite' && testDraw({ createShader() { throw new Error('no'); } }) === null); }
check('without a page (tests, tools) nothing is settled: the world as it always was', START.by === 'none' && LEVEL === 'high' && S === FULL);

// ---------- what the last start left behind
const shop = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = v; } }), CH = 'Intel(R) UHD Graphics 620', J = (level, most = 'ultra', name = CH) => ({ level, most, chip: { name }, why: [name] });
const open = (st, t = { n: 1e6 }, id = 'a') => ({ t, g: createGuard({ store: st, now: () => t.n, id }) });
{ const st = shop(), { g, t } = open(st), a = g.decide(J('medium')); g.start(a.level); g.driving(); t.n += 60000; g.beat(); g.close(); const b = open(st, t).g.decide(J('medium'));
  check('Auto from the start, and a drive that ended well changes nothing', a.level === 'medium' && a.by === 'auto' && b.level === 'medium' && !b.fell);
  const c = open(st, t).g; c.start('medium'); t.n += 4000; c.beat(); t.n += 60000; const d = open(st, t).g.decide(J('medium')); check('a start that never came to an end starts lighter', d.level === 'low' && d.by === 'crash' && d.fell.from === 'medium' && d.fell.to === 'low' && /stopped by itself/.test(d.why.join()));
  const e = open(st, t).g; check('and it stays there, without saying so again', (() => { const x = e.decide(J('medium')); return x.level === 'low' && !x.fell; })()); e.choose('medium', CH); check('until the player picks it back by hand', open(st, t).g.decide(J('medium')).level === 'medium'); }
{ let st = shop(), t = { n: 1e6 }, seen = []; for (let i = 0; i < 6; i++) { t.n += 1e5; const { g } = open(st, t), d = g.decide(J('ultra')); seen.push(d.level); g.start(d.level); } check('crash after crash: down to Lite in two steps and no further', seen.join() === 'ultra,low,lite,lite,lite,lite', seen.join()); }
{ const st = shop(), t = { n: 1e6 }, a = open(st, t).g; a.choose('ultra', CH); a.start(a.decide(J('lite')).level); t.n += 1e5; const d = open(st, t).g.decide(J('lite')); check('a pick by hand wins over the look, but not over a crash on it', a.decide(J('lite')) && d.level === 'low' && d.by === 'crash' && d.pick === 'ultra'); }
{ const st = shop(), t = { n: 1e6 }, a = open(st, t, 'a').g; a.start('high'); t.n += 2000; const d = open(st, t, 'b').g.decide(J('high')); check('a game running in another tab is no crash', !d.fell && d.level === 'high');
  const s2 = shop(), b = open(s2, t).g; b.start('high'); b.hidden(true); t.n += 1e6; check('nor a page put to sleep out of sight', !open(s2, t).g.decide(J('high')).fell); }
{ const st = shop(), t = { n: 1e6 }, a = open(st, t).g; a.ran(CH, 'high', 700); a.start('high'); t.n += 1e5; const d = open(st, t).g.decide(J('lite')); check('a level that ran well for ten minutes gets one crash forgiven', d.level === 'high' && !d.fell); const b = open(st, t).g; b.start('high'); t.n += 1e5; check('and not a second one', open(st, t).g.decide(J('lite')).level === 'low'); }
{ const st = shop(), g = open(st).g; g.ran(CH, 'high', 90); check('a computer that ran High well keeps it, whatever its chip is called', g.decide(J('lite')).level === 'high'); g.slow(CH, 'high'); check('too slow: a level lower from the next start on', g.decide(J('high')).level === 'medium'); check('another graphics chip starts afresh', g.decide(J('high', 'ultra', 'NVIDIA GeForce RTX 3060')).level === 'high'); g.choose('auto', CH); check('Auto chosen again looks at the computer afresh', g.decide(J('high')).level === 'high'); }
{ const g = open(shop()).g; g.room(CH, 'lite'); const up = g.decide(J('lite', 'medium')).level, held = g.decide(J('lite', 'lite')).level; g.room(CH, 'low'); g.room(CH, 'medium'); check('room to spare: a level up, to Medium at most, and never past what its memory allows', up === 'low' && held === 'lite' && g.decide(J('lite', 'ultra')).level === 'medium'); }
{ // what version 1 left in the page's storage
  const flight = (o) => shop({ 'peregrine.quality': '"ultra"', [KEYS.flight]: JSON.stringify({ closed: true, t: 1200, fps: 41, info: { quality: 'high', chip: CH }, ...o }) });
  check('from version 1: its drive record counts, its old quality does not', open(flight()).g.decide(J('lite')).level === 'high' && open(shop({ 'peregrine.quality': 'ultra' })).g.decide(J('lite')).level === 'lite');
  check('a laptop version 1 ran badly on, or went down on, gets the light level', open(flight({ fps: 12 })).g.decide(J('lite')).level === 'lite' && open(flight({ closed: false, t: 20, fps: 9 })).g.decide(J('high')).level === 'low'); }
{ const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); } }, g = createGuard({ store: broken, tabStore: broken }); let ok = true; try { const d = g.decide(J('low')); g.start(d.level); g.beat(); g.close(); g.ran(CH, 'low', 30); ok = d.level === 'low'; } catch { ok = false; } check('a browser that keeps nothing still starts', ok);
  const junk = shop(Object.fromEntries(Object.values(KEYS).map((k) => [k, '{"level":7,"pick":[],"chip":' ]))); check('nonsense in the storage does no harm', open(junk).g.decide(J('low')).level === 'low'); }
check('the address decides for one visit and keeps nothing', (() => { const st = shop(), g = open(st).g, d = g.decide(J('lite'), 'ultra'); return d.level === 'ultra' && d.by === 'address' && !st.o[KEYS.pick] && g.decide(J('lite'), 'nonsense').level === 'lite'; })());

// ---------- while it drives
{ const run = (ms, share, s, target = 16.7) => { const w = createWatch(), out = []; for (let t = 0; t < s; t += ms / 1000) { const x = w.tick(ms, share, target); if (x) out.push(x); } return out; };
  check('good driving is noticed, at 60 and under a limit of 30', run(16.7, 1, 40).includes('well') && run(33.4, 1, 40, 33.3).includes('well') && !run(40, 1, 60).includes('well')); check('room to spare after three minutes at full resolution', run(16.7, 1, 200).includes('room') && !run(16.7, 0.7, 400).includes('room'));
  check('slow at the lowest resolution: it offers the lighter level; hardly moving: soon', run(45, 0, 30)[0] === 'slow' && !run(45, 0.5, 60).length && run(160, 0, 12)[0] === 'crawl' && !run(33.4, 0, 90, 33.3).includes('slow')); }
{ const drive = (P, cost, s, share = 1) => { let now = 0, drawn = 0, last = null, late = 0, busy = 0; for (; now < s * 1000; now += 1000 / 60) { if (now < busy || !P.due(now)) continue; if (last != null) { P.seen(now - last, share); if (now - last > 40) late++; } last = now; busy = now + cost; drawn++; } return { fps: drawn / s, late }; };
  const weak = drive(createPacer('auto'), 24, 120), strong = drive(createPacer('auto'), 9, 120), off = drive(createPacer(0), 9, 20), thirty = drive(createPacer(30), 9, 60);
  check('the frame limit: a steady 30 on a weak chip, 60 where there is room', weak.fps > 28 && weak.fps < 32 && strong.fps > 50 && off.fps > 59 && Math.abs(thirty.fps - 30) < 0.6 && !thirty.late, `${weak.fps.toFixed(1)}, ${strong.fps.toFixed(1)}, none ${off.fps.toFixed(1)}, 30: ${thirty.fps.toFixed(1)}`); }
{ const px = (n, w, h, dpr) => { const A = makeAdapter(QUALITY[n], { dpr, w, h }); return w * h * (A.base * QUALITY[n].scale[1]) ** 2; };
  check('Lite and Low draw no more points than they may, however big the screen', px('lite', 3840, 2160, 2) <= 0.801e6 && px('lite', 1366, 768, 1) <= 0.801e6 && px('low', 3840, 2160, 2) <= 2.11e6 && px('high', 1920, 1080, 1) === 1920 * 1080, `${(px('lite', 1920, 1080, 1) / 1e6).toFixed(2)} million on a full HD screen`); }

// ---------- what a lighter level leaves out
check('five levels, in order, and each asks no less than the one below', ORDER.join() === RANK.join() && step('lite', -1) === 'lite' && step('ultra', 1) === 'ultra' && LITE.trees.far < LOW.trees.far && LOW.trees.far < FULL.trees.far && LITE.pictures.size < LOW.pictures.size && LITE.light.range < LOW.light.range && LITE.trees.room.far < LOW.trees.room.far);
check('trees and stones the car can reach are drawn at every level', [FULL, LOW, LITE].every((s) => s.trees.levels.at(-1).at >= 45 && s.trees.levels.at(-1).at - s.trees.levels.at(-1).hyst >= 40 && s.stones.far >= 150 && s.trees.thinFrom >= 130), 'tools/measure/solid.mjs looks at each one');
{ const files = ['physics.js', 'car.js', 'ride.js', 'crash.js', 'track.js', 'ground.js', 'solids.js', 'vegplace.js', 'props.js', 'setup.js', 'laps.js'].filter((f) => fs.existsSync(path.join(ROOT, f)) && /(scenery|level|quality|device|guard)\.js'/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  check('nothing the car drives on or hits reads the picture quality', !files.length, files.join()); }

// ---------- the small pictures
{ const { HAVE } = await import('../small/index.js'); const gone = [], old = []; let mb = { 512: 0, 1024: 0 };
  for (const f of HAVE) { const p = path.join(ROOT, 'small', f); if (!fs.existsSync(p)) { gone.push(f); continue; } const m = /^(512|1024)\/(.*)$/.exec(f); if (m) { mb[m[1]] += fs.statSync(p).size / 1e6; if (!fs.existsSync(path.join(ROOT, m[2]))) old.push(f); } }
  check('every small picture is there and has its big one', HAVE.size > 200 && !gone.length && !old.length, gone.concat(old).slice(0, 4).join() || `${HAVE.size} files, Lite ${mb[512].toFixed(0)} MB, Low ${mb[1024].toFixed(0)} MB`); check('Lite\'s stay small', mb[512] < 20 && mb[1024] < 80); }
process.exit(bad ? 1 : 0);
