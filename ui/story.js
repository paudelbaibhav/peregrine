// What is seen of the story: a call or a tape, the page of a job that somebody asks you for, the grandfather's book, the one line at a time over the road, and the phone that rings. Only html out of what story.js and
// story/play.js know; the words are story/words.js', the drawings of the people story/faces/<id>.webp.
import { esc, rowsHtml } from './menu.js';
import { logoHtml } from './missionlogos.js';
import { fmtLap } from '../laps.js';
import { rupees, payOf, timesOf } from '../missions.js';
import { fmtTarget } from '../runs.js';
import { PEOPLE } from '../story/words.js';
export const faceFile = (id) => `story/faces/${id}.webp`, nameOf = (who) => (PEOPLE[who] ? PEOPLE[who][0] : who), roleOf = (who) => (PEOPLE[who] ? PEOPLE[who][1] : '');
export const faceHtml = (who, more = '') => (PEOPLE[who] ? `<img class="face${more ? ' ' + more : ''}" src="${faceFile(who)}" alt="" decoding="async" draggable="false">` : '');
const wordsHtml = (l) => `${l.over ? `<p class="over" lang="ne">${esc(l.over)}</p>` : ''}<p class="said${l.who ? '' : ' told'}">${esc(l.words)}</p>`;

// the clock in the hall of the house. It stands at quarter past two, until it is wound up again
export const clockHtml = (h = 2, m = 15) => { const hand = (a, l, w) => { const r = a * Math.PI / 180; return `<line x1="50" y1="50" x2="${(50 + Math.sin(r) * l).toFixed(1)}" y2="${(50 - Math.cos(r) * l).toFixed(1)}" stroke-width="${w}"/>`; }; return `<svg class="hall" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/>${Array.from({ length: 12 }, (_, i) => { const r = i * Math.PI / 6, s = Math.sin(r), c = Math.cos(r), a = i % 3 ? 38 : 34; return `<line x1="${(50 + s * a).toFixed(1)}" y1="${(50 - c * a).toFixed(1)}" x2="${(50 + s * 41).toFixed(1)}" y2="${(50 - c * 41).toFixed(1)}" stroke-width="${i % 3 ? 2 : 4}"/>`; }).join('')}${hand((h % 12) * 30 + m / 2, 22, 5.5)}${hand(m * 6, 33, 3.5)}<circle class="pin" cx="50" cy="50" r="3.5"/></svg>`; };

// ---------- over the road. The phone: q: { who, via }
const RINGS = { phone: 'calls', tape: 'left a tape', radio: 'on the radio', here: 'wants to talk to you' };
export const ringHtml = (q, pad = false) => `<div class="rings">${faceHtml(q.who)}<p><b>${esc(nameOf(q.who))}</b> ${RINGS[q.via] || RINGS.phone}<small>${pad ? 'Stop, and you hear it' : 'Stop, or press <i>Enter</i>'}</small></p></div>`;
export const lineHtml = (l) => (l ? `<div class="line${l.over ? ' tape' : ''}">${faceHtml(l.who)}<div>${l.who ? `<b>${esc(nameOf(l.who))}</b>` : ''}${wordsHtml(l)}</div></div>` : '');
// under the pay, when a job for somebody is done
export const byeHtml = (l) => (l && l.words ? `<div class="bye">${faceHtml(l.who)}<p>${l.who ? `<b>${esc(nameOf(l.who))}</b>` : ''}${esc(l.words)}</p></div>` : '');

// ---------- a call: one line at a time. c: { via, lines, at }
const VIA = { phone: 'On the phone', tape: 'A tape', radio: 'Valley Radio', here: '' };
export function callHtml(c, rows, at, foot = '') {
  const l = c.lines[c.at], who = l.who || (c.lines.slice(0, c.at).reverse().find((x) => PEOPLE[x.who]) || {}).who || '', face = PEOPLE[l.who] ? l.who : '';
  return `<div class="talk${l.over ? ' tape' : ''}${face ? '' : ' bare'}" data-who="${esc(who)}">${face ? `<div class="card">${faceHtml(face, 'big')}</div>` : ''}<div class="words"><p class="who">${l.who ? `<b>${esc(nameOf(l.who))}</b>${roleOf(l.who) ? `<span>${esc(roleOf(l.who))}</span>` : ''}` : ''}<em>${l.over ? VIA.tape : VIA[l.via || c.via] || ''}</em></p>${wordsHtml(l)}<p class="dots">${c.lines.map((_, i) => `<i${i <= c.at ? ' class="on"' : ''}></i>`).join('')}</p>${rowsHtml(rows, at)}<p class="note">${rows[at] && rows[at].note ? esc(rows[at].note) : ''}</p>${foot}</div></div>`;
}

// ---------- a job that somebody asks you for, when the car stops in its gold box. w: { who, words }; how: { cls, easy, carClass, car, first, money }
export function jobHtml(m, w, rows, at, { cls, easy = true, carClass = 'A', car = '', first = false, money = 0, chapter = '', foot = '' } = {}) {
  const r = rows[at], T = timesOf(m, cls, easy);
  return `<div class="side"><div class="named">${logoHtml(m.id)}<h2>${esc(m.title)}</h2></div><p class="where">${esc(m.line)}.</p><div class="asks">${faceHtml(w.who)}<p>${w.who ? `<b>${esc(nameOf(w.who))}</b>` : ''}${esc(w.words)}</p></div>
<div class="pays">${T.map((t, k) => `<p class="pay"><i class="medal ${['gold', 'silver', 'bronze'][k]} open"></i><span>${k === 2 ? 'later, too' : `${k ? 'up to' : 'within'} ${fmtTarget(t)}`}</span><b>${rupees(payOf(m, cls, k, carClass))}</b></p>`).join('')}</div>
<div class="about"><p>${first ? 'The first time it pays half as much again. ' : ''}In the story you are never too late. You drive the ${esc(car)}.</p></div>${rowsHtml(rows, at)}<p class="note">${r && r.note ? esc(r.note) : ''}</p><p class="purse">Your money <b>${rupees(money)}</b></p>${foot}</div>`;
}

// ---------- the book. Left: the chapter and what is open; right: whatever the cursor stands on. right: { kind: 'job', m, w } | { kind: 'page', ... } | { kind: 'call', who, via } | { kind: 'people', met } | { kind: 'words', title, words }
// the road of a page as he drew it: ink on paper. line: [{ x, y }], in metres
export function roadHtml(line, w = 460, h = 250) {
  if (!line || line.length < 2) return ''; const X = line.map((p) => p.x), Y = line.map((p) => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), k = Math.min((w - 40) / Math.max(1, x1 - x0), (h - 40) / Math.max(1, y1 - y0)), ox = (w - (x1 - x0) * k) / 2, oy = (h - (y1 - y0) * k) / 2;
  const at = (p) => [ox + (p.x - x0) * k, h - oy - (p.y - y0) * k], every = Math.max(1, Math.floor(line.length / 220)), P = line.filter((_, i) => i % every === 0 || i === line.length - 1).map(at), d = 'M' + P.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L'), [a, b] = [P[0], P.at(-1)];
  return `<svg class="road" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}"/><circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="6"/><path class="end" d="M${(b[0] - 7).toFixed(1)},${(b[1] - 7).toFixed(1)}l14,14m0,-14l-14,14"/></svg>`;
}
const pageHtml = (p) => `<h3>${esc(p.title)}</h3><p class="km">${esc(p.line)}</p>${p.shut ? '<p class="told">This page opens later.</p>' : `${p.over ? `<p class="over" lang="ne">${esc(p.over)}</p>` : ''}<p class="hand">${esc(p.words)}</p>`}
<table>${p.board.map((b) => `<tr${b.who === 'you' ? ' class="you"' : ''}><td>${b.who === 'you' ? 'You' : esc(nameOf(b.who))}</td><td>${b.time == null ? 'no time yet' : fmtLap(b.time)}</td></tr>`).join('')}</table><p class="small">The board at the tea shop. His time is written in his own hand.</p>${roadHtml(p.road)}`;
const peopleHtml = (met) => `<h3>People of the valley</h3><div class="met">${Object.keys(PEOPLE).map((id) => (met.includes(id) ? `<figure>${faceHtml(id)}<figcaption>${esc(nameOf(id))}<small>${esc(roleOf(id))}</small></figcaption></figure>` : '<figure class="not"><span>?</span><figcaption>&nbsp;<small>not met yet</small></figcaption></figure>')).join('')}</div>`;
const rightHtml = (r) => (!r ? '' : r.kind === 'page' ? pageHtml(r) : r.kind === 'people' ? peopleHtml(r.met)
  : r.kind === 'job' ? `<div class="named">${logoHtml(r.m.id)}<h3>${esc(r.m.title)}</h3></div><p class="km">${esc(r.m.line)}.</p><div class="asks">${faceHtml(r.w.who)}<p>${r.w.who ? `<b>${esc(nameOf(r.w.who))}</b>` : ''}${esc(r.w.words)}</p></div>`
    : r.kind === 'call' ? `<div class="asks">${faceHtml(r.who)}<p><b>${esc(nameOf(r.who))}</b>${r.via === 'tape' ? 'A tape waits for you.' : 'You have not heard this yet.'}</p></div>` : `<h3>${esc(r.title)}</h3><p class="told">${esc(r.words)}</p>`);
// b: { chapter (words over the title), title, about, need: { jobs, needJobs, pages, needPages, big } or null, clock: [h, m], right }
export function bookHtml(b, rows, at, foot = '') {
  const r = rows[at], dots = (n, of) => Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('');
  return `<div class="tome"><div class="leaf left"><header>${clockHtml(...b.clock)}<div><small>${esc(b.chapter)}</small><h2>${esc(b.title)}</h2></div></header><p class="about">${esc(b.about)}</p>${b.need ? `<p class="need"><span>Jobs ${dots(Math.min(b.need.jobs, b.need.needJobs), b.need.needJobs)}</span><span>Pages ${dots(Math.min(b.need.pages, b.need.needPages), b.need.needPages)}</span></p>` : ''}${rowsHtml(rows, at).replace('class="rows"', 'class="rows long"')}<p class="note">${r && r.note ? esc(r.note) : ''}</p>${foot}</div><div class="leaf right">${rightHtml(b.right)}</div></div>`;
}
