// The films of the story (Dec 27): one after the other over the whole screen, each a video of its own (story/films/<id>.mp4), with its English words from <id>.json: { length, cues: [[from, to, who, English, Nepali], ...] } (s).
// The page of the menu under it is `film` (main.js), so the game stands still meanwhile. Where a film is not there or cannot be played, the story goes on without it: nobody is ever stuck.
export const FILM = { wait: 9, stuck: 14, hint: 5 };      // s until the first picture must be there; s it may stand still in the middle; s the line about skipping shows
export const FILMS = { f_start: 'Number seven', f_call: 'The roadside', f_bridge: 'The other way', f_hospital_drive: 'Talk to me', f_hospital: 'The red lamp', f_secret: 'What nobody tells her', f_gift: 'Close your eyes', f_arrive: 'Whose car?', f_end: 'Right on time' };
export const cueAt = (cues, t) => { for (const c of cues || []) if (t >= c[0] && t < c[1]) return c; return null; };
export const fileOf = (id, kind = 'mp4') => `story/films/${id}.${kind}`;

// el: the element over everything (index.html #film); volume(): 0 to 1
export function createFilms({ el, volume = () => 1, page = typeof document === 'undefined' ? null : document }) {
  const ready = new Map(); let now = null;      // ready: id -> { video, cues }: on its way, or here
  const clock = () => performance.now() / 1000;
  function fetchOne(id) {
    if (ready.has(id)) return ready.get(id); const v = page.createElement('video'), q = { id, video: v, cues: [], bad: false }; v.preload = 'auto'; v.playsInline = true; v.disablePictureInPicture = true; v.muted = true; v.src = fileOf(id); v.addEventListener('error', () => { q.bad = true; }); ready.set(id, q);
    fetch(fileOf(id, 'json')).then((r) => (r.ok ? r.json() : null)).then((o) => { if (o && Array.isArray(o.cues)) q.cues = o.cues; }).catch(() => {}); return q;
  }
  const words = (c) => { const h = c ? c[3] : ''; if (now.said === h) return; now.said = h; now.sub.textContent = h; now.sub.className = h ? 'sub on' : 'sub'; };
  function end(how) { if (!now) return; const q = now; now = null; try { q.video.pause(); } catch { /* gone */ } ready.delete(q.id); q.video.removeAttribute('src'); try { q.video.load(); } catch { /* gone */ } q.done(how); }
  function look() {
    if (!now) return; const v = now.video, t = clock(); v.volume = Math.max(0, Math.min(1, volume())); v.muted = v.volume === 0; words(cueAt(now.q.cues, v.currentTime)); now.hint.className = t - now.from < FILM.hint ? 'skip on' : 'skip';
    if (v.currentTime !== now.at) { now.at = v.currentTime; now.moved = t; } if (now.q.bad || v.ended) return end(v.ended ? 'end' : 'missing'); if (!page.hidden && t - now.moved > (now.at > 0 ? FILM.stuck : FILM.wait)) return end('stuck');
    if (page.hidden) { now.moved = t; if (!v.paused) v.pause(); } else if (v.paused && !v.ended && now.plays) v.play().catch(() => {}); requestAnimationFrame(look);
  }
  const F = {
    get on() { return !!now; }, get id() { return now && now.id; },
    // it is needed soon: it may come already
    soon(id) { if (page && FILMS[id]) fetchOne(id); },
    // plays one; done(how) is called once, when it is over: 'end', 'skip', 'missing', 'stuck'. pad: with a controller
    play(id, done, pad = false) {
      if (now) { const q = now; now = null; q.video.pause(); } const q = fetchOne(id); el.innerHTML = '<div class="pic"></div><p class="sub"></p><p class="skip"></p>'; const [pic, sub, hint] = el.children; hint.textContent = pad ? 'A: skip' : 'Enter: skip'; el.className = 'on'; pic.append(q.video); const t = clock();
      now = { id, q, video: q.video, done, sub, hint, from: t, moved: t, at: -1, said: '', plays: false }; q.video.currentTime = 0; const mine = now, go = () => q.video.play().then(() => { mine.plays = true; }); q.video.volume = Math.max(0, Math.min(1, volume())); q.video.muted = false;
      go().catch(() => { q.video.muted = true; go().catch(() => { mine.plays = true; }); }); requestAnimationFrame(look);      // (a browser that allows no sound yet plays it without)
    },
    skip() { end('skip'); }, stop() { if (now) { const q = now; now = null; try { q.video.pause(); } catch { /* gone */ } ready.delete(q.id); } },
    // the black behind it stays until the drive is there; or goes
    hide() { el.className = ''; el.innerHTML = ''; },
  }; return F;
}
