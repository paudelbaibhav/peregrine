// The story in the game: what ties its rules (story.js), its plan (plot.js) and its words (script.js) to the drive. main.js gives it the few things of the game it needs (`game`) and calls its hooks: frame() once a picture,
// takes(m) before a mission starts, done() when one is over, shows(m) for every gold box. It writes nothing into the physics, and in a room with friends it rests.
// It goes on by itself: a film, then the drive after it; the telephone rings while you drive and is answered without a stop; whatever is asked for has a gold box; people talk on the way. Enter: the next line.
import { SCRIPT } from './script.js'; import { createStory, createTalk, createPlaceOnWay, STEPS_ALL } from '../story.js';
import { PARTS, SAID, PEOPLE, lineOf, linesOf, hasFace } from './plot.js';
import { FILMS, createFilms } from './film.js';
import { createRace } from './race.js';
import { askedFor, newHere } from './first.js';
import { unpackTape } from '../ghost.js';
import { inClass, onMission, metresLeft } from '../missions.js';
import { ringHtml, lineHtml, sceneHtml, byeHtml, jobHtml, bookHtml, SMOOTH } from '../ui/story.js';

export const WAIT = { first: 1.5, film: 0.5, after: 5.5, next: 1.8, ring: 2.3, stand: 1.4 };      // s: from the start of the game; to a film; from a result to what comes next; between two calls; it rings; standing before a scene begins
// a passenger who minds: more than this much sideways or under the brakes (m/s2), felt over `soft` s, frightens once, and again after `rest` s; a knock does at once. upTo: how many are still a smooth ride, and a few bumps
export const CALM = { side: 4.8, brake: 5.2, soft: 0.3, rest: 2.5, upTo: [2, 6] };

// a recording that speaks: an audio of its own, because the game's sound stands still in a menu
export function createVoice(sound) {
  let on = null, lengths = {}; const V = { get lengths() { return lengths; }, long: (id) => (id && lengths[id]) || 0,
    async load() { if (V.asked) return; V.asked = true; try { const r = await fetch('story/voice/lengths.json'); if (r.ok) lengths = await r.json(); } catch { /* no voice: the words alone */ } },
    say(id) { V.stop(); const s = sound(); if (!lengths[id] || !s || s.muted || typeof Audio === 'undefined') return; try { on = new Audio(`story/voice/${id}.mp3`); on.volume = Math.max(0, Math.min(1, s.volume)); if (s.rest) s.rest(lengths[id]); const p = on.play(); if (p) p.catch(() => {}); } catch { on = null; } },
    stop() { if (on) { try { on.pause(); } catch { /* gone */ } on = null; } }, hold(still) { if (on) { try { if (still) on.pause(); else if (on.currentTime < on.duration) on.play().catch(() => {}); } catch { /* gone */ } } },
  }; return V;
}
// how the camera stands in a scene, one after the other: [forward, left, up] of the car's middle where it is and where it looks (m), and how narrow it looks (degrees); it moves by `go` in ten seconds
export const SHOTS = [
  { p: [5.4, 3.3, 1.25], at: [0.2, 0.1, 0.75], fov: 30, go: [-0.5, -0.5, 0] }, { p: [1.9, -3.4, 1.35], at: [0.15, 0.2, 0.95], fov: 34, go: [0.4, 0.1, 0] }, { p: [-6.4, 4.6, 1.9], at: [0.6, 0, 0.7], fov: 32, go: [0.6, -0.4, 0.1] },
  { p: [1.6, 3.1, 1.2], at: [0.1, -0.2, 0.98], fov: 32, go: [-0.35, 0, 0] }, { p: [8.6, -5.2, 0.7], at: [0, 0, 0.8], fov: 27, go: [-0.6, 0.5, 0.1] }, { p: [-3.2, -4.1, 2.6], at: [0.5, 0.2, 0.6], fov: 38, go: [0.3, 0.4, -0.1] } ];

// game: { missions, list, wallet, shop, menu(), sound(), el (the words over the road), film (the element of the films), inRoom(), car, hit(): m/s of the last knock, where(): m round the lap, easy(), carId(), carTitle(), titleOf(id), note(text, s), pad(), clock(): { mode },
//   start(m), lead(m, now), free(), again(): the map's lists are old, change(m): another car for it, need(id): that car comes (a promise), stand(m): the car is put where that drive begins, or where it ends (m, true), dress({ paint, number, faint }): how the car looks,
//   paint(car, colour): its own colour from now on, ownPaint(car), ghostCar(id): a car of light, home(): the car stands at the house, garage() }
export function createPlay(game) {
  const { missions, wallet, shop } = game, byId = new Map(game.list.map((m) => [m.id, m])), S = createStory({ has: (id) => byId.has(id) }), voice = createVoice(game.sound);
  const films = game.film ? createFilms({ el: game.film, volume: () => { const s = game.sound(); return !s || s.muted ? 0 : s.volume; } }) : null;
  let wait = WAIT.first, asking = false, stay = false, seen = false, talk = null, how = null, call = null, scene = null, after = null, job = null, showing = null, film = null, coming = '', shown = '', held = false;      // stay: the story waits until it is asked for again; talk: who speaks now, `how` they are heard; after: a scene that begins when the result has been read
  let run = -1, place = createPlaceOnWay(), queue = [], race = null, tapes = {}, ghost = null, ghostOf = '', scares = 0, push = 0, calm = 0, wasAuto = '', turn = 0;
  const resting = () => !S.on || game.inRoom(), alone = () => S.on && !S.ended, own = () => missions.patient && missions.now && SAID[missions.now.id] ? missions.now : null, free = () => !onMission(missions) && !game.clock().mode;

  // ---------- which gold boxes are there, and as what a drive is driven
  const shows = (m) => (alone() ? !stay && S.asks(m.id) && !m.auto : inClass(m, missions.cls)), jobs = () => S.open().map((id) => byId.get(id)).filter((m) => m && !m.auto);
  const raceOf = (m) => { const r = createRace(m, tapes[m.id] || null, m.route, { easy: game.easy(), carClass: game.carClass(), lost: S.lost(m.id) }); return r; };
  const level = () => (scares <= CALM.upTo[0] ? 0 : scares <= CALM.upTo[1] ? 1 : 2);
  const takes = (m) => { if (!m.tale || resting()) return null; const q = { cls: 'A', carClass: 'A', patient: true }; if (m.race) Object.assign(q, { times: raceOf(m).judge, judged: true }); if (m.slow) q.grade = level; return q; };

  // ---------- Tara's light: only made when a race comes
  async function tapeOf(m) { if (!m || !m.race || m.id in tapes) return; tapes[m.id] = null; try { const r = await fetch(`story/ghosts/${m.id}.json`); if (r.ok) { tapes[m.id] = unpackTape(await r.text()); if (race && race.id === m.id && missions.now === m) race = { ...raceOf(m), id: m.id }; } } catch { /* the others are times alone, then */ } }
  function bring(car) { if (ghostOf === car) return; ghostOf = car; game.ghostCar(car).then((g) => { ghost = g; }).catch((e) => console.warn('no car of light', e)); }

  // ---------- who speaks. h: { face: with their drawing, as on the telephone; card: the words stand under the pay already; then: what comes after the last line }
  function speak(lines, h = {}) { if (talk) hush(); talk = createTalk(lines, voice.long); how = h; }
  function hush() { talk = null; how = null; voice.stop(); }
  function talkStep(dt) { if (!talk) return; const l = talk.step(dt); if (l) voice.say(l.id); if (talk.over) { const f = how.then; hush(); if (f) f(); } }
  // Enter: they are answered at once, or the next line comes
  function answer() { if (resting()) return false; if (call && call.ring > 0) { call.ring = 0; return true; } if (talk) { voice.stop(); talk.skip(); return true; } return false; }
  const paint = () => {
    const quiet = !game.menu().driving, now = talk && talk.now, spoken = !now || voice.long(now.id) > 0; let h = '', c = '';
    if (!quiet && !resting()) { if (scene) { h = sceneHtml(now, { spoken, pad: game.pad(), hint: scene.t < 6 }); c = 'on film'; } else if (call && call.ring > 0) { h = ringHtml(call.who, game.pad()); c = 'on'; } else if (now && !how.card) { h = lineHtml(now, { face: !!how.face, spoken }); c = 'on'; } }
    if (h === shown) return; shown = h; game.el.innerHTML = h; game.el.className = c; if (typeof document !== 'undefined' && document.body && document.body.classList) document.body.classList.toggle('scene', !!scene && !quiet);
  };

  // ---------- a scene: the car stands, and a camera goes round it. then: what comes after it
  function begin(id, then) { hush(); scene = { id, t: 0, k: 0, shot: 0, at: 0, then }; speak(linesOf(id), { then() { const s = scene; scene = null; paint(); if (s && s.then) s.then(); } }); }
  function sceneStep(dt) { scene.t += dt; scene.at += dt; const k = talk ? talk.k : scene.k; if (k !== scene.k && k > 0) { const L = talk.lines, a = L[k - 1], b = L[k]; scene.k = k; if (b && a.who !== b.who && scene.at > 2.2) { scene.shot = (scene.shot + 1) % SHOTS.length; scene.at = 0; } } }
  const shot = () => { if (!scene) return null; const s = SHOTS[(scene.shot + scene.id.length) % SHOTS.length], q = Math.min(1.4, scene.at / 10); return { p: s.p.map((v, i) => v + s.go[i] * q), at: s.at, fov: s.fov, cut: scene.at }; };

  // ---------- films
  const drivesNext = () => { const i = STEPS_ALL.indexOf(S.step); for (const s of STEPS_ALL.slice(i)) if (!s.film) return s.drive ? byId.get(s.drive) : null; return null; };
  function openFilm(id, again = false) {
    voice.load(); film = { id, again }; const M = game.menu(); if (M.page !== 'film') { if (M.driving) M.open('film', 'itself'); else M.to('film'); } if (!films) return filmDone('missing'); films.play(id, filmDone, game.pad()); if (again) return;
    const n = S.next; if (n && n.film) films.soon(n.film); const m = drivesNext(); if (m && m.auto && (!m.car || game.carId() === m.car)) setTimeout(() => { if (film && film.id === id) { game.stand(m); look(); } }, 300);      // (the road of the drive after it is there when it ends)
  }
  function filmDone() {
    const f = film; if (!f) return; film = null; const M = game.menu(); if (f.again) { films.hide(); if (M.page === 'film') M.back(); return; }
    if (f.id === 'f_gift' && !game.ownPaint('khukuri')) game.paint('khukuri', 'tilicho'); S.finish(f.id, 1); game.again(); wait = 0.05; const s = S.step;
    if (s && s.film && M.page === 'film') return openFilm(s.film); if (s && s.film) return; if (films) films.hide(); if (M.page === 'film') M.drive(); if (S.ended) { game.home(); game.note('Every job is open now, and so is every road. The races of the story wait in the book (B)', 12); }
  }

  // ---------- what comes next, while you drive freely
  function flow(dt) {
    if (call) { if (call.ring > 0) { call.ring -= dt; if (call.ring > 0) return; } if (!talk) { const id = call.id; speak(linesOf(id), { face: true, then() { call = null; if (id === 'call_helmet') game.paint('khukuri', 'gurans'); S.finish(id, 1); game.again(); wait = WAIT.next; told = ''; } }); } return; }
    if ((wait -= dt) > 0 || stay || talk) return; if (after) { const a = after; after = null; game.clear(); game.stand(a.m, true); return begin(a.id, () => { wait = WAIT.next; }); }
    const s = S.step; if (!s) return; if (s.film) return openFilm(s.film);
    if (s.call) { call = { id: s.call, who: linesOf(s.call).find((l) => l.who !== 'kriti').who, ring: WAIT.ring }; if (game.sound()) game.sound().chime('phone'); return; }
    if (s.buy) { if (rich()) return finishBuy(); if (told !== 'buy') { told = 'buy'; game.again(); } return; }
    const m = byId.get(s.drive); if (m && m.auto) { if (wasAuto === m.id) { stay = true; wasAuto = ''; game.note('The story waits for you in the book (B)', 6); game.again(); return; } if (m.car && game.carId() !== m.car) return fetchCar(m.car); wasAuto = m.id; return game.start(m); }
    if (m) tapeOf(m); if (told !== S.turn) told = S.turn;
  }
  let told = ''; const rich = () => shop.count > shop.free || game.carId() !== 'khukuri', finishBuy = () => { S.finish('buy', 1); game.again(); wait = 1; told = ''; };
  function fetchCar(id, then = null) { if (coming) return; coming = id; Promise.resolve(game.need(id)).then(() => { coming = ''; if (then) then(); }, () => { coming = ''; if (then) then(); }); }

  // ---------- on a drive: words at their places, the race, and how the passenger feels
  function drive(dt, me) {
    const m = own(); if (!m) return; if (run !== missions.runs) { run = missions.runs; hush(); call = null; place.reset(); queue = [...SAID[m.id].road]; scares = push = calm = 0; race = m.race ? { ...raceOf(m), id: m.id } : null; if (m.race) { tapeOf(m); bring('kaiken'); } missions.goal = null; }
    const going = missions.phase === 'run', at = place.at(missions, metresLeft(missions, game.where())); while (queue.length && (queue[0][0] === 0 || (going && at >= queue[0][0]))) { const [, id, a, b] = queue.shift(), L = linesOf(id, a, b); if (talk) talk.lines.push(...L); else speak(L, { face: /^call_/.test(id) || !!(m.race || m.lead) }); }
    if (!going) return; if (race) { const q = race.at(m.route.u, missions.t); missions.race = Object.assign(missions.race || {}, q, { of: race.of, pass: race.pass, sure: !!tapes[m.id] }); } else if (m.lead) missions.race = { place: 1, gap: 8, who: '', of: 9, pass: 0, sure: true };
    if (m.slow) { const k = Math.min(1, dt / CALM.soft), c = game.car; push += (Math.max(Math.abs(c.ay || 0) / CALM.side, Math.max(0, -(c.ax || 0)) / CALM.brake) - push) * k; calm -= dt; if (calm <= 0 && (push > 1 || game.hit() > 1.2)) { scares++; calm = CALM.rest; push = 0; } missions.felt = { k: level(), n: scares }; }
  }
  function light(dt, me, quiet) { if (!ghost) return; const on = race && race.light && missions.now && missions.now.id === race.id && missions.phase === 'run' && !quiet && !scene; if (on) ghost.update(race.light, missions.t, me.pose, me.eye, me.exposure, dt); else if (ghost.seen) ghost.hide(); }
  // how the car looks: red with its number on the day of the first race; the number a race is driven under; faint, under the paint, while Hari shows it
  function look() {
    const kh = game.carId() === 'khukuri', m = own(), day = alone() && !S.did('f_gift') && !stay && kh, q = { paint: null, number: null, faint: false }; if (resting()) return game.dress(q);
    if (day) { q.paint = 'gurans'; q.number = '7'; } else if (scene && scene.id === 'talk_seven') { q.number = '7'; q.faint = true; } else if (m && m.race) q.number = m.tale < 4 ? '33' : '7'; else if (kh && S.did('call_helmet')) q.number = '7'; game.dress(q);
  }

  // ---------- the page of a job, and the book
  const asked = (m) => { const w = SAID[m.id]; return !w || !w.ask ? [] : [lineOf(...w.ask), ...(w.more ? linesOf(w.more[0], w.more[1], w.more[2] ?? w.more[1]) : [])].filter(Boolean); };
  const openJob = (m) => { job = m; game.menu().open('job', 'itself'); const L = asked(m); if (L.length) speak(L); };
  const go = (m) => { const start = () => game.start(m); game.menu().drive(); if (m.car && game.carId() !== m.car) fetchCar(m.car, start); else start(); };
  const jobRows = () => { const m = job, other = m.car && game.carId() !== m.car; return [{ label: m.race ? 'To the line' : 'Start', go: () => go(m), now: true, big: true, note: other ? `In the ${game.titleOf(m.car)}: it comes from the garage` : '3, 2, 1, and off you go. Crashes cost nothing' }, ...(m.car ? [] : [{ label: 'Change car', go: () => game.change(m), note: `You drive the ${game.carTitle()}` }]), { label: 'Not now', go: () => game.menu().drive(), note: 'You drive on freely' }]; };
  // the car stands in a gold box of the story
  function offer(m) {
    const s = S.step, first = s && s.drive === m.id ? s.first : null; if (m.car && game.carId() !== m.car && m.visit) return fetchCar(m.car, () => { game.stand(m); offer(m); });
    if (first && !(film || scene)) return begin(first, () => { if (m.visit) { S.finish(m.id, 1); game.again(); wait = WAIT.next; told = ''; } else openJob(m); }); if (!m.visit) openJob(m);
  }
  // main.js, when one is over. r: its result (missions.js). -> what stands under the pay
  function done(id, r) {
    const m = byId.get(id), w = SAID[id]; missions.race = missions.felt = null; if (!w || resting()) return ''; hush(); queue = []; wasAuto = ''; const asks = S.asks(id), ok = !m.race || r.k >= 0; if (m.race) { r.place = race ? race.placeOf(r.time) : 0; r.of = race ? race.of : 0; r.pass = m.race.pass; } if (m.slow) r.felt = SMOOTH[r.k];
    if (!ok) S.fail(id); const s = S.step, f = ok && asks ? S.finish(id, r.time) : null; const bad = m.race ? !ok : m.slow || id === 'momo' ? r.k > 1 : false, line = (m.race ? (ok ? w.won : w.lost) : bad && w.sad ? w.sad : w.bye) || null, L = line && lineOf(...line); if (L && (asks || m.race)) speak([L], { card: !m.auto });
    wait = m.auto ? WAIT.film : WAIT.after; told = ''; if (f && f.first && s && s.drive === id && s.then) after = { id: s.then, m }; game.again(); return L && (asks || m.race) && !m.auto ? byeHtml(L) : '';
  }
  // the menu was left, by whatever way
  function closed(p) { if (p === 'film' && film) { const f = film; if (films) films.stop(); if (f.again) { film = null; films.hide(); } else filmDone(); } if (p === 'job') { job = null; if (!scene && !onMission(missions)) hush(); } }

  const met = () => { const L = new Set(); if (S.did('f_gift')) L.add('kaji').add('kriti'); const add = (id) => { for (const l of linesOf(id)) if (hasFace(l.who)) L.add(l.who); }; for (const s of STEPS_ALL) { if (s.call && S.did(s.call)) add(s.call); for (const d of [s.drive, ...(s.jobs || [])]) if (d && S.did(d)) { for (const k of ['first', 'then']) if (s[k]) add(s[k]); const w = SAID[d]; if (w) for (const x of [w.ask, w.bye, ...w.road.map((q) => [q[1]])]) if (x) add(x[0]); } } return Object.keys(PEOPLE).filter((p) => L.has(p)); };
  const nextUp = (L) => `${L.length === 1 ? L[0].title : `${L.length} are waiting`}|on the map${game.pad() ? '' : ', M'}`;
  const toBox = (m) => { stay = false; game.free(); game.lead(m, true); game.again(); };      // (true: its page may open even if the car stands in its box already)
  const jobRow = (m) => ({ label: m.title, value: () => (m.race ? 'race' : ''), go: () => toBox(m), note: 'The small map leads you to its gold box', right: { kind: 'job', m, lines: asked(m) } });
  const lost = () => [{ label: 'Drive on', go: () => game.menu().drive(), now: true, note: 'With friends in one world the story rests. It goes on when you drive alone' }];
  const goOn = () => { stay = false; wasAuto = ''; wait = 0.2; voice.load(); game.again(); game.menu().drive(); };
  const begins = () => { S.on = true; stay = false; wait = 0.2; voice.load(); game.again(); game.menu().drive(); };
  const bookRows = () => {
    if (game.inRoom()) return lost(); if (!S.on) return [{ label: 'Start the story', go: begins, now: true, note: 'Five parts. Your cars and your money stay as they are' }, { label: 'Drive on', go: () => game.menu().drive() }];
    const s = S.step, open = stay ? [] : jobs(), races = S.ended ? [...byId.values()].filter((m) => m.tale && m.race) : [];
    return [...(stay || (s && (s.film || (s.drive && byId.get(s.drive).auto))) ? [{ label: 'Go on with the story', go: goOn, now: true, right: { kind: 'words', title: PARTS[S.part].title, words: PARTS[S.part].about, who: PARTS[S.part].who } }] : []), ...open.map(jobRow), ...(s && s.buy ? [{ label: 'Another car', go: () => game.garage(), now: true, note: 'Buy one, or come in any other car of yours', right: { kind: 'words', title: 'A car nobody knows', who: ['hari'], words: 'Everybody at the track knows the Khukuri by its sound. Buy another car in the garage, or drive up in another one that is yours.' } }] : []),
      ...races.map((m) => ({ label: m.title, value: () => 'race', go: () => go(m), note: 'Drive it again, from its start line', right: { kind: 'job', m, lines: [] } })),
      ...(Object.keys(FILMS).some((f) => S.did(f)) ? [{ label: 'The films', page: 'films', right: { kind: 'words', title: 'The films', words: 'Every film you have seen, to see again.', who: ['kaji', 'kriti'] } }] : []), { label: 'The people', value: () => `${met().length} of ${Object.keys(PEOPLE).filter(hasFace).length}`, right: { kind: 'people', met: met() } }, { label: 'Drive on', go: () => game.menu().drive(), right: { kind: 'words', who: S.ended ? ['kriti', 'kaji'] : PARTS[S.part].who, title: S.ended ? 'Every road is open' : PARTS[S.part].title, words: S.ended ? 'So is every job of the valley, in every class you have a car for.' : PARTS[S.part].about } }];
  };
  const filmRows = () => [...Object.entries(FILMS).filter(([id]) => S.did(id)).map(([id, t]) => ({ label: t, go: () => openFilm(id, true), right: { kind: 'words', title: t, words: PARTS[STEPS_ALL.find((s) => s.film === id).part].title, who: [...new Set((SCRIPT[id] || []).map((l) => l[0]))] } })), { label: 'Back to the book', go: () => game.menu().back() }];
  const head = () => (!S.on ? { part: 'The story', title: 'Number seven', about: 'A father, a daughter, and a number under the paint of an old car.', far: null } : S.ended ? { part: 'The end', title: 'Number seven', about: 'Every road is open, and every job, in every class you have a car for.', far: null } : { part: `Part ${S.part + 1} of ${PARTS.length}`, title: PARTS[S.part].title, about: PARTS[S.part].about, far: S.progress() });
  const book = (rows, at, foot) => bookHtml({ ...head(), right: rows[at] && rows[at].right }, rows, at, foot()), stepWords = () => (S.begun ? 'Go on with the story' : 'Start the story');

  const T = {
    story: S, shows, takes, films, voice, paint, asks: (m) => T.on && S.asks(m.id), asked, toBox, jobRow, answer, offer, done, closed, shot, look, openJobs: () => (stay ? [] : jobs()),
    get on() { return S.on && !game.inRoom(); }, get alone() { return alone(); }, get turn() { return `${S.turn}${stay ? 'w' : ''}`; }, get holds() { return !!scene; }, get ghost() { return ghost; }, get ghostAt() { return ghost && ghost.seen ? ghost.at : null; }, get race() { return race; }, get scene() { return scene; }, get call() { return call; }, get job() { return job; }, get film() { return film; }, get talk() { return talk; }, get stay() { return stay; },
    // what stands at the top of the screen when nothing leads anywhere. No way is shown by itself (Dec 27, "a yellow line that drives me to the highway without any reason"): only to a job picked on the map or in the book
    get aim() { const s = S.step; return !T.on || !free() || call || scene ? '' : stay ? 'The story waits|in the book, B' : s && s.buy && told === 'buy' ? 'Another car|in the garage, or buy one' : jobs().length ? nextUp(jobs()) : ''; },
    // the game is ready. The story asks once, and at every new start of the page: a browser gives a film its sound only after a key
    begin() { if (askedFor === 'off') return; const s = S.step; if (!S.asked || (S.on && s && (s.film || (s.drive && byId.get(s.drive) && byId.get(s.drive).auto)))) asking = true; if (S.on) voice.load(); },
    frame(dt, me, quiet) {
      if (asking && !quiet && !game.inRoom() && (wait -= dt) <= 0) { asking = false; wait = WAIT.film; const s = S.step; if (s && s.film && films) films.soon(s.film); game.menu().open('begin', 'itself'); return; }
      if (quiet !== held) { held = quiet; if (!job) voice.hold(quiet); } if (resting()) { if (talk || call || scene) { hush(); call = scene = null; } if (ghost && ghost.seen) ghost.hide(); look(); return paint(); } if (asking) return paint();
      if (!quiet) { if (scene) { talkStep(dt); if (scene) sceneStep(dt); } else { if (free()) flow(dt); else if (own()) drive(dt, me); talkStep(dt); } } light(dt, me, quiet); look(); paint();
    },
    // a job's page is a menu, where time stands still: its words are spoken all the same
    idle(dt) { if (job && talk) talkStep(dt); }, filmKey(code) { if (films && /^(Enter|NumpadEnter|Space)$/.test(code)) films.skip(); },
    pages: { job: () => (job ? jobRows() : []), book: bookRows, films: filmRows,
      begin: () => [{ label: stepWords(), go: begins, now: true, big: true, note: S.begun ? 'From where you left it' : 'With films, and the sound on. Your cars, your money and your best times stay as they are' }, { label: 'Just drive', go: () => { if (S.on) stay = true; else S.on = false; game.again(); game.menu().drive(); }, note: 'The story can begin at any time: Settings, Gameplay, or the book (B)' }],
      anew: () => [{ label: 'No, leave it', go: () => game.menu().back(), now: true }, { label: 'Yes, from the beginning', go: () => { S.again(); after = null; begins(); }, note: 'The money and the cars stay as they are' }] },
    looks: { job: (rows, at, foot) => (job ? jobHtml(job, asked(job), rows, at, { easy: game.easy(), car: job.car ? game.titleOf(job.car) : game.carTitle(), first: wallet.never(job.id, 'A'), money: wallet.rs, lost: S.lost(job.id), foot: foot() }) : ''), book, films: book, begin: (rows, at, foot) => bookHtml({ ...head(), right: { kind: 'words', who: PARTS[S.part].who, title: S.begun ? PARTS[S.part].title : 'A story in the valley', words: S.begun ? PARTS[S.part].about : 'Five parts, with films in between. All roads are open from the first minute; the jobs open one after the other.' } }, rows, at, '') },
    settings: () => [{ label: 'Story', value: () => (S.on ? 'On' : 'Off'), change: () => { S.on = !S.on; if (S.on) { voice.load(); wait = WAIT.next; stay = false; } game.again(); }, note: S.on ? `Only what the story asks for is there. Off: every job is open, and the story waits where you left it (${S.count} of ${S.total})` : 'Every job is open. On: the story goes on where you left it' }, ...(S.begun ? [{ label: 'The story from the beginning', page: 'anew', note: 'It asks first' }] : [])],
  };
  return T;
}
export default createPlay;
