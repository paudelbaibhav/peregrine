// The days, the weather and the fields of Dhangadhi (28.75 N, 80.58 E, 170 m), Dec 29: what the sky of a date and an hour looks like there. Pure numbers, no picture:
// the game (weather.js), the tests and the tools share it. The facts behind it, with their sources, are in docs/CLIMATE.md.
//   dayOf      what kind of day a date is. The same date always gives the same day, and over the years the days of a month come out as often as they do there
//   weatherAt  what the air holds at an hour of it, as a handful of numbers that flow into each other
//   KINDS      the same numbers for a weather picked by hand
//   seasonOf   how far the fields, the leaves and the dust are
//   moonAt     where the moon stands, and how much of it is lit
import { sunPosition } from '../sun.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0, daysIn = (y, m) => DAYS[m - 1] + (m === 2 && leap(y) ? 1 : 0);
export const dayNumber = ({ year, month, day }) => Math.round(Date.UTC(year, month - 1, day) / 864e5);
// months as a smooth number: 0 is the middle of January, 11 the middle of December
export const monthFlow = ({ year, month, day, hour = 12 }) => (((month - 1 + (day - 0.5 + (hour - 12) / 24) / daysIn(year, month) - 0.5) % 12) + 12) % 12;
const over = (row, f) => { const i = Math.floor(f), k = f - i, n = row.length; return mix(row[i % n], row[(i + 1) % n], k * k * (3 - 2 * k)); };
// the time t with h hours added (h may be large or negative)
export function later(t, h) { const d = new Date(Date.UTC(t.year, t.month - 1, t.day) + (t.hour + h) * 36e5); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + d.getUTCMilliseconds() / 36e5 }; }
// the clock at Dhangadhi now
export function nowThere(tz = 5.75, ms = Date.now()) { return later({ year: 1970, month: 1, day: 1, hour: 0 }, ms / 36e5 + tz); }

// by month, January first
export const MONTHS = {
  high: [21, 24, 30, 35, 37, 35, 32, 32, 32, 31, 27, 23], low: [9, 12, 15, 20, 24, 26, 26, 26, 25, 20, 14, 10],
  rainDays: [3, 4, 3, 3, 6, 15, 28, 27, 18, 3, 0.3, 1], cloudy: [0.19, 0.21, 0.23, 0.17, 0.08, 0.18, 0.56, 0.60, 0.28, 0.07, 0.10, 0.17],
  foggy: [0.42, 0.14, 0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0.36],      // the share of mornings with sight under 1 km: about thirty in a winter
  sight: [6, 10, 9, 5.5, 6, 20, 45, 50, 50, 75, 15, 7],          // km on a dry day, in the afternoon
  thunder: [0, 0.03, 0.06, 0.14, 0.22, 0.24, 0.18, 0.16, 0.12, 0.03, 0, 0],      // the share of days with a storm
  wind: [8, 9, 10, 11, 10, 9, 9, 8, 7, 7, 7, 7],                 // km/h
};

// even numbers 0 to 1 out of a date: the same for everybody, every time
export function chance(n, k = 0) { let h = (Math.imul(n | 0, 374761393) + Math.imul(k | 0, 668265263) + 0x5bd1e995) | 0; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ---------------------------------------------------------------- the weather's own numbers
//   cumulus  how much of the sky heaps of cloud cover, 0 to 1        deck   how far a closed grey cover has drawn over, 0 to 1
//   dark     how thick that cover is: 0 light grey, 1 a thunderhead   rain   0 to 1 (1: 40 mm an hour)
//   sight    km one sees in the dry air's dust                       fog    km of sight in ground fog (Infinity: none), high: m it reaches up
//   storm    how near the lightning is, 0 to 1                        wind   m/s     cirrus  thin high ice cloud, 0 to 1
export const CLEAR = { cumulus: 0.18, deck: 0, dark: 0, rain: 0, sight: 110, fog: 1e3, high: 120, storm: 0, wind: 2, cirrus: 0.5 };
export const KINDS = {
  clear: { ...CLEAR },
  haze: { ...CLEAR, cumulus: 0.03, sight: 4.8, cirrus: 0.25, wind: 3.2 },
  cloud: { ...CLEAR, cumulus: 0.62, deck: 0.78, dark: 0.18, sight: 40, wind: 2.6 },
  rain: { ...CLEAR, cumulus: 0.72, deck: 1, dark: 0.45, rain: 0.62, sight: 20, wind: 3.4 },
  storm: { ...CLEAR, cumulus: 0.85, deck: 1, dark: 0.92, rain: 1, sight: 14, storm: 1, wind: 8.5 },
  fog: { ...CLEAR, cumulus: 0.03, sight: 5, fog: 0.13, high: 110, cirrus: 0.1, wind: 0.5 },
};
const KEYS = Object.keys(CLEAR);
// between two weathers: sights by their density (1 / km), so that fog comes in evenly
export function blend(a, b, k) { const o = {}; for (const n of KEYS) o[n] = n === 'sight' || n === 'fog' ? 1 / mix(1 / a[n], 1 / b[n], k) : mix(a[n], b[n], k); return o; }

// what kind of day it is. Wet days come in runs, as they do: half of the chance is drawn for a spell of three days, half for the day itself
export function dayOf(t) {
  const n = dayNumber(t), f = monthFlow({ ...t, hour: 12 }), days = 30.4, c = (k) => chance(n, k), spell = chance(Math.floor((n + 1) / 3), 90), even = (a, b) => { const s = (a + b) / 2; return s < 0.5 ? 2 * s * s : 1 - 2 * (1 - s) * (1 - s); };      // (the mean of two even numbers, made even again)
  const wet = even(c(1), spell) < over(MONTHS.rainDays, f) / days, monsoon = soft(4.75, 5.25, f) * (1 - soft(8.35, 8.75, f)), thunder = (wet || c(2) < 0.35) && c(3) < over(MONTHS.thunder, f) * (wet ? 1.7 : 1.3);
  const winter = f > 9.5 || f < 1.8, fogOdds = over(MONTHS.foggy, f), fog = !wet && winter && even(c(4), chance(Math.floor(n / 5), 91)) < fogOdds, grey = wet ? 0.35 + 0.65 * c(5) : c(5) < over(MONTHS.cloudy, f) * 0.7 ? 0.5 + 0.4 * c(6) : 0;
  return { n, f, wet, monsoon, thunder: !!thunder, fog, grey, sight: over(MONTHS.sight, f) * (0.7 + 0.7 * c(7)) * (wet ? 1.5 : 1), heaps: clamp(0.08 + 0.5 * over(MONTHS.cloudy, f) + 0.5 * (c(8) - 0.4) + 0.22 * monsoon + (wet ? 0.15 : 0)), burst: 14.5 + 5 * c(9), cirrus: c(10) * 0.9, wind: over(MONTHS.wind, f) / 3.6 * (0.6 + 0.8 * c(11)), lifts: 9.6 + 2.8 * c(12), thick: 0.08 + 0.26 * c(13) * c(13), allDay: fog && c(14) < 0.12 };
}
// slow noise over the hours, 0 to 1, the same for everybody
function drift(hours, k, period) { const x = hours / period, i = Math.floor(x), u = x - i, s = u * u * (3 - 2 * u); return mix(chance(i, k), chance(i + 1, k), s); }

function ofDay(D, t, h) {      // h may run past either end of the day: the days overlap at midnight
  const abs = D.n * 24 + h, w = { ...CLEAR }, m = D.monsoon, noon = soft(9, 14, h) * (1 - soft(17, 20, h));
  w.sight = D.sight * mix(0.62, 1, noon); w.wind = D.wind * mix(0.45, 1.25, noon); w.cirrus = D.cirrus; w.cumulus = clamp(D.heaps * mix(0.45, 1.15, noon));
  // a grey day: the cover opens and closes over hours
  if (D.grey) { const g = D.grey * (0.55 + 0.75 * drift(abs, 21, 5)) + (D.wet ? 0.12 : 0); w.deck = clamp(soft(0.35, 0.75, g)); w.dark = 0.12 + 0.3 * drift(abs, 22, 3.5) * D.grey; w.cumulus = Math.max(w.cumulus, 0.65 * w.deck); }
  // rain: showers of the monsoon most often at night and in the afternoon, a winter's rain slow and long
  if (D.wet) { const when = m > 0.4 ? 0.5 + 0.28 * Math.cos((h - 2.5) / 24 * 4 * Math.PI) : 0.45, s = drift(abs, 23, m > 0.4 ? 1.6 : 3.2), k = soft(0.60 - 0.34 * when, 0.95 - 0.34 * when, s); w.rain = k * (m > 0.4 ? 0.35 + 0.65 * drift(abs, 24, 0.9) : 0.22); w.deck = Math.max(w.deck, soft(0.02, 0.35, k)); w.dark = Math.max(w.dark, 0.22 + 0.42 * w.rain); w.cumulus = Math.max(w.cumulus, 0.72 * w.deck); w.sight = mix(w.sight, 13, soft(0, 0.6, w.rain)); }
  // a thunderstorm: the wind and its dust first, then the wall of cloud, forty minutes of hard rain, and clean air behind it
  if (D.thunder) { const a = h - D.burst, wall = soft(-1.1, -0.1, a) * (1 - soft(1.1, 2.2, a)), hard = soft(-0.12, 0.1, a) * (1 - soft(0.7, 1.3, a)), gust = soft(-0.7, -0.25, a) * (1 - soft(0.4, 1.4, a)); w.deck = Math.max(w.deck, wall); w.dark = Math.max(w.dark, 0.92 * wall); w.cumulus = Math.max(w.cumulus, 0.85 * wall, 0.55 * soft(-3, -1, a) * (1 - soft(1.5, 3, a))); w.rain = Math.max(w.rain, hard); w.storm = Math.max(soft(-0.5, 0, a) * (1 - soft(0.9, 1.7, a))); w.wind = Math.max(w.wind, 9 * gust); w.sight = 1 / (1 / w.sight + (m < 0.4 ? 0.28 * gust * (1 - hard) : 0)); if (a > 1) w.sight = Math.max(w.sight, 26 * soft(1, 2, a)); }
  // fog: it lies down after midnight, is thickest at sunrise, and lifts into haze before noon
  if (D.fog) { const lift = D.allDay ? 17 : D.lifts, k = soft(0.5, 5.5, h) * (1 - soft(lift - 2.2, lift + 0.6, h)); if (k > 1e-3) { w.fog = 1 / mix(1 / 1e3, 1 / (D.thick * (0.75 + 0.6 * drift(abs, 25, 1.2))), k * k); w.high = mix(60, 150, soft(3, 9, h)); w.cumulus *= 1 - k; w.wind *= 1 - 0.8 * k; } w.sight = Math.min(w.sight, mix(4, 7, soft(lift, lift + 3, h))); }
  return w;
}
export function weatherAt(t) {
  const h = t.hour, D = dayOf(t), w = ofDay(D, t, h); if (h >= 1.5 && h <= 22.5) return w;      // (round midnight one day runs over into the next)
  const o = later(t, h < 12 ? -24 : 24), v = ofDay(dayOf(o), o, h < 12 ? h + 24 : h - 24); return blend(v, w, h < 12 ? soft(-1.5, 1.5, h) : 1 - soft(-1.5, 1.5, h - 24));
}
// degrees C in the shade
export function warmth(t, w = null) { const f = monthFlow(t), hi = over(MONTHS.high, f), lo = over(MONTHS.low, f), k = 0.5 + 0.5 * Math.cos((t.hour - 14.8) / 24 * 2 * Math.PI); return mix(lo, hi, k ** 1.25) - (w ? 4 * w.rain + 3 * w.deck * (1 - w.rain) * k + (w.fog < 1 ? 3 : 0) : 0); }

// ---------------------------------------------------------------- the fields, the trees and the dust, by the month (0: the middle of January)
// a row holds twelve months, the crops' rows twenty-four half months; between them they flow
const ROWS = {
  //          J     F     M     A     M     J     J     A     S     O     N     D
  rice:      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.25, 0.45, 0.7, 0.85, 1, 1, 1, 0.92, 0.25, 0.04, 0, 0, 0],         // how high the rice stands
  ripe:      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.12, 0.45, 0.85, 1, 1, 1, 0, 0],         // from bright green to gold
  water:     [0, 0, 0, 0, 0, 0, 0, 0, 0.02, 0.05, 0.2, 0.7, 1, 0.8, 0.55, 0.3, 0.2, 0.05, 0, 0, 0, 0, 0, 0],         // on the plots
  wheat:     [0.55, 0.75, 0.9, 1, 1, 0.85, 0.12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.04, 0.18, 0.35],
  gold:      [0, 0, 0, 0.06, 0.32, 0.92, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],         // the wheat's
  mustard:   [1, 0.75, 0.35, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.45, 0.75, 1],      // in flower
  stubble:   [0.05, 0, 0, 0, 0, 0.1, 0.8, 0.85, 0.8, 0.6, 0.35, 0.05, 0, 0, 0, 0, 0, 0, 0.1, 0.6, 0.85, 0.6, 0.35, 0.15],
  dry:       [0.45, 0.50, 0.75, 1.0,  1.0,  0.45, 0,    0,    0.02, 0.18, 0.42, 0.45],      // the grass
  dust:      [0.55, 0.60, 0.80, 1.0,  1.0,  0.45, 0.02, 0,    0.05, 0.25, 0.50, 0.55],      // on leaves, walls and the road's edge
  thin:      [0.25, 0.45, 0.70, 0.25, 0.10, 0,    0,    0,    0,    0,    0.05, 0.15],      // leaves gone from the trees
  fresh:     [0,    0,    0.35, 1.0,  0.45, 0.15, 0.10, 0,    0,    0,    0,    0],         // young light leaves
};
// (the crops are counted by half months, from the middle of January: set by twelve satellite pictures of the fields between Dhangadhi and Attariya, Sentinel-2, October 2025 to November 2026)
export function seasonOf(t) { const f = monthFlow(t), o = { month: f }; for (const [k, row] of Object.entries(ROWS)) o[k] = over(row, f * row.length / 12); return o; }

// ---------------------------------------------------------------- the moon (the short series of Meeus, good to about a degree: twice its own width)
const RAD = Math.PI / 180;
function julian(t, tz) { return Date.UTC(t.year, t.month - 1, t.day) / 864e5 + 2440587.5 + (t.hour - tz) / 24; }
export function moonAt(place, t) {
  const jd = julian(t, place.tz), T = (jd - 2451545) / 36525, r = (x) => ((x % 360) + 360) % 360 * RAD;
  const L = 218.316 + 481267.881 * T, M = r(134.963 + 477198.868 * T), F = r(93.272 + 483202.018 * T), D = r(297.850 + 445267.111 * T), S = r(357.529 + 35999.050 * T);
  const lon = (L + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(S) - 0.114 * Math.sin(2 * F)) * RAD, lat = (5.128 * Math.sin(F) + 0.281 * Math.sin(M + F) + 0.278 * Math.sin(M - F)) * RAD, eps = 23.439 * RAD;
  const ra = Math.atan2(Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps), Math.cos(lon)), dec = Math.asin(Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon));
  const sid = (280.46062 + 360.98564737 * (jd - 2451545) + place.lon) * RAD, ha = sid - ra, la = place.lat * RAD;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)), az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
  const e = D + (6.289 * Math.sin(M) - 2.1 * Math.sin(S) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D)) * RAD;      // how far it stands from the sun, round the sky
  return { dir: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], elevation: el / RAD, azimuth: ((az / RAD) % 360 + 360) % 360, lit: (1 - Math.cos(e)) / 2, waxing: Math.sin(e) > 0, turn: sid % (2 * Math.PI) };
}
// sunrise and sunset, h on the clock there
export function sunTimes(place, t) { const up = (h) => sunPosition(place, { ...t, hour: h }).elevation + 0.27; const find = (a, b) => { for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if ((up(a) < 0) === (up(m) < 0)) a = m; else b = m; } return (a + b) / 2; }; return { rise: find(2, 12), set: find(12.3, 22) }; }
