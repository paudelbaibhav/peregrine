// Watching a drive again (Dec 23): plays the tape (replay.js) with the film crew (replaycam.js), and is the bar under the picture: pause, a few seconds back or on,
// slower, another camera, a photo. No Three.js here: what belongs to the game is asked for through `game` (main.js); test/replay.mjs and tools/measure/screens.mjs run it.
// It has no keys of its own: it is a page of the pause menu, so the keys of the drive are free while it shows, and Esc leads back out as everywhere.
//   game: { before(): a physics step is about to be made; step(input, held, quiet); event(e); damage(hits, n); jumped(far): the car is somewhere else now;
//           keep(): puts away what the film would change besides the car, -> gives it back; sound(on); photo(); leave() }
import { createPlayer } from './replay.js';
export const SHOW = { speeds: [1, 0.5, 0.25], skip: 5, hide: 3.5, views: ['road', 'chase', 'far', 'hood', 'cockpit'], names: { road: 'Roadside', chase: 'Chase', far: 'Far', hood: 'Bonnet', cockpit: 'First person' }, work: 3 };
const DT = 1 / 240, clock = (n) => { const s = Math.max(0, Math.floor(n * DT + 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// one row of the page that offers what there is to watch
export const offerWords = (o, fmt) => (o.id === 'lap' ? { label: o.name ? `The ${o.name} run` : 'The last lap', value: fmt(o.time), note: o.best ? `Your best ${o.name ? 'time' : 'lap'} so far` : o.name ? 'From its start to its finish' : 'From the line to the line' }
  : o.id === 'crash' ? { label: 'The crash', value: `${Math.round((o.to - o.from) * DT)} s`, note: 'What led to it, the hit, and where it all came to rest' } : { label: 'The whole drive', value: clock(o.to - o.from), note: 'Everything since you set off, eight minutes at the most' });

export function createShow({ tape, crew, game, el, views = SHOW.views }) {
  const S = { crew, on: false, playing: false, speed: 1, view: 'road', acc: 0, idle: 0 }; let player = null, film = null, live = null, back = null, shown = '', want = null, pad = false, hidden = false, bits = null, still = 0;
  const running = () => S.playing && !player.done;
  S.open = (id) => {
    const o = tape.offers().find((x) => x.id === id); if (S.on || !o) return false; tape.on = false;
    live = tape.save(); back = game.keep(); player = createPlayer(tape, o.from, o.to, { step: game.step, event: game.event, damage: game.damage }); film = crew.film(tape, o.from, o.to);
    Object.assign(S, { on: true, playing: true, speed: 1, view: 'road', acc: 0, idle: 0, ended: false }); crew.forget(); player.seek(o.from); game.jumped(true); film.at(o.from); film.work(120); hidden = false; shown = ''; paint(); game.sound(true); return true;
  };
  // the drive goes on exactly where it was left
  S.close = () => { if (!S.on) return; S.on = S.playing = false; want = null; tape.load(live); back(); player = film = live = back = null; tape.on = true; tape.cut(); game.sound(false); if (el) { el.style.display = 'none'; el.className = shown = ''; } };
  S.play = (on = !running()) => { if (!S.on) return; if (on && player.done) jump(player.from); S.ended = false; S.playing = on; S.idle = 0; still = 3; game.sound(running()); paint(); };
  const jump = (n) => { player.seek(n); S.acc = 0; still = 3; crew.forget(); game.jumped(true); };
  S.skip = (sec) => { want = (want ?? player.n) + sec * 240; };
  S.slower = (by) => { const L = SHOW.speeds; S.speed = L[Math.max(0, Math.min(L.length - 1, L.indexOf(S.speed) + by))]; };
  S.next = () => { S.view = views[(views.indexOf(S.view) + 1) % views.length]; crew.forget(); still = 3; };
  S.show = (on) => { hidden = !on; if (!on && running()) S.play(false); still = 3; paint(); };      // (while the photo page is open the bar is away)
  const DO = { play: () => S.play(), back: () => S.skip(-SHOW.skip), on: () => S.skip(SHOW.skip), slower: () => S.slower(1), faster: () => S.slower(-1), speed: () => { const L = SHOW.speeds; S.speed = L[(L.indexOf(S.speed) + 1) % L.length]; }, view: () => S.next(), photo: () => { S.play(false); game.photo(); }, leave: () => game.leave() };
  S.do = (what) => { if (!S.on || !DO[what]) return false; S.idle = 0; DO[what](); if (S.on) paint(); return true; };
  // the keys of the drive, with the closest meaning; the controller's buttons the same
  const KEY = { Space: 'play', ArrowLeft: 'back', KeyA: 'back', ArrowRight: 'on', KeyD: 'on', ArrowDown: 'slower', KeyS: 'slower', ArrowUp: 'faster', KeyW: 'faster', KeyV: 'view', Enter: 'photo', NumpadEnter: 'photo' }, PAD = { 0: 'play', 14: 'back', 15: 'on', 13: 'slower', 12: 'faster', 5: 'view', 2: 'photo' };
  S.key = (code, repeat) => (repeat && !/^(back|on)$/.test(KEY[code]) ? false : S.do(KEY[code])); S.pad = (b) => S.do(PAD[b]); S.usePad = (on) => { if (on !== pad) { pad = on; if (S.on) paint(); } };
  S.wake = () => { S.idle = 0; };

  // one picture's worth: makes the steps, -> { dt: how much time went by in the film, acc: the share of a step that is over, draw: is there anything new to see }
  S.frame = (dt) => {
    film.work(SHOW.work); let hop = false;
    if (want != null) { const n = Math.max(player.from, Math.min(player.to, want)); want = null; if (S.ended && n < player.to) S.playing = true; S.ended = false; jump(n); game.sound(running()); paint(); }      // (from the end it plays on, as every player does)
    const go = running() ? dt * S.speed : 0; S.acc += go;
    while (S.acc >= DT) { game.before(); if (!player.next()) { S.acc = 0; break; } if (player.jumped) hop = true; S.acc -= DT; }
    if (hop) { crew.forget(); game.jumped(false); } if (player.done && S.playing) { S.playing = false; S.ended = true; S.idle = 0; still = 3; game.sound(false); paint(); }
    S.idle = S.playing ? S.idle + dt : 0; const q = S.shot(); if (q !== last) { last = q; still = 3; } const draw = S.playing || still > 0; if (still > 0) still--; follow(); return { dt: go, acc: S.acc / DT, draw };
  };
  // who films now: { kind: 'road', x, y, z ... }, or a view of the car's own cameras (cameras.js), by name
  const ride = Object.fromEntries([...views, 'far'].map((v) => [v, { kind: v }])); let last = null;
  S.shot = () => (S.view !== 'road' ? ride[S.view] : film.at(Math.min(player.n, player.to - 1)) || ride.far);      // (the crew is still on its way: along with the car till then)
  Object.defineProperties(S, { n: { get: () => (player ? player.n : 0) }, player: { get: () => player }, film: { get: () => film }, live: { get: () => live } });

  // for the ears: how far the car is from the camera (m; dx.. from the camera to it, yaw where the camera looks), on which side, and in slow motion everything a little further off (sound/mixer.js)
  S.away = (dx, dy, dz, yaw) => { const d = Math.hypot(dx, dy, dz); return { d, soft: S.speed < 1 ? 0.55 : 1, pan: d > 1 ? (dx * Math.sin(yaw) - dy * Math.cos(yaw)) / d : 0 }; };

  // ---------- the bar
  function paint() {
    if (!el) return; el.style.display = S.on && !hidden ? 'block' : 'none'; if (!S.on || hidden) { el.className = shown = ''; return; }
    const P = player, at = (n) => ((n - P.from) / (P.to - P.from) * 100).toFixed(2), k = (a, b) => `<kbd>${pad ? b : a}</kbd>`, b = (id, words, key) => `<button tabindex="-1" data-do="${id}">${words}${key}</button>`;
    const html = `<div class="line" data-line="1"><i></i>${tape.events('crash', P.from, P.to).map((c) => `<b style="left:${at(c.n)}%"></b>`).join('')}<u></u></div><div class="row">${b('back', '5 s back', k('←', '←'))}${b('play', running() ? 'Pause' : P.done ? 'Play again' : 'Play', k('Space', 'A'))}${b('on', '5 s on', k('→', '→'))}<em></em><span></span>`
      + `${b('speed', `Speed <strong>${{ 1: 'Full', 0.5: 'Half', 0.25: 'Quarter' }[S.speed]}</strong>`, k('↑ ↓', '↑ ↓'))}${b('view', `Camera <strong>${SHOW.names[S.view] || S.view}</strong>`, k('V', 'RB'))}${b('photo', 'Photo', k('Enter', 'X'))}${b('leave', 'Leave', k('Esc', 'B'))}</div>`;
    if (html !== shown) { shown = html; el.innerHTML = html; const q = (s) => (el.querySelector ? el.querySelector(s) : null); bits = { fill: q('.line i'), knob: q('.line u'), time: q('.row em'), was: '', away: null }; } follow();
  }
  function follow() {
    if (!bits || !player) return; const f = (player.n - player.from) / (player.to - player.from); if (bits.fill) { bits.fill.style.transform = `scaleX(${f.toFixed(4)})`; bits.knob.style.left = `${(f * 100).toFixed(2)}%`; }
    const t = `${clock(player.n - player.from)} / ${clock(player.to - player.from)}`; if (t !== bits.was) { bits.was = t; if (bits.time) bits.time.textContent = t; }
    const away = S.playing && S.idle > SHOW.hide; if (away !== bits.away) { bits.away = away; el.className = away ? 'on away' : 'on'; }
  }
  if (el && el.addEventListener) {
    let drag = false; const seek = (e) => { const L = el.querySelector && el.querySelector('.line'); if (!L) return; const r = L.getBoundingClientRect(); want = player.from + Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))) * (player.to - player.from); S.idle = 0; };
    el.addEventListener('mousedown', (e) => e.preventDefault());      // (a button must not keep the space bar for itself)
    el.addEventListener('pointerdown', (e) => { if (S.on && e.target.closest && e.target.closest('.line')) { drag = true; seek(e); } }); addEventListener('pointermove', (e) => { if (!S.on) return; if (e.movementX || e.movementY) S.idle = 0; if (drag) seek(e); }); addEventListener('pointerup', () => { drag = false; });
    el.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) S.do(b.dataset.do); });
  }
  return S;
}
