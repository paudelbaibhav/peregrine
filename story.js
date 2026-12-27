// Story mode, its rules and its memory (Dec 27, 2026: the new story; his words: "start building the complete story mode"). One long line of steps (story/plot.js): films, drives, calls, and now and then a few jobs to choose from.
// Plain logic, tested in Node (test/story.mjs). What ties it to the game: story/play.js; what is seen of it: ui/story.js. The physics never reads any of it.
//   Money and time never stop the story: a job is never too late, and a race is driven again until its place is reached (with rivals a little slower each time, story/race.js). A switch (Settings, Gameplay) leaves it out: then every job of the world is open.
import { PARTS } from './story/plot.js';

export const STORY = 'peregrine.story2', OPEN = 3;      // the key it is kept under (the first story, Dec 26, had another one: its save is not read); how many jobs of a list are there at a time
const STEPS = PARTS.flatMap((p, part) => p.steps.map((s) => ({ ...s, part }))), idOf = (s) => s.film || s.drive || s.call || (s.buy ? 'buy' : null), IDS = new Set(STEPS.flatMap((s) => [idOf(s), ...(s.jobs || [])]).filter(Boolean));
export const STEPS_ALL = STEPS, TOTAL = IDS.size;
export const partOf = (id) => { const s = STEPS.find((q) => idOf(q) === id || (q.jobs || []).includes(id)); return s ? s.part : -1; };      // 0 the first; -1: not in the story
export const fresh = () => ({ v: 1, on: null, done: {}, lost: {} });      // on: null: never asked yet; done: id -> s it took (1: a film, a call); lost: how often a race was not enough
// what was kept, made safe: whatever is not ours is left out, never an error
export function readStory(raw) {
  const S = fresh(); let o; try { o = JSON.parse(raw); } catch { return S; } if (!o || typeof o !== 'object' || o.v !== 1) return S;
  S.on = typeof o.on === 'boolean' ? o.on : null; const own = (q) => Object.entries(q && typeof q === 'object' ? q : {}).filter(([id]) => IDS.has(id));
  for (const [id, t] of own(o.done)) S.done[id] = t > 0 && Number.isFinite(t) ? t : 1; for (const [id, n] of own(o.lost)) if (Number.isInteger(n) && n > 0) S.lost[id] = Math.min(n, 99); return S;
}

// has: is this drive there in this world (a world without it goes on without it)
export function createStory({ store = () => localStorage, has = () => true } = {}) {
  let K = fresh(), at = 0, atTurn = -1; const read = () => { try { const raw = store().getItem(STORY); if (raw) K = readStory(raw); } catch { /* storage blocked: it lasts until the page is closed */ } }, save = () => { S.turn++; try { store().setItem(STORY, JSON.stringify(K)); } catch { /* the same */ } }; read();
  const did = (id) => id in K.done, away = (s) => s.drive && !has(s.drive), over = (s) => (s.jobs && !s.buy ? s.jobs.filter((id) => did(id) || !has(id)).length >= s.need : away(s) || did(idOf(s)));
  const S = { turn: 0,      // (counts every change, so that whoever draws a list of it knows when to make it anew)
    get asked() { return K.on !== null; }, get on() { return K.on === true; }, set on(v) { read(); K.on = !!v; save(); }, get begun() { return Object.keys(K.done).length > 0; },
    // the step you are at, or null when it is over
    get step() { if (atTurn !== S.turn) { atTurn = S.turn; at = STEPS.findIndex((s) => !over(s)); } return at < 0 ? null : STEPS[at]; }, get ended() { return S.step === null; }, get part() { return S.ended ? PARTS.length : S.step.part; },
    // the one after it, when that is certain already (a film is fetched ahead)
    get next() { return S.step && !S.step.jobs ? STEPS.slice(at + 1).find((s) => !over(s)) || null : null; },
    did, time: (id) => K.done[id] ?? null, lost: (id) => K.lost[id] || 0, get count() { return Object.keys(K.done).length; }, total: TOTAL,
    // the drives it asks for now
    open() { const s = S.step; if (!S.on || !s) return []; return s.drive ? [s.drive] : (s.jobs || []).filter((id) => !did(id) && has(id)).slice(0, OPEN); }, asks: (id) => S.open().includes(id),
    // how far this part is: { done, of }, in steps; a list of jobs counts each job it needs
    progress(k = S.part) { const p = PARTS[k]; if (!p) return null; let done = 0, of = 0; const most = new Map(); for (const s of p.steps) if (s.jobs && !s.buy) most.set(s.jobs, s.need); else { of++; if (over(s)) done++; } for (const [L, n] of most) { of += n; done += Math.min(n, L.filter(did).length); } return { done, of }; },
    // a step, or one of its jobs, is done: t (s). -> { first, part: a new one has begun, ended }, or null when the story knows nothing of it or does not ask for it yet
    finish(id, t = 1) {
      if (!S.on || !IDS.has(id)) return null; read(); S.turn++; const s = S.step, first = !did(id), was = S.part; if (!first) { if (t < K.done[id] || K.done[id] === 1) { K.done[id] = +t.toFixed(3); save(); } return { id, first, part: null, ended: false }; }
      if (!s || !(idOf(s) === id || (s.jobs || []).includes(id))) return null; K.done[id] = +t.toFixed(3); delete K.lost[id]; save(); return { id, first, part: S.part !== was ? S.part : null, ended: S.ended };
    },
    fail(id) { if (!S.on || !IDS.has(id) || did(id)) return; read(); K.lost[id] = (K.lost[id] || 0) + 1; save(); },
    // everything up to a step is taken as done (the tests and the tools; ?part=3 in the address): the money and the cars stay as they are
    skipTo(part, id = null) { read(); K.on = true; for (const s of STEPS) { if (s.part >= part && (id === null || idOf(s) === id)) break; const i = idOf(s); if (i) K.done[i] ??= 1; else for (const j of s.jobs.slice(0, s.need)) K.done[j] ??= 60; } save(); },
    // from the beginning again: the money and the cars stay
    again() { K = { ...fresh(), on: true }; save(); }, read,
  }; return S;
}

// ---------- somebody speaks: one line after the other. long(id): s its recording lasts, 0 without one
export const SAY = { least: 1.9, most: 7, letter: 0.055, gap: 0.35 };      // s a line without a recording stands, at the least and the most, and for each letter; s between two lines
export const lastsFor = (l, long = 0) => (long > 0 ? long + 0.25 : Math.max(SAY.least, Math.min(SAY.most, 0.9 + l.en.length * SAY.letter)));
export function createTalk(lines, long = () => 0) {
  let k = -1, left = 0; const T = { lines, get now() { return k >= 0 && k < lines.length && left > 0 ? lines[k] : null; }, get k() { return k; }, get over() { return k >= lines.length; }, t: 0,
    // -> the line that begins now, or null
    step(dt) { T.t += dt; if (k >= lines.length) return null; if (k >= 0) { left -= dt; if (left > -SAY.gap) return null; } k++; T.t = 0; if (k >= lines.length) return null; left = lastsFor(lines[k], long(lines[k].id)); return lines[k]; },
    // the next one, at once; the last one: it is over
    skip() { if (k >= lines.length) return; left = -SAY.gap; }, stop() { k = lines.length; left = 0; } }; return T;
}
// where on its way a drive's car is, 0 to 1. P: the missions (missions.js); left: metres to the next box, or null
export function createPlaceOnWay() { let whole = 0, best = 0; return { reset() { whole = best = 0; }, at(P, left) {
  const m = P.now; if (!m) return 0; if (m.route) return Math.max(0, Math.min(1, m.route.u / m.route.len)); if (left == null) return best;
  let more = 0; if (m.way && m.stops.length) { const W = m.way.points, end = W.at(-1).s, b = m.stops[P.k]; if (b && b.at != null) more = end - W[b.at].s; } whole = Math.max(whole, m.way ? m.way.points.at(-1).s : left + more); best = Math.max(best, Math.min(0.999, 1 - (left + more) / Math.max(1, whole))); return best; } }; }
