// Story mode (Dec 27, his yes: "Build all the chapters of story mode"): five chapters over the missions that are there, the timed tracks as pages of a grandfather's book, and seven drives of its own.
// This file is its rules and its memory: what is open, what comes next, which calls wait. Plain logic (tested in Node, test/story.mjs). Its words: story/words.js, story/kirti.js; its drives: story/drives.js;
// what is seen of it: ui/story.js; what ties it to the game: story/play.js. The physics never reads any of it.
//
// The rules (from the plan): two to four things are open at a time; any three jobs and one page bring on the chapter's big drive; money and time never stop the story; all roads are open from the first minute;
// what was done stays open for good, in every class whose cars you have. A switch (Settings, Gameplay) opens every job, as before the story.
import { CHAPTERS, SCENES, WORK, RADIO, RADIO_AFTER } from './story/words.js';
import { KIRTI } from './story/kirti.js';
import { DRIVES } from './story/drives.js';

export const STORY = 'peregrine.story', OPEN = { jobs: 3, pages: 1, late: 2 };      // how many of a chapter's jobs and pages are open at a time; late: jobs, once its big drive is
export const GIFTS = { bowie: { how: 'gives' }, talwar: { how: 'lends', until: 'lastpage' } };      // the cars that come with the story (their price in money for whoever owns one already)
export const isPage = (id) => id.startsWith('p.'), runOf = (id) => id.slice(2);
const isDrive = (id) => DRIVES.some((d) => d.id === id), N = CHAPTERS.length;
const itemsOf = (c) => [...c.first, ...c.jobs, ...c.pages, ...c.last];
export const chapterOf = (id) => CHAPTERS.findIndex((c) => itemsOf(c).includes(id));      // 0 the first; -1: not in the story

const text = (x) => typeof x === 'string', ids = (a) => (Array.isArray(a) ? [...new Set(a.filter(text))] : []);
const KNOWN = new Set(CHAPTERS.flatMap(itemsOf));
export const fresh = () => ({ v: 1, on: null, done: {}, heard: [], wait: [], later: [], gifts: {}, stopped: false, radio: 0 });      // on: null: never asked yet
// what was kept, made safe: whatever is not ours is left out, never an error
export function readStory(raw) {
  const S = fresh(); let o; try { o = JSON.parse(raw); } catch { return S; } if (!o || typeof o !== 'object' || o.v !== 1) return S;
  S.on = typeof o.on === 'boolean' ? o.on : null; for (const [id, t] of Object.entries(o.done && typeof o.done === 'object' ? o.done : {})) if (KNOWN.has(id)) S.done[id] = t > 0 && Number.isFinite(t) ? t : 1;
  for (const k of ['heard', 'wait', 'later']) S[k] = ids(o[k]).filter((x) => SCENES[x]); for (const [c, g] of Object.entries(o.gifts && typeof o.gifts === 'object' ? o.gifts : {})) if (GIFTS[c]) S.gifts[c] = g === 'paid' ? 'paid' : 'car';
  S.stopped = o.stopped === true; S.radio = Number.isInteger(o.radio) && o.radio >= 0 ? o.radio : 0; return S;
}

// has: is this job, drive or page there in this world (a world without it goes on without it)
export function createStory({ store = () => localStorage, has = () => true } = {}) {
  let K = fresh(), list = [], listAt = -1; const read = () => { try { const raw = store().getItem(STORY); if (raw) K = readStory(raw); } catch { /* storage blocked: it lasts until the page is closed */ } }, save = () => { S.turn++; try { store().setItem(STORY, JSON.stringify(K)); } catch { /* the same */ } }; read();
  const did = (id) => id in K.done || !has(id), jobsOf = (c) => [...c.first, ...c.jobs].filter((id) => !isPage(id) && !isDrive(id)), pagesOf = (c) => [...c.first, ...c.pages].filter(isPage);
  const count = (L) => L.filter(did).length, enough = (c) => c.first.every(did) && count(jobsOf(c)) >= Math.min(c.need.jobs, jobsOf(c).length) && count(pagesOf(c)) >= Math.min(c.need.pages, pagesOf(c).length), over = (c) => enough(c) && c.last.every(did);
  const trigger = (key, out) => { if (SCENES[key] && !K.heard.includes(key) && !K.wait.includes(key) && !K.later.includes(key)) { K.wait.push(key); out.scenes.push(key); const g = SCENES[key].gives; if (g && !K.gifts[g]) { K.gifts[g] = 'car'; out.gifts.push(g); } } };
  const S = { turn: 0,      // (counts every change, so that whoever draws a list of it knows when to make it anew)
    get asked() { return K.on !== null; }, get on() { return K.on === true; }, get begun() { return Object.keys(K.done).length > 0 || K.heard.length > 0; },
    // the switch. Off: every job is open, as without a story; what was done is kept, and on again it goes on from there
    set on(v) { read(); K.on = !!v; if (v && !S.begun && !K.wait.length) trigger('start', { scenes: [], gifts: [] }); save(); },
    // the chapter you are in: 0 to 4; 5: it is over
    get chapter() { const k = CHAPTERS.findIndex((c) => !over(c)); return k < 0 ? N : k; }, get ended() { return S.chapter === N; }, get stopped() { return K.stopped; },
    did, time: (id) => K.done[id] ?? null, get gifts() { return { ...K.gifts }; }, get count() { return Object.keys(K.done).length; }, total: CHAPTERS.flatMap(itemsOf).length,
    // how far the chapter is: { jobs, needJobs, pages, needPages, big }
    progress(k = S.chapter) { const c = CHAPTERS[k]; if (!c) return null; return { jobs: count(jobsOf(c)), needJobs: Math.min(c.need.jobs, jobsOf(c).length), pages: count(pagesOf(c)), needPages: Math.min(c.need.pages, pagesOf(c).length), big: enough(c) }; },
    // what the story asks for now, the most pressing first
    open() { if (listAt !== S.turn) { list = S.look(); listAt = S.turn; } return list; },      // (asked many times a second, and new only when something changed)
    look() {
      const c = CHAPTERS[S.chapter]; if (!S.on || !c) return []; const next = c.first.find((id) => !did(id)); if (next) return [next]; const big = enough(c), L = big ? [c.last.find((id) => !did(id))] : [];
      return [...L, ...c.jobs.filter((id) => !did(id)).slice(0, big ? OPEN.late : OPEN.jobs), ...c.pages.filter((id) => !did(id)).slice(0, OPEN.pages)];
    },
    asks: (id) => S.open().includes(id),
    // open for good, beside what the story asks for: what was done, and what was left behind in a chapter that is over. Without the story, or after it: all but the story's own drives, and those once they were driven
    free(id) { const k = chapterOf(id); if (isDrive(id)) return id in K.done && (S.ended || !S.on); if (!S.on || S.ended || k < 0) return true; return id in K.done || k < S.chapter; },
    // a job, a drive or a page is done: t (s). -> { scenes, gifts, back: a lent car that is yours now, chapter: a new one has begun, ended }, or null when it changes nothing of the story
    finish(id, t = 1, { stopped = false } = {}) {
      if (!S.on || !KNOWN.has(id)) return null; read(); listAt = -1; const was = S.chapter, first = !(id in K.done), out = { id, first, scenes: [], gifts: [], back: null, chapter: null, ended: false }; if (!first) { if (t < K.done[id] || K.done[id] === 1) { K.done[id] = +t.toFixed(3); save(); } return out; }
      if (!S.asks(id) && !S.free(id)) return null; const c = CHAPTERS[was], had = c ? enough(c) : true; K.done[id] = +t.toFixed(3); if (id === 'lastpage') K.stopped = stopped;
      trigger(id, out); if (c && !had && enough(c)) trigger(`ready${was + 1}`, out); if (S.chapter !== was) { trigger(`end${was + 1}`, out); if (S.chapter < N) { out.chapter = S.chapter; trigger(`begin${S.chapter + 1}`, out); } else out.ended = true; }
      for (const [car, g] of Object.entries(GIFTS)) if (g.until === id && K.gifts[car] === 'car') out.back = car; save(); return out;
    },
    // a gift that was paid out in money, because the car was there already
    paid(car) { read(); K.gifts[car] = 'paid'; save(); },
    // the calls: the one that rings now; heard to its end; put off ("read it later": it waits in the book)
    get ringing() { return S.on ? K.wait[0] || null : null; }, get later() { return [...K.later]; }, get heard() { return [...K.heard]; },
    hear(id) { read(); K.wait = K.wait.filter((x) => x !== id); K.later = K.later.filter((x) => x !== id); if (SCENES[id] && !K.heard.includes(id)) K.heard.push(id); save(); },
    putOff(id) { read(); if (!K.wait.includes(id)) return; K.wait = K.wait.filter((x) => x !== id); if (!K.later.includes(id)) K.later.push(id); save(); },
    // the next thing the radio says; about: { title, time } of what was driven
    radio(about, fmt) { read(); const L = S.ended ? RADIO_AFTER : RADIO, w = L[K.radio % L.length]; K.radio++; save(); return w.replace('{title}', about.title).replace('{time}', fmt(about.time)); },
    // from the beginning again (Settings): the money and the cars stay
    again() { K = { ...fresh(), on: true, gifts: K.gifts }; trigger('start', { scenes: [], gifts: [] }); save(); },
    read,
  }; return S;
}

// a line as it is shown: { who, words, over (a tape's Nepali), voice (its recording's name) }; `it`: { car, did, stopped, time }: which of the lines are for this player
export function linesOf(L, it = {}) {
  const only = (c) => !c || (c === 'khukuri' ? it.car === 'khukuri' : c === 'other' ? it.car !== 'khukuri' : c === 'stopped' ? !!it.stopped : c === 'nostop' ? !it.stopped : c.startsWith('did:') ? !!it.did && it.did(c.slice(4)) : c.startsWith('not:') ? !it.did || !it.did(c.slice(4)) : true);
  return L.filter(([, , c]) => only(c)).map(([who, w, , via]) => { const k = w[0] === '@' ? w.slice(1) : null; return k ? { who, words: KIRTI[k][1], over: KIRTI[k][0], voice: k } : { who, words: w.replace('{time}', it.time || ''), over: '', voice: null, ...(via ? { via } : {}) }; });
}

// ---------- what is said on the way: one line at a time, each at its place, none when it is too late for it. at: 0.4 = four tenths of the first part of the way, 1.4 = of the second
export const SAY = { least: 3.6, most: 8.5, letter: 0.062, rest: 2.2, late: 0.22 };      // s a line stands, at the least and the most; s for each letter; s of quiet after it; how much of a part it may be late
export const lastsFor = (w, voice = 0) => Math.max(voice + 0.6, Math.min(SAY.most, Math.max(SAY.least, 1.4 + w.length * SAY.letter)));
export function createTalk(road, it = {}) {
  const L = road.map(([at, who, w, c]) => ({ at, ...linesOf([[who, w, c]], it)[0] })).filter((q) => q.words); let k = 0, left = 0, now = null;
  const T = { get now() { return now; }, lines: L,
    // at: where on the way; dt: s; long(voice): s a recording lasts, 0 without one. -> a line that begins now, or null
    step(at, dt, long = () => 0) {
      if (left > 0) { left -= dt; if (left <= SAY.rest) now = null; if (left > 0) return null; } while (k < L.length && at > L[k].at + SAY.late && k + 1 < L.length && at >= L[k + 1].at) k++;
      if (k >= L.length || at < L[k].at) return null; now = L[k++]; left = lastsFor(now.words, long(now.voice)) + SAY.rest; return now;
    },
    hush() { now = null; left = 0; k = L.length; } }; return T;
}
// where on its way a mission's car is, as createTalk counts it. P: the missions (missions.js); left: metres to the next box, or null
export function createPlaceOnWay() { let k = -1, whole = 0, best = 0; return { reset() { k = -1; whole = best = 0; }, at(P, left) { if (P.now.route) return Math.max(0, Math.min(1, P.now.route.u / P.now.route.len)); if (left == null) return Math.max(0, k) + best; if (P.k !== k) { k = P.k; whole = left; best = 0; } if (left > whole) whole = Math.max(whole, Math.min(left, whole + 40)); best = Math.max(best, Math.min(0.999, 1 - left / Math.max(1, whole))); return k + best; } }; }
