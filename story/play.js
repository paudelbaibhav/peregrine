// The story in the game: what ties its rules (story.js) and its words to the drive. main.js gives it the few things of the game it needs (`game`) and calls its hooks: frame() once a picture, done() when a job or a page is
// done, takes(m) before a mission starts, shows(m) for every gold box. It writes nothing into the physics, and in a room with friends it rests.
// The phone rings while you drive. Nothing stops you: stand still, or press Enter, and you hear it; Esc puts it into the book for later.
import { createStory, linesOf, createTalk, createPlaceOnWay, lastsFor, isPage, runOf, GIFTS } from '../story.js';
import { SCENES, WORK, CHAPTERS, PEOPLE } from './words.js';
import { KIRTI } from './kirti.js';
import { DRIVES } from './drives.js';
import HIS from './ghosts/times.js';
import { askedFor, newHere } from './first.js';
import { createCompany } from './companion.js';
import { unpackTape, packTape } from '../ghost.js';
import { inClass, onMission, metresLeft, rupees } from '../missions.js';
import { fmtLap } from '../laps.js';
import { ringHtml, lineHtml, byeHtml, callHtml, jobHtml, bookHtml, nameOf } from '../ui/story.js';

const TAPE_AT = 'peregrine.storytape.';
export const WAIT = { first: 2.6, after: 5.5, next: 1.6, stand: 0.9, again: 14, radio: [16, 34], begin: 1.1, slow: 1.2 };
// s: from the start of the game to the first ring; from a result to the next ring; between two calls; standing until a call opens; until it rings a second time; of free driving until the radio speaks; from GO to his words on a page; m/s that count as standing
export const PAGES = CHAPTERS.flatMap((c) => [...c.first, ...c.pages]).filter(isPage).map(runOf);
// the others on the board at the tea shop, from his time on a page: always the same ones for the same page
const seed = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 1000 / 1000;
export const boardOf = (id, yours) => { const his = HIS[id]; return [{ who: 'kirti', time: his }, { who: 'tara', time: his ? Math.round(his * (1.012 + 0.02 * seed(id)) * 1000) / 1000 : null }, { who: 'bikram', time: his ? Math.round(his * (1.05 + 0.03 * seed(id + 'b')) * 1000) / 1000 : null }, { who: 'you', time: yours }].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9)); };

// a recording that speaks: an audio of its own, because the game's sound stands still in a menu
export function createVoice(sound) {
  let on = null, lengths = {}; const V = { get lengths() { return lengths; }, long: (id) => (id && lengths[id]) || 0,
    async load() { try { const r = await fetch('story/voice/lengths.json'); if (r.ok) lengths = await r.json(); } catch { /* no voice: the words alone */ } },
    say(id) { V.stop(); const s = sound(); if (!lengths[id] || !s || s.muted || typeof Audio === 'undefined') return; try { on = new Audio(`story/voice/${id}.mp3`); on.volume = Math.max(0, Math.min(1, s.volume)); if (s.rest) s.rest(lengths[id]); const p = on.play(); if (p) p.catch(() => {}); } catch { on = null; } },
    stop() { if (on) { try { on.pause(); } catch { /* gone */ } on = null; } }, hold(still) { if (on) { try { if (still) on.pause(); else if (on.currentTime < on.duration) on.play().catch(() => {}); } catch { /* gone */ } } },
  }; return V;
}

// game: { missions, list, runs, wallet, shop, menu(), sound(), world, el (the strip over the road), inRoom(), car, where(): m round the lap, standing(): may a call open now, carId(), carTitle(), carClass(), easy(), money(), titleOf(id), note(text, s), pad(),
//   start(m): the mission, timeLap(id), lead(m), free(), again(): the map's lists are old, change(m): another car for it, ghostCar(id): a car of light, best(id), run(): the run that is timed, clock(): { running, t } }
export function createPlay(game) {
  const { missions, wallet, shop } = game, byId = new Map(game.list.map((m) => [m.id, m])), runs = new Map(game.runs.map((r) => [r.id, r])), has = (id) => (isPage(id) ? runs.has(runOf(id)) : byId.has(id));
  const S = createStory({ has }), voice = createVoice(game.sound), it = () => ({ car: game.carId(), did: (id) => S.time(id) != null, stopped: S.stopped, time: S.time('lastpage') ? fmtLap(S.time('lastpage')) : '' });
  let wait = WAIT.first, rang = 0, stood = 0, call = null, job = null, offered = false, talk = null, talkFor = 0, strip = null, radioAt = 0, about = null, bye = null, page = 'none', shown = '', asking = false, seen = 0, ghost = null, ghostOf = '', company = null, companyFor = 0, tapes = {}, stopped = 0, spoke = {}, himFor = null, held = false;
  const place = createPlaceOnWay(), greeted = new Set(), resting = () => !S.on || game.inRoom(), first = (l) => l.lines.find(([w]) => PEOPLE[w]);
  const from = (id) => ({ who: SCENES[id].from, via: SCENES[id].via });

  // ---------- which gold boxes are there, and as what a mission is driven
  const takes = (m) => (!resting() && S.asks(m.id) ? { cls: m.from || 'A', patient: true } : null);
  // (Dec 27, "while on story mode ... should not be able to accept another mission": as long as the story runs only what it asks for is there. After its last race, or switched off, all is there)
  const alone = () => S.on && !S.ended, shows = (m) => (alone() ? S.asks(m.id) : inClass(m, missions.cls) || !!m.tale && S.free(m.id));
  const openJobs = () => S.open().filter((id) => !isPage(id)).map((id) => byId.get(id)), openPages = () => S.open().filter(isPage).map((id) => runs.get(runOf(id)));
  const lead = () => { const m = openJobs()[0]; if (m && S.open()[0] === m.id && !missions.goal && !onMission(missions)) game.lead(m); };

  // ---------- his car of light, and Tara's: only made when somebody is to drive
  async function tapeOf(id) { if (id in tapes) return tapes[id]; tapes[id] = null; try { const r = await fetch(`story/ghosts/${id}.json`); if (r.ok) tapes[id] = unpackTape(await r.text()); } catch { /* without him, then */ } return tapes[id]; }
  function bring(car) { if (ghostOf === car) return; if (ghost) ghost.dispose(); ghost = null; ghostOf = car; game.ghostCar(car).then((g) => { if (ghostOf === car) ghost = g; else if (g) g.dispose(); }).catch((e) => console.warn('no car of light', e)); }
  // does he drive this page with you? Until you have done it once, and whenever you ask for it in the book
  const withHim = (id) => !resting() && PAGES.includes(id) && (himFor === id || S.asks(`p.${id}`));

  // ---------- words over the road
  const paint = () => { const quiet = !game.menu().driving, h = quiet || resting() ? '' : strip ? lineHtml(strip.line) : S.ringing && rang > 0 ? ringHtml(from(S.ringing), game.pad()) : ''; if (h === shown) return; shown = h; game.el.innerHTML = h; game.el.className = h ? 'on' : ''; };
  function say(line, sayIt = true) { strip = { line, left: lastsFor(line.words, voice.long(line.voice)) }; if (sayIt && line.voice) voice.say(line.voice); }
  const his = (id) => linesOf([['kirti', '@' + id]])[0];

  // ---------- a call
  function open(id, by = '') {
    const lines = linesOf(SCENES[id].lines, it()); call = { id, via: SCENES[id].via, lines, at: 0, heard: false }; strip = null; const M = game.menu(); if (M.driving) M.open('call', by); else M.to('call'); speak();
  }
  function speak() { voice.stop(); const l = call.lines[call.at]; if (l.voice) { if (game.sound()) game.sound().chime('tape', true); voice.say(l.voice); } else if (call.lines.findIndex((x) => x.who === l.who) === call.at) hello(l.who); }
  function hello(who) { if (PEOPLE[who]) { greeted.add(who); voice.say('hi_' + who); } }      // (whoever comes to speak says hello in Nepali; the words stand under it)
  function next() { if (call.at < call.lines.length - 1) { call.at++; if (call.at === call.lines.length - 1) heard(); game.menu().show(); speak(); } }
  function heard() { if (call.heard) return; call.heard = true; const q = call.id, was = S.heard.includes(q); S.hear(q); wait = WAIT.next; rang = 0; if (!was) call.gave = present(q); game.again(); }
  // a car that comes with the story. It is in the garage since the moment it was given; whoever had one already got its price
  const gave = {}; function give(car) { if (shop.owns(car)) { wallet.give(shop.price(car)); S.paid(car); gave[car] = 'paid'; } else { shop.give(car); gave[car] = 'car'; } }
  function present(id) { const c = SCENES[id].gives; if (!c || !gave[c]) return ''; const t = game.titleOf(c), w = gave[c] === 'paid' ? `You have a ${t} already, so you get its price: ${rupees(shop.price(c))}` : `The ${t} stands in your garage now`; game.note(w, 9); return w; }
  const callRows = () => {
    if (call.at < call.lines.length - 1) return [{ label: 'Go on', go: next, now: true }, { label: 'Hear it later', go: leave, note: 'It waits in the book' }];
    const o = S.ringing ? [] : S.open(), n = o[0], m = n && !isPage(n) ? byId.get(n) : null, r = n && isPage(n) ? runs.get(runOf(n)) : null, here = m && missions.near === m;
    return [...(r && o.length === 1 ? [{ label: `Drive his page: ${r.title}`, go: () => game.timeLap(r.id), now: true, note: 'The car goes to its start line. He drives ahead' }] : []),
      { label: here ? m.title : 'Drive on', go: () => { game.menu().drive(); if (here) game.offer(m); else if (m) lead(); }, now: !(r && o.length === 1), note: call.gave || (here ? m.line : m && o.length === 1 ? `Next: ${m.title}. The small map leads you there` : o.length > 1 ? `${o.length} things to do. They are in the book (B) and on the map (M)` : '') }];
  };
  const leave = () => { game.menu().back(); };
  // the menu was left, by whatever way: a call that was not heard to its end waits in the book
  function closed(p) { if (p === 'call' && call) { if (!call.heard && S.ringing === call.id) { S.putOff(call.id); game.note('It waits in the book (B)', 4); wait = WAIT.next; rang = 0; } voice.stop(); call = null; } if (p === 'job') { voice.stop(); job = null; } }

  // ---------- the page of a job, and the book
  const asked = (m) => { const w = WORK[m.id]; return w ? linesOf([w.ask], it())[0] : { who: '', words: m.said || m.line }; };
  const jobRows = () => [{ label: 'Start', go: () => { const m = job; game.menu().drive(); game.start(m); }, now: true, big: true, note: '3, 2, 1, and off you go. Crashes cost nothing' }, { label: 'Change car', go: () => game.change(job), note: `You drive the ${game.carTitle()}` }, { label: 'Not now', go: () => game.menu().drive(), note: 'You drive on freely' }];
  const toBox = (m) => { game.free(); game.lead(m, true); };      // (true: its page may open even if the car stands in its box already)
  const jobRow = (m) => ({ label: m.title, value: () => (S.time(m.id) != null ? 'again' : S.on && !S.ended && CHAPTERS[S.chapter].last.includes(m.id) ? 'the big drive' : ''), go: () => toBox(m), note: 'The small map leads you to its gold box', right: { kind: 'job', m, w: asked(m) } });
  const pageOf = (id) => { const r = runs.get(id), shut = !(S.asks(`p.${id}`) || S.free(`p.${id}`)), k = KIRTI[id]; return { kind: 'page', title: r.title, line: `${r.line}${r.about ? `. ${r.about}` : ''}`, shut, over: k && k[0], words: k ? k[1] : '', board: boardOf(id, S.time(`p.${id}`)), road: game.road(id) }; };
  const pageRow = (id, i, book) => { const p = pageOf(id), t = S.time(`p.${id}`); return { label: book ? `His page: ${p.title}` : `${i + 1}. ${p.title}`, value: () => (p.shut ? 'later' : t != null ? fmtLap(t) : 'open'), go: p.shut ? null : () => { himFor = id; game.timeLap(id); }, note: p.shut ? 'His book opens page by page' : t != null ? 'Drive it with him again' : 'The car goes to its start line. He drives ahead of you', right: p }; };
  const lost = () => [{ label: 'Drive on', go: () => game.menu().drive(), now: true, note: 'With friends in one world the story rests. It goes on when you drive alone' }];
  const bookRows = () => {
    if (game.inRoom()) return lost(); if (!S.on) return [{ label: 'Start the story', go: () => { S.on = true; game.again(); wait = 0.8; game.menu().drive(); }, now: true, note: 'Five chapters. Your cars and your money stay as they are' }, { label: 'Drive on', go: () => game.menu().drive() }];
    const o = S.open(), calls = [...(S.ringing ? [S.ringing] : []), ...S.later];
    return [...calls.map((id) => ({ label: `${SCENES[id].via === 'tape' ? 'A tape from' : 'Call'} ${nameOf(SCENES[id].from)}`, value: () => 'new', go: () => open(id), note: SCENES[id].via === 'tape' ? 'Hear it' : 'Hear what it is about', right: { kind: 'call', ...from(id) } })),
      ...o.map((id) => (isPage(id) ? pageRow(runOf(id), 0, true) : jobRow(byId.get(id)))), ...(S.ended ? DRIVES.filter((d) => byId.has(d.id)).map((d) => jobRow(byId.get(d.id))) : []),
      { label: 'All of his pages', page: 'pages', value: () => `${PAGES.filter((p) => S.time(`p.${p}`) != null).length} of ${PAGES.filter((p) => runs.has(p)).length}`, right: { kind: 'words', title: 'His book', words: 'One page for every road of the valley, with his time on it. He drives them with you.' } },
      { label: 'The people', value: () => `${met().length} of ${Object.keys(PEOPLE).length}`, right: { kind: 'people', met: met() } }, { label: 'Drive on', go: () => game.menu().drive(), right: { kind: 'words', title: 'The valley', words: S.ended ? 'The clock runs again.' : 'It is quarter past two, and has been for twenty-four years.' } }];
  };
  const met = () => { const L = new Set(['kirti']); for (const id of S.heard) for (const [w] of SCENES[id].lines) if (PEOPLE[w]) L.add(w); for (const [id, w] of Object.entries(WORK)) if (S.time(id) != null) for (const [x] of [w.ask, ...w.road.map((r) => [r[1]])]) if (PEOPLE[x]) L.add(x); return Object.keys(PEOPLE).filter((p) => L.has(p)); };
  const chapterWords = () => (S.ended ? { chapter: 'The end, and every road is open', title: 'Kirti\u2019s book', about: 'The last page is full. Every job of the valley is open, in every class you have a car for.', need: null } : !S.on ? { chapter: 'The story', title: 'Kirti\u2019s book', about: CHAPTERS[0].about, need: null } : { chapter: `Chapter ${S.chapter + 1} of ${CHAPTERS.length}`, title: CHAPTERS[S.chapter].title, about: CHAPTERS[S.chapter].about, need: S.progress() });
  const book = (rows, at, foot) => bookHtml({ ...chapterWords(), clock: S.ended && S.heard.includes('end5') ? [2, 16] : [2, 15], right: rows[at] && rows[at].right }, rows, at, foot());
  const pagesLook = (rows, at, foot) => bookHtml({ chapter: 'His book', title: 'Every road has a page', about: 'His time is on each of them, and nobody was ever quicker for long.', need: null, clock: S.ended ? [2, 16] : [2, 15], right: rows[at] && rows[at].right }, rows, at, foot());

  // ---------- once a picture. me: { v (m/s), pose, eye, exposure }
  function talkStep(dt, me) {
    const now = missions.now, run = missions.phase === 'run';
    if (now && S.on && WORK[now.id] && missions.patient && talkFor !== missions.runs) { talkFor = missions.runs; talk = createTalk(WORK[now.id].road, it()); place.reset(); spoke = {}; stopped = 0; strip = null; }
    if (!now && talk) { talk = null; if (strip && !strip.stay) strip = null; }
    if (talk && run && !strip) { const l = talk.step(place.at(missions, metresLeft(missions, game.where())), dt, voice.long); if (l) say(l); } else if (talk && run) talk.step(-1, dt);
    if (now && now.id === 'lastpage' && missions.patient && run && company) {
      if (!spoke.start && missions.t > 1) { spoke.start = true; say(his('keepup')); } if (!spoke.end && company.stood && now.route.u > company.u - 45) { spoke.end = true; say(his('yours')); }
      if (company.stood && !stopped && company.beside(game.car)) { spoke.still = me.v < 1 ? (spoke.still || 0) + dt : 0; if (spoke.still > 0.8) { stopped = 1; } } if (stopped === 1 && !strip) { stopped = 2; say(his('beststop')); }
    }
    const c = game.clock(); if (c.running && withHim(game.run()) && !spoke[`p${c.n}`] && c.t > WAIT.begin && KIRTI[game.run()]) { spoke = { [`p${c.n}`]: true }; say(his(game.run())); } if (!c.running && !now && strip && strip.line.voice && KIRTI[strip.line.voice] && !c.mode) { /* it speaks to its end */ }
    if (strip && (strip.left -= dt) <= 0) strip = null;
  }
  function ringStep(dt, me) {
    const id = S.ringing, busy = onMission(missions) || game.clock().mode; if (busy || strip) { stood = 0; return; } wait -= dt; if (wait > 0) return;
    if (!id) { if (about && (radioAt -= dt) <= 0) { const w = S.radio(about, fmtLap); about = null; if (game.sound()) game.sound().chime('radio'); say({ who: 'binu', words: w, over: '', voice: null }); } return; }
    if (rang === 0 || (rang === 1 && seen > WAIT.again)) { rang++; seen = 0; const v = SCENES[id].via; if (game.sound() && v !== 'here') game.sound().chime(v); } seen += dt;
    stood = me.v < WAIT.slow && game.standing() ? stood + dt : 0; if (stood > WAIT.stand) { stood = 0; open(id, 'itself'); }
  }
  function ghostStep(dt, me, quiet) {
    const m = missions.now, who = m && m.company, c = game.clock(), on = c.running && withHim(game.run()); if (who) { bring(who.car); if (companyFor !== missions.runs) { companyFor = missions.runs; company = null; const n = missions.runs; tapeOf(m.id).then((t) => { if (t && missions.runs === n && missions.now === m) company = createCompany(t, m.route, { stop: who.stop ? stopOf(m, who.stop) : null, beside: who.beside || 0 }); }); } }
    else { company = null; if (c.mode && withHim(game.run())) { bring('khukuri'); tapeOf(game.run()); } else if (ghost && ghost.seen) ghost.hide(); }
    if (!ghost) return; if (quiet || !(who ? company : on)) { if (ghost.seen) ghost.hide(); return; }
    if (who) { if (missions.phase === 'run') company.step({ u: Math.max(0, m.route.u), v: me.v }, dt); ghost.update(company, 0, me.pose, me.eye, me.exposure, dt); } else ghost.update(tapes[game.run()], c.t, me.pose, me.eye, me.exposure, dt);
  }
  // where along a drive's way a spot of a road is
  const stopOf = (m, [road, at]) => { const q = game.spot(road, at), P = m.route.points; let b = 0; for (let i = 0; i < P.length; i++) if (P[i].R === q.R && Math.abs(P[i].i - q.i) < Math.abs(P[b].R === q.R ? P[b].i - q.i : 1e9)) b = i; return P[b].s; };

  const T = {
    story: S, shows, takes, withHim, get on() { return S.on && !game.inRoom(); }, get alone() { return alone(); }, get turn() { return S.turn; }, get ghostAt() { return ghost && ghost.seen ? ghost.at : null; }, get ghost() { return ghost; }, get company() { return company; }, voice, paint,
    asks: (m) => T.on && S.asks(m.id), openJobs, openPages, open: (id) => open(id), toBox, jobRow, pageRow, asked,
    // the game is ready: whoever is new is in the story at once, whoever has played before is asked, once
    begin() { if (S.asked) { if (S.on) { voice.load(); lead(); } return; } if (newHere || askedFor === 'on') { S.on = true; voice.load(); game.again(); } else asking = true; },
    frame(dt, me, quiet) {
      if (asking && !quiet && !game.inRoom() && (wait -= dt) <= 1) { asking = false; wait = WAIT.next; game.menu().open('begin', 'itself'); return; }
      if (quiet !== held) { held = quiet; if (!call && !job) voice.hold(quiet); } if (resting()) { if (strip) { strip = null; voice.stop(); } if (ghost && ghost.seen) ghost.hide(); return paint(); }
      if (!quiet) { ringStep(dt, me); talkStep(dt, me); } ghostStep(dt, me, quiet); paint();
    },
    // Enter while it rings
    answer() { if (resting() || !S.ringing || rang < 1 || strip || onMission(missions) || game.clock().mode) return false; open(S.ringing, 'itself'); return true; },
    // a job or a page is done. -> what its result says under the pay
    done(id, time) {
      bye = null; if (resting()) return ''; const was = S.chapter, asked = S.asks(id), r = S.finish(id, time, { stopped: stopped > 0 }); himFor = null; if (!r) return ''; if (r.first) for (const c of r.gifts) give(c);
      wait = WAIT.after; rang = 0; const m = byId.get(id), run = runs.get(runOf(id)); about = { title: m ? m.title : run.title, time }; radioAt = WAIT.radio[0] + Math.random() * (WAIT.radio[1] - WAIT.radio[0]); game.again();
      if (r.first && !r.scenes.length) lead(); const w = WORK[id] && WORK[id].bye; bye = asked && w ? linesOf([w], it())[0] : null; if (r.first && isPage(id)) { const k = HIS[runOf(id)]; bye = { who: 'kirti', words: k && time < k ? 'You were quicker than he was. Your time stands above his now.' : 'The page is yours too now. Your time stands under his.' }; } return byeHtml(bye);
    },
    offer(m) { if (S.ringing) return open(S.ringing, 'itself'); job = m; game.menu().open('job', 'itself'); const w = asked(m).who; if (!greeted.has(w)) hello(w); },      // (somebody waits on the phone: the call first, and the job at its end)
    closed, get call() { return call; }, get job() { return job; },
    pages: { call: () => (call ? callRows() : []), job: () => (job ? jobRows() : []), book: bookRows, pages: () => (game.inRoom() ? lost() : PAGES.filter((p) => runs.has(p)).map((p, i) => pageRow(p, i, false))),
      begin: () => [{ label: 'Start the story', go: () => { S.on = true; voice.load(); game.again(); wait = 0.8; game.menu().drive(); }, now: true, big: true, note: 'It begins with a phone call. Your cars, your money and your best times stay as they are' }, { label: 'Keep every job open', go: () => { S.on = false; game.again(); game.menu().drive(); }, note: 'As it was. The story can begin at any time: Settings, Gameplay, or the book (B)' }] },
    looks: { call: (rows, at, foot) => (call ? callHtml(call, rows, at) : ''), job: (rows, at, foot) => (job ? jobHtml(job, asked(job), rows, at, { cls: job.from || 'A', easy: game.easy(), carClass: game.carClass(), car: game.carTitle(), first: wallet.never(job.id, job.from || 'A'), money: wallet.rs, foot: foot() }) : ''), book, pages: pagesLook,
      begin: (rows, at, foot) => bookHtml({ chapter: 'New in the valley', title: 'Kirti\u2019s book', about: CHAPTERS[0].about, need: null, clock: [2, 15], right: { kind: 'words', title: 'A story now goes through the valley', words: 'Five chapters, twelve people and seven drives of its own. The jobs open a few at a time. All roads are open from the first minute.' } }, rows, at) },
    // your own drives of the two races with company: kept, the best of each, for whoever wants to be Kirti (Settings, Checks)
    drives: [...PAGES, ...DRIVES.filter((d) => d.company).map((d) => d.id)], tape(id) { try { return localStorage.getItem(TAPE_AT + id); } catch { return null; } },
    keepTape(id, tape, time) { const was = unpackTape(T.tape(id) || ''); if (was && was.time <= time) return; const t = packTape(tape, time); if (t) try { localStorage.setItem(TAPE_AT + id, t); } catch { /* the store is full or blocked */ } },
    settings: () => [{ label: 'Story', value: () => (S.on ? 'On' : 'Off'), change: () => { S.on = !S.on; if (S.on) { voice.load(); wait = WAIT.next; } game.again(); }, note: S.on ? `Only the jobs of the story are there, a few at a time. Off: every job is open, and the story waits where you left it (${S.count} of ${S.total} done)` : 'Every job is open. On: the story goes on where you left it' }],
  };
  return T;
}
export default createPlay;
