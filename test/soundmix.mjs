// What you really hear while driving, at the game's own mix (the other sound checks: test/sound.mjs). Made after Susheel's first drive, Dec 23 2026:
// "every sound is loud ... I can't even hear the car", "everywhere on the map", "rubbing sound but not the impact".
import { SABRE_WRS } from '../cars/sabre_wrs.js';
import { SoundCore, DEFAULT_STATE } from '../sound/mixer.js';
import { Ground } from '../sound/ground.js';
import { voiceOf } from '../sound/sound.js';
const SR = 48000, V = voiceOf(SABRE_WRS); let bad = 0;
const check = (n, what, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${what}: ${got}`); };
{ // Susheel's first drive (Dec 23): the car must lead, everywhere, from behind and from the seat; the rest small, rare and in its own place
  const { layers, record, replay, LAYERS } = await import('../tools/sound/layers.mjs'), { realWorld } = await import('../tools/sound/world.mjs'), W = await realWorld(), low = [], told = [];
  for (const n of ['city idle', 'city 60', 'jungle 80', 'road 130', 'road 110 off the gas']) for (const r of layers(W, n)) { const rest = 10 * Math.log10(['tyres', 'air', 'world', 'water'].reduce((a, k) => a + 10 ** (r[k] / 10), 0)), lead = r.engine - rest, want = n === 'city idle' || /gas/.test(n) ? 6 : 12; told.push(`${n}${r.inside ? ' seat' : ''} ${lead.toFixed(0)}`); if (lead < want) low.push(told.at(-1)); }
  check(489, 'the engine is what you hear: 12 dB over tyres, air and world together, 6 at idle and off the gas', !low.length, (low.length ? 'too little: ' + low : told.join(', ')) + ' dB');
  const P = record(W, { s0: 60, kmh: 60, seconds: 60 }), c = replay(P, LAYERS.world, 0).core, count = { ...c.life.count, ...c.nature.count }, often = c.turns.count, leaves = new Set(); P.forEach((p) => p.events.forEach((e) => { if (e.type === 'leaves') leaves.add(p.world.place); }));
  check(490, 'driving, the world speaks at most three times a minute, and leaves only in the jungle', often >= 1 && often <= 3 && ![...leaves].includes('city'), `${often} in a minute (${JSON.stringify(count)}); leaves: ${[...leaves]}`);
  // crashes on the real track: a bang well over the engine, louder the harder, the scraping far under it and only while the car slides along
  const { crashInto, hear: listen, INTO } = await import('../tools/sound/crash.mjs'), weak = [], said = [];
  for (const n of Object.keys(INTO).filter((k) => k !== 'rail, grazing')) { let was = -99; for (const kmh of [30, 60, 100]) { const c = crashInto(W, n, kmh), r = listen(c); if (kmh === 60) said.push(`${n} ${r.bang.toFixed(0)}`); if (r.bang < was + 1 || r.bang < r.rub + 10 || r.bang < r.engine + [2, 7, 10][[30, 60, 100].indexOf(kmh)]) weak.push(`${n} ${kmh}: bang ${r.bang.toFixed(0)}, scraping ${r.rub.toFixed(0)}, engine ${r.engine.toFixed(0)}`); was = r.bang; } }
  check(492, 'a crash is a bang: over the engine and the scraping, louder the harder the hit (walls, rail, rock, trunk at 30, 60, 100 km/h)', !weak.length, weak.join('; ') || `at 60 km/h, dB: ${said.join(', ')}`);
  const lean = new Ground(SR); let rub = 0; for (let i = 0; i < SR; i++) { if (i % 32 === 0) lean.block(32, { ...DEFAULT_STATE.ground, scrape: 1, scrapeV: 0.1 }); lean.sample(); rub = Math.max(rub, Math.abs(lean.body)); }
  check(493, 'leaning still against a wall makes no sound', rub < 1e-3, rub.toExponential(1));
  const t = new SoundCore(SR, V).turns, at = {}, gaps = []; let was = 0, twice = 0; for (let i = 0; i < 3600 * 20; i++) { t.block(0.05, 0); const k = 'abcdefghijkl'[(i * 7) % 12]; if (t.ask(k)) { if (at[k] && t.t - at[k] < 89) twice++; at[k] = t.t; if (was) gaps.push(t.t - was); was = t.t; } }
  check(491, 'nothing comes by the clock: standing still 7 to 18 s between two things, never the same one within 90 s', !twice && Math.min(...gaps) >= 6.9 && Math.max(...gaps) < 21 && new Set(gaps.map((g) => g.toFixed(0))).size > 8, `${gaps.length} in an hour, ${Math.min(...gaps).toFixed(1)} to ${Math.max(...gaps).toFixed(1)} s apart`);
}
process.exit(bad ? 1 : 0);
