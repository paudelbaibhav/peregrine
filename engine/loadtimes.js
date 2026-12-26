// How long the game took to open, step by step, and how long another car or another picture quality took: for the drive report (recorder.js), so that a slow start on a
// computer we have never seen can be read from what its player sends. The last few starts are kept in the browser, so that one report shows a first start and the ones after it.
const KEY = 'peregrine.starts', KEEP = 6, store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const sec = (ms) => (ms / 1000).toFixed(1) + ' s', two = (n) => String(n).padStart(2, '0');
export const loadTimes = { steps: [], notes: [], pictures: { kept: 0, new: 0 }, busy: 0, now: null, before: [],
  step(name, t = performance.now()) { if (!this.now) this.steps.push([name, t]); },
  // a picture has come from a worker: from the browser's own store, or unpacked and squeezed now
  picture(from) { if (from === 'store') this.pictures.kept++; else if (from === 'new') this.pictures.new++; },
  // info: { level, threads, book: what the shader book says of itself }
  done({ level, threads = 0, book = null }, t = performance.now(), date = new Date()) {
    if (this.now) return; try { this.before = JSON.parse(store().getItem(KEY)) || []; } catch { this.before = []; }
    const parts = this.steps.map(([n, at], i) => `${n} ${((i + 1 < this.steps.length ? this.steps[i + 1][1] : t) - at) / 1000 < 0.05 ? '0' : ((((i + 1 < this.steps.length ? this.steps[i + 1][1] : t) - at) / 1000).toFixed(1))}`);
    this.now = { at: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`, level, s: +(t / 1000).toFixed(1), kept: this.pictures.kept, new: this.pictures.new };
    this.lines = [`start: ${sec(t)} on ${level}, ${threads} threads, ${this.before.length ? 'not the first' : 'the first with this version'}`, `  by step, s: before the page's first line ${this.steps.length ? (this.steps[0][1] / 1000).toFixed(1) : '?'}, ${parts.join(', ')}`,
      `  ${book ? `shaders: asked for at ${sec(book.asked)}, all ready at ${book.ready ? sec(book.ready) : 'later'}, ${book.book + book.early} from the book, ${book.own - book.early} not in it` : 'shaders: no book'}; pictures: ${this.pictures.kept} kept from before, ${this.pictures.new} new; page busy ${sec(this.busy)}`];
    try { store().setItem(KEY, JSON.stringify([...this.before, this.now].slice(-KEEP))); } catch { /* storage blocked */ }
  },
  note(what, ms) { this.notes.push(`${what}: ${sec(ms)}`); if (this.notes.length > 8) this.notes.shift(); },
  text() { return [...(this.lines || []), ...(this.before.length ? [`  the starts before: ${this.before.map((b) => `${b.at} ${b.level} ${b.s} s`).join('; ')}`] : []), ...this.notes.map((n) => '  ' + n)]; },
};
// the browser's own word on when the page was too busy to answer (Chrome and Edge)
try { if (globalThis.document && globalThis.PerformanceObserver) new PerformanceObserver((l) => { if (!loadTimes.now) for (const e of l.getEntries()) loadTimes.busy += e.duration; }).observe({ type: 'longtask', buffered: true }); } catch { /* not told */ }
