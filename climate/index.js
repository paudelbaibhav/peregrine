// The day and the weather of a world with a climate, while the game runs (Dec 29). It holds the clock and what the air holds, lets both flow, and tells everything that goes by them:
// the light (flow.js), the clouds, the street lamps and windows, the lamps of the traffic, the wet road, the rain, the fields. One update a frame.
//   real     the date and the clock of the place itself, and the weather its season has on that day (almanac.js; or, if the player wants it, the weather there right now: live.js)
//   fast     the same calendar, a whole day in so many minutes
//   fixed    an hour, a month and a weather picked by hand
// A race against the clock is always driven in the same light, on a dry road (`race`): the hour and the weather of the world's own file.
import * as THREE from 'three';
import { sunDirection } from '../sun.js';
import { WORLD } from '../world.js';
import { hazeUniforms } from '../light.js';
import { CLOUDS } from '../clouds.js';
import { CLEAR, KINDS, blend, later, nowThere, seasonOf, weatherAt, warmth, sunTimes } from './almanac.js';
import { lightsAt, setLights } from './windows.js';
import { LIGHT_NOW } from '../carworld.js';
import { createLamps, LAMP } from './lamps.js';
import { createGlow } from './glow.js';
import { SEASON, setSeason } from './season.js';
import { wetUniforms } from './wet.js';
import { createRain } from './rain.js';
import { createLive } from './live.js';
import { createWeatherSound } from './sound.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, hoursOf = (t) => Date.UTC(t.year, t.month - 1, t.day) / 36e5 + t.hour;
export const HEAD = [1.0, 0.92, 0.78], TAIL = [1.0, 0.05, 0.02], BRAKE = [1.0, 0.07, 0.03], AMBER = [1.0, 0.42, 0.05];

export function createClimate({ renderer, scene, light, clouds, BASE, level = 'medium' }) {
  const place = WORLD.place, RACE = { t: { ...WORLD.time }, w: { ...KINDS[WORLD.climate.kind || 'clear'] } }, set = { mode: 'real', hour: WORLD.time.hour, month: 0, kind: 'season', minutes: 48, live: false };
  const lamps = createLamps({ air: light.air, BASE }), glow = createGlow({ scene }), rain = createRain({ scene, level }), S = { t: { ...WORLD.time }, w: { ...RACE.w }, wet: 0, pools: 0, race: false, night: 0, storm: 0, thunder: [], season: null }, live = createLive({ place }), noise = createWeatherSound();
  LIGHT_NOW.level = () => light.flow.A.E + 0.02;
  let first = true, still = false, base = nowThere(place.tz), fastAt = hoursOf(base), picked = null, bolt = null, next = 3, wait = 0, seasonDay = -1;

  // ---- what the clock and the air should be now
  function wanted() {
    if (S.race) return RACE; const real = nowThere(place.tz); let t = real;
    if (set.mode === 'fast') t = later({ year: 1970, month: 1, day: 1, hour: 0 }, fastAt);
    if (set.mode === 'fixed') t = { ...real, hour: set.hour };
    if (set.month && set.mode !== 'real') t = { ...t, month: set.month, day: set.mode === 'fixed' ? 15 : Math.min(t.day, 28) };
    const w = set.kind !== 'season' ? KINDS[set.kind] : (set.mode === 'real' && set.live && live.weather(t)) || weatherAt(t); return { t, w };
  }
  // how wet the ground is after the last hours (when the clock jumps)
  function soaked(t, w) { if (set.kind !== 'season' || S.race) return [w.rain > 0.02 ? 1 : 0, w.rain > 0.02 ? 0.45 + 0.4 * w.rain : 0]; let a = 0, b = 0; for (let k = -36; k <= 0; k++) [a, b] = dry(a, b, weatherAt(later(t, k / 12)), 300, 0.5); return [a, b]; }
  function dry(a, b, w, dt, sun) { const r = w.rain; a = clamp(a + dt * (r * 0.030 - (r > 0.01 ? 0 : 1) * (0.00030 + 0.0011 * sun) * (1 - 0.7 * w.deck))); b = clamp(b + dt * (r * 0.0055 - (r > 0.05 ? 0 : 1) * (0.00012 + 0.00042 * sun) * (1 - 0.6 * w.deck))); return [a, b]; }

  let time = 0; function apply(dt, jump, eye, camera, inside) { time = (time + dt) % 3600;
    const F = light.flow; F.weather = S.w; if (jump) { F.setTime(S.t); LIGHT_NOW.anew++; } else F.step(S.t, S.w, dt);
    CLOUDS.coverage = S.w.cumulus * (1 - 0.35 * S.w.deck);
    const A = F.A, lux = light.lux; S.night = 1 - soft(120, 1500, lux);
    const day = Math.floor(hoursOf(S.t) / 24); if (day !== seasonDay || jump) { seasonDay = day; S.season = seasonOf(S.t); setSeason(S.season); }
    wetUniforms.pgWet.value.set(S.wet, S.pools, S.w.rain, time);
    lamps.step(0.02 < S.night ? soft(0.05, 0.9, S.night) : 0, eye.x, -eye.z); setLights(lightsAt(S.t.hour, S.night));
    if (rain) { const L = A.light * A.boost * light.LOOK.sunLux * 0.15, n = 0.05 + 0.10 * lamps.on * S.night, a = S.t.day * 1.7; rain.step(dt, { camera, much: S.w.rain, wind: [S.w.wind * Math.cos(a) * 0.55, S.w.wind * Math.sin(a) * 0.55], light: [L * 0.96 + n * S.night, L + n * 0.95 * S.night, L * 1.05 + n * 0.9 * S.night], inside, height: renderer.domElement.height }); }
  }
  // ---- lightning: a flash of a few strokes; the thunder follows at the pace of sound
  function strikes(dt, eye) {
    if (S.w.storm < 0.05 || S.race) { if (bolt) { bolt = null; light.flow.flash(0); } return; } next -= dt * S.w.storm;
    if (next <= 0 && !bolt) { next = 2.5 + 11 * Math.random() ** 1.6; const a = Math.random() * 6.283, far = 700 + 7000 * Math.random(), n = 2 + Math.floor(Math.random() * 3); bolt = { t: 0, far, strokes: Array.from({ length: n }, (_, k) => [k * (0.07 + 0.10 * Math.random()), 0.45 + 0.55 * Math.random()]), dir: new THREE.Vector3(Math.cos(a), 0.25 + 0.4 * Math.random(), Math.sin(a)).normalize(), k: 1 / (1 + (far / 2600) ** 2) }; S.thunder.push({ in: far / 340, far, side: Math.cos(a) }); }
    if (bolt) { bolt.t += dt; let k = 0; for (const [at, p] of bolt.strokes) if (bolt.t >= at) k = Math.max(k, p * Math.exp(-(bolt.t - at) / 0.055)); light.flow.flash(k * (0.25 + bolt.k), bolt.dir); if (bolt.t > 1) { bolt = null; light.flow.flash(0); } }
    for (const q of S.thunder) q.in -= dt;
  }
  // ---- every lamp that burns, for the picture: the street's, the traffic's, the player's own
  function burn(eye, traffic, back, own) {
    if (!glow) return; const k = lamps.on, dusk = Math.max(S.night, 0.55 * light.dark, soft(0.2, 0.6, S.w.rain) * 0.6), murk = clamp(hazeUniforms.hazeFog.value.x * 90 + S.w.rain * 0.45 + 0.05); glow.begin();
    if (k > 0.01) for (const l of lamps.near) { const d = Math.hypot(l.x - eye.x, -l.y - eye.z); if (d > 900) continue; const c = l.warm ? LAMP.warm : LAMP.white, s = l.heads > 4 ? 9 : 5.5; if (l.heads > 4) { for (let q = 0; q < 8; q++) if (d < 260 || q % 4 === 0) glow.lamp(l.x + 1.15 * Math.cos(q * Math.PI / 4), l.z, -l.y + 1.15 * Math.sin(q * Math.PI / 4), c, s * k, 0.34, 17.6); }
      else if (d > 330 || l.heads < 2) { const o = l.heads < 2 ? 2.18 : 0; glow.lamp(l.x + Math.cos(l.a) * o, l.z, -(l.y + Math.sin(l.a) * o), c, s * k * (l.heads < 2 ? 1 : 1.5), 0.36, 9.9); } else for (const e of [-1, 1]) glow.lamp(l.x + Math.cos(l.a) * 2.18 * e, l.z, -(l.y + Math.sin(l.a) * 2.18 * e), c, s * k, 0.36, 9.9); }
    if (traffic && dusk > 0.05) for (const o of traffic) { if (o.z == null) continue; const v = (o.road === 'on' ? o.v : 0) * back, x = o.x - Math.cos(o.yaw) * v, y = o.y - Math.sin(o.yaw) * v, d = Math.hypot(x - eye.x, -y - eye.z); if (d > 420) continue; beams(o, x, y, o.z - BASE, dusk, d); }
    if (traffic) for (const o of traffic) { if (o.z == null) continue; const v = (o.road === 'on' ? o.v : 0) * back, x = o.x - Math.cos(o.yaw) * v, y = o.y - Math.sin(o.yaw) * v, d = Math.hypot(x - eye.x, -y - eye.z), H = o.spec.half; if (d < 130) glow.shade(x, o.z - BASE, -y, o.yaw, Math.atan(o.pitch || 0), H.length, Math.max(H.width, 0.28), H.width > 0.6 ? 1.0 : 0.55, (H.width > 0.6 ? 0.95 : 0.6) * (1 - 0.7 * light.flow.A.veil) * clamp((130 - d) / 40)); }
    if (own) glow.shade(own.x, own.z, -own.y, own.yaw, own.pitch, own.long, own.wide, 1.0, 0.95 * (1 - 0.85 * light.flow.A.veil));
    glow.end(renderer, murk, S.wet * (0.4 + 0.6 * dusk));
  }
  function beams(o, x, y, z, k, d) {
    const L = o.spec.half.length, W = o.spec.half.width, c = Math.cos(o.yaw), s = Math.sin(o.yaw), two = W > 0.6, big = o.spec.mass > 5000, foot = /^cycle/.test(o.model); if (foot) return;
    const h = big ? 0.95 : two ? 0.72 : 0.86, w = two ? W - 0.28 : 0, warm = o.id % 5 < 2 ? HEAD : [0.95, 0.98, 1.0], at = (u, q, up, col, str, wide, dir, nar) => glow.lamp(x + c * u + s * q, z + up + (o.pitch || 0) * u, -(y + s * u - c * q), col, str, wide, up, dir * c, 0, -dir * s, nar);
    const S1 = (big ? 17 : two ? 14 : 11) * k; if (two) { at(L + 0.03, w, h, warm, S1, 0.17, 1, 7); at(L + 0.03, -w, h, warm, S1, 0.17, 1, 7); } else at(L * 0.8, 0, h, warm, S1, 0.16, 1, 7);
    const br = o.brake > 0.1 || o.acc < -0.8 ? 1 : 0, S2 = (br ? 5.5 : 1.7) * Math.max(k, br * 0.6); if (two) { at(-L - 0.03, w + 0.08, h, br ? BRAKE : TAIL, S2, 0.14, -1, 2.2); at(-L - 0.03, -w - 0.08, h, br ? BRAKE : TAIL, S2, 0.14, -1, 2.2); } else at(-L * 0.85, 0, h * 0.85, br ? BRAKE : TAIL, S2, 0.10, -1, 2.2);
    if (d < 230 && k > 0.2) glow.pool(x + c * L, z, -(y + s * L), o.yaw, o.pitch || 0, two ? 24 : 17, two ? 9 : 5.5, warm, 0.085 * k * k * (big ? 1.25 : 1));
  }

  const api = { S, set, lamps, glow, RACE,
    // the world of the pictures and the tools: exactly this hour and this weather, at once
    still(t, w) { still = true; const T = { ...S.t, ...t }, W = typeof w === 'string' ? KINDS[w] : w || S.w; S.t = T; S.w = { ...CLEAR, ...W }; [S.wet, S.pools] = W.wet != null ? [W.wet, W.pools || 0] : [S.w.rain > 0.02 ? 1 : 0, S.w.rain > 0.02 ? 0.45 + 0.4 * S.w.rain : 0]; first = true; },
    pick(o) { const was = { ...set }; Object.assign(set, o); if (o.mode === 'fast' && was.mode !== 'fast') fastAt = hoursOf(S.t); if (o.mode === 'fixed' && was.mode !== 'fixed' && o.hour == null) set.hour = Math.round(S.t.hour * 4) / 4; still = false; },
    // the garage is a room with its own lamps: it is lit from the one fine afternoon, whatever the hour outside
    room(on, eye) { const F = light.flow; if (S.race) return; F.weather = on ? RACE.w : S.w; F.setTime(on ? RACE.t : S.t); lamps.step(on ? 0 : 0.02 < S.night ? soft(0.05, 0.9, S.night) : 0, eye.x, -eye.z); },
    fine: () => sunDirection(place, RACE.t),      // (where the sun stands in that light)
    race(on) { if (S.race === on) return; S.race = on; first = true; },
    // once a frame. eye: the camera; traffic: the vehicles near it; own: the player's car on the road (it has a patch of its own, carlook.js: under a grey sky that is too little); back: how long ago their place was
    update(dt, { camera, traffic = null, back = 0, own = null, inside = false, hold = false }) {
      if (hold) return; const eye = camera.position; if (!still && set.mode === 'fast' && !S.race) fastAt += dt * 24 / (set.minutes * 60);
      if (!still && set.live && set.mode === 'real' && set.kind === 'season') live.ask();
      if (!still) { const G = wanted(), gap = Math.abs(hoursOf(G.t) - hoursOf(S.t)), pace = S.race || first ? 1 : 1 - Math.exp(-dt / (set.mode === 'fast' ? 4 : 9)); if (gap > 0.25 || first) { first = true; [S.wet, S.pools] = soaked(G.t, G.w); }
        S.t = G.t; S.w = first ? { ...CLEAR, ...G.w } : blend(S.w, { ...CLEAR, ...G.w }, pace); if (!first && dt > 0) [S.wet, S.pools] = dry(S.wet, S.pools, S.w, dt * (set.mode === 'fast' ? 60 / set.minutes * 4 : 1.5), clamp(light.lux / 60000)); }
      apply(dt, first, eye, camera, inside); first = false; strikes(dt, eye); burn(eye, traffic, back, own);
    },
    sound(sound, o) { noise.step(sound, api, o); }, liveKnown: () => live.known,
    // how deep the water lies under a tyre, m (for the spray and the tyres' prints alone: the grip stays the road's own)
    film: (x, y) => (S.wet < 0.35 ? 0 : 0.00056 + 0.0009 * S.pools * Math.max(0, Math.sin(x * 0.19) * Math.sin(y * 0.23) + 0.2)),
    // wipers that wake up by themselves when it rains, if the driver has left them off
    wipe(cabin, dt) { const r = S.w.rain; if (r < 0.04 || cabin.wiper) return; wait -= dt; if (wait <= 0) { cabin.extra = Math.max(cabin.extra || 0, 1); wait = r > 0.4 ? 1.2 : 5.5 - 9 * r; } },
    get night() { return S.night; }, warmth: () => warmth(S.t, S.w), sun: () => sunTimes(place, S.t), now: () => S.t, season: () => S.season, nowThere: () => nowThere(place.tz) };
  return api;
}
