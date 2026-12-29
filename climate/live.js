// The weather at the place itself right now, if the player wants it (Settings, Day and weather; off at the start). Open-Meteo gives it away without a key or an account. It is asked for the
// world's own spot on the map, the same for everybody, at most once in half an hour; nothing about the player goes with it. No answer: the weather of the season goes on, and nobody is told off.
import { blend, CLEAR, KINDS, weatherAt } from './almanac.js';
const EVERY = 30 * 60e3, KEY = 'peregrine.weather', clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const urlOf = (place) => `https://api.open-meteo.com/v1/forecast?latitude=${place.lat.toFixed(2)}&longitude=${place.lon.toFixed(2)}&current=precipitation,weather_code,cloud_cover,wind_speed_10m,visibility&wind_speed_unit=ms`;
// what the service says, in our own numbers. c: its `current`; base: the weather the season would have (how much dust hangs in the air is not measured there)
export function fromLive(c, base = CLEAR) {
  if (!c || typeof c !== 'object') return null; const num = (v, d) => (Number.isFinite(+v) && v !== null ? +v : d), code = num(c.weather_code, 0), cloud = clamp(num(c.cloud_cover, 20) / 100), mm = Math.max(0, num(c.precipitation, 0)) * 4, see = clamp(num(c.visibility, 24000) / 1000, 0.05, 60);      // (rain of the last quarter of an hour)
  const w = { ...CLEAR, sight: base.sight, cirrus: cloud * 0.8, wind: clamp(num(c.wind_speed_10m, 2), 0, 25), cumulus: clamp(cloud * 0.8, 0.02, 0.75), deck: clamp((cloud - 0.72) / 0.22) }; w.dark = 0.15 * w.deck;
  const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95; if (wet || mm > 0.1) { w.rain = clamp(Math.sqrt(Math.max(mm, wet ? 0.6 : 0) / 40), 0.08, 1); w.deck = Math.max(w.deck, 0.9); w.dark = 0.25 + 0.4 * w.rain; w.sight = Math.max(w.sight, 14); }
  if (code >= 95) { w.storm = 0.8; w.dark = Math.max(w.dark, 0.85); w.deck = 1; } if (code === 45 || code === 48 || see < 1) { const f = blend(w, KINDS.fog, 1); f.fog = clamp(see, 0.06, 0.95); return f; } return w;
}
export function createLive({ place, fetcher = globalThis.fetch, now = () => Date.now(), store = globalThis.localStorage }) {
  let got = null, asked = -Infinity, busy = false; try { const o = JSON.parse(store.getItem(KEY)); if (o && now() - o.at < EVERY && now() >= o.at) { got = o.c; asked = o.at; } } catch (e) { /* storage blocked */ }
  return { ask() { if (busy || now() - asked < EVERY || !fetcher) return; busy = true; asked = now(); const stop = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {};
      Promise.resolve().then(() => fetcher(urlOf(place), { credentials: 'omit', referrerPolicy: 'no-referrer', ...stop })).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.current && fromLive(j.current)) { got = j.current; try { store.setItem(KEY, JSON.stringify({ at: asked, c: got })); } catch (e) { /* storage blocked */ } } else got = null; }).catch(() => { got = null; }).finally(() => { busy = false; }); },
    weather: (t) => (got && now() - asked < 2 * EVERY ? fromLive(got, weatherAt(t)) : null), get known() { return !!got; } };
}
