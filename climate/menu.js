// Settings, Day and weather: the rows, their words, and what is kept for the next time
import { KINDS } from './almanac.js';
export const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], WEATHER = { season: 'As the season has it', clear: 'Clear', haze: 'Hot haze', cloud: 'Cloudy', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog' }, DAYS = [12, 24, 48, 96, 192];
const MODES = { real: 'As in Dhangadhi now', fast: 'A faster day', fixed: 'One fixed hour' }, turn = (list, v, by) => list[(Math.max(0, list.indexOf(v)) + by + list.length) % list.length];
export const clockOf = (h) => { const m = Math.floor(((h % 24) + 24) % 24 * 60 + 1e-6), H = Math.floor(m / 60); return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
// what one would say of the sky just now
export function skyWords(w) { return w.storm > 0.3 ? 'thunderstorm' : w.rain > 0.55 ? 'heavy rain' : w.rain > 0.06 ? 'rain' : w.fog < 0.25 ? 'thick fog' : w.fog < 1.2 ? 'fog' : w.deck > 0.6 ? 'grey sky' : w.sight < 7 ? 'haze' : w.cumulus > 0.38 ? 'clouds and sun' : 'clear'; }
export function dayWords(C) { const { t, w } = C.S; return `${clockOf(t.hour)}, ${MONTH[t.month - 1]} ${t.day}, ${Math.round(C.warmth())} degrees, ${skyWords(w)}`; }
export function dayRows(C, changed = () => {}) {
  const s = C.set, pick = (o) => { C.pick(o); changed({ ...C.set }); };
  return [
    { label: 'Time', value: () => MODES[s.mode], change: (by) => pick({ mode: turn(Object.keys(MODES), s.mode, by) }), note: C.S.race ? 'Races against the clock keep their own light and a dry road' : `Now: ${dayWords(C)}` },
    ...(s.mode === 'fixed' ? [{ label: 'Hour', value: () => clockOf(s.hour), change: (by) => pick({ hour: (((s.hour + by * 0.5) % 24) + 24) % 24 }) }] : []),
    ...(s.mode === 'fast' ? [{ label: 'One day takes', value: () => (s.minutes < 60 ? `${s.minutes} minutes` : `${(s.minutes / 60).toFixed(1)} hours`), change: (by) => pick({ minutes: turn(DAYS, s.minutes, by) }) }] : []),
    ...(s.mode !== 'real' ? [{ label: 'Month', value: () => (s.month ? MONTH[s.month - 1] : "Today's"), change: (by) => pick({ month: (s.month + by + 13) % 13 }), note: 'Fields, trees, dust and the usual weather go with it' }] : []),
    { label: 'Weather', value: () => WEATHER[s.kind], change: (by) => pick({ kind: turn(Object.keys(WEATHER), s.kind, by) }), note: 'Rain changes how the road looks, not how it grips' },
    ...(s.mode === 'real' && s.kind === 'season' ? [{ label: 'Real weather from the internet', value: () => (s.live ? 'On' : 'Off'), change: () => pick({ live: !s.live }), note: s.live ? (C.liveKnown() ? 'From open-meteo.com, asked twice an hour at most' : 'No answer yet. Until then the season decides') : 'Asks open-meteo.com for the sky over Dhangadhi. Nothing about you is sent' }] : [])];
}
// what was kept, if it still makes sense
export function readKept(o) { const r = {}; if (!o || typeof o !== 'object') return r; if (MODES[o.mode]) r.mode = o.mode; if (Number.isFinite(o.hour) && o.hour >= 0 && o.hour < 24) r.hour = o.hour; if (Number.isInteger(o.month) && o.month >= 0 && o.month <= 12) r.month = o.month; if (WEATHER[o.kind] && (o.kind === 'season' || KINDS[o.kind])) r.kind = o.kind; if (DAYS.includes(o.minutes)) r.minutes = o.minutes; if (typeof o.live === 'boolean') r.live = o.live; return r; }
