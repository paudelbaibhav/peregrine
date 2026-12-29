// From the sun's and the moon's places and the weather's numbers (almanac.js) to the light: how bright, what colour, how far one sees. No picture is touched here, so the tests can
// go through a whole year of it. Brightness counts with the sun above the air as 1 (128,000 lux) until `boost`.
//   the day      the sun through the air and its dust, and the light of a clear sky, as measured for a clear day (CIE); at dusk the measured fall of twilight
//   a grey sky   the light above it, less what the cover keeps; the same light below it from every side
//   fog          what is left of the light after the fog, sent on evenly: a white room
//   the eye      twilight is a thousand times darker than noon, which no screen can show: `boost` lifts all daylight as an eye or a camera opens up, by most of the way but not all
//   the night    a dim blue light of its own, with the moon as a second sun; lamps, windows and head lights keep the strength they have on the screen by day
import { sunThrough, AIR } from '../sky.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, RAD = Math.PI / 180;
export const NIGHT = {
  sky: [1.15e-4, 1.75e-4, 3.1e-4],      // the night sky with no moon, seen straight up
  moonSky: 3.2,                       // how much more of that a full moon overhead gives
  moon: 0.62, moonColor: [0.72, 0.84, 1.0],      // moonlight, in the sun's own units after `boost`
  town: [2.6e-4, 1.75e-4, 0.95e-4],     // the lamps' light on the haze, low down
};
// what a square metre of open ground gets from the sky alone, without the sun, in lux by the height of the sun (degrees): twilight as measured, then the CIE's clear sky
const DUSK = [[-18, -3.2], [-12, -2.1], [-9, -0.75], [-6, 0.53], [-4, 1.30], [-2, 2.02], [0, 2.78], [2, 3.40], [5, 3.70]];
function skyLux(el) { if (el >= 5) return 800 + 15500 * Math.sqrt(Math.sin(el * RAD)); if (el <= -18) return 10 ** -3.2; for (let i = 1; i < DUSK.length; i++) if (el <= DUSK[i][0]) return 10 ** mix(DUSK[i - 1][1], DUSK[i][1], (el - DUSK[i - 1][0]) / (DUSK[i][0] - DUSK[i - 1][0])); return 5000; }
// how many stops darker the picture may be when the light is x stops down
const shownDark = (x) => (x <= 0 ? x * 0.25 : x < 1 ? 0.22 * x : x < 4 ? 0.22 + 0.36 * (x - 1) : x < 7 ? 1.30 + 0.16 * (x - 4) : x < 10 ? 1.78 + 0.62 * (x - 7) : x < 14 ? 3.64 + 0.85 * (x - 10) : 7.04 + (x - 14));
const NOON = 0.70;      // the light on open ground on a clear October afternoon, 14:36: the look the whole game was lit for

export function airOf(sunDir, moon, w, { seen = 1.6, given = 3.12, lux = 18.18 } = {}) {
  const s = sunDir[1], el = Math.asin(clamp(s, -1, 1)) / RAD, K = 1 / given, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const clean = 1.18e-5, dust = Math.max(0.2, (3.912 / (w.sight * 1000) - clean) / (AIR.mie + (AIR.mieBrown ? AIR.mieBrown[1] : 0)));
  // the sun goes under the horizon over its own width and what the air makes of it
  const fade = soft(-1, 5, el), clear = sunThrough(sunDir, AIR.eye, 1).map((v) => v * fade), through = dust === 1 ? clear : sunThrough(sunDir, AIR.eye, dust).map((v) => v * fade);
  // the closed cover: thin it lets a pale sun through, thick it is a lid
  const deck = w.deck, keeps = mix(0.46, 0.075, w.dark ** 0.75), hole = (1 - deck) ** 1.6, mist = w.fog < 300 ? 3.912 / (w.fog * 1000) : 0, od = mist * w.high * 0.9, slant = Math.max(s, 0.06);
  const veil = hole + (1 - hole) * Math.exp(-9 * deck * (0.35 + w.dark)), fogT = Math.exp(-od / slant), up = Math.max(0, s);
  const flat = through.map((v, k) => v * up + 0.6 * (clear[k] - v) * up * [1.02, 1, 0.92][k]), low = soft(8, -4, el), dif = skyLux(el) / 128000, tint = [mix(0.93, 0.66, low), mix(1.0, 0.92, low), mix(1.13, 1.62, low)], n0 = lum(tint);
  // (the clear sky's light is drawn three times as strong as the air really scatters it, light.js: what thick dust takes from the sun and spreads over the sky must not be tripled too)
  const lost = lum(clear.map((v, k) => 0.6 * (v - through[k]) * up)), thin = (given * dif + 1.5 * lost) / (given * (dif + lost) + 1e-12);
  const open = flat.map((v, k) => v + dif * tint[k] / n0);                       // on open ground under a sky with no cover
  const grey = lum(open), under = open.map((v, k) => v * (1 - deck) + deck * keeps * mix(v, grey, 0.85) * [mix(0.98, 0.9, w.dark), 1, mix(1.05, 1.1, w.dark)][k]);
  const below = under.map((v) => v / (1 + 0.13 * od)), E = lum(below), low_ = Math.log2(NOON / Math.max(E, 1e-9)), boost = 2 ** clamp(low_ - shownDark(low_), -0.4, 9.6) * (1 - 0.34 * w.dark * deck) * (1 - 0.10 * deck) * (1 - 0.55 * soft(10, 2, el) * soft(-7, -2.5, el) * (1 - 0.7 * deck));      // (with the sun on the horizon the eye goes by the sky, which is far brighter than the ground)
  // the night comes up as the twilight goes
  const night = 1 - soft(-8.5, -3.2, el), dim = soft(-11, -7, el), up_ = moon ? Math.max(0, moon.dir[1]) : 0, moonlit = moon ? moon.lit ** 1.4 * soft(-0.02, 0.25, moon.dir[1]) : 0;
  // water drops are white: what comes out of cloud and fog has lost most of the sunlight's own colour
  const white = (c, k, t) => { const y = lum(c); return c.map((v, i) => mix(v, y * t[i], k)); };
  const dusk = soft(1.5, -3.5, el);
  const cover = 1 - 0.45 * deck, nightSky = NIGHT.sky.map((v, i) => v * night * cover * (1 + NIGHT.moonSky * moonlit * (0.4 + 0.6 * up_)) / boost + NIGHT.town[i] * night * 0.9 * deck / boost), murk = clamp(0.35 + 5 / w.sight + (mist ? 1.6 : 0) + deck * 0.7, 0, 2.6);
  const deckL = white(open, 0.85, [mix(0.965, 0.88, w.dark), 1, mix(1.075, 1.12, w.dark)]).map((v) => v * keeps / Math.PI * K * dim);
  const fogL = white(below, 0.62, [0.985, 1, 1.03]).map((v, k) => 0.80 * v / Math.PI * K * dim + nightSky[k] * 0.9 + NIGHT.town[k] * night * 2.2 * soft(0.2, 3, od) / boost), glow = open.map((v, k) => v * [1.05, 1, 0.9][k] / Math.PI * K * 0.55 * dim * (1 - w.dark) * (od > 0.05 ? Math.exp(-0.18 * od) : 1) * (0.3 + 0.7 * Math.exp(-4 * w.dark)));
  // the light that throws shadows: the sun, or once it is well down the moon
  const moonOn = 1 - soft(-8.5, -6.0, el), bySun = moonOn < 0.001, sunC = through.map((v) => v * veil * fogT * lux * boost), moonK = NIGHT.moon * moonlit * moonOn * hole * Math.exp(-od / Math.max(up_, 0.1)) * Math.exp(-0.12 / Math.max(up_, 0.05));
  const shine = bySun || !moon || el > -6 ? { dir: sunDir, color: sunC, moon: false } : { dir: moon.dir[1] > 0.02 ? moon.dir : [moon.dir[0], 0.02, moon.dir[2]], color: NIGHT.moonColor.map((v) => v * moonK), moon: true };
  const veilRain = w.rain > 0.02 ? 3.912 / (1000 * mix(12, 1.3, Math.pow(w.rain, 0.7))) : 0, ext = mist + veilRain, reach = ext > 0 ? (mist * w.high + veilRain * 900) / ext : 100;
  const T = (c) => c.map((v) => v / thin); return { el, dust, thin, boost, E: E * boost, light: E, night, dim, tint: [mix(1, 0.60, dusk), mix(1, 1.0, dusk), mix(1, 0.96, dusk)], sky: tint.map((v) => dif * v / n0), under, through: sunC, shine, veil: veil * fogT, deck: [...T(deckL), deck], fog: [...T(fogL), od + veilRain * 220], glow: T(glow), nightSky: T(nightSky), town: NIGHT.town.map((v) => v * night * murk / boost / thin), mist: [ext, reach], star: soft(-6, -11, el), moonlit, cover: deck, rain: w.rain };
}
