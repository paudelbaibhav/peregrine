// What is seen of the story: the telephone and the words over the road, the scene with its black bars, the page of a job that somebody asks you for, and the book of the story. Only html out of what story.js and story/play.js know;
// the words are story/script.js', the drawings of the people story/faces/<id>.webp.
import { esc, rowsHtml } from './menu.js';
import { logoHtml } from './missionlogos.js';
import { rupees, payOf, timesOf } from '../missions.js';
import { fmtTarget } from '../runs.js';
import { nameOf, roleOf, hasFace, PEOPLE } from '../story/plot.js';
export { nameOf, roleOf };
export const faceFile = (id) => `story/faces/${id}.webp`;
export const faceHtml = (who, more = '') => (hasFace(who) ? `<img class="face${more ? ' ' + more : ''}" src="${faceFile(who)}" alt="" decoding="async" draggable="false">` : '');
export const place = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

// ---------- over the road. The phone rings; then one line at a time, in English under the Nepali voice. l: { who, en, ne }; face: on the telephone; spoken: it has a recording (without one the Nepali stands there too)
export const ringHtml = (who, pad = false) => `<div class="rings">${faceHtml(who)}<p><b>${esc(nameOf(who))}</b> calls<small>${pad ? '' : '<i>Enter</i> answers, or drive on'}</small></p></div>`;
export const lineHtml = (l, { face = true, spoken = true } = {}) => (l ? `<div class="line">${face ? faceHtml(l.who) : ''}<div><b>${esc(nameOf(l.who))}</b>${spoken ? '' : `<p class="over" lang="ne">${esc(l.ne)}</p>`}<p class="said">${esc(l.en)}</p></div></div>` : '');
// a scene: the car stands, two black bars, the words between them
export const sceneHtml = (l, { spoken = true, pad = false, hint = true } = {}) => `<i class="bar top"></i><i class="bar low"></i>${l ? `<div class="sub"><b>${esc(nameOf(l.who))}</b>${spoken ? '' : `<p class="over" lang="ne">${esc(l.ne)}</p>`}<p>${esc(l.en)}</p></div>` : ''}${hint ? `<small>${pad ? 'A' : 'Enter'}: next</small>` : ''}`;
// under the pay, when a job for somebody is done
export const byeHtml = (l) => (l ? `<div class="bye">${faceHtml(l.who)}<p><b>${esc(nameOf(l.who))}</b>${esc(l.en || l.words)}</p></div>` : '');

// ---------- a job that somebody asks you for, or a race day, when the car stops in its gold box. lines: what is said on it; how: { easy, car, first, money, lost, needs: a car it has to be }
export const SMOOTH = ['a smooth ride', 'a few bumps', 'badly shaken'];
const paysHtml = (m) => { const row = (k, w) => `<p class="pay"><i class="medal ${['gold', 'silver', 'bronze'][k]} open"></i><span>${w}</span><b>${rupees(payOf(m, 'A', k))}</b></p>`;
  if (m.race) { const p = m.race.pass; return p < 2 ? row(0, 'first') : `${row(0, 'first')}${row(1, p > 3 ? 'second or third' : `second${p > 2 ? ' or third' : ''}`)}${p > 3 ? row(2, `up to ${place(p)}`) : ''}`; }
  if (m.slow) return SMOOTH.map((w, k) => row(k, w)).join(''); return timesOf(m, 'A', true).map((t, k) => row(k, k === 2 ? 'later, too' : `${k ? 'up to' : 'within'} ${fmtTarget(t)}`)).join(''); };
const racersOf = (m) => `${m.race.rivals.length + 1} drivers. ${m.race.pass === 1 ? 'Only the first place counts.' : `Up to ${place(m.race.pass)} place you are through.`}`;
export const asksHtml = (lines, all = false) => (lines && lines.length ? `<div class="asks">${faceHtml(lines[0].who)}<div>${(all ? lines : lines.slice(0, 1)).map((l) => `<p><b>${esc(nameOf(l.who))}</b>${esc(l.en)}</p>`).join('')}</div></div>` : '');
export function jobHtml(m, lines, rows, at, { easy = true, car = '', first = false, money = 0, lost = 0, foot = '' } = {}) {
  const r = rows[at], T = m.race ? `${racersOf(m)}${lost ? ' Not enough last time: once more.' : ''}` : m.slow ? 'Slowly: hard braking and fast bends are what counts here, not the clock.' : 'You are never too late, but quicker pays more.';
  return `<div class="side"><div class="named">${logoHtml(m.id)}<h2>${esc(m.title)}</h2></div><p class="where">${esc(m.line)}.</p>${asksHtml(lines, true)}
<div class="pays">${paysHtml(m, easy)}</div><div class="about"><p>${T}${first ? ' The first time it pays half as much again.' : ''} You drive the ${esc(car)}.</p></div>${rowsHtml(rows, at)}<p class="note">${r && r.note ? esc(r.note) : ''}</p><p class="purse">Your money <b>${rupees(money)}</b></p>${foot}</div>`;
}

// ---------- the book. Left: the part and what is open; right: whatever the cursor stands on. right: { kind: 'job', m, lines } | { kind: 'people', met } | { kind: 'words', title, words, who: whose faces }
const peopleHtml = (met) => `<h3>The people</h3><div class="met">${Object.keys(PEOPLE).filter(hasFace).map((id) => (met.includes(id) ? `<figure>${faceHtml(id)}<figcaption>${esc(nameOf(id))}<small>${esc(roleOf(id))}</small></figcaption></figure>` : '<figure class="not"><span>?</span><figcaption>&nbsp;<small>not met yet</small></figcaption></figure>')).join('')}</div>`;
const facesHtml = (who = []) => (who.some(hasFace) ? `<div class="who">${who.filter(hasFace).map((id) => faceHtml(id)).join('')}</div>` : '');
const rightHtml = (r) => (!r ? '' : r.kind === 'people' ? peopleHtml(r.met) : r.kind === 'job' ? `<div class="named">${logoHtml(r.m.id)}<h3>${esc(r.m.title)}</h3></div><p class="km">${esc(r.m.line)}.${r.m.race ? ' ' + racersOf(r.m) : ''}</p>${asksHtml(r.lines)}${r.m.race ? facesHtml(['tara']) : ''}` : `<h3>${esc(r.title)}</h3><p class="told">${esc(r.words)}</p>${facesHtml(r.who)}`);
// b: { part (words over the title), title, about, far: { done, of } or null, right }
export function bookHtml(b, rows, at, foot = '') {
  const r = rows[at];
  return `<div class="tome"><div class="leaf left"><header><i class="seven" aria-hidden="true">7</i><div><small>${esc(b.part)}</small><h2>${esc(b.title)}</h2></div></header><p class="about">${esc(b.about)}</p>${b.far ? `<p class="far"><i style="width:${Math.round(100 * b.far.done / Math.max(1, b.far.of))}%"></i></p>` : ''}${rowsHtml(rows, at).replace('class="rows"', 'class="rows long"')}<p class="note">${r && r.note ? esc(r.note) : ''}</p>${foot}</div><div class="leaf right">${rightHtml(b.right)}</div></div>`;
}
