// Which picture quality this computer starts with, and what it learns from every drive (Dec 23: a laptop went down on High, and would have gone
// down again at the next start). Pure logic: the stores and the clock are handed in, so the tests can play a crash.
//
//   the player's pick     'auto' (the start) or a level by hand, kept as peregrine.picture. A pick by hand always wins, but for one case, the last below.
//                         What version 1 kept (peregrine.quality) is not read: O on the keyboard wrote it, often by accident, and it could say High on any laptop.
//   ?q=<level>            for this visit alone, kept nowhere
//   auto                  what device.js makes of the computer, then what was learned on it (peregrine.device, for this one graphics chip):
//     ran well            60 s or more at 45 frames a second at a level: it can run that level, whatever its name says. Version 1's own drive record counts
//                         too (30 frames a second will do there), so a laptop that drives High today goes on driving High
//     was too slow        one level lower from the next start on (main.js offers it at once, too)
//     had room            three minutes at full resolution and 60 frames a second: one level up at the next start, to Medium at most, and never past what its memory allows
//     went down           the page writes down that it is running, every few seconds, and writes "closed" when it is left. A start that finds the mark
//                         still open knows that the last one ended by a crash, of the tab, the browser or the whole computer: Medium and up start
//                         again on Low, Low on Lite, and stay there. This one holds against a pick by hand as well, or the same crash would
//                         come at every start; the message that says so has a button to go back
import { RANK, lower, step } from './device.js';

export const KEYS = { pick: 'peregrine.picture', device: 'peregrine.device', run: 'peregrine.run', flight: 'peregrine.flight', tab: 'peregrine.tab' };
export const RULES = {
  well: { t: 60, fps: 45 },        // s, frames a second: this long at this rate, and the level is known to run here
  old: 30,                         // frames a second in version 1's record: the player drove it like that and was content
  forgive: 600,                    // s driven well at a level: the first crash there is taken for bad luck
  alive: 6000,                     // ms: a mark younger than this, from another tab, is a game running there, not a crash
  climb: 'medium',                 // the highest level a computer reaches by having had room
};
const AFTER = { ultra: 'low', high: 'low', medium: 'low', low: 'lite', lite: 'lite' };      // what a crash at a level leads to
const isLevel = (x) => RANK.includes(x);

const read = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
const write = (store, k, v) => { try { store.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };      // (full, or a private window: then nothing is remembered)

export function createGuard({ store, tabStore = null, now = () => Date.now(), id = null }) {
  const tab = id || (() => { try { const was = tabStore.getItem(KEYS.tab); if (was) return was; const n = Math.random().toString(36).slice(2, 10); tabStore.setItem(KEYS.tab, n); return n; } catch { return Math.random().toString(36).slice(2, 10); } })();
  const pickOf = () => { const p = read(store, KEYS.pick); return p && (p.pick === 'auto' || isLevel(p.pick)) ? p.pick : 'auto'; };
  // what was learned on this computer; another graphics chip (an eGPU, Windows' other choice) starts a new page
  function device(chip) {
    const d = read(store, KEYS.device);
    return d && typeof d === 'object' && d.chip === chip ? { chip, ran: {}, slow: {}, room: {}, died: {}, hold: null, ...d } : { chip, ran: {}, slow: {}, room: {}, died: {}, hold: null };
  }
  const learn = (chip, f) => { const d = device(chip); f(d); write(store, KEYS.device, d); return d; };

  // before the world loads. judged: device.js' answer { level, most, chip: { name }, why }; asked: ?q=
  // -> { level, by: 'address' | 'auto' | 'hand' | 'crash', pick, why: [words], fell: null or { from, to } }
  function decide(judged, asked = null) {
    const chip = judged.chip.name, pick = pickOf(), last = read(store, KEYS.run), flight = read(store, KEYS.flight); let d = device(chip), fell = null;
    // how the last drive went: this version's own mark, else version 1's drive record
    if (last && isLevel(last.level) && !last.closed && !last.hidden && !(last.tab !== tab && now() - last.beat < RULES.alive)) fell = last.level;
    if (!last && flight && flight.info && !d.old) {
      const q = flight.info.quality, sameChip = !flight.info.chip || !chip || chip.includes(flight.info.chip) || flight.info.chip.includes(chip), well = flight.t >= RULES.well.t && flight.fps >= RULES.old;
      d = learn(chip, (x) => { x.old = true; if (!isLevel(q) || !sameChip) return; if (well) x.ran[q] = flight.t; else if (flight.t >= RULES.well.t && flight.fps > 0 && flight.fps < 22) x.slow[q] = 1; });
      if (isLevel(q) && sameChip && (flight.stopped || !flight.closed) && !(well && flight.t >= 300)) fell = q;
    }
    if (fell && !asked) {
      const luck = (d.ran[fell] || 0) >= RULES.forgive && !d.died[fell];
      d = learn(chip, (x) => { x.died[fell] = (x.died[fell] || 0) + 1; if (!luck) x.hold = { from: fell, to: AFTER[fell] }; });
      if (luck) fell = null;
    }
    write(store, KEYS.run, { level: null, closed: true, tab, beat: now() });
    if (asked && isLevel(asked)) return { level: asked, by: 'address', pick, why: ['picked in the address'], fell: null };
    const hold = d.hold && isLevel(d.hold.to) ? d.hold : null, told = fell && hold ? { from: hold.from, to: hold.to } : null;
    if (pick !== 'auto') return hold && lower(hold.to, pick) !== pick ? { level: hold.to, by: 'crash', pick, why: [`the game stopped by itself on ${name(hold.from)}`], fell: told } : { level: pick, by: 'hand', pick, why: ['your own choice'], fell: null };
    let level = judged.level; const why = [...judged.why];
    const best = RANK.filter((l) => d.ran[l] >= RULES.well.t && !d.slow[l]).pop(); if (best && lower(best, level) !== best) { level = best; why.splice(0, why.length, `it ran ${name(best)} well here`); }
    for (let l = level; d.room[l] && lower(l, RULES.climb) === l && l !== RULES.climb; ) { const up = step(l, 1); if (d.slow[up] || d.died[up] || lower(up, judged.most) !== up) break; l = level = up; why.splice(0, why.length, `it had room to spare on ${name(step(up, -1))}`); }
    for (const l of [...RANK].reverse()) if (d.slow[l] && RANK.indexOf(level) >= RANK.indexOf(l)) { level = step(l, -1); why.splice(0, why.length, `${name(l)} was too slow here`); }
    if (hold && lower(hold.to, level) !== level) { level = hold.to; why.splice(0, why.length, `the game stopped by itself on ${name(hold.from)}`); }
    return { level, by: hold && level === hold.to && hold.to !== judged.level ? 'crash' : 'auto', pick, why, fell: told };
  }

  // the player's own word: a level, or 'auto' = look at the computer afresh. Either lets go of what a crash or a slow drive had led to
  function choose(pick, chip) { write(store, KEYS.pick, { pick }); if (chip != null) learn(chip, (d) => { d.hold = null; if (pick === 'auto') { d.slow = {}; d.died = {}; d.room = {}; } else { delete d.slow[pick]; delete d.died[pick]; } }); }

  // while it runs
  let run = null;
  const mark = (o) => { if (run) { Object.assign(run, o, { beat: now() }); write(store, KEYS.run, run); } };
  return { decide, choose, pick: pickOf, tab, device,
    start(level) { run = { level, stage: 'loading', closed: false, tab, beat: now() }; write(store, KEYS.run, run); },
    driving() { mark({ stage: 'driving' }); }, beat() { if (run && !run.closed) mark({}); }, close() { mark({ closed: true }); }, open() { mark({ closed: false }); },
    // the graphics card gave up while the page lived on: the page is not "closed" then, whatever happens next
    lost() { mark({ closed: false }); run = null; },
    forget() { write(store, KEYS.run, { level: null, closed: true, tab, beat: now() }); },
    // out of sight the browser may put the page away without a word, and the computer may go to sleep: that is no crash
    hidden(on) { mark({ hidden: on }); },
    ran(chip, level, seconds) { learn(chip, (d) => { d.ran[level] = (d.ran[level] || 0) + seconds; }); },
    slow(chip, level) { learn(chip, (d) => { d.slow[level] = 1; delete d.room[level]; delete d.ran[level]; }); },
    room(chip, level) { learn(chip, (d) => { d.room[level] = 1; }); } };
}
export const name = (l) => l[0].toUpperCase() + l.slice(1);

// Watches the frames while the car drives and says what they teach: 'well' (once every 30 s of good driving), 'room', 'slow' (it can't be helped any
// more by drawing smaller) or 'crawl' (the same, and hardly to be steered). share: of the resolution's range, 0 lowest to 1 highest; target: ms a frame it aims at.
export function createWatch({ slowFor = 20, crawlFor = 8 } = {}) {
  const st = { ema: 0, good: 0, roomy: 0, slow: 0, crawl: 0, told: {} };
  return { st, rest() { st.ema = 0; st.slow = st.crawl = 0; },
    tick(ms, share, target) {
      const dt = Math.min(ms, 250) / 1000; st.ema = st.ema ? st.ema + (Math.min(ms, 250) - st.ema) * 0.05 : ms;
      if (st.ema < 1000 / RULES.well.fps) st.good += dt; else if (target > 30 && st.ema < target * 1.1) st.good += dt; else st.good = Math.max(0, st.good - dt);
      if (st.ema < 17.6 && share > 0.98) st.roomy += dt; else if (st.ema > 19) st.roomy = 0;
      const low = share < 0.02; if (low && st.ema > Math.max(target * 1.35, 30)) st.slow += dt; else st.slow = Math.max(0, st.slow - 2 * dt);
      if (st.ema > 110) st.crawl += dt; else st.crawl = 0;
      if (st.crawl > crawlFor && !st.told.crawl) { st.told.crawl = true; return 'crawl'; }
      if (st.slow > slowFor && !st.told.slow) { st.told.slow = true; return 'slow'; }
      if (st.roomy > 180 && !st.told.room) { st.told.room = true; return 'room'; }
      if (st.good > 30) { st.good = 0; return 'well'; }
      return null;
    } };
}
