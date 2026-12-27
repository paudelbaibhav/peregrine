// What the player has driven: the best time and the ghost of every run (runs.js), kept in the browser for this world, this car and this setup.
// Plain logic (tested in Node). The whole lap's best stays where it always was (`peregrine.bestLap...`), so a best lap from before is still there.
import { placeOf } from './runs.js';
import { packBest, unpackBest } from './laps.js';
import { packTape, unpackTape, better } from './ghost.js';

// key: `track1.Sabre WRS` and the like (main.js); store: () => localStorage, which may be blocked or full: then everything still works until the page is closed
export function createRunBook({ runs, key, store = () => localStorage }) {
  const read = (k) => { try { return store().getItem(k); } catch { return null; } }, write = (k, v) => { try { store().setItem(k, v); return true; } catch { return false; } };
  const pages = Object.fromEntries(runs.map((r) => { const at = placeOf(`peregrine.bestLap.${key}`, r), text = read(at), p = { best: null, bestTrace: null }; if (text) unpackBest(p, text); return [r.id, { at, ghostAt: placeOf(`peregrine.ghost.${key}`, r), text: p.best != null ? text : null, best: p.best, ghost: undefined }]; }));
  const B = {
    best: (id) => pages[id].best, kept: (id) => pages[id].text,
    // the recording to drive against: { time, n, data } or null (read when it is first wanted)
    ghost(id) { const p = pages[id]; if (p.ghost === undefined) { const t = read(p.ghostAt); p.ghost = t ? unpackTape(t) : null; } return p.ghost; },
    tape: (id) => (pages[id] ? read(pages[id].ghostAt) : null),      // ... and as it is kept, in letters
    // a run has just ended (laps.js stepLaps said 'lap'): its time, and its recording. Says what was kept
    done(lp, tape) {
      const p = pages[lp.id], out = { best: false, ghost: false };
      if (lp.newBest) { p.best = lp.best; p.text = packBest(lp); out.best = write(p.at, p.text); }
      if (better(B.ghost(lp.id), lp.last)) { const t = packTape(tape, lp.last); if (t) { p.ghost = unpackTape(t); out.ghost = write(p.ghostAt, t); } }
      return out;
    },
  };
  return B;
}
