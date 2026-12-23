// The timed lap on the screen: the clock, the gap to the best lap, each part of the lap as it ends, the wrong-way sign and the
// result, which goes away by itself (RESULT_FOR) and leaves the best lap standing. All words come from laps.js' numbers; this only sets them out, and writes to the page only when a word changed.
import { fmtLap, fmtGap, gapNow, sectorDone, holding } from '../laps.js';
export const RESULT_FOR = 5;      // s the result of a lap stays up
const gap = (g) => (g == null ? '' : `<span class="${g < 0 ? 'ahead' : 'behind'}">${fmtGap(g)}</span>`);

export function lapWords(laps, { go = 0, wrong = false, result = null } = {}) {
  if (holding(laps)) return `<div class="count">${Math.ceil(laps.countdown)}</div>`;
  if (laps.mode) {
    const s = sectorDone(laps), g = gapNow(laps);
    return (wrong ? '<div class="wrong">Wrong way</div>' : go > 0 ? '<div class="count">Go</div>' : '') + `<div class="clock"><div class="cur">${fmtLap(laps.t)}</div>`
      + (s ? `<div class="row">Part ${s.k}<b>${fmtLap(s.time)}</b>${gap(s.gap)}</div>` : g != null ? `<div class="row">${gap(g)}</div>` : laps.best != null ? `<div class="row">Best<b>${fmtLap(laps.best)}</b></div>` : '') + '</div>';
  }
  if (result) return `<div class="result"><div class="head">${result.delta == null ? 'First lap done' : result.delta < 0 ? 'New best lap' : 'Lap done'}</div><div class="cur">${fmtLap(result.time)}</div>`
    + (result.delta == null ? '' : `<div class="row">${gap(result.delta)} to your best, ${fmtLap(result.best)}</div>`)
    + result.sectors.map((t, i) => `<div class="part"><span>Part ${i + 1}</span><b>${fmtLap(t)}</b>${gap(result.was ? t - result.was[i] : null) || '<span></span>'}</div>`).join('')
    + `<div class="part"><span>Top speed</span><b>${Math.round(result.top * 3.6)} km/h</b><span></span></div></div>`;
  return laps.best != null ? `<div class="best">Best<b>${fmtLap(laps.best)}</b></div>` : '';                 // driving freely: the best lap, and nothing else
}
export function createLapHud(el) {
  let last = null;
  return (html) => { if (html === last) return; last = html; el.innerHTML = html; el.style.display = html ? 'block' : 'none'; };
}
