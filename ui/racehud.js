// The timed run on the screen: the clock, the gap to the best, each part of the lap as it ends, the medal to drive for, the wrong-way sign and the
// result, which goes away by itself (RESULT_FOR) and leaves the best time standing. All words come from laps.js' and runs.js' numbers; this only sets them out, and writes to the page only when a word changed.
import { fmtLap, fmtGap, gapNow, sectorDone, holding, toFinish } from '../laps.js';
import { MEDALS, medalOf, nextMedal, fmtTarget } from '../runs.js';
export const RESULT_FOR = 5;      // s the result of a lap stays up
const gap = (g) => (g == null ? '' : `<span class="${g < 0 ? 'ahead' : 'behind'}">${fmtGap(g)}</span>`), cap = (s) => s[0].toUpperCase() + s.slice(1);
export const medal = (k) => (k < 0 ? '' : `<i class="medal ${MEDALS[k]}"></i>`);
const target = (n) => (n ? `<div class="aim">${medal(n.k)}${cap(n.name)}<b>${fmtTarget(n.time)}</b></div>` : '');

// a turn onto another road: { side: 1 left, -1 right, 0 straight on, left: m to it }
export const turnHtml = (t) => `<div class="turn"><i>${t.side > 0 ? '\u21B0' : t.side < 0 ? '\u21B1' : '\u2191'}</i>${t.side > 0 ? 'Left' : t.side < 0 ? 'Right' : 'Straight on'}<b>${t.left < 15 ? 'now' : `${Math.ceil(t.left / 10) * 10} m`}</b></div>`;
// run: what is timed (runs.js); again: how to drive it again, in words ('Esc, then Enter'), or nothing
export function lapWords(laps, { go = 0, wrong = false, lost = false, turn = null, result = null, run = null, again = '' } = {}) {
  const short = run && run.id !== 'lap', name = short ? `${run.title} ` : '';
  if (holding(laps)) return `<div class="count">${Math.ceil(laps.countdown)}</div>${run ? `<div class="what">${run.title}${target(nextMedal(run, laps.best))}</div>` : ''}`;
  if (laps.mode) {
    const s = sectorDone(laps), g = gapNow(laps), left = toFinish(laps);
    return (lost ? '<div class="wrong">Back to the track</div>' : wrong ? '<div class="wrong">Wrong way</div>' : go > 0 ? '<div class="count">Go</div>' : '') + `<div class="clock"><div class="cur">${fmtLap(laps.t)}</div>`
      + (s ? `<div class="row">Part ${s.k}<b>${fmtLap(s.time)}</b>${gap(s.gap)}</div>` : g != null ? `<div class="row">${gap(g)}</div>` : laps.best != null ? `<div class="row">Best<b>${fmtLap(laps.best)}</b></div>` : '')
      + (turn ? turnHtml(turn) : '')
      + (left != null && left < 300 ? `<div class="aim">Finish<b>${Math.ceil(left / 10) * 10} m</b></div>` : run ? target(nextMedal(run, laps.best)) : '') + '</div>';
  }
  if (result) {
    const won = run ? medalOf(run, result.time) : -1, had = run ? medalOf(run, result.best) : -1, next = run && nextMedal(run, laps.best);
    return `<div class="result"><div class="head">${name}${short ? (result.delta == null ? 'done' : result.delta < 0 ? 'in a new best time' : 'done') : result.delta == null ? 'First lap done' : result.delta < 0 ? 'New best lap' : 'Lap done'}</div><div class="cur">${fmtLap(result.time)}</div>`
    + (won >= 0 ? `<div class="won">${medal(won)}${cap(MEDALS[won])}${won > had ? ', new' : ''}</div>` : '')
    + (result.delta == null ? '' : `<div class="row">${gap(result.delta)} to your best, ${fmtLap(result.best)}</div>`)
    + result.sectors.map((t, i) => `<div class="part"><span>Part ${i + 1}</span><b>${fmtLap(t)}</b>${gap(result.was ? t - result.was[i] : null) || '<span></span>'}</div>`).join('')
    + `<div class="part"><span>Top speed</span><b>${Math.round(result.top * 3.6)} km/h</b><span></span></div>${next ? `<div class="part"><span>Next, ${next.name}</span><b>${fmtTarget(next.time)}</b><span></span></div>` : ''}${result.bye || ''}${again ? `<button class="again">${again}: start again</button>` : ''}</div>`;
  }
  return laps.best != null ? `<div class="best">${short ? run.title : 'Best'}<b>${fmtLap(laps.best)}</b></div>` : '';                 // driving freely: the best time, and nothing else
}
export function createLapHud(el) {
  let last = null;
  return (html) => { if (html === last) return; last = html; el.innerHTML = html; el.style.display = html ? 'block' : 'none'; };
}
